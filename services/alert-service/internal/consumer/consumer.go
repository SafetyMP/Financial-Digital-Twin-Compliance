package consumer

import (
	"context"
	"errors"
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

type deliveryStage int

const (
	handleAlert deliveryStage = iota
	sendDeadLetter
	commitOffset
	deliveryDone
)

type deliveryResult int

const (
	succeeded deliveryResult = iota
	malformed
	failed
)

type Runner struct {
	reader  checkpointReader
	handler *Handler
	dlq     dlqPublisher
}

func NewRunner(brokers []string, group, topic, dlqTopic string, handler *Handler) *Runner {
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
	}
}

// Keep the fetched record until its own commit succeeds. Committing a later
// offset in the same partition would also acknowledge this record.
func (r *Runner) Run(ctx context.Context) error {
	for {
		msg, err := r.reader.FetchMessage(ctx)
		if err != nil {
			return err
		}
		var cause error
		for stage := handleAlert; stage != deliveryDone; {
			if err := ctx.Err(); err != nil {
				return err
			}
			result := succeeded
			switch stage {
			case handleAlert:
				err = r.handler.HandleMessage(ctx, msg.Value)
				if errors.Is(err, errMalformedAlert) {
					cause = err
					result = malformed
				}
			case sendDeadLetter:
				if r.dlq == nil {
					return fmt.Errorf("alert at offset %d needs a dead-letter destination: %w", msg.Offset, cause)
				}
				err = r.dlq.PublishDLQ(ctx, msg, cause)
			case commitOffset:
				err = r.reader.CommitMessages(ctx, msg)
			}
			if err != nil && result != malformed {
				result = failed
				slog.Error("retry alert delivery", "stage", stage, "offset", msg.Offset, "error", err)
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-time.After(500 * time.Millisecond):
				}
			}
			stage = nextDelivery[stage][result]
		}
	}
}

func (r *Runner) Close() error {
	if dlq, ok := r.dlq.(*kafkaDLQ); ok {
		_ = dlq.Close()
	}
	return r.reader.Close()
}
