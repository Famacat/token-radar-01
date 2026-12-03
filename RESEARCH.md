# radar-3 research — how the new model was fitted (04-12-2026)

## Data sources tried

- **Snapshot (used):** the sealed DefiLlama snapshot, 758 protocols, `as_of`
  2026-11-14. Fields per protocol: slug, name, category, chains, tvl_usd,
  change_7d, mcap_usd, listed_at, gecko_id, symbol. 144 protocols record a
  market cap (live token), 614 do not (pre-token).
- **Historical pre-launch data (attempted, NOT obtainable):** the ideal fit
  would pair each launched token's TVL just before launch with its market
  cap at launch. That needs launch dates (CoinGecko market history) plus
  historical TVL (DefiLlama `/protocol/:slug`). A probe call to CoinGecko's
  `/coins/aave/market_chart?days=max` returned **HTTP 401 without an API
  key**, and no key is available; 144 protocols x 2 calls would also be a
  large, fragile job for one night. So the fit below is **cross-sectional**:
  it learns the relation between a live-token protocol's current figures
  and its current market cap, from the snapshot itself. Limitation, stated
  plainly: a current market cap is a realised post-launch value, not a
  launch value, and the live set is selected (only protocols that launched
  and survived with a recorded cap).

## Fit population

Of the 144 live-token protocols, 93 are used for the fit: those that would
be board-eligible if they had no token (same category/name exclusions as
the board: no Bridge / Canonical Bridge / Liquid Staking / Liquid
Restaking / Restaked BTC / CEX, no wrapped/staked/staking/curator whole
word in the name, no exchange prefix). Excluded from the fit: 15 protocols
whose recorded mcap is exactly 0 (dead tokens: ailayer-farm, autofarm,
blazestake, cvault-finance, geth, moneyonchain, multichain, orbit-bridge,
phemex, piku-finance, radpie, realms, sierra-protocol, weex, yieldnest) and
protocols in the excluded categories (their TVL is not comparable — a
bridge's TVL is other people's assets passing through).

## What the data says

- log10(TVL) vs log10(mcap) correlation **0.44** (R2 about 0.19). TVL
  alone explains roughly a fifth of the variance in token value.
- mcap/TVL ratio: median **0.223** over all live protocols, **0.236** over
  the eligible 93 — radar-2's hand-set 0.25 was close to the median. But
  the ratio **falls with size**: bucket medians 0.169 ($50-100M TVL),
  0.403 ($100-300M, n=6, noisy), 0.082 ($300M-1B), 0.017 ($1-3B),
  0.032 ($3B+). The biggest live protocols are staking/restaking infra
  whose TVL is staked assets, not value accruing to the token
  (ssv-network: $10.2B TVL, $29.5M mcap, ratio 0.003). A linear
  TVL x 0.25 formula therefore overvalues the biggest protocols by about
  10x. A log-log fit captures the concavity.
- 7-day change does **not** predict market cap: adding it to the fit
  hurts held-out ranking (Spearman 0.33 -> 0.20). Age does not predict
  market cap either — but age **does** predict whether a token launches
  at all (launch rate 0.03 for age < 180 days, 0.14 for 180-365, 0.20 for
  365-730, 0.17 for 730-1095, 0.29 for 1095+). So age belongs in the
  launch odds, not in the value formula.
- Category matters for value only weakly once TVL is in (category dummies
  add nothing held-out) but matters for launch odds (raw launch rate:
  Basis Trading 0.38, Yield 0.33, RWA 0.27, Lending 0.20, Dexs 0.11,
  Onchain Capital Allocator 0.10, Derivatives 0.08, Risk Curators 0.03).

## Models tested (5-fold CV, seed 42, eligible live n=93)

Target: log10(mcap). Metrics: MAPE and median APE on the back-transformed
market cap, mean |log10 error|, Spearman rank correlation.

| model | MAPE | medAPE | mean log err | Spearman |
|---|---|---|---|---|
| radar-2 (TVL x 0.25 x growth x maturity) | 7.62 | 0.871 | 0.746 | 0.354 |
| M1 log(mcap) ~ log(TVL) | 6.28 | 0.832 | 0.655 | 0.327 |
| M2 + change_7d + log(age) | 7.48 | 0.884 | 0.704 | 0.197 |
| M3 + log(chains) | 7.78 | 0.877 | 0.698 | 0.190 |
| M4 + category dummies | 11.64 | 0.936 | 0.752 | 0.167 |
| M4 ridge 20 | 6.43 | 0.804 | 0.651 | 0.305 |
| M5 (no change) ridge 20 | 6.44 | 0.804 | 0.650 | 0.307 |
| **Huber M1 (chosen)** | **6.17** | **0.854** | **0.658** | **0.332** |

Reading: the fitted log models beat radar-2 clearly on level accuracy
(mean log error 0.66 vs 0.75, MAPE 6.2 vs 7.6) and tie it on ranking
(Spearman 0.33 vs 0.35, inside the noise — standard error about 0.10 at
n=93). Growth, age and category terms in the value formula all **fail**
the held-out test and are dropped from the value formula, exactly the
discipline the leading entries describe (keep only terms that pass
held-out). The Huber robust fit (down-weights the legacy outliers such as
rain at 400x mcap/TVL and aave-v2 at 19x, whose token value comes from
elsewhere, not from current TVL) is chosen over plain OLS: same held-out
error, less driven by outliers.

Fitted value model (radar-3):

    value_if_launched = 10 ^ (3.6743 + 0.4343 x log10(TVL))

## Token launch odds

Odds = smoothed launch rate by (category, age band), Laplace alpha 10,
falling back to the category rate (n >= 10), then the age-band rate, then
the global rate 0.190 (144/758). Age bands: <180, 180-365, 365-730,
730-1095, 1095+ days. Held-out validation on all 758 protocols (5-fold):
**AUC 0.586, Brier 0.1530 vs 0.1539 for the constant global rate** — a
real but modest signal, reported honestly. Examples (alpha 10): Yield
0.304, Basis Trading 0.319, RWA 0.253, Lending 0.186, Dexs 0.118, Risk
Curators 0.059.

## Implied value (radar-3)

    implied_value_usd = floor(value_if_launched x token_odds)

an expected value: what the token would typically be worth if it
launched, times the chance it launches. The board ranks all **207**
board-eligible pre-token protocols (the 40-protocol watchlist plus every
other eligible protocol — 200 of 207 were ranked before, now all 207).
Top of the board under radar-3: bitfi-basis $7.04M, polymarket-
international $6.73M, onre $6.45M, cian-yield-layer $5.84M, opentrade
$5.80M (expected values; value-if-launched for the same rows is
$19.6M / $23.3M / $23.0M / $22.0M / $20.6M). Steakhouse Financial, the
radar-2 top row at $506M, falls to 10th at $4.34M expected: its
value-if-launched is the highest on the board ($59.4M) but its category
(Risk Curators) has launched a token only 3% of the time so far.

## Limits, stated plainly

- Weak signal: R2 about 0.2. The typical fitted value is off by a factor
  of about 10^0.66 = 4.6x. The model ranks typical outcomes, not best
  cases — a protocol can be worth far more than the fitted value if its
  token catches on (falcon-finance: $1.56B TVL, $318M mcap, ratio 0.20,
  vs the fitted $0.05).
- The odds model is modest (AUC 0.586). Small categories are noisy and
  are smoothed toward the global rate.
- The value calibration is on current market caps (Nov 2026), not launch
  values — a conservative, realised-value calibration.
- 7-day change is dropped from the value formula even though radar-2
  used it: it does not predict market cap held-out. It is still shown on
  the board for the reader.
