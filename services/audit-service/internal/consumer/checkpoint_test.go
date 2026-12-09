package consumer

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"github.com/segmentio/kafka-go"
)

var endOfScript = errors.New("all scripted messages fetched")

type scriptedCheckpointReader struct {
	messages       []kafka.Message
	trace          []string
	commitFailures int
	beforeCommit   func(kafka.Message)
}

func (r *scriptedCheckpointReader) FetchMessage(ctx context.Context) (kafka.Message, error) {
	if err := ctx.Err(); err != nil {
		return kafka.Message{}, err
	}
	if len(r.messages) == 0 {
		r.trace = append(r.trace, "end")
		return kafka.Message{}, endOfScript
	}
	msg := r.messages[0]
	r.messages = r.messages[1:]
	r.trace = append(r.trace, fmt.Sprintf("fetch %d", msg.Offset))
	return msg, nil
}

func (r *scriptedCheckpointReader) CommitMessages(ctx context.Context, msgs ...kafka.Message) error {
	if len(msgs) != 1 {
		return fmt.Errorf("expected one offset, got %d", len(msgs))
	}
	msg := msgs[0]
	r.trace = append(r.trace, fmt.Sprintf("commit %d", msg.Offset))
	if r.beforeCommit != nil {
		r.beforeCommit(msg)
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	if r.commitFailures > 0 {
		r.commitFailures--
		return errors.New("broker did not confirm commit")
	}
	return nil
}

func (*scriptedCheckpointReader) Close() error { return nil }

type checkpointSink struct {
	t               *testing.T
	calls, failures int
	confirmed       bool
	cancelOnFailure context.CancelFunc
}

func (s *checkpointSink) record(topic string, partition int, offset int64, cause string) error {
	s.t.Helper()
	if topic != "audit" || partition != 2 || offset != 40 || cause == "" {
		s.t.Fatalf("wrong original message in dead letter: %s/%d/%d cause=%q", topic, partition, offset, cause)
	}
	s.calls++
	if s.failures > 0 {
		s.failures--
		if s.cancelOnFailure != nil {
			s.cancelOnFailure()
		}
		return errors.New("destination did not acknowledge")
	}
	s.confirmed = true
	return nil
}

func (s *checkpointSink) InsertDLQ(_ context.Context, _ string, topic string, partition int, offset int64, cause string, _ json.RawMessage) error {
	return s.record(topic, partition, offset, cause)
}

func (s *checkpointSink) PublishDLQ(_ context.Context, msg kafka.Message, cause error) error {
	return s.record(msg.Topic, msg.Partition, msg.Offset, cause.Error())
}

func checkpointMessages() []kafka.Message {
	return []kafka.Message{
		{Topic: "audit", Partition: 2, Offset: 40, Value: []byte("invalid JSON")},
		{Topic: "audit", Partition: 2, Offset: 41, Value: []byte(`{"eventType":"Other"}`)},
	}
}

func TestCheckpointRequiresEveryConfiguredDeadLetter(t *testing.T) {
	for _, tc := range []struct {
		name                                       string
		db, broker                                 bool
		dbFailures, brokerFailures, commitFailures int
	}{
		{"database only", true, false, 1, 0, 0},
		{"broker only", false, true, 0, 1, 0},
		{"database initially fails", true, true, 1, 0, 0},
		{"broker and offset initially fail", true, true, 0, 1, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
			defer cancel()
			db := &checkpointSink{t: t, failures: tc.dbFailures}
			broker := &checkpointSink{t: t, failures: tc.brokerFailures}
			reader := &scriptedCheckpointReader{messages: checkpointMessages(), commitFailures: tc.commitFailures}
			reader.beforeCommit = func(msg kafka.Message) {
				if msg.Topic != "audit" || msg.Partition != 2 {
					t.Fatalf("wrong checkpoint: %s/%d/%d", msg.Topic, msg.Partition, msg.Offset)
				}
				if msg.Offset == 40 && (tc.db && !db.confirmed || tc.broker && !broker.confirmed) {
					t.Fatal("poison offset committed before every configured destination acknowledged")
				}
			}
			runner := &Runner{reader: reader, handler: &Handler{}}
			if tc.db {
				runner.store = db
			}
			if tc.broker {
				runner.dlq = broker
			}
			if err := runner.Run(ctx); !errors.Is(err, endOfScript) {
				t.Fatalf("Run ended before draining the script: %v", err)
			}
			want := []string{"fetch 40", "commit 40"}
			if tc.commitFailures > 0 {
				want = append(want, "commit 40")
			}
			want = append(want, "fetch 41", "commit 41", "end")
			if !slices.Equal(reader.trace, want) {
				t.Fatalf("reader trace %v; want %v", reader.trace, want)
			}
			if tc.db && db.calls != tc.dbFailures+1 || tc.broker && broker.calls != tc.brokerFailures+1 {
				t.Fatalf("an already-acknowledged destination was repeated: database=%d broker=%d", db.calls, broker.calls)
			}
		})
	}
}

func TestCheckpointUnavailableOrCancelled(t *testing.T) {
	for _, cancelled := range []bool{false, true} {
		name := "failed handler with no destinations"
		if cancelled {
			name = "cancelled during failed delivery"
		}
		t.Run(name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
			defer cancel()
			reader := &scriptedCheckpointReader{messages: checkpointMessages()}
			runner := &Runner{reader: reader, handler: &Handler{}}
			if cancelled {
				runner.store = &checkpointSink{t: t, failures: 1, cancelOnFailure: cancel}
			}
			err := runner.Run(ctx)
			if err == nil || errors.Is(err, endOfScript) || errors.Is(err, context.DeadlineExceeded) {
				t.Fatalf("expected immediate failure with no checkpoint, got %v", err)
			}
			if cancelled && !errors.Is(err, context.Canceled) {
				t.Fatalf("expected cancellation, got %v", err)
			}
			if !slices.Equal(reader.trace, []string{"fetch 40"}) {
				t.Fatalf("unconfirmed message was committed or skipped: %v", reader.trace)
			}
		})
	}
}

func TestCheckpointHandledMessageNeedsNoDeadLetter(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	reader := &scriptedCheckpointReader{messages: checkpointMessages()[1:], commitFailures: 1}
	runner := &Runner{reader: reader, handler: &Handler{}}
	if err := runner.Run(ctx); !errors.Is(err, endOfScript) {
		t.Fatalf("Run: %v", err)
	}
	want := []string{"fetch 41", "commit 41", "commit 41", "end"}
	if !slices.Equal(reader.trace, want) {
		t.Fatalf("reader trace %v; want %v", reader.trace, want)
	}
}

func TestDeadLetterWriterWaitsForReplicas(t *testing.T) {
	dlq := newKafkaDLQ([]string{"localhost:9092"}, "audit.dead")
	defer dlq.Close()
	if dlq.writer.RequiredAcks != kafka.RequireAll || dlq.writer.Async {
		t.Fatal("dead-letter success must include a synchronous broker acknowledgment")
	}
}
