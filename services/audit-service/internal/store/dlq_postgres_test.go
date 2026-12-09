package store

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"os"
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
		if err := pool.QueryRow(ctx, "SELECT payload FROM audit_outbox_dlq WHERE kafka_offset=$1", i).Scan(&data); err != nil {
			t.Fatal(err)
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
}
