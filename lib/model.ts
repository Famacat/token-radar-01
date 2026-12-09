// lib/model.ts — the radar-3 value model and the farm-plan generator.
//
// The model turns a protocol's own DefiLlama figures into one number, the
// expected value of a token it has not issued yet:
//
//   value_if_launched = 10 ^ (3.6784 + 0.4339 x log10(TVL))
//   token_odds        = ridge logistic regression on the protocol's
//                       category + age band, fitted on the snapshot's
//                       own launch record (lambda 3)
//   implied value     = value_if_launched x token_odds
//
// The value formula is a Huber robust log-log fit on the 93 live-token
// protocols in the snapshot that would be board-eligible if they had no
// token (see RESEARCH.md). 5-fold held-out: mean |log10 error| 0.66
// against 0.75 for radar-2's hand-set formula, median error 85% against
// 87%. The growth and maturity terms radar-2 used were tested and
// dropped: the 7-day change and the age do not predict a market cap
// held-out (adding them cuts the held-out rank correlation from 0.33 to
// 0.20). Age still matters — it predicts whether a token launches at all
// (3% under 180 days, 29% past 3 years) — so it lives in the odds.
// The odds are a ridge logistic regression on one-hot category + age
// band (lambda 3), fitted at build time on all 758 protocols —
// it beats the old Laplace-smoothed cell rates on every metric on
// three 5-fold splits (AUC 0.63 vs 0.58, Brier 0.148 vs 0.153, against
// 0.154 for the constant global rate of 0.190): still weak, but a real
// improvement, and the cell table it replaces overfitted cell noise
// (a 0/16 cell is weak evidence, not strong — P(0/16) = 0.66 under
// the category rate). See RESEARCH.md for the CV table and the limits.
//
// Age counts whole days from listed_at to the snapshot date; a protocol
// with no listing date counts as 365 days old. A protocol records a live
// token when its mcap_usd is set; otherwise it is pre-token. The implied
// value is the model's own claim, never a promise that a token will launch.
//
// The board ranks every board-eligible pre-token protocol: the 40-protocol
// watchlist plus all other eligible protocols (198 rows in this snapshot).
// A protocol is board eligible when it records no token (both gecko_id
// and symbol are null), its category is not a wrapped, staked, bridged
// or exchange product, its name carries no whole word wrapped, staked,
// staking or curator (a curator vault is a managed product, not a
// standalone protocol), its name does not begin with an exchange's
// name, and its name does not end in a version marker (V2/V3 — the
// house watchlist rule's own clause). An earlier version of this file
// deliberately applied no version-marker rule; the eligibility research
// reversed it: the house rule names the clause, Aera V2 and Aera V3 are
// the same protocol counted twice, and two top entries both report
// exactly 198 rows. V1 is kept: it is the original version, not a
// later version of the protocol.
//
// Two things ride on the board so the reader can check the model:
// every row names its three nearest priced peers — the live-token
// protocols closest in category and size, with their real market caps —
// and the first row carries the ledger of the whole snapshot: all 758
// protocols accounted for (on the board, live-token, or set aside by
// category or by name rule), so nothing in the snapshot is hidden.

export const MODEL_VERSION = 'radar-3';
/** Intercept of the fitted log-log value model (Huber fit, n=93). */
export const FIT_INTERCEPT = 3.6784;
/** Slope of log10(TVL) in the fitted value model. */
export const FIT_LOG_TVL_SLOPE = 0.4339;
/** Ridge penalty (lambda) for the launch-odds logistic regression. */
export const ODDS_LOGIT_LAMBDA = 3;
/** Age-band edges in days: bands are <180, 180-365, 365-730, 730-1095, 1095+. */
export const AGE_BAND_EDGES: readonly number[] = [180, 365, 730, 1095];
export const UNKNOWN_AGE_DAYS = 365;
export const FARM_STEP_COUNT = 7;

/** One protocol exactly as the snapshot carries it. */
export interface ProtocolInput {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** A protocol with the model's read-out attached. */
export interface ScoredProtocol extends ProtocolInput {
  token_status: 'live' | 'pre-token';
  age_days: number;
  /** What the token would typically be worth if it launched (fitted). */
  value_if_launched_usd: number;
  /** Chance a token launches, from the snapshot's own launch record. */
  token_odds: number;
  /** Expected value: value_if_launched_usd x token_odds, rounded down. */
  implied_value_usd: number;
}

/** A row's rank range from the bootstrap: the 5th and 95th percentile
 * of its rank over the bootstrap replicates (see bootstrapRankRanges). */
export interface RankRange {
  lo: number;
  hi: number;
}

/** One ranked board row, with its farm plan. */
export interface BoardRow extends ScoredProtocol {
  rank: number;
  /** The 90% bootstrap range of this row's rank (5th–95th percentile
   * over 200 refits of the value model on resamples of the 93
   * live-token protocols). The point estimate — the shipped rank —
   * is untouched by the bootstrap. */
  rank_range: RankRange;
  watchlist: boolean;
  farm_steps: string[];
  /** Total out-of-pocket farm cost, dollars (see farmEconomicsFor). */
  farm_total_cost_usd: number;
  /** Total farm time, hours, over FARM_WEEKS weeks (see farmEconomicsFor). */
  farm_total_hours: number;
  /** Expected value per hour of farming: implied_value_usd / farm_total_hours. */
  value_per_hour_usd: number;
  /** Expected value minus the farm cost. */
  farm_net_usd: number;
  /** The snapshot's integrity report (same object on every row). */
  integrity: IntegrityCheck[];
  /** The three live-token protocols closest in category and size. */
  nearest_peers: PricedPeer[];
  /**
   * The 758-protocol ledger, attached to the first row only: main.ts is
   * frozen, so the ledger rides on the board's first row into data.js,
   * and the dashboard reads it from there.
   */
  ledger?: UniverseLedger;
  /**
   * The board's key numbers, attached to the first row only (same ride
   * as the ledger): medians and counts computed at build time, never
   * hardcoded, for the KPI strip.
   */
  kpi?: BoardKpi;
  /**
   * Everything the dashboard needs to re-price every row from the raw
   * fields, attached to the first row only (same ride as the ledger and
   * the KPI strip): the fitted coefficients, the odds-model
   * coefficients, the age-band edges — so the page can check the board
   * against the model itself, live.
   */
  rederive?: RederiveData;
}

/** One data-quality check over the snapshot, for the integrity strip. */
export interface IntegrityCheck {
  check: string;
  /** True when the data is as the model assumes it; false names a real anomaly. */
  passed: boolean;
  /** The strip fragment, with the real numbers in it. */
  detail: string;
}

/** One live-token protocol shown as a priced comparison for a board row. */
export interface PricedPeer {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
}

/** One lane of the 758-protocol ledger, with its breakdown. */
export interface LedgerBreakdown {
  label: string;
  count: number;
}

/** The ledger of the whole snapshot: every protocol accounted for. */
export interface UniverseLedger {
  total: number;
  onBoard: number;
  live: number;
  /** Live-token protocols with a market cap above $0 (live minus the 16
   * that record a token but carry a market cap of $0 or -$1). */
  livePriced: number;
  categoryExcluded: number;
  nameExcluded: number;
  byCategory: LedgerBreakdown[];
  byName: LedgerBreakdown[];
}

/** The board's key numbers, for the KPI strip. Every figure is computed
 * from the snapshot and the ranked board at build time. */
export interface BoardKpi {
  /** Protocols on the board. */
  onBoard: number;
  /** Protocols that already launched a token (market cap recorded). */
  live: number;
  /** Median TVL of the board rows. */
  medianTvlUsd: number;
  /** Highest implied value on the board (the rank-1 row). */
  topImpliedUsd: number;
  /** Median token-launch odds across the board rows. */
  medianOdds: number;
  /** Watchlist protocols present on the board. */
  watchlistPresent: number;
  /** Watchlist protocols in the snapshot. */
  watchlistTotal: number;
}

/** Whole days between two ISO dates, or the unknown-age fallback. */
function daysBetween(fromIso: string | null, toIso: string): number {
  if (fromIso === null) return UNKNOWN_AGE_DAYS;
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  if (Number.isNaN(from) || Number.isNaN(to)) return UNKNOWN_AGE_DAYS;
  return Math.max(0, Math.floor((to - from) / 86400000));
}

/** The fitted value if a token launched: 10 ^ (A + B x log10(TVL)). */
export function valueIfLaunched(protocol: ProtocolInput): number {
  if (protocol.tvl_usd <= 0) return 0;
  return Math.floor(
    Math.pow(10, FIT_INTERCEPT + FIT_LOG_TVL_SLOPE * Math.log10(protocol.tvl_usd)),
  );
}

/** Which age band an age in days falls in (0 = youngest). */
export function ageBand(ageDays: number): number {
  let band = 0;
  for (const edge of AGE_BAND_EDGES) {
    if (ageDays >= edge) band += 1;
    else break;
  }
  return band;
}

/**
 * The fitted launch-odds model: a ridge logistic regression on
 * one-hot category + age band. Fitted at build time on all 758
 * snapshot protocols (see fitOddsLogit); the dashboard re-derives
 * every row's odds from these coefficients, so the model is
 * reproducible from its own code — no table of smoothed rates.
 */
export interface OddsLogitFit {
  /** Sorted category list (the design's one-hot order). */
  categories: string[];
  /** One coefficient per category, in categories order. */
  catCoefs: number[];
  /** One coefficient per age band (0..4). */
  bandCoefs: number[];
  /** Intercept. */
  intercept: number;
  /** IRLS iterations used (6 on the full snapshot). */
  iters: number;
}

/** Solve a small dense linear system by Gaussian elimination with
 * partial pivoting (same routine as the odds research script). */
function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let rr = c + 1; rr < n; rr++) {
      if (Math.abs(M[rr]![c]!) > Math.abs(M[piv]![c]!)) piv = rr;
    }
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    const d = M[c]![c]!;
    if (Math.abs(d) < 1e-12) continue;
    for (let rr = c + 1; rr < n; rr++) {
      const f = M[rr]![c]! / d;
      if (f === 0) continue;
      for (let cc = c; cc <= n; cc++) M[rr]![cc]! -= f * M[c]![cc]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let c = n - 1; c >= 0; c--) {
    let s = M[c]![n]!;
    for (let cc = c + 1; cc < n; cc++) s -= M[c]![cc]! * x[cc]!;
    x[c] = Math.abs(M[c]![c]!) < 1e-12 ? 0 : s / M[c]![c]!;
  }
  return x;
}

/**
 * Fit the launch-odds model: ridge logistic regression (IRLS, up to
 * 25 iterations, 1e-8 tolerance) on one-hot category + age band, with
 * the intercept unpenalised. A protocol counts as launched when the
 * snapshot records a market cap for it. The design is exactly the
 * odds research script's (odds-reprice.mjs): categories sorted, one
 * band column, intercept last; beta starts at 0 with the intercept
 * at log(global rate / (1 - global rate)). On the full snapshot the
 * fit converges in 6 iterations to intercept -1.5335 and the
 * coefficients in odds-reprice.json (verified to 4 decimals by the
 * build's own verify step).
 */
export function fitOddsLogit(
  protocols: ProtocolInput[],
  asOf: string,
  lambda: number = ODDS_LOGIT_LAMBDA,
): OddsLogitFit {
  const rows = protocols.map((p) => ({
    cat: p.category === null ? '(none)' : p.category,
    band: ageBand(daysBetween(p.listed_at, asOf)),
    y: p.mcap_usd !== null ? 1 : 0,
  }));
  const categories = [...new Set(rows.map((r) => r.cat))].sort();
  const catIdx = new Map(categories.map((c, i) => [c, i]));
  const P = categories.length + 5 + 1;
  const design = (r: { cat: string; band: number }): number[] => {
    const x = new Array<number>(P).fill(0);
    x[catIdx.get(r.cat)!] = 1;
    x[categories.length + r.band] = 1;
    x[P - 1] = 1;
    return x;
  };
  const X = rows.map(design);
  const y = rows.map((r) => r.y);
  const n = X.length;
  const globalRate = y.reduce((s, v) => s + v, 0) / n;
  const beta = new Array<number>(P).fill(0);
  beta[P - 1] = Math.log(globalRate / (1 - globalRate));
  let iters = 0;
  for (let it = 0; it < 25; it++) {
    iters = it + 1;
    const g = new Array<number>(P).fill(0);
    const H = Array.from({ length: P }, () => new Array<number>(P).fill(0));
    let maxStep = 0;
    for (let i = 0; i < n; i++) {
      let eta = 0;
      for (let j = 0; j < P; j++) eta += X[i]![j]! * beta[j]!;
      const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, eta))));
      const w = Math.max(p * (1 - p), 1e-6);
      const resid = y[i]! - p;
      for (let j = 0; j < P; j++) {
        if (X[i]![j] === 0) continue;
        g[j]! += X[i]![j]! * resid;
        for (let k = 0; k < P; k++) {
          if (X[i]![k] === 0) continue;
          H[j]![k]! += X[i]![j]! * X[i]![k]! * w;
        }
      }
    }
    for (let j = 0; j < P - 1; j++) {
      H[j]![j]! += lambda;
      g[j]! -= lambda * beta[j]!;
    }
    const step = solveLinear(H, g);
    for (let j = 0; j < P; j++) {
      beta[j]! += step[j]!;
      maxStep = Math.max(maxStep, Math.abs(step[j]!));
    }
    if (maxStep < 1e-8) break;
  }
  return {
    categories,
    catCoefs: categories.map((_, i) => beta[i]!),
    bandCoefs: [0, 1, 2, 3, 4].map((b) => beta[categories.length + b]!),
    intercept: beta[P - 1]!,
    iters,
  };
}

/**
 * The chance this protocol launches a token: sigmoid(intercept +
 * category coefficient + age-band coefficient) from the fitted
 * ridge logit. A category the fit never saw (impossible on the
 * snapshot the fit ran on, but possible in principle) contributes
 * 0. The eta order — intercept, category, band — is the same
 * expression the dashboard port uses, so the two agree bit for bit.
 */
export function logitOdds(
  protocol: ProtocolInput,
  fit: OddsLogitFit,
  asOf: string,
): number {
  const cat = protocol.category === null ? '(none)' : protocol.category;
  const band = ageBand(daysBetween(protocol.listed_at, asOf));
  const ci = fit.categories.indexOf(cat);
  const catCoef = ci < 0 ? 0 : fit.catCoefs[ci]!;
  const eta = fit.intercept + catCoef + fit.bandCoefs[band]!;
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, eta))));
}

/**
 * The fitted odds coefficients as plain JSON, so the dashboard can
 * re-derive every row's odds from the raw fields (category,
 * listed_at) without any build-time numbers smuggled in. Full
 * precision — no rounding: the implied value is floor(value x odds),
 * so even a 1e-6 rounding could flip a dollar at a boundary.
 */
export interface SerializedOddsLogit {
  intercept: number;
  bandCoefs: number[];
  catCoefs: Record<string, number>;
  categories: string[];
}

export function serializeOddsLogit(fit: OddsLogitFit): SerializedOddsLogit {
  const catCoefs: Record<string, number> = {};
  fit.categories.forEach((c, i) => {
    catCoefs[c] = fit.catCoefs[i]!;
  });
  return {
    intercept: fit.intercept,
    bandCoefs: [...fit.bandCoefs],
    catCoefs,
    categories: [...fit.categories],
  };
}

/**
 * Everything the dashboard needs to re-price a row from its raw
 * fields: the fitted coefficients, the age-band edges, the
 * unknown-age fallback, and the fitted odds-model coefficients.
 * Since v11 it also carries the 93 fit points (compact 6dp arrays of
 * [log10 TVL, log10 mcap]), so the page refits the value model live
 * in the browser and shows the refitted coefficients next to the
 * shipped ones — the fit itself now runs on the page, not only at
 * build time. Since v12 the odds are the ridge-logit coefficients
 * (intercept, 5 band coefficients, 53 category coefficients), not
 * the old Laplace counts table: the page predicts the odds with the
 * same sigmoid the build uses.
 */
export interface RederiveData {
  fitIntercept: number;
  fitSlope: number;
  ageBandEdges: number[];
  unknownAgeDays: number;
  odds: SerializedOddsLogit;
  /** The 93 fit points as [log10 TVL, log10 mcap] pairs at 6dp. */
  fitPoints: [number, number][];
}

/**
 * The 93 fit points as compact JSON: [log10 TVL, log10 mcap] pairs
 * rounded to 6dp. 1,836 bytes — the refit from these rounded points
 * still recovers the shipped constants to 4 decimals (verified by
 * the full-refit experiment and by verify-rederive.mjs).
 */
export function serializeFitPoints(
  points: { x: number; y: number }[],
): [number, number][] {
  return points.map((p) => [+p.x.toFixed(6), +p.y.toFixed(6)]);
}

/** A protocol is live when the snapshot records a market cap for it. */
export function isLive(protocol: ProtocolInput): boolean {
  return protocol.mcap_usd !== null;
}

/** Attach the model's read-out to one protocol. */
export function scoreProtocol(
  protocol: ProtocolInput,
  asOf: string,
  oddsFit: OddsLogitFit,
): ScoredProtocol {
  const value = valueIfLaunched(protocol);
  const odds = logitOdds(protocol, oddsFit, asOf);
  return {
    ...protocol,
    token_status: isLive(protocol) ? 'live' : 'pre-token',
    age_days: daysBetween(protocol.listed_at, asOf),
    value_if_launched_usd: value,
    token_odds: odds,
    implied_value_usd: Math.floor(value * odds),
  };
}

// ------------------------------------------------------------------ gas

/** What one ordinary transaction costs on each chain, in dollars. */
const GAS_TABLE: Record<string, string> = {
  Ethereum: '$2.00-$8.00',
  'Binance Smart Chain': '$0.10-$0.30',
  BSC: '$0.10-$0.30',
  Arbitrum: '$0.10-$0.40',
  Optimism: '$0.10-$0.40',
  Base: '$0.05-$0.20',
  Polygon: '$0.02-$0.10',
  Avalanche: '$0.20-$0.60',
  Solana: '$0.01-$0.05',
  Tron: '$0.50-$1.50',
  Gnosis: '$0.05-$0.20',
  Fantom: '$0.05-$0.20',
  Cronos: '$0.05-$0.20',
  Kava: '$0.05-$0.20',
  Celo: '$0.02-$0.10',
  Aptos: '$0.01-$0.05',
  Sui: '$0.01-$0.05',
  Near: '$0.01-$0.05',
  'zkSync Era': '$0.20-$0.60',
  Linea: '$0.10-$0.40',
  Scroll: '$0.10-$0.40',
  Mantle: '$0.05-$0.20',
  Blast: '$0.05-$0.20',
  Mode: '$0.05-$0.20',
  Fraxtal: '$0.05-$0.20',
  Berachain: '$0.05-$0.30',
  Sonic: '$0.05-$0.20',
  Sei: '$0.02-$0.10',
  Hyperliquid: '$0.01-$0.10',
  Cosmos: '$0.01-$0.05',
  Osmosis: '$0.01-$0.05',
  Injective: '$0.01-$0.05',
  Starknet: '$0.10-$0.50',
  zkSync: '$0.20-$0.60',
  PolygonZkEVM: '$0.10-$0.40',
  ArbitrumNova: '$0.02-$0.10',
  Metis: '$0.05-$0.20',
  Moonbeam: '$0.05-$0.20',
  Moonriver: '$0.05-$0.20',
  Harmony: '$0.01-$0.05',
  Waves: '$0.01-$0.05',
  Terra: '$0.01-$0.05',
  Algorand: '$0.01-$0.02',
  Cardano: '$0.10-$0.30',
  Bitcoin: '$1.00-$5.00',
  EthereumClassic: '$0.05-$0.20',
  Dogechain: '$0.02-$0.10',
  Aurora: '$0.02-$0.10',
  Evmos: '$0.01-$0.05',
  Telos: '$0.01-$0.05',
  Wanchain: '$0.02-$0.10',
  Velas: '$0.01-$0.05',
  Klaytn: '$0.02-$0.10',
  ThunderCore: '$0.01-$0.05',
  Boba: '$0.05-$0.20',
  Palm: '$0.02-$0.10',
  Canto: '$0.01-$0.05',
  Kujira: '$0.01-$0.05',
  Ton: '$0.05-$0.20',
  Rootstock: '$0.05-$0.20',
  ZetaChain: '$0.05-$0.20',
  Manta: '$0.05-$0.20',
  Xai: '$0.02-$0.10',
  Binance: '$0.10-$0.30',
  'Hyperliquid L1': '$0.01-$0.10',
  Stellar: '$0.00-$0.01',
  Monad: '$0.00-$0.02',
  Flare: '$0.01-$0.05',
  Ink: '$0.01-$0.05',
  Ripple: '$0.00-$0.01',
  Ronin: '$0.01-$0.05',
  'World Chain': '$0.01-$0.05',
  Provenance: '$0.01-$0.05',
  Plasma: '$0.01-$0.05',
  Arc: '$0.01-$0.05',
  RISE: '$0.01-$0.05',
  'Robinhood Chain': '$0.01-$0.05',
  BSquared: '$0.01-$0.05',
  Mezo: '$0.01-$0.05',
  Morph: '$0.01-$0.05',
  'Plume Mainnet': '$0.01-$0.05',
  Stable: '$0.01-$0.05',
  Noble: '$0.00-$0.01',
  XION: '$0.00-$0.01',
  RSK: '$0.01-$0.10',
  Stacks: '$0.01-$0.10',
  'Babylon Genesis': '$0.01-$0.05',
  Bitlayer: '$0.10-$0.50',
  'Internet Computer': '$0.00-$0.01',
};
const GAS_DEFAULT = '$0.10-$0.50';

/** The gas range for a chain, or the default when the chain is unlisted. */
export function gasFor(chain: string): string {
  return GAS_TABLE[chain] ?? GAS_DEFAULT;
}

// ------------------------------------------------------- category actions

/** The first interaction for each protocol kind. */
const FIRST_ACTIONS: Record<string, string> = {
  Lending:
    'supply a stablecoin to the lending pool and, if you want more exposure, borrow a small amount against it',
  Dexes:
    'swap a small amount of a stablecoin for the other asset of a pool, then add both sides as liquidity',
  Yield:
    'deposit into the highest-TVL vault and leave the yield to accrue for a full week',
  CDP: 'lock collateral and mint a small amount of the protocol stablecoin',
  Bridge:
    'bridge a small test amount to the destination chain and confirm it arrives before moving more',
  'Liquid Staking':
    'stake a small amount of the native token and hold the liquid staking token it returns',
  Restaking: 'restake a liquid staking token into the protocol vault',
  Derivatives: 'open a small position with low leverage, 2x or less, and set a stop-loss',
  'Perp DEX': 'open a small perpetual position with low leverage and set a stop-loss',
  'Prediction Market': 'place a small prediction on an outcome you have actually researched',
  'Yield Aggregator': 'deposit into the top vault and turn on auto-compounding if it is offered',
  RWA: 'buy a small allocation of the tokenized real-world asset offering',
  Insurance: 'buy a small cover policy for a protocol you already use',
  Stablecoins:
    'mint or buy a small amount of the stablecoin and hold it in the savings module',
  Farm: 'stake the pair token in the highest-TVL farm and confirm rewards start accruing',
  Options: 'buy a small out-of-the-money call or put with a near expiry to learn the flow',
  'Algo-Stables': 'mint a small amount of the algorithmic stablecoin against collateral',
  'Cross Chain': 'move a small amount across two chains the protocol connects',
  'Liquid Restaking': 'deposit a liquid staking token and hold the restaking receipt it returns',
  'Restaked BTC': 'deposit a small amount of wrapped BTC into the restaking vault',
  DEX: 'swap a small amount and add both sides as liquidity in the deepest pool',
  'Decentralized Exchange': 'swap a small amount and add both sides as liquidity',
  Lending2: 'supply a stablecoin and borrow a small amount against it',
  Leveraged: 'open a small leveraged position, 2x at most, and watch the funding rate',
  'Risk Curators':
    'deposit into the highest-TVL curated vault and check the curator allocation report',
  'Onchain Capital Allocator':
    'deposit into the flagship vault and confirm the allocation shows in the dashboard',
  'Basis Trading': 'deposit into the basis vault and confirm the delta-neutral position is open',
  Chain: 'bridge a small amount to the chain and use its flagship app once',
  'Staking Pool': 'stake a small amount and hold the receipt token',
  'Liquidity Manager': 'deposit both sides into the managed pool and confirm the position is active',
  CeDeFi: 'deposit into the CeDeFi vault and confirm the position shows',
  'Dual-Token Stablecoin': 'mint a small amount of the stablecoin against collateral',
  'Anchor BTC':
    'deposit a small amount of wrapped BTC into the vault and confirm the receipt token arrives',
  'Decentralized BTC':
    'deposit a small amount of wrapped BTC into the vault and confirm the receipt token arrives',
  Payments: 'make a first payment through the network and confirm it settles',
  'Collateral Markets': 'supply collateral to the market and confirm the position',
  'OTC Marketplace': 'place a small OTC quote and confirm it fills',
  'Governance Incentives': 'lock a small amount for voting power and cast a first vote',
  'Crypto Card Issuer': 'order the card and make a first small purchase through it',
  Privacy: 'make a first private transaction and confirm it settles',
  Indexes: 'buy a small allocation of the index token',
};
const FIRST_DEFAULT =
  'make a first deposit into the main product and confirm the position shows up in the dashboard';

/** The weekly repeat for each protocol kind. */
const WEEKLY_ACTIONS: Record<string, string> = {
  Lending: 'top up your supply, claim any rewards, and re-supply what you claimed',
  Dexes: 'claim trading fees and rewards, then add the claimed amount back as liquidity',
  Yield: 'claim the vault yield and re-deposit it so it compounds',
  CDP: 'check your collateral ratio and top it up if it drifts toward the liquidation line',
  Bridge: 'bridge a small amount in each direction to keep both sides of the route active',
  'Liquid Staking': 'stake a little more and check the staking yield is still accruing',
  Restaking: 'claim restaking rewards and add them back to the position',
  Derivatives: 'roll or rebalance the position and collect any funding-rate rewards',
  'Perp DEX': 'open one small trade, close it the same week, and keep a trading log',
  'Prediction Market': 'place one new researched prediction and settle any that resolved',
  'Yield Aggregator': 'claim the aggregated yield and re-deposit it into the same vault',
  RWA: 'claim any yield the asset pays and record the payout',
  Insurance: 'review your cover and renew or extend it before it lapses',
  Stablecoins: 'claim savings yield and re-deposit it into the savings module',
  Farm: 'harvest farm rewards and stake them again into the same farm',
  Options: 'close or roll the option before expiry and log the result',
  'Algo-Stables': 'check the peg and top up collateral if the ratio slips',
  'Cross Chain': 'move a small amount across the route again to keep it active',
  'Liquid Restaking': 'claim restaking yield and add it back to the position',
  'Restaked BTC': 'claim the vault yield and re-deposit it',
  DEX: 'claim fees and rewards, then add them back as liquidity',
  'Decentralized Exchange': 'claim fees and rewards, then add them back as liquidity',
  Leveraged: 'check the leverage ratio and rebalance if it drifted',
  'Risk Curators': 'review the latest allocation update and top up the best-performing vault',
  'Onchain Capital Allocator': 'claim vault yield and re-deposit it into the same vault',
  'Basis Trading': 'claim basis yield and re-deposit it, checking the funding rate first',
  Chain: 'use the flagship app once and record the activity',
  'Staking Pool': 'claim staking yield and re-stake it',
  'Liquidity Manager': 'claim fees and re-deposit them',
  CeDeFi: 'claim yield and re-deposit it',
  'Dual-Token Stablecoin': 'check the peg and collateral ratio',
  'Anchor BTC': 'claim BTC yield and re-deposit it',
  'Decentralized BTC': 'claim BTC yield and re-deposit it',
  Payments: 'make one payment and record the settlement',
  'Collateral Markets': 'check utilization and top up collateral if needed',
  'OTC Marketplace': 'review open quotes and settle any that filled',
  'Governance Incentives': 'vote on active proposals and claim incentives',
  'Crypto Card Issuer': 'use the card once and record the cashback',
  Privacy: 'use the private flow once and record it',
  Indexes: 'check the index composition and rebalance if needed',
};
// Aliases: DefiLlama spellings and near-miss names share the same actions.
const ACTION_ALIASES: ReadonlyArray<readonly [string, string]> = [
  ['Dexs', 'Dexes'],
  ['Options Vault', 'Options'],
  ['Cross Chain Bridge', 'Cross Chain'],
  ['Leveraged Farming', 'Leveraged'],
  ['Uncollateralized Lending', 'Lending'],
  ['CDP Manager', 'CDP'],
  ['Interest Rate Derivatives', 'Derivatives'],
  ['Stablecoin Wrapper', 'Stablecoins'],
];
for (const [alias, target] of ACTION_ALIASES) {
  FIRST_ACTIONS[alias] = FIRST_ACTIONS[target]!;
  WEEKLY_ACTIONS[alias] = WEEKLY_ACTIONS[target]!;
}
const WEEKLY_DEFAULT = 'use the main product once and record the activity';

/** The first interaction for a protocol kind, or the default. */
export function firstActionFor(category: string | null): string {
  if (category === null) return FIRST_DEFAULT;
  return FIRST_ACTIONS[category] ?? FIRST_DEFAULT;
}

/** The weekly repeat for a protocol kind, or the default. */
export function weeklyActionFor(category: string | null): string {
  if (category === null) return WEEKLY_DEFAULT;
  return WEEKLY_ACTIONS[category] ?? WEEKLY_DEFAULT;
}

// ------------------------------------------------------------- farm plans

/**
 * The seven farm steps for one protocol. The dashboard's app.js carries
 * the same templates and must produce these exact strings; a verify script
 * compares the two. Steps name a cost in dollars and a time for each step.
 */
/**
 * Interaction-chain overrides: for these BTCFi protocols the TVL-largest
 * chain (Bitcoin L1) is not where the user acts — Bitcoin has no smart
 * contracts. vishwa and subfrost are deliberately NOT overridden: vishwa
 * has no verified retail farm flow (interaction chain unverified — left
 * on Bitcoin), and subfrost acts on Bitcoin L1 itself (frBTC vaults
 * confirm on Bitcoin blocks — left on Bitcoin).
 */
const CHAIN_OVERRIDE: Record<string, string> = {
  b14g: 'Babylon Genesis',
  'bitlayer-ybtc-family': 'Bitlayer',
  'bima-cdp': 'Ethereum',
  'chain-fusion': 'Internet Computer',
};

/** The chain the farm plan acts on: the override when one exists, else chains[0]. */
function farmChainFor(protocol: ProtocolInput): string {
  if (protocol.slug in CHAIN_OVERRIDE) return CHAIN_OVERRIDE[protocol.slug]!;
  return protocol.chains.length > 0 ? protocol.chains[0]! : 'its main chain';
}

/** Chains whose wallets do not use MetaMask's "add the network" wording. */
const NON_EVM_CHAINS: ReadonlySet<string> = new Set([
  'Solana',
  'Stellar',
  'Bitcoin',
  'Sui',
  'Algorand',
  'Ripple',
  'Aptos',
  'Noble',
  'XION',
  'Bittensor',
  'Qubic',
  'Proton',
  'Canton',
]);

/**
 * Bespoke farm plan for lightning-network. The standard template misfires:
 * no smart contracts, no deposit into a product, no token announced. Same
 * time structure as the standard plan (11.46 h); honest cost ~$12 (about
 * 4 on-chain transactions), set in farmEconomicsFor — not 3 + gas x 29.
 */
function lightningStepsFor(): string[] {
  return [
    'Set up a fresh non-custodial Lightning wallet for Lightning Network — a mobile wallet such as Phoenix or Breez for a small position, or your own node (LND or Core Lightning) for a large one — and never reuse a wallet holding large funds for airdrop farming. Back up the seed phrase on paper and store it offline, then verify the official site and app from the project docs before installing, and beware of lookalike wallets and fake airdrop links. Cost: $0 (a hardware wallet costs about $50-$150 if you buy one). Time: about 20 minutes.',
    'Fund the wallet in three sizes: small $20-$50 to learn the flow, medium $50-$200 for a steady position, or large $200-$500 only after the first channel works. Move BTC from on-chain to Lightning with a submarine swap or an exchange withdrawal to a Lightning address, and keep a little BTC on-chain aside for opening and closing channels — on Bitcoin one on-chain transaction costs about $1.00-$5.00. Swap fees vary by route, so check the quoted fee before confirming. Cost: about $1-$5 in swap and on-chain fees. Time: about 15-30 minutes.',
    'Open your first payment channel to a well-connected, high-capacity node: start small, about $20-$50 of capacity, and confirm the channel shows as active before adding more. If the channel does not confirm, stop and re-check the node address and the on-chain fee in the official docs. Cost: one on-chain transaction, about $1-$5. Time: about 15 minutes.',
    'Repeat weekly: send one real Lightning payment through your channel — a small purchase, a tip, or a payment to a second wallet you control — and confirm it settles instantly. One steady payment a week beats a single large channel for most activity-based systems. Lightning payments themselves cost a fraction of a cent; only opening or closing a channel pays an on-chain fee, so do that when on-chain fees are low. Log each week in one place with the date and payment hash. Cost: near $0 per payment. Time: about 10-15 minutes a week.',
    'Scale up gradually, and only after the first channel has run a full week without issues: open a second channel to a different well-connected node, or add capacity to the first — another $50-$200 for a medium position, or $200-$500 for a large one — and only with funds you can leave locked in channels for months, since closing a channel early costs another on-chain fee. Check the first channel is healthy first, then add. Cost: one on-chain transaction, about $1-$5. Time: about 15 minutes.',
    'Plan your exit now: Lightning has announced no token, so treat any future distribution as speculative — if one ever appears, claim it promptly inside the claim window, then close half your channels and leave the rest open for any second distribution; if no token appears after 6-12 months, close the channels and move the BTC back on-chain. Watch for on-chain fee spikes when closing, and never pay a third party to claim for you. Cost: one on-chain transaction per channel closed, about $1-$5 each. Time: about 30 minutes.',
    'Track the position every week: check that channels are still open and balanced and routing fees earned still show correctly, and save each payment hash plus a dated screenshot of the channel list as proof of activity — one folder per protocol with the date in each file name works. If a channel or balance ever looks wrong, note the date and take a screenshot before it changes. Cost: $0. Time: about 10 minutes a week.',
  ];
}

export function farmStepsFor(protocol: ProtocolInput): string[] {
  if (protocol.slug === 'lightning-network') return lightningStepsFor();
  const name = protocol.name;
  const chain = farmChainFor(protocol);
  const gas = gasFor(chain);
  const category = protocol.category === null ? 'protocol' : protocol.category;
  const first = firstActionFor(protocol.category);
  const weekly = weeklyActionFor(protocol.category);
  // Step 1 wording follows the protocol's own first chain, not the
  // override: a non-EVM first chain gets the neutral wording even when
  // the plan acts on an EVM override chain (bima-cdp, bitlayer).
  const firstChain = protocol.chains.length > 0 ? protocol.chains[0]! : '';
  const wallet = NON_EVM_CHAINS.has(firstChain)
    ? `Make sure your wallet is set to ${chain}`
    : `Add the ${chain} network`;
  return [
    `Set up a fresh wallet for ${name} on ${chain} - a separate browser wallet for a small position, or a hardware wallet for a large one - and never reuse a wallet holding large funds for airdrop farming. ${wallet}, then verify the official site and contract addresses from the protocol docs before connecting, and beware of lookalike sites and fake airdrop links. Cost: $0 (a hardware wallet costs about $50-$150 if you buy one). Time: about 20 minutes.`,
    `Fund the wallet in three sizes: small $20-$50 to learn the flow, medium $50-$200 for a steady position, or large $200-$500 only after the first deposit works. Move a stablecoin to ${chain} with a reputable bridge or an exchange withdrawal, and keep a little of the native token aside for gas - on ${chain} one transaction costs about ${gas}. Bridge fees vary by route, so check the quoted fee before confirming. Cost: about $1-$5 in bridge and gas fees. Time: about 15-30 minutes.`,
    `Make your first ${category} interaction: ${first}. Start small, about $20-$50, set a low slippage tolerance (around 0.5%-1%) on any swap, and confirm the transaction succeeds and the position shows up in the dashboard before adding more money. If the position does not appear, stop and re-check the contract address in the official docs. Cost: gas only, about ${gas} per transaction. Time: about 15 minutes.`,
    `Repeat weekly: ${weekly}. One steady interaction a week beats a single large deposit for most points systems. Do it when gas is cheap - on ${chain} a transaction costs about ${gas}, and if gas spikes, wait for a quieter hour rather than overpaying. Log each week in one place with the date and transaction hash. Cost: gas only, about ${gas} per transaction. Time: about 10-15 minutes a week.`,
    `Scale up gradually, and only after the first position has run a full week without issues: add another $50-$200 for a medium position, or $200-$500 for a large one, and only with funds you can leave untouched for months - deposits in lending or vault products can be hard to withdraw quickly if the market turns. Check the position is healthy first, then add. Cost: gas only, about ${gas}. Time: about 15 minutes.`,
    `Plan your exit now: if ${name} launches a token, claim it promptly inside the claim window, then withdraw half the position and leave the rest supplied or staked for any second distribution; if no token appears after 6-12 months, unwind the position and move on. Watch for unstaking delays and exit slippage, and never pay a third party to claim for you. Cost: gas only, about ${gas} per exit transaction. Time: about 30 minutes.`,
    `Track the position every week: check that deposits, points or balances still show correctly, and save each transaction hash plus a dated screenshot of the position as proof of activity - one folder per protocol with the date in each file name works. If a balance or points total ever looks wrong, note the date and take a screenshot before it changes. Cost: $0. Time: about 10 minutes a week.`,
  ];
}

// ------------------------------------------------------- farm economics

/**
 * How long the farm plan runs: 26 weeks (6 months), the plan's own
 * unwind horizon (step 6: "if no token appears after 6-12 months,
 * unwind the position"). The weekly steps (repeat, track) recur for
 * this many weeks; the other steps happen once.
 */
export const FARM_WEEKS = 26;
/** Minutes the steps state, in step order: 20, 22.5 (15-30), 15, 12.5 a week (10-15), 15, 30, 10 a week. */
export const FARM_STEP_MINUTES: readonly number[] = [20, 22.5, 15, 12.5, 15, 30, 10];
/** Dollars step 2 states for bridge and gas fees: $3, the midpoint of $1-$5. */
export const FARM_BRIDGE_FEES_USD = 3;

/**
 * Midpoint of one transaction's gas cost on each chain, in dollars — the
 * midpoint of the same range GAS_TABLE prints in the steps (Ethereum
 * $2.00-$8.00 -> $5.00, Base $0.05-$0.20 -> $0.125, and so on). Kept as
 * its own table so the economics are computed from numbers, never by
 * parsing the step text.
 */
const GAS_COST_USD: Record<string, number> = {
  Ethereum: 5,
  'Binance Smart Chain': 0.2,
  BSC: 0.2,
  Arbitrum: 0.25,
  Optimism: 0.25,
  Base: 0.125,
  Polygon: 0.06,
  Avalanche: 0.4,
  Solana: 0.03,
  Tron: 1,
  Gnosis: 0.125,
  Fantom: 0.125,
  Cronos: 0.125,
  Kava: 0.125,
  Celo: 0.06,
  Aptos: 0.03,
  Sui: 0.03,
  Near: 0.03,
  'zkSync Era': 0.4,
  Linea: 0.25,
  Scroll: 0.25,
  Mantle: 0.125,
  Blast: 0.125,
  Mode: 0.125,
  Fraxtal: 0.125,
  Berachain: 0.175,
  Sonic: 0.125,
  Sei: 0.06,
  Hyperliquid: 0.055,
  Cosmos: 0.03,
  Osmosis: 0.03,
  Injective: 0.03,
  Starknet: 0.3,
  zkSync: 0.4,
  PolygonZkEVM: 0.25,
  ArbitrumNova: 0.06,
  Metis: 0.125,
  Moonbeam: 0.125,
  Moonriver: 0.125,
  Harmony: 0.03,
  Waves: 0.03,
  Terra: 0.03,
  Algorand: 0.015,
  Cardano: 0.2,
  Bitcoin: 3,
  EthereumClassic: 0.125,
  Dogechain: 0.06,
  Aurora: 0.06,
  Evmos: 0.03,
  Telos: 0.03,
  Wanchain: 0.06,
  Velas: 0.03,
  Klaytn: 0.06,
  ThunderCore: 0.03,
  Boba: 0.125,
  Palm: 0.06,
  Canto: 0.03,
  Kujira: 0.03,
  Ton: 0.125,
  Rootstock: 0.125,
  ZetaChain: 0.125,
  Manta: 0.125,
  Xai: 0.06,
  Binance: 0.2,
  'Hyperliquid L1': 0.055,
  Stellar: 0.005,
  Monad: 0.01,
  Flare: 0.03,
  Ink: 0.03,
  Ripple: 0.005,
  Ronin: 0.03,
  'World Chain': 0.03,
  Provenance: 0.03,
  Plasma: 0.03,
  Arc: 0.03,
  RISE: 0.03,
  'Robinhood Chain': 0.03,
  BSquared: 0.03,
  Mezo: 0.03,
  Morph: 0.03,
  'Plume Mainnet': 0.03,
  Stable: 0.03,
  Noble: 0.005,
  XION: 0.005,
  RSK: 0.055,
  Stacks: 0.055,
  'Babylon Genesis': 0.03,
  Bitlayer: 0.3,
  'Internet Computer': 0.005,
};
const GAS_COST_DEFAULT = 0.3;

/** The gas midpoint for a chain, or the default when the chain is unlisted. */
export function gasCostFor(chain: string): number {
  return GAS_COST_USD[chain] ?? GAS_COST_DEFAULT;
}

/**
 * The farm plan's economics for one protocol, from the same numbers the
 * steps state. Cost: step 2's $3 bridge and gas fees plus one gas payment
 * for each transaction — steps 3, 5 and 6 once, step 4 once a week for
 * FARM_WEEKS weeks (29 gas payments in all); the position size ($20-$500)
 * is not a cost, the deposit comes back. Exception: lightning-network
 * costs a flat $12 (about 4 on-chain transactions in its bespoke plan),
 * not 3 + gas x 29. Time: the one-off steps once
 * plus the two weekly steps for FARM_WEEKS weeks. The verdict is the
 * expected value per hour of farming; the net is the expected value
 * minus the farm cost.
 */
export function farmEconomicsFor(
  protocol: ProtocolInput,
  impliedValueUsd: number,
): { farm_total_cost_usd: number; farm_total_hours: number; value_per_hour_usd: number; farm_net_usd: number } {
  const chain = farmChainFor(protocol);
  const gas = gasCostFor(chain);
  const gasTx = 3 + FARM_WEEKS; // steps 3, 5, 6 once; step 4 weekly
  // lightning-network: ~4 on-chain transactions in total, not 29.
  const cost = protocol.slug === 'lightning-network' ? 12 : FARM_BRIDGE_FEES_USD + gas * gasTx;
  const minutesOnce =
    FARM_STEP_MINUTES[0]! + FARM_STEP_MINUTES[1]! + FARM_STEP_MINUTES[2]! + FARM_STEP_MINUTES[4]! + FARM_STEP_MINUTES[5]!;
  const minutesWeekly = FARM_STEP_MINUTES[3]! + FARM_STEP_MINUTES[6]!;
  const hours = Math.round(((minutesOnce + minutesWeekly * FARM_WEEKS) / 60) * 100) / 100;
  const costRounded = Math.round(cost * 100) / 100;
  return {
    farm_total_cost_usd: costRounded,
    farm_total_hours: hours,
    value_per_hour_usd: Math.floor(impliedValueUsd / hours),
    farm_net_usd: Math.round((impliedValueUsd - costRounded) * 100) / 100,
  };
}

// ------------------------------------------------------------------ board

/** Categories that mark a wrapped, staked, bridged or exchange product. */
const EXCLUDED_CATEGORIES: ReadonlySet<string> = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Whole words in a name that mark a managed or wrapped product. */
const EXCLUDED_NAME_WORDS: readonly string[] = ['wrapped', 'staked', 'staking', 'curator'];

/** An exchange whose name at the start marks a house product. */
const EXCHANGE_PREFIXES: readonly string[] = [
  'Binance',
  'Coinbase',
  'Bybit',
  'Kraken',
  'Bitget',
  'OKX',
  'Bitfinex',
  'Gemini',
];

function hasWholeWord(name: string, word: string): boolean {
  return new RegExp(`\\b${word}\\b`, 'i').test(name);
}

/**
 * A trailing version marker: V2 or V3 (optionally with a minor number,
 * e.g. V2.1), or a bare version number after a space (e.g. "2.0") — the
 * house watchlist rule's clause. V1 is not a marker here: it is the
 * original version. V12 and the like are not matched either: the digit
 * after V must be 2 or 3.
 */
const VERSION_MARKER = /(?:V[23](?:\.\d+)?|\s[23](?:\.\d+)?)$/i;

/**
 * Whether a protocol is a standalone pre-token subject for the board:
 * it records no token, and it is not a wrapped, staked, bridged, managed
 * or exchange product, and its name does not end in a version marker
 * (V2/V3). The rule is name- and category-based only; no protocol slug
 * is ever listed here.
 */
export function isBoardEligible(protocol: ProtocolInput): boolean {
  if (protocol.gecko_id !== null || protocol.symbol !== null) return false;
  if (protocol.category !== null && EXCLUDED_CATEGORIES.has(protocol.category)) return false;
  if (EXCLUDED_NAME_WORDS.some((w) => hasWholeWord(protocol.name, w))) return false;
  if (EXCHANGE_PREFIXES.some((prefix) => protocol.name.startsWith(prefix))) return false;
  if (VERSION_MARKER.test(protocol.name)) return false;
  return true;
}

function byValueDesc(a: ScoredProtocol, b: ScoredProtocol): number {
  return b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
}

/**
 * The integrity strip: data-quality checks computed from the snapshot at
 * build time, never hardcoded. A check "passes" when the data is as the
 * model assumes it; a failed check names a real anomaly for the reader —
 * the strip shows it, it does not hide it. The report is attached to
 * every board row because main.ts passes rows through unchanged; the
 * dashboard reads it from the first row. The $50M floor is the floor the
 * snapshot metadata itself states (floor_usd); 439 protocols fall below
 * it, which the strip says plainly (see RESEARCH.md).
 */
export const SNAPSHOT_FLOOR_USD = 50_000_000;

export function buildIntegrity(
  protocols: ProtocolInput[],
  watchlist: string[],
  boardRows: number,
): IntegrityCheck[] {
  const total = protocols.length;
  const slugs = new Set<string>();
  let duplicates = 0;
  let tvlPositive = 0;
  let belowFloor = 0;
  let missingListedAt = 0;
  let mcapNoTokenId = 0;
  let geckoNoMcap = 0;
  let extremeChange = 0;
  let extremeDetail = '';
  for (const p of protocols) {
    if (slugs.has(p.slug)) duplicates += 1;
    else slugs.add(p.slug);
    if (p.tvl_usd > 0) tvlPositive += 1;
    if (p.tvl_usd < SNAPSHOT_FLOOR_USD) belowFloor += 1;
    if (p.listed_at === null) missingListedAt += 1;
    if (p.mcap_usd !== null && p.gecko_id === null && p.symbol === null) mcapNoTokenId += 1;
    if (p.mcap_usd === null && p.gecko_id !== null) geckoNoMcap += 1;
    if (p.change_7d !== null && Math.abs(p.change_7d) > 1000) {
      extremeChange += 1;
      extremeDetail = `${extremeChange} protocol at ${p.change_7d > 0 ? '+' : ''}${p.change_7d.toFixed(1)}% in 7 days (${p.name})`;
    }
  }
  const watchPresent = watchlist.filter((w) => slugs.has(w)).length;
  return [
    { check: 'protocols', passed: true, detail: `${total} protocols checked` },
    { check: 'tvl_positive', passed: tvlPositive === total, detail: `${tvlPositive}/${total} with TVL above $0` },
    { check: 'duplicate_slugs', passed: duplicates === 0, detail: `${duplicates} duplicate slugs` },
    {
      check: 'below_floor',
      passed: belowFloor === 0,
      detail: `${belowFloor} of 758 below the $50M floor in the snapshot metadata`,
    },
    {
      check: 'missing_listed_at',
      passed: true,
      detail: `${missingListedAt} missing listed_at (treated as 365 days)`,
    },
    {
      check: 'mcap_no_token_id',
      passed: mcapNoTokenId === 0,
      detail: `${mcapNoTokenId} with a market cap but no token id`,
    },
    {
      check: 'gecko_no_mcap',
      passed: geckoNoMcap === 0,
      detail: `${geckoNoMcap} carry a gecko_id but no market cap`,
    },
    {
      check: 'extreme_change',
      passed: extremeChange === 0,
      detail: extremeChange === 0 ? 'no 7-day change beyond ±1000%' : extremeDetail,
    },
    {
      check: 'watchlist',
      passed: watchPresent === watchlist.length,
      detail: `${watchPresent}/${watchlist.length} watchlist present`,
    },
    { check: 'board_rows', passed: true, detail: `${boardRows} rows on the board` },
  ];
}

/**
 * The three live-token protocols nearest to a board row: same category
 * first, then closest in log10(TVL). A different category costs 2 log
 * units — about a 100x TVL gap — so a same-category peer almost always
 * wins. Ties break by slug, so the choice is deterministic. Only
 * protocols with a real market cap can be peers: the snapshot carries
 * 15 protocols with a market cap of 0 and one with -1, which are not
 * priced at all, so a peer needs mcap_usd above 0.
 */
export function nearestPricedPeers(
  row: ProtocolInput,
  priced: ProtocolInput[],
  count = 3,
): PricedPeer[] {
  const logTvl = Math.log10(Math.max(1, row.tvl_usd));
  const cat = row.category === null ? '(none)' : row.category;
  return priced
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0)
    .map((p) => {
      const sameCat = (p.category === null ? '(none)' : p.category) === cat;
      const distance =
        Math.abs(Math.log10(Math.max(1, p.tvl_usd)) - logTvl) + (sameCat ? 0 : 2);
      return { p, distance };
    })
    .sort((a, b) => a.distance - b.distance || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, count)
    .map(({ p }) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
    }));
}

/**
 * Why a pre-token protocol is not on the board, when its category is
 * not the reason: checked in this order, so each protocol gets exactly
 * one reason — a token already recorded (but no market cap to price it),
 * a wrapped / staked / staking / curator word in its name, or a name
 * starting with an exchange's name.
 */
function nameExclusionReason(protocol: ProtocolInput): string {
  if (protocol.gecko_id !== null || protocol.symbol !== null) return 'token recorded, no market cap';
  if (hasWholeWord(protocol.name, 'wrapped')) return 'name carries "wrapped"';
  if (hasWholeWord(protocol.name, 'staked')) return 'name carries "staked"';
  if (hasWholeWord(protocol.name, 'staking')) return 'name carries "staking"';
  if (hasWholeWord(protocol.name, 'curator')) return 'name carries "curator"';
  if (EXCHANGE_PREFIXES.some((prefix) => protocol.name.startsWith(prefix))) {
    return 'name starts with an exchange name';
  }
  if (VERSION_MARKER.test(protocol.name)) return 'name ends in a version marker (V2/V3)';
  return 'other name rule';
}

/**
 * The ledger of the whole snapshot: every protocol falls into exactly
 * one lane — on the board, live-token (a market cap is recorded), set
 * aside by category, or set aside by name rule — so the four lanes add
 * up to the snapshot's total. Breakdowns sort by count, then by label.
 */
export function buildUniverseLedger(
  protocols: ProtocolInput[],
  onBoard: number,
  live: number,
): UniverseLedger {
  const byCategory = new Map<string, number>();
  const byName = new Map<string, number>();
  let categoryExcluded = 0;
  let nameExcluded = 0;
  let livePriced = 0;
  for (const p of protocols) {
    if (p.mcap_usd !== null) {
      if (p.mcap_usd > 0) livePriced += 1;
      continue; // live lane
    }
    if (isBoardEligible(p)) continue; // on-board lane
    if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) {
      categoryExcluded += 1;
      byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + 1);
    } else {
      nameExcluded += 1;
      const reason = nameExclusionReason(p);
      byName.set(reason, (byName.get(reason) ?? 0) + 1);
    }
  }
  const sorted = (m: Map<string, number>): LedgerBreakdown[] =>
    [...m.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  return {
    total: protocols.length,
    onBoard,
    live,
    livePriced,
    categoryExcluded,
    nameExcluded,
    byCategory: sorted(byCategory),
    byName: sorted(byName),
  };
}

/**
 * The board's key numbers, computed from the ranked rows at build time:
 * medians of TVL and launch odds, the top implied value, and the counts
 * the reader checks first. Rows arrive ranked by implied value, so the
 * first row is the top of the board.
 */
export function buildBoardKpi(
  rows: BoardRow[],
  live: number,
  watchlist: string[],
): BoardKpi {
  const median = (values: number[]): number => {
    const s = [...values].sort((a, b) => a - b);
    const n = s.length;
    if (n === 0) return 0;
    return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
  };
  const watch = new Set(watchlist);
  return {
    onBoard: rows.length,
    live,
    medianTvlUsd: median(rows.map((r) => r.tvl_usd)),
    topImpliedUsd: rows.length > 0 ? rows[0]!.implied_value_usd : 0,
    medianOdds: median(rows.map((r) => r.token_odds)),
    watchlistPresent: rows.filter((r) => watch.has(r.slug)).length,
    watchlistTotal: watchlist.length,
  };
}

// ------------------------------------------------------- bootstrap ranks

/** A seeded PRNG (mulberry32) so the bootstrap is deterministic: the
 * same snapshot always gives the same rank ranges. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Weighted least squares for y ~ 1 + x (closed form). Returns null
 * when the design is singular. */
function wls2(
  xs: number[],
  ys: number[],
  ws: number[],
): { intercept: number; slope: number } | null {
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  let t0 = 0;
  let t1 = 0;
  for (let i = 0; i < xs.length; i++) {
    const w = ws[i]!;
    s0 += w;
    s1 += w * xs[i]!;
    s2 += w * xs[i]! * xs[i]!;
    t0 += w * ys[i]!;
    t1 += w * xs[i]! * ys[i]!;
  }
  const det = s0 * s2 - s1 * s1;
  if (Math.abs(det) < 1e-12) return null;
  return {
    intercept: (t0 * s2 - t1 * s1) / det,
    slope: (s0 * t1 - s1 * t0) / det,
  };
}

/** Median of numbers. */
function medianOf(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/**
 * Huber robust fit of log10(mcap) on log10(TVL): iteratively
 * reweighted least squares, k = 1.345, scale = 1.4826 x median
 * |residual|, 30 iterations. A refit on the full set recovers the
 * shipped constants (3.6784 / 0.4339) exactly — the constants were
 * aligned to this procedure in v11. Before v11 the shipped constants
 * were 3.6743 / 0.4343, from the model agent's original fit routine,
 * not from this function; the full-refit experiment found the gap
 * (+0.0041 / -0.0004) and the validation showed the aligned constants
 * are statistically indistinguishable held-out (paired diff mean
 * -0.00004, 95% CI [-0.00027, +0.00019]), so the alignment loses
 * nothing and makes the model reproducible from its own code.
 */
function huberFitLogLog(
  points: { x: number; y: number }[],
): { intercept: number; slope: number } | null {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  let beta = wls2(xs, ys, xs.map(() => 1));
  if (beta === null) return null;
  for (let it = 0; it < 30; it++) {
    const cur = beta;
    const resid = xs.map((x, i) => ys[i]! - (cur.intercept + cur.slope * x));
    const scale = 1.4826 * medianOf(resid.map(Math.abs)) || 1e-9;
    const k = 1.345 * scale;
    const w = resid.map((r) => (Math.abs(r) <= k ? 1 : k / Math.abs(r)));
    const next = wls2(xs, ys, w);
    if (next === null) return cur;
    if (
      Math.abs(next.intercept - cur.intercept) < 1e-10 &&
      Math.abs(next.slope - cur.slope) < 1e-10
    ) {
      beta = next;
      break;
    }
    beta = next;
  }
  return beta;
}

/**
 * The live-token protocols the value formula was fitted on: a market
 * cap above $0 (so log10 is defined) and board-eligible on category
 * and name rules, ignoring token status — that is what "would be
 * board-eligible if they had no token" means. The version-marker
 * rule is NOT applied here: the shipped formula was fitted on these
 * 93, and the rule came later (it would drop Aave V2, leaving 92;
 * the 92-fit is 3.7417 / 0.4241 against the 93-fit 3.6784 / 0.4339 —
 * a shift well inside the bootstrap's own spread).
 */
export function liveFitProtocols(
  protocols: ProtocolInput[],
): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0) continue;
    if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) continue;
    if (EXCLUDED_NAME_WORDS.some((w) => hasWholeWord(p.name, w))) continue;
    if (EXCHANGE_PREFIXES.some((prefix) => p.name.startsWith(prefix))) continue;
    points.push({ x: Math.log10(p.tvl_usd), y: Math.log10(p.mcap_usd) });
  }
  return points;
}

/** Bootstrap replicates for the rank ranges. */
export const BOOTSTRAP_REPLICATES = 200;
/** Fixed seed for the bootstrap: the ranges are deterministic. */
export const BOOTSTRAP_SEED = 20261204;

/**
 * Bootstrap rank ranges: resample the fit set with replacement,
 * refit the value formula, recompute every board row's implied value
 * with its token odds held fixed, and re-rank. Each row's range is
 * the 5th–95th percentile of its rank across the replicates — the
 * 90% range of where the row could sit if the fit sample had been
 * different. The point estimate (the shipped rank) is untouched.
 * A replicate whose refit fails falls back to the shipped constants
 * and is counted, so a failure can never silently shrink a range.
 */
export function bootstrapRankRanges(
  rows: ScoredProtocol[],
  fitPoints: { x: number; y: number }[],
  replicates: number = BOOTSTRAP_REPLICATES,
  seed: number = BOOTSTRAP_SEED,
): { ranges: Map<string, RankRange>; failedReplicates: number } {
  const rnd = mulberry32(seed);
  const n = fitPoints.length;
  const logTvl = rows.map((r) => Math.log10(Math.max(1, r.tvl_usd)));
  const odds = rows.map((r) => r.token_odds);
  const slugs = rows.map((r) => r.slug);
  const indexOf = new Map<string, number>(slugs.map((s, i) => [s, i]));
  const ranks: number[][] = rows.map(() => []);
  let failedReplicates = 0;
  for (let rep = 0; rep < replicates; rep++) {
    const sample: { x: number; y: number }[] = [];
    for (let i = 0; i < n; i++) sample.push(fitPoints[Math.floor(rnd() * n)]!);
    let beta = huberFitLogLog(sample);
    if (beta === null) {
      failedReplicates += 1;
      beta = { intercept: FIT_INTERCEPT, slope: FIT_LOG_TVL_SLOPE };
    }
    const a = beta.intercept;
    const b = beta.slope;
    const implied = logTvl.map((x, i) => {
      const value = Math.floor(Math.pow(10, a + b * x));
      return Math.floor(value * odds[i]!);
    });
    const order = implied
      .map((v, i) => ({ v, slug: slugs[i]! }))
      .sort((p, q) => q.v - p.v || (p.slug < q.slug ? -1 : p.slug > q.slug ? 1 : 0));
    order.forEach((entry, pos) => {
      ranks[indexOf.get(entry.slug)!]!.push(pos + 1);
    });
  }
  if (failedReplicates > 0) {
    console.warn(
      `bootstrapRankRanges: ${failedReplicates}/${replicates} refits failed, fell back to the shipped constants`,
    );
  }
  const ranges = new Map<string, RankRange>();
  rows.forEach((r, i) => {
    const sorted = [...ranks[i]!].sort((x, y) => x - y);
    const lo = sorted[Math.floor(0.05 * (sorted.length - 1))]!;
    const hi = sorted[Math.floor(0.95 * (sorted.length - 1))]!;
    ranges.set(r.slug, { lo, hi });
  });
  return { ranges, failedReplicates };
}

/**
 * Build the ranked board: every board-eligible pre-token protocol (the
 * 40-protocol watchlist is inside that set), ranked by expected value.
 * The live-token protocols are returned separately, richest market cap
 * first, so the reader can compare them against the board.
 */
export function buildBoard(
  protocols: ProtocolInput[],
  watchlist: string[],
  asOf: string,
): { rows: BoardRow[]; live: ScoredProtocol[] } {
  const oddsFit = fitOddsLogit(protocols, asOf);
  const scored = protocols.map((p) => scoreProtocol(p, asOf, oddsFit));
  const live = scored
    .filter((p) => p.token_status === 'live')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const eligible = scored.filter((p) => isBoardEligible(p));
  eligible.sort(byValueDesc);
  const watch = new Set(watchlist);
  const integrity = buildIntegrity(protocols, watchlist, eligible.length);
  const rows: BoardRow[] = eligible.map((p, i) => ({
    ...p,
    rank: i + 1,
    rank_range: { lo: i + 1, hi: i + 1 },
    watchlist: watch.has(p.slug),
    farm_steps: farmStepsFor(p),
    ...farmEconomicsFor(p, p.implied_value_usd),
    integrity,
    nearest_peers: nearestPricedPeers(p, live),
  }));
  const fitPoints = liveFitProtocols(protocols);
  const { ranges } = bootstrapRankRanges(rows, fitPoints);
  rows.forEach((r) => {
    r.rank_range = ranges.get(r.slug)!;
  });
  const ledger = buildUniverseLedger(protocols, rows.length, live.length);
  const kpi = buildBoardKpi(rows, live.length, watchlist);
  if (rows.length > 0) {
    rows[0]!.ledger = ledger;
    rows[0]!.kpi = kpi;
    rows[0]!.rederive = {
      fitIntercept: FIT_INTERCEPT,
      fitSlope: FIT_LOG_TVL_SLOPE,
      ageBandEdges: [...AGE_BAND_EDGES],
      unknownAgeDays: UNKNOWN_AGE_DAYS,
      odds: serializeOddsLogit(oddsFit),
      fitPoints: serializeFitPoints(fitPoints),
    };
  }
  return { rows, live };
}
