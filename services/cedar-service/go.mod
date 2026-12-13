module github.com/digital-twin/platform/services/cedar-service

go 1.26.0

require (
	github.com/cedar-policy/cedar-go v1.9.4
	github.com/google/uuid v1.6.0
	github.com/segmentio/kafka-go v0.4.51
)

require (
	github.com/go-json-experiment/json v1.27.2 // indirect
	github.com/klauspost/compress v1.20.2 // indirect
	github.com/pierrec/lz4/v4 v4.1.27 // indirect
	golang.org/x/exp v0.0.0-20260709172345-9ea1abe57597 // indirect
	golang.org/x/net v0.64.0 // indirect
)

// Pin the vulnerable x/mod version from x/exp.
// Exact replacements survive go mod tidy and leave future upgrades unconstrained.
replace golang.org/x/mod v0.38.0 => golang.org/x/mod v0.40.0
