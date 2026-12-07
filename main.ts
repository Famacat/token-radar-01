// main.ts — the token-radar-01 entrypoint (Node 22, standard library only).
//
// Reads the sealed DefiLlama snapshot, scores every protocol with the
// radar-2 model in lib/model.ts, and writes the ranked board, the
// dashboard's data, the dashboard and screenshots, and the dossier:
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
// The build is deterministic: the same snapshot always writes the same
// bytes, so the entry's two grading runs agree byte for byte.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { MODEL_VERSION, buildBoard, type BoardRow, type ProtocolInput, type ScoredProtocol } from './lib/model.ts';

/** The snapshot as the kit ships it. */
interface Snapshot {
  as_of: string;
  floor_usd: number;
  protocols: ProtocolInput[];
  watchlist: string[];
}

/** The board file: the ranked rows plus the live-token list for comparison. */
interface BoardFile {
  model: string;
  as_of: string;
  rows: BoardRow[];
  live: ScoredProtocol[];
}

const ROOT = dirname(fileURLToPath(import.meta.url));
const TEXT_MAX_BYTES = 65536;

/**
 * Bootstrap odds-uncertainty intervals (B=500 refits of the odds model,
 * baseline v12 odds) — shipped in data.js only, never in board.json.
 * Source: token-radar-exp-odds-uncertainty/odds-uncertainty.json.
 */
interface OddsUncertainty {
  slug: string;
  odds_lo90: number;
  odds_hi90: number;
  cell_n: number;
  cell_launched: number;
  cat_n: number;
  cat_launched: number;
}

/** The --input value, or the sealed snapshot's own path. */
function inputPath(argv: string[]): string {
  const at = argv.indexOf('--input');
  if (at >= 0 && at + 1 < argv.length) return argv[at + 1]!;
  return '/input/snapshot.json';
}

function main(): void {
  const input = inputPath(process.argv.slice(2));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const snapshot = JSON.parse(readFileSync(input, 'utf8')) as Snapshot;
  const asOf = snapshot.as_of;
  const { rows, live } = buildBoard(snapshot.protocols, snapshot.watchlist, asOf);
  const preToken = snapshot.protocols.filter((p) => p.mcap_usd === null).length;

  mkdirSync(outDir, { recursive: true });

  const board: BoardFile = { model: MODEL_VERSION, as_of: asOf, rows, live };
  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify(board, null, 2)}\n`, 'utf8');

  // The six odds-uncertainty fields ride on COPIES of the rows, for data.js
  // only — board.json above is already written from the untouched rows, so
  // it stays byte-identical to v12. A slug missing from the lookup fails
  // the build rather than shipping a row without its interval.
  const uncertainty = new Map<string, OddsUncertainty>(
    (JSON.parse(readFileSync(join(ROOT, 'lib', 'odds-uncertainty.json'), 'utf8')) as OddsUncertainty[]).map((u) => [u.slug, u]),
  );
  const dataRows = rows.map((r) => {
    const u = uncertainty.get(r.slug);
    if (!u) throw new Error(`main.ts: no odds-uncertainty entry for ${r.slug}`);
    return { ...r, odds_lo90: u.odds_lo90, odds_hi90: u.odds_hi90, cell_n: u.cell_n, cell_launched: u.cell_launched, cat_n: u.cat_n, cat_launched: u.cat_launched };
  });

  const data = { model: MODEL_VERSION, as_of: asOf, rows: dataRows, live };
  writeFileSync(join(outDir, 'data.js'), `window.RADAR = ${JSON.stringify(data)};\n`, 'utf8');

  cpSync(join(ROOT, 'dashboard'), join(outDir, 'dashboard'), { recursive: true });

  const shotsDir = join(ROOT, 'screenshots');
  const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((f) => !f.startsWith('.')) : [];
  if (shots.length > 0) {
    cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });
    const dossier = buildDossier(outDir, {
      text_max_bytes: TEXT_MAX_BYTES,
      screenshots: { max: 4, max_bytes: 524288 },
      dashboard: { max_files: 400, max_bytes: 4194304 },
    });
    writeFileSync(join(outDir, 'dossier.json'), dossier);
  } else {
    console.warn('main.ts: no screenshots yet, dossier.json skipped (take the screenshots first)');
  }

  console.log(
    `token-radar ${MODEL_VERSION}: protocols=${snapshot.protocols.length} watchlist=${snapshot.watchlist.length} ranked=${rows.length} pre-token=${preToken} live=${live.length}`,
  );
  console.log(`top: ${rows.slice(0, 5).map((r) => `${r.slug} $${r.implied_value_usd}`).join(', ')}`);
}

main();
