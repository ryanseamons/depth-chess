// One long-lived Stockfish process spoken to over UCI. Jobs run one at a time;
// a newer job with the same `lane` cancels the older one (stale positions).
import { spawn } from 'node:child_process';

export class Engine {
  constructor({ threads = 2, hash = 128, bin = 'stockfish' } = {}) {
    const [cmd, args] = process.platform === 'win32' ? [bin, []] : ['/usr/bin/nice', ['-n', '10', bin]]; // Windows has no nice
    this.proc = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    this.buf = '';
    this.listeners = new Set();
    this.queue = [];
    this.running = null;
    this.proc.stdout.on('data', (d) => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        // A snapshot: a search started while this line is being handed out must not receive it.
        for (const l of [...this.listeners]) l(line);
      }
    });
    this.send('uci');
    this.send(`setoption name Threads value ${threads}`);
    this.send(`setoption name Hash value ${hash}`);
    this.send('isready');
  }

  send(cmd) {
    this.proc.stdin.write(cmd + '\n');
  }

  // Resolves to { lines: [{ uci, pv: [uci], cp, mate, depth }], bestmove } scored for the side to move,
  // or null when a newer job in the same lane replaced it.
  analyze(fen, { multipv = 3, movetime = 800, nodes = null, depth = null, fresh = false, searchmoves = null, lane = 'live' } = {}) {
    return new Promise((resolve) => {
      for (const job of this.queue) if (job.lane === lane) job.resolve(null);
      this.queue = this.queue.filter((j) => j.lane !== lane);
      if (this.running && this.running.lane === lane) this.running.cancelled = true, this.send('stop');
      this.queue.push({ fen, multipv, movetime, nodes, depth, fresh, searchmoves, lane, resolve, cancelled: false });
      this.pump();
    });
  }

  pump() {
    if (this.running || !this.queue.length) return;
    const job = (this.running = this.queue.shift());
    // Keyed by first move, deepest report wins. A stopped search re-reports unfinished
    // MultiPV slots in a new order, so slot numbers can't be trusted to hold distinct moves.
    const byMove = new Map();
    const onLine = (line) => {
      if (line.startsWith('info ') && line.includes(' pv ')) {
        const m = line.match(/ depth (\d+).* multipv (\d+).* score (cp|mate) (-?\d+).* pv (.+)$/);
        if (!m) return;
        const [, depth, , kind, val, pv] = m;
        if (line.includes('lowerbound') || line.includes('upperbound')) return;
        const moves = pv.trim().split(/\s+/);
        const prev = byMove.get(moves[0]);
        if (prev && prev.depth > +depth) return;
        byMove.set(moves[0], {
          uci: moves[0],
          depth: +depth,
          cp: kind === 'cp' ? +val : null,
          mate: kind === 'mate' ? +val : null,
          pv: moves,
        });
      } else if (line.startsWith('bestmove')) {
        this.listeners.delete(onLine);
        this.running = null;
        const best = line.split(/\s+/)[1];
        const rank = (l) => (l.uci === best ? 1e9 : l.mate != null ? (l.mate > 0 ? 1e6 - l.mate : -1e6 - l.mate) : l.cp);
        // Moves that dropped out of the top lines early keep stale shallow scores; ignore them.
        const all = [...byMove.values()];
        const maxDepth = Math.max(0, ...all.map((l) => l.depth));
        const fresh = all.filter((l) => l.depth >= maxDepth - 1).sort((a, b) => rank(b) - rank(a));
        const older = all
          .filter((l) => l.depth < maxDepth - 1 && l.depth >= maxDepth - 4)
          .sort((a, b) => b.depth - a.depth || rank(b) - rank(a));
        // Stockfish's own bestmove always leads, whatever depth it was last reported at.
        const top = byMove.get(best);
        const sorted = (top ? [top] : []).concat(fresh.concat(older).filter((l) => l !== top)).slice(0, job.multipv);
        job.resolve(job.cancelled ? null : { lines: sorted, bestmove: best === '(none)' ? null : best });
        setImmediate(() => this.pump());
      }
    };
    this.listeners.add(onLine);
    this.send(`setoption name MultiPV value ${job.multipv}`);
    this.send(`position fen ${job.fen}`);
    // A fixed node count gives the same answer every time on one thread; movetime depends on load.
    // `fresh` clears the hash first, so the same position always gets the same answer.
    if (job.fresh) this.send('ucinewgame');
    const limit = job.depth ? `depth ${job.depth}` : job.nodes ? `nodes ${job.nodes}` : `movetime ${job.movetime}`;
    this.send(`go ${limit}${job.searchmoves ? ' searchmoves ' + job.searchmoves.join(' ') : ''}`);
  }

  quit() {
    try {
      this.send('quit');
    } catch {}
    this.proc.kill();
  }
}

// Win chance (0–100) for the side the score belongs to, Lichess's curve.
export function winPct(line) {
  if (!line) return 50;
  if (line.mate != null) return line.mate > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, line.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

// A score as text from one side's view: "+1.4", "-0.3", "M3", "-M2".
export function scoreText(line, flip = false) {
  if (!line) return '';
  if (line.mate != null) {
    const m = flip ? -line.mate : line.mate;
    return (m > 0 ? 'M' : '-M') + Math.abs(m);
  }
  const cp = flip ? -line.cp : line.cp;
  return (cp >= 0 ? '+' : '') + (cp / 100).toFixed(1);
}

export function negate(line) {
  if (!line) return line;
  return { ...line, cp: line.cp == null ? null : -line.cp, mate: line.mate == null ? null : -line.mate };
}
