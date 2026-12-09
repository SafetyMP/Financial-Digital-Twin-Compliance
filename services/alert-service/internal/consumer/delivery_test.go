package consumer

import (
	"context"
	"errors"
	"io"
	"reflect"
	"testing"

	"github.com/digital-twin/platform/services/alert-service/internal/audit"
	"github.com/segmentio/kafka-go"
)

type deliveryReader struct {
	messages   []kafka.Message
	trace      []string
	failCommit bool
}

func (r *deliveryReader) FetchMessage(_ context.Context) (kafka.Message, error) {
	r.trace = append(r.trace, "fetch")
	if len(r.messages) == 0 {
		return kafka.Message{}, io.EOF
	}
	m := r.messages[0]
	r.messages = r.messages[1:]
	return m, nil
}
func (r *deliveryReader) CommitMessages(_ context.Context, msgs ...kafka.Message) error {
	if len(msgs) != 1 || msgs[0].Offset != 12 {
		return errors.New("unexpected offset")
	}
	r.trace = append(r.trace, "commit")
	if r.failCommit {
		r.failCommit = false
		return errors.New("temporary commit failure")
	}
	return nil
}
func (r *deliveryReader) Close() error { return nil }

type deliveryDLQ struct {
	reader *deliveryReader
	fail   bool
}

func (d *deliveryDLQ) PublishDLQ(_ context.Context, _ kafka.Message, _ error) error {
	d.reader.trace = append(d.reader.trace, "dlq")
	if d.fail {
		d.fail = false
		return errors.New("temporary DLQ failure")
	}
	return nil
}

type retryAudit struct {
	reader *deliveryReader
	fail   bool
}

func (a *retryAudit) PublishAlertRaised(_ context.Context, _ audit.AlertAuditInput) error {
	a.reader.trace = append(a.reader.trace, "audit")
	if a.fail {
		a.fail = false
		return errors.New("invalid character in downstream response")
	}
	return nil
}

func TestAlertDeliveryHoldsOffsetUntilAcknowledged(t *testing.T) {
	t.Parallel()
	valid := `{"eventType":"ComplianceAlertRaised","idempotencyKey":"fixture","payload":{"alertId":"a","ruleCode":"r","detectedAt":"2026-01-01T00:00:00Z"}}`
	for _, tc := range []struct {
		name, raw string
		want      []string
	}{
		{"retry downstream", valid, []string{"fetch", "audit", "audit", "commit", "commit", "fetch"}},
		{"retain malformed payload", `{"eventType":"ComplianceAlertRaised","idempotencyKey":"fixture","payload":{}}`, []string{"fetch", "dlq", "dlq", "commit", "commit", "fetch"}},
		{"retain untyped envelope", `null`, []string{"fetch", "dlq", "dlq", "commit", "commit", "fetch"}},
		{"retain keyless alert", `{"eventType":"ComplianceAlertRaised","idempotencyKey":" ","payload":{"alertId":"a","ruleCode":"r","detectedAt":"2026-01-01T00:00:00Z"}}`, []string{"fetch", "dlq", "dlq", "commit", "commit", "fetch"}},
		{"ignore other event type", `{"eventType":"OtherEvent"}`, []string{"fetch", "commit", "commit", "fetch"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			reader := &deliveryReader{messages: []kafka.Message{{Offset: 12, Value: []byte(tc.raw)}}, failCommit: true}
			runner := &Runner{reader: reader, dlq: &deliveryDLQ{reader: reader, fail: true}, handler: NewHandler(&fakeAlertStore{}, &fakeHub{}, &retryAudit{reader: reader, fail: true}, "fixture")}
			if err := runner.Run(context.Background()); !errors.Is(err, io.EOF) {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(reader.trace, tc.want) {
				t.Fatalf("got %v, want %v", reader.trace, tc.want)
			}
		})
	}
}

func TestUndeliverablePoisonLeavesOffsetUncommitted(t *testing.T) {
	reader := &deliveryReader{messages: []kafka.Message{{Offset: 12, Value: []byte("{")}}}
	runner := &Runner{reader: reader, handler: &Handler{}}
	if err := runner.Run(context.Background()); !errors.Is(err, errMalformedAlert) {
		t.Fatalf("got %v", err)
	}
	if !reflect.DeepEqual(reader.trace, []string{"fetch"}) {
		t.Fatalf("unexpected operations %v", reader.trace)
	}
}
