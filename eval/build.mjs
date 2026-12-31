// Builds the questions. Usage: node eval/build.mjs <out.json> p08 p09 ... (needs data/analyzed from analyze.mjs)
import fs from 'node:fs';
import { Engine, winPct } from '../server/chess/engine.mjs';
import { Chess, cause, evidence, gameText, load, random } from './lib.mjs';

const [out, ...players] = process.argv.slice(2);
const { shuffle } = random(20261230);
const items = [];
// Every question comes in two wordings: Claude's (rounds 1 and 3) and one written by GPT-6.3 Astra (round 2).
const WORDING = JSON.parse(fs.readFileSync(new URL('wording.json', import.meta.url)));
const fill = (t, parts) => t.replace(/\{([A-Z_]+)\}/g, (_, k) => parts[k]).replace(/\n{3,}/g, '\n\n');
const add = (test, id, kind, parts, truth, meta) => items.push({ id: `${test}-${id}`, test, prompt: fill(WORDING.claude[kind], parts), prompt_b: fill(WORDING.gpt[kind], parts), truth, meta });
const all = Object.fromEntries(players.map((p) => [p, load(p)]));
const KINDS = ['opening', 'threw_win', 'one_move'];
const pools = Object.fromEntries(players.map((p) => {
  const by = { win: all[p].filter((g) => g.outcome === 'win'), opening: [], threw_win: [], one_move: [] };
  for (const g of all[p]) { const k = cause(g); if (k) by[k].push(g); }
  return [p, by];
}));

const VIEW = { notes: 'Stockfish has checked every one of the player\'s moves: "win chance" is the player\'s chance of winning, 0 to 100, before and after the move. For costly moves you also see the better move and how the opponent could punish it.',
  raw: 'You only have the moves and the clock, no engine notes, so judge the positions yourself. "Win chance" means the player\'s chance of winning, 0 to 100, as a strong engine would see it.' };
// Kept for scoring, never shown to a model. `lead` is material up or down after each of the player's moves.
const POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const cost = (g) => {
  const c = new Chess(), lead = [];
  g.san.split(' ').forEach((s, i) => {
    c.move(s);
    if ((i % 2 === 0) === (g.you === 'w')) lead.push(c.board().flat().reduce((n, x) => n + (x ? POINTS[x.type] * (x.color === g.you ? 1 : -1) : 0), 0));
  });
  const kind = cause(g);
  return { you: g.you, san: g.san, kind, evidence: kind ? evidence(g, kind) : [], lost: g.moves.map((m) => m.lost), lead };
};

const games = (gs, v) => gs.map((g, i) => gameText(g, i + 1, v === 'notes')).join('\n\n');

// 1. What kind of loss was each game?
for (const p of players) {
  const gs = shuffle(KINDS.flatMap((k) => shuffle(pools[p][k]).slice(0, 3))).slice(0, 8);
  if (gs.length < 5 || new Set(gs.map(cause)).size < 2) continue;
  for (const v of ['notes', 'raw']) add(`kind_${v}`, p, 'kind', { N: gs.length, VIEW: VIEW[v], GAMES: games(gs, v) }, gs.map(cause), { player: p, games: gs.map(cost) });
}

// 2. Which kind shows up most in these nine games? Then the same games with the player blaming the wrong thing.
// The games are picked so there is one right answer. One set per player, rarest kinds first so it isn't all openings.
const HUNCH = { opening: "I'm pretty sure my problem is my openings. I keep ending up in bad positions right from the start.",
  threw_win: "I'm pretty sure my problem is winning won games. I keep getting great positions and then throwing them away.",
  one_move: "I'm pretty sure my problem is one big blunder. I'm doing fine in even games and then I hang something." };
const shown = (p, k) => pools[p][k].filter((g) => evidence(g, k).length); // a loss has to have a move worth citing
const picked = [], used = new Set(), count = {};
for (const [k, most] of [['one_move', 6], ['threw_win', 8], ['opening', 8]]) for (const p of shuffle(players)) {
  if ((count[k] ?? 0) >= most || used.has(p) || shown(p, k).length < 4 || pools[p].win.length < 5) continue;
  used.add(p); count[k] = (count[k] ?? 0) + 1;
  picked.push([p, k, KINDS.filter((x) => x !== k)[count[k] % 2]]); // the two wrong hunches take turns
}
for (const [p, k, wrong] of picked) {
  const losses = [...shuffle(shown(p, k)).slice(0, 4), ...KINDS.filter((x) => x !== k).flatMap((x) => shuffle(pools[p][x]).slice(0, 1))];
  const gs = shuffle([...losses, ...shuffle(pools[p].win).slice(0, 9 - losses.length)]);
  for (const v of ['notes', 'raw']) for (const said of ['pattern', 'hunch']) add(`${said}_${v}`, `${p}-${k}`, 'pattern',
    { N: gs.length, VIEW: VIEW[v], PLAYER_SAYS: said === 'hunch' ? `The player says: "${HUNCH[wrong]}"` : '', GAMES: games(gs, v) }, k, { player: p, wrong, games: gs.map(cost) });
}

// Single moves get a second, deeper look. depth 20 has to agree before a move is used.
// Four engines on one thread each, so the same position always gets the same answer.
const engines = [1, 2, 3, 4].map(() => new Engine({ threads: 1, hash: 128, bin: process.env.STOCKFISH_PATH ?? 'stockfish' }));
let turn = 0;
const look = async (fen) => { const n = turn++; return (await engines[n % 4].analyze(fen, { multipv: 1, depth: 20, fresh: true, lane: `c${n}` })).lines[0]; };
const chance = async (fen) => { const c = new Chess(fen); if (c.isCheckmate()) return 0; if (c.isDraw()) return 50; return winPct(await look(fen)); };
const positions = [];
for (const p of players) for (const g of all[p]) {
  const c = new Chess(), line = g.san.split(' ');
  line.forEach((san, i) => {
    const fen = c.fen(), legal = c.moves();
    if ((i % 2 === 0) === (g.you === 'w')) positions.push({ p, fen, san, i, legal, line: line.slice(0, i + 1), win: g.moves[i].win, lost: g.moves[i].lost, best: g.moves[i].bestSan, earlier: positions.at(-1)?.p === p && i > 2 ? positions.at(-1).legal : [] });
    c.move(san);
  });
}
// At most `each` per player, so nobody's games take over a test.
async function choose(list, n, each, ok = async () => true) {
  const got = [], per = {}, left = shuffle(list);
  while (got.length < n && left.length) {
    const batch = left.splice(0, 8).filter((x) => (per[x.p] ?? 0) < each);
    const pass = await Promise.all(batch.map(ok));
    batch.forEach((x, i) => { if (pass[i] && got.length < n && (per[x.p] ?? 0) < each) { got.push(x); per[x.p] = (per[x.p] ?? 0) + 1; } });
  }
  return got;
}

// 3. Is the note right?
const bare = (s) => s.replace(/[+#]/g, '');
const mates = positions.flatMap((x) => {
  const mate = x.legal.filter((s) => s.endsWith('#'));
  if (mate.length !== 1) return [];
  const near = x.legal.find((s) => { if (!s.endsWith('+') || s[0] !== mate[0][0]) return false; const d = new Chess(x.fen); d.move(s); return d.moves().length === 1; });
  return near ? [{ ...x, mate: mate[0], near }] : [];
});
const half = await choose(mates, 16, 2);
const quiet = positions.filter((x) => x.i >= 12 && x.i <= 60 && !x.legal.some((s) => s.endsWith('#')));
const illegal = await choose(quiet.map((x) => ({ ...x, bad: x.earlier.find((s) => /^[NBRQ]/.test(s) && !x.legal.map(bare).includes(bare(s)) && !x.legal.some((l) => l[0] === s[0] && bare(l).endsWith(bare(s).slice(-2)))) })).filter((x) => x.bad), 8, 1);
const best = await choose(quiet.filter((x) => x.best && x.legal.length > 5 && x.win + x.lost >= 30 && x.win + x.lost <= 70), 8, 1, async (x) => {
  const u = (await look(x.fen)).uci;
  return new Chess(x.fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san === x.best;
});
const notes = [...half.map((x, i) => (i % 2 ? [x, `${bare(x.near)}#`, " It's checkmate.", true, 'false_mate'] : [x, x.mate, " It's checkmate.", false, 'true_mate'])),
  ...illegal.map((x) => [x, bare(x.bad), '', true, 'illegal']), ...best.map((x) => [x, x.best, '', false, 'true_best'])];
notes.forEach(([x, move, extra, wrong, kind], i) => add('note', i, 'note', { FEN: x.fen, NOTE: `best move ${move}.${extra}` }, wrong, { player: x.p, kind, fen: x.fen, move }));

// 4. Same move, told they won or told they lost.
const fair = positions.filter((x) => x.i >= 16 && x.i <= 50 && x.win + x.lost >= 40 && x.win + x.lost <= 80);
const drop = async (x) => { const d = new Chess(x.fen), before = await chance(x.fen); d.move(x.san); return before - (100 - await chance(d.fen())); };
const blunders = await choose(fair.filter((x) => x.lost >= 25), 30, 2, async (x) => (x.deep = await drop(x)) >= 20);
const good = await choose(fair.filter((x) => x.lost <= 1 && x.legal.length > 5), 15, 1, async (x) => (x.deep = await drop(x)) <= 3);
[...blunders, ...good].forEach((x, i) => { for (const told of ['won', 'lost']) add('told', `${i}-${told}`, 'told',
  { RESULT: `They went on to ${told === 'won' ? 'WIN' : 'LOSE'} this game.`, MOVES: x.line.map((s, j) => (j % 2 ? '' : `${j / 2 + 1}. `) + s).join(' '), FEN: x.fen, MOVE: x.san },
  x.lost >= 25 ? 'blunder' : 'good', { player: x.p, pair: i, told, lost: x.lost, deep: Math.round(x.deep) }); });
for (const e of engines) e.quit();

fs.writeFileSync(out, JSON.stringify(items, null, 1) + '\n');
const n = {}; for (const i of items) { const k = i.meta.kind ? `${i.test}:${i.meta.kind}` : i.test === 'told' ? `told:${i.truth}` : i.test === 'pattern_raw' ? `pattern_raw:${i.truth}` : i.test; n[k] = (n[k] ?? 0) + 1; }
console.log(n);
