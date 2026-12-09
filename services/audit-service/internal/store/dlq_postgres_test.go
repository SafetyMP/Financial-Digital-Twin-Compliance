package store

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"os"
	"strconv"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestDeadLetterPayloadPostgres(t *testing.T) {
	dsn := os.Getenv("AUDIT_CHECKPOINT_TEST_DB")
	if dsn == "" {
		t.Skip("requires the disposable, migrated audit database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	cfg.ConnConfig.RuntimeParams["search_path"] = "pg_temp"
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	_, err = pool.Exec(ctx, "CREATE TEMP TABLE audit_outbox_dlq (LIKE public.audit_outbox_dlq INCLUDING ALL)")
	if err != nil {
		t.Fatal(err)
	}
	st := New(pool, "00000000-0000-0000-0000-000000000001")
	for i, payload := range []string{`{"sample":true}`, "not json", `{"sample":"\u0000"}`, ""} {
		if err := st.InsertDLQ(ctx, "sample-key", "test.audit", 0, int64(i), "test error", json.RawMessage(payload)); err != nil {
			t.Fatal(err)
		}
		var data []byte
		var key, cause string
		if err := pool.QueryRow(ctx, "SELECT payload, idempotency_key, error_message FROM audit_outbox_dlq WHERE kafka_offset=$1", i).Scan(&data, &key, &cause); err != nil {
			t.Fatal(err)
		}
		wantCause := "test error"
		if i != 0 {
			wantCause = "audit message retained as base64: " + wantCause
		}
		if key != "sample-key" || cause != wantCause {
			t.Fatalf("lost dead-letter context for case %d: key=%q cause=%q", i, key, cause)
		}
		if i == 0 {
			var original struct{ Sample bool }
			if err := json.Unmarshal(data, &original); err != nil || !original.Sample {
				t.Fatalf("valid JSON lost: %s", data)
			}
			continue
		}
		var wrapped map[string]string
		if err := json.Unmarshal(data, &wrapped); err != nil {
			t.Fatal(err)
		}
		encoded, present := wrapped["payloadBase64"]
		if !present || encoded != base64.StdEncoding.EncodeToString([]byte(payload)) {
			t.Fatalf("original bytes lost for case %d", i)
		}
	}
	// Metadata from an unrepresentable input must not prevent retention.
	badCause := "invalid field: a\x00b\xff"
	if err := st.InsertDLQ(ctx, "bad\x00key", "test.audit", 0, 9, badCause, json.RawMessage("bad")); err != nil {
		t.Fatal(err)
	}
	var key *string
	var cause string
	if err := pool.QueryRow(ctx, "SELECT idempotency_key, error_message FROM audit_outbox_dlq WHERE kafka_offset=9").Scan(&key, &cause); err != nil {
		t.Fatal(err)
	}
	if key != nil || cause != "audit message retained as base64: "+strconv.QuoteToASCII(badCause) {
		t.Fatalf("unexpected metadata: key=%v cause=%q", key, cause)
	}
}
