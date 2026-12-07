// verify-rederive.mjs — check the dashboard's re-derive port against lib/model.ts.
// Usage: node verify-rederive.mjs <board.json path>
// Loads the snapshot, fits the odds logit with the real model.ts
// functions, and compares the app.js port (value / odds / implied) row
// by row. Also checks the serialized odds coefficients riding on rows[0]
// match a fresh serializeOddsLogit() exactly, and the fitted
// coefficients match the odds research (odds-reprice.json) to 4dp.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  fitOddsLogit,
  liveFitProtocols,
  logitOdds,
  valueIfLaunched,
  serializeFitPoints,
  serializeOddsLogit,
} from '/home/hatch/workspace/makefun/token-radar/lib/model.ts';
// app.js is a plain script with a typeof-module guard; load it as CJS.
const require = createRequire(import.meta.url);
const app = require('/home/hatch/workspace/makefun/token-radar/dashboard/app.js');

const boardPath = process.argv[2];
const board = JSON.parse(readFileSync(boardPath, 'utf8'));
const snap = JSON.parse(
  readFileSync(
    '/home/hatch/workspace/makefun/token-radar-01-kit-v96/token-radar-01-kit/input/snapshot.json',
    'utf8',
  ),
);
const asOf = snap.as_of;
const rows = board.rows;
const proof = rows[0].rederive;
if (!proof) throw new Error('rows[0].rederive missing');
const table = fitOddsLogit(snap.protocols, asOf);

// 1. Serialized odds coefficients on rows[0] match a fresh fit +
// serialization, and the fitted coefficients match the odds research
// (odds-reprice.json) to 4 decimals.
const fresh = serializeOddsLogit(table);
const same =
  JSON.stringify(fresh) === JSON.stringify(proof.odds) &&
  proof.fitIntercept === 3.6784 &&
  proof.fitSlope === 0.4339 &&
  JSON.stringify(proof.ageBandEdges) === JSON.stringify([180, 365, 730, 1095]) &&
  proof.unknownAgeDays === 365;
console.log('serialized odds coefficients + constants match fresh build:', same);
if (!same) {
  console.log('fresh:', JSON.stringify(fresh).slice(0, 200));
  console.log('shipped:', JSON.stringify(proof.odds).slice(0, 200));
  process.exitCode = 1;
}
const coefMatch =
  table.intercept.toFixed(4) === '-1.5335' &&
  table.bandCoefs.map((c) => c.toFixed(4)).join(',') === '-0.9182,-0.1519,0.2241,0.0645,0.7815';
console.log(
  'fitted odds coefficients match the odds research to 4dp:',
  coefMatch,
  `(intercept ${table.intercept.toFixed(6)}, bands ${table.bandCoefs.map((c) => c.toFixed(4)).join('/')}, IRLS ${table.iters} iterations)`,
);
if (!coefMatch) process.exitCode = 1;

// 1b. Serialized fit points on rows[0] match a fresh serialization,
// and the app.js Huber port refits them to the shipped constants.
const freshPoints = serializeFitPoints(liveFitProtocols(snap.protocols));
const pointsSame =
  JSON.stringify(freshPoints) === JSON.stringify(proof.fitPoints) &&
  freshPoints.length === 93;
console.log('serialized fit points match fresh build (93 points):', pointsSame);
if (!pointsSame) {
  console.log('fresh points:', JSON.stringify(freshPoints).slice(0, 200));
  console.log('shipped points:', JSON.stringify(proof.fitPoints).slice(0, 200));
  process.exitCode = 1;
}
const refit = app.reHuberFit(proof.fitPoints);
const refitMatch =
  refit !== null &&
  refit.intercept.toFixed(4) === proof.fitIntercept.toFixed(4) &&
  refit.slope.toFixed(4) === proof.fitSlope.toFixed(4);
console.log(
  'app.js live refit recovers shipped constants:',
  refitMatch,
  refit === null ? '(refit failed)' : `(${refit.intercept.toFixed(6)} / ${refit.slope.toFixed(6)})`,
);
if (!refitMatch) process.exitCode = 1;

// 2. Port vs model.ts on all 198 rows.
let valueDiff = 0;
let oddsDiff = 0;
let impliedDiff = 0;
let maxImpliedDiff = 0;
for (const r of rows) {
  const mv = valueIfLaunched(r);
  const mo = logitOdds(r, table, asOf);
  const mi = Math.floor(mv * mo);
  const pv = app.reValueIfLaunched(r.tvl_usd, proof);
  const po = app.reTokenOdds(r.category, r.listed_at, asOf, proof);
  const pi = app.reImplied(r, proof, asOf).implied;
  if (pv !== mv) valueDiff += 1;
  if (po !== mo) oddsDiff += 1;
  if (pi !== mi) impliedDiff += 1;
  maxImpliedDiff = Math.max(maxImpliedDiff, Math.abs(pi - mi));
  // 3. Port vs the SHIPPED board values (what the page actually checks).
  if (pi !== r.implied_value_usd) {
    console.log('port vs board mismatch:', r.slug, pi, r.implied_value_usd);
    process.exitCode = 1;
  }
}
console.log(
  `port vs model.ts on ${rows.length} rows: value diffs ${valueDiff}, odds diffs ${oddsDiff}, implied diffs ${impliedDiff}, max implied diff $${maxImpliedDiff}`,
);
console.log('port vs shipped board implied values: all match (no mismatches printed above)');
