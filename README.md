# Offbook

A chess opening trainer built for 600–800 Elo players who want to understand *why* opening moves work instead of memorizing lines blind.

## What’s inside

- **8 openings, 30 variations, about 135 student positions** (4 White: Italian Game, London System, Alapin Sicilian, Caro-Kann Exchange; 4 Black: Open Game Survival [Early Queen & Scholar’s Mate], Two Knights Defense [Fried Liver counter], Queen’s Pawn Defense [QGD & Anti-London], Sicilian Defense [Bowdler punishment]). Every move, alternative, arrow, and trap demo is verified against `chess.js`.
- **Visual Variation Outline** — Shared opening trunk with branches where the opponent chooses, plain-English **Why?** + **Watch out!** notes, clickable square highlights (`f7`, `c4`, `Na5`) that pulse on the board, 120ms hover board previews, and heat-colored connectors.
- **4 Learning Loops on one locked board**:
  - **Learn**: Guided arrows + live **Trap Consequence Demos** → unaided memory replay → **“What now?” Middlegame Plan** quiz.
  - **Drill**: Position-keyed FSRS spaced repetition (no duplicate trunk drills), threat-arrow mistake coaching, zero-penalty nudges on sound non-book moves, and **Idea Checks** (~1 in 4 reps asks you to tap the square being attacked/defended).
  - **60s Blitz**: Rapid-fire combo recall with a thermal glow climbing around the board at 3, 6, 10, and 15 in a row.
  - **Spar**: A casual opponent who sometimes leaves the book, with hidden line names, **“Which line is this?”** checks, and Stockfish judging your moves once the book ends.
- **Play** — Eight bots, from Pip (level 1) to full Stockfish, each with their own openings and habits. Hints, takebacks, and games that survive a reload.
- **Your games** — Enter a Chess.com username and every finished game comes in, along with bot games and pasted ones. Stockfish checks the newest 100 (and any other you open) and shows where your winning chances moved, where you left your book, and which mistakes repeat.
- **AI coach** — A private read-only link that a player’s own AI agent can read to assess their chess. See `server/chess/agent.mjs`.
- **Saving** — Always on. Progress is kept in the browser and merged with the server, so an offline device or an old tab can’t erase anything.

## Run locally (with SQLite database + Tailscale sync)

```sh
npm install
brew install stockfish      # for game analysis; everything else works without it
npm run build
HOST=127.0.0.1 PORT=5175 npm run serve
```

Open `http://127.0.0.1:5175`, or expose it over Tailscale HTTPS so anyone on your tailnet gets automatic Tailscale identity + synced SQLite profiles (`data/offbook.db`):

```sh
/Applications/Tailscale.app/Contents/MacOS/Tailscale serve --bg --https=5175 http://127.0.0.1:5175
```

### Optional: Enable Google Sign-In

Create `.env` in this folder with a Google OAuth Web Client ID whose Authorized JavaScript Origins include `https://<your-host>.ts.net:5175`:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
```

Restart `npm run serve` and the **Sign in with Google** button appears automatically in the Player Profiles modal.

### A second copy with its own players

Run the same server with its own data folder: `OFFBOOK_DATA_DIR=/path/to/data PORT=5176 npm run serve`.

## Checks

```sh
npm run verify:repertoire   # every line is legal and complete
npm run verify:engine       # Stockfish agrees with every move we teach (about a minute)
npm run verify:bots         # each bot beats the one below it (a few minutes)
npm run build               # also updates the running site, which serves dist/
```

See [ASSETS.md](./ASSETS.md) for sound and piece licences.
