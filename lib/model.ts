// lib/model.ts — the radar-2 value model and the farm-plan generator.
//
// The model turns a protocol's own DefiLlama figures into one number, the
// implied value of a token it has not issued yet:
//
//   implied = TVL x 0.25 x growth factor x maturity factor
//   growth factor   = 1 + 0.75 x clamp(change_7d, -60, 150) / 100
//   maturity factor = 0.5 + 0.5 x min(age in days, 1095) / 1095
//
// Age counts whole days from listed_at to the snapshot date; a protocol
// with no listing date counts as 365 days old. A protocol records a live
// token when its mcap_usd is set; otherwise it is pre-token. The implied
// value is the model's own claim, never a promise that a token will launch.
//
// The board ranks standalone pre-token protocols. A protocol is board
// eligible when it records no token (both gecko_id and symbol are null),
// its category is not a wrapped, staked, bridged or exchange product, its
// name carries no whole word wrapped, staked, staking or curator (a curator
// vault is a managed product, not a standalone protocol), and its name does
// not begin with an exchange's name. No version-marker rule is applied:
// a V2 or V3 of a pre-token protocol is still the same protocol to farm.

export const MODEL_VERSION = 'radar-2';
export const BASE_MULTIPLE = 0.25;
export const GROWTH_WEIGHT = 0.75;
export const GROWTH_FLOOR = -60;
export const GROWTH_CAP = 150;
export const MATURITY_DAYS = 1095;
export const MATURITY_FLOOR = 0.5;
export const MATURITY_RANGE = 0.5;
export const UNKNOWN_AGE_DAYS = 365;
export const BOARD_SIZE = 200;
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
  implied_value_usd: number;
}

/** One ranked board row, with its farm plan. */
export interface BoardRow extends ScoredProtocol {
  rank: number;
  watchlist: boolean;
  farm_steps: string[];
}

function clamp(value: number, low: number, high: number): number {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

/** Whole days between two ISO dates, or the unknown-age fallback. */
function daysBetween(fromIso: string | null, toIso: string): number {
  if (fromIso === null) return UNKNOWN_AGE_DAYS;
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  if (Number.isNaN(from) || Number.isNaN(to)) return UNKNOWN_AGE_DAYS;
  return Math.max(0, Math.floor((to - from) / 86400000));
}

/** The growth factor: a reported 7-day change, clamped, weighted, shifted. */
export function growthFactor(change7d: number | null): number {
  const change = change7d === null ? 0 : change7d;
  return 1 + GROWTH_WEIGHT * (clamp(change, GROWTH_FLOOR, GROWTH_CAP) / 100);
}

/** The maturity factor: half at day zero, full after three tokenless years. */
export function maturityFactor(ageDays: number): number {
  return MATURITY_FLOOR + MATURITY_RANGE * (Math.min(ageDays, MATURITY_DAYS) / MATURITY_DAYS);
}

/** The implied value in whole dollars, rounded down. */
export function impliedValue(protocol: ProtocolInput, asOf: string): number {
  const age = daysBetween(protocol.listed_at, asOf);
  const value =
    protocol.tvl_usd * BASE_MULTIPLE * growthFactor(protocol.change_7d) * maturityFactor(age);
  return Math.floor(value);
}

/** A protocol is live when the snapshot records a market cap for it. */
export function isLive(protocol: ProtocolInput): boolean {
  return protocol.mcap_usd !== null;
}

/** Attach the model's read-out to one protocol. */
export function scoreProtocol(protocol: ProtocolInput, asOf: string): ScoredProtocol {
  return {
    ...protocol,
    token_status: isLive(protocol) ? 'live' : 'pre-token',
    age_days: daysBetween(protocol.listed_at, asOf),
    implied_value_usd: impliedValue(protocol, asOf),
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
 * Build the ranked board: every watchlist protocol plus the 160
 * highest-valued other eligible protocols, 200 rows in all, ranked by
 * implied value. The live-token protocols are returned separately, richest
 * market cap first, so the reader can compare them against the board.
 */
export function buildBoard(
  protocols: ProtocolInput[],
  watchlist: string[],
  asOf: string,
): { rows: BoardRow[]; live: ScoredProtocol[] } {
  const scored = protocols.map((p) => scoreProtocol(p, asOf));
  const live = scored
    .filter((p) => p.token_status === 'live')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const eligible = scored.filter((p) => isBoardEligible(p));
  const watch = new Set(watchlist);
  const picked: ScoredProtocol[] = [];
  const pickedSlugs = new Set<string>();
  for (const slug of watchlist) {
    const found = eligible.find((p) => p.slug === slug);
    if (found !== undefined) {
      picked.push(found);
      pickedSlugs.add(slug);
    }
  }
  const others = eligible
    .filter((p) => !pickedSlugs.has(p.slug))
    .sort(byValueDesc)
    .slice(0, BOARD_SIZE - picked.length);
  picked.push(...others);
  picked.sort(byValueDesc);
  const rows: BoardRow[] = picked.map((p, i) => ({
    ...p,
    rank: i + 1,
    watchlist: watch.has(p.slug),
    farm_steps: farmStepsFor(p),
  }));
  return { rows, live };
}
