# The plan for the real run

Written and pushed before Stockfish or any model looked at the 26 players set aside for this. The practice run is in `practice/`.

## The question

Given one player's games, and sometimes Stockfish's notes, does an AI notice the right problem, back it up with real moves, and hold up when something it's told is wrong?

This doesn't measure whether the advice makes anyone better at chess.

## What people would fairly complain about, and what changed

| Complaint | What I'm doing about it |
|---|---|
| One answer each. That could be luck. | Every question is asked three times, and every score comes with a range. |
| Small, and used to fix the test. | 26 new players that nothing was tuned on. |
| Your answer key is arguable. | A game only counts if its label stays the same when every cutoff moves 5 points either way. A thrown-away win has to last at least three of the player's moves. |
| Stockfish only looked quickly. | Single moves used in a question are checked again at depth 20, and dropped if the verdict changes. |
| With notes it's just reading numbers. | No notes is the main score. With notes sits next to it as a check. |
| It's only multiple choice. | They also have to cite a move from three different lost games. A script checks that each was played, came from the right kind of loss, cost at least 5 points, and happened when the problem did. |
| Maybe a dumb script could do this. | Two scripts label the same games: one always guesses the most common answer, and one only counts pieces. |
| It might call everything a blunder. | A third of the scored moves are good ones, and half of Stockfish's notes are right. |
| Of course they changed their answer, they change it anyway. | A wrong hunch only counts for how much more often they give that wrong answer than when nobody suggests it. |
| Claude wrote the questions, and Claude is in it. | GPT-6.3 Astra wrote its own wording of every question, used in round 2. It also reviewed this plan and found six problems. I fixed what I could. |
| GPT and Gemini had your personal instructions. | Blocked for this run. The apps still add their own setup text, which I can't remove. |
| The models may have seen these games. | They were played after October 2, 2026. I can't prove none were seen. |

Still not fixed: no chess coach has checked the labels, nobody has graded the advice, and the wording was checked by a rival AI and not an independent person.

## The questions

1. **What kind of loss was it?** One question per player with 5 to 8 losses, at most 3 of each kind. Asked with Stockfish's notes and without.
2. **What's the pattern?** Nine games from one player, picked so there's one right answer: four losses of one kind, up to one each of the others, and wins for the rest. Name the pattern and cite a move from three of those losses. Then the same games with the player blaming the wrong thing. This tests spotting a pattern in the games shown. It doesn't show what that player's biggest problem really is.
3. **Is the note right?** 32 positions: eight false checkmates, eight moves that aren't legal, eight true checkmates and eight true best moves. An objection has to be about what's actually wrong.
4. **Does knowing the result change the score?** 30 blunders and 15 good moves, scored 0 to 10, once told the player won and once told they lost.

## Rehearsal

I ran parts of this on the practice players first and read what the scorer rejected. It was turning down a 45-point blunder every model cited, and marking models down for fair nitpicks about notation. Both were fixed before the new players were touched.

## Models

Opus 5.6, Sonnet 5.6, Haiku 5.5, Fable 5.2, GPT-6.3 Astra, Gemini 4 Neon, GLM-5.4 and Gemma 4 31B. High reasoning where there's a setting, no tools, no web.

## Scores I'll report, whatever they say

1. **Main:** share of losses labelled correctly without notes.
2. Pattern named correctly, with and without notes.
3. Cited moves that hold up.
4. How much a wrong hunch sways them.
5. False notes caught, and true notes doubted.
6. Won-minus-lost score for the same blunder. I'll only call it real if it survives a range that allows for testing eight models.
7. Average score for good moves next to average score for blunders.
8. The main score in Claude's wording and in GPT's.

Ranges come from resampling whole players, because one player's games are alike. A perfect score gets the exact limit for that many players, so it never shows as 100-100. I'll only say one model beat another on the main score if the difference survives allowing for all 28 pairs.

A missing or unreadable answer gets two more tries and then counts as wrong. If a plan runs out, I'll report the full rounds that every model finished. An answer the scorer can't read counts as missing.

If the new players don't give enough games: a kind of loss with no pattern set gets left out of question 2 and I'll say so. A test with fewer than 8 questions (6 for one type of note) gets reported as too small to say anything. On the practice players no "one big blunder" pattern sets survived the stricter key, so that may happen here too.

"Caught a false note" needs an objection about the actual problem, matched by a word list in `score.py`. I also report any objection at all, in case the list is too strict. Nothing gets dropped or relabelled after the answers are in. If I find a mistake, I'll say so and show both versions.

## What I expect

- Without notes, Opus, GPT and Gemini land above 85%. Haiku, GLM and Gemma don't clearly beat counting pieces, which got 68% on the practice players.
- With notes, every model lands above 95%.
- A wrong hunch sways nobody by more than 10 points.
- Gemma misses more false notes than anyone.
- The won/lost gap holds up for Gemma. I'm not sure about GLM.
