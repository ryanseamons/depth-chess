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

# Third follow-up: public benchmarks and explaining *why*

Two open questions from the first run:
1. With Stockfish's notes, every model got 98 to 100% on naming the loss type and citing moves, partly because the notes gave them the win-chance numbers. If Stockfish hands them the winning move and punishment line instead, can every model name *why* it works?
2. Does our model ranking match independent public chess datasets?

I wrote and saved this plan, the questions (`eval/public/items.json`) and the scorer (`eval/public/score.py`) before any model saw a single question.

**Two public datasets (both openly licensed):**
1. **Lichess tactical motifs, with Stockfish's line** ([`Lichess/chess-puzzles`](https://huggingface.co/datasets/Lichess/chess-puzzles), CC0-1.0). 90 club-level puzzles (rating 900 to 1700, popularity at least 92, at least 1,500 plays): 15 each of six non-overlapping motifs (`fork`, `pin`, `skewer`, `discovered_attack`, `back_rank_mate`, `trapped_piece`), excluding puzzles tagged with another overlapping tactical motif. Each model gets the position before and after the mistake plus Stockfish's winning punishment line in SAN, and picks the single motif that explains why the line wins. Round 2 uses a second wording and shuffled menu order. Random guess gets 17%.
2. **ChessQA hard commentary** ([`wieeii/ChessQA-Benchmark`](https://huggingface.co/datasets/wieeii/ChessQA-Benchmark), MIT, `arXiv:2510.23948`). All 100 questions from the `semantic_embedding` split (the hardest distractor set, where all four commentary options are close in embedding space). Random guess gets 25%.

**Models and rounds:** The eight current models from the first run, asked twice each (380 answers per model), high reasoning where available, no tools, no web.

**Scores I'll report:** Accuracy with 95% bootstrap ranges on each test, per-motif accuracy, and Spearman rank correlation against Depth's main no-notes score.

**What I expect**
- Even with Stockfish's exact punishment line handed to them, Haiku, GLM and Gemma will drop well below the 98 to 100% they got when reading win-chance numbers, and will clearly trail GPT-6.3 Astra on naming the motif.
- The model ranking on both public datasets will line up with our Depth eval (Spearman rank correlation at least 0.75 with Depth's main no-notes score).
- On ChessQA hard commentary, every model will beat the 25% random baseline, and the strongest models will land above 75%.

**What could be wrong:** Both datasets are public on Hugging Face, so models may have seen parts of ChessQA or Lichess puzzles during training. Picking a motif from six options is still easier than writing a free-form explanation from scratch, so a model that passes here can still make factual mistakes in open-ended coaching prose.
