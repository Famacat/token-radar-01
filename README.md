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
value_if_launched = 10 ^ (3.6784 + 0.4339 x log10(TVL))
token_odds        = ridge logistic regression on the protocol's
                    category + age band (lambda 3), fitted on the
                    snapshot's own launch record
implied value     = value_if_launched x token_odds
```

The value formula is fitted, not hand-set: a Huber robust log-log
regression on the 93 live-token protocols in the snapshot that would be
board-eligible if they had no token. 5-fold held-out: mean |log10 error|
0.66, against 0.75 for the old hand-set formula (TVL x 0.25 x growth x
maturity). The growth and maturity terms were tested and dropped — the
7-day change and the age do not predict a market cap held-out. Age still
matters: it predicts whether a token launches at all (3% under 180 days,
29% past 3 years), so it feeds the odds. The odds are a ridge logistic
regression on one-hot category + age band (lambda 3), fitted at build
time on all 758 protocols (144 have launched); 5-fold held-out on three
splits: AUC 0.637/0.635/0.625, Brier 0.1484/0.1484/0.1493, against
0.583/0.575/0.565 and 0.1526/0.1530/0.1543 for the old Laplace-smoothed
cell rates it replaced — and 0.154 for the constant global rate. The cell
table overfitted cell noise (a 0/16 cell is weak evidence, not strong);
the additive model pools correctly. Still weak overall (AUC 0.63), and
small categories stay noisy. Full fit notes, tables and limits:
RESEARCH.md.

Age counts from the listing date to the snapshot date; an unknown listing
date counts as 365 days. A protocol is live-token when the snapshot
records a market cap for it; otherwise it is pre-token. The board holds
198 rows: every board-eligible pre-token protocol, including the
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

## Integrity strip and the farm verdict

The dashboard shows a data-integrity strip under the model explanation:
checks computed from the snapshot at build time — protocols checked,
TVL above $0, duplicate slugs, protocols below the $50M floor the
snapshot metadata states, missing listing dates (counted as 365 days),
market caps without a token id, token ids without a market cap, extreme
7-day changes, watchlist coverage, rows on the board. Checks that find a
real anomaly are flagged in red, not hidden: 439 protocols fall below the
stated $50M floor, 14 carry a gecko_id but no market cap, and one
protocol (Shift DeFi) moved +4448.5% in 7 days. See RESEARCH.md for the
full notes.

Each row also carries the farm plan's economics, computed from the same
numbers the steps state (never by parsing the step text): total cost is
the $3 bridge fee plus one gas payment per transaction — 29 in all over
26 weeks of weekly farming — and total time is 11.46 hours. The farm
verdict is the expected value per hour of farming (implied value divided
by total hours) and the net after cost; the board has a sortable Per hour
column and the detail view shows the verdict. The position size
($20-$500) is not a cost — the deposit comes back.
Two more things let the reader check the model instead of trusting it.
Every detail view names the protocol's three nearest priced peers: the
live-token protocols closest in category and size, with their real market
caps and market-cap / TVL ratios, beside this protocol's implied-value /
TVL ratio. And the dashboard carries a ledger of the whole snapshot:
all 758 protocols accounted for — 198 on the board, 144 live-token,
193 set aside by category (bridges, liquid staking, CEX and the like)
and 223 set aside by name rule (most of them already record a token but
carry no market cap). Nothing in the snapshot is hidden.

## KPI strip and the noise control

The board opens with a KPI strip — board rows, launched protocols,
median TVL, top implied value, median launch odds, watchlist coverage —
every figure computed from the snapshot and the ranked board at build
time, never hardcoded.

The model paragraph also names its noise control: a junk term (protocol
name length) was fitted alongside the value model and rejected by the
same 5-fold held-out test — held-out mean log error 0.670 with it,
0.658 without it. A second junk term (a hash of the slug) was rejected
the same way (0.666). The test can reject what does not work, so a term
that stays in the model earned its place. See RESEARCH.md for the full
test.

## Bootstrap rank ranges

Ranks are point estimates, and the board says how uncertain they are.
At build time the value formula is refitted on 200 bootstrap samples
of the 93 live-token protocols (resampled with replacement, fixed seed
so the build stays deterministic), each row's implied value is
recomputed with its token odds held fixed, and the board is re-ranked.
Each row carries the 5th–95th percentile of its rank across the
replicates — a 90% range shown in its own column. The point estimate
(the shipped rank) never changes. The ranges are honest about the
model's limits: the top rows are tight (rank 1 sits in 1–4), the middle
of the board is loose (median width 14 ranks), and seven mid-board
rows span 60–80 ranks — the board is dense there, so small refits
shuffle it. See RESEARCH.md for the full numbers.

## Live re-derivation: the page checks the board itself

The dashboard does not just display the board — it re-prices it. At
build time the fitted coefficients, the age-band edges, the smoothing
strength and the serialized odds table ride on the board's first row
into `data.js` (the same ride as the ledger and the KPI strip). The
page carries a plain-JavaScript port of the model's pure functions
(value, odds, age) and, on load, recomputes every row's implied value
from its raw fields — TVL, category, listed_at — and counts how many
match the board exactly. The result is printed on the cover:
198/198 match, max difference $0.

Two honest limits. First, this is a port, not the same file running in
two places: `model.ts` is TypeScript with Node imports and cannot run
in the browser as-is, so the page carries the same arithmetic written
in plain JavaScript; a Node verify script checks the port against
`model.ts` on all 198 rows. Second, the page reuses the fitted
coefficients — the Huber fit itself runs only at build time, never on
the page. See RESEARCH.md for the numbers.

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
