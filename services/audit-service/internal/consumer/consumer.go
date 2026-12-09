package consumer

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/segmentio/kafka-go"
)

type checkpointReader interface {
	FetchMessage(context.Context) (kafka.Message, error)
	CommitMessages(context.Context, ...kafka.Message) error
	Close() error
}

type sinkState uint8

const (
	sinkDisabled sinkState = iota
	sinkPending
	sinkRecorded
)

type Runner struct {
	reader  checkpointReader
	handler *Handler
	dlq     dlqPublisher
	store   dlqStore
}

type dlqStore interface {
	InsertDLQ(ctx context.Context, idempotencyKey, topic string, partition int, offset int64, errMsg string, payload json.RawMessage) error
}

func NewRunner(brokers []string, group, topic, dlqTopic string, handler *Handler, st dlqStore) *Runner {
	var dlq dlqPublisher
	if dlqTopic != "" {
		dlq = newKafkaDLQ(brokers, dlqTopic)
	}
	return &Runner{
		reader: kafka.NewReader(kafka.ReaderConfig{
			Brokers:  brokers,
			GroupID:  group,
			Topic:    topic,
			MinBytes: 1,
			MaxBytes: 10e6,
		}),
		handler: handler,
		dlq:     dlq,
		store:   st,
	}
}

func (r *Runner) Run(ctx context.Context) error {
	for {
		msg, err := r.reader.FetchMessage(ctx)
		if err != nil {
			return err
		}
		if err := r.handler.HandleMessage(ctx, msg.Value); err != nil {
			slog.Error("handle audit message", "error", err, "offset", msg.Offset)
			if err := r.recordFailure(ctx, msg, err); err != nil {
				return err
			}
		}
		// kafka-go commits up through the highest supplied offset in a partition.
		// Fetching a later message before this commit succeeds could skip this one.
		for {
			if err := ctx.Err(); err != nil {
				return err
			}
			if err := r.reader.CommitMessages(ctx, msg); err == nil {
				break
			} else {
				slog.Error("commit audit offset", "error", err, "offset", msg.Offset)
			}
			if err := waitForRetry(ctx); err != nil {
				return err
			}
		}
	}
}

func waitForRetry(ctx context.Context) error {
	timer := time.NewTimer(time.Second)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

func (r *Runner) recordFailure(ctx context.Context, msg kafka.Message, cause error) error {
	if r.store == nil && r.dlq == nil {
		return fmt.Errorf("cannot checkpoint failed audit message at offset %d: no dead-letter destination", msg.Offset)
	}
	var db, broker sinkState
	if r.store != nil {
		db = sinkPending
	}
	if r.dlq != nil {
		broker = sinkPending
	}
	key := extractIdempotencyKey(msg.Value)
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		if db == sinkPending {
			if err := r.store.InsertDLQ(ctx, key, msg.Topic, msg.Partition, msg.Offset, cause.Error(), msg.Value); err == nil {
				db = sinkRecorded
			} else {
				slog.Error("persist audit dead letter", "error", err, "offset", msg.Offset)
			}
		}
		if broker == sinkPending {
			if err := r.dlq.PublishDLQ(ctx, msg, cause); err == nil {
				broker = sinkRecorded
			} else {
				slog.Error("publish audit dead letter", "error", err, "offset", msg.Offset)
			}
		}
		if canCheckpointFailure(db, broker) {
			return nil
		}
		if err := waitForRetry(ctx); err != nil {
			return err
		}
	}
}

func (r *Runner) Close() error {
	if dlq, ok := r.dlq.(*kafkaDLQ); ok {
		_ = dlq.Close()
	}
	return r.reader.Close()
}

func extractIdempotencyKey(data []byte) string {
	var env struct {
		IdempotencyKey string `json:"idempotencyKey"`
	}
	if err := json.Unmarshal(data, &env); err != nil {
		return ""
	}
	return env.IdempotencyKey
}

type dlqPublisher interface {
	PublishDLQ(ctx context.Context, msg kafka.Message, handleErr error) error
}

type kafkaDLQ struct {
	writer *kafka.Writer
}

func newKafkaDLQ(brokers []string, topic string) *kafkaDLQ {
	return &kafkaDLQ{
		writer: &kafka.Writer{
			Addr:         kafka.TCP(brokers...),
			RequiredAcks: kafka.RequireAll,
			Topic:        topic,
			Balancer:     &kafka.LeastBytes{},
			BatchTimeout: 10 * time.Millisecond,
		},
	}
}

func (k *kafkaDLQ) PublishDLQ(ctx context.Context, msg kafka.Message, handleErr error) error {
	if k == nil || k.writer == nil {
		return fmt.Errorf("dlq publisher not configured")
	}
	body, err := json.Marshal(map[string]any{
		"originalTopic": msg.Topic,
		"partition":     msg.Partition,
		"offset":        msg.Offset,
		"error":         handleErr.Error(),
		"payloadBase64": base64.StdEncoding.EncodeToString(msg.Value),
		"timestamp":     time.Now().UTC().Format(time.RFC3339Nano),
	})
	if err != nil {
		return err
	}
	return k.writer.WriteMessages(ctx, kafka.Message{Value: body})
}

func (k *kafkaDLQ) Close() error {
	if k == nil || k.writer == nil {
		return nil
	}
	return k.writer.Close()
}
