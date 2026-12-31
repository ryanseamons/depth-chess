// Builds the "which move lost the game?" questions. Usage: node eval/human/build.mjs <folder of Stockfish-checked games>
// games.json has the games and the move the person named. The Stockfish side is only for comparison, never shown to a model.
import fs from 'node:fs';
import path from 'node:path';
import { Chess, cause, evidence } from '../lib.mjs';
const at = (f) => new URL(f, import.meta.url), dir = process.argv[2];
const games = JSON.parse(fs.readFileSync(at('games.json')));
const checked = new Map(fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f)))).map((g) => [g.id, g]));
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const top3 = (score) => score.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3).map((x) => x[0]);

const items = games.flatMap((g) => {
  const sf = checked.get(g.id);
  if (!sf) { console.log('not checked, left out:', g.id); return []; }
  const c = new Chess(), san = g.san.split(' '), lead = [0], text = [];
  san.forEach((m, i) => {
    const mv = c.move(m);
    lead.push(c.board().flat().filter(Boolean).reduce((n, p) => n + (p.color === g.you ? 1 : -1) * WORTH[p.type], 0));
    text.push(i % 2 ? mv.san : `${i / 2 + 1}. ${mv.san}`);
  });
  const mine = san.map((_, i) => i).filter((i) => (i % 2 === 0) === (g.you === 'w'));
  const kind = cause(sf);
  const prompt = `A club player rated about ${Math.round(g.rating / 100) * 100} had ${g.you === 'w' ? 'White' : 'Black'} and lost this game.

${text.join(' ')}

If you were writing notes on this game for them, which one of their moves would you call the losing move? Give your top pick first, then your second and third choices. Only pick moves by ${g.you === 'w' ? 'White' : 'Black'}.

Reply with only this JSON:
{"picks": [{"move": 14, "san": "Nd7"}, {"move": 20, "san": "h3"}, {"move": 9, "san": "Bg5"}], "why": "one sentence about your top pick"}`;
  return [{ id: `human-${g.id}`, test: 'human', prompt, prompt_b: prompt, truth: g.human, meta: {
    you: g.you, san: g.san, mine: mine.length,
    stockfish: top3(mine.map((i) => [i, sf.moves[i].lost])), lost: sf.moves[g.human].lost,
    pieces: top3(mine.map((i) => [i, lead[i] - lead[Math.min(i + 3, lead.length - 1)]])),
    kind, key: kind && evidence(sf, kind),
  } }];
});
fs.writeFileSync(at('items.json'), JSON.stringify(items, null, 1));
console.log(items.length, 'questions');
