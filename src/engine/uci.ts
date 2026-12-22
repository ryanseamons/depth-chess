/** What a chess engine says about one move, scored for the side to move. */
export interface EngineLine {
  uci: string;
  cp: number | null;
  mate: number | null;
  depth: number;
  pv: string[];
}

export interface SearchOptions {
  multipv?: number;
  depth?: number;
}

export type Search = (fen: string, options?: SearchOptions) => Promise<EngineLine[]>;

/** One queue in front of one UCI engine, whether it's a browser worker or a local process. */
export function createUci(send: (command: string) => void) {
  let buffer = new Map<string, EngineLine>();
  let done: ((lines: EngineLine[]) => void) | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const receive = (line: string) => {
    if (!done) return;
    if (line.startsWith('info ') && line.includes(' pv ') && !line.includes('bound')) {
      const m = line.match(/ depth (\d+).* score (cp|mate) (-?\d+).* pv (.+)$/);
      if (!m) return;
      const pv = m[4].trim().split(/\s+/);
      const old = buffer.get(pv[0]);
      if (old && old.depth > +m[1]) return;
      buffer.set(pv[0], {
        uci: pv[0], depth: +m[1], pv, cp: m[2] === 'cp' ? +m[3] : null, mate: m[2] === 'mate' ? +m[3] : null,
      });
    } else if (line.startsWith('bestmove')) {
      const best = line.split(/\s+/)[1];
      const deepest = Math.max(0, ...[...buffer.values()].map((l) => l.depth));
      const lines = [...buffer.values()]
        .filter((l) => l.depth >= deepest - 1)
        .sort((a, b) => Number(b.uci === best) - Number(a.uci === best) || centipawns(b) - centipawns(a));
      const finish = done;
      done = null;
      finish(lines);
    }
  };

  const search: Search = (fen, { multipv = 1, depth = 12 } = {}) => {
    const job = queue.then(
      () =>
        new Promise<EngineLine[]>((resolve) => {
          buffer = new Map();
          done = resolve;
          send(`setoption name MultiPV value ${multipv}`);
          send(`position fen ${fen}`);
          send(`go depth ${depth}`);
        })
    );
    queue = job.catch(() => {});
    return job;
  };

  return { receive, search };
}

export function centipawns(line: EngineLine): number {
  if (line.mate !== null) return line.mate > 0 ? 10000 - line.mate : -10000 - line.mate;
  return line.cp ?? 0;
}

/** Winning chance from 0 to 100 for the side the score belongs to. */
export function winChance(line: EngineLine | undefined): number {
  if (!line) return 50;
  if (line.mate !== null) return line.mate > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, line.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
