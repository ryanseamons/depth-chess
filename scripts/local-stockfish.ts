import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { type Search, createUci } from '../src/engine/uci';

/** A local Stockfish for the checks in this folder. Install it with: brew install stockfish */
export function localEngine(): { search: Search; quit: () => void } {
  const proc = spawn(process.env.STOCKFISH_PATH ?? process.env.OFFBOOK_STOCKFISH ?? 'stockfish', [], { stdio: ['pipe', 'pipe', 'ignore'] });
  const uci = createUci((command) => proc.stdin.write(command + '\n'));
  let rest = '';
  proc.stdout.on('data', (data) => {
    const lines = (rest + data).split('\n');
    rest = lines.pop() ?? '';
    lines.forEach((line) => uci.receive(line.trim()));
  });
  return { search: uci.search, quit: () => proc.kill() };
}

export const WORKERS = Math.max(2, Math.min(8, Math.floor(availableParallelism() / 2)));
