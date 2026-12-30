<div align="center">

<img src="public/favicon.svg" width="88" alt="Depth logo: three stacked chessboards" />

# Depth

**Learn why chess moves work + plug in your own AI coach.**

[Set it up](#set-it-up) · [Get coached](#get-coached) · [What’s in it](#whats-in-it) · [Ideas welcome](#ideas-welcome)

<img src="docs/shots/openings.png" alt="The Openings page in Depth, with Ryan's real games. The opening to work on is the Queen's Pawn Defense, lost 13 of 19." />

<sub>These are my actual games. We’re working on it.</sub>

</div>

Hey, I’ve always enjoyed chess. I’m not the best. I wanted something that could give me coaching feedback, and really, I wondered how good AI would be at assessing my games.

So now I play games, and afterwards I ask AI to review them with me and teach me where I struggle. I love it because I can ask questions, get follow-up, and see if I’m making improvement. I get to have the smartest AI in the world be my coach. And if something’s off, because it’s not perfect yet, I can challenge it or ask it to explain.

Depth is the part in the middle. It pulls in your games, has Stockfish check the moves, and hands all of it to whatever AI you already use. It also teaches openings and has eight bots to play, some of whom are very beatable.

It’s free, and it’s meant for you to set up on your own computer. There’s nothing to sign up for.

## Actual questions I’ve asked my coach

- “Sheesh ... am I really this bad?”
- “Show me what mistakes I'm making with black.”
- “Dangit. Lost the last one. Walk me through that end.”
- “Been on an annoying losing streak the past 24 hours ... tell me why”
- “just wanted to come brag about my last check mate.”

My coach is Claude. These are real, from November and December, back when I was using the homemade tool that Depth grew out of. The answers below are trimmed, and I took out the names of the people I played.

### I thought they were just really good

> **Me:** Man ... more tough games. Some that felt really, really strong opponent-wise. Thoughts?
>
> **Coach:** Some of them did play well, but **your Black openings made it easy for them**. […] your winning chances after 10 moves in those games were 4%, 36%, 26%, 6% and 2%. It’s easier to look strong from there.

### It finds habits I didn’t know I had

> **Me:** Walk me through better black openings. What 2-3 changes can I make that will improve?
>
> **Coach:** **When they take back on d4 with a knight, don’t trade knights.** […] You’ve played ...Nxd4 five times and lost all five. That trade brings their queen to the middle of the board, then it chases your pieces around.

I’ve made that trade six more times since then. I won two of them.

### It shows me the move, then checks if I listened

> **Me:** Okay walk me through the latest adjustments that I need to make
>
> **Coach:** **With Black: when White plays d4, take it**

<img src="docs/shots/take-on-d4.png" alt="A board the coach drew. A blue arrow shows the pawn taking on d4. Red arrows show the two moves Ryan had been playing instead." width="420" />

Four days later:

> **Me:** Anything given my recent games? What am I doing better at vs worse at?
>
> **Coach:** **The 3.d4 fix stuck.** […] you’ve taken back on d4 every time.

That one held up. When White pushed that pawn early, I took it in 2 of 9 games before that chat, and in 16 of 17 since.

### It gets things wrong, and says so

> **Coach:** **A correction:** earlier I told you to castle short as Black. Your full record doesn’t back that up.

### And it lets me brag

> **Me:** just wanted to come brag about my last check mate. It was really elegant. I was proud to sense it maybe 5 or so moves forward it happened.
>
> **Coach:** That’s a good one, and you earned it. You saw the back-rank idea coming and set it up yourself.

<img src="docs/shots/where-i-stand.png" alt="The Where I stand page in Depth with Ryan's real numbers: 897 rapid rating, 64% with White and 45% with Black, and a list of the mistakes that repeat most, starting with ignoring a threat." />

<sub>Where I stand today. White 64%, Black 45%, so guess what we talk about.</sub>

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

Then talk to it like you’d talk to a person. Ask why. Tell it when you think it’s wrong. Come back in a week and ask if you’re still making the same mistakes.

It will be wrong sometimes. It has Stockfish’s numbers to check itself against, which helps, and pushing back helps too. Your games stay on your computer until you give them to your AI, and then they go wherever that AI runs.

It’s for finished games. Please don’t use it to get help in the middle of one.

## What’s in it

**Your games.** Up to about 3,000 from Chess.com, plus every bot game. Replay any of them with the move that would have been better, see where you left the opening you were trying to play, and check your ratings, the mistakes you repeat, and whether it’s the opening, middlegame or endgame that gets you. (For whether you’re getting better, ask your AI. It gets your older and newer games side by side.)

**Openings.** 8 openings and 30 variations, each move explained in a sentence or two with arrows on the board. You get walked through it first, then you play it by yourself, and then the moves come back for review right around when you’d forget them. There’s also a 60-second blitz, and Spar, where the opponent stops following the script.

**Bots.** Pip just learned how the pieces move. Queenie brings the queen out right away. Gus takes everything he sees. Lonnie plays the London every single time. Then Rosa, Dex, Nora, and Stockfish, who isn’t there to make you feel good. The ratings next to their names are rough guesses, but each one usually beats the one before.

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
