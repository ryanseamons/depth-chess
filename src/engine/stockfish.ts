import { type Search, createUci } from './uci';

const SCRIPT = '/engine/stockfish-17.1-lite-single-03e3232.js';
let started: Promise<Search> | null = null;

/** Stockfish in this browser. Loads once (about 7 MB) and is shared by the bots, Spar and hints. */
export function browserEngine(): Promise<Search> {
  started ??= new Promise<Search>((resolve, reject) => {
    const fail = () => {
      window.clearTimeout(timer);
      started = null;
      reject(new Error('The chess engine didn’t load. Check your connection and try again.'));
    };
    const timer = window.setTimeout(fail, 45_000);
    let worker: Worker;
    try {
      worker = new Worker(SCRIPT);
    } catch {
      return fail();
    }
    const uci = createUci((command) => worker.postMessage(command));
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      const line = String(data);
      if (line === 'uciok') {
        window.clearTimeout(timer);
        resolve(uci.search);
      }
      uci.receive(line);
    };
    worker.postMessage('uci');
  });
  return started;
}
