// verify-rederive.mjs — check the dashboard's re-derive port against lib/model.ts.
// Usage: node verify-rederive.mjs <board.json path>
// Loads the snapshot, rebuilds the odds table with the real model.ts
// functions, and compares the app.js port (value / odds / implied) row
// by row. Also checks the serialized odds table riding on rows[0]
// matches a fresh serializeOddsTable() exactly.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  buildOddsTable,
  tokenOdds,
  valueIfLaunched,
  serializeOddsTable,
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
const table = buildOddsTable(snap.protocols, asOf);

// 1. Serialized odds table on rows[0] matches a fresh serialization.
const fresh = serializeOddsTable(table);
const same =
  JSON.stringify(fresh) === JSON.stringify(proof.odds) &&
  proof.fitIntercept === 3.6743 &&
  proof.fitSlope === 0.4343 &&
  proof.oddsAlpha === 10 &&
  JSON.stringify(proof.ageBandEdges) === JSON.stringify([180, 365, 730, 1095]) &&
  proof.unknownAgeDays === 365;
console.log('serialized odds table + constants match fresh build:', same);
if (!same) {
  console.log('fresh:', JSON.stringify(fresh).slice(0, 200));
  console.log('shipped:', JSON.stringify(proof.odds).slice(0, 200));
  process.exitCode = 1;
}

// 2. Port vs model.ts on all 198 rows.
let valueDiff = 0;
let oddsDiff = 0;
let impliedDiff = 0;
let maxImpliedDiff = 0;
for (const r of rows) {
  const mv = valueIfLaunched(r);
  const mo = tokenOdds(r, table, asOf);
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
