# Financial Digital Twin

**Which forecast can the CFO defend?** Northstar Bank projected an €8 million gap. Treasury can refresh its spreadsheet in seconds. Overwriting the morning forecast leaves the next reviewer guessing why the bank considered borrowing. Keep that meeting record and link each correction to the figure it replaces.

[**Brief the CFO in the interactive case**](https://safetymp.github.io/Financial-Digital-Twin-Compliance/) · [Worked examples](docs/LIQUIDITY-CORRECTION-REVIEW.md) · [Documentation](docs/README.md)

[SafetyMP · What the CFO knew at 10:00](https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/finance.md) explains why the risk director should test whether a second reviewer can defend the number. Compare review time, payments left uncovered and unused borrowing. A checklist may be enough.

Choose a figure, cite the source as the receiving reviewer, then test a borrowing amount. **Technical · Replay the evidence cutoff** changes what was known without losing your decisions. The demo uses fictional records and moves no money.

## Choose a starting point

| Your role | What you can try |
| --- | --- |
| Treasury or risk lead | [Replay the forecast](https://safetymp.github.io/Financial-Digital-Twin-Compliance/) and compare the result with simply opening the latest file. |
| Developer | [Connect the review workspace](docs/governance-integration.md#compare-treasury-schedules) to save comparisons and reopen the history in PostgreSQL. |
| Platform engineer | [Run the reference stack](docs/quickstart.md#3-start-the-full-engineering-reference-stack) or [inspect its architecture](docs/architecture.md). |

## Run the demo

Use Node.js 22 and open the local URL printed by Next.js.

```sh
npm ci --prefix apps/governance-console
npm test --prefix apps/governance-console
npm run dev --prefix apps/governance-console
```

[Build the static export](docs/quickstart.md#1-try-the-public-demo) with the pinned Lean toolchain. [Verification scope](docs/README.md#verification-and-scope) covers replay checks and service integration.

The demo stays in the browser. The connected workspace uses a configured development reviewer. Neither authenticates bank records, grants approvals or files regulatory reports.

[Roadmap](ROADMAP.md) · [Contribute](.github/CONTRIBUTING.md) · [Support](.github/SUPPORT.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [License](LICENSE) · [Font license](packages/console-shell/assets/fonts/LICENSE.txt)
