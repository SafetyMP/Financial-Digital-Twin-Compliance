FROM golang:1.26-alpine@sha256:d8fb4fff81351d1107e8cf6e1e542e556dcb78bb55e70631c65813e4a4e685dd AS builder
WORKDIR /app
RUN apk add --no-cache git
COPY go.mod go.sum ./
COPY cmd ./cmd
COPY internal ./internal
RUN --mount=type=cache,id=financial-twin-go126-mod,target=/go/pkg/mod,sharing=locked \
    --mount=type=cache,id=financial-twin-go126-build,target=/root/.cache/go-build,sharing=locked \
    go mod download && go mod verify \
    && CGO_ENABLED=0 go build -mod=readonly -trimpath -o /audit-service ./cmd/server

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf
RUN apk upgrade --no-cache && apk add --no-cache ca-certificates wget
WORKDIR /app
COPY --from=builder /audit-service /app/audit-service
COPY migrations /app/migrations
# The immudb verification cache must be writable but separate from migrations.
ENV IMMUDB_CACHE_DIR=/var/lib/audit-client
RUN mkdir -p "$IMMUDB_CACHE_DIR" /data/audit-artifacts \
    && chown 65532:65532 "$IMMUDB_CACHE_DIR" /data/audit-artifacts \
    && chmod 0700 "$IMMUDB_CACHE_DIR"
USER 65532:65532
EXPOSE 8090
ENTRYPOINT ["/app/audit-service"]
