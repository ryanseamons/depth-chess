# Offbook

A chess opening trainer built for 600–800 Elo players who want to understand *why* opening moves work instead of memorizing lines blind.

## What’s inside

- **8 openings, 30 variations, 135 unique student positions** (4 White: Italian Game, London System, Alapin Sicilian, Caro-Kann Exchange; 4 Black: Open Game Survival [Early Queen & Scholar’s Mate], Two Knights Defense [Fried Liver counter], Queen’s Pawn Defense [QGD & Anti-London], Sicilian Defense [Bowdler punishment]). Every move, alternative, arrow, and trap demo is verified against `chess.js`.
- **Visual Variation Outline** — Shared opening trunk with branches where the opponent chooses, plain-English **Why?** + **Watch out!** notes, clickable square highlights (`f7`, `c4`, `Na5`) that pulse on the board, 120ms hover board previews, and heat-colored connectors.
- **4 Learning Loops on one locked board**:
  - **Learn**: Guided arrows + live **Trap Consequence Demos** → unaided memory replay → **“What now?” Middlegame Plan** quiz.
  - **Drill**: Position-keyed FSRS spaced repetition (no duplicate trunk drills), threat-arrow mistake coaching, zero-penalty nudges on sound non-book moves, and **Idea Checks** (~1 in 4 reps asks you to tap the square being attacked/defended).
  - **60s Blitz**: Rapid-fire combo recall with a thermal glow climbing around the board at 3, 6, 10, and 15 in a row.
  - **Spar**: Weighted 700-Elo opponent with hidden line names, **“Which line is this?”** branch identification, and off-book play-on.
- **Chess.com Scout** — Enter any public Chess.com username (no password) or try the built-in 750-Elo sample profile to see W/D/L by opening, your #1 opening leak, and the exact board position where you left book.

## Run locally (with SQLite database + Tailscale sync)

```sh
npm install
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

## Checks

```sh
npm run verify:repertoire
npm run build
```

See [ASSETS.md](./ASSETS.md) for sound and piece licences.
