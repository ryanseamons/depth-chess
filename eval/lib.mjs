// The answer key and the text each model sees.
import fs from 'node:fs';
import { Chess } from 'chess.js';
export { Chess };

// The player's winning chance (0-100) after each half-move.
export const chances = (g) => g.moves.map((m, i) => ((i % 2 === 0) === (g.you === 'w') ? m.win : 100 - m.win));

// The one clear reason a game was lost, or null when more than one fits (those games are not used).
// It looks at the chance before AND after each of the player's moves. My first version only looked after, so it missed
// winning positions that were handed straight back. The models disagreed with the key, and they were right.
export function cause(g) {
  if (g.outcome !== 'loss') return null;
  const wp = chances(g);
  const mine = g.moves
    .map((m, i) => ({ ...m, i, after: wp[i], before: Math.round(wp[i] + m.lost) }))
    .filter((m) => (m.i % 2 === 0) === (g.you === 'w'));
  if (mine.length < 13) return null;
  const peak = Math.max(...mine.map((m) => Math.max(m.before, m.after)));
  if (g.ended === 'outoftime') return wp.at(-1) >= 30 ? 'clock' : null;
  if (peak >= 80) return mine.some((m) => m.i >= 24 && m.before >= 80) ? 'threw_win' : null;
  if (peak > 70) return null;
  if (mine[11].after <= 20 && mine.slice(12).every((m) => m.before < 45)) return 'opening';
  const big = mine.slice(12).find((m) => m.before >= 35 && m.lost >= 25);
  if (mine[11].after >= 35 && big && mine.filter((m) => m.i > big.i).every((m) => m.after < 40)) return big.phase === 'endgame' ? 'endgame' : 'one_move';
  if (mine.every((m) => m.lost < 16)) return 'slow';
  return null;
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

export const load = (p) => JSON.parse(fs.readFileSync(new URL(`data/analyzed/${p}.json`, import.meta.url)));
export function random(seed) {
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return { rnd, shuffle };
}
