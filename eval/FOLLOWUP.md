# Follow-up: are newer versions better at this?

I wrote this after seeing the first results and before any of these older models answered a question.

**Models:** Opus 4.6, 4.7, 5 and 5.5. Sonnet 4.6, 5 and 5.5. GPT-6 Astra, GPT-6.2 Astra and GPT-6.2 Sol. They get compared with Opus 5.6, Sonnet 5.6 and GPT-6.3 Astra from the first run.

**Questions and scoring:** The same 240 questions, three rounds, the same wording and the same scoring as [the plan](DESIGN.md). The only change to the scoring file is the list of model names.

**Main comparison:** The kind of loss with no notes, oldest version against newest version in each family. That's three comparisons (Opus, Sonnet, Astra), so each gets a range that allows for three.

**What I expect**
- Opus 5.6 clearly beats Opus 4.6.
- Sonnet 5.6 clearly beats Sonnet 4.6.
- GPT-6.3 Astra doesn't clearly beat GPT-6 Astra, because it's already near the top.
- With Stockfish's notes, every version lands above 95%.

**What's different this time:** The newest versions answered a day earlier. These run more at once and across a few of my accounts, so I won't compare speed. "High" thinking may not mean the same amount of thinking in every version.

## Changed partway through, before I looked at any scores

- **Fewer questions.** The older versions write so much that the full set would have taken most of the day. So they only answer the main question (the kind of loss with no notes) and the same one with notes, still three rounds. I dropped the pattern, hunch, bad note and won/lost questions for them.
- **A longer time limit.** Opus 4.6, Sonnet 4.6 and Sonnet 5 sometimes ran past my 10-minute limit and had to start over. That's not fair, because only their shorter answers would count. The limit is now 30 minutes, and I redid every answer that had hit the old one.
- **Still too slow for some.** 28 questions ran past 30 minutes and were asked again, and two never finished after three tries. Those two count as wrong. (I added this line after the run.)
- **The second follow-up below** only uses the eight models from the first run.

# Second follow-up: do they agree with a person?

Everything so far is checked against Stockfish and my own rules. This part checks against people.

[GameKnot](https://gameknot.com) players write notes on their games, and [a public copy](https://huggingface.co/datasets/Waterhorse/chess_data) has 12,769 of them. I wrote this before any model saw these games and before I looked at what Stockfish says about them.

**Picking the games:** A script found 490 lost games (loser rated 900 to 1700) where exactly one of the loser's moves has a note with words like "losing move", "fatal mistake" or "turning point". I took 240 at random, and Claude read the notes and kept the 118 that clearly blame that move. It dropped hedges and notes that say the game was already lost.

**The question:** Here's the game. Which move would you call the losing move? Give three picks in order. No Stockfish notes. Each of the 18 models gets asked twice.

**Main score:** How often the top pick is the exact move the person named. I'll also show how often any of the three picks is, and how often the top pick is Stockfish's biggest drop.

**Things to beat:** Stockfish's biggest drop, the move that lost the most pieces, and a random guess.

**What I expect**
- The strongest models match the person about as often as Stockfish does.
- Nobody goes above 75%, because people disagree about this too.
- Haiku, GLM and Gemma are clearly below GPT-6.3 Astra.

**What could be wrong:** It's one person's opinion per game, and they aren't always right. These games have been online for years, so a model may have seen the notes. Each game was picked because the note was clear, so real games will be harder. The notes belong to the people who wrote them, so I'm only sharing the moves and which one they named.
