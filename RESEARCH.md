# Integrity strip + farm verdict — research notes (04-12-2026)

## Integrity checks (computed from the snapshot at build time)

All numbers below are computed by `buildIntegrity` in `lib/model.ts`
from the sealed snapshot (758 protocols, `as_of` 2026-11-14), never
hardcoded. The strip shows them on the dashboard; failed checks are
flagged, not hidden.

| check | result | passed |
|---|---|---|
| protocols checked | 758 | yes |
| TVL above $0 | 758/758 | yes |
| duplicate slugs | 0 | yes |
| below the $50M floor in the snapshot metadata | 439 | **no** |
| missing listed_at (treated as 365 days) | 113 (75 pre-token, 38 live) | yes (handled) |
| market cap but no token id | 0 | yes |
| gecko_id but no market cap | 14 | **no** |
| 7-day change beyond ±1000% | 1 (Shift DeFi +4448.5%) | **no** |
| watchlist present | 40/40 | yes |
| rows on the board | 207 | yes |

## Findings, stated plainly

- **The $50M floor does not match the snapshot.** The snapshot metadata
  says `floor_usd: 50000000`, but 439 of 758 protocols record a TVL
  below $50M (smallest: $5,007,171). Either the floor was applied to a
  different TVL field at fetch time, or the snapshot was assembled
  differently from what its metadata claims. The model does not depend
  on the floor (it scores every protocol in the file), so nothing is
  filtered on it — but the strip says the mismatch plainly instead of
  repeating the metadata's claim.
- **Shift DeFi moved +4448.5% in 7 days** (TVL $47.6M). An extreme
  outlier; the value formula does not use the 7-day change (it failed
  held-out), so it cannot move the board — but it is a reminder that a
  single week's TVL can be noise, not signal.
- **14 protocols carry a gecko_id but no market cap** (connext, dxsale,
  fraxtal, ichi, kpk, layerbank, linear-protocol, probit-global, proxy,
  the-idols, unitus, vires-finance, yo-protocol, youves). The model
  calls a protocol live-token only when a market cap is recorded, so
  these 14 count as pre-token — but a gecko_id suggests a token exists
  somewhere. If any of them is board-eligible, its farm plan assumes no
  token; the reader should check before farming it.
- **113 protocols have no listing date** (75 pre-token, 38 live) and
  count as 365 days old, per the model's rule. That is 15% of the
  snapshot; the age band — and therefore the launch odds — for those
  rows rests on the fallback, not on a date.
- **4 protocols report no 7-day change** (contango-v2,
  estate-protocol, kinetiq-elysium-bridge, swan-dao). The change is
  shown as "not reported" and is not in the value formula.
- **15 live-token protocols record a market cap of exactly 0** (dead
  tokens; listed in the radar-3 RESEARCH.md). They are live by the
  mcap rule but worth nothing; none is on the board.

## Farm economics — how the verdict is derived

The steps state a cost and a time for each of the 7 steps. The economics
use the same numbers, never by parsing the step text:

- Step times (minutes): 20, 22.5 (15–30), 15, 12.5 a week (10–15), 15,
  30, 10 a week. Steps 4 and 7 recur weekly for **26 weeks** (6 months,
  the plan's own unwind horizon in step 6). Total: 102.5 one-off minutes
  + 22.5 × 26 weekly minutes = 687.5 minutes = **11.46 hours** — the
  same for every row, because the step times do not depend on the
  protocol.
- Step costs: step 1 $0, step 2 $3 (midpoint of the $1–$5 bridge and gas
  fees), steps 3–6 one gas payment each (step 4 once a week: 29 gas
  payments in all), step 7 $0. Gas is the midpoint of the chain's gas
  range (the same range the steps print: Ethereum $2.00–$8.00 → $5.00,
  Base $0.05–$0.20 → $0.125, and so on; an unlisted chain uses the
  default range's midpoint, $0.30). Total cost = $3 + 29 × gas midpoint:
  **$3.44** (cheapest chain) to **$148.00** (Ethereum).
- The position size ($20–$500) is **not** a cost: the deposit comes
  back. Only fees and gas count.
- Verdict: `value_per_hour_usd = implied_value_usd / 11.46`;
  `farm_net_usd = implied_value_usd − farm_total_cost_usd`.

Worked example — **BitFi Basis** (rank 1, first chain Binance, gas
default $0.30): cost $3 + 29 × $0.30 = **$11.70**; hours **11.46**;
expected value $7,050,344 → **$615,213 expected per hour**; net
**$7,050,332.30** after cost.

## Limits, stated plainly

- Total hours are identical for every row (11.46), so the Per hour
  column orders rows the same way the implied value does — its value is
  the $/hour framing, not a new ranking. Cost is the only part that
  varies, and only by first chain.
- The 26-week horizon is an assumption, stated on the verdict itself.
  A reader who farms for 12 months doubles the weekly time (and the gas
  payments) — the per-hour figure would roughly halve.
- The verdict divides an *expected* value (already probability-weighted
  by the launch odds) by hours. It is not a promise of $615K per hour:
  if the token never launches, the realised value is $0 and the cost
  and time are still spent. The detail view says so.
