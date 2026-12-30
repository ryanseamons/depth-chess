<div align="center">

<img src="public/favicon.svg" width="88" alt="Depth logo: three stacked chessboards" />

# Depth

**Learn why chess moves work + plug in your own AI coach.**

[Set it up](#set-it-up) · [Get coached](#get-coached) · [What’s in it](#whats-in-it) · [Ideas welcome](#ideas-welcome)

<img src="docs/shots/blunder.png" alt="A finished game in Depth. Black played bishop to d6 on move 3, winning chance went from 53% to 0%, and an arrow shows the better move, g6." />

<sub>Move 3. It was going fine until move 3.</sub>

</div>

Hey, I’ve always enjoyed chess. I’m not the best. I wanted something that could give me coaching feedback, and really, I wondered how good AI would be at assessing my games.

So now I play games, and afterwards I ask AI to review them with me and teach me where I struggle. I love it because I can ask questions, get follow-up, and see if I’m making improvement. I get to have the smartest AI in the world be my coach. And if something’s off, because it’s not perfect yet, I can challenge it or ask it to explain.

Depth is the part in the middle. It pulls in your games, has Stockfish check the moves, and hands all of it to whatever AI you already use. It also teaches openings and has eight bots to play, some of whom are very beatable.

It’s free, and it’s meant for you to set up on your own computer. There’s nothing to sign up for.

## What the coaching is like

This is a real answer. The player is Gus, one of the bots in Depth, whose whole personality is that he takes everything he sees. We took 13 of his games against the other bots and gave them to an AI, using the same message you’d copy. This is part of what came back:

> **Habit 1: missing the opponent’s threat early**
>
> **Queenie, Dec 25, move 3:** you played Bd6, allowing Qxf7 checkmate. g6 blocks the queen.

So we argued on his behalf.

> **Gus:** I don’t buy it. Bd6 against Queenie was a normal developing move, and it protected my e5 pawn. Why is that on the list?
>
> **Coach:** You’re right that Bd6 develops a piece and protects e5. But your knight on c6 was already protecting e5, and the bigger threat was at f7. […] It’s a normal move in many positions, just not that one.

Merry Christmas, Gus. (The dates are pretend. He played all 13 in one sitting.)

## Set it up

### Have your AI do it

If you use Claude Code, Codex, Gemini or anything else that can run commands on your computer, paste this in:

```text
Set up Depth on this computer for me: https://github.com/ryanseamons/depth-chess

Read the README first. Check that I have Git and Node 22.13 or newer, and Stockfish so my
games can be analyzed. Ask me before you install anything. Then build it, start it, and make
sure http://127.0.0.1:5175 loads. Keep it private to this computer unless I say otherwise.
When it works, tell me how to start it again tomorrow, and offer to make it start by itself.
```

### Or do it yourself

You need [Node.js](https://nodejs.org) 22.13 or newer.

```sh
git clone https://github.com/ryanseamons/depth-chess.git
cd depth-chess
npm install
npm run build
npm run serve
```

Open <http://127.0.0.1:5175> and add your name. (Node may print a warning that SQLite is experimental. You can ignore it.)

You’ll also want Stockfish, the chess engine, so your games get checked. The bots work without it.

- **Mac:** `brew install stockfish`
- **Ubuntu or Debian:** `sudo apt install stockfish`
- **Windows:** [download it](https://stockfishchess.org/download/), then copy `.env.example` to `.env` and set `STOCKFISH_PATH` to the `.exe`

Restart Depth after you install it. I haven’t run the full setup on Windows yet, so if something breaks there, please open an issue.

### Use it on your phone, or share it at home

Copy `.env.example` to `.env`, set `HOST=0.0.0.0`, and restart. Anyone on your Wi-Fi can now open it at your computer’s address, like `http://192.168.1.20:5175`. Everybody picks their own name and gets their own games and progress.

If you use [Tailscale](https://tailscale.com), leave `HOST` alone and run this instead. It works away from home too, and people on your tailnet are signed in as themselves.

```sh
tailscale serve --bg --https=5175 http://127.0.0.1:5175
```

Please don’t put it on the open internet. Picking a name is fine for a family, but it isn’t real security.

## Get coached

1. Open **Your games** and type in your Chess.com username. No password, since finished games are public there. Or play a few of the bots.
2. Give Stockfish some time. It checks your newest 100 games by itself, plus any older one you open.
3. Open **AI coach**, press **Copy for my agent**, and paste it into your AI.

What you copied has a private link in it. Your AI can read your games there, along with your most expensive moves, the mistakes you keep repeating, and your opening practice. It can’t change anything. If your AI can’t open links on your computer (most websites and phone apps can’t), press **Download as a file** and upload that.

Then talk to it. Some things worth asking:

- “I don’t think that was a blunder. Convince me.”
- “What do I do in almost every game that I should stop doing?”
- “Look at my newest games. Am I still making the same mistakes as before?”
- “Quiz me on three positions from games I lost.”

It will be wrong sometimes. It has Stockfish’s numbers to check itself against, which helps, and pushing back helps too. Your games stay on your computer until you give them to your AI, and then they go wherever that AI runs.

It’s for finished games. Please don’t use it to get help in the middle of one.

## What’s in it

**Your games.** Up to about 3,000 from Chess.com, plus every bot game. Replay any of them with the move that would have been better, see where you left the opening you were trying to play, and check your ratings, the mistakes you repeat, and whether it’s the opening, middlegame or endgame that gets you. (For whether you’re getting better, ask your AI. It gets your older and newer games side by side.)

**Openings.** 8 openings and 30 variations, each move explained in a sentence or two with arrows on the board. You get walked through it first, then you play it by yourself, and then the moves come back for review right around when you’d forget them. There’s also a 60-second blitz, and Spar, where the opponent stops following the script.

**Bots.** Pip just learned how the pieces move. Queenie brings the queen out right away. Gus you’ve met. Lonnie plays the London every single time. Then Rosa, Dex, Nora, and Stockfish, who isn’t there to make you feel good. The ratings next to their names are rough guesses, but each one usually beats the one before.

**Five looks.** Neon Noir, GRIS Paper, Hades Ink & Gold, Frontier Leather and Swiss Graphite. This was not necessary.

| | |
| --- | --- |
| ![The openings page, with a color for how well you know each line](docs/shots/dashboard.png) | ![Walking through the Italian in the light GRIS Paper look](docs/shots/walkthrough-gris.png) |
| ![The eight bots in the Frontier Leather look](docs/shots/bots.png) | ![The same walkthrough in Hades Ink & Gold](docs/shots/walkthrough-hades.png) |

<p align="center"><img src="docs/shots/mobile-practice.png" alt="Practicing on a phone" width="260" /></p>

## Ideas welcome

It only pulls games from Chess.com right now, but we’re open to other features. Lichess would be a good one. So would more openings. [Open an issue](https://github.com/ryanseamons/depth-chess/issues), or have your AI build it and send a pull request.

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
