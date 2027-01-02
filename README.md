<div align="center">

<h1><img src="docs/media/key.webp" alt="Depth. Learn why chess moves work, and plug in your own AI coach." /></h1>

[Set it up](#set-it-up) · [What you need](#what-you-need) · [Real coaching chats](docs/coaching.md) · [AI coach eval](eval/README.md) · [Ideas welcome](#ideas-welcome)

<a href="docs/media/trailer.mp4"><picture><source media="(max-width: 600px)" srcset="docs/media/trailer-phone.webp" /><img src="docs/media/trailer.webp" alt="A 24 second 3D trailer showing Paul Morphy's 1858 Opera Game finale (16. Qb8+!! Nxb8 17. Rd8#). A golden light beam stops at the knight blocking checkmate, your AI coach suggests sacrificing the Queen, the d-file opens, and the Rook delivers checkmate before craning overhead into Depth." /></picture></a>

<sub>Morphy’s 1858 Opera Game finale, coached by AI. <a href="docs/media/trailer.mp4">Watch it with sound.</a></sub>

</div>

You already pay for AI. Let it coach your chess. Depth gives you a local board to explore your games, practice openings, and play built-in bots—and one button hands a read-only copy of your game history to your own AI (via a private local link for Claude Code, Codex, or Gemini CLI, or a one-click file download for ChatGPT, Claude, or Gemini on the web/phone). Your games stay on your computer until you share them with your AI. Free and open source.

## See the move that lost it

<picture><source media="(max-width: 600px)" srcset="docs/media/game-phone.webp" /><img src="docs/media/game.webp" alt="Stepping through a real game in Depth. On move 11 the winning chance drops from 88% to 11%, and an arrow shows the queen trade that would have kept it." /></picture>

I was at 88%. All I had to do was trade queens. I moved mine one square over. 11%.

Bring in games from your chess app (via Chess.com username or pasted PGN from anywhere) or play the built-in bots, and local Stockfish finds the moves that cost you.

## Ask your own AI why

<picture><source media="(max-width: 600px)" srcset="docs/media/five-phone.webp" /><img src="docs/media/five.webp" alt="Five boards from Ryan's real games, stacked. His winning chances after 10 moves were 4%, 36%, 26%, 6% and 2%." /></picture>

> **Me:** Man ... more tough games. Some that felt really, really strong opponent-wise. Thoughts?
>
> **Coach:** Some of them did play well, but **your Black openings made it easy for them**. […] your winning chances after 10 moves in those games were 4%, 36%, 26%, 6% and 2%. It’s easier to look strong from there.

One button hands your games to Claude, Codex, Gemini or whatever you already use. Ask it anything. Argue with it. [More of my real chats are here.](docs/coaching.md)

Not sure which one to use? I [tested eight of them](eval/README.md). I’d love feedback on how I’m doing it.

## Then go fix it

<picture><source media="(max-width: 600px)" srcset="docs/media/learn-phone.webp" /><img src="docs/media/learn.webp" alt="Learning the Italian Game in Depth. An arrow shows each move and a sentence explains it." /></picture>

8 openings and 30 variations, and it tells you why for every move. The ones you’ve learned come back right around when you’d forget them.

## Play somebody beatable

<picture><source media="(max-width: 600px)" srcset="docs/media/bots-phone.webp" /><img src="docs/media/bots.webp" alt="Picking Queenie from the eight bots and starting a game against her." /></picture>

Eight bots. Pip just learned how the pieces move. Queenie brings the queen out right away. Gus takes everything he sees. The last one is Stockfish, who isn’t there to make you feel good.

## Pick a look

<img src="docs/media/looks.webp" alt="One chessboard split into the five looks: Neon Noir, GRIS Paper, Hades Ink and Gold, Frontier Leather and Swiss Graphite." />

There are five. This was not necessary.

## Reviews

(Of me, by my coach. These are real.)

> “You’ve played ...Nxd4 five times and lost all five.”

> “It’s easier to look strong from there.”

> “That’s a good one, and you earned it.”

## Set it up

If you use Claude Code, Codex, Gemini or anything else that can run commands on your computer, paste this in:

```text
Set up Depth on this computer for me: https://github.com/ryanseamons/depth-chess

Read the README first. Check that I have Git and Node 22.13 or newer, and Stockfish so my
games can be analyzed. Ask me before you install anything. Then build it, start it, and make
sure http://127.0.0.1:5175 loads. Keep it private to this computer unless I say otherwise.
When it works, tell me how to start it again tomorrow, and offer to make it start by itself.
```

<details>
<summary><b>Or do it yourself</b></summary>

You need [Node.js](https://nodejs.org) 22.13 or newer (it uses Node’s built-in SQLite, so no separate database install is needed).

```sh
git clone https://github.com/ryanseamons/depth-chess.git
cd depth-chess
npm install
npm run build
npm run serve
```

`npm run serve` stays running in the terminal on <http://127.0.0.1:5175>. Open it and add your name. (Node may print a warning that SQLite is experimental. You can ignore it.)

You’ll also want Stockfish, the chess engine, so your games get checked. The bots work without it.

- **Mac:** `brew install stockfish`
- **Ubuntu or Debian:** `sudo apt install stockfish`
- **Windows:** [download it](https://stockfishchess.org/download/), then copy `.env.example` to `.env` and set `STOCKFISH_PATH` to the `.exe`

Restart Depth after you install it. I haven’t run the full setup on Windows yet, so if something breaks there, please open an issue.

</details>

<details>
<summary><b>Use it on your phone, or share it at home</b></summary>

Copy `.env.example` to `.env`, set `HOST=0.0.0.0`, and restart. Anyone on your Wi-Fi can now open it at your computer’s address, like `http://192.168.1.20:5175`. Everybody picks their own name and gets their own games and progress.

If you use [Tailscale](https://tailscale.com), leave `HOST` alone and run this instead. It works away from home too, and people on your tailnet are signed in as themselves.

```sh
tailscale serve --bg --https=5175 http://127.0.0.1:5175
```

Please don’t put it on the open internet. Picking a name is fine for a family, but it isn’t real security.

</details>

<details>
<summary><b>Connect your AI coach</b></summary>

1. Open **Your games** and type in your Chess.com username. No password, since finished games are public there. Or play a few of the bots.
2. Give Stockfish some time. It checks your newest 100 games by itself, plus any older one you open.
3. Open **AI coach**, press **Copy for my agent**, and paste it into your AI.

What you copied has a private link in it. Your AI can read your games there, along with your most expensive moves, the mistakes you keep repeating, and your opening practice. It can’t change anything. If your AI can’t open links on your computer (most websites and phone apps can’t), press **Download as a file** and upload that.

Then talk to it like you’d talk to a person. Ask why. Tell it when you think it’s wrong. Come back in a week and ask if you’re still making the same mistakes.

It will be wrong sometimes. It has Stockfish’s numbers to check itself against, which helps, and pushing back helps too. Your games stay on your computer until you give them to your AI, and then they go wherever that AI runs.

It’s for finished games. Please don’t use it to get help in the middle of one.

</details>

## What you need

| | |
| --- | --- |
| **Computer** | Mac, Linux or Windows (I haven’t run the full setup on Windows yet) |
| **Software** | [Node.js](https://nodejs.org) 22.13 or newer, and Git |
| **Chess engine** | Stockfish, to check your games. The bots work without it. |
| **AI coach** | Whatever you already use |
| **Chess skill** | Any (built for casual players trying to stop hanging pieces) |
| **Price** | Free |

## Ideas welcome

Automatic sync pulls from Chess.com right now, and you can paste PGNs from any chess app or play the built-in bots. Lichess sync and more openings would be great additions. [Open an issue](https://github.com/ryanseamons/depth-chess/issues), or have your AI build it and send a pull request.

<details>
<summary>For people changing the code (or their agents)</summary>

React and Vite in front, one small Node server behind it, and SQLite for storage. Everything you’ve played is in `data/offbook.db` (Depth used to be called Offbook), so back that file up. `.env.example` lists the settings.

```sh
npm run serve               # the server, on port 5175
npm run dev                 # live reload on port 5176, with the server also running
npm run verify:repertoire   # checks every line, arrow and trap against the rules of chess
npm run verify:engine       # checks every taught move with Stockfish
npm run verify:bots         # plays the bots against each other
```

Your AI can also open `/for-agent` on your running copy for a short guide.

There’s a version that runs entirely in the browser with sample games and no AI coach. On Mac or Linux, `npm run build:demo` puts it in `dist-demo/`, and any static host will take it.

</details>

## Credits

Built with a lot of help from Claude and Gemini. [Stockfish](https://stockfishchess.org) does the actual chess thinking. The pieces are Colin M.L. Burnett’s and the sounds are from [Kenney](https://kenney.nl). Details are in [ASSETS.md](ASSETS.md).

Depth is [GPL-3.0](LICENSE), same as Stockfish. Use it, change it, share it, and keep it open.
