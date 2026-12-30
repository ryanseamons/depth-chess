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
