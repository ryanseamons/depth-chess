import type { OpeningGuide } from '../types';

export const OPENING_GUIDES: Record<string, OpeningGuide> = {
  'italian-game': {
    openingId: 'italian-game',
    whyItWorks: [
      'The Italian Game follows every classic chess principle at once: you stake a pawn in the center on e4, bring a knight to f3 to attack e5, and aim your light-squared bishop straight at f7 — the weakest square on Black’s side because only the king guards it.',
      'Unlike sharp gambits where one slip loses on the spot, the Italian gives you safe castling, clear piece homes, and a natural middlegame attack. It’s one of the oldest openings there is, and it’s still played at every level.',
    ],
    benefits: [
      'Your king castles early, and your rook can slide to e1 behind the e4 pawn.',
      'Your c4 bishop pressures f7 all game long, forcing Black to watch for tactics.',
      'You get a rock-solid center (e4 + d3/d4) with easy squares for every piece.',
    ],
    counters: [
      {
        name: 'Blackburne Shilling Gambit (3...Nd4)',
        threat: 'Black dangles the e5 pawn hoping you play Nxe5?? and walk into Qg5 attacking g2.',
        counter: 'Ignore the bait and trade 4.Nxd4 calmly — you castle first with a big lead.',
        variationId: 'blackburne-shilling',
      },
      {
        name: 'Two Knights Counterattack (3...Nf6)',
        threat: 'Black hits your e4 pawn immediately instead of copying with Bc5.',
        counter: 'Defend solidly with 4.d3 and build your calm c3 + O-O Italian structure.',
        variationId: 'two-knights-quiet',
      },
      {
        name: 'Philidor Setup (2...d6)',
        threat: 'Black plays passively to avoid Italian tricks and lock down e5.',
        counter: 'Strike the center right away with 3.d4 to open lines while Black is cramped.',
        variationId: 'philidor-defense',
      },
    ],
    howItWorks: [
      {
        phase: 'Moves 1–3',
        title: 'Claim the center and eye f7',
        detail: 'Play e4, Nf3, and Bc4. You develop two pieces rapidly while clearing the kingside to castle.',
      },
      {
        phase: 'Moves 4–6',
        title: 'Build a calm pawn center',
        detail: 'Support d4 with c3 (or play d3 first against Nf6), castle early, and keep your bishop active on the a2–g8 diagonal.',
      },
      {
        phase: 'Middlegame',
        title: 'Open lines once your king is safe',
        detail: 'Put a rook on e1, push d4 when ready, and reroute your b1 knight via d2 to f1 and g3 toward Black’s king.',
      },
    ],
    keyTrap: {
      title: 'Blackburne Shilling Trap (3...Nd4)',
      summary: 'Opponents at 700 Elo love dangling the e5 pawn with Nd4. Taking Nxe5?? walks straight into Qg5 attacking both g2 and e5. Trade Nxd4 calmly instead.',
      variationId: 'blackburne-shilling',
    },
    videos: [
      {
        youtubeId: 'qUews8fEGkc',
        title: 'Italian Game Chess Opening Explained in 20 Minutes [Crash Course]',
        channel: 'Remote Chess Academy',
        focus: 'Core plans, common sidelines, and why every move makes sense',
      },
      {
        youtubeId: 'ddZxX9E9WwA',
        title: 'Italian Game | Chess Openings for Beginners and Intermediate Players',
        channel: 'You Me And Chess',
        focus: 'Clear step-by-step walk through the main Italian variations',
      },
    ],
  },

  'london-system': {
    openingId: 'london-system',
    whyItWorks: [
      'Most openings change shape completely depending on what Black plays. The London System lets you build the same sturdy pyramid — pawns on d4, e3, and c3 with your dark-squared bishop safely outside the pawn chain on f4 — against almost any reply.',
      'Because your bishop gets out before you close the door with e3, you never trap your own pieces. You get a rock-solid center, a safe king, and an easy outpost on e5 for your knight.',
    ],
    benefits: [
      'Your d4–e3–c3 pawn triangle is almost impossible for 700-Elo opponents to crack.',
      'Your f4 bishop stays active outside the pawn chain and controls e5.',
      'You can play the same calm setup against almost anything Black tries.',
    ],
    counters: [
      {
        name: 'Early Queen Raid (3...Qb6)',
        threat: 'Black attacks b2 right after your bishop leaves c1, hoping to grab a free pawn.',
        counter: 'Play 4.Nc3! If they get greedy with Qxb2??, 5.Nxd5 takes a pawn and threatens Nc7+, forking king and rook.',
        variationId: 'london-qb6',
      },
      {
        name: 'Early ...c5 Challenge (2...c5)',
        threat: 'Black tries to blow up your d4 center before you finish developing.',
        counter: 'Stay calm with 3.e3 and 4.c3 — your pyramid holds d4 like concrete.',
        variationId: 'london-early-c5',
      },
    ],
    howItWorks: [
      {
        phase: 'Moves 1–3',
        title: 'Get the bishop out first',
        detail: 'Play d4, Bf4, and e3. Locking in the f4 bishop before e3 is the whole secret of the London.',
      },
      {
        phase: 'Moves 4–6',
        title: 'Complete the triangle',
        detail: 'Back up d4 with c3, bring Nf3 and Nbd2 out smoothly, and place your light-squared bishop on d3 aiming at h7.',
      },
      {
        phase: 'Middlegame',
        title: 'Plant a knight on e5',
        detail: 'Castle kingside, drop your knight into e5 backed by d4 and f4, and swing pieces toward the kingside.',
      },
    ],
    keyTrap: {
      title: 'Early ...Qb6 hitting b2',
      summary: 'Many players try Qb6 to bully your b2 pawn. Learn how Nc3 meets Qxb2?? with Nxd5, threatening Nc7+ to fork the king and rook.',
      variationId: 'london-qb6',
    },
    videos: [
      {
        youtubeId: 'ECMMct_jnEM',
        title: 'How to WIN with the London System!',
        channel: 'GothamChess',
        focus: 'Fast, clear breakdown of the London pyramid and attacking plans',
      },
      {
        youtubeId: 'XtDA8MTKnSA',
        title: 'London System Beginner? Click this.',
        channel: 'IM Alex Banzea',
        focus: 'How to play the London calmly against every beginner setup',
      },
    ],
  },

  'alapin-sicilian': {
    openingId: 'alapin-sicilian',
    whyItWorks: [
      'Players who answer e4 with c5 want a wild, memorized Sicilian battle. By playing c3 on move 2, you sidestep all of their prep and force a clean, logical game where you build a two-pawn center with d4.',
      'Even better, Black only has three sensible replies (d5, Nf6, or Nc6), and every one of them leaves you with easy development and open lines for your pieces.',
    ],
    benefits: [
      'You dodge messy Open Sicilian theory and still grab a full two-pawn center with d4.',
      'If Black plays 2...d5, their queen comes out early to d5 where your pieces gain free tempos.',
      'Every piece develops to a clean, natural square without cramped traffic jams.',
    ],
    counters: [
      {
        name: 'Early Knight Attack (2...Nf6)',
        threat: 'Black attacks e4 right away to disrupt your d4 plan.',
        counter: 'Kick the knight immediately with 3.e5 Nd5 and seize the center with 4.d4.',
        variationId: 'alapin-advance',
      },
      {
        name: 'Center Strike (2...d5)',
        threat: 'Black tries to equalize fast by challenging e4 on move 2.',
        counter: 'Trade 3.exd5 Qxd5 and push 4.d4 — you build a big center while chasing the queen later.',
        variationId: 'alapin-d5',
      },
    ],
    howItWorks: [
      {
        phase: 'Moves 1–2',
        title: 'Prepare the d4 strike',
        detail: 'After e4 c5, play c3 so that when you push d4, you can recapture with a pawn instead of your queen.',
      },
      {
        phase: 'Moves 3–5',
        title: 'Punish early queen or knight jumps',
        detail: 'Against d5, take exd5 and gain space with d4. Against Nf6, push e5 to chase the knight to d5 and grab the center.',
      },
      {
        phase: 'Middlegame',
        title: 'Castle and use your central space',
        detail: 'Develop Nf3, Be2 or Bd3, castle early, and put your rooks on the open central files.',
      },
    ],
    videos: [
      {
        youtubeId: 'VxV8l3x7hOg',
        title: 'CRUSH the Sicilian Defense: The ALAPIN',
        channel: 'GothamChess',
        focus: 'Every main Black reply (d5, Nf6, Nc6) explained in one lesson',
      },
      {
        youtubeId: 'WisFv1fkRy4',
        title: 'DESTROY the Sicilian Defense in 10 Moves | The Alapin Variation',
        channel: 'Remote Chess Academy',
        focus: 'Practical attacking plans and common Black mistakes at club level',
      },
    ],
  },

  'caro-kann-exchange': {
    openingId: 'caro-kann-exchange',
    whyItWorks: [
      'The Caro-Kann (c6 followed by d5) is designed to make White work hard in cramped positions. The Exchange Variation (exd5 cxd5) opens the board right away and puts both bishops on clean, active diagonals.',
      'Your setup is almost automatic: Bd3 eyes h7, c3 anchors d4, and Bf4 controls the key e5 square. You get a clear, mistake-free position while Black has to be careful not to fall behind in development.',
    ],
    benefits: [
      'You open the e-file early and aim Bd3 straight at Black’s future kingside.',
      'Your d4 pawn stays rock-solid with c3 while Bf4 controls e5.',
      'Zero complex theory — your development is clean, fast, and hard to punish.',
    ],
    counters: [
      {
        name: 'Early Bishop Raid (5...Bg4)',
        threat: 'Black’s bishop attacks your queen on d1 before you’ve finished developing.',
        counter: 'Hit the unguarded b7 pawn immediately with 6.Qb3 to force Black onto the defensive.',
        variationId: 'caro-nf6',
      },
      {
        name: 'Classical Setup (4...Nc6)',
        threat: 'Black develops fast and puts pressure on your d4 pawn.',
        counter: 'Anchor d4 with 5.c3 and activate 6.Bf4 so both bishops dominate the board.',
        variationId: 'caro-classical',
      },
    ],
    howItWorks: [
      {
        phase: 'Moves 1–3',
        title: 'Claim the center, then trade cleanly',
        detail: 'Play e4, d4, and exd5 so Black’s c-pawn moves out of the way and gives you the half-open e-file.',
      },
      {
        phase: 'Moves 4–6',
        title: 'Aim Bd3 and Bf4',
        detail: 'Put the bishop on d3, reinforce d4 with c3, and bring Bf4 out to fight for the center and pressure Black’s queenside.',
      },
      {
        phase: 'Middlegame',
        title: 'Control e5 and castle',
        detail: 'Finish with Nf3 and O-O, place a rook on e1, and look for Ne5 outposts or a queenside push.',
      },
    ],
    videos: [
      {
        youtubeId: 'BjLTaBktnY8',
        title: 'Caro-Kann Exchange Variation | 6.Bf4',
        channel: 'Oneshot Chess',
        focus: 'Direct guide to the exact Bd3 + c3 + Bf4 setup taught here',
      },
      {
        youtubeId: 'YeVjKcTT8Gs',
        title: 'A Complete 1.e4 Opening Repertoire for White',
        channel: 'Hanging Pawns',
        focus: 'How Exchange structures fit into a clean 1.e4 repertoire',
      },
    ],
  },

  'open-game-survival': {
    openingId: 'open-game-survival',
    whyItWorks: [
      'Between 600 and 800 Elo you’ll meet plenty of early queen raids and Scholar’s Mate tries. Once you know the calm, exact defenses, those attacks don’t scare you — they hand you a huge lead in development.',
      'This kit pairs rock-solid anti-trap rules with classic, reliable answers to the Scotch and Ruy Lopez so you can answer e4 with e5 with total confidence.',
    ],
    benefits: [
      'You stop Scholar’s Mate and early queen traps cold without losing a single pawn.',
      'White wastes moves running their queen around while you develop knights, bishops, and castle.',
      'You finish the opening ahead in development with an easy counterattack in the center.',
    ],
    counters: [
      {
        name: 'Wayward Queen Attack (2.Qh5)',
        threat: 'White threatens both e5 and f7 — pushing 2...g6?? hangs Qxe5+ forking king and rook.',
        counter: 'Guard e5 first with 2...Nc6, then kick the queen with 3...g6 and develop Nf6.',
        variationId: 'early-queen',
      },
      {
        name: 'Scholar’s Mate Setup (2.Bc4 / 3.Qf3)',
        threat: 'White teams up Bc4 and Qf3 to deliver mate on f7 in four moves.',
        counter: 'Block the f-file with 3...Nf6. If White castles with the queen still on f3, 6...Bg4 wins material.',
        variationId: 'scholars-mate',
      },
      {
        name: 'Scotch Game Center Blast (3.d4)',
        threat: 'White opens the center on move 3 hoping to catch you passive.',
        counter: 'Trade 3...exd4, hit e4 with 4...Nf6, and pin the knight with 5...Bb4.',
        variationId: 'scotch-solid',
      },
    ],
    howItWorks: [
      {
        phase: 'Moves 1–2',
        title: 'Guard e5 BEFORE chasing the queen',
        detail: 'If White plays Qh5, never push g6 first (that hangs e5 with check!). Defend e5 with Nc6 first, then kick the queen.',
      },
      {
        phase: 'Moves 3–4',
        title: 'Count attackers on f7',
        detail: 'When Bc4 and Qf3 team up on f7, calmly block the f-file with Nf6. Now White’s queen is just blocking their own knight.',
      },
      {
        phase: 'Middlegame',
        title: 'Castle and punish wasted queen moves',
        detail: 'Bring out your bishops, castle kingside, and strike the center with d5 while White’s pieces are still stuck on the back rank.',
      },
    ],
    keyTrap: {
      title: 'Early Queen fork (2...g6?? Qxe5+)',
      summary: 'Pushing g6 immediately lets Qxe5+ fork your king and rook on h8. Always play Nc6 first to protect e5, then chase the queen with g6.',
      variationId: 'early-queen',
    },
    videos: [
      {
        youtubeId: 'cY9zitJFglc',
        title: 'How To PUNISH Early Queen Attacks In Chess',
        channel: 'GothamChess',
        focus: 'Exact move-by-move refutation of Qh5 and Scholar’s Mate',
      },
      {
        youtubeId: 'DBdmDw4dwdw',
        title: 'How To PUNISH Early Queen Attacks & Scholar’s Mate',
        channel: 'Remote Chess Academy',
        focus: 'Turning early queen raids into an easy win for Black',
      },
    ],
  },

  'two-knights-defense': {
    openingId: 'two-knights-defense',
    whyItWorks: [
      'Meeting the Italian (Bc4) with Nf6 immediately counterattacks White’s e4 pawn instead of sitting back passively. It puts the question straight to White: defend e4, or jump into the sharp Ng5 attack?',
      'At 700 Elo, most players jump into Ng5 hoping for the Fried Liver sacrifice on f7. Knowing the single calm counter — d5 followed by Na5! — shuts down the whole attack and leaves Black with active, coordinated pieces.',
    ],
    benefits: [
      'You take the initiative from move 3 by attacking White’s e4 pawn right away.',
      'You completely neutralize the Fried Liver — turning White’s scary attack into an awkward knight on g5.',
      'Your bishops and knights fly out fast with open central lines.',
    ],
    counters: [
      {
        name: 'Fried Liver Attack (4.Ng5)',
        threat: 'White threatens Nxf7 forking queen and rook (and 5...Nxd5?! allows 6.Nxf7! anyway).',
        counter: 'Block with 4...d5, then play 5...Na5! — kicking the c4 bishop and killing the sacrifice.',
        variationId: 'fried-liver',
      },
      {
        name: 'Scotch Gambit (4.d4)',
        threat: 'White gambits a pawn to open the e-file against your uncastled king.',
        counter: 'Take 4...exd4, grab e4 safely with 5...Nxe4, and strike back with 6...d5.',
        variationId: 'scotch-gambit',
      },
    ],
    howItWorks: [
      {
        phase: 'Moves 1–3',
        title: 'Counterattack e4 right away',
        detail: 'After e4 e5 Nf3 Nc6 Bc4, play Nf6 to develop fast and pressure White’s center.',
      },
      {
        phase: 'Moves 4–6',
        title: 'Never take Nxd5 against Ng5',
        detail: 'Block the bishop diagonal with d5, and after exd5 play Na5! — attacking the c4 bishop and stopping Nxf7 cold.',
      },
      {
        phase: 'Middlegame',
        title: 'Use your lead in development',
        detail: 'Chase the knight back with h6, castle kingside, and enjoy open lines while White scrambles to untangle.',
      },
    ],
    keyTrap: {
      title: 'The Fried Liver Sacrifice (5...Nxd5?! 6.Nxf7!)',
      summary: 'Recapturing Nxd5 lets White sacrifice on f7 and drag your king into the middle of the board. Play Na5 instead and the sacrifice disappears.',
      variationId: 'fried-liver',
    },
    videos: [
      {
        youtubeId: 'n0fjLO8qxps',
        title: 'How To Win As Black Against The Fried Liver Attack!',
        channel: 'Chess Vibes',
        focus: 'Why Na5 beats the Fried Liver and how to follow up cleanly',
      },
      {
        youtubeId: '47O6N-dzPno',
        title: 'My Favourite Counter Against the Fried Liver Attack for Black',
        channel: 'Remote Chess Academy',
        focus: 'Practical counterattacking ideas when White plays Ng5',
      },
    ],
  },

  'queens-pawn-defense': {
    openingId: 'queens-pawn-defense',
    whyItWorks: [
      'Against d4, staking your own pawn on d5 prevents White from ever building a free two-pawn center. From there, you have simple, logical plans against everything: the Queen’s Gambit, the London System, and the Colle.',
      'Instead of memorizing twenty quiet moves, you only need two habits: keep d5 protected with e6 and Nf6, and strike back at White’s d4 pawn with c5 when the time is right.',
    ],
    benefits: [
      'You deny White a free two-pawn center from move 1 and keep your king completely safe.',
      'Every piece develops naturally (Nf6, e6, Be7/Bd6, O-O) with zero early trap weaknesses.',
      'Your c5 pawn break challenges White’s center and gives you active counterplay.',
    ],
    counters: [
      {
        name: 'Blackmar-Diemer Gambit (2.e4)',
        threat: 'White gambits the e4 and f3 pawns to launch a fast kingside attack.',
        counter: 'Accept 2...dxe4 and 4...exf3, then bring 5...Bf5 out calmly — you stay up a pawn safely.',
        variationId: 'blackmar-diemer',
      },
      {
        name: 'London System (2.Bf4)',
        threat: 'White tries to sleepwalk into a comfortable pyramid and kingside attack.',
        counter: 'Hit their center early with 3...c5 and 4...Nc6 so White has to defend d4 right away.',
        variationId: 'london-counter',
      },
      {
        name: 'Queen’s Gambit (2.c4)',
        threat: 'White offers the c4 pawn to lure your d5 pawn out of the center.',
        counter: 'Decline calmly with 2...e6 and 3...Nf6 — your center stays rock-solid.',
        variationId: 'queens-gambit-declined',
      },
    ],
    howItWorks: [
      {
        phase: 'Moves 1–2',
        title: 'Hold your ground on d5',
        detail: 'Meet d4 with d5. Against c4 (Queen’s Gambit), hold the center with e6 instead of grabbing a temporary pawn.',
      },
      {
        phase: 'Moves 3–5',
        title: 'Strike back with c5 against the London',
        detail: 'When White plays Bf4 and e3, challenge d4 early with c5 and Nc6 so White never gets a sleepy free attack.',
      },
      {
        phase: 'Middlegame',
        title: 'Castle and free your c8 bishop',
        detail: 'Develop Be7 or Bd6, castle kingside, and use c5 or e5 breaks to open lines for your rooks and light-squared bishop.',
      },
    ],
    videos: [
      {
        youtubeId: 'HAMhInc37gI',
        title: 'Queen’s Gambit Declined | The Sensei Speedrun',
        channel: 'Daniel Naroditsky',
        focus: 'Grandmaster explanation of QGD ideas in real beginner/club games',
      },
      {
        youtubeId: 'geIs0iAvNR0',
        title: 'Guide To Making Plans In Chess - Queen’s Gambit Declined Plans',
        channel: 'Chess Vibes',
        focus: 'Clear step-by-step middlegame plans after d4 d5 c4 e6',
      },
    ],
  },

  'sicilian-defense': {
    openingId: 'sicilian-defense',
    whyItWorks: [
      'The Sicilian (c5 against e4) is chess’s sharpest counterattacking weapon. By trading your flank c-pawn for White’s central d-pawn, you end up with two central pawns to White’s one and an open c-file straight toward White’s queenside.',
      'At 600–800 Elo, most opponents don’t play the Open Sicilian — they play the Bowdler Attack (Bc4). Knowing how e6, Nf6, and d5 punish Bc4 gives you an instant advantage in tons of real games.',
    ],
    benefits: [
      'You fight for a win right from move 1 instead of copying White’s moves.',
      'Trading your c-pawn for White’s d-pawn gives you extra center control and an open c-file.',
      'Opponents who play casual Italian moves (like 2.Bc4) hand you the center for free.',
    ],
    counters: [
      {
        name: 'Bowdler Attack (2.Bc4)',
        threat: 'White puts the bishop on c4 expecting easy f7 pressure like the Italian.',
        counter: 'Shut the diagonal with 2...e6, back up d5 with 4...Nf6, then smash 5...d5 with tempo!',
        variationId: 'bowdler',
      },
      {
        name: 'Grand Prix Attack (2.Nc3 / 3.f4)',
        threat: 'White aims to push f5 and launch a quick attack at your kingside.',
        counter: 'Fianchetto 3...g6 and 4...Bg7 to clamp down on the long diagonal and prepare d5.',
        variationId: 'grand-prix',
      },
      {
        name: 'Alapin Anti-Sicilian (2.c3)',
        threat: 'White prepares a massive d4 center to avoid normal Sicilian lines.',
        counter: 'Strike the center immediately with 2...d5 before White can set up.',
        variationId: 'sicilian-alapin',
      },
    ],
    howItWorks: [
      {
        phase: 'Moves 1–2',
        title: 'Fight for d4 asymmetrically',
        detail: 'Play c5 to stop White from setting up an easy d4 center while keeping the position unbalanced and fighting.',
      },
      {
        phase: 'Moves 3–5',
        title: 'Meet Bc4 with e6, Nf6, and d5',
        detail: 'Shut down White’s bishop diagonal with e6, back up d5 with Nf6, and then smash the center with d5 with tempo on c4.',
      },
      {
        phase: 'Middlegame',
        title: 'Castle safely, then use the c-file',
        detail: 'Get your king out of the center first, then put a rook on c8 and expand on the queenside.',
      },
    ],
    keyTrap: {
      title: 'Punishing the Bowdler Attack (2.Bc4)',
      summary: 'White puts the bishop on c4 expecting a normal Italian. Block it with e6, back up d5 with Nf6, and win the center with d5.',
      variationId: 'bowdler',
    },
    videos: [
      {
        youtubeId: 'qM4e7g2RukI',
        title: 'The Sicilian Defense | 10-Minute Chess Openings',
        channel: 'GothamChess',
        focus: 'Fast overview of why the Sicilian works and how to play the main ideas',
      },
      {
        youtubeId: 'sPMAsdosU0Y',
        title: 'How to Play Sicilian Defense (All 10 Variations)',
        channel: 'Oneshot Chess',
        focus: 'Visual map of all the White replies you will face after 1.e4 c5',
      },
    ],
  },
};
