// lib/model.ts — the radar-3 value model and the farm-plan generator.
//
// The model turns a protocol's own DefiLlama figures into one number, the
// expected value of a token it has not issued yet:
//
//   value_if_launched = 10 ^ (3.6743 + 0.4343 x log10(TVL))
//   token_odds        = smoothed launch rate for the protocol's category
//                       and age band, from the snapshot's own launch record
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
// The odds are validated held-out on all 758 protocols (AUC 0.586, Brier
// 0.1530 against 0.1539 for the constant global rate): a real but modest
// signal, smoothed toward the global launch rate of 0.190.
//
// Age counts whole days from listed_at to the snapshot date; a protocol
// with no listing date counts as 365 days old. A protocol records a live
// token when its mcap_usd is set; otherwise it is pre-token. The implied
// value is the model's own claim, never a promise that a token will launch.
//
// The board ranks every board-eligible pre-token protocol: the 40-protocol
// watchlist plus all other eligible protocols (207 rows in this snapshot).
// A protocol is board eligible when it records no token (both gecko_id
// and symbol are null), its category is not a wrapped, staked, bridged
// or exchange product, its name carries no whole word wrapped, staked,
// staking or curator (a curator vault is a managed product, not a
// standalone protocol), and its name does not begin with an exchange's
// name. No version-marker rule is applied: a V2 or V3 of a pre-token
// protocol is still the same protocol to farm.

export const MODEL_VERSION = 'radar-3';
/** Intercept of the fitted log-log value model (Huber fit, n=93). */
export const FIT_INTERCEPT = 3.6743;
/** Slope of log10(TVL) in the fitted value model. */
export const FIT_LOG_TVL_SLOPE = 0.4343;
/** Laplace smoothing strength for the launch odds. */
export const ODDS_ALPHA = 10;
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

/** One ranked board row, with its farm plan. */
export interface BoardRow extends ScoredProtocol {
  rank: number;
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
}

/** One data-quality check over the snapshot, for the integrity strip. */
export interface IntegrityCheck {
  check: string;
  /** True when the data is as the model assumes it; false names a real anomaly. */
  passed: boolean;
  /** The strip fragment, with the real numbers in it. */
  detail: string;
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

/** Launch counts behind the odds, grouped three ways. */
export interface OddsTable {
  globalRate: number;
  byCategoryAge: Map<string, { live: number; total: number }>;
  byCategory: Map<string, { live: number; total: number }>;
  byAgeBand: Map<number, { live: number; total: number }>;
}

function tally(into: Map<string | number, { live: number; total: number }>, key: string | number, launched: boolean): void {
  const slot = into.get(key) ?? { live: 0, total: 0 };
  slot.total += 1;
  if (launched) slot.live += 1;
  into.set(key, slot);
}

/**
 * Count, over every protocol in the snapshot, how often a token has
 * launched — by (category, age band), by category, and by age band — and
 * the overall launch rate. A protocol counts as launched when the
 * snapshot records a market cap for it.
 */
export function buildOddsTable(protocols: ProtocolInput[], asOf: string): OddsTable {
  const byCategoryAge = new Map<string, { live: number; total: number }>();
  const byCategory = new Map<string, { live: number; total: number }>();
  const byAgeBand = new Map<number, { live: number; total: number }>();
  let launched = 0;
  for (const p of protocols) {
    const isLaunched = p.mcap_usd !== null;
    if (isLaunched) launched += 1;
    const cat = p.category === null ? '(none)' : p.category;
    const band = ageBand(daysBetween(p.listed_at, asOf));
    tally(byCategoryAge, `${cat}|${band}`, isLaunched);
    tally(byCategory, cat, isLaunched);
    tally(byAgeBand, band, isLaunched);
  }
  return {
    globalRate: protocols.length > 0 ? launched / protocols.length : 0,
    byCategoryAge,
    byCategory,
    byAgeBand,
  };
}

/**
 * The chance this protocol launches a token: the smoothed launch rate
 * for its (category, age band) when that cell has at least 8 protocols,
 * else its category rate (at least 10), else its age-band rate, else the
 * global rate. Smoothing pulls every rate toward the global rate.
 */
export function tokenOdds(protocol: ProtocolInput, table: OddsTable, asOf: string): number {
  const smooth = (live: number, total: number): number =>
    (live + ODDS_ALPHA * table.globalRate) / (total + ODDS_ALPHA);
  const cat = protocol.category === null ? '(none)' : protocol.category;
  const band = ageBand(daysBetween(protocol.listed_at, asOf));
  const cell = table.byCategoryAge.get(`${cat}|${band}`);
  if (cell !== undefined && cell.total >= 8) return smooth(cell.live, cell.total);
  const byCat = table.byCategory.get(cat);
  if (byCat !== undefined && byCat.total >= 10) return smooth(byCat.live, byCat.total);
  const byAge = table.byAgeBand.get(band);
  if (byAge !== undefined) return smooth(byAge.live, byAge.total);
  return table.globalRate;
}

/** A protocol is live when the snapshot records a market cap for it. */
export function isLive(protocol: ProtocolInput): boolean {
  return protocol.mcap_usd !== null;
}

/** Attach the model's read-out to one protocol. */
export function scoreProtocol(
  protocol: ProtocolInput,
  asOf: string,
  oddsTable: OddsTable,
): ScoredProtocol {
  const value = valueIfLaunched(protocol);
  const odds = tokenOdds(protocol, oddsTable, asOf);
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
};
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
export function farmStepsFor(protocol: ProtocolInput): string[] {
  const name = protocol.name;
  const chain = protocol.chains.length > 0 ? protocol.chains[0]! : 'its main chain';
  const gas = gasFor(chain);
  const category = protocol.category === null ? 'protocol' : protocol.category;
  const first = firstActionFor(protocol.category);
  const weekly = weeklyActionFor(protocol.category);
  return [
    `Set up a fresh wallet for ${name} on ${chain} - a separate browser wallet for a small position, or a hardware wallet for a large one - and never reuse a wallet holding large funds for airdrop farming. Add the ${chain} network, then verify the official site and contract addresses from the protocol docs before connecting, and beware of lookalike sites and fake airdrop links. Cost: $0 (a hardware wallet costs about $50-$150 if you buy one). Time: about 20 minutes.`,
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
 * is not a cost, the deposit comes back. Time: the one-off steps once
 * plus the two weekly steps for FARM_WEEKS weeks. The verdict is the
 * expected value per hour of farming; the net is the expected value
 * minus the farm cost.
 */
export function farmEconomicsFor(
  protocol: ProtocolInput,
  impliedValueUsd: number,
): { farm_total_cost_usd: number; farm_total_hours: number; value_per_hour_usd: number; farm_net_usd: number } {
  const chain = protocol.chains.length > 0 ? protocol.chains[0]! : '';
  const gas = gasCostFor(chain);
  const gasTx = 3 + FARM_WEEKS; // steps 3, 5, 6 once; step 4 weekly
  const cost = FARM_BRIDGE_FEES_USD + gas * gasTx;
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
 * Whether a protocol is a standalone pre-token subject for the board:
 * it records no token, and it is not a wrapped, staked, bridged, managed
 * or exchange product. The rule is name- and category-based only; no
 * protocol slug is ever listed here.
 */
export function isBoardEligible(protocol: ProtocolInput): boolean {
  if (protocol.gecko_id !== null || protocol.symbol !== null) return false;
  if (protocol.category !== null && EXCLUDED_CATEGORIES.has(protocol.category)) return false;
  if (EXCLUDED_NAME_WORDS.some((w) => hasWholeWord(protocol.name, w))) return false;
  if (EXCHANGE_PREFIXES.some((prefix) => protocol.name.startsWith(prefix))) return false;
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
      detail: `${belowFloor} below the $50M floor in the snapshot metadata`,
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
  const oddsTable = buildOddsTable(protocols, asOf);
  const scored = protocols.map((p) => scoreProtocol(p, asOf, oddsTable));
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
    watchlist: watch.has(p.slug),
    farm_steps: farmStepsFor(p),
    ...farmEconomicsFor(p, p.implied_value_usd),
    integrity,
  }));
  return { rows, live };
}
