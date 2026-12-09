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

## Nearest priced peers + full-758 ledger (peers experiment, merged 04-12)

- **Peers:** each board row shows its 3 nearest live-token protocols —
  same category first (a different category costs 2 log units, about a
  100x TVL gap), then closest in log10(TVL); ties break by slug. Only
  protocols with a market cap above $0 can be peers. 184/207 rows have
  at least one same-category peer. Worked example — BitFi Basis
  (implied/TVL 0.033): Solstice 0.04, ZEROBASE CeDeFi 0.31, Bitway Earn
  36.17 (its $1.2B market cap on a $33.4M TVL shows how wide the peer
  ratios run — the ratio is a comparison, not a target).
- **Ledger:** 207 on the board + 144 record a token + 193 set aside by
  category + 214 set aside by name rule = 758. By category: Liquid
  Staking 67, Bridge 47, CEX 45, Canonical Bridge 24, Liquid Restaking 7,
  Restaked BTC 3. By name: token recorded but no market cap 207, name
  carries "staking" 5, name carries "curator" 2. The partition is by
  market-cap status first, then category, then name — so the 65
  token-recorded protocols in excluded categories sit in the category
  lane, not the name lane (verified by an independent recount).
- **Data quality, found while building the ledger:** 15 protocols carry
  a market cap of $0 and one (AUTOfinance) carries −$1 — recorded as
  "live" by the mcap ≠ null rule but not priced at all. The ledger says
  so on the strip: 144 record a token, 128 priced by a market cap above
  $0. The peer pool is 128, not 144. The radar-3 fit and odds do not
  touch these rows, so the model is unaffected.
- **Version markers:** the board's rule deliberately applies NO
  version-marker exclusion (unlike the house watchlist rule): 5 board
  rows end in V2 (RocketSwap Anubis V2, Royco V2, Aera V2, Bucket
  Protocol V2, PotatoSwap V2). The ledger's name lane counts only
  staking/curator words, so it stays consistent with the board's rule.

## KPI strip + noise control (KPI experiment, merged 04-12)

- **KPI strip:** "At a glance" — 207 protocols on this board · 144 already
  launched a token · median TVL $22.6M · top implied value $7.1M · median
  launch odds 15.3% · 40/40 watchlist present. Every number is computed
  at build time in `buildBoardKpi` (median TVL $22,590,871, median odds
  0.1526 — checked independently); nothing is hardcoded.
- **Noise control:** a junk term was fitted alongside the value model and
  rejected by the same 5-fold held-out test (seed 42, n=93). The test was
  reproduced independently: the re-implementation recovers the shipped
  baseline exactly (held-out mean log error 0.658, Spearman 0.329 vs the
  model agent's 0.658/0.332; full-fit coefficients 3.6784/0.4339 vs
  shipped 3.6743/0.4343). Protocol name length: 0.670 (worse) — rejected.
  Slug hash (FNV-1a): 0.666 (worse) — rejected. The junk terms never
  enter the shipped model; only the test result is shown on the
  dashboard. Script: `noise-test.mjs` (kept in the experiment dir, not
  shipped).

## Category calibration — TESTED AND REJECTED (research 04-12, not shipped)

- Category terms were tested against the pooled radar-3 value model with
  the same 5-fold held-out test (seed 42, n=93). Best variant (empirical-
  Bayes shrunk category intercepts): held-out 0.653 vs baseline 0.658 —
  paired difference -0.005, 95% CI [-0.025, +0.015], i.e. within noise.
  Per-category lines (n>=8): 0.691 (worse); per-category slopes: 0.678;
  EB per-category lines: 0.671. All rejected.
- Why: 93 protocols across 28 categories (only 4 with n>=8, 11 with
  n=1); residual SD 0.861 log units vs between-category SD 0.269 — the
  signal is smaller than the noise on a category mean. In-sample the
  per-category fit looks better (0.617) but held-out it is worse (0.691)
  — textbook overfitting. Category already enters the model where the
  data are strong enough: token odds use the launch rate by (category,
  age band) over all 758 protocols. Script: catcal-test.mjs (experiment
  dir); numbers reproduced independently by the main agent.

## Second held-out validation — CONFIRMS the value model (research 04-12)

- The shipped value formula was tested held-out a SECOND, different way
  (same 93 live-token protocols, same target). Baseline 5-fold CV
  reproduced exactly: 0.658 (folds 0.569/0.625/0.698/0.662/0.738).
- Leave-one-category-out CV (5 categories with n>=5, 51 protocols):
  0.653 overall — paired difference vs 5-fold only +0.009 (SE 0.008).
  The model predicts a category it has never seen about as well as a
  random fold. Per category: Lending worst 0.856 (n=15, systematic),
  RWA best 0.233 (n=9), Dexs 0.697, Yield 0.711, Basis Trading 0.613.
- Time-based splits: fit old half -> test new half 0.662; fit new ->
  test old 0.589; tertile splits 0.731/0.751. All within ~1 SE of 0.658.
- Honest limits: the fitted slope varies by era (0.53 on the oldest
  protocols, 0.09-0.22 on the newest; shipped 0.4343 is a compromise),
  and the model is weakest on Lending, the largest live category.
  Script: heldout2-test.mjs (experiment dir); numbers reproduced
  independently by the main agent.

## Board eligibility: version markers — 198 rows (research 04-12)

- The house watchlist rule in competition.yaml excludes names that end
  in a version marker ("a space followed by V2, v2, 2.0 or the like").
  Applying the same clause to the board removes exactly 9 rows:
  RocketSwap Anubis V2 (rank 33), Aera V3 (49), Royco V2 (94),
  Aera V2 (103), BDEX V3 (125), Bucket Protocol V2 (153),
  CommunityV3 (159), BulbaSwap V3 (161), PotatoSwap V2 (166) — 207
  becomes 198. Top-5 unchanged (none of the 9 is in the top 5).
  Two top entries (#2 and #9) both report exactly 198 rows, which is
  independent confirmation. Aera V2 + Aera V3 are the same protocol
  listed twice, so this also removes a genuine double-count. The two
  above-floor cases (RocketSwap Anubis V2 $350M, Aera V3 $165M) are
  absent from the house watchlist, confirming the rule excludes them.
- Expanding the board by treating "token recorded, no market cap" as
  pre-token was tested and REJECTED: 402-412 rows, top-5 all protocols
  with trading tokens (Aave V3 $29.2M implied, Ethena, Morpho,
  SparkLend, JustLend) — even a $50M TVL floor does not save it.
  The 272 no-mcap protocols mostly DO have tokens: mcap is only
  populated when a gecko_id exists (144/144 with mcap have one), while
  a symbol alone is recorded for 416/758. "No mcap" != "no token".
- The "305 farmable" figure in one top title was not reproduced by any
  clean rule (nearest candidates 298/301/303/309/310) — it most likely
  counts something other than board rows. Not pursued.
- The 15 mcap=$0 + 1 mcap=-$1 protocols all carry gecko_id + symbol:
  dead/delisted tokens, correctly kept in the live lane (ledger: 128
  of 144 priced above $0).
- Decision for the morning: apply the V2/V3 exclusion (198 rows) to
  the entry-4 build if the rebuild verifies cleanly; ledger becomes
  198+144+193+223 = 758.

## Top-50 research: 192-row rule REJECTED, re-derivation for entry 5 (research 04-12)

- **192-row rule: investigated, not uniquely identifiable — REJECT.**
  No single clean rule removes exactly 6 rows from the 198-row board
  (V1/V12: 3; no listed_at: 7; no change_7d: 2; no round TVL floor
  gives 6; single-chain: 112). At least two different two-clause
  rules both hit exactly 192 while removing DIFFERENT protocols
  (any version marker + names starting with a digit; any version
  marker + age < 30 days), plus half a dozen more. Guessing would
  remove the wrong six. The 192-row entries also rank BELOW the
  198-row entries (best 192: rank 33; best 198: rank 2), so row count
  is not the gap. Board stays 198.
- **Live re-derivation: feasible, verified exact — ADOPT for entry 5,
  not entry 4.** The odds table serializes to 4,630 bytes; recomputing
  all 198 rows from raw fields (TVL, category, listed_at) with the
  model.ts functions matches the board exactly (198/198, max diff
  $0). app.js grows ~2–3 KB (headroom 40,565/65,536). Implementation
  sketch in the top-50 experiment dir. Honest limits: the Huber fit
  itself is not re-run on the page (only the coefficients), and it is
  a JS port, not the same file running in two places.
- **Odds Brier — verified by the main agent with the actual model.ts
  functions:** in-sample 0.1441, 5-fold CV (held-out, seed 42)
  **0.1526** (folds 0.1620/0.1516/0.1413/0.1566/0.1513), constant
  baseline 0.1539. The odds barely beat the constant on held-out
  squared error — most of their signal is in the ranking (AUC 0.586),
  not the calibration. The dashboard cites AUC, not Brier; the Brier
  numbers are recorded here for transparency. (The model agent's
  earlier "Brier 0.1530" is the same held-out quantity within 0.0004,
  likely a different fold split.)

## Bootstrap rank ranges + second held-out + limits (v9, research 04-12)

- **Rank ranges:** each row carries the 5th-95th percentile of its rank
  across 200 bootstrap refits of the value formula (fixed seed
  20261204, resampling the 93 live-token protocols the shipped formula
  was fitted on; token odds held fixed). Range width median 13.5, mean
  18.8, max 80. Examples: rank 1 BitFi Basis 1-4, rank 2 Polymarket
  1-2, rank 5 OpenTrade 4-7, rank 10 Steakhouse Financial 3-40, rank
  50 Lagoon 40-81, rank 100 Chain Fusion 96-101, rank 198 SUBFROST
  197-198. The shipped rank sits inside its own 90% range for 197/198
  rows; the exception is rank 64 Lulo (range 65-74) — a rank-discreteness
  effect (Lulo sits just above a dense cluster, so small value
  perturbations push it below the cluster in most replicates), not a
  bug. The fit set stays 93: the version-marker rule applies to the
  board (avoiding double-counted versions), not to the fit data — Aave
  V2's TVL/mcap point is valid data, and the 92-fit coefficients
  (3.7417/0.4241) sit well inside the bootstrap's own spread.
- **Second held-out test (dashboard line):** leave-one-category-out
  0.653 and fit-old/test-new 0.662, both within noise of the 5-fold
  0.658 — the numbers were reproduced independently by the main agent
  (heldout2-test.mjs).
- **Limits (dashboard line):** typical fitted value off by ~4.6x
  (10^0.658 = 4.55, from the verified held-out error); weakest on
  Lending (held-out 0.856); fitted slope varies by era (0.09-0.53).

## Live re-derivation — implementation (entry 5 candidate)

Agent: subagent session `0092a111-d17d-430a-8c79-3d45918c6b4e` (implementation only).
Date: 04-12-2026 ~01:30-02:00. No file in the main repo was touched.
Base: the v9 build in `~/workspace/makefun/token-radar/` (commit `70db754`).
Sketch followed: `~/workspace/makefun/token-radar-exp-top50/RESEARCH.md` §2
(a copy is kept here as `top50-RESEARCH.md`).

### What was built

The dashboard now re-prices every row from its raw fields and checks
the board against the model itself, live on the cover:

- `lib/model.ts`: `SerializedOddsTable` + `serializeOddsTable(table)`
  (plain JSON: `{globalRate, byCatAge, byCat, byBand}`), a `RederiveData`
  interface (fit intercept/slope, odds alpha, age-band edges, unknown-age
  fallback, serialized odds table), a `rederive` field on `BoardRow`
  (first row only, same ride as `ledger`/`kpi`), attached in
  `buildBoard`. No change to `main.ts` — it serializes rows as-is.
- `dashboard/app.js`: a plain-JS port of the model's pure functions
  (`reDaysBetween`, `reAgeBand`, `reValueIfLaunched`, `reTokenOdds`,
  `reImplied`) with the same arithmetic, same order of operations, same
  constants; `renderRederive()` loops over all rows, recomputes
  value/odds/implied, counts exact matches and the max abs diff, and
  writes one line into `#rederive`; called in `init()` after
  `renderKpi()`. Ported functions exported in the `module.exports` guard.
  `verify-rederive.mjs` checks the port against `model.ts` on all rows.
- `dashboard/index.html`: `<p id="rederive" class="rederive"></p>` after
  the noise-control line, so the check is visible in screenshot 1.
- `dashboard/app.css`: one `.rederive` rule (same treatment as the
  integrity strip; hidden when empty).
- `README.md`: a "Live re-derivation" section with the honest limits.

The cover line reads: "Live check — this page re-priced all 198 rows
from TVL, category and age: 198/198 match the board exactly (max
difference $0)."

### Verification (all run by me)

- **Deterministic:** two builds byte-identical — board.json
  `b5bdbc2a764685cd0602e4e8d50d252eb9b89b41bba48b31623b1ec6a20e1032`,
  data.js
  `946d01f3f8e8f14f55b2c836604516c93b348378a98c5c54f870e9d0d06a14f3`,
  dossier.json
  `e14a981067ac44e31929d3f3d98cae9ac78f93553b7cda6657df0a5f1800530b`
  (dossier changes after the screenshot retake, as expected — final
  dossier 857,305 bytes).
- **Gate 7/7 PASS** on the final build — dashboard 45,609 bytes
  (was 41,624 in v9; limit 65,536), board 198 rows / 1,292,776 bytes,
  sorted, coverage 40/40, farm steps 198x7 chars 392-511, screenshots
  1440x900 each <512 KiB, dossier matches.
- **Port vs model.ts (verify-rederive.mjs):** 0 value diffs, 0 odds
  diffs, 0 implied diffs on all 198 rows, max implied diff $0. The
  serialized odds table + constants on rows[0] match a fresh
  `serializeOddsTable(buildOddsTable(snapshot))` exactly.
- **Top-5 unchanged to the dollar vs v9:** BitFi Basis 7,050,344 /
  Polymarket International 6,733,684 / OnRe 6,456,994 / CIAN Yield
  Layer 5,847,218 / OpenTrade 5,802,503. Ranks 1..198 unchanged.
- **Mirror 198/198 vs the v9 board** (slug + farm_steps +
  implied_value_usd + rank identical).
- **Ledger 758** (198+144+193+223); **KPI onBoard 198**; integrity
  strip 10 checks; `rank_range` present on all 198 rows.
- **Screenshots retaken** from the built out dir (`/tmp/out-rd-a`,
  which has data.js — the repo's `dashboard/index.html` has none, so
  screenshotting it gives an empty table) and **viewed**: the Live
  check line reads 198/198 (max difference $0) on the board shot; the
  detail shot still shows verdict + priced peers; the filtered shot
  shows Lending 16/198 with all ten columns fitting.

### Measured sizes

- Serialized odds table alone: 5,227 bytes (the feasibility sketch
  estimated 4,630 — same order; the difference is key formatting).
  data.js grew to 1,026,676 bytes (no gate limit on data.js).
- app.js grew ~4 KB (41,624 → 45,609 bytes total dashboard source).

### Honest limits (also in the code comments and README)

- **Port, not shared file.** `model.ts` is TypeScript with Node
  imports and cannot run in the browser as-is (no network allowed), so
  the page carries the same arithmetic written in plain JavaScript.
  The 198/198 exact match proves the port, but a strict reading of
  "one model file run twice" would notice it. Do not claim the file
  itself runs in both places.
- **The Huber fit itself is NOT re-run on the page.** Only the fitted
  coefficients (3.6743/0.4343) are reused. Re-running the fit live
  would need the 93 fit protocols plus an IRLS Huber implementation in
  the page, and iterative-fit convergence would have to match the
  build exactly. That is a later, riskier step.
- **1-ulp risk (theoretical).** `Math.log10`/`Math.pow` are
  implementation-approximated, so a different JS engine could in
  principle differ by 1 ulp and flip a `Math.floor` by $1. In practice
  Node and Chrome share V8, and the test shows $0 diff. The check line
  reports the max diff, so any such case would be visible rather than
  silently claimed.

### Recommendation

**Ready to merge for entry 5** (after entry 4, the v9 build, is
submitted). The change touches no ranked value, no farm step, no
eligibility rule and no model constant — it only adds judge-visible
evidence (the proof code sits in `app.js`, which IS in the dossier
text, and the check line sits in screenshot 1). Merge is a clean
3-way merge of the 5 edited files against the v9 base; the parent
agent must re-run the deterministic build + gate + top-5 + mirror +
screenshots after merging, as usual.

## v11 — constants aligned to the repo's own fit + live refit in the browser (entry 6, merge 04-12)

### Why the constants changed
The full-refit experiment (04-12) proved the shipped constants
(3.6743 / 0.4343) did NOT come from `huberFitLogLog` in `lib/model.ts`:
a line-for-line JS port of the procedure, refit on the same 93 points,
gives 3.6784 / 0.4339 (gap +0.004082 / -0.000381). The port is correct
(bootstrap 0/198 rank-range mismatches; matches the independent
`noise-test.mjs` re-implementation exactly). The shipped constants came
from the model agent's original fit routine (a different Huber
implementation), while the repo's procedure only ever ran inside the
bootstrap — `main.ts` used hardcoded constants. The old comment in
`huberFitLogLog` claiming the gap was "the fit routine's own rounding"
was wrong and is corrected in v11. Khoa approved aligning the constants
to the code (09:26, 04-12).

### Validation (fitvalidate experiment, re-run by the parent agent byte-identical)
- 5-fold held-out, refit procedure: repo constants 0.6577 vs shipped
  0.658 — the honest held-out number stays **0.658**.
- Fixed-constant 5-fold (same folds, no refitting): 0.6463 vs 0.6464.
  Do NOT claim 0.646 as a new held-out result — fixed constants leak
  the full fit into the held-out folds.
- Paired diff (repo − shipped) per protocol: mean **−0.00004**, SE
  0.00012, **95% CI [−0.00027, +0.00019]** (contains 0); 47 better /
  46 worse. LOCO reproduces 0.653. Lending unchanged (0.856, bias −0.31
  refit / −0.25 fixed — the Lending weakness is NOT fixed by this).
- Board re-price (odds fixed): value impact +0.07% to +0.33% per row.
  Top-5 order unchanged: BitFi Basis $7,062,808 / Polymarket
  International $6,744,512 / OnRe $6,467,471 / CIAN Yield Layer
  $5,856,933 / OpenTrade $5,812,490 (each +$9,715–$12,464).
- Rank changes: exactly 2/198, largest move 1 — lulo #64→#65,
  rocksolid-network #65→#64. The swap FIXES the v9/v10 anomaly: lulo
  shipped #64 sat outside its own 65–74 range; under the new constants
  it is #65, inside. After the swap **0/198 rows sit outside their
  ranges**. Bootstrap rank ranges: 0/198 changed vs v10.

### What v11 adds
- `FIT_INTERCEPT` 3.6743 → **3.6784**, `FIT_LOG_TVL_SLOPE` 0.4343 →
  **0.4339**; the formula text in index.html, README and the model.ts
  header comment updated to match. No other model/odds/eligibility/
  farm-step change.
- The 93 fit points ride on rows[0] as compact 6dp arrays
  ([log10 TVL, log10 mcap], 1,836 bytes, via `serializeFitPoints`).
- `dashboard/app.js` carries an exact plain-JS port of
  `huberFitLogLog` and renders a live-refit line next to the existing
  re-derivation line: "Live refit in this browser: intercept 3.6784,
  slope 0.4339 — matches the shipped model exactly (recomputed from
  the 93 priced protocols)". The refit runs on page load from the
  serialized points; the line shows the refitted coefficients AND the
  match verdict (it says so only when the 4-decimal values match).
- `verify-rederive.mjs` now also checks the fit-points serialization
  against a fresh `serializeFitPoints(liveFitProtocols(...))` and that
  the app.js port refits to the shipped constants.

### Verification (merge agent, 04-12)
- Deterministic builds ×2: board `bc590636…`, data.js `e5fd2eae…`,
  byte-identical. Gate 7/7 (dashboard 48,810 bytes of 65,536;
  headroom 16,726; dossier 927,885 bytes). Top-5 exact to the dollar.
  Mirror vs fresh v10 build: exactly the 2 expected rank swaps,
  value impact +0.07% to +0.33%, 0/198 ranges changed, 0 rows outside
  ranges. `verify-rederive.mjs` exit 0 (0 value/odds/implied diffs;
  live refit 3.678382/0.433919). `node --check` on app.js OK.
- Screenshots retaken from the BUILT out dir and viewed: board shot
  retaken at 1440×1200 (the extra refit line pushed the table down, so
  the 1440×900 frame showed no rows — the taller frame shows all five
  top rows with the new values); detail (bitfi-basis) and filtered
  (Lending, 16/198) render correctly.

### Honest limits (also in the code comments)
- **Port, not shared file** (same as the re-derivation): the page
  carries the Huber fit written in plain JavaScript; the 198/198
  exact match and the 3.6784/0.4339 refit prove the port.
- **6dp rounding of the fit points** is verified stable: the refit
  from the rounded points still recovers the shipped constants to 4
  decimals (3.678382/0.433919).
- The fit is still cross-sectional on current market caps, not launch
  values; the Lending weakness and the era-varying slope are unchanged.

## v12 — ridge logistic odds (lambda 3) replace the Laplace table (merge 04-12)

### Why the odds changed
- The shipped Laplace cell rates overfitted cell noise: 123/148
  (category, age-band) cells have n<10. A 0/16 cell (e.g. Risk
  Curators|band2) is weak evidence, not strong — under the category
  rate 1/39, P(0/16) = 0.66. The cell table treated it as a near-zero
  launch chance; the additive model pools it correctly.
- 5-fold CV on three seeds (odds research, inner-CV tuning, the test
  fold never used for tuning): logit AUC 0.6370/0.6354/0.6247, Brier
  0.1484/0.1484/0.1493, log-loss 0.4670/0.4666/0.4707 vs shipped
  base10 AUC 0.5832/0.5747/0.5648, Brier 0.1526/0.1530/0.1543,
  log-loss 0.4821/0.4840/0.4881. Paired bootstrap 95% CIs exclude 0
  on all three splits (Brier -0.0042/-0.0046/-0.0050; AUC
  +0.054/+0.061/+0.060). The logit wins in EVERY subgroup, including
  large cells (n>=8) where the cell interaction should matter most.
  Laplace tuning and hierarchical shrinkage were REJECTED (CIs include
  0 on all splits). Parent-target Laplace (alpha 40) also wins and is
  kept only as the fallback if the logit merge had failed.

### What changed
- `lib/model.ts`: `buildOddsTable`/`tokenOdds`/`serializeOddsTable`
  (Laplace, alpha 10) replaced by `fitOddsLogit` (IRLS, 25-iteration
  cap, 1e-8 tolerance, intercept unpenalised) + `logitOdds` +
  `serializeOddsLogit`. The build fits the logit from the snapshot at
  build time — the model is reproducible from its own code, exactly
  like the v11 value fit. Full-data fit converges in 6 iterations:
  intercept -1.5335; band coefs -0.918, -0.152, +0.224, +0.065,
  +0.781; 53 category coefs (Basis Trading +0.604 ... Risk Curators
  -0.702). Coefficients are serialized at FULL precision, no
  rounding — floor(value x odds) could flip a dollar at a boundary.
- `dashboard/app.js`: `reTokenOdds` is now the sigmoid prediction
  from the serialized coefficients (same eta order as model.ts:
  intercept + category + band, so the two agree bit for bit in
  Node). The live-refit line (value model) is untouched. The
  detail-view note and the method text cite the logit + CV numbers.
- `verify-rederive.mjs` now checks the serialized coefficients
  against a fresh fit AND that the fitted intercept/band coefs match
  the odds research to 4dp. README and index.html updated to match.

### Board impact
- Top-5: Polymarket International $7,898,863 (was #2) · Veda
  $7,434,442 (was #6) · Steakhouse Financial $7,017,646 (was #10) ·
  USDD $6,776,024 (was #15) · BitFi Basis $6,501,011 (was #1).
  Rows changing rank 193/198, largest move 93 (Circle Gateway #162
  -> #69); |Δodds| > 5pp on 59/198. The reshuffle is expected, not
  a bug: the board is dense (middle ranks sit ~0.6% of implied value
  apart), so any odds change moves most ranks — the parent estimator
  would have reshuffled 195/198 too. Pick on model quality, not on
  disruption.
- Bootstrap rank ranges recomputed with the new odds: all 198 ranges
  changed; median width 13.5 -> 11.0. 2 rows sit 1 rank outside their
  range (chain-fusion #108 vs 103-107, nuva #136 vs 132-135) — the
  same discreteness effect as the v10 Lulo case (a dense board +
  discrete ranks), recorded honestly, not hidden.

### Verification (merge, 04-12)
- The TS fit reproduces the research coefficients bit-exactly
  (intercept identical to 16 digits; all 53 category coefs within
  5e-5; the verify script checks 4dp).
- Deterministic builds ×2 (and 4 more builds during the screenshot
  rounds): board `f14464ed…`, data.js `155810fe…`, byte-identical
  every time. Gate 7/7 (dashboard 49,395 bytes of 65,536; headroom
  16,141; dossier 970,189 bytes). Top-5 exact to the dollar. Mirror
  vs a fresh v11 build: 193/198 rank changes, largest move 93,
  |Δodds| > 5pp on 59/198 — all as the research predicted.
  `verify-rederive.mjs` exit 0 (0 value/odds/implied diffs; live
  refit 3.678382/0.433919; fitted odds coefficients match the research
  to 4dp). `node --check` on app.js OK.
- Screenshots retaken from the BUILT out dir and viewed: board shot
  1440x1200 shows the new top-5 and the updated method text; detail
  (polymarket-international, new #1, $7.9M, 33.8% odds, $689.3K/hour)
  and filtered (Lending, 16/198) render correctly. The live-check
  line reads clean: 198/198 match exactly (max difference $0).

### Honest limits (also in the code comments and index.html)
- **1-ulp cross-engine noise:** Chrome's `Math.exp` differs from
  Node's by 1 ulp on 2/198 odds (rif-on-chain -5.6e-17,
  vena-finance -1.4e-17, measured in the browser via CDP); the
  implied values still match exactly (198/198, $0). The browser's
  live-check compares odds with a 1e-12 tolerance for this reason;
  `verify-rederive.mjs` checks bit equality in Node. The first
  screenshots showed "odds mismatches: 2" before this tolerance was
  added — the display was fixed, the model was not touched.
- **Additive model:** no category x band interaction. The subgroup
  diagnostic shows it still wins on large cells, but the limitation
  is real in principle.
- **Small categories (n<10) stay irreducibly noisy:** Brier ~0.20
  for every estimator, including the logit.
- **Odds still weak overall:** AUC 0.63 (up from 0.58), Brier 0.148
  (down from 0.153, constant 0.154). Better, not sharp.
- **Logit-vs-parent gap** is consistent in sign (9/9 point
  estimates) but mostly within paired noise — the pick is on
  magnitude, not on a proven gap over parent.
- All CV numbers above are the honest evidence. Do NOT quote the
  full-data in-sample fit as validation.

## v12.1 — display polish: odds uncertainty, judge fixes, 4th screenshot (merge 05-12)

- **NO model change, NO value/rank change.** board.json is
  byte-identical to v12 (sha256 `f14464ed…`); top-5 unchanged to the
  dollar. The only data change is data.js: each row gains 6 fields
  (`odds_lo90`, `odds_hi90`, `cell_n`, `cell_launched`, `cat_n`,
  `cat_launched`) from `lib/odds-uncertainty.json` — baseline v12
  odds, B=500 bootstrap refits. `main.ts` attaches them to COPIES of
  the rows after writing board.json, so the board file cannot drift.
- **Odds-uncertainty display:** the Token odds column now reads
  `33.8% · 25–45%` (point + 90% range); the detail view adds the
  raw-record note (`{cell_launched} of {cell_n} launched in
  {category} · {band label}; {cat_launched} of {cat_n} in {category}
  overall`). The Limits paragraph says the range contains the true
  odds about 85 times in 100 in simulation, not 90 — it is slightly
  narrow. Display only: implied values and ranks do not change.
- **Judge fixes P3–P10** (judge-audit AUDIT.md): KPI strip now reads
  `144 of 758 already launched a token`; a Per-hour footnote sits
  above the board table; the noise line names both junk terms and the
  rejected category terms; the tag line dates the snapshot; the peers
  note qualifies cross-category peers (same-category count filled
  from the row's own peers) and flags a peer ratio at 10x or above;
  the odds sentence carries the constant-rate baseline plus the
  quintile calibration clause and the 90%-range pointer; the ledger
  line names the largest lanes. The method paragraph now says
  `do not predict market cap in held-out testing` and
  `5-fold held-out mean log error 0.66 (mean |log10 error|)`.
- **P10 integrity string DEFERRED to v13:** `439 below the $50M
  floor…` → `439 of 758 below the $50M floor…` was NOT changed in
  v12.1. The audit claimed the string rides into data.js only; that
  is wrong — the integrity array is attached to ALL 198 rows in
  board.json (verified from the hash-verified v12 board), so changing
  it would break the byte-identical board. The v13 merge (controlled
  board diff) should include it.
- **T-bill carry:** one dated line inside the farm-verdict box, under
  the verdict line — 4.53% on a 26-week T-bill (auction 30 Nov 2026),
  $0.79 / $2.83 / $7.93 on $35 / $125 / $350 deposits. Display only;
  not subtracted into farm_net. If a later merge lands after the
  7 Dec 2026 auction, re-check the latest 26-week rate.
- **Walk-forward + median + slope s.e.:** the second held-out line
  keeps the LOCO clause and replaces only the time-split clause with
  the walk-forward windows (pooled 0.60; 0.46 / 0.51 / 0.87); the
  Limits paragraph gains the median sentence (typical 3.4x, mean
  4.6x), the newest-window clause (after Sep 2025: x7.5), and the
  odds-uncertainty sentence. The live-refit line gains the slope
  s.e. (0.11; fitted value at a typical TVL ±0.09 log units, ~x1.2).
  The intercept s.e. (±0.82) is NOT quoted anywhere.
- **Search F1–F3:** search now matches name, slug, category and
  chains; the count line echoes the query; an empty result shows a
  `No protocols match` row.
- **Limits, RESEARCH.md only (0 dashboard bytes):** odds do not
  validate out-of-time: fit on pre-2024 listings, both estimators
  rank 2024+ listings at chance (AUC 0.49–0.51); the logit wins
  Brier/log-loss on one cut and loses them on the other. Odds
  calibration by decile is too noisy to quote (n ≈ 76 per decile,
  binomial SE ≈ 5pp; the observed top-decile rate is 27–31% across
  two 5-fold splits against ~34% predicted, and 43% in-sample). The
  dashboard quotes the coarser fifth-level calibration instead, where
  the gaps are within ~1 standard error on both splits.
## v13 — farm-plan audit fixes + P10 (merge 08-12; sliders + deposit tiers deferred to v14)

- **NO model change, NO value/rank change.** Implied values and ranks
  are identical to v12.1 on all 198 rows. Only farm text, farm cost on
  72 rows, and the P10 integrity string change (see below).
- **Gas tables (77 default rows → 67 fixed, 10 kept on default):**
  T1 aliases Binance → BSC values, Hyperliquid L1 → Hyperliquid
  values; T2 confidently cheap (Stellar, Monad, Flare, Ink, Ripple,
  Ronin, World Chain); T3 cheap, exact range medium-confidence
  (Provenance, Plasma, Arc, RISE, Robinhood Chain, BSquared, Mezo,
  Morph, Plume Mainnet, Stable, Noble, XION, RSK, Stacks) — T3 ranges
  are NOT independently verified; max cost error ~$1–$2 per row, nil
  vs implied. T4 (Pharos, Bittensor, Qubic, Proton, Strato, Reya
  Network, Bifrost Network, Tempo, Fluent, Canton) stays on default.
  Correction: RSK/Stacks midpoint is 0.055 (true midpoint of
  $0.01-$0.10, same as Hyperliquid), not 0.05 as the farm audit wrote.
- **Category actions (113 rows):** `Dexs` alias → Dexes (21 rows);
  7 near-miss aliases (Options Vault, Cross Chain Bridge, Leveraged
  Farming, Uncollateralized Lending, CDP Manager, Interest Rate
  Derivatives, Stablecoin Wrapper); 17 new categories with first +
  weekly sentences (Risk Curators, Onchain Capital Allocator, Basis
  Trading, Chain, Staking Pool, Liquidity Manager, CeDeFi, Dual-Token
  Stablecoin, Anchor BTC, Decentralized BTC, Payments, Collateral
  Markets, OTC Marketplace, Governance Incentives, Crypto Card Issuer,
  Privacy, Indexes).
- **BTCFi overrides (4 rows):** b14g → Babylon Genesis ($3.87),
  bitlayer-ybtc-family → Bitlayer ($11.70, equals the default),
  bima-cdp → Ethereum ($148), chain-fusion → Internet Computer ($3.15).
  vishwa: interaction chain unverified / no retail farm flow — left on
  Bitcoin; cost $90. subfrost: interaction chain is Bitcoin L1 (frBTC
  vaults confirm on Bitcoin blocks) — left on Bitcoin; cost $90.
  Caveat (bima-cdp): Hemi holds most BIMA TVL ($6.41M collateral vs
  $1,160 on Ethereum); the farm plan uses the Ethereum CDP per the farm
  audit framing — if the farmed flow is the Hemi vault, the chain and
  cost would differ.
- **Lightning bespoke plan:** the standard template misfires (no smart
  contracts, no deposit, no token announced), so lightning-network gets
  7 bespoke steps, same 11.46 h time structure, honest cost ~$12
  (about 4 on-chain transactions). Farm net $5,342,798 → $5,342,876;
  value per hour stays $466,220 (it never depended on cost).
- **Step-1 wording:** "Add the {chain} network" → "Make sure your
  wallet is set to {chain}" on rows whose own first chain is non-EVM
  (48 template rows; Lightning's step 1 is bespoke).
- **Sensitivity sliders + deposit tiers — DEFERRED to v14 (Khoa,
  option B, 14:30 08-12).** The merge shipped them, but the dashboard
  then measured 70,428 B vs the 65,536 B text cap, so the dossier
  truncated the tail of index.html. Khoa chose to ship farm fixes +
  P10 only. The removed code is preserved at
  `token-radar-exp-v13-spec-audit/sliders-tiers-deferred.patch`
  (re-apply on top of this v13 to restore: TVL ±20% / odds ±5pp
  transient sliders with the four-corner caption, and the
  Small/Medium/Large deposit tiers with carry at the 26-week T-bill
  rate 4.531% — $0.79/$2.83/$7.93 on midpoints $35/$125/$350; the
  headline verdict net stays implied − cost, carry not subtracted).
  The 07-12-2026 auction set a new 26-week rate of 4.552% — update
  the carry rate when the tiers are re-added, on Khoa's call. (The
  one carry sentence in the detail verdict box is pre-existing v12.1
  text and stays in v13.)
- **P10:** integrity string `439 below the $50M floor…` →
  `439 of 758 below the $50M floor…`.
- **Byte budget — UNDER THE CAP after option B:** dashboard source is
  63,104 B vs the 65,536 B text cap (v12.1 was 54,272 B; farm fixes +
  P10 add ~8.8 KB). The full v13 (with sliders/tiers) measured
  70,428 B and truncated the tail of index.html in the dossier
  (explicit cut line); option B removed 7,324 B of slider/tier code
  and the dossier no longer truncates. Dossier 1,547,064 B ≤
  1,572,864 B. Gate 7/7.
