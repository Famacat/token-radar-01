# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Famacat/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Famacat/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads a DefiLlama snapshot of every tracked
protocol, works out which ones still record no token, and ranks them by
what their launch would be worth — then shows the board as a web
dashboard with a detail view and a farm plan for each protocol.

## The model (radar-3)

For each protocol the implied value is an expected value:

```
value_if_launched = 10 ^ (3.6743 + 0.4343 x log10(TVL))
token_odds        = smoothed launch rate for the protocol's category
                    and age band, from the snapshot's own launch record
implied value     = value_if_launched x token_odds
```

The value formula is fitted, not hand-set: a Huber robust log-log
regression on the 93 live-token protocols in the snapshot that would be
board-eligible if they had no token. 5-fold held-out: mean |log10 error|
0.66, against 0.75 for the old hand-set formula (TVL x 0.25 x growth x
maturity). The growth and maturity terms were tested and dropped — the
7-day change and the age do not predict a market cap held-out. Age still
matters: it predicts whether a token launches at all (3% under 180 days,
29% past 3 years), so it feeds the odds. The odds are Laplace-smoothed
(alpha 10) launch rates by (category, age band), falling back to the
category rate, then the age-band rate, then the global rate 0.190
(144 of 758 protocols have launched); held-out AUC 0.586, Brier 0.1530
against 0.1539 for the constant global rate — a real but modest signal.
Full fit notes, tables and limits: RESEARCH.md.

Age counts from the listing date to the snapshot date; an unknown listing
date counts as 365 days. A protocol is live-token when the snapshot
records a market cap for it; otherwise it is pre-token. The board holds
207 rows: every board-eligible pre-token protocol, including the
40-protocol watchlist. A protocol is board-eligible when it records no
token and is not a wrapped, staked, bridged, managed-curator or
exchange-house product (judged by category and name pattern, never by a
list of slugs). The live-token protocols are listed separately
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
