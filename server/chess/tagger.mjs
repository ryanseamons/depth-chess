// Motifs must explain a payoff in a short, legal line, rather than an attack in its tail.
import { Chess, SQUARES } from 'chess.js';
import { nullMoveFen, uciToMove } from './facts.mjs';
import { winPct } from './engine.mjs';

const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
const SLIDERS = new Set(['b', 'r', 'q']);
const other = (c) => c === 'w' ? 'b' : 'w';
const pieces = (b) => b.board().flat().filter(Boolean);
const xy = (s) => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
const square = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8 ? String.fromCharCode(97 + x) + (y + 1) : null;
const words = (pv) => Array.isArray(pv) ? pv : (pv || '').trim().split(/\s+/).filter(Boolean);
const withHead = (head, pv) => { const a = words(pv); return head && a[0] !== head ? [head, ...a] : a; };
const uci = (m) => m.from + m.to + (m.promotion || '');

export const TAGS = {
  'allowed-mate': 'Allowed mate',
  'missed-mate': 'Missed mate',
  'bad-trade': 'Made a losing trade',
  'ignored-threat': 'Ignored a threat',
  'hung-piece': 'Hung a piece',
  'missed-free-piece': 'Missed free material',
  unclear: 'No simple pattern',
  'found-mate': 'Found a mate',
  punished: 'Punished a blunder',
  'won-material': 'Won material',
};
const MOTIFS = {
  fork: 'a fork',
  'pin-to-king': 'a pin to the king',
  'pin-to-queen': 'a pin to the queen',
  'pin-to-rook': 'a pin to the rook',
  skewer: 'a skewer',
  'discovered-check': 'a discovered check',
  'discovered-attack': 'a discovered attack',
  'double-check': 'a double check',
  'trapped-piece': 'a trapped piece',
  'back-rank-weakness': 'a weak back rank',
};
for (const [key, label] of Object.entries(MOTIFS)) {
  if (key !== 'back-rank-weakness') TAGS[`missed-${key}`] = `Missed ${label}`;
  TAGS[`walked-into-${key}`] = key === 'trapped-piece' ? 'Let a piece get trapped' : `Walked into ${label}`;
}
for (const direction of ['missed', 'allowed']) {
  const verb = direction === 'missed' ? 'Missed' : 'Allowed';
  for (let n = 1; n <= 3; n++) TAGS[`${direction}-mate-in-${n}`] = `${verb} mate in ${n}`;
  TAGS[`${direction}-back-rank-mate`] = `${verb} a back-rank mate`;
}

// Squares strictly between two aligned squares.
function between(a, b) {
  const [x, y] = xy(a), [tx, ty] = xy(b);
  if (a === b || (x !== tx && y !== ty && Math.abs(tx - x) !== Math.abs(ty - y))) return [];
  const dx = Math.sign(tx - x), dy = Math.sign(ty - y), out = [];
  for (let n = 1; square(x + n * dx, y + n * dy) !== b; n++) out.push(square(x + n * dx, y + n * dy));
  return out;
}

// Both absolute and relative pins. The latter need an actual win of the front piece.
function pins(b, color) {
  const out = [];
  for (const p of pieces(b).filter((p) => p.color !== color && SLIDERS.has(p.type))) {
    const [x, y] = xy(p.square);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      if ((p.type === 'b' && (!dx || !dy)) || (p.type === 'r' && dx && dy)) continue;
      let front = null;
      for (let n = 1, s; (s = square(x + dx * n, y + dy * n)); n++) {
        const t = b.get(s);
        if (!t) continue;
        if (t.color !== color) break;
        if (!front) {
          if (t.type === 'k') break;
          front = { ...t, square: s };
        } else {
          if (t.type === 'k' || (['q', 'r'].includes(t.type) && V[t.type] > V[front.type])) {
            out.push({ front, anchor: { ...t, square: s }, pinner: p.square, ray: [...between(s, p.square), p.square] });
          }
          break;
        }
      }
    }
  }
  return out;
}

function attackers(b, s, color) {
  const absolute = pins(b, color).filter((p) => p.anchor.type === 'k');
  return b.attackers(s, color).filter((from) => {
    if (absolute.some((p) => p.front.square === from && !p.ray.includes(s))) return false;
    if (b.get(from).type !== 'k') return true;
    // A king is a defender only if it could safely capture on this square.
    const n = new Chess(b.fen());
    n.remove(from); n.remove(s); n.put({ type: 'k', color }, s);
    return !n.attackers(s, other(color)).length;
  });
}
function defended(b, s) {
  const p = b.get(s);
  if (!p) return false;
  if (attackers(b, s, p.color).length) return true;
  // A rook behind an enemy rook still defends the piece that rook could capture.
  return b.attackers(s, other(p.color)).some((a) => {
    if (!SLIDERS.has(b.get(a).type)) return false;
    const n = new Chess(b.fen()); n.remove(a);
    return attackers(n, s, p.color).length > 0;
  });
}
function badSpot(b, s) {
  const p = b.get(s);
  if (!p || p.type === 'k') return false;
  const a = attackers(b, s, other(p.color));
  return a.length > 0 && (!defended(b, s) || a.some((s) => b.get(s).type !== 'k' && V[b.get(s).type] < V[p.type]));
}
const attacksFrom = (b, s) => SQUARES.filter((t) => t !== s && b.attackers(t, b.get(s).color).includes(s));
const checkers = (b) => {
  const k = pieces(b).find((p) => p.type === 'k' && p.color === b.turn());
  return k ? b.attackers(k.square, other(k.color)) : [];
};
const material = (b, color) => pieces(b).reduce((sum, p) => sum + (p.type === 'k' ? 0 : V[p.type]) * (p.color === color ? 1 : -1), 0);

// IDs follow pieces as they move, so a later capture can be tied to the original target.
// S starts on the first solver move (prev supplies recapture context); R includes his move.
function line(fen, pv, pov, firstSolver = 0) {
  const b = new Chess(fen), baseline = material(b, pov), steps = [];
  let ids = new Map(pieces(b).map((p) => [p.square, p.square]));
  for (const token of words(pv).slice(0, 24)) {
    const before = new Chess(b.fen());
    const m = uciToMove(b, token);
    if (!m) break;
    const capturedSquare = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to;
    const capturedId = m.captured ? ids.get(capturedSquare) : null;
    const id = ids.get(m.from);
    ids = new Map(ids); ids.delete(m.from); ids.delete(capturedSquare); ids.set(m.to, id);
    if (m.flags.includes('k') || m.flags.includes('q')) {
      const rank = m.from[1], from = (m.flags.includes('k') ? 'h' : 'a') + rank, to = (m.flags.includes('k') ? 'f' : 'd') + rank;
      ids.set(to, ids.get(from)); ids.delete(from);
    }
    steps.push({ m, before, after: new Chess(b.fen()), ids, id, capturedId, swing: material(b, pov) - baseline });
    if (b.isCheckmate()) break;
  }
  let end = 0;
  for (let i = firstSolver; i < steps.length && i + (firstSolver === 0 ? 1 : 0) <= 11; i += 2) {
    const s = steps[i];
    if (s.after.isCheckmate() || (s.swing >= 2 && !steps[i + 1]?.m.captured && !s.after.inCheck())) { end = i + 1; break; }
  }
  const used = steps.slice(0, end || (firstSolver === 0 ? 7 : 8));
  const last = used.at(-1);
  return { steps: used, pov, firstSolver, swing: last?.swing ?? 0, mate: !!last?.after.isCheckmate() && last.m.color === pov };
}
const solverSteps = (p) => p.steps.map((s, i) => ({ ...s, i })).filter((s) => s.i >= p.firstSolver && s.m.color === p.pov);
const wins = (p) => solverSteps(p).filter((s) => s.capturedId);
const won = (p, id, after = -1) => wins(p).some((s) => s.i > after && s.capturedId === id);

function trapped(b, s) {
  const p = b.get(s);
  if (!p || ['p', 'k'].includes(p.type) || b.inCheck() || !badSpot(b, s) || pins(b, p.color).some((p) => p.front.square === s && p.anchor.type === 'k')) return false;
  return b.moves({ square: s, verbose: true }).every((m) => {
    if (m.captured && V[m.captured] >= V[p.type]) return false;
    const n = new Chess(b.fen()); n.move(m);
    return badSpot(n, m.to);
  });
}
function backRank(b, pov, mateOnly = true) {
  if (mateOnly && !b.isCheckmate()) return false;
  const king = pieces(b).find((p) => p.type === 'k' && p.color !== pov);
  if (!king || king.square[1] !== (king.color === 'w' ? '1' : '8')) return false;
  const [x, y] = xy(king.square), front = y + (king.color === 'w' ? 1 : -1);
  return [-1, 0, 1].map((dx) => square(x + dx, front)).filter(Boolean).every((s) => b.get(s)?.color === king.color && (!mateOnly || !b.attackers(s, pov).length))
    && checkers(b).some((s) => s[1] === king.square[1] && ['r', 'q'].includes(b.get(s).type));
}

// Only the earliest load-bearing motif is selected for each line; order breaks ties.
function motif(p, previous = null, allowBackRankWeakness = false) {
  if (!p.mate && p.swing < 2) return null;
  const hits = [], sol = solverSteps(p);
  const add = (key, i, order) => hits.push({ key, i, order });
  const first = sol[0];
  if (!first) return null;
  const prior = p.firstSolver ? p.steps[0]?.m : previous;
  const recapture = first.m.to === prior?.to && V[prior.captured] >= V[first.m.captured];
  const givenBack = p.steps[first.i + 2]?.swing < first.swing;
  if (first.m.captured && !['p', 'k'].includes(first.m.captured) && !defended(first.before, first.m.to) && !recapture && !givenBack) add('hanging', first.i, 0);

  for (const s of sol) {
    const { i, m, after: b, ids } = s;
    if (i < p.steps.length - 1 && !badSpot(b, m.to)) {
      const attacker = b.get(m.to);
      const targets = attacksFrom(b, m.to).filter((t) => {
        const v = b.get(t);
        return v && v.color !== p.pov && v.type !== 'p' && (V[v.type] > V[attacker.type] || (!defended(b, t) && !b.attackers(m.to, v.color).includes(t)));
      });
      if (targets.length >= 2 && ((p.mate && targets.some((t) => b.get(t).type === 'k')) || targets.some((t) => won(p, ids.get(t), i)))) add('fork', i, 1);
    }
    for (const pin of pins(b, other(p.pov))) {
      const { front, anchor, ray } = pin;
      const taken = won(p, ids.get(front.square), i);
      const escape = attackers(b, front.square, p.pov).some((a) => ray.includes(a) && (V[front.type] > V[b.get(a).type] || (!defended(b, front.square) && !b.attackers(a, front.color).includes(front.square))));
      const preventsAttack = attacksFrom(b, front.square).some((t) => {
        const v = b.get(t);
        return v?.color === p.pov && !ray.includes(t) && (V[v.type] > V[front.type] || !defended(b, t))
          && (sol.some((later) => later.i >= i && later.id === ids.get(t) && later.m.captured) || (p.mate && checkers(p.steps.at(-1).after).some((c) => p.steps.at(-1).ids.get(c) === ids.get(t))));
      });
      if ((anchor.type === 'k' && ((taken && escape) || preventsAttack)) || (anchor.type !== 'k' && taken && (escape || preventsAttack))) {
        add(`pin-to-${{ k: 'king', q: 'queen', r: 'rook' }[anchor.type]}`, i, 2);
      }
    }
    const c = checkers(b);
    if (c.length && (p.mate || wins(p).some((w) => w.i >= i && (w.id === s.id || c.some((a) => ids.get(a) === w.id))))) {
      if (!c.includes(m.to)) add('discovered-check', i, 4);
      if (c.length > 1) add('double-check', i, 4);
    }
    if (allowBackRankWeakness && backRank(b, p.pov, false) && !p.mate && wins(p).some((w) => w.i > i && (w.id === s.id || c.some((a) => ids.get(a) === w.id)))) add('back-rank-weakness', i, 6);
    if (i < p.firstSolver + 2) continue;
    const o = p.steps[i - 1], d = p.steps[i - 2];
    if (m.captured && SLIDERS.has(m.piece) && !b.isCheckmate() && o.m.to !== m.to && between(m.from, m.to).includes(o.m.from) && V[o.m.piece] > V[m.captured] && badSpot(s.before, m.to)) add('skewer', i - 2, 3);
    if (m.captured && SLIDERS.has(m.piece) && o.m.to !== m.to && between(m.from, m.to).includes(d.m.from) && m.to !== d.m.to && m.from !== d.m.to && !d.m.flags.includes('k') && !d.m.flags.includes('q')) add('discovered-attack', i - 2, 4);
    if (m.captured && !['p', 'k'].includes(m.captured)) {
      const oldSquare = [...d.ids].find(([, id]) => id === s.capturedId)?.[0];
      if (oldSquare && trapped(d.after, oldSquare)) add('trapped-piece', i - 2, 5);
    }
  }
  return hits.sort((a, b) => a.i - b.i || a.order - b.order)[0]?.key ?? null;
}

function sameTarget(threat, refutation) {
  const t = solverSteps(threat)[0], r = solverSteps(refutation)[0];
  if (t && r && uci(t.m) === uci(r.m)) return true;
  return wins(threat).some((a) => wins(refutation).some((b) => a.m.to === b.m.to || a.capturedId === b.capturedId));
}
function newlyHung(refutation) {
  const move = refutation.steps[0];
  if (!move) return false;
  return pieces(move.after).some((p) => {
    if (p.color === refutation.pov || ['p', 'k'].includes(p.type) || !badSpot(move.after, p.square)) return false;
    const id = move.ids.get(p.square);
    return !badSpot(move.before, id) && won(refutation, id);
  });
}
function badTrade(p) {
  const first = p.steps[0]?.m, captures = wins(p);
  return !!first?.captured && captures.length > 0 && captures.every((s) => s.m.to === first.to);
}
function previousMove(prev, fen) {
  if (!prev?.m || prev.m.fen_after.split(' ').slice(0, 3).join(' ') !== fen.split(' ').slice(0, 3).join(' ')) return null;
  return uciToMove(new Chess(prev.m.fen_before), prev.m.uci);
}

export async function tagMove(row, prev, pool) {
  const { m, before, after, loss = 0 } = row;
  const me = new Chess(m.fen_before).turn(), them = other(me);
  const allowedMate = after?.mate < 0 && !(before?.mate < 0);
  const missedMate = before?.mate > 0 && !(after?.mate > 0);
  const shortMiss = missedMate && before.mate <= 3;
  const S = line(m.fen_before, withHead(row.best, row.bestPv), me);
  const R = line(m.fen_before, [m.uci, ...withHead(row.reply, row.replyPv)], them, 1);
  const tags = [];
  const add = (tag) => { if (tag && !tags.includes(tag)) tags.push(tag); };
  if (loss < 5 && !allowedMate && !shortMiss) {
    if (before?.mate > 0 && after?.mate > 0) add('found-mate');
    if (prev && prev.loss >= 15 && prev.m.by_you !== m.by_you) add('punished');
    if (V[R.steps[0]?.m.captured] >= 3 && -R.swing >= 2) add('won-material');
    return { all: tags, primary: tags[0] ?? null };
  }
  // Already decided games and near-best moves aren't lessons, except for short mates.
  if (!allowedMate && !shortMiss && ((winPct(before) >= 90 && winPct(after) >= 75) || winPct(before) <= 10)) return { all: [], primary: null };

  const mateTags = (direction, n, p) => {
    add(`${direction}-mate`);
    if (n >= 1 && n <= 3) add(`${direction}-mate-in-${n}`);
    if (p.mate && backRank(p.steps.at(-1).after, p.pov)) add(`${direction}-back-rank-mate`);
  };
  if (allowedMate) mateTags('allowed', -after.mate, R);
  if (missedMate) mateTags('missed', before.mate, S);

  const prior = previousMove(prev, m.fen_before);
  const sMotif = motif(S, prior), rMotif = motif(R, null, true);
  const lost = Math.max(0, R.swing), played = -R.swing;
  const missed = Math.max(0, S.swing - Math.max(0, played));
  let threat = null;
  // At most one extra search, and never pass while in check.
  if (pool && loss >= 10) {
    const nf = nullMoveFen(m.fen_before);
    if (nf) {
      const t = (await pool.search(nf))?.lines?.[0];
      if (t) threat = line(nf, withHead(t.uci, t.pv), them);
    }
  }
  const ignored = threat?.swing >= 2 && sameTarget(threat, R);
  const hung = (lost >= 1 || R.mate) && newlyHung(R);
  const trade = lost >= 1 && badTrade(R);
  const refutationTag = rMotif === 'hanging' ? (hung ? 'hung-piece' : null) : rMotif ? `walked-into-${rMotif}` : null;
  const first = solverSteps(S)[0]?.m;
  const missedRecapture = first?.captured && first.to === prior?.to && V[prior.captured] >= V[first.captured] && m.uci !== uci(first);
  const missTag = sMotif === 'hanging' || missedRecapture ? 'missed-free-piece' : sMotif ? `missed-${sMotif}` : null;
  if (lost >= 1 && lost >= missed) {
    add(trade ? 'bad-trade' : ignored ? 'ignored-threat' : hung ? 'hung-piece' : refutationTag || 'unclear');
  } else if (missed >= 2) add(missTag || 'unclear');
  else if (!tags.length) add('unclear');
  // Keep other concrete categories as secondary; they never displace the decision above.
  if (trade) add('bad-trade');
  if (ignored) {
    add('ignored-threat');
    const t = motif(threat, null, true);
    if (t && t !== 'hanging') add(`walked-into-${t}`);
  }
  if (hung) add('hung-piece');
  if (lost >= 1) add(refutationTag);
  if (missed >= 2 || missedMate) add(missTag);
  return { all: tags, primary: tags[0] ?? null };
}
