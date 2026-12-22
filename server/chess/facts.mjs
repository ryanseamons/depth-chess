// Board facts derived with chess.js, so the explainer narrates things that are true
// instead of inventing tactics.
import { Chess } from 'chess.js';

export const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const COLOR = { w: 'White', b: 'Black' };
const other = (c) => (c === 'w' ? 'b' : 'w');

export function colorName(c) {
  return COLOR[c];
}

export function uciToMove(chess, uci) {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
  } catch {
    return null;
  }
}

export function sanOf(fen, uci) {
  const c = new Chess(fen);
  return uciToMove(c, uci)?.san ?? uci;
}

export function material(chess) {
  const m = { w: 0, b: 0 };
  for (const row of chess.board()) for (const sq of row) if (sq) m[sq.color] += VALUES[sq.type];
  return m;
}

function materialWord(diff) {
  const a = Math.abs(diff);
  if (a === 0) return 'even material';
  const what = a === 1 ? 'a pawn' : a === 2 ? 'two pawns' : a === 3 ? 'a minor piece' : a === 5 ? 'a rook' : a === 9 ? 'a queen' : `${a} points`;
  return `${diff > 0 ? 'up' : 'down'} ${what}`;
}

// Pieces of `color` that the other side can win: attacked and undefended, or attacked by something cheaper.
export function loosePieces(chess, color) {
  const out = [];
  const opp = other(color);
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== color || sq.type === 'k') continue;
      const attackers = chess.attackers(sq.square, opp);
      if (!attackers.length) continue;
      const defenders = chess.attackers(sq.square, color);
      const cheapest = Math.min(...attackers.map((s) => VALUES[chess.get(s).type] || 100));
      if (!defenders.length) out.push(`${NAMES[sq.type]} on ${sq.square} is attacked and undefended`);
      else if (cheapest < VALUES[sq.type]) {
        const by = attackers.find((s) => VALUES[chess.get(s).type] === cheapest);
        out.push(`${NAMES[sq.type]} on ${sq.square} is attacked by a ${NAMES[chess.get(by).type]} on ${by}`);
      }
    }
  }
  return out;
}

// What one move does on the board right after it is played.
export function describeMove(fen, uci) {
  const c = new Chess(fen);
  const mv = uciToMove(c, uci);
  if (!mv) return null;
  const facts = [];
  if (mv.captured) facts.push(`captures the ${NAMES[mv.captured]} on ${mv.to}`);
  if (mv.promotion) facts.push(`promotes to a ${NAMES[mv.promotion]}`);
  if (mv.san.startsWith('O-O')) facts.push('castles');
  if (c.isCheckmate()) facts.push('checkmate');
  else if (c.inCheck()) facts.push('gives check');
  // Enemy pieces the moved piece now hits (only the valuable or loose ones).
  const hits = [];
  for (const row of c.board()) {
    for (const sq of row) {
      if (!sq || sq.color === mv.color) continue;
      if (!c.attackers(sq.square, mv.color).includes(mv.to)) continue;
      const undefended = !c.attackers(sq.square, sq.color).length;
      if (sq.type === 'k' || VALUES[sq.type] > VALUES[mv.piece] || undefended)
        hits.push(`${NAMES[sq.type]} on ${sq.square}${undefended && sq.type !== 'k' ? ' (undefended)' : ''}`);
    }
  }
  // Can the opponent simply take the moved piece back? Then its new attacks don't count for much.
  const moved = c.get(mv.to);
  let exposed = null;
  if (moved && moved.type !== 'k') {
    const defended = c.attackers(mv.to, mv.color).length > 0;
    // A king can only take an undefended piece.
    const att = c.attackers(mv.to, other(mv.color)).filter((s) => !defended || c.get(s).type !== 'k');
    if (att.length) {
      const cheapest = att.reduce((a, s) => (VALUES[c.get(s).type] < VALUES[c.get(a).type] ? s : a));
      if (!defended || VALUES[c.get(cheapest).type] < VALUES[moved.type]) exposed = cheapest;
    }
  }
  const name = NAMES[moved?.type ?? mv.piece];
  // Own pieces under attack that the moved piece now guards ("the king on c2 then defends the bishop on d3").
  const guards = [];
  for (const row of c.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== mv.color || sq.square === mv.to || sq.type === 'k') continue;
      if (c.attackers(sq.square, mv.color).includes(mv.to) && c.attackers(sq.square, other(mv.color)).length) guards.push(`${NAMES[sq.type]} on ${sq.square}`);
    }
  }
  if (guards.length) facts.push(`the ${name} on ${mv.to} then defends the ${guards.slice(0, 2).join(' and the ')}`);
  if (exposed) {
    const by = `the ${NAMES[c.get(exposed).type]} on ${exposed}`;
    if (mv.captured && VALUES[mv.captured] >= VALUES[moved.type]) facts.push(`${by} can take the ${name} back, so it is a trade`);
    else facts.push(`${by} can capture the ${name} on ${mv.to}`);
  } else if (hits.length) {
    facts.push(`the ${name} on ${mv.to} then attacks ${hits.join(' and ')}`);
    if (hits.length >= 2) facts.push('that is a double attack (fork)');
  }
  return { san: mv.san, piece: NAMES[mv.piece], from: mv.from, to: mv.to, facts };
}

// A principal variation as SAN with move numbers, cut at a quiet point (not mid-trade),
// plus what each side won and lost by then, from `pov`'s side.
export function lineInfo(fen, pv, pov, maxPlies = 10) {
  const c = new Chess(fen);
  const plies = [];
  for (const uci of pv.slice(0, 16)) {
    const before = c.fen();
    const mv = uciToMove(c, uci);
    if (!mv) break;
    plies.push({ mv, num: before.split(' ')[5], mate: c.isCheckmate(), check: c.inCheck() });
    if (plies.at(-1).mate) break;
  }
  // End at the latest quiet ply within maxPlies: not a capture or check, and not answered by a capture.
  let end = 0;
  for (let i = 0; i < plies.length; i++) {
    const p = plies[i];
    if (p.mate) {
      end = i + 1;
      break;
    }
    if (!p.mv.captured && !p.check && !plies[i + 1]?.mv.captured) end = i + 1;
    if (i + 1 >= maxPlies && end > 0) break;
  }
  if (!end) end = plies.length;
  const used = plies.slice(0, end);
  const text = used
    .map((p, i) => (p.mv.color === 'w' ? `${p.num}.${p.mv.san}` : i === 0 ? `${p.num}...${p.mv.san}` : p.mv.san))
    .join(' ');
  const won = [];
  const lost = [];
  for (const { mv } of used) {
    if (!mv.captured) continue;
    (mv.color === pov ? won : lost).push(mv.captured);
  }
  // Cancel like-for-like trades so "knight for knight" doesn't read as a swing.
  for (let i = won.length - 1; i >= 0; i--) {
    const j = lost.indexOf(won[i]);
    if (j >= 0) won.splice(i, 1), lost.splice(j, 1);
  }
  // "a knight and two pawns", biggest pieces first.
  const list = (a) => {
    const n = {};
    for (const t of a) n[t] = (n[t] || 0) + 1;
    const words = ['one', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
    return Object.entries(n)
      .sort((x, y) => VALUES[y[0]] - VALUES[x[0]])
      .map(([t, k]) => (k === 1 ? `a ${NAMES[t]}` : `${words[k] ?? k} ${NAMES[t]}s`))
      .join(' and ');
  };
  const swing = won.reduce((s, t) => s + VALUES[t], 0) - lost.reduce((s, t) => s + VALUES[t], 0);
  const side = COLOR[pov];
  const startM = material(new Chess(fen));
  const endDiff = startM[pov] - startM[other(pov)] + swing;
  let outcome;
  if (used.at(-1)?.mate) outcome = used.at(-1).mv.color === pov ? `${side} delivers checkmate` : `${side} gets checkmated`;
  else if (!used.some((p) => p.mv.captured)) outcome = 'no captures in this line';
  else if (!won.length && !lost.length) outcome = 'pieces are traded evenly';
  else if (!lost.length) outcome = `${side} wins ${list(won)}`;
  else if (!won.length) outcome = `${side} loses ${list(lost)}`;
  else if (swing > 0) outcome = `${side} wins ${list(won)} for ${list(lost)}, coming out ${swing} point${swing > 1 ? 's' : ''} ahead`;
  else if (swing < 0) outcome = `${side} gets ${list(won)} for ${list(lost)}, coming out ${-swing} point${swing < -1 ? 's' : ''} behind`;
  else outcome = `${side} trades ${list(lost)} for ${list(won)}, an even trade`;
  // Where material stands afterwards, so "loses a pawn" can't be misread when it's just a pawn given back.
  if (swing !== 0 && !used.at(-1)?.mate)
    outcome += endDiff === 0 ? '; material is then even' : `; ${side} is then ${materialWord(endDiff)}`;
  return { text, outcome, swing, mate: !!used.at(-1)?.mate };
}

// Same position with the other side to move: what would they play if it were their turn?
export function nullMoveFen(fen) {
  const c = new Chess(fen);
  if (c.inCheck()) return null;
  const f = fen.split(' ');
  f[1] = f[1] === 'w' ? 'b' : 'w';
  f[3] = '-';
  try {
    const n = new Chess(f.join(' '));
    return n.inCheck() ? null : n.fen();
  } catch {
    return null;
  }
}

// The single move that turned `prevFen` into `fen`, if there is one.
export function findMove(prevFen, fen) {
  const key = (f) => f.split(' ').slice(0, 3).join(' '); // en passant field differs between chess.com and chess.js
  const c = new Chess(prevFen);
  for (const mv of c.moves({ verbose: true })) {
    const n = new Chess(prevFen);
    n.move(mv.san);
    if (key(n.fen()) === key(fen)) return mv;
  }
  return null;
}

export function summarizePosition(fen, you) {
  const c = new Chess(fen);
  const m = material(c);
  const diff = m[you] - m[other(you)];
  return {
    material: `You are ${materialWord(diff)}${diff ? ` (${diff > 0 ? '+' : ''}${diff})` : ''}`,
    yourLoose: loosePieces(c, you),
    theirLoose: loosePieces(c, other(you)),
    moveNumber: +fen.split(' ')[5],
  };
}
