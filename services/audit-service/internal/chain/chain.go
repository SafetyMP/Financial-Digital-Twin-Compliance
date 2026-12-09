package chain

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"sort"

	"github.com/digital-twin/platform/services/audit-service/internal/events"
)

func PayloadHash(payload, metadata json.RawMessage) (string, error) {
	canonical, err := canonicalConcat(payload, metadata)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(canonical)
	return "sha256:" + hex.EncodeToString(sum[:]), nil
}

func canonicalConcat(payload, metadata json.RawMessage) ([]byte, error) {
	payloadCanon, err := canonicalJSON(payload)
	if err != nil {
		return nil, fmt.Errorf("canonical payload: %w", err)
	}
	metadataCanon, err := canonicalJSON(metadata)
	if err != nil {
		return nil, fmt.Errorf("canonical metadata: %w", err)
	}
	size, err := concatAllocSize(len(payloadCanon), len(metadataCanon))
	if err != nil {
		return nil, err
	}
	out := make([]byte, 0, size)
	out = append(out, payloadCanon...)
	out = append(out, metadataCanon...)
	return out, nil
}

func concatAllocSize(a, b int) (int, error) {
	if a < 0 || b < 0 || a > math.MaxInt-b {
		return 0, fmt.Errorf("canonical concat size overflow: %d + %d", a, b)
	}
	return a + b, nil
}

func canonicalJSON(raw json.RawMessage) ([]byte, error) {
	if len(raw) == 0 {
		return []byte("{}"), nil
	}
	var v any
	if err := json.Unmarshal(raw, &v); err != nil {
		return nil, err
	}
	normalized, err := normalizeValue(v)
	if err != nil {
		return nil, err
	}
	return json.Marshal(normalized)
}

func normalizeValue(v any) (any, error) {
	switch typed := v.(type) {
	case map[string]any:
		keys := make([]string, 0, len(typed))
		for k := range typed {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		out := make(map[string]any, len(keys))
		for _, k := range keys {
			normalized, err := normalizeValue(typed[k])
			if err != nil {
				return nil, err
			}
			out[k] = normalized
		}
		return out, nil
	case []any:
		out := make([]any, len(typed))
		for i, item := range typed {
			normalized, err := normalizeValue(item)
			if err != nil {
				return nil, err
			}
			out[i] = normalized
		}
		return out, nil
	default:
		return typed, nil
	}
}

type VerifyResult struct {
	Valid        bool   `json:"valid"`
	CheckedCount int    `json:"checkedCount"`
	BrokenAt     int64  `json:"brokenAt,omitempty"`
	Message      string `json:"message,omitempty"`
}

func VerifyEntries(entries []events.AuditEntry) VerifyResult {
	return VerifyRange(entries, 0, 0)
}

// VerifyRange checks an inclusive window. A non-genesis window includes the
// ledger predecessor as its first input. The predecessor's own contents are
// checked, but it is outside CheckedCount and its earlier ancestry is unknown.
func VerifyRange(entries []events.AuditEntry, from, to int64) VerifyResult {
	if from < 0 || to < 0 || (to != 0 && from > to) {
		return VerifyResult{Message: "invalid sequence bounds"}
	}
	if len(entries) == 0 && from == 0 && to == 0 {
		return VerifyResult{Valid: true, Message: "empty chain"}
	}

	expectedSeq := int64(1)
	if from > 1 {
		expectedSeq = from - 1
	}
	checked := 0
	var previousHash string
	for i, entry := range entries {
		if entry.SequenceNumber != expectedSeq {
			return VerifyResult{CheckedCount: checked, BrokenAt: entry.SequenceNumber,
				Message: fmt.Sprintf("expected sequence %d, got %d", expectedSeq, entry.SequenceNumber)}
		}
		anchor := i == 0 && from > 1
		if (!anchor || expectedSeq == 1) && entry.PreviousHash != previousHash {
			return VerifyResult{CheckedCount: checked, BrokenAt: expectedSeq, Message: "previousHash mismatch"}
		}
		computed, err := PayloadHash(entry.Payload, entry.Metadata)
		if err != nil {
			return VerifyResult{CheckedCount: checked, BrokenAt: expectedSeq,
				Message: fmt.Sprintf("hash compute failed: %v", err)}
		}
		if computed != entry.PayloadHash {
			return VerifyResult{CheckedCount: checked, BrokenAt: expectedSeq, Message: "payloadHash mismatch"}
		}
		if !anchor {
			checked++
		}
		previousHash = computed
		if i+1 < len(entries) {
			if expectedSeq == math.MaxInt64 {
				return VerifyResult{CheckedCount: checked, BrokenAt: expectedSeq, Message: "sequence overflow"}
			}
			expectedSeq++
		}
	}
	if checked == 0 || (to != 0 && expectedSeq != to) {
		return VerifyResult{CheckedCount: checked, Message: "requested sequence range is incomplete"}
	}
	return VerifyResult{Valid: true, CheckedCount: checked, Message: "chain intact"}
}
