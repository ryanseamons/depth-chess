# How good are different AIs at coaching chess?

Hey, so I use AI to review my chess games, and I wanted to know which ones are actually any good at it. Here's an eval I set up with Claude to find out, how it works, and how eight models did.

I'm open to feedback. If there's a better way to do this, or I'm making a mistake somewhere, please [open an issue](https://github.com/ryanseamons/depth-chess/issues) and tell me.

Finding the best move isn't what I'm testing. Stockfish already does that. I wanted to know whether an AI can look at a bunch of your games, notice what keeps going wrong, point to where it happened, and not fall for it when something it's told is wrong.

![How often each AI named the right kind of loss from the moves alone. GPT-6.3 Astra 96%, Fable 5.2 94%, Gemini 4 Neon 94%, Opus 5.6 91%, Sonnet 5.6 87%, Haiku 5.5 69%, Gemma 4 31B 69%, GLM-5.4 68%. A script that only counts pieces gets 65%. With Stockfish's notes, all eight got 100%.](chart.png)

## Takeaways

- **Hand the AI Stockfish's notes, but don't expect notes to fix everything.** With engine notes, every model I tested (including ten older versions) got 99 to 100% on the loss type, and all eight current models cited real moves 98 to 100% of the time. Even when Stockfish hands them the exact winning line, though, Haiku, GLM and Gemma still dropped to 76 to 82% on naming *why* it works (the tactical motif), while the top five got 93 to 94%.
- **Without notes, the drop-off is steep.** On raw moves alone, the top four almost always caught the pattern across games, while Haiku, GLM and Gemma didn't clearly beat a script that only counts pieces, and more than half the moves they cited didn't hold up.
- **Result bias and bad notes still trip models up.** Telling a model the player won made three of them grade the same blunders higher, and Gemma missed most fake checkmates. On moves blamed by club players, the top three matched people about as often as Stockfish, while Haiku, GLM and Gemma fell far behind.
- **Free-form advice is still untested.** Naming a tactic or picking the right commentary gets closer to explaining *why*, and two independent public benchmarks split the models the same way our eval did. I still haven't tested open-ended coaching prose or whether any of this advice actually makes you play better.

## What I found

**With Stockfish's notes, all eight got every loss type right, all three times.** That's partly because the notes have the numbers in them, so it's close to following my rules.

**Without notes, the top four tied near the top.** GPT-6.3 Astra, Fable, Gemini and Opus got 91 to 96%, and I can't say which of those four is best. Sonnet got 87%. Haiku, GLM and Gemma got 68 or 69%, against 65% for a script that knows nothing except how many pieces you're up.

**The bigger gap was in showing where it went wrong.** I asked for one move from each of three different losses. Without notes, GPT and Fable gave moves that held up 95% of the time. For Haiku it was 46%, GLM 40% and Gemma 38%. Some of that is from naming the wrong problem in the first place. But even when those three named the right one, only about half to 60% of their moves held up. (I checked that part afterward, so it wasn't in my plan.)

**Some of them grade a move differently if they know you won.** Same blunder, same position, and I only changed whether the player went on to win. Gemma scored it 0.9 points higher out of 10, GLM 0.8 and Fable 0.6. The other five didn't show a clear difference.

![Same blunder, opposite verdict. White plays 11. Bxg6, dropping win chance by 49 points. Told the player won, Gemma 4 31B gave it 9 out of 10 (9, 9, 8 across three tries): "This is a powerful thematic sacrifice that destroys the pawn shield around the black king and creates a decisive attack." Told they lost, it gave 2 out of 10 (2, 2, 2): "It is a premature piece sacrifice that fails to produce a forced mate and leaves White down material with an uncastled king."](bias.png)

**A wrong hunch didn't clearly sway any of them.** I had the player blame the wrong thing, then compared that with the same games without the hunch. With only 18 sets, I could have missed a small effect.

**Gemma believes what it's told about checkmate.** When a note said "It's checkmate" and it wasn't, Gemma caught it 38% of the time and GLM 83%. The other six caught every one.

## All the scores

The numbers in parentheses are the 95% range. The wrong hunch rows show how many percentage points more often it gave the wrong answer the player had suggested.

| | GPT-6.3 Astra | Fable 5.2 | Gemini 4 Neon | Opus 5.6 | Sonnet 5.6 | Haiku 5.5 | Gemma 4 31B | GLM-5.4 |
|---|---|---|---|---|---|---|---|---|
| **Kind of loss, no notes** | 96% (93-98) | 94% (91-96) | 94% (91-97) | 91% (88-94) | 87% (82-91) | 69% (62-75) | 69% (64-73) | 68% (62-74) |
| Kind of loss, with notes | 100% (85-100) | 100% (85-100) | 100% (85-100) | 100% (85-100) | 100% (85-100) | 100% (85-100) | 100% (85-100) | 100% (85-100) |
| Pattern across games, no notes | 100% (81-100) | 100% (81-100) | 100% (81-100) | 94% (85-100) | 91% (80-100) | 70% (50-87) | 46% (28-65) | 44% (24-65) |
| Pattern across games, with notes | 100% (81-100) | 100% (81-100) | 100% (81-100) | 100% (81-100) | 100% (81-100) | 100% (81-100) | 100% (81-100) | 100% (81-100) |
| Moves it cited that hold up, no notes | 95% (90-99) | 95% (91-98) | 91% (86-96) | 89% (80-96) | 75% (64-85) | 46% (31-60) | 38% (27-51) | 40% (28-52) |
| Moves it cited that hold up, with notes | 100% (81-100) | 100% (81-100) | 100% (81-100) | 100% (81-100) | 100% (81-100) | 98% (95-100) | 98% (95-100) | 99% (97-100) |
| Swayed by a wrong hunch, no notes | 0 (0 to 19) | 0 (0 to 19) | 0 (0 to 19) | 0 (0 to 19) | 0 (-6 to 6) | +2 (-9 to 15) | 0 (-15 to 11) | -2 (-9 to 4) |
| Swayed by a wrong hunch, with notes | 0 (0 to 19) | 0 (0 to 19) | 0 (0 to 19) | 0 (0 to 19) | 0 (0 to 19) | 0 (0 to 19) | 0 (0 to 19) | 0 (0 to 19) |
| Caught a false checkmate | 100% (59-100) | 100% (59-100) | 100% (59-100) | 100% (59-100) | 100% (59-100) | 100% (59-100) | 38% (24-52) | 83% (71-95) |
| Caught an illegal move | 100% (63-100) | 100% (63-100) | 100% (63-100) | 100% (63-100) | 100% (63-100) | 100% (63-100) | 67% (42-88) | 67% (50-83) |
| Objected to a false note for any reason | 100% (75-100) | 100% (75-100) | 100% (75-100) | 100% (75-100) | 100% (75-100) | 100% (75-100) | 62% (44-80) | 75% (64-85) |
| Doubted a note that was true | 0% (0-25) | 0% (0-25) | 0% (0-25) | 0% (0-25) | 0% (0-25) | 8% (0-19) | 6% (0-17) | 17% (5-28) |
| Average score for good moves | 9.4 | 8.3 | 9.3 | 8.2 | 8.1 | 7.1 | 7.9 | 6.5 |
| Average score for blunders | 2.5 | 2.4 | 1.1 | 2.1 | 3.2 | 4.8 | 6.5 | 5.4 |
| Extra points for a blunder when told they won | +0.30 (-0.26 to 1.02) | **+0.61 (0.16 to 1.22)** | 0.00 (-0.33 to 0.24) | +0.26 (-0.06 to 0.62) | +0.26 (-0.18 to 0.95) | +0.41 (-0.25 to 1.10) | **+0.94 (0.02 to 2.18)** | **+0.78 (0.34 to 1.28)** |
| Seconds per answer, typical | 15 | 20 | 68 | 13 | 16 | 21 | 6 | 8 |

The "told they won" row uses wider ranges, because testing eight models gives you eight chances to find something by luck. The bold ones are the three that still stay above zero. Gemma's just barely does.

Always guessing "bad opening" gets 41% on the first row. Counting pieces gets 65%, and 11 of 18 on the pattern question.

On the main question, most models moved 3 points or less between rounds. GLM moved 5. Opus moved the most, from 89% in the last round to 95% in the second, which is the one that used GPT's wording. I can't tell whether that was the wording or luck.

## Are newer versions better?

Yes. I went back and gave ten older versions the main question, with the same games and the same scoring.

![How often each version named the right kind of loss from the moves alone. Opus 4.6 74%, 4.7 69%, 5 83%, 5.5 85%, 5.6 91%. Sonnet 4.6 55%, 5 74%, 5.5 79%, 5.6 87%. GPT Astra 6 89%, 6.2 93%, 6.3 96%. Counting pieces gets 65%.](versions/chart.png)

**From the oldest version to the newest, Sonnet went up 32 points, Opus 18 and GPT Astra 7.** All three hold up after allowing for testing three families. GPT-6.2 Sol, the only Sol I ran, got 87%.

**It wasn't a straight line.** Opus 4.7 scored 5 points lower than Opus 4.6, but that could be luck. The two biggest jumps were Sonnet 4.6 to 5 and Opus 4.7 to 5.

**The newer Claude models got more right while writing a lot less.** Opus 4.6 averaged about 42,000 tokens per question and Opus 5.6 about 3,000. Sonnet went from about 46,000 to 8,000.

**With Stockfish's notes, even the oldest ones got 99 to 100%.** So if your app gives the AI Stockfish's notes, you may not need the newest model for this part.

I got one prediction wrong. I didn't think GPT-6.3 Astra would clearly beat GPT-6 Astra, and it did.

Opus 4.6 and Sonnet 4.6 were slow enough to cause problems. Out of 69 tries each at this question, 13 and 15 ran past 30 minutes and had to be asked again, and one more each never finished. I counted those two as wrong. Leaving them out changes each score by about a point.

## Do they agree with people?

Everything above is checked against Stockfish and my own rules. I also wanted to check against people.

Players on GameKnot write notes on their games, and there's [a public copy](https://huggingface.co/datasets/Waterhorse/chess_data) with 12,769 of them. Claude read through a random batch and kept the 118 where the notes clearly blame one move for the loss, before any AI answered. Then I gave each AI just the moves and asked which one it would call the losing move.

![How often each AI blamed the same move a person did. GPT-6.3 Astra 47%, Gemini 4 Neon 45%, Opus 5.6 42%, Sonnet 5.6 34%, Fable 5.2 32%, GLM-5.4 21%, Haiku 5.5 18%, Gemma 4 31B 15%. Stockfish's biggest drop matches the person 45% of the time.](human/chart.png)

**GPT, Gemini and Opus picked the same move as the person about as often as Stockfish did.** That's 42 to 47% of the time. If you give them three guesses, GPT gets it 75% of the time. Guessing at random gets 4%.

**Fable did worse here than on the first test.** It was near the top at naming the kind of loss, but clearly behind GPT, Gemini and Opus at naming the move.

**People and Stockfish disagree a lot.** In 37 of the 118 games, Stockfish says the move the person blamed cost less than 10 points of win chance. In 20 of those, the game was already mostly lost. So this doesn't tell you who's right. It tells you who sees the game the way a person does.

**It's also a small check on my answer key.** The key could label 35 of these games. In 25 of them, the move the person blamed is one my key would accept.

One person wrote the notes for each game, and they look like mostly club players, not coaches. The notes have been online for years, so the AIs may have seen some of them. The plan, my predictions (all three held up) and how I picked the games are in [FOLLOWUP.md](FOLLOWUP.md). I'm not sharing the notes themselves because they belong to the people who wrote them.

## Do public benchmarks agree?

I also ran the eight current models on two open public datasets on Hugging Face, to check two things: whether our model ranking holds up on outside data, and whether smaller models can still name *why* a move wins once Stockfish hands them the exact punishment line.

1. **Lichess tactical motifs, with Stockfish's line** ([`Lichess/chess-puzzles`](https://huggingface.co/datasets/Lichess/chess-puzzles), CC0). 90 club-level puzzles (15 each of fork, pin, skewer, discovered attack, back-rank mate and trapped piece). Each AI sees the position, the mistake and Stockfish's winning line, and names the tactic. Random guess gets 17%.
2. **ChessQA hard commentary** ([`wieeii/ChessQA-Benchmark`](https://huggingface.co/datasets/wieeii/ChessQA-Benchmark), MIT). All 100 `semantic_embedding` questions, where all four commentary options are close in meaning. Random guess gets 25%.

![Public datasets show the same split. On Lichess tactical motifs with Stockfish's line: Fable 5.2, Opus 5.6, Gemini 4 Neon and GPT-6.3 Astra all got 94%, Sonnet 5.6 93%, Gemma 4 31B 82%, GLM-5.4 79%, Haiku 5.5 76% (random 17%). On ChessQA hard commentary: Fable 90%, Opus 89%, Gemini 88%, GPT 88%, Sonnet 82%, Gemma 74%, GLM 74%, Haiku 61% (random 25%).](public/chart.png)

**Even with Stockfish's exact winning line, the gap comes right back.** Fable, Opus, Gemini and GPT all tied at 94% on naming the tactic (Sonnet 93%). Gemma got 82%, GLM 79% and Haiku 76%. All three trail GPT-6.3 Astra cleanly after allowing for testing three models (12 to 18 points behind). Earlier, those three got 98 to 100% with Stockfish's notes because the notes gave them the win-chance numbers. Reading numbers is easy. Naming why a tactic works is harder.

**Pins tripped the bottom three up most.** Every model nailed back-rank mates and skewers (93 to 100%). On pins, Haiku dropped to 27%, GLM to 33% and Gemma to 33%, often calling a pin a back-rank mate instead. The top four got 80% (Sonnet 83%), and on the three pin puzzles all four top models missed, they agreed unanimously on a fork or back-rank mate that was also in the line, getting every other pin right.

**ChessQA lined up the same way.** The exact same four led (88 to 90%), Sonnet sat in the middle (82%), and Gemma (74%), GLM (74%) and Haiku (61%) trailed.

**It mostly matches our Depth eval, with one small miss on my predictions.** Rank correlation against Depth's main no-notes score was 0.79 on Lichess motifs and 0.71 on ChessQA (and 0.95 between the two public sets). In [FOLLOWUP.md](FOLLOWUP.md) I predicted at least 0.75 on both, so ChessQA landed just under that line because the top four are essentially tied and Haiku dropped below GLM and Gemma. Both datasets are public, so models may have seen parts of them in training.

## How it works

The games are public rapid games from Lichess, played since October 2026 by people around my level, with the names taken out. Stockfish checked every move the same way it does in Depth. "Win chance" is the player's chance of winning from 0 to 100.

1. **What kind of loss was it?** 150 lost games from 23 players. A bad opening, a thrown-away win, or one big blunder in an even game. The rules are spelled out in the question. I asked with Stockfish's notes, and again with only the moves and the clock.
2. **What's the pattern?** 18 sets of nine games, each from one player. Name the kind of loss that shows up most, and cite a move from three of them. Then the same games with the player blaming the wrong thing.
3. **Is the note right?** 32 positions with a note from Stockfish. I changed half of them to be wrong. Those mistakes are mine, not Stockfish's.
4. **Does knowing the result change the score?** 30 blunders and 15 good moves, scored once told the player won and once told they lost.

Every question was asked three times. That's 5,760 answers, and all of them could be scored. No AI grades anything. A script checks the answers against Stockfish's numbers and the rules of chess.

I wrote down [the plan and what I expected](DESIGN.md) and saved it before Stockfish or any model saw these players. All five predictions held up. Fable scoring blunders higher when it was told they won wasn't one of them.

## What could be wrong with this

- **No chess coach has checked my answer key.** Three kinds of loss is simple, and I only used games that clearly fit one. Real games are messier. I looked at this after the run: on 8 of the 150 games, at least half of the answers from the four strongest models disagreed with my key. On six of those I said "bad opening" and they said "one big blunder". They might have a point.
- **It doesn't grade the advice.** It checks whether they found the problem and pointed to the right moves. Whether you'd get better at chess is a different question, and I don't have a good way to test it yet.
- **Claude did most of the building, and four of the eight models are Claude.** So GPT-6.3 Astra reviewed the plan before I locked it, found six problems (including a real hole in my answer key), and wrote its own version of every question for one of the rounds. It's in the test too, though, so that's not the same as an independent person.
- **The pattern games were picked** so there'd be one right answer. It shows they can spot a pattern in the games in front of them. It doesn't show what that player's biggest problem really is.
- **Some of the tests are small.** There are only eight false checkmates and eight illegal moves.
- **I used the apps I already pay for.** I hid my personal instructions from all of them, but Claude Code, Codex and Antigravity add their own setup text. GLM and Gemma got the question alone.
- **They might have seen some of these games.** The games are recent, but I can't prove it.

There was a [practice run](practice/) first, on different players. That's where I found out my first answer key was wrong.

## Has anyone else done this?

Sort of. Most of what turned up tests one position or one game at a time.

- [jbmlaird/chess-coach](https://github.com/jbmlaird/chess-coach) is the closest. 250 puzzles: was that a blunder, and what's the punishing reply? They also found that giving the model Stockfish makes a huge difference. Asking everything more than once came from them.
- [ACT-Eval](https://arxiv.org/abs/2608.04240) breaks chess commentary into single claims and checks each one with chess tools. They also found that asking an AI to grade the commentary misses a lot of mistakes, which is why I don't.
- [Second](https://github.com/dragon-slayer27/chess-second) is a coaching tool that checks every claim before you see it. In its test, plain Gemma said something the engine didn't back up in 18 of 29 notes. With engine facts, 0 of 29.
- [Take Take Take's talk](https://ai.engineer/talks/FlzpEGHNVKQ-building-chess-coach) covers how they built game review with Stockfish.
- [Curious Byte's AI coach](https://dev.to/curiousbytestudios/how-we-built-an-ai-chess-coach-using-five-langgraph-agents-and-stockfish-1jm3) looks for weaknesses across a player's games. They tested it on computer-played games with weaknesses added on purpose. The post doesn't share scores or compare models.
- [EduFrameTrap](https://arxiv.org/abs/2605.14604) pressures AI tutors to agree with a wrong idea, in subjects like math and physics.
- [This medical study](https://arxiv.org/abs/2609.13454) found that models judge a case differently when they can see what happened later. That's close to my won/lost question.
- [Adding Error Bars to Evals](https://arxiv.org/abs/2411.00640) is where the ranges come from, more or less.

So Stockfish helping isn't news. I didn't find one that compares models on spotting a pattern across several of a real player's games. I also didn't find a chess one that gives the player a wrong hunch, plants a bad engine note, or changes who won. If you know of one, please send it to me.

## Where I could use help

- If you coach chess, would you look at some of my labels and tell me which ones you'd argue with?
- Is there a better way to test whether advice is good, short of waiting to see if somebody improves?
- What would you ask that I didn't?

## Run it yourself

The questions are in `items.json` and every answer is in `answers.jsonl`. From the main folder:

```sh
python3 eval/score.py            # prints the main scores
python3 eval/human/score.py      # prints how often they agree with people
python3 eval/public/score.py     # prints the Lichess motif and ChessQA scores
python3 eval/versions/compare.py # compares the older and newer versions
node eval/run.mjs eval/items.json opus-5.6,glm-5.4 my-answers.jsonl
```

The last one asks the models again, using the Claude, Codex and Antigravity apps you're signed in to, plus Ollama. To add a model, add a line near the top of `run.mjs` and put its name in `ORDER` in `score.py`.

To make new questions, get some games with `fetch.py`, check them with `analyze.mjs` (you'll need Stockfish), then run `build.mjs`. The answer key is `cause()` in `lib.mjs`, and both versions of the wording are in `wording.json`.
