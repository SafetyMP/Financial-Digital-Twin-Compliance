# Synthetic development data

| Purpose | Inputs and entry points |
| --- | --- |
| Seed the development database | [Core banking migrations and seed data](mocks/core-banking/) run through [seed.sh](../scripts/seed.sh) during [stack setup](../docs/quickstart.md#3-start-the-full-engineering-reference-stack). |
| Exercise payment alerts | The [payment simulator](mocks/simulators/payment-burst.sh) inserts a burst into the development database. |
| Check reporting outputs | [Taxonomy fixtures](taxonomies/) and [seed notes](mocks/reporting/README.md) describe the sample validation inputs. |
| Exercise reference analytics | [Breach examples](phase7/breaches.json) supply the simulation service. The [proposal check](../scripts/phase7/reg2policy.sh) copies [Cedar inputs](phase7/reg2policy/) to [sample proposals](proposals/reg2policy/) and checks both acceptance and rejection. It never deploys them. |

The public [CFO exercise](../docs/product/liquidity-correction.md) uses its own [browser model](../apps/governance-console/src/lib/funding-brief.ts) and requires no database.

[Documentation](../docs/README.md)
