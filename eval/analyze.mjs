// Runs players' games through Depth's own Stockfish analyzer, in memory. Usage: node eval/analyze.mjs p00 p01 ...
import fs from 'node:fs';
import { Analyzer } from '../server/chess/analyze.mjs';
const at = (f) => new URL(`data/${f}`, import.meta.url);
fs.mkdirSync(at('analyzed/'), { recursive: true });
for (const p of process.argv.slice(2)) {
  if (fs.existsSync(at(`analyzed/${p}.json`))) continue;
  const all = JSON.parse(fs.readFileSync(at(`games/${p}.json`)));
  const pick = [...all.filter((g) => g.outcome === 'loss').slice(0, 30), ...all.filter((g) => g.outcome === 'win').slice(0, 8)];
  const rows = pick.map((g, i) => ({ user_id: 'u', id: `${p}-${i}`, source: 'x', played_at: i, you: g.you, san: g.san, start_fen: null, ended: g.ended, outcome: g.outcome, analyzed: 0, g }));
  // Just enough of Depth's database for the analyzer to work through these rows.
  const db = { prepare: (q) => ({
    get: () => (/SELECT \* FROM \(SELECT/.test(q) ? rows.find((r) => r.analyzed === 0) : undefined),
    run: (...a) => { const r = rows.find((x) => x.id === a.at(-1)); if (q.includes('analysis = ?')) { r.analysis = a[0]; r.analyzed = 1; } else r.analyzed = -1; },
    all: () => [],
  }) };
  await new Analyzer(db).run();
  const done = rows.filter((r) => r.analyzed === 1);
  fs.writeFileSync(at(`analyzed/${p}.json`), JSON.stringify(done.map((r) => ({ id: r.id, ...r.g, moves: JSON.parse(r.analysis) }))));
  console.log(p, `${done.length} of ${rows.length} games`);
}
