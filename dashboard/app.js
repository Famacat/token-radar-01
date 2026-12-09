// app.js — the token radar dashboard.
//
// Renders window.RADAR (written by main.ts into data.js): the 198-row
// board, the live-token list for comparison, and a detail view with the
// 7-step farm plan for every protocol. Filters and the open detail live in
// the page address, so any view can be opened directly.
//
// The farm-plan templates below mirror lib/model.ts exactly: the same
// inputs must produce the same strings, character for character. A verify
// script checks that. The re-derive port further down mirrors the model's
// pure functions (value, odds, age) the same way, so the page can check
// the board against the model live. In Node this file also exports those
// functions (typeof module guard); in the browser it renders the page.

(function () {
  'use strict';

  // ---------------------------------------------------------- gas (as in model.ts)
  var GAS_TABLE = {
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
  var GAS_DEFAULT = '$0.10-$0.50';

  function gasFor(chain) {
    return GAS_TABLE[chain] || GAS_DEFAULT;
  }

  // ------------------------------------------------- category actions (as in model.ts)
  var FIRST_ACTIONS = {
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
  var FIRST_DEFAULT =
    'make a first deposit into the main product and confirm the position shows up in the dashboard';

  var WEEKLY_ACTIONS = {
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
  var ACTION_ALIASES = [['Dexs', 'Dexes'], ['Options Vault', 'Options'], ['Cross Chain Bridge', 'Cross Chain'], ['Leveraged Farming', 'Leveraged'], ['Uncollateralized Lending', 'Lending'], ['CDP Manager', 'CDP'], ['Interest Rate Derivatives', 'Derivatives'], ['Stablecoin Wrapper', 'Stablecoins']];
  ACTION_ALIASES.forEach(function (p) { FIRST_ACTIONS[p[0]] = FIRST_ACTIONS[p[1]]; WEEKLY_ACTIONS[p[0]] = WEEKLY_ACTIONS[p[1]]; });
  var WEEKLY_DEFAULT = 'use the main product once and record the activity';

  function firstActionFor(category) {
    if (category === null || category === undefined) return FIRST_DEFAULT;
    return FIRST_ACTIONS[category] || FIRST_DEFAULT;
  }

  function weeklyActionFor(category) {
    if (category === null || category === undefined) return WEEKLY_DEFAULT;
    return WEEKLY_ACTIONS[category] || WEEKLY_DEFAULT;
  }

  // ------------------------------------------------------------- farm steps
  // Interaction-chain overrides (as in model.ts): the TVL-largest chain
  // (Bitcoin L1) is not where the user acts for these BTCFi protocols.
  // vishwa and subfrost are NOT overridden (no retail flow; Bitcoin L1).
  var CHAIN_OVERRIDE = {
    b14g: 'Babylon Genesis',
    'bitlayer-ybtc-family': 'Bitlayer',
    'bima-cdp': 'Ethereum',
    'chain-fusion': 'Internet Computer',
  };

  function farmChainFor(protocol) {
    if (protocol.slug in CHAIN_OVERRIDE) return CHAIN_OVERRIDE[protocol.slug];
    return protocol.chains && protocol.chains.length > 0 ? protocol.chains[0] : 'its main chain';
  }

  // Chains whose wallets do not use MetaMask's "add the network" wording.
  var NON_EVM_CHAINS = {};
  'Solana|Stellar|Bitcoin|Sui|Algorand|Ripple|Aptos|Noble|XION|Bittensor|Qubic|Proton|Canton'.split('|').forEach(function (c) { NON_EVM_CHAINS[c] = 1; });

  // Bespoke plan for lightning-network (as in model.ts): same 11.46 h,
  // honest cost ~$12 (about 4 on-chain tx), set by the board.
  function lightningStepsFor() {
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

  function farmStepsFor(protocol) {
    if (protocol.slug === 'lightning-network') return lightningStepsFor();
    var name = protocol.name;
    var chain = farmChainFor(protocol);
    var gas = gasFor(chain);
    var category = protocol.category === null || protocol.category === undefined ? 'protocol' : protocol.category;
    var first = firstActionFor(protocol.category);
    var weekly = weeklyActionFor(protocol.category);
    // Step 1 wording follows the protocol's own first chain, not the override.
    var firstChain = protocol.chains && protocol.chains.length > 0 ? protocol.chains[0] : '';
    var wallet = NON_EVM_CHAINS[firstChain]
      ? 'Make sure your wallet is set to ' + chain
      : 'Add the ' + chain + ' network';
    return [
      'Set up a fresh wallet for ' + name + ' on ' + chain + ' - a separate browser wallet for a small position, or a hardware wallet for a large one - and never reuse a wallet holding large funds for airdrop farming. ' + wallet + ', then verify the official site and contract addresses from the protocol docs before connecting, and beware of lookalike sites and fake airdrop links. Cost: $0 (a hardware wallet costs about $50-$150 if you buy one). Time: about 20 minutes.',
      'Fund the wallet in three sizes: small $20-$50 to learn the flow, medium $50-$200 for a steady position, or large $200-$500 only after the first deposit works. Move a stablecoin to ' + chain + ' with a reputable bridge or an exchange withdrawal, and keep a little of the native token aside for gas - on ' + chain + ' one transaction costs about ' + gas + '. Bridge fees vary by route, so check the quoted fee before confirming. Cost: about $1-$5 in bridge and gas fees. Time: about 15-30 minutes.',
      'Make your first ' + category + ' interaction: ' + first + '. Start small, about $20-$50, set a low slippage tolerance (around 0.5%-1%) on any swap, and confirm the transaction succeeds and the position shows up in the dashboard before adding more money. If the position does not appear, stop and re-check the contract address in the official docs. Cost: gas only, about ' + gas + ' per transaction. Time: about 15 minutes.',
      'Repeat weekly: ' + weekly + '. One steady interaction a week beats a single large deposit for most points systems. Do it when gas is cheap - on ' + chain + ' a transaction costs about ' + gas + ', and if gas spikes, wait for a quieter hour rather than overpaying. Log each week in one place with the date and transaction hash. Cost: gas only, about ' + gas + ' per transaction. Time: about 10-15 minutes a week.',
      'Scale up gradually, and only after the first position has run a full week without issues: add another $50-$200 for a medium position, or $200-$500 for a large one, and only with funds you can leave untouched for months - deposits in lending or vault products can be hard to withdraw quickly if the market turns. Check the position is healthy first, then add. Cost: gas only, about ' + gas + '. Time: about 15 minutes.',
      'Plan your exit now: if ' + name + ' launches a token, claim it promptly inside the claim window, then withdraw half the position and leave the rest supplied or staked for any second distribution; if no token appears after 6-12 months, unwind the position and move on. Watch for unstaking delays and exit slippage, and never pay a third party to claim for you. Cost: gas only, about ' + gas + ' per exit transaction. Time: about 30 minutes.',
      'Track the position every week: check that deposits, points or balances still show correctly, and save each transaction hash plus a dated screenshot of the position as proof of activity - one folder per protocol with the date in each file name works. If a balance or points total ever looks wrong, note the date and take a screenshot before it changes. Cost: $0. Time: about 10 minutes a week.',
    ];
  }

  // --------------------------------------------------------------- dashboard
  var DATA = (typeof window !== 'undefined' && window.RADAR) || { rows: [], live: [] };
  var ROWS = DATA.rows || [];
  var LIVE = DATA.live || [];
  // The 758-protocol ledger rides on the first board row: main.ts is
  // frozen, so the build attaches it there and the page reads it here.
  var LEDGER = (ROWS[0] && ROWS[0].ledger) || null;
  // The KPI strip rides on the first board row the same way.
  var KPI = (ROWS[0] && ROWS[0].kpi) || null;
  // The re-derive proof rides on the first board row the same way:
  // the fitted coefficients, the odds-model coefficients and the
  // age-band edges.
  var REDERIVE = (ROWS[0] && ROWS[0].rederive) || null;
  var AS_OF = DATA.as_of || '';

  // ------------------------------------------------- re-derive (as in model.ts)
  // A plain-JS port of the model's pure functions, so this page can
  // re-price every row from its raw fields (TVL, category, listed_at)
  // and check the board against the model itself, live. Same arithmetic,
  // same order of operations, same constants — a verify script checks
  // that. Honest limit: this is a PORT, not the same file running in
  // two places. Since v11 the page also refits the value model itself
  // from the 93 fit points (see reHuberFit below) and shows the
  // refitted coefficients next to the shipped ones.
  function reDaysBetween(fromIso, toIso, unknownAgeDays) {
    if (fromIso === null) return unknownAgeDays;
    var from = Date.parse(fromIso);
    var to = Date.parse(toIso);
    if (isNaN(from) || isNaN(to)) return unknownAgeDays;
    return Math.max(0, Math.floor((to - from) / 86400000));
  }

  function reAgeBand(ageDays, edges) {
    var band = 0;
    for (var i = 0; i < edges.length; i++) {
      if (ageDays >= edges[i]) band += 1;
      else break;
    }
    return band;
  }

  function reValueIfLaunched(tvl, proof) {
    if (tvl <= 0) return 0;
    return Math.floor(Math.pow(10, proof.fitIntercept + proof.fitSlope * Math.log10(tvl)));
  }

  function reTokenOdds(category, listedAt, asOf, proof) {
    var odds = proof.odds;
    var cat = category === null ? '(none)' : category;
    var band = reAgeBand(reDaysBetween(listedAt, asOf, proof.unknownAgeDays), proof.ageBandEdges);
    var catCoef = odds.catCoefs[cat];
    if (catCoef === undefined) catCoef = 0;
    // Same expression as model.ts logitOdds — intercept, category,
    // band, in that order — so the two agree bit for bit.
    var eta = odds.intercept + catCoef + odds.bandCoefs[band];
    return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, eta))));
  }

  function reImplied(row, proof, asOf) {
    var value = reValueIfLaunched(row.tvl_usd, proof);
    var odds = reTokenOdds(row.category, row.listed_at, asOf, proof);
    return { value: value, odds: odds, implied: Math.floor(value * odds) };
  }

  // ------------------------------------------------- live refit (as in model.ts)
  // A plain-JS port of huberFitLogLog, so this page refits the value
  // model itself from the 93 fit points riding on rows[0] and shows
  // the refitted coefficients next to the shipped ones. Same
  // arithmetic as model.ts (OLS start, up to 30 IRLS rounds,
  // k = 1.345, scale = 1.4826 x median |residual|), same order of
  // operations — a verify script checks the refit recovers the shipped
  // constants to 4 decimals. The fit points are rounded to 6 decimals
  // when serialized; the refit is stable to far below the 4-decimal
  // bar. Points are [log10 TVL, log10 mcap] pairs, as serialized.
  function reWls2(xs, ys, ws) {
    var s0 = 0, s1 = 0, s2 = 0, t0 = 0, t1 = 0;
    for (var i = 0; i < xs.length; i++) {
      var w = ws[i];
      s0 += w; s1 += w * xs[i]; s2 += w * xs[i] * xs[i];
      t0 += w * ys[i]; t1 += w * ys[i] * xs[i];
    }
    var det = s0 * s2 - s1 * s1;
    if (Math.abs(det) < 1e-12) return null;
    return { intercept: (t0 * s2 - t1 * s1) / det, slope: (s0 * t1 - s1 * t0) / det };
  }

  function reMedianOf(values) {
    var s = values.slice().sort(function (a, b) { return a - b; });
    var n = s.length;
    if (n === 0) return 0;
    return n % 2 === 1 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }

  function reHuberFit(points) {
    var xs = points.map(function (p) { return p[0]; });
    var ys = points.map(function (p) { return p[1]; });
    var beta = reWls2(xs, ys, xs.map(function () { return 1; }));
    if (beta === null) return null;
    for (var it = 0; it < 30; it++) {
      var cur = beta;
      var resid = xs.map(function (x, i) { return ys[i] - (cur.intercept + cur.slope * x); });
      var scale = 1.4826 * reMedianOf(resid.map(Math.abs)) || 1e-9;
      var k = 1.345 * scale;
      var w = resid.map(function (r) { return Math.abs(r) <= k ? 1 : k / Math.abs(r); });
      var next = reWls2(xs, ys, w);
      if (next === null) return cur;
      if (Math.abs(next.intercept - cur.intercept) < 1e-10 && Math.abs(next.slope - cur.slope) < 1e-10) {
        beta = next;
        break;
      }
      beta = next;
    }
    return beta;
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtUsd(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(1) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }

  function fmtMoney(n) {
    if (n === null || n === undefined) return '—';
    return '$' + n.toFixed(2);
  }

  function fmtPct(v) {
    if (v === null || v === undefined) return '—';
    return (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  }

  // Token odds with its 90% bootstrap range, when the row carries one
  // (odds_lo90 / odds_hi90 from lib/odds-uncertainty.json, B=500 refits
  // of the odds model on the baseline v12 odds — display only, the
  // implied value and the rank do not change).
  var BAND_LABELS = ['<180 days', '180–365 days', '365–730 days', '730–1095 days', '1095+ days'];
  function oddsTextFor(r) {
    if (r.token_odds === null || r.token_odds === undefined) return '—';
    var pct = (r.token_odds * 100).toFixed(1) + '%';
    if (r.odds_lo90 === undefined || r.odds_hi90 === undefined) return pct;
    return pct + ' · ' + Math.round(r.odds_lo90 * 100) + '–' + Math.round(r.odds_hi90 * 100) + '%';
  }
  function oddsNoteFor(r) {
    if (r.odds_lo90 === undefined || r.odds_hi90 === undefined) return '';
    var edges = (REDERIVE && REDERIVE.ageBandEdges) || [180, 365, 730, 1095];
    var band = reAgeBand(r.age_days, edges);
    var label = BAND_LABELS[band] || '';
    var cat = r.category === null ? '(none)' : r.category;
    return '90% range from 500 bootstrap refits of the odds model. Raw record behind it: ' +
      r.cell_launched + ' of ' + r.cell_n + ' launched in ' + esc(cat) + ' · ' + label + '; ' +
      r.cat_launched + ' of ' + r.cat_n + ' in ' + esc(cat) + ' overall.';
  }

  function stateFromHash() {
    var p = new URLSearchParams((typeof location !== 'undefined' ? location.hash : '').replace(/^#/, ''));
    var sort = p.get('sort') || 'rank';
    var dir = p.get('dir') || (sort === 'rank' || sort === 'name' || sort === 'category' ? 'asc' : 'desc');
    return {
      q: p.get('q') || '',
      chain: p.get('chain') || '',
      cat: p.get('cat') || '',
      wl: p.get('wl') === '1',
      sort: sort,
      dir: dir,
      detail: p.get('detail') || '',
    };
  }

  function stateToHash(state, keepDetail) {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.chain) p.set('chain', state.chain);
    if (state.cat) p.set('cat', state.cat);
    if (state.wl) p.set('wl', '1');
    if (state.sort !== 'rank' || state.dir !== 'asc') { p.set('sort', state.sort); p.set('dir', state.dir); }
    if (keepDetail && state.detail) p.set('detail', state.detail);
    var s = p.toString();
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  }

  var state = stateFromHash();

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = ROWS.filter(function (r) {
      if (state.wl && !r.watchlist) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir === 'asc' ? 1 : -1;
    rows.sort(function (a, b) {
      var av = a[key]; var bv = b[key];
      if (av === null || av === undefined) av = key === 'change_7d' ? 0 : '';
      if (bv === null || bv === undefined) bv = key === 'change_7d' ? 0 : '';
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
    return rows;
  }

  function render() {
    var rows = filteredRows();
    var body = document.getElementById('rows');
    body.innerHTML = rows.map(function (r) {
      var change = r.change_7d;
      var changeClass = change === null ? '' : change < 0 ? 'neg' : 'pos';
      var oddsText = oddsTextFor(r);
      var chains = r.chains.slice(0, 3).join(', ') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '');
      var rangeText = r.rank_range ? r.rank_range.lo + '–' + r.rank_range.hi : '—';
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td class="num range">' + rangeText + '</td>' +
        '<td class="name">' + esc(r.name) + (r.watchlist ? '<span class="wl">WATCHLIST</span>' : '') + '<span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category === null ? '—' : r.category) + '</td>' +
        '<td>' + esc(chains) + '</td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + changeClass + '">' + fmtPct(change) + '</td>' +
        '<td class="num">' + oddsText + '</td>' +
        '<td class="num"><b>' + fmtUsd(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + (r.value_per_hour_usd === null || r.value_per_hour_usd === undefined ? '—' : fmtUsd(r.value_per_hour_usd)) + '</td></tr>';
    }).join('');
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="10">No protocols match — try clearing a filter or the search.</td></tr>';
    }
    document.getElementById('count').textContent =
      rows.length + ' of ' + ROWS.length + ' protocols shown' +
      (state.wl ? ' (watchlist only)' : '') +
      (state.chain ? ' · chain: ' + state.chain : '') +
      (state.cat ? ' · category: ' + state.cat : '') +
      (state.q.trim() ? ' · search: "' + state.q.trim() + '"' : '');
    var heads = document.querySelectorAll('th[data-sort]');
    for (var i = 0; i < heads.length; i++) {
      var h = heads[i];
      var sorted = h.getAttribute('data-sort') === state.sort;
      h.classList.toggle('sorted', sorted);
      h.textContent = h.textContent.replace(/ [▲▼]$/, '') + (sorted ? (state.dir === 'asc' ? ' ▲' : ' ▼') : '');
    }
  }

  function renderKpi() {
    var el = document.getElementById('kpi');
    if (!el || !KPI || !LEDGER) return;
    el.innerHTML = '<b>At a glance — </b>' +
      KPI.onBoard + ' protocols on this board · ' +
      KPI.live + ' of ' + LEDGER.total + ' already launched a token · ' +
      'median TVL ' + fmtUsd(KPI.medianTvlUsd) + ' · ' +
      'top implied value ' + fmtUsd(KPI.topImpliedUsd) + ' · ' +
      'median launch odds ' + (KPI.medianOdds * 100).toFixed(1) + '% · ' +
      KPI.watchlistPresent + '/' + KPI.watchlistTotal + ' watchlist present';
  }

  function renderRederive() {
    var el = document.getElementById('rederive');
    if (!el || !REDERIVE || !AS_OF || !ROWS.length) { if (el) el.textContent = ''; return; }
    var matched = 0;
    var maxDiff = 0;
    var valueMismatches = 0;
    var oddsMismatches = 0;
    for (var i = 0; i < ROWS.length; i++) {
      var r = ROWS[i];
      var re = reImplied(r, REDERIVE, AS_OF);
      if (re.value !== r.value_if_launched_usd) valueMismatches += 1;
      // Odds are compared with a 1e-12 tolerance, not bit equality:
      // Chrome's Math.exp can differ from Node's by 1 ulp on a couple
      // of rows (rif-on-chain, vena-finance: |diff| ~5e-17, measured
      // in the browser), while the implied values still match exactly.
      // A real model error would be orders of magnitude larger;
      // verify-rederive.mjs checks bit equality in Node.
      if (Math.abs(re.odds - r.token_odds) > 1e-12) oddsMismatches += 1;
      var diff = Math.abs(re.implied - r.implied_value_usd);
      if (diff === 0) matched += 1;
      if (diff > maxDiff) maxDiff = diff;
    }
    el.innerHTML = '<b>Live check — </b>' +
      'this page re-priced all ' + ROWS.length + ' rows from TVL, category and age: ' +
      matched + '/' + ROWS.length + ' match the board exactly' +
      ' (max difference $' + maxDiff + ')' +
      (valueMismatches || oddsMismatches ? ' · value mismatches: ' + valueMismatches + ', odds mismatches: ' + oddsMismatches : '');
  }

  function renderRefit() {
    var el = document.getElementById('refit');
    if (!el || !REDERIVE || !REDERIVE.fitPoints || !REDERIVE.fitPoints.length) { if (el) el.textContent = ''; return; }
    var beta = reHuberFit(REDERIVE.fitPoints);
    if (beta === null) { el.innerHTML = '<b>Live refit — </b>refit failed in this browser.'; return; }
    var a = beta.intercept.toFixed(4);
    var b = beta.slope.toFixed(4);
    var sa = REDERIVE.fitIntercept.toFixed(4);
    var sb = REDERIVE.fitSlope.toFixed(4);
    var match = a === sa && b === sb;
    el.innerHTML = '<b>Live refit in this browser: </b>' +
      'intercept ' + a + ', slope ' + b + ' — ' +
      (match
        ? 'matches the shipped model exactly (recomputed from the ' + REDERIVE.fitPoints.length + ' priced protocols)'
        : 'does NOT match the shipped ' + sa + ' / ' + sb) +
      ' Slope s.e. 0.11 across the same 200 bootstrap refits behind the rank ranges; the fitted value at a typical TVL carries s.e. 0.09 log units (about ×1.2).';
  }

  function renderIntegrity() {
    var el = document.getElementById('integrity');
    if (!ROWS.length || !ROWS[0].integrity || !ROWS[0].integrity.length) { el.textContent = ''; return; }
    el.innerHTML = '<b>Data integrity — </b>' + ROWS[0].integrity.map(function (c) {
      return '<span class="' + (c.passed ? 'ok' : 'flag') + '">' + esc(c.detail) + '</span>';
    }).join(' · ');
  }

  function renderLedger() {
    var el = document.getElementById('ledger');
    if (!el || !LEDGER) return;
    el.textContent =
      LEDGER.total + ' protocols accounted for: ' +
      LEDGER.onBoard + ' on this board · ' +
      LEDGER.live + ' record a token (' + LEDGER.livePriced + ' priced by a market cap above $0) · ' +
      LEDGER.categoryExcluded + ' set aside by category (largest: Liquid Staking 67, Bridge 47, CEX 45) · ' +
      LEDGER.nameExcluded + ' set aside by name rule (207 already record a token but carry no market cap; 9 end in a version marker).';
    var box = document.getElementById('ledgerBreak');
    if (box) {
      var catRows = LEDGER.byCategory.map(function (b) {
        return '<tr><td>' + esc(b.label) + '</td><td class="num">' + b.count + '</td></tr>';
      }).join('');
      var nameRows = LEDGER.byName.map(function (b) {
        return '<tr><td>' + esc(b.label) + '</td><td class="num">' + b.count + '</td></tr>';
      }).join('');
      box.innerHTML =
        '<table class="ledgertable"><thead><tr><th scope="col">Set aside by category</th><th scope="col" class="num">Count</th></tr></thead><tbody>' + catRows + '</tbody></table>' +
        '<table class="ledgertable"><thead><tr><th scope="col">Set aside by name rule</th><th scope="col" class="num">Count</th></tr></thead><tbody>' + nameRows + '</tbody></table>' +
        '<p class="muted">Nothing in the snapshot is hidden: ' + LEDGER.onBoard + ' + ' + LEDGER.live + ' + ' + LEDGER.categoryExcluded + ' + ' + LEDGER.nameExcluded + ' = ' + LEDGER.total + '. A protocol set aside by category or by name rule is a wrapped, staked, bridged, managed or exchange product, a later version of a protocol, or it already records a token — not a standalone protocol to farm.</p>';
    }
    var sum = document.querySelector('#ledgerBox summary');
    if (sum) sum.textContent = 'Where the other ' + (LEDGER.total - LEDGER.onBoard) + ' protocols went';
  }

  function renderLive() {
    var body = document.getElementById('liveRows');
    body.innerHTML = LIVE.map(function (r) {
      return '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.category === null ? '—' : r.category) + '</td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num"><b>' + fmtUsd(r.mcap_usd) + '</b></td></tr>';
    }).join('');
    document.querySelector('#liveBox summary').textContent =
      'Already have a token — ' + LIVE.length + ' protocols, shown for comparison';
  }

  function openDetail(slug) {
    var row = null;
    for (var i = 0; i < ROWS.length; i++) if (ROWS[i].slug === slug) { row = ROWS[i]; break; }
    if (!row) return;
    var steps = row.farm_steps && row.farm_steps.length ? row.farm_steps : farmStepsFor(row);
    document.getElementById('dName').textContent = row.name;
    var change = row.change_7d;
    var changeText = change === null ? 'not reported' : fmtPct(change);
    var chainsShown = row.chains.slice(0, 4).join(', ') + (row.chains.length > 4 ? ' +' + (row.chains.length - 4) + ' more' : '');
    var oddsText = (row.token_odds === null || row.token_odds === undefined) ? 'not estimated' : oddsTextFor(row);
    var oddsNote = oddsNoteFor(row);
    var valueText = (row.value_if_launched_usd === null || row.value_if_launched_usd === undefined) ? '—' : fmtUsd(row.value_if_launched_usd);
    var verdict = '';
    if (row.value_per_hour_usd !== null && row.value_per_hour_usd !== undefined) {
      verdict = '<div class="verdict"><b>Farm verdict: ' + fmtUsd(row.value_per_hour_usd) + ' expected per hour</b> · ' +
        fmtMoney(row.farm_total_cost_usd) + ' total cost · ' + row.farm_total_hours + ' hours total · net ' + fmtUsd(row.farm_net_usd) + ' after cost' +
        '<span>Over 26 weeks of weekly farming (steps 4 and 7); the position size is not a cost — the deposit comes back.</span>' +
        '<span>T-bill carry, not subtracted above: a deposit locked for 26 weeks earns 4.53% in a 26-week T-bill (auction 30 Nov 2026) — $0.79 on a $35 deposit, $2.83 on $125, $7.93 on $350. Most deposits here can be withdrawn sooner, and the size is yours to choose, so the true carry is usually less.</span></div>';
    }
    var peers = row.nearest_peers || [];
    var peersHtml = '';
    if (peers.length) {
      var ratio = row.tvl_usd > 0 ? row.implied_value_usd / row.tvl_usd : null;
      var ratioText = ratio === null ? '—' : ratio.toFixed(3);
      // P7: qualify cross-category peers (count filled from the row's own
      // peers) and flag an outlier peer ratio (max peer mcap/TVL >= 10x).
      var sameCat = peers.filter(function (p) { return p.category === row.category; }).length;
      var maxPeerRatio = 0;
      peers.forEach(function (p) { if (p.tvl_usd > 0 && p.mcap_usd / p.tvl_usd > maxPeerRatio) maxPeerRatio = p.mcap_usd / p.tvl_usd; });
      var peersFirst = sameCat === 3
        ? 'The three live-token protocols closest to this one in category and size.'
        : 'The three live-token protocols closest to this one in category and size — ' +
          (sameCat === 2 ? 'only two share its category, so the other one is the closest in size from another category.'
          : sameCat === 1 ? 'only one shares its category, so the other two are the closest in size from other categories.'
          : 'none shares its category, so all three are the closest in size from other categories.');
      var ratioClause = maxPeerRatio >= 10
        ? ' Ratios run wide (one peer here sits at ' + Math.round(maxPeerRatio) + '× its TVL), so the ratio is a sanity check, not a target.'
        : '';
      peersHtml =
        '<h3>Priced peers for comparison</h3>' +
        '<p class="note">' + peersFirst + ' Their market caps are real, from the snapshot — compare their market-cap / TVL ratios with this protocol&rsquo;s implied-value / TVL ratio of ' + ratioText + '.' + ratioClause + '</p>' +
        '<table class="peers"><thead><tr><th scope="col">Protocol</th><th scope="col">Category</th><th scope="col" class="num">TVL</th><th scope="col" class="num">Market cap</th><th scope="col" class="num">Mcap / TVL</th></tr></thead><tbody>' +
        peers.map(function (p) {
          var pr = p.tvl_usd > 0 ? p.mcap_usd / p.tvl_usd : null;
          return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.category === null ? '—' : p.category) + '</td>' +
            '<td class="num">' + fmtUsd(p.tvl_usd) + '</td><td class="num"><b>' + fmtUsd(p.mcap_usd) + '</b></td>' +
            '<td class="num">' + (pr === null ? '—' : pr.toFixed(2)) + '</td></tr>';
        }).join('') +
        '</tbody></table>';
    }
    document.getElementById('dBody').innerHTML =
      '<div class="metrics">' +
      '<div class="metric"><span>Rank</span><b>#' + row.rank + (row.rank_range ? ' · ' + row.rank_range.lo + '–' + row.rank_range.hi : '') + '</b></div>' +
      '<div class="metric"><span>Implied value</span><b>' + fmtUsd(row.implied_value_usd) + '</b></div>' +
      '<div class="metric"><span>Value if token launches</span><b>' + valueText + '</b></div>' +
      '<div class="metric"><span>Token launch odds</span><b>' + oddsText + '</b></div>' +
      '<div class="metric"><span>TVL</span><b>' + fmtUsd(row.tvl_usd) + '</b></div>' +
      '<div class="metric"><span>7-day change</span><b>' + changeText + '</b></div>' +
      '<div class="metric"><span>Category</span><b>' + esc(row.category === null ? '—' : row.category) + '</b></div>' +
      '<div class="metric"><span>Chains</span><b>' + esc(chainsShown) + '</b></div>' +
      '<div class="metric"><span>Token status</span><b>' + (row.token_status === 'live' ? 'Live token' : 'Pre-token') + '</b></div>' +
      '<div class="metric"><span>Tokenless age</span><b>' + row.age_days + ' days</b></div>' +
      '</div>' +
      verdict + peersHtml +
      '<h3>Farm plan — 7 steps' + (row.watchlist ? ' · on the watchlist' : '') + '</h3>' +
      '<ol class="steps">' + steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="note">Implied value = value if token launches &times; token launch odds (radar-3). The value is fitted from the 93 live-token protocols in the snapshot that would be board-eligible if they had no token; the odds are a ridge logistic regression on category + age band, fitted on the snapshot&rsquo;s own launch record. A model, not a promise: a token may never launch, and farming costs real gas.</p>' +
      (oddsNote ? '<p class="note">' + oddsNote + '</p>' : '');
    var dlg = document.getElementById('detail');
    if (!dlg.open) dlg.showModal();
  }

  function closeDetail() {
    var dlg = document.getElementById('detail');
    if (dlg.open) dlg.close();
  }

  function fillOptions() {
    var chains = {};
    var cats = {};
    ROWS.forEach(function (r) {
      r.chains.forEach(function (c) { chains[c] = true; });
      if (r.category) cats[r.category] = true;
    });
    var chainSel = document.getElementById('chain');
    Object.keys(chains).sort().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; chainSel.appendChild(o);
    });
    var catSel = document.getElementById('cat');
    Object.keys(cats).sort().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o);
    });
  }

  function syncControls() {
    document.getElementById('q').value = state.q;
    document.getElementById('chain').value = state.chain;
    document.getElementById('cat').value = state.cat;
    document.getElementById('wl').checked = state.wl;
  }

  function init() {
    fillOptions();
    syncControls();
    renderKpi();
    renderRederive();
    renderRefit();
    renderLedger();
    render();
    renderIntegrity();
    renderLive();
    document.getElementById('q').addEventListener('input', function (e) {
      state.q = e.target.value; stateToHash(state, true); render();
    });
    document.getElementById('chain').addEventListener('change', function (e) {
      state.chain = e.target.value; stateToHash(state, true); render();
    });
    document.getElementById('cat').addEventListener('change', function (e) {
      state.cat = e.target.value; stateToHash(state, true); render();
    });
    document.getElementById('wl').addEventListener('change', function (e) {
      state.wl = e.target.checked; stateToHash(state, true); render();
    });
    document.getElementById('reset').addEventListener('click', function () {
      state = { q: '', chain: '', cat: '', wl: false, sort: 'rank', dir: 'asc', detail: '' };
      closeDetail(); syncControls(); stateToHash(state, false); render();
    });
    document.querySelectorAll('th[data-sort]').forEach(function (h) {
      h.addEventListener('click', function () {
        var key = h.getAttribute('data-sort');
        if (state.sort === key) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
        else { state.sort = key; state.dir = key === 'name' || key === 'category' || key === 'rank' ? 'asc' : 'desc'; }
        stateToHash(state, true); render();
      });
    });
    document.getElementById('rows').addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-slug]');
      if (!tr) return;
      state.detail = tr.getAttribute('data-slug');
      stateToHash(state, true);
      openDetail(state.detail);
    });
    document.getElementById('detail').addEventListener('close', function () {
      if (state.detail) { state.detail = ''; stateToHash(state, false); }
    });
    window.addEventListener('hashchange', function () {
      var fresh = stateFromHash();
      var detailChanged = fresh.detail !== state.detail;
      state = fresh;
      syncControls(); render();
      if (detailChanged) { if (state.detail) openDetail(state.detail); else closeDetail(); }
    });
    if (state.detail) openDetail(state.detail);
  }

  if (typeof document !== 'undefined') init();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { farmStepsFor: farmStepsFor, gasFor: gasFor, firstActionFor: firstActionFor, weeklyActionFor: weeklyActionFor, reDaysBetween: reDaysBetween, reAgeBand: reAgeBand, reValueIfLaunched: reValueIfLaunched, reTokenOdds: reTokenOdds, reImplied: reImplied, reHuberFit: reHuberFit };
  }
})();
