FROM golang:1.26-bookworm@sha256:3b99e9aac875be108f84977411858dff8155b1ee26f154a4c025139f7b3353ff AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y gcc && rm -rf /var/lib/apt/lists/*
COPY go.mod go.sum ./
COPY cmd ./cmd
COPY internal ./internal
RUN --mount=type=cache,id=financial-twin-go126-mod,target=/go/pkg/mod,sharing=locked \
    --mount=type=cache,id=financial-twin-go126-build,target=/root/.cache/go-build,sharing=locked \
    go mod download && go mod verify \
    && CGO_ENABLED=1 go build -mod=readonly -trimpath -o /decision-service ./cmd/server

# Zen uses native CGO libraries. Keep glibc and the Compose wget health check.
FROM cgr.dev/chainguard/wolfi-base:latest@sha256:bfabb3bc945076de490603cd5bd0592c5cc1ae32b5f98450816754a08bd0ab3b
RUN apk add --no-cache wget
WORKDIR /app
COPY --from=builder /decision-service /app/decision-service
USER 65532:65532
EXPOSE 8092
ENTRYPOINT ["/app/decision-service"]
