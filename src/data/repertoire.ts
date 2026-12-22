import type {
  AuthoredMove, AuthoredOpening, AuthoredVariation, BoardArrow, MiddlegamePlan, TrapDemo,
} from '../types';

function arrow(path: string, kind: BoardArrow['kind']): BoardArrow {
  return { from: path.slice(0, 2), to: path.slice(2), kind };
}

function m(san: string, why: string, plan: string, extra: Partial<AuthoredMove> = {}): AuthoredMove {
  return { san, why, arrows: plan.split(' ').map(path => arrow(path, 'plan')), ...extra };
}

function ask(targetSquare: string, prompt: string, explain: string) {
  return { ideaCheck: { targetSquare, prompt, explain } };
}

function danger(path: string, watchOut: string, trapDemo?: TrapDemo) {
  return { watchOut, threatArrows: [arrow(path, 'threat')], trapDemo };
}

function alt(...acceptableAlternatives: string[]) {
  return { acceptableAlternatives };
}

// Weights guide practice frequency. The labels are estimates, not game statistics.
function line(id: string, name: string, spotCue: string, weight: number,
  moves: AuthoredMove[], plan: MiddlegamePlan, trapBadge = moves.some(move => move.trapDemo)
): AuthoredVariation {
  const frequencyLabel = weight >= 0.35 ? 'Very common' : weight >= 0.2 ? 'Common' : 'Less common';
  return { id, name, spotCue, weight, frequencyLabel, moves, plan, trapBadge };
}

function plan(goals: MiddlegamePlan['goals'], dangerSquare: string, dangerNote: string,
  question: string, answers: MiddlegamePlan['answers'], correctIndex: MiddlegamePlan['correctIndex']
): MiddlegamePlan {
  return { goals, dangerSquare, dangerNote, question, answers, correctIndex };
}

const e4 = m('e4', 'The e4 pawn controls d5 and clears the way for the f1 bishop.', 'e4d5 f1c4',
  ask('d5', 'Which square on the d-file does this pawn cover?', 'The e4 pawn captures diagonally on d5 or f5.'));
const e5 = m('e5', 'The e5 pawn controls d4 and opens the diagonal for the f8 bishop.', 'e5d4 f8c5',
  ask('d4', 'Where can Black challenge a white d-pawn?', 'From e5 your pawn can take on d4.'));
const nf3 = m('Nf3', 'The knight attacks e5 and helps you push d4.', 'f3e5 f3d4',
  { ...ask('e5', 'Which pawn does the knight attack?', 'The f3 knight can take the pawn on e5.'), ...alt('Bc4', 'Nc3') });
const nc6 = m('Nc6', 'The c6 knight guards e5 and keeps an eye on d4.', 'c6e5 c6d4',
  { ...ask('e5', 'Which pawn needs a guard?', 'The f3 knight was ready to take e5.'), ...alt('Nf6', 'd6') });
const bc4 = m('Bc4', 'The bishop points straight at f7, the pawn next to the king.', 'c4f7',
  { ...ask('f7', 'Which pawn has only the king to protect it?', 'Follow the diagonal from c4 through d5 and e6 to f7.'), ...alt('Bb5', 'd4') });
const italian = [e4, e5, nf3, nc6, bc4];
const knights = m('Nf6', 'The f6 knight attacks e4 and clears g8 for castling.', 'f6e4',
  ask('e4', 'Which pawn does the knight attack?', 'The knight on f6 reaches e4 in one jump.'));
const bc5 = m('Bc5', 'The c5 bishop eyes f2 and leaves f8 free for castling.', 'c5f2');
const quiet = m('d3', 'The d3 pawn guards e4 and opens a path for the c1 bishop.', 'd3e4 c1g5',
  ask('e4', 'Which pawn gets a new defender?', 'If a knight takes e4, the d3 pawn can take it back.'));
const c3 = m('c3', 'The pawn on c3 will back up a push to d4.', 'c3d4 d2d4',
  ask('d4', 'Where do you want the d-pawn to land?', 'On d4 it attacks the bishop on c5 and the pawn on e5.'));
const d6 = m('d6', 'The d6 pawn protects e5 and lets the c8 bishop out.', 'd6e5 c8g4');
const castle = m('O-O', 'The king tucks behind the g2 pawn and the rook comes to f1.', 'e1g1 h1f1');
const blackCastle = m('O-O', 'The king steps over to g8 and brings the rook to f8.', 'e8g8 h8f8');
const whiteNc3 = m('Nc3', 'The c3 knight reaches both e4 and d5.', 'c3e4 c3d5');
const whiteNf3 = m('Nf3', 'The knight covers d4 and gets out of the way of castling.', 'f3d4 f3e5');
const blackNf6 = m('Nf6', 'The knight takes control of e4 and d5.', 'f6e4 f6d5',
  ask('e4', 'Which central square on White’s half does this knight cover?', 'From f6 the knight can take a pawn that lands on e4.'));
const blackNc6 = m('Nc6', 'The knight puts pressure on d4 and covers e5.', 'c6d4 c6e5',
  ask('d4', 'Where can the knight challenge White’s d-pawn?', 'The c6 knight reaches d4 in one jump.'));
const be7 = m('Be7', 'The bishop clears f8 so Black can castle.', 'e8g8');
const be2 = m('Be2', 'The bishop clears f1 so White can castle.', 'e1g1', alt('Bd3'));
const exd4 = m('exd4', 'The e5 pawn takes on d4, making White spend a move winning it back.', 'e5d4');
const nxd4 = m('Nxd4', 'The knight wins back the pawn and now covers c6 and e6.', 'd4c6 d4e6',
  ask('c6', 'Where could this knight trade for a knight on the c-file?', 'From d4 your knight can reach c6 in one jump.'));
const d4 = m('d4', 'The d4 pawn claims e5 and opens the c1 bishop’s diagonal.', 'd4e5 c1f4',
  ask('e5', 'Which square on the e-file does this pawn control?', 'From d4 your pawn can capture on e5.'));
const d5 = m('d5', 'The d5 pawn covers e4 and frees the c8 bishop.', 'd5e4 c8f5',
  ask('e4', 'Where could you take a white e-pawn?', 'The pawn on d5 can capture on e4.'));
const bf4 = m('Bf4', 'Get the bishop to f4 before e3 shuts the diagonal from c1.', 'f4e5 e2e3',
  { ...ask('e5', 'Which square do the bishop and d4 pawn both cover?', 'A knight on e5 would have two guards.'), ...alt('Nf3', 'c4') });
const e3 = m('e3', 'The e3 pawn supports d4 and frees the f1 bishop.', 'e3d4 f1d3',
  ask('d4', 'Which central pawn gets another guard?', 'If Black takes on d4, the e3 pawn can recapture.'));
const e6 = m('e6', 'The e6 pawn supports d5 and opens the f8 bishop’s diagonal.', 'e6d5 f8d6',
  ask('d5', 'Where does the e6 pawn help Black hold the center?', 'The e6 pawn can take a white piece on d5.'));
const c5 = m('c5', 'The c5 pawn attacks d4 from the side.', 'c5d4',
  ask('d4', 'Which pawn is Black trying to trade off?', 'Trading the c5 pawn for d4 takes away one of White’s center pawns.'));
const solidC3 = m('c3', 'The c3 pawn guards d4 and clears c2 for the queen.', 'c3d4 d1c2');
const bd3 = m('Bd3', 'The bishop on d3 points at h7, right where Black may castle.', 'd3h7',
  ask('h7', 'Which kingside pawn lies at the end of this diagonal?', 'Trace d3, e4, f5 and g6 to find h7.'));
const bd6 = m('Bd6', 'The bishop aims at h2 and clears f8 for castling.', 'd6h2');
const nd2 = m('Nd2', 'The b1 knight heads to d2 to cover e4 and f3.', 'd2e4 d2f3', alt('Nf3'));
const ngf3 = m('Ngf3', 'Use the g1 knight to guard d4 so the other knight can stay on d2.', 'f3d4 f3e5', alt('Bd3'));
const london = [d4, d5, bf4];
const sicilian = m('c5', 'The c5 pawn is ready to trade for White’s d-pawn on d4.', 'c5d4',
  ask('d4', 'Where would Black like to trade pawns?', 'If White pushes to d4, the c5 pawn can take it.'));
const alapin = m('c3', 'Set up d4 so a pawn from c3 can take back in the center.', 'd2d4 c3d4',
  { ...ask('d4', 'Where will this pawn recapture after a trade?', 'After d4 and cxd4, your c3 pawn can take on d4.'), ...alt('Nf3', 'Nc3') });
const counter = m('d5', 'Hit e4 before White gets both center pawns side by side.', 'd5e4',
  { ...ask('e4', 'Which pawn is under attack?', 'The pawn on d5 can take e4 next move.'), ...alt('Nf6') });
const takesD5 = m('exd5', 'The e4 pawn takes on d5 and opens the e-file on White’s side.', 'e4d5');
const queenD5 = m('Qxd5', 'The queen wins back the pawn on d5. White’s c3 pawn blocks the usual knight attack.', 'd8d5',
  ask('c3', 'Where would White like to put a knight to chase the queen?', 'A knight on c3 attacks d5, but a white pawn sits there.'));
const alapinMain = [e4, sicilian, alapin, counter, takesD5, queenD5, d4, blackNf6, whiteNf3];
const cxd4 = m('cxd4', 'Black trades the c5 pawn for White’s d4 pawn.', 'c5d4');
const recapture = m('cxd4', 'The c3 pawn takes back on d4 and frees c3 for the knight.', 'c3d4 b1c3');
const caro = [e4, m('c6', 'Black prepares to support d5 with the c6 pawn.', 'c6d5'), d4,
  m('d5', 'Black attacks e4 with a pawn protected by c6.', 'd5e4 c6d5'),
  m('exd5', 'Trade on d5 to open the e-file for your rook.', 'e4d5', alt('e5', 'Nc3')),
  m('cxd5', 'The c6 pawn takes back on d5 and leaves the c-file open for Black’s rook.', 'c6d5'), bd3];

export const AUTH_REPERTOIRE: AuthoredOpening[] = [
  {
    id: 'italian-game', name: 'Italian Game', shortName: 'Italian', side: 'w', starter: true,
    eco: ['C50', 'C53', 'C55', 'C41'],
    tagline: 'Aim the bishop at f7, then build up to d4.',
    goldenRules: ['Check who guards e4.', 'Castle before opening the center.', 'Count the defenders on f7 before taking.'],
    variations: [
      line('giuoco-piano', 'Giuoco Piano', 'Black copies your bishop with Bc5.', 0.4,
        [...italian, bc5, { ...c3, ...alt('d3', 'O-O') }, knights, quiet, d6, castle],
        plan(['Play Re1 to guard e4.', 'Bring the b1 knight to d2.', 'Push d4 when you can take back on d4.'],
          'e4', 'After d4 the d3 pawn stops guarding e4. Check for Nxe4.',
          'Which rook move helps you prepare d4?', ['a3', 'Re1', 'Kh1'], 1)),
      line('two-knights-quiet', 'Two Knights Quiet', 'The f6 knight attacks e4 before Black moves the bishop.', 0.3,
        [...italian, { ...knights, ...alt('Bc5') }, { ...quiet, ...alt('Ng5', 'd4') }, bc5,
          m('c3', 'Make room on c2 for the bishop and prepare d4.', 'c3d4', alt('O-O')), d6, castle],
        plan(['Give the bishop a retreat with Bb3.', 'Use Re1 to protect e4.', 'Try Nbd2 and then Nf1 to reach g3.'],
          'c4', 'If Black plays Na5, the knight attacks your bishop on c4.',
          'Which black knight move chases your bishop?', ['Na5', 'Ne7', 'Nb8'], 0)),
      line('philidor-defense', 'Philidor Defense', 'Black guards e5 with d6 instead of a knight.', 0.2,
        [e4, e5, nf3, d6, m('d4', 'Attack e5 again while the b8 knight is still at home.', 'd4e5', alt('Bc4', 'Nc3')),
          exd4, nxd4, knights, whiteNc3, be7, m('Bc4', 'Point the bishop at f7 and get ready to castle.', 'c4f7 e1g1', alt('Be2'))],
        plan(['Castle kingside.', 'Bring the c1 bishop to e3.', 'Put a rook on e1 behind the e4 pawn.'],
          'd4', 'If Black plays c5, move the d4 knight before the pawn takes it.',
          'What should you check after Black plays c5?', ['Can I take f7?', 'Can I play h4?', 'Where can my d4 knight go?'], 2)),
      line('blackburne-shilling', 'Blackburne Shilling Trap Defense', 'The c6 knight jumps to d4 and leaves e5 loose.', 0.1,
        [...italian, m('Nd4', 'The knight on d4 attacks f3 and sets a trap on e5.', 'd4f3'),
          m('Nxd4', 'Trade off the d4 knight before it can jump to f3 with check.', 'f3d4', {
            ...alt('O-O'), ...danger('d8g5', 'After Nxe5, Qg5 attacks both e5 and g2.', {
              title: 'The poisoned e5 pawn', wrongSan: 'Nxe5', punishment: ['Qg5'],
              lesson: 'The queen hits your knight and g2 at once. Trade knights on d4 first.',
            }),
          }), exd4, castle, blackNf6, quiet],
        plan(['Develop the b1 knight via d2.', 'Put the f1 rook on e1 behind the e4 pawn.', 'Challenge the d4 pawn with c3.'],
          'c3', 'After c3, Black can play dxc3. Keep a pawn ready to take back.',
          'Which pawn can challenge the wedge on d4?', ['The h2 pawn', 'The c2 pawn', 'The a2 pawn'], 1)),
    ],
  },
  {
    id: 'london-system', name: 'London System', shortName: 'London', side: 'w', starter: true,
    eco: ['D00', 'D02', 'A48'], tagline: 'Get the bishop out early and build a home for a knight on e5.',
    goldenRules: ['Play Bf4 before e3.', 'Watch b2 when the queen comes to b6.', 'Use c3 and e3 to hold d4.'],
    variations: [
      line('london-classical', 'Classical Setup', 'Black plays Nf6 and e6 before c5.', 0.4,
        [...london, blackNf6, e3, e6, whiteNf3, c5, solidC3, blackNc6,
          m('Nbd2', 'Bring the b1 knight to d2 so both knights cover e4.', 'd2e4 f3e5', alt('Bd3'))],
        plan(['Play Bd3 to aim at h7.', 'Castle on the kingside.', 'Look for Ne5 with the f4 bishop behind it.'],
          'b2', 'The bishop left c1, so Qb6 attacks b2. Look for Qb3 now that c2 is clear.',
          'What can meet Qb6 and offer a queen trade?', ['Qb3', 'Qa4', 'Qc1'], 0)),
      line('london-early-c5', 'Early ...c5 Challenge', 'Black attacks d4 on move two.', 0.25,
        [...london, c5, e3, blackNc6, solidC3, blackNf6, nd2, e6, ngf3],
        plan(['Meet cxd4 with exd4 if safe.', 'Aim the f1 bishop at h7 from d3.', 'Castle before looking for Ne5.'],
          'd4', 'The c5 pawn and c6 knight both attack d4. Count again after each trade.',
          'Which recapture keeps c3 guarding d4?', ['cxd4', 'Qxd4', 'exd4'], 2)),
      line('london-qb6', 'Early ...Qb6 Attack', 'Black’s queen goes after b2 while your c-pawn is home.', 0.15,
        [...london, c5, e3,
          m('Qb6', 'The queen attacks the undefended b2 pawn.', 'b6b2'),
          m('Nc3', 'The knight attacks d5 and dares Black to take on b2.', 'c3d5',
            danger('b6b2', 'Qxb2 attacks the rook on a1. Be ready to answer with Nxd5.')),
          m('Qxb2', 'The queen grabs b2 and attacks the a1 rook. This is the mistake you were waiting for.', 'b2a1'),
          m('Nxd5', 'The knight takes a pawn and threatens Nc7+, a fork of the king on e8 and the rook on a8.', 'd5c7',
            { ...alt('Nb5', 'Bb5+'), ...ask('c7', 'Where can your knight check the king and attack the rook?', 'A knight on c7 attacks e8 and a8.'),
              ...danger('b2a1', 'If Qxa1, play Qxa1. Your queen guards a1 along the empty first rank.') }),
          m('cxd4', 'Black takes on d4 and hopes you miss the fork.', 'c5d4'),
          m('Nc7+', 'Fork! The knight checks the king on e8 and attacks the rook on a8.', 'c7e8 c7a8', alt('Rb1', 'Qxd4')),
          m('Kd8', 'The king steps toward the knight, but the f4 bishop protects it.', 'd8c7'),
          m('Qxd4+', 'Check on the d-file, and your queen also attacks the queen on b2. The a8 rook isn’t going anywhere.', 'd4d8 d4b2',
            alt('Nxa8', 'Rb1'))],
        plan(['If the queens come off, take back with exd4, then grab the a8 rook.', 'If they block the check, take the queen on b2.', 'Develop Nf3 and Bd3, then castle.'],
          'a8', 'The rook on a8 is still under attack from your knight. The f4 bishop protects that knight.',
          'Why play Qxd4+ before taking the rook?', ['It gets rid of the queen raiding your side', 'It wins the d5 pawn', 'It lets you castle right away'], 0)),
      line('london-kings-indian', 'King’s Indian Setup', 'Black prepares a bishop on g7 with g6.', 0.2,
        [d4, blackNf6, bf4, m('g6', 'Black makes room for the bishop on g7.', 'f8g7'), e3,
          m('Bg7', 'The g7 bishop will look down the long diagonal once the f6 knight moves.', 'g7d4'),
          whiteNf3, blackCastle, m('Be2', 'On e2 the bishop backs up the f3 knight and makes room to castle.', 'e2f3 e1g1', alt('Bd3')),
          m('d6', 'The d6 pawn prepares a push to e5.', 'd6e5'), castle],
        plan(['Play h3 to give the f4 bishop a retreat.', 'Try c4 to control d5.', 'Develop the b1 knight to c3 after c4.'],
          'f4', 'A black pawn on e5 attacks both f4 and d4. Check whether you can take it.',
          'Which pawn push would hit your bishop?', ['e5', 'a5', 'c5'], 0)),
    ],
  },
  {
    id: 'alapin-sicilian', name: 'Alapin Sicilian', shortName: 'Alapin', side: 'w',
    eco: ['B22'], tagline: 'Use c3 to put a second pawn in the center.',
    goldenRules: ['Prepare d4 with c3.', 'Watch for a knight attacking e4.', 'Chase the queen while developing pieces.'],
    variations: [
      line('alapin-d5', '2...d5 Main Line', 'Black hits e4 with the d-pawn.', 0.4,
        [...alapinMain, blackNc6, be2],
        plan(['Castle to get off the e-file.', 'Watch for cxd4 and take back with the c3 pawn when safe.', 'After c3 clears, try Nc3 to chase the queen.'],
          'd4', 'After a trade on d4, your new d-pawn may have no pawn to guard it.',
          'Which developing move attacks the queen once c3 is free?', ['Na3', 'Nc3', 'Bd3'], 1)),
      line('alapin-advance', '2...Nf6 Advance', 'Black attacks e4 with a knight.', 0.35,
        [e4, sicilian, alapin, m('Nf6', 'The knight attacks the loose e4 pawn.', 'f6e4'),
          m('e5', 'Push past the attack and chase the f6 knight.', 'e5f6',
            danger('f6e4', 'A slow move like h3 lets Nxe4 win a pawn.')),
          m('Nd5', 'The knight lands on d5 where the c3 pawn can’t chase it yet.', 'd5c3'),
          m('d4', 'The d4 pawn protects the advanced e5 pawn.', 'd4e5'), cxd4,
          m('Nf3', 'The knight guards e5 before you take back on d4.', 'f3e5 f3d4',
            ask('e5', 'Which advanced pawn needs a guard?', 'The d-pawn is gone, so the knight takes over on e5.')),
          blackNc6, recapture],
        plan(['Play Bc4 to attack the knight on d5.', 'Castle kingside.', 'Bring the b1 knight to c3 to put more pressure on d5.'],
          'e5', 'Black can play d6 to chip away at e5. Check your defenders before moving the f3 knight.',
          'Which bishop move attacks d5?', ['Be2', 'Bd3', 'Bc4'], 2)),
      line('alapin-nc6', '2...Nc6 Center Grab', 'Black gives you time for d4.', 0.25,
        [e4, sicilian, alapin, blackNc6, { ...d4, ...alt('Nf3') }, cxd4, recapture,
          m('d5', 'Black challenges the pawn on e4 before White can castle.', 'd5e4'), takesD5,
          m('Qxd5', 'The queen takes back on d5 and faces your pawn on d4.', 'd5d4'),
          whiteNf3],
        plan(['Play Nc3 to chase the d5 queen.', 'Bring the bishop to e2 or d3.', 'Castle and keep a knight guarding d4.'],
          'd4', 'The queen and c6 knight attack d4. Moving the queen from d1 could drop the pawn.',
          'Which two white pieces guard d4 now?', ['Queen and f3 knight', 'Both bishops', 'King and queen'], 0)),
    ],
  },
  {
    id: 'caro-kann-exchange', name: 'Caro-Kann Exchange', shortName: 'Caro Exchange', side: 'w',
    eco: ['B13'], tagline: 'Trade on d5 and point your bishop at h7.',
    goldenRules: ['Use Bd3 to control f5.', 'Keep d4 protected.', 'Check b7 when Black moves the c8 bishop.'],
    variations: [
      line('caro-classical', 'Classical Exchange', 'Black develops the b8 knight first.', 0.45,
        [...caro, blackNc6, { ...solidC3, ...alt('Nf3') }, blackNf6,
          m('Bf4', 'The bishop takes aim at c7 and controls e5.', 'f4c7 f4e5', alt('Nf3'))],
        plan(['Play Nf3 to guard d4.', 'Castle kingside.', 'Bring the b1 knight to d2 and back up e5.'],
          'b2', 'After Qb6, Black attacks b2. Your c-pawn has moved, so Qb3 can defend it.',
          'Where can the f3 knight land with help from the bishop and d4 pawn?', ['g5', 'h4', 'e5'], 2)),
      line('caro-nf6', 'Early ...Nf6', 'Black brings the c8 bishop to g4.', 0.35,
        [...caro, blackNf6, solidC3, m('Bg4', 'The bishop attacks your queen along g4, f3, e2 and d1.', 'g4d1'),
          m('Qb3', 'Save the queen and attack b7, the pawn the bishop left behind.', 'b3b7', {
            ...alt('Nf3', 'Be2'), ...ask('b7', 'Which pawn did the bishop stop guarding?', 'From c8 the bishop used to guard b7.'),
            ...danger('g4d1', 'Ignore the bishop with h3 and Bxd1 takes your queen.'),
          })],
        plan(['Check for Qc7 or Qb6 defending b7.', 'Bring the g1 knight to f3.', 'Castle before taking extra pawns.'],
          'b3', 'If Black plays Qb6 the queens face each other. Decide whether to trade or defend b3.',
          'Why was Qb3 worth a move?', ['It gives check', 'It escapes the bishop and attacks b7', 'It pins the knight'], 1)),
      line('caro-e6', 'Quiet ...e6', 'Black closes in the c8 bishop with e6.', 0.2,
        [...caro, e6, { ...whiteNf3, ...alt('c3') }, bd6, castle],
        plan(['Support d4 with c3.', 'Develop the c1 bishop to g5 if it can pin a knight.', 'Put the rook on e1 to use the open half of the e-file.'],
          'h2', 'The d6 bishop points at h2. Watch for the queen joining it on c7.',
          'Which knight currently guards h2?', ['The f3 knight', 'The b1 knight', 'Neither knight'], 0)),
    ],
  },
  {
    id: 'open-game-survival', name: 'Open Game Survival', shortName: 'Open Game', side: 'b', starter: true,
    eco: ['C20', 'C23', 'C45', 'C78'], tagline: 'Spot the threat to f7 and get your king castled.',
    goldenRules: ['Guard e5 before chasing the queen.', 'Check the diagonal from c4 to f7.', 'Develop a piece when you block a threat.'],
    variations: [
      line('early-queen', 'Punishing Early Queen', 'White brings the queen straight to h5.', 0.3,
        [e4, e5, m('Qh5', 'The queen attacks e5 and looks down the diagonal to f7.', 'h5e5 h5f7'),
          m('Nc6', 'Guard e5 first so the queen can’t take it with check.', 'c6e5', {
            ...ask('e5', 'Which pawn can the queen take with check and survive?', 'On e5 the queen checks along the e-file. On f7 the king could take her.'),
            ...danger('h5e5', 'Playing g6 too soon allows Qxe5+ and the rook on h8 is next.', {
              title: 'Save the pawn first', wrongSan: 'g6', punishment: ['Qxe5+', 'Qe7', 'Qxh8'],
              lesson: 'Moving the g7 pawn opened the diagonal from e5 to your rook.',
            }),
          }), bc4,
          m('g6', 'Now the pawn on g6 blocks the diagonal to f7 and attacks the queen.', 'g6h5',
            danger('h5f7', 'A careless Nf6 lets White play Qxf7 mate.')),
          m('Qf3', 'The queen has found a new path to f7 along the f-file.', 'f3f7'),
          m('Nf6', 'Block the queen on f6 and bring a knight into play.', 'g8f6',
            danger('f3f7', 'If you play Bg7 first, Qxf7 is mate.')),
          m('Ne2', 'White moves the g1 knight to e2 to make room for castling.', 'e1g1'),
          m('Bg7', 'The bishop comes to g7 and clears f8 for the king.', 'e8g8', alt('d6')),
          castle, blackCastle],
        plan(['Use d6 to support e5.', 'Develop the c8 bishop to g4 if it hits the queen.', 'Look for Nd4 to chase the queen on f3.'],
          'f7', 'Before moving the f6 knight, check whether the queen and bishop still attack f7.',
          'Which knight jump attacks the queen on f3?', ['Nb4', 'Nd4', 'Nh5'], 1)),
      line('scholars-mate', 'Stopping Scholar’s Mate', 'White starts with Bc4 and brings the queen to f3.', 0.25,
        [e4, e5, bc4, m('Nc6', 'Guard the e5 pawn and prepare to block a queen attack on f7.', 'c6e5', alt('Nf6')),
          m('Qf3', 'The queen and bishop both aim at f7.', 'f3f7 c4f7'),
          m('Nf6', 'The knight cuts the queen off from f7 and attacks e4.', 'f6e4', {
            ...ask('f7', 'Which pawn is one move away from checkmate?', 'The c4 bishop would protect a queen on f7.'),
            ...danger('f3f7', 'Copying White with Bc5 allows Qxf7 mate.', {
              title: 'Scholar’s Mate', wrongSan: 'Bc5', punishment: ['Qxf7#'],
              lesson: 'The king can’t capture the queen because the c4 bishop protects her.',
            }),
          }), m('Ne2', 'White clears g1 for castling and keeps the f-file clear for the queen.', 'e1g1'),
          { ...bc5, ...alt('d6') }, quiet, d6,
          m('O-O', 'White castles and forgets the queen on f3 and the knight behind it on e2.', 'e1g1'),
          m('Bg4', 'Attack the queen on f3. The knight on e2 is stuck behind it on the same diagonal.', 'g4f3 g4e2', {
            ...alt('O-O'), ...ask('g4', 'Where can your bishop attack the queen on f3?', 'From g4 the bishop hits f3, with the knight on e2 behind it.'),
          })],
        plan(['If the queen goes to g3, h5 chases it again and Bxe2 wins the knight.', 'Keep the f6 knight in the queen’s way until she leaves the f-file.', 'Castle once you’ve won material.'],
          'g7', 'If the queen lands on g3 she also eyes g7. Check it before you take on e2.',
          'What is stuck behind the queen on the g4 diagonal?', ['The a1 rook', 'The c4 bishop', 'The e2 knight'], 2)),
      line('scotch-solid', 'Scotch Game Solid', 'White pushes d4 on move three.', 0.25,
        [e4, e5, nf3, nc6, m('d4', 'White attacks e5 with a second piece and opens the center.', 'd4e5'),
          exd4, nxd4, { ...knights, ...alt('Bc5') }, whiteNc3,
          m('Bb4', 'Pin the c3 knight to the king on e1 so it can’t take on e4.', 'b4c3',
            ask('e1', 'Which piece behind the c3 knight makes this a pin?', 'Moving the knight would expose the king on e1.')),
          m('Nxc6', 'White trades the d4 knight for the knight on c6.', 'd4c6'),
          m('bxc6', 'The b7 pawn takes back on c6 and supports a push to d5.', 'c6d5', alt('dxc6'))],
        plan(['Castle before the e-file opens further.', 'Challenge e4 with d5.', 'Look down the open b-file for a rook move to b8.'],
          'b4', 'If White plays a3, decide between Bxc3+ and retreating the bishop.',
          'Which push uses the new pawn on c6?', ['d5', 'h5', 'a5'], 0)),
      line('ruy-lopez-morphy', 'Ruy Lopez Morphy', 'White attacks your c6 knight with Bb5.', 0.2,
        [e4, e5, nf3, nc6, m('Bb5', 'The bishop attacks the knight that guards e5.', 'b5c6'),
          m('a6', 'Ask the b5 bishop to retreat or trade for the c6 knight.', 'a6b5', alt('Nf6')),
          m('Ba4', 'The bishop retreats to a4 and still attacks c6.', 'a4c6'), { ...blackNf6, ...alt('d6') },
          castle, { ...be7, ...alt('b5') }, m('Re1', 'The rook on e1 guards e4, freeing the f3 knight to take on e5.', 'e1e4'),
          m('b5', 'Chase the a4 bishop away before it can trade off the guard of e5.', 'b5a4',
            danger('f3e5', 'After a slow h6, Bxc6 dxc6 Nxe5 wins a pawn.'))],
        plan(['After Bb3, support e5 with d6.', 'Castle kingside.', 'Use Na5 to chase the bishop if e5 is safe.'],
          'e5', 'Moving the c6 knight can let Nxe5 win a pawn. Add a defender first.',
          'Which pawn move gives e5 another guard?', ['c5', 'd6', 'g6'], 1)),
    ],
  },
  {
    id: 'two-knights-defense', name: 'Two Knights Defense', shortName: 'Two Knights', side: 'b',
    eco: ['C55', 'C56', 'C58'], tagline: 'Meet Bc4 with Nf6 and be ready for Ng5.',
    goldenRules: ['Answer Ng5 with d5.', 'After exd5 chase the bishop with Na5.', 'Castle before opening more files.'],
    variations: [
      line('fried-liver', 'Defeating the Fried Liver', 'The knight joins the bishop in attacking f7.', 0.35,
        [...italian, { ...knights, ...alt('Bc5') }, m('Ng5', 'The knight and bishop gang up on f7.', 'g5f7 c4f7'),
          m('d5', 'Block the bishop’s path to f7 and attack it with the d5 pawn.', 'd5c4', {
            ...ask('d5', 'Where can a pawn cut the bishop off from f7?', 'A pawn on d5 blocks the c4 bishop and attacks e4.'),
            ...danger('g5f7', 'After h6, Nxf7 forks your queen and rook.'),
          }), m('exd5', 'White takes on d5 and tempts the f6 knight to take back.', 'e4d5'),
          m('Na5', 'Chase the c4 bishop with the c6 knight. Leave the f6 knight where it is.', 'a5c4',
            danger('g5f7', 'After Nxd5, Nxf7 drags your king into the open.', {
              title: 'The Fried Liver', wrongSan: 'Nxd5', punishment: ['Nxf7', 'Kxf7', 'Qf3+'],
              lesson: 'The queen checks on f3 and attacks the d5 knight. Your king has lost castling rights.',
            })),
          m('Bb5+', 'The bishop checks along b5, c6 and d7.', 'b5e8'),
          m('c6', 'Block the check on c6 and attack the b5 bishop.', 'c6b5'),
          m('dxc6', 'White takes on c6 and threatens to capture again on b7.', 'c6b7'),
          m('bxc6', 'Win back the pawn on c6 and chase the b5 bishop again.', 'c6b5')],
        plan(['After the bishop retreats, try h6 to chase the knight.', 'Develop the f8 bishop to e7.', 'Castle and look for a safe route back for the a5 knight.'],
          'f7', 'If the bishop comes back to c4, check whether Nxf7 works before moving another pawn.',
          'Which white piece is under attack right now?', ['The g5 knight', 'The d1 queen', 'The b5 bishop'], 2)),
      line('quiet-italian', 'Quiet Italian', 'White protects e4 with d3.', 0.3,
        [...italian, { ...knights, ...alt('Bc5') }, quiet, { ...bc5, ...alt('Be7') }, castle, { ...d6, ...alt('O-O') }, m('c3', 'White prepares to chase the c5 bishop with d4.', 'd3d4 c3d4'), blackCastle],
        plan(['Bring the c8 bishop to g4 if the pin helps.', 'Consider a6 to give the bishop a7.', 'Watch for d4 and count attackers on e5.'],
          'c5', 'White’s d4 push attacks both the bishop on c5 and the pawn on e5.',
          'Which move is White preparing with c3?', ['d4', 'b3', 'h4'], 0)),
      line('scotch-gambit', 'Scotch Gambit Counter', 'White opens the center with d4 instead of guarding e4.', 0.2,
        [...italian, { ...knights, ...alt('Bc5') }, m('d4', 'White challenges e5 and offers the d4 pawn.', 'd4e5'), exd4, castle,
          m('Nxe4', 'The knight takes the loose e4 pawn. Expect a rook on e1.', 'f6e4', alt('Bc5')),
          m('Re1', 'The rook pins the knight on e4 to the king on e8.', 'e1e4'),
          m('d5', 'Defend the pinned knight on e4 and attack the bishop on c4.', 'd5e4 d5c4',
            danger('e1e4', 'A slow a6 lets Rxe4+ win the knight.'))],
        plan(['If Bxd5, check whether Qxd5 is safe.', 'Develop the f8 bishop to e7.', 'Castle to break the pin on e4.'],
          'e4', 'When the d5 pawn moves, the e4 knight may lose its only guard.',
          'What makes the d5 push so useful?', ['It checks the king', 'It guards e4 and attacks c4', 'It attacks the rook'], 1)),
      line('four-knights', 'Four Knights Solid', 'White develops both knights before moving the d-pawn.', 0.15,
        [...italian, { ...knights, ...alt('Bc5') }, whiteNc3, { ...bc5, ...alt('Bb4') }, quiet, { ...d6, ...alt('O-O') }, castle, blackCastle],
        plan(['Pin the f3 knight with Bg4 if safe.', 'Consider Nd4 to attack f3.', 'Keep the c5 bishop safe from Na4.'],
          'd5', 'White can play Nd5 and attack f6. Check what happens if the f6 knight trades.',
          'Which white knight can jump to d5?', ['The f3 knight', 'Both knights', 'The c3 knight'], 2)),
    ],
  },
  {
    id: 'queens-pawn-defense', name: "Queen's Pawn Defense", shortName: 'Queen’s Pawn', side: 'b', starter: true,
    eco: ['D30', 'D00', 'D04', 'D10'], tagline: 'Hold d5 and challenge White’s center with c5.',
    goldenRules: ['Keep d5 defended.', 'Try c5 before blocking the c-pawn with Nc6.', 'Find a job for the c8 bishop.'],
    variations: [
      line('queens-gambit-declined', 'Queen’s Gambit Declined', 'White offers the c4 pawn on move two.', 0.35,
        [d4, d5, m('c4', 'White wants to trade the c4 pawn for your center pawn on d5.', 'c4d5'),
          { ...e6, ...alt('c6', 'dxc4') }, whiteNc3, blackNf6,
          m('Bg5', 'The bishop pins the f6 knight to the queen on d8.', 'g5f6'),
          m('Be7', 'The bishop breaks the pin on f6 and clears f8 for castling.', 'e7f6 e8g8', alt('Nbd7')),
          e3, blackCastle, whiteNf3, m('Nbd7', 'Use the b8 knight to support f6 and prepare c5.', 'd7f6 d7c5', alt('c5'))],
        plan(['Challenge d4 with c5.', 'If White takes on d5, consider exd5.', 'Free the c8 bishop with b6 and Bb7 when safe.'],
          'd5', 'White can attack d5 with both c4 and Nc3. Keep a pawn ready to recapture.',
          'Why develop the knight to d7?', ['It leaves the c-pawn free', 'It attacks the g5 bishop', 'It gives check'], 0)),
      line('london-counter', 'Crushing the London', 'White brings the bishop to f4 before e3.', 0.35,
        [...london, { ...blackNf6, ...alt('c5') }, e3, { ...c5, ...alt('e6') }, solidC3, blackNc6, nd2, e6, ngf3,
          m('Bd6', 'Offer to trade off the f4 bishop that guards e5.', 'd6f4', alt('Be7'))],
        plan(['If Bxd6, take back with Qxd6.', 'Castle kingside.', 'Look for cxd4 when it leaves White with a weak pawn.'],
          'd6', 'White can take your bishop on d6. Keep the queen ready to recapture.',
          'What does Bxd6 let you develop with a capture?', ['The c8 bishop', 'The queen', 'The a8 rook'], 1)),
      line('colle-counter', 'Colle System Counter', 'White plays e3 with the c1 bishop still at home.', 0.2,
        [d4, d5, whiteNf3, { ...blackNf6, ...alt('c5') }, e3, { ...e6, ...alt('Bf5', 'c5') }, bd3, c5, solidC3, blackNc6, castle,
          { ...bd6, ...alt('Be7') }],
        plan(['Castle kingside.', 'Watch for Nbd2 followed by e4.', 'If White pushes e4, count captures starting with dxe4.'],
          'h7', 'The d3 bishop aims at h7. Watch for Ng5 if the f6 knight moves.',
          'Which white pawn push opens the c1 bishop’s diagonal?', ['a4', 'h3', 'e4'], 2)),
      line('blackmar-diemer', 'Blackmar-Diemer Refutation', 'White offers e4 and then f3 for quick development.', 0.1,
        [d4, d5, e4, m('dxe4', 'Accept the pawn on e4 and make White show how to win it back.', 'd5e4', alt('e6', 'c6')),
          whiteNc3, m('Nf6', 'The f6 knight protects the extra pawn on e4.', 'f6e4',
            ask('e4', 'Which pawn is the c3 knight trying to win back?', 'Your knight on f6 now guards e4.')),
          m('f3', 'White attacks e4 again and wants an open f-file for the rook.', 'f3e4'),
          m('exf3', 'Take on f3 before White can win back the e4 pawn.', 'e4f3'),
          m('Nxf3', 'The knight develops to f3 and clears the way for castling.', 'f3e5'),
          m('Bf5', 'Get the bishop out to f5 before playing e6.', 'f5e4', alt('Bg4', 'e6')), m('Bc4', 'White points the bishop at f7 before castling.', 'c4f7'),
          m('e6', 'Block the c4 bishop’s attack on f7 and guard the bishop on f5.', 'e6f5',
            danger('c4f7', 'After a slow a6, Ne5 adds a second attacker to f7.'))],
        plan(['Get the f8 bishop to e7.', 'Castle before hunting another pawn.', 'Challenge d4 with c5 once your king is safe.'],
          'f7', 'White can castle and bring a rook to the open f-file. Keep the e6 pawn blocking the bishop.',
          'Which move clears the last square you need to castle?', ['Be7', 'Nc6', 'c5'], 0)),
    ],
  },
  {
    id: 'sicilian-defense', name: 'Sicilian Defense', shortName: 'Sicilian', side: 'b',
    eco: ['B20', 'B22', 'B23', 'B56'], tagline: 'Trade a wing pawn for a center pawn and put pressure on the c-file.',
    goldenRules: ['Watch for d4.', 'Use e6 to block a bishop on c4.', 'Get the king safe before launching a pawn attack.'],
    variations: [
      line('bowdler', 'Punishing the Bowdler', 'White plays Bc4 before developing a knight.', 0.35,
        [e4, sicilian, bc4, m('e6', 'Block the diagonal to f7 and prepare to chase the bishop with d5.', 'e6d5', {
          ...ask('d5', 'Where can a pawn attack the bishop and e4 together?', 'A pawn on d5 attacks both c4 and e4.'), ...alt('Nc6'),
        }), whiteNc3, blackNc6, whiteNf3,
          m('Nf6', 'Develop the knight so it backs up the d5 square before you push.', 'f6d5 f6e4', {
            ...ask('d5', 'Which center square does Nf6 guard before your pawn break?', 'With Nf6 and the queen both guarding d5, White cannot win the pawn.'), ...alt('a6', 'd6'),
          }),
          castle, m('d5', 'Strike the center and attack both the c4 bishop and the e4 pawn with tempo.', 'd5c4 d5e4', {
            ...alt('Be7'),
          }),
          takesD5, m('exd5', 'Take back with the e-pawn, keep the bishop under fire, and open the diagonal for c8.', 'd5c4 c8g4',
            danger('c4b5', 'After Bb5, calmly play Be7 and castle — your center and piece activity are great.'))],
        plan(['Play Be7 and castle kingside right away.', 'Keep pressure on the center with your active bishops.', 'Use the open e-file and c-file for your rooks.'],
          'd5', 'Your d5 pawn is well defended by Nf6 and Qd8, so White’s c4 bishop must retreat and lose time.',
          'Why did you play Nf6 before pushing d5?', ['To threaten checkmate on h2', 'So Nf6 and Qd8 both defend d5', 'To pin the c3 knight'], 1), true),
      line('open-sicilian', 'Open Sicilian Classical', 'White plays Nf3 and trades on d4.', 0.3,
        [e4, sicilian, whiteNf3, { ...blackNc6, ...alt('d6', 'e6') }, d4, cxd4, nxd4,
          { ...knights, ...alt('e6') }, whiteNc3,
          m('d6', 'Cover e5 and let the c8 bishop out.', 'd6e5 c8g4', alt('e5', 'e6')),
          be2, m('e5', 'Attack the d4 knight and grab space. The d5 square needs extra care now.', 'e5d4', alt('e6'))],
        plan(['Develop the f8 bishop to e7.', 'Castle kingside.', 'Keep the f6 knight ready to trade a white knight on d5.'],
          'd5', 'Neither the c-pawn nor the e-pawn can chase a knight from d5 anymore.',
          'Where would White like to park a knight?', ['a4', 'h3', 'd5'], 2)),
      line('sicilian-alapin', 'Alapin Counter', 'White prepares d4 with c3.', 0.2,
        [...alapinMain, { ...e6, ...alt('Nc6') }, be2, { ...blackNc6, ...alt('Be7') }],
        plan(['Develop the bishop to e7 and castle.', 'Consider cxd4 to leave White with an isolated d-pawn.', 'Find a retreat for the queen before Nc3.'],
          'd5', 'After cxd4 cxd4, White can play Nc3 and attack your queen.',
          'What changes when White’s c3 pawn takes on d4?', ['The b1 knight can reach c3', 'Black loses castling rights', 'White gives check'], 0)),
      line('grand-prix', 'Grand Prix Counter', 'White plays Nc3 and pushes the f-pawn to f4.', 0.15,
        [e4, sicilian, whiteNc3, { ...blackNc6, ...alt('d6', 'e6') },
          m('f4', 'White wants to push f5 and open lines near your king.', 'f4f5'),
          m('g6', 'Make a home on g7 for the bishop and control f5.', 'g6f5 f8g7', alt('e6')),
          whiteNf3, m('Bg7', 'The bishop on g7 looks down the long diagonal at c3.', 'g7c3'),
          bc4, m('e6', 'Block the bishop’s path to f7 and prepare d5.', 'e6d5'), castle, m('Nge7', 'Use the g8 knight to back up d5 and make room to castle.', 'e7d5 e8g8',
            ask('d5', 'Which pawn push can chase the c4 bishop?', 'Your e7 knight and e6 pawn both support d5.'))],
        plan(['Castle once you have checked for f5.', 'Look for d5 to chase the c4 bishop.', 'Keep the g7 bishop near your king.'],
          'f5', 'A white pawn on f5 attacks e6 and g6. Check whether d5 gives you a stronger threat.',
          'Which central push hits both c4 and e4?', ['d6', 'd5', 'b5'], 1)),
    ],
  },
];
