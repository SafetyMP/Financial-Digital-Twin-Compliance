package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"github.com/digital-twin/platform/services/audit-service/internal/chain"
	"github.com/digital-twin/platform/services/audit-service/internal/events"
	"github.com/digital-twin/platform/services/audit-service/internal/store"
)

type EntryIndexStore interface {
	ListEntries(ctx context.Context, filter store.ListFilter) ([]store.EntryIndex, error)
	GetIndex(ctx context.Context, entryID string) (store.EntryIndex, error)
	ListForVerify(ctx context.Context, fromSeq, toSeq int64) ([]store.EntryIndex, error)
}

type LedgerReader interface {
	Ping(ctx context.Context) error
	GetEntry(ctx context.Context, entryID string) (events.AuditEntry, error)
}

type Server struct {
	index  EntryIndexStore
	ledger LedgerReader
}

func NewServer(index EntryIndexStore, ledger LedgerReader) *Server {
	return &Server{index: index, ledger: ledger}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/health", s.health)
	mux.HandleFunc("GET /api/v1/audit/entries", s.listEntries)
	mux.HandleFunc("GET /api/v1/audit/entries/{entryId}", s.getEntry)
	mux.HandleFunc("GET /api/v1/audit/verify", s.verify)
	return mux
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	status := "ok"
	code := http.StatusOK
	if s.ledger != nil {
		if err := s.ledger.Ping(r.Context()); err != nil {
			status = "degraded"
			code = http.StatusServiceUnavailable
		}
	}
	writeJSON(w, code, map[string]string{"status": status})
}

func (s *Server) listEntries(w http.ResponseWriter, r *http.Request) {
	filter := store.ListFilter{
		RuleCode:  r.URL.Query().Get("ruleCode"),
		SubjectID: r.URL.Query().Get("subjectId"),
		Limit:     parseIntDefault(r.URL.Query().Get("limit"), 50),
		Offset:    parseIntDefault(r.URL.Query().Get("offset"), 0),
	}
	if from := r.URL.Query().Get("from"); from != "" {
		t, err := parseTime(from)
		if err != nil {
			writeError(w, http.StatusBadRequest, "BAD_REQUEST", "invalid from timestamp")
			return
		}
		filter.From = &t
	}
	if to := r.URL.Query().Get("to"); to != "" {
		t, err := parseTime(to)
		if err != nil {
			writeError(w, http.StatusBadRequest, "BAD_REQUEST", "invalid to timestamp")
			return
		}
		filter.To = &t
	}

	entries, err := s.index.ListEntries(r.Context(), filter)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL", "internal error")
		return
	}
	if entries == nil {
		entries = []store.EntryIndex{}
	}
	writeJSON(w, http.StatusOK, entries)
}

func (s *Server) getEntry(w http.ResponseWriter, r *http.Request) {
	entryID := r.PathValue("entryId")
	entry, err := s.ledger.GetEntry(r.Context(), entryID)
	if err == nil {
		writeJSON(w, http.StatusOK, entry)
		return
	}

	idx, idxErr := s.index.GetIndex(r.Context(), entryID)
	if idxErr != nil {
		if errors.Is(idxErr, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "NOT_FOUND", "audit entry not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "INTERNAL", idxErr.Error())
		return
	}
	writeJSON(w, http.StatusOK, idx)
}

func (s *Server) verify(w http.ResponseWriter, r *http.Request) {
	query, queryErr := url.ParseQuery(r.URL.RawQuery)
	fromSeq, fromErr := sequenceBound(query["fromSequence"])
	toSeq, toErr := sequenceBound(query["toSequence"])
	if queryErr != nil || fromErr != nil || toErr != nil || (toSeq != 0 && fromSeq > toSeq) {
		writeError(w, http.StatusBadRequest, "BAD_REQUEST", "invalid sequence bounds")
		return
	}

	first := fromSeq
	if first > 1 {
		first-- // Fetch the predecessor in the same index query as the window.
	}
	indexRows, err := s.index.ListForVerify(r.Context(), first, toSeq)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL", "internal error")
		return
	}

	entries := make([]events.AuditEntry, 0, len(indexRows))
	for _, idx := range indexRows {
		entry, err := s.ledger.GetEntry(r.Context(), idx.EntryID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "INTERNAL", "internal error")
			return
		}
		if entry.EntryID != idx.EntryID || entry.SequenceNumber != idx.SequenceNumber {
			writeJSON(w, http.StatusConflict, chain.VerifyResult{
				BrokenAt: idx.SequenceNumber, Message: "ledger entry does not match indexed identity and sequence",
			})
			return
		}
		entries = append(entries, entry)
	}

	result := chain.VerifyRange(entries, fromSeq, toSeq)
	status := http.StatusOK
	if !result.Valid {
		status = http.StatusConflict
	}
	writeJSON(w, status, result)
}

// An omitted bound is open. Reject ambiguous bounds instead of widening the query.
func sequenceBound(values []string) (int64, error) {
	if len(values) == 0 {
		return 0, nil
	}
	if len(values) != 1 {
		return 0, errors.New("expected one sequence bound")
	}
	n, err := strconv.ParseInt(values[0], 10, 64)
	if err != nil || n < 0 {
		return 0, errors.New("expected a nonnegative sequence bound")
	}
	return n, nil
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{"error": message, "code": code})
}

func parseIntDefault(raw string, def int) int {
	if raw == "" {
		return def
	}
	n, err := strconv.Atoi(raw)
	if err != nil {
		return def
	}
	return n
}

func parseTime(raw string) (time.Time, error) {
	if t, err := time.Parse(time.RFC3339Nano, raw); err == nil {
		return t, nil
	}
	return time.Parse(time.RFC3339, raw)
}
