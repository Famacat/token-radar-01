# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Famacat/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Famacat/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads a DefiLlama snapshot of every tracked
protocol, works out which ones still record no token, and ranks them by
what their launch would be worth — then shows the board as a web
dashboard with a detail view and a farm plan for each protocol.

## The model (radar-2)

For each protocol the implied value is:

```
implied = TVL x 0.25 x growth factor x maturity factor
growth factor   = 1 + 0.75 x clamp(change_7d, -60, 150) / 100
maturity factor = 0.5 + 0.5 x min(age in days, 1095) / 1095
```

Age counts from the listing date to the snapshot date; an unknown listing
date counts as 365 days. A protocol is live-token when the snapshot
records a market cap for it; otherwise it is pre-token. The board holds
200 rows: the 40-protocol watchlist plus the 160 highest-valued other
eligible protocols. A protocol is board-eligible when it records no token
and is not a wrapped, staked, bridged, managed-curator or exchange-house
product (judged by category and name pattern, never by a list of slugs).
The live-token protocols are listed separately
for comparison. An implied value is the model's own claim, never a
promise that a token will launch.

Each board row carries a 7-step farm plan: prepare, fund, first
interaction, weekly repeat, scale up, exit plan, track and record. Every
step names its cost in dollars and its time. Gas differs by chain and the
first and weekly actions differ by protocol category; no protocol name is
hardcoded into any step.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

`main.ts` needs Node 22.18 or later and the standard library only. It
writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and
`dossier.json` into the output directory. Run it twice and the bytes are
identical.

The dashboard is a static page: open `out/dashboard/index.html`. Click a
column heading to sort, use the filters, click a row for its detail view
and farm plan. Filters and the open detail live in the page address.

## Data

Snapshot: DefiLlama, 14 November 2026 (758 protocols, watchlist of 40).

## Bounty

Built for the token-radar-01 bounty on make.fun
(https://make.fun/bounty/token-radar-01). License: MIT.

<sub>Entered on [make.fun](https://make.fun/?ref=c0gfm419&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
