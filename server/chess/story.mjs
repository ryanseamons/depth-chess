// The story of a finished game in your winning chances: where you stood after the opening, the most you had,
// and the moves where it slipped. Used by the game list ("Poor openings", "Should have won").
export const POOR_OPENING = 35; // your chances after move 10 were under this
export const WINNING = 85; // you held at least this and didn't win

const cut = (m) => (m ? { ply: m.ply, moveNo: Math.floor(m.ply / 2) + 1, san: m.san, from: Math.round(m.win_before), to: Math.round(m.win_after) } : null);
const worst = (list) => list.reduce((a, m) => (m.win_lost > (a?.win_lost ?? 0) ? m : a), null);

// moves: the game's rows in order (ply, san, by_you, win_before, win_after, win_lost). ended: how chess.com says it ended.
export function storyOf(game, moves, ended = null) {
  if (!moves.length || moves.some((m) => m.win_before == null || m.win_after == null)) return null;
  // Your chances in every position: before each move, then after the last one.
  const chances = moves.map((m) => Math.round(m.by_you ? m.win_before : 100 - m.win_before));
  const last = moves.at(-1);
  chances.push(Math.round(last.by_you ? last.win_after : 100 - last.win_after));
  const mine = moves.filter((m) => m.by_you);
  const early = mine.slice(0, 10);
  const at10 = early.length === 10 ? early[9].win_after : null;
  const best = mine.reduce((a, m) => (m.win_after > (a?.win_after ?? -1) ? m : a), null);
  const held = mine.findIndex((m) => m.win_after >= WINNING);
  const thrown = game.outcome !== 'win' && game.outcome !== 'unfinished' && held >= 0;
  const final = chances.at(-1);
  const lists = [];
  if (at10 != null && at10 < POOR_OPENING && game.outcome !== 'unfinished') lists.push('openings');
  if (thrown) lists.push('wins');
  return {
    chances,
    at10,
    ahead: held >= 0,
    best: best ? { ply: best.ply, moveNo: Math.floor(best.ply / 2) + 1, chance: Math.round(best.win_after) } : null,
    final,
    ended,
    lists,
    openingSlip: cut(worst(early)),
    // The costliest move after you were winning, made while you still stood well.
    winSlip: thrown ? cut(worst(mine.slice(held + 1).filter((m) => m.win_before >= 50 && m.win_lost >= 10))) : null,
  };
}
