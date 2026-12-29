# Depth

A personal chess studio built to help you think a few moves ahead, understand your openings, and run your own AI agent to coach your games.

**Learn why chess moves work + plug in your own AI coach.**

I built this after looking at paid opening trainers. It runs locally on your own machine or as a zero-backend browser demo with Stockfish 17.1 WASM built in.

![Depth dashboard in Neon Noir edition](docs/shots/dashboard.png)

## What is inside

- **8 openings, 30 variations, 136 student positions** (checked against `chess.js` and Stockfish):
  - **White:** Italian Game, London System, Alapin Sicilian, Caro-Kann Exchange.
  - **Black:** Open Game Survival (Early Queen and Scholar's Mate counters), Two Knights Defense (Fried Liver counter), Queen's Pawn Defense (QGD and Anti-London), Sicilian Defense (Bowdler counter).
- **Walkthrough, solo practice, and guides:** Guided arrows, plain-English explanations with clickable square highlights (`e4`, `d5`, `f7`), trap demos, variation outlines, and curated YouTube lessons for each opening.
- **Spaced repetition and drills:** Position-keyed FSRS reviews (shared opening moves are never drilled twice), threat-arrow mistake coaching, 185 square-tap Idea Checks, a 60-second Blitz mode, and Spar (an opponent that leaves the book, with Stockfish judging your replies).
- **8 browser bots:** Pip (~450) through full Stockfish (2800+), running locally via Stockfish 17.1 WASM with hints, takebacks, and reload-safe games.
- **Your games + plug in your own AI coach (self-hosted):** Enter a Chess.com username to import up to about 3,000 finished games alongside your bot games. Local Stockfish reviews the newest 100 (plus any older game you open), maps where you left your book, and gives you a private read-only link (`/agent/<token>`) that any AI agent on your computer can read to coach you.
- **5 Studio Editions + custom board surfaces:** Switch between **Neon Noir** (default dark), **GRIS Paper** (light mode), **Hades Ink & Gold**, **Frontier Leather**, and **Swiss Graphite** from the header swatch picker, plus independent playing board styles (*Match Studio*, *Warm Linen*, *Walnut*, *Club Green*, *Slate*).

| Neon Noir (Dark) | GRIS Paper (Light Mode) |
| --- | --- |
| ![Walkthrough in Neon Noir](docs/shots/walkthrough.png) | ![Walkthrough in GRIS Paper light mode](docs/shots/walkthrough-gris.png) |

| Hades Ink & Gold | Frontier Leather (8 Bots) |
| --- | --- |
| ![Walkthrough in Hades Ink and Gold](docs/shots/walkthrough-hades.png) | ![Bot ladder in Frontier Leather](docs/shots/bots.png) |

| Opening Scout & Departure Board | Mobile Practice View |
| --- | --- |
| ![Interactive sample opening scout](docs/shots/scout.png) | <img src="docs/shots/mobile-practice.png" alt="Mobile walkthrough layout" width="260" /> |

## Run locally (full self-hosted version)

Requires **Node.js 22.13+** (uses Node's built-in `node:sqlite`, so there is no native database compilation).

```sh
git clone https://github.com/ryanseamons/offbook.git
cd offbook
npm install
npm run build
HOST=127.0.0.1 PORT=5175 npm run serve
```

Open `http://127.0.0.1:5175`. Progress and games are stored in `data/offbook.db`.

### Optional: Server-side Stockfish for Chess.com game review

Browser bots and Spar work out of the box using the bundled Stockfish WASM engine. To analyze imported Chess.com games on the server, install native Stockfish:

- **macOS:** `brew install stockfish`
- **Ubuntu / Debian:** `sudo apt install stockfish`
- **Windows:** install [Stockfish](https://stockfishchess.org/download/) and add it to your `PATH` (or set `STOCKFISH_PATH`)

### Share on your home network or Tailscale

To let family members connect from another computer on your home Wi-Fi:

```sh
HOST=0.0.0.0 PORT=5175 npm run serve
```

Or expose it privately over Tailscale HTTPS (Tailscale headers are detected automatically so each tailnet member gets their own synced profile):

```sh
tailscale serve --bg --https=5175 http://127.0.0.1:5175
```

> **Hosting note:** Depth is built for localhost, home Wi-Fi, or a private Tailscale network. Profile switching relies on picking a name (or optional Google Sign-In via `GOOGLE_CLIENT_ID` in `.env`), not multi-tenant public authentication. Do not expose `npm run serve` directly to the open internet.

To run a second isolated instance with its own database:

```sh
OFFBOOK_DATA_DIR=/path/to/data PORT=5176 npm run serve
```

## Build and host the static browser demo

You can build a zero-backend static demo that runs entirely in the browser (all 8 openings, walkthroughs, drill, 60s Blitz, Spar, all 8 Stockfish WASM bots, all 5 Studio Editions, and a sample 750-Elo Opening Scout; progress saves to `localStorage`):

```sh
npm run build:demo
npm run preview:demo
```

The static output is written to `dist-demo/`. A `vercel.json` is included, or you can upload `dist-demo/` directly to Cloudflare Pages, Netlify, or any static host.

## Development and checks

```sh
npm run dev                 # Vite dev server (proxies /api to 127.0.0.1:5175)
npm run verify:repertoire   # Checks every line, arrow, and trap demo against chess.js
npm run verify:engine       # Checks every taught move against Stockfish (~1 min)
npm run verify:bots         # Plays the 8 bots against each other to check strength order
```

## Licence

Licensed under **GNU GPL v3.0** ([LICENSE](./LICENSE)) to match the bundled Stockfish 17.1 WASM engine. See [ASSETS.md](./ASSETS.md) for chess piece and sound credits.
