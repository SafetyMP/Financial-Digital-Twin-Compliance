package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/digital-twin/platform/services/audit-service/internal/chain"
	"github.com/digital-twin/platform/services/audit-service/internal/events"
	"github.com/digital-twin/platform/services/audit-service/internal/store"
)

// The real index applies inclusive bounds. Filtering here ensures a successful
// middle-range check has actually asked the index for its predecessor.
type boundedVerifyIndex struct{ fakeIndex }

func (f *boundedVerifyIndex) ListForVerify(_ context.Context, from, to int64) ([]store.EntryIndex, error) {
	var rows []store.EntryIndex
	for _, row := range f.verifyRows {
		if row.SequenceNumber >= from && (to == 0 || row.SequenceNumber <= to) {
			rows = append(rows, row)
		}
	}
	return rows, nil
}

func newRangeFixture(t *testing.T) (*boundedVerifyIndex, *fakeLedger) {
	t.Helper()
	idx := &boundedVerifyIndex{}
	ledger := &fakeLedger{entries: make(map[string]events.AuditEntry)}
	var previous string
	for seq := int64(1); seq <= 4; seq++ {
		id := fmt.Sprintf("e%d", seq)
		payload := json.RawMessage(fmt.Sprintf(`{"seq":%d}`, seq))
		metadata := json.RawMessage(`{}`)
		hash, err := chain.PayloadHash(payload, metadata)
		if err != nil {
			t.Fatal(err)
		}
		ledger.entries[id] = events.AuditEntry{EntryID: id, SequenceNumber: seq,
			Payload: payload, Metadata: metadata, PayloadHash: hash, PreviousHash: previous}
		idx.verifyRows = append(idx.verifyRows, store.EntryIndex{EntryID: id, SequenceNumber: seq,
			PayloadHash: hash, PreviousHash: previous})
		previous = hash
	}
	return idx, ledger
}

func TestVerifyRangeEndpoint(t *testing.T) {
	tests := []struct {
		name   string
		query  string
		mutate func(*boundedVerifyIndex, *fakeLedger)
		status int
		count  int
	}{
		{name: "bounded middle counts only requested entry", query: "fromSequence=3&toSequence=3", status: 200, count: 1},
		{name: "open upper bound counts suffix", query: "fromSequence=3", status: 200, count: 2},
		{name: "inclusive upper bound starts at genesis", query: "toSequence=2", status: 200, count: 2},
		{name: "omitted bounds allow empty chain", mutate: func(idx *boundedVerifyIndex, _ *fakeLedger) {
			idx.verifyRows = nil
		}, status: 200},
		{name: "explicit tail must exist", query: "toSequence=5", status: 409},
		{name: "predecessor alone cannot satisfy lower bound", query: "fromSequence=5", status: 409},
		{name: "malformed lower bound", query: "fromSequence=invalid", status: 400},
		{name: "malformed percent escape", query: "fromSequence=%zz", status: 400},
		{name: "semicolon cannot erase bounds", query: "fromSequence=3;toSequence=4", status: 400},
		{name: "negative upper bound", query: "toSequence=-1", status: 400},
		{name: "inverted bounds", query: "fromSequence=4&toSequence=2", status: 400},
		{name: "missing predecessor", query: "fromSequence=3&toSequence=3", mutate: func(idx *boundedVerifyIndex, _ *fakeLedger) {
			idx.verifyRows = idx.verifyRows[2:]
		}, status: 409},
		{name: "changed anchor payload", query: "fromSequence=3&toSequence=3", mutate: func(_ *boundedVerifyIndex, l *fakeLedger) {
			e := l.entries["e2"]
			e.Payload = json.RawMessage(`{"changed":true}`)
			l.entries["e2"] = e
		}, status: 409},
		{name: "broken first requested link", query: "fromSequence=3&toSequence=3", mutate: func(_ *boundedVerifyIndex, l *fakeLedger) {
			e := l.entries["e3"]
			e.PreviousHash = ""
			l.entries["e3"] = e
		}, status: 409},
		{name: "ledger identity differs from index", mutate: func(_ *boundedVerifyIndex, l *fakeLedger) {
			e := l.entries["e2"]
			e.EntryID = "different"
			l.entries["e2"] = e
		}, status: 409},
		{name: "index sequence differs from ledger", mutate: func(idx *boundedVerifyIndex, _ *fakeLedger) {
			idx.verifyRows[1].SequenceNumber = 1
		}, status: 409},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			idx, ledger := newRangeFixture(t)
			if tc.mutate != nil {
				tc.mutate(idx, ledger)
			}
			req := httptest.NewRequest(http.MethodGet, "/api/v1/audit/verify?"+tc.query, nil)
			rec := httptest.NewRecorder()
			NewServer(idx, ledger).Handler().ServeHTTP(rec, req)
			if rec.Code != tc.status {
				t.Fatalf("status=%d, want %d: %s", rec.Code, tc.status, rec.Body.String())
			}
			if rec.Code == http.StatusBadRequest {
				return
			}
			var result chain.VerifyResult
			if err := json.Unmarshal(rec.Body.Bytes(), &result); err != nil {
				t.Fatal(err)
			}
			if result.Valid != (rec.Code == http.StatusOK) || (result.Valid && result.CheckedCount != tc.count) {
				t.Fatalf("unexpected verification result: %+v", result)
			}
		})
	}
}
