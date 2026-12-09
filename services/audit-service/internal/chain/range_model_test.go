package chain

import (
	"encoding/json"
	"fmt"
	"os"
	"testing"

	"github.com/digital-twin/platform/services/audit-service/internal/events"
)

// The repository verification gate supplies the cases emitted by the Lean
// sequence model. Payloads and links are sound even for out-of-order sequences
// so a rejected case exercises ordering and range boundaries.
func TestLeanSequenceCases(t *testing.T) {
	path := os.Getenv("AUDIT_SEQUENCE_CASES")
	if path == "" {
		t.Skip("the repository gate supplies the Lean sequence cases")
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		From  int64   `json:"from"`
		To    int64   `json:"to"`
		Seqs  []int64 `json:"seqs"`
		Valid bool    `json:"valid"`
	}
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) == 0 {
		t.Fatal("Lean generated no sequence cases")
	}
	for _, tc := range cases {
		entries := make([]events.AuditEntry, len(tc.Seqs))
		var previous string
		for i, seq := range tc.Seqs {
			entry := events.AuditEntry{
				EntryID:        fmt.Sprintf("entry-%d", i),
				SequenceNumber: seq,
				Payload:        json.RawMessage(fmt.Sprintf(`{"row":%d}`, i)),
				Metadata:       json.RawMessage(`{}`),
				PreviousHash:   previous,
			}
			hash, err := PayloadHash(entry.Payload, entry.Metadata)
			if err != nil {
				t.Fatal(err)
			}
			entry.PayloadHash = hash
			entries[i] = entry
			previous = hash
		}
		result := VerifyRange(entries, tc.From, tc.To)
		if result.Valid != tc.Valid {
			t.Fatalf("from=%d to=%d seqs=%v: result=%+v, Lean valid=%t", tc.From, tc.To, tc.Seqs, result, tc.Valid)
		}
	}
}
