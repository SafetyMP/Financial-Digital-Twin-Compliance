# Financial Digital Twin

**Which forecast can the CFO use?** Northstar Bank projected an €8 million gap. Treasury sent two updates. Using the latest file could lead the bank to borrow against a figure nobody has reconciled.

[**Brief the CFO in the interactive case**](https://safetymp.github.io/Financial-Digital-Twin-Compliance/) · [Worked examples](docs/LIQUIDITY-CORRECTION-REVIEW.md) · [Documentation](docs/README.md)

As the risk reviewer, choose what to report. Then change one detail about which file replaces which. The twin preserves the meeting record, identifies the estimate supported at each cutoff and prepares a handoff for the next reviewer. The demo uses fictional records and moves no money.

## Choose a starting point

| Your role | What you can try |
| --- | --- |
| Treasury or risk lead | [Replay the forecast](https://safetymp.github.io/Financial-Digital-Twin-Compliance/) and compare the result with simply opening the latest file. |
| Reviewer or trainer | [Practice four source checks](https://safetymp.github.io/Financial-Digital-Twin-Compliance/#correction-brief) or [trace a separate dollar payment](https://safetymp.github.io/Financial-Digital-Twin-Compliance/#payments-desk). |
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
