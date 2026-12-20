import { Chess } from 'chess.js';
import { AUTH_REPERTOIRE } from '../src/data/repertoire';
import { compileRepertoire } from '../src/engine/compiler';

const errors: string[] = [];
const cards = new Set<string>();
let variations = 0;
let ideaChecks = 0;
let trapDemos = 0;

function check(ok: boolean, message: string) {
  if (!ok) errors.push(message);
}

function square(value: string, context: string) {
  check(/^[a-h][1-8]$/.test(value), `${context}: invalid square ${value}`);
}

function play(board: Chess, san: string, context: string) {
  const legal = board.moves().includes(san);
  check(legal, `${context}: invalid SAN ${san} in ${board.fen()}`);
  if (legal) board.move(san, { strict: true });
  return legal;
}

check(AUTH_REPERTOIRE.length === 8, 'Expected 8 openings');
for (const opening of AUTH_REPERTOIRE) {
  check(opening.variations.length > 0, `${opening.id}: no variations`);
  for (const line of opening.variations) {
    variations++;
    const board = new Chess();
    const label = `${opening.id}/${line.id}`;
    const plan = line.plan;
    square(plan.dangerSquare, label);
    check(plan.goals.length === 3 && plan.goals.every(Boolean) && !!plan.dangerNote &&
      !!plan.question && plan.answers.length === 3 && plan.answers.every(Boolean) &&
      !!plan.answers[plan.correctIndex], `${label}: incomplete plan`);
    let studentChecks = 0;
    for (const [i, move] of line.moves.entries()) {
      const context = `${label} ply ${i + 1} (${move.san})`;
      const student = board.turn() === opening.side;
      const plans = move.arrows ?? [];
      const threats = move.threatArrows ?? [];
      check(!!move.why && /[a-h][1-8]/.test(move.why), `${context}: missing square in explanation`);
      check(!student || (plans.length >= 1 && plans.length <= 2), `${context}: expected 1–2 plans`);
      check(plans.length + threats.length <= 3, `${context}: too many arrows`);
      check(plans.every(a => a.kind === 'plan') && threats.every(a => a.kind === 'threat'),
        `${context}: wrong arrow kind`);
      check(!move.watchOut || threats.length > 0, `${context}: missing threat arrow`);
      for (const arrow of [...plans, ...threats]) {
        square(arrow.from, context);
        square(arrow.to, context);
      }
      if (move.ideaCheck) {
        square(move.ideaCheck.targetSquare, context);
        ideaChecks++;
        if (student) studentChecks++;
      }
      const beforeFen = board.fen();
      for (const san of move.acceptableAlternatives ?? []) {
        check(san !== move.san, `${context}: duplicate alternative`);
        play(new Chess(beforeFen), san, context + ' alternative');
      }
      if (move.trapDemo) {
        trapDemos++;
        const demo = new Chess(beforeFen);
        const { wrongSan, punishment } = move.trapDemo;
        check(wrongSan !== move.san && punishment.length > 0, `${context}: incomplete trap`);
        for (const san of [wrongSan, ...punishment]) {
          if (!play(demo, san, context + ' trap')) break;
        }
      }
      if (!play(board, move.san, context)) break;
    }
    check(studentChecks >= 2, `${label}: fewer than two student idea checks`);
  }
}
check(variations === 30, 'Expected 30 variations');
if (errors.length) throw new Error(errors.join('\n'));

const compiled = compileRepertoire(AUTH_REPERTOIRE);
for (const line of Object.values(compiled.variationById)) {
  for (const id of line.studentCardIds) cards.add(id);
}
console.log(`${compiled.openings.length} openings, ${variations} variations, ${cards.size} unique student cards, ` +
  `${ideaChecks} idea checks, ${trapDemos} trap demos`);
