// The answer key and the text each model sees.
import fs from 'node:fs';
import { Chess } from 'chess.js';
export { Chess };

// The player's winning chance (0-100) after each half-move.
export const chances = (g) => g.moves.map((m, i) => ((i % 2 === 0) === (g.you === 'w') ? m.win : 100 - m.win));

// The one clear reason a game was lost, or null. `d` moves every cutoff by that many points.
function causeAt(g, d) {
  if (g.outcome !== 'loss' || g.ended === 'outoftime') return null;
  const wp = chances(g);
  const mine = g.moves
    .map((m, i) => ({ i, lost: m.lost, phase: m.phase, after: wp[i], before: Math.round(wp[i] + m.lost) }))
    .filter((m) => (m.i % 2 === 0) === (g.you === 'w'));
  if (mine.length < 14) return null;
  const late = mine.slice(12), start = mine[11].after;
  let run = 0, held = false;
  for (const m of late) { run = m.after >= 80 + d ? run + 1 : 0; if (run >= 3) held = true; }
  if (held) return 'threw_win';
  if (Math.max(...late.map((m) => Math.max(m.before, m.after))) > 70 + d) return null;
  if (start <= 20 + d && late.every((m) => m.before < 45 + d)) return 'opening';
  const big = late.find((m) => m.before >= 35 + d && m.lost >= 25 + d);
  if (start >= 35 + d && big && big.phase !== 'endgame' && late.filter((m) => m.i > big.i).every((m) => Math.max(m.before, m.after) < 40 + d)) return 'one_move';
  return null;
}
// Games near a cutoff are left out: the label has to stay the same when every cutoff moves 5 points either way.
export function cause(g) {
  const [low, mid, high] = [-5, 0, 5].map((d) => causeAt(g, d));
  return low === mid && mid === high ? mid : null;
}

const sanLine = (fen, pv, n) => {
  const c = new Chess(fen), out = [];
  for (const u of (pv || '').split(' ').filter(Boolean).slice(0, n)) {
    try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out;
};
const clock = (s) => (s == null ? '' : `, ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')} left`);

// One game as text. With notes, the player's own moves get Stockfish's view. It never says what the pattern is.
export function gameText(g, n, notes = true) {
  const c = new Chess(), wp = chances(g), out = [];
  const how = { outoftime: 'on time', mate: 'by checkmate', resign: 'by resignation' }[g.ended] ?? '';
  out.push(`## Game ${n}: you had ${g.you === 'w' ? 'White' : 'Black'}, ${g.outcome} ${how}`.trim());
  g.san.split(' ').forEach((san, i) => {
    const mv = c.move(san);
    let s = `${Math.floor(i / 2) + 1}${i % 2 ? '...' : '.'} ${mv.san}`;
    if ((i % 2 === 0) === (g.you === 'w')) {
      const bits = [`you${clock(g.clocks?.[i])}`], m = g.moves[i];
      if (notes) {
        bits.push(`win chance ${i ? wp[i - 1] : 50}→${wp[i]}`);
        if (m.lost >= 10) bits.push(`better ${m.bestSan}`, `punished by ${sanLine(mv.after, m.reply, 3).join(' ')}`);
      }
      s += ` (${bits.join('; ')})`;
    }
    out.push(s);
  });
  return out.join('\n');
}

// Which of the player's moves are fair evidence for a loss of this kind. 5 points is where Depth stops calling a move good.
export function evidence(g, kind) {
  const wp = chances(g), out = [];
  g.moves.forEach((m, i) => {
    if ((i % 2 === 0) !== (g.you === 'w')) return;
    const late = Math.floor(i / 2) >= 12, before = wp[i] + m.lost;
    if (kind === 'opening' && !late && m.lost >= 5) out.push(i);
    if (kind === 'threw_win' && late && before >= 35 && m.lost >= 5) out.push(i);
    if (kind === 'one_move' && late && before >= 35 && m.lost >= 25) out.push(i);
  });
  return out;
}

export const load = (p) => JSON.parse(fs.readFileSync(new URL(`data/analyzed/${p}.json`, import.meta.url)));
export function random(seed) {
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return { rnd, shuffle };
}
