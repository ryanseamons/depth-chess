// What someone's own AI agent reads: a plain guide with the summary on top, and the raw data behind it. Read-only.
import crypto from 'node:crypto';
import { costliest, sanLine, statsOf } from './stats.mjs';
import { AUTO, movesOf } from './analyze.mjs';
import { TAGS } from './tagger.mjs';

const day = (ms) => (ms ? new Date(ms).toLocaleDateString('en-CA') : 'never'); // the player's own calendar
const rec = (r) => `${r.wins} won, ${r.losses} lost, ${r.draws} drawn (${r.games} ${r.games === 1 ? 'game' : 'games'}${r.score == null ? '' : `, ${r.score}% score`})`;
const quality = (q) => (q ? `${q.chanceLostPerMove} points of winning chance lost per move, ${q.blunderPercent}% blunders, ${q.mistakePercent}% mistakes, ${q.bestMovePercent}% best moves (${q.moves} moves)` : 'not enough analysed moves');
const title = (id) => id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

export function linkFor(db, userId, renew = false) {
  const old = db.prepare('SELECT * FROM agent_links WHERE user_id = ?').get(userId);
  if (old && !renew) return old;
  const token = crypto.randomBytes(24).toString('base64url');
  db.prepare(`INSERT INTO agent_links (user_id, token, created_at) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET token = excluded.token, created_at = excluded.created_at, last_read = NULL`).run(userId, token, Date.now());
  return db.prepare('SELECT * FROM agent_links WHERE user_id = ?').get(userId);
}

/** Opening practice in this app, from the saved progress. */
function practice(progress) {
  const reviews = Object.values(progress?.reviews ?? {});
  const now = Date.now();
  const openings = {};
  for (const r of reviews) {
    const o = (openings[r.openingId] ??= { opening: title(r.openingId), movesPracticed: 0, due: 0, attempts: 0, correct: 0, slips: 0 });
    o.movesPracticed++; o.attempts += r.attempts; o.correct += r.correct; o.slips += r.lapses;
    if (r.due <= now) o.due++;
  }
  const days = Object.values(progress?.daily ?? {}).filter((d) => d.reps > 0).sort((a, b) => a.date.localeCompare(b.date));
  return {
    openings: Object.values(openings),
    walkedThrough: Object.keys(progress?.walkthroughs ?? {}),
    daysPracticed: days.length, lastPracticed: days.at(-1)?.date ?? null, recentDays: days.slice(-30),
    hardest: reviews.filter((r) => r.lapses > 0).sort((a, b) => b.lapses - a.lapses).slice(0, 10)
      .map((r) => ({ opening: title(r.openingId), line: r.variationId, fen: r.positionKey, slips: r.lapses, attempts: r.attempts, lastWrongMove: r.lastMistake ?? null })),
  };
}

const brief = (g) => ({
  id: g.id, date: new Date(g.played_at).toISOString(), source: g.source, color: g.you === 'w' ? 'White' : 'Black', opponent: g.opponent,
  myRating: g.my_rating, opponentRating: g.opponent_rating, timeClass: g.time_class, rated: g.rated == null ? null : Boolean(g.rated),
  outcome: g.outcome, ended: g.ended, opening: g.opening, moves: Math.ceil(g.san.split(' ').length / 2), hintsUsed: g.source === 'bot' ? g.helped : null,
  analysed: g.analyzed > 0, url: g.url,
});

export function fullGame(g) {
  const analysis = g.analysis ? JSON.parse(g.analysis) : [];
  const clocks = g.clocks ? JSON.parse(g.clocks) : null;
  return {
    ...brief(g), startFen: g.start_fen, story: g.story ? JSON.parse(g.story) : null,
    moveList: movesOf(g).map((m, i) => {
      const a = analysis[i];
      return {
        ply: m.ply, move: Math.floor(m.ply / 2) + 1, san: m.san, mine: m.by_you, fenBefore: m.fen_before, secondsLeft: clocks?.left[i] ?? null,
        ...(a ? { grade: a.grade, moverChanceBefore: Math.round(a.win + a.lost), moverChanceAfter: a.win, chanceLost: a.lost, better: a.bestSan, betterLine: sanLine(m.fen_before, a.pv), theirBestReply: sanLine(m.fen_after, a.reply), phase: a.phase, patterns: a.tags.filter((t) => t !== 'unclear').map((t) => TAGS[t] ?? t) } : {}),
      };
    }),
  };
}

function guide({ db, user, progress, base, waiting }) {
  const s = statsOf(db, user.id);
  const p = practice(progress);
  const list = (items, line, empty) => (items.length ? items.map((x) => `- ${line(x)}`).join('\n') : `- ${empty}`);
  return `# ${user.name}’s chess, for their AI coach

You’re reading a private, read-only page from Depth, the chess trainer ${user.name} uses. Today is ${day(Date.now())}. ${user.name} wants an honest assessment of where they’re at with chess and what to work on.

## How to do this well

1. Read the summary below, then get the costliest moves and at least five full games, including recent losses. Say what you see on the board. Don’t only repeat the statistics.
2. Tell them, in this order: where they are now, what they already do well, the one or two habits costing them the most games (with moves from their own games), and a short plan for the week.
3. Keep it plain and encouraging. Explain a chess word the first time you use it. Name the game and move number when you point at something.
4. Say when there isn’t enough data. Under about 10 games of something is a hint, not a pattern.
5. Check any line you suggest against the data here. Don’t invent moves or evaluations.
6. If they ask about a game that’s still being played, don’t help with it.

What the plan can use in Depth: Practice, Drill and Spar for openings; Play for games against eight bots, Pip (easiest) to Stockfish; Games to replay any game with the engine’s notes.

## More data

- ${base}/moments.json: their 40 costliest moves, biggest first, at most four from one game, with the position, what was better and how it could be punished
- ${base}/games.json: every game, newest first. It gives 100 at a time; page with ?limit=500&offset=0 (500 is the most)
- ${base}/games/GAME_ID.json: one game, move by move, with the engine’s view and the clock
- ${base}/progress.json: opening practice in Depth
- ${base}/export.json: this guide, the statistics and the newest 300 games move by move, in one file

Moves are in standard notation. In a game, chance fields are for whoever made that move, “mine” marks the player’s own moves, “chanceLost” is what the move gave up, and “theirBestReply” is how the engine would answer it. GAME_ID is the whole id, including the part before the colon.

## What the numbers mean

Stockfish (depth 14) checked every position. “Winning chance” runs from 0 to 100. A move that gives up 5 to 10 points is an inaccuracy, 10 to 20 a mistake, 20 or more a blunder. Depth checks the newest ${AUTO} games by itself, plus any older game the player opens. Slow games are played more carefully, so don’t compare daily games with blitz. Real players rated around 800 give up about 6 points per move on average, around 1000 about 5, around 1200 about 4. Those come from a small local sample, so treat them as rough and don’t stretch them to higher ratings.

## Summary

Games: ${rec(s.totals.all)}, from ${day(s.from)} to ${day(s.to)}. Bot games are counted separately.
Last 30: ${rec(s.totals.last30)}
As White: ${rec(s.totals.asWhite)}
As Black: ${rec(s.totals.asBlack)}
Analysed by the engine: ${s.analysedGames} games${s.analysedGames ? ` (${s.analysedBySpeed.map((x) => `${x.games} ${x.timeClass}`).join(', ')})` : ''}${waiting ? `, ${waiting} still waiting. Check back later for the full picture` : ''}

### Ratings
${list(s.ratings, (r) => `${r.timeClass}: ${r.now} now, ${r.peak} at best, ${r.first} in the first game here${r.thirtyGamesAgo ? `, ${r.thirtyGamesAgo} thirty games ago` : ''} (${r.games} rated ${r.games === 1 ? 'game' : 'games'}, last on ${day(r.lastPlayed)})`, 'No rated games yet.')}

### Quality of moves
All: ${quality(s.quality)}
Opening: ${quality(s.phases.opening)}
Middlegame: ${quality(s.phases.middlegame)}
Endgame: ${quality(s.phases.endgame)}
${s.trend ? `Older half of the analysed games: ${quality(s.trend.older)}\nNewer half: ${quality(s.trend.newer)}` : 'Not enough analysed games for a trend.'}

### Mistakes that repeat
How often each pattern was the main reason a move lost ground, small slips included.
${list(s.patterns.slice(0, 12), (x) => `${x.label}: ${x.times} ${x.times === 1 ? 'time' : 'times'} in ${x.games} ${x.games === 1 ? 'game' : 'games'}, about ${x.chanceLost} points each`, 'None found yet.')}

### Winning and losing
- Reached a winning position (85% or better) in ${s.winningPositions.games} analysed games and won ${s.winningPositions.won} of them.
- Was in trouble after move 10 (under 35%) in ${s.comebacks.badOpenings} and still won ${s.comebacks.won}.
- Losses ended by: ${s.howGamesAreLost.map((x) => `${x.how} ${x.games}`).join(', ') || 'none yet'}.
${s.clock ? `- With a clock running (not daily games, ${s.clock.moves} moves), played ${s.clock.movesIn3SecondsPercent}% of moves in 3 seconds or less. Of ${s.clock.blunders} blunders, ${s.clock.blundersIn3SecondsPercent ?? 0}% were played that fast.` : '- No analysed games with a running clock, so nothing here about speed.'}

### Openings they reach
${list(s.openings.slice(0, 12), (o) => `${o.color}, ${o.name}: ${rec(o)}${o.chanceAfterMove10 == null ? '' : `; ${o.chanceAfterMove10}% winning chance after move 10 (${o.analysed} analysed)`}`, 'No openings recorded yet.')}

### Games against Depth’s bots
${list(s.bots, (b) => `${b.name}: ${rec(b)} without help${b.withHints ? `, plus ${b.withHints} with hints or takebacks` : ''}`, 'None yet.')}

### Opening practice in Depth
Practiced on ${p.daysPracticed} days, last on ${p.lastPracticed ?? 'none yet'}. Lines walked through: ${p.walkedThrough.join(', ') || 'none yet'}.
${list(p.openings, (o) => `${o.opening}: ${o.movesPracticed} moves practiced, ${o.correct} of ${o.attempts} tries right, ${o.due} due for review`, 'No moves practiced from memory yet.')}
`;
}

/** Answers /agent/<token>/... Returns null when the token isn't real. */
export function answerAgent({ db, token, rest, query, origin, getProgress, waitingFor }) {
  const link = db.prepare('SELECT * FROM agent_links WHERE token = ?').get(token);
  const user = link && db.prepare('SELECT * FROM users WHERE id = ?').get(link.user_id);
  if (!user) return null;
  db.prepare('UPDATE agent_links SET last_read = ? WHERE user_id = ?').run(Date.now(), user.id);
  const progress = getProgress(user.id);
  const base = `${origin}/agent/${token}`;
  const json = (data) => ({ type: 'application/json; charset=utf-8', body: JSON.stringify(data, null, 1) });
  const games = (limit = -1, offset = 0) => db.prepare('SELECT * FROM games WHERE user_id = ? ORDER BY played_at DESC LIMIT ? OFFSET ?').all(user.id, limit, offset);
  if (!rest) return { type: 'text/markdown; charset=utf-8', body: guide({ db, user, progress, base, waiting: waitingFor(user.id) }) };
  if (rest === 'moments.json') return json(costliest(db, user.id));
  if (rest === 'progress.json') return json(practice(progress));
  if (rest === 'games.json') {
    const limit = Math.max(1, Math.min(500, Number(query.get('limit')) || 100));
    const offset = Math.max(0, Number(query.get('offset')) || 0);
    return json({ total: db.prepare('SELECT COUNT(*) n FROM games WHERE user_id = ?').get(user.id).n, limit, offset, games: games(limit, offset).map(brief) });
  }
  if (rest === 'export.json') {
    return json({ guide: guide({ db, user, progress, base, waiting: waitingFor(user.id) }), stats: statsOf(db, user.id), costliestMoves: costliest(db, user.id), practice: practice(progress), totalGames: games().length, note: 'games holds the newest 300. The rest are in games.json.', games: games(300).map(fullGame) });
  }
  const id = rest.match(/^games\/(.+?)(?:\.json)?$/)?.[1];
  const game = id && db.prepare('SELECT * FROM games WHERE user_id = ? AND id = ?').get(user.id, decodeURIComponent(id).includes(':') ? decodeURIComponent(id) : `chesscom:${id}`);
  return game ? json(fullGame(game)) : { status: 404, type: 'text/plain; charset=utf-8', body: `Nothing here. Start at ${base}\n` };
}
