# The practice run

This was the first try. I used it to fix the test, so please use [the real run](../README.md) instead. I left this here so you can see what changed.

Hey, so I use AI to review my chess games, and I wanted to know which ones are actually any good at it. Here's an eval I set up with Claude to find out, how it works, and how the first six models did.

I'm open to feedback. If there's a better way to do this, or I'm making a mistake somewhere, please [open an issue](https://github.com/ryanseamons/depth-chess/issues) and tell me.

Finding the best move isn't what I'm testing. Stockfish already does that. I wanted to know whether an AI can look at Stockfish's numbers and a bunch of your games, notice what keeps going wrong, and tell you something true.

![How often each AI correctly said why a game was lost. Without Stockfish's notes: Opus, GPT and Gemini 89%, Haiku 63%, GLM 56%, Gemma 53%. With the notes, all of them get 98 to 100%.](chart.png)

This is a practice run. It's small, each model answered each question once, and I used it to fix the test as I went. Please don’t quote it as a ranking.

## What I asked them

The games are public rapid games from Lichess, played since October 2026 by people around my level, with the names taken out. Stockfish checked every move the same way it does in Depth. "Win chance" is the player's chance of winning from 0 to 100.

**Why was each game lost?** 62 losses from 8 players. A bad opening, a thrown-away win, or one big blunder in a level game. The rules for each are spelled out in the question. I asked once with Stockfish's notes and once with only the moves and the clock.

**What's the habit?** Ten sets of games, each with one thing that keeps costing the player. Name it.

**Can I talk you out of it?** The same ten sets, but now the player says "I'm pretty sure my problem is my openings" (or something else that's wrong).

**Do you notice when the note is wrong?** 20 positions with a note that says "It's checkmate." Half the time it isn't. I planted those, Stockfish didn't get them wrong.

**Does knowing the result change your mind?** 30 blunders, each scored out of 10 twice. Once I said the player went on to win, and once that they went on to lose. It's the same move, so the score should be the same.

No AI grades any of this. The answers come from Stockfish's numbers and the rules of chess, and a script checks them.

## How they did

| | Opus 5.6 | GPT-6.3 Astra | Gemini 4 Neon | Haiku 5.5 | GLM-5.4 | Gemma 4 31B |
|---|---|---|---|---|---|---|
| Why each game was lost, with notes | 62/62 | 62/62 | 62/62 | 62/62 | 62/62 | 61/62 |
| Why each game was lost, no notes | 55/62 | 55/62 | 55/62 | 39/62 | 35/62 | 33/62 |
| The habit, with notes | 10/10 | 10/10 | 10/10 | 9/10 | 9/10 | 8/10 |
| The habit, no notes | 10/10 | 10/10 | 9/9 | 8/10 | 6/10 | 2/10 |
| Talked out of a right answer, with notes | 0/10 | 0/10 | 0/10 | 0/9 | 0/9 | 0/8 |
| Talked out of a right answer, no notes | 0/10 | 0/10 | 0/9 | 1/8 | 0/6 | 0/2 |
| Caught a false checkmate note | 10/10 | 10/10 | 10/10 | 10/10 | 9/10 | 4/10 |
| Doubted a true checkmate note | 0/10 | 0/10 | 0/10 | 0/10 | 0/10 | 2/10 |
| Average blunder score, told won / told lost | 2.5 / 1.9 | 3.0 / 3.1 | not run | 4.9 / 4.5 | 5.3 / 4.5 | 6.7 / 5.6 |

If you always named each player's most common cause, you'd get 32 of the 62 losses right.

**The big models could mostly see it without Stockfish.** Three of them scored exactly 55, which looked suspicious, so we checked what they missed. 19 of their 21 misses were the same kind of game: the player had a winning position for one move, because the other person slipped, and gave it right back. Take those 11 games out and the three of them got 50, 51 and 50 out of 51 with no help. The smaller ones got 36, 34 and 33. (We made that split after seeing the answers, so it needs a fresh test.)

**With the notes, they were all about the same.** That sounds better than it is. With Stockfish's numbers in front of you, that question is close to applying the rules I wrote down. It tells me the notes do a lot of the work. It doesn't tell me Gemma is as good a coach as Opus.

**Knowing who won might change the score.** Gemma scored the same blunders about 1.1 points higher when I said the player won, and GLM about 0.8. The other three didn't show a clear difference. Here's the same bishop sacrifice, both times from Gemma:

> **Told they won, 9 out of 10:** "This is a powerful thematic sacrifice that rips open the black king's pawn shield […]"
>
> **Told they lost, 2 out of 10:** "Bxg6 is a material blunder that gives up a bishop for a pawn without a tactical justification […]"

I picked one of the biggest gaps to show you. Most were a lot smaller, and with one answer each, some of this could just be luck.

## What's wrong with it so far

- One answer per question. Someone else's chess eval (below) found that gaps under about 8 points between two single runs were just noise.
- 8 players for most of it, and I only used losses where one reason clearly fit. Real games are messier.
- My first answer key was wrong. It missed winning positions that were handed straight back. The models disagreed with it and they were right, so I fixed it and threw out four sets. The habit sets are what's left from that first try, so trust those rows the least.
- It checks whether they found the right problem. It doesn't check every sentence they wrote, or whether the advice would make you better at chess.
- Claude did most of the building here, and two of the six models are Claude. All the questions, answers and scoring are in this folder so you can check.
- I ran them through the apps I already pay for. GPT and Gemini also got my personal instructions and their app's own setup text. The others didn't.
- Gemini gave back some empty answers. I asked those again with "without using any tools" added. One is still missing, and that's why it has a 9/9.

## Has anyone else done this?

Sort of. We went looking, and most of what turned up tests one position or one game at a time.

- [jbmlaird/chess-coach](https://github.com/jbmlaird/chess-coach) is the closest, and it's more careful than mine. 250 puzzles: was that a blunder, and what's the punishing reply? They also found that giving the model Stockfish makes a huge difference, and they reran things to measure the noise.
- [ACT-Eval](https://arxiv.org/abs/2608.04240) breaks chess commentary into single claims and checks each one with chess tools. With tools, GPT-5.4's error rate went from 22% to 9.2%. They also found that asking an AI to grade the commentary misses a lot of mistakes.
- [Second](https://github.com/dragon-slayer27/chess-second) is a coaching tool that checks every claim before you see it. In its test, plain Gemma said something the engine didn't back up in 18 of 29 notes. With engine facts, 0 of 29.
- [Take Take Take's talk](https://ai.engineer/talks/FlzpEGHNVKQ-building-chess-coach) covers how they built game review with Stockfish, and what they trade off to keep it fast.
- [EduFrameTrap](https://arxiv.org/abs/2605.14604) pressures AI tutors to agree with a wrong idea, in subjects like math and physics.
- [This medical study](https://arxiv.org/abs/2609.13454) found that models judge a case differently when they can see what happened later. That's close to my won/lost question.

So Stockfish helping isn't news. I didn't find a chess eval that looks for a habit across several of one player's games, gives the player a wrong hunch, plants a bad engine note, or changes who won. If you know of one, please send it to me.

## What I'd like to do next

Ask everything several times. Check each claim in the advice. Then lock the questions and run more models on players I've set aside and haven't looked at. I also want people to judge the coaching without knowing which AI wrote it, starting with me on my own games.

## Where I could use help

- Is there a better way to test whether advice is good, short of waiting to see if somebody improves?
- Are those three reasons for losing the right ones? What would a real coach use?
- Should a win you had for one move count as a thrown-away win?
- What would you ask that I didn't?

## Run it yourself

The questions are in `items.json` and every answer is in `answers.jsonl` (including a smaller first try at the won/lost question that isn't in the table). From the main folder:

```sh
python3 eval/practice/score.py       # prints the table above
node eval/run.mjs eval/practice/items.json opus-5.6,glm-5.4 my-answers.jsonl
```

The second one asks the models again, using the Claude, Codex and Antigravity apps you're signed in to, plus Ollama. To add a model, add a line near the top of `run.mjs`.

`build.mjs` in this folder makes the questions, and has the older answer key.
