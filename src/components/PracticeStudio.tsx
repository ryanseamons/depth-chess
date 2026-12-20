import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Lightbulb,
  Map as MapIcon,
  Repeat,
  RotateCcw,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  BoardArrow,
  Color,
  CompiledMove,
  CompiledOpening,
  CompiledRepertoire,
  CompiledVariation,
  HeatLevel,
  OutlineNode,
  ProgressStore,
  ReviewGrade,
  Square,
  StudioMode,
} from '../types';
import {
  getCardHeatLevel,
  getDueQueue,
  getVariationHeat,
  recordBlitzScore,
  reviewCard,
} from '../engine/srs';
import { getBranchQuiz, pickSparOpponentMove } from '../engine/spar';
import { playSound } from '../utils/sound';
import { ChessBoard, type WrongAttempt } from './ChessBoard';
import { CoachText } from './CoachText';
import { HEAT_LABELS, HeatPill } from './HeatBadge';
import { OutlineView } from './OutlineView';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function normalizeFenLocal(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

function makeCardIdLocal(openingId: string, side: Color, positionKey: string): string {
  return `${openingId}:${side}:${positionKey}`;
}

interface PracticeStudioProps {
  repertoire: CompiledRepertoire;
  store: ProgressStore;
  openingId: string;
  variationId: string;
  mode: StudioMode;
  globalDueSession?: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onChangeMode: (mode: StudioMode) => void;
  onSelectOpening: (openingId: string, variationId?: string) => void;
  onSelectVariation: (variationId: string) => void;
  onUpdateStore: (updater: (prev: ProgressStore) => ProgressStore) => void;
}

interface DrillCardItem {
  cardId: string;
  opening: CompiledOpening;
  variation: CompiledVariation;
  move: CompiledMove;
  prevMove: CompiledMove | null;
  heatBefore: HeatLevel;
  askIdeaCheck: boolean;
}

function comboToGlowLevel(combo: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (combo >= 15) return 5;
  if (combo >= 10) return 4;
  if (combo >= 6) return 3;
  if (combo >= 3) return 2;
  if (combo >= 1) return 1;
  return 0;
}

export function PracticeStudio({
  repertoire,
  store,
  openingId,
  variationId,
  mode,
  globalDueSession = false,
  soundEnabled,
  onToggleSound,
  onChangeMode,
  onSelectOpening,
  onSelectVariation,
  onUpdateStore,
}: PracticeStudioProps) {
  const opening = repertoire.openingById[openingId] ?? repertoire.openings[0];
  const variation =
    opening.variations.find((v) => v.id === variationId) ?? opening.variations[0];

  const [flipped, setFlipped] = useState(false);
  const [highlightedSquare, setHighlightedSquare] = useState<Square | null>(null);
  const [correctFlash, setCorrectFlash] = useState<{ square: Square; nonce: number } | null>(null);
  const [wrongAttempt, setWrongAttempt] = useState<WrongAttempt | null>(null);
  const flashNonceRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Reset flip when switching opening
  useEffect(() => {
    setFlipped(false);
  }, [opening.id]);

  // =========================================================================
  // OUTLINE STATE
  // =========================================================================
  const [outlineNode, setOutlineNode] = useState<OutlineNode | null>(null);
  const [previewNode, setPreviewNode] = useState<OutlineNode | null>(null);

  useEffect(() => {
    if (mode !== 'outline') return;
    // Select branch node of active variation
    const findBranch = (nodes: OutlineNode[]): OutlineNode | null => {
      for (const n of nodes) {
        if (n.primaryVariationId === variation.id && n.branchLabel) return n;
        const found = findBranch(n.children);
        if (found) return found;
      }
      return null;
    };
    const found = findBranch(opening.tree) ?? opening.tree[0] ?? null;
    setOutlineNode(found);
    setPreviewNode(null);
  }, [mode, opening, variation.id]);

  const outlineStep = useCallback(
    (delta: -1 | 1) => {
      if (mode !== 'outline') return;
      const moves = variation.moves;
      if (moves.length === 0) return;
      const curPly = outlineNode?.ply ?? 0;
      const nextPly = Math.max(1, Math.min(moves.length, curPly + delta));
      const targetMove = moves[nextPly - 1];
      const findByKey = (nodes: OutlineNode[]): OutlineNode | null => {
        for (const n of nodes) {
          if (n.ply === targetMove.ply && n.uci === targetMove.uci && n.variationIds.includes(variation.id)) {
            return n;
          }
          const sub = findByKey(n.children);
          if (sub) return sub;
        }
        return null;
      };
      const node = findByKey(opening.tree);
      if (node) {
        setOutlineNode(node);
        playSound('move', 0.25);
      }
    },
    [mode, variation, outlineNode, opening.tree]
  );

  useEffect(() => {
    if (mode !== 'outline') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        outlineStep(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        outlineStep(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, outlineStep]);

  // =========================================================================
  // LEARN MODE STATE (Guided arrows -> Unaided replay -> "What now?" quiz)
  // =========================================================================
  const [learnStage, setLearnStage] = useState<'guided' | 'recall' | 'plan'>('guided');
  const [learnPly, setLearnPly] = useState(0); // number of moves played so far
  const [learnHintOn, setLearnHintOn] = useState(false);
  const [learnFeedback, setLearnFeedback] = useState<{
    tone: 'neutral' | 'good' | 'warn' | 'bad';
    title: string;
    body: string;
    watchOut?: string;
    threatArrows?: BoardArrow[];
  } | null>(null);
  const [trapPlayback, setTrapPlayback] = useState<{
    active: boolean;
    fen: string;
    lastMove: { from: Square; to: Square } | null;
    caption: string;
    arrows: BoardArrow[];
  } | null>(null);
  const [planAnswerIdx, setPlanAnswerIdx] = useState<number | null>(null);

  const startLearnStage = useCallback(
    (stage: 'guided' | 'recall', targetVar: CompiledVariation) => {
      clearTimers();
      setLearnStage(stage);
      setLearnPly(0);
      setLearnHintOn(false);
      setTrapPlayback(null);
      setPlanAnswerIdx(null);
      setLearnFeedback({
        tone: 'neutral',
        title: stage === 'guided' ? `Guided: ${targetVar.name}` : 'Now from memory — no arrows',
        body:
          stage === 'guided'
            ? targetVar.moves[0]?.isStudentMove
              ? targetVar.moves[0].why
              : `Watch how the opponent starts (${targetVar.spotCue}).`
            : 'Replay the full variation on your own to lock it in.',
      });

      // If opponent moves first (Black repertoire), auto-play ply 1 after brief pause
      if (targetVar.moves[0] && !targetVar.moves[0].isStudentMove) {
        schedule(() => {
          setLearnPly(1);
          playSound('move');
          const studentMove = targetVar.moves[1];
          if (studentMove) {
            setLearnFeedback({
              tone: 'neutral',
              title: stage === 'guided' ? `Your move (${studentMove.san})` : 'Your turn',
              body: stage === 'guided' ? studentMove.why : `Opponent played ${targetVar.moves[0].san}. Play the book response.`,
              watchOut: stage === 'guided' ? studentMove.watchOut : undefined,
            });
          }
        }, 360);
      }
    },
    [clearTimers, schedule]
  );

  useEffect(() => {
    if (mode === 'learn') {
      startLearnStage('guided', variation);
    }
  }, [mode, variation, startLearnStage]);

  const runTrapDemo = useCallback(
    (move: CompiledMove) => {
      if (!move.trapDemo) return;
      clearTimers();
      const demo = move.trapDemo;
      const game = new Chess(move.beforeFen);
      const sequence = [demo.wrongSan, ...demo.punishment];
      setTrapPlayback({
        active: true,
        fen: move.beforeFen,
        lastMove: null,
        caption: `Trap preview: What happens if you play ${demo.wrongSan}??`,
        arrows: [],
      });

      sequence.forEach((san, i) => {
        schedule(() => {
          const played = game.move(san);
          if (!played) return;
          playSound(played.captured ? 'capture' : 'move', 0.32);
          setTrapPlayback({
            active: true,
            fen: game.fen(),
            lastMove: { from: played.from, to: played.to },
            caption:
              i === 0
                ? `Mistake: ${demo.wrongSan}??`
                : i === sequence.length - 1
                  ? `${played.san}! ${demo.lesson}`
                  : `Punishment: ${played.san}`,
            arrows: [{ from: played.from, to: played.to, kind: 'threat' }],
          });
        }, 450 + i * 950);
      });

      schedule(() => {
        setTrapPlayback(null);
      }, 450 + sequence.length * 950 + 1800);
    },
    [clearTimers, schedule]
  );

  // =========================================================================
  // DRILL MODE STATE (FSRS Active Recall + ~1-in-5 Idea Check)
  // =========================================================================
  const [drillQueue, setDrillQueue] = useState<DrillCardItem[]>([]);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillAttempts, setDrillAttempts] = useState(0);
  const [drillHintUsed, setDrillHintUsed] = useState(false);
  const [drillCardStartMs, setDrillCardStartMs] = useState(Date.now());
  const [drillIdeaSolved, setDrillIdeaSolved] = useState(false);
  const [drillStepFen, setDrillStepFen] = useState<string | null>(null);
  const [drillLastMove, setDrillLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [drillFeedback, setDrillFeedback] = useState<{
    tone: 'neutral' | 'good' | 'warn' | 'bad';
    title: string;
    body: string;
    arrows?: BoardArrow[];
  } | null>(null);
  const [drillDoneSummary, setDrillDoneSummary] = useState<{
    total: number;
    cleanFirstTry: number;
    heatUps: Array<{ san: string; opening: string; from: HeatLevel; to: HeatLevel }>;
    watchMove: { san: string; why: string } | null;
  } | null>(null);

  const buildDrillQueue = useCallback((): DrillCardItem[] => {
    const items: DrillCardItem[] = [];
    const seenCardIds = new Set<string>();

    const pushFromMove = (op: CompiledOpening, v: CompiledVariation, moveIdx: number) => {
      const mv = v.moves[moveIdx];
      const cardId = makeCardIdLocal(op.id, op.side, mv.beforeKey);
      if (seenCardIds.has(cardId)) return;
      seenCardIds.add(cardId);
      const prevMove = moveIdx > 0 ? v.moves[moveIdx - 1] : null;
      const heatBefore = getCardHeatLevel(store.reviews[cardId]);
      const askIdeaCheck = Boolean(mv.ideaCheck) && (items.length + 1) % 4 === 0;
      items.push({ cardId, opening: op, variation: v, move: mv, prevMove, heatBefore, askIdeaCheck });
    };

    if (globalDueSession) {
      const due = getDueQueue(repertoire, store).slice(0, 14);
      for (const d of due) {
        const op = repertoire.openingById[d.openingId];
        const v = repertoire.variationById[d.variationId];
        if (!op || !v) continue;
        const idx = v.moves.findIndex((m) => m.isStudentMove && m.beforeKey === d.positionKey);
        if (idx !== -1) pushFromMove(op, v, idx);
      }
    } else {
      // Drill the selected variation (prioritizing due cards, then all student moves in the variation)
      const dueInVar = new Set(
        getDueQueue(repertoire, store, { openingId: opening.id, variationId: variation.id }).map(
          (d) => d.cardId
        )
      );
      const studentIndices = variation.moves
        .map((m, idx) => (m.isStudentMove ? idx : -1))
        .filter((i) => i !== -1);

      // Put due moves first, then remaining moves in sequence
      const ordered = [
        ...studentIndices.filter((i) =>
          dueInVar.has(makeCardIdLocal(opening.id, opening.side, variation.moves[i].beforeKey))
        ),
        ...studentIndices.filter(
          (i) =>
            !dueInVar.has(makeCardIdLocal(opening.id, opening.side, variation.moves[i].beforeKey))
        ),
      ];
      for (const idx of ordered) {
        pushFromMove(opening, variation, idx);
      }
    }

    return items;
  }, [globalDueSession, opening, variation, repertoire, store]);

  const presentDrillCard = useCallback(
    (item: DrillCardItem | undefined) => {
      clearTimers();
      setDrillAttempts(0);
      setDrillHintUsed(false);
      setDrillIdeaSolved(!item?.askIdeaCheck);
      setDrillCardStartMs(Date.now());
      if (!item) return;

      // Animate opponent's preceding move smoothly when available
      if (item.prevMove) {
        setDrillStepFen(item.prevMove.beforeFen);
        setDrillLastMove(null);
        schedule(() => {
          setDrillStepFen(item.move.beforeFen);
          setDrillLastMove({ from: item.prevMove!.from, to: item.prevMove!.to });
          playSound('move', 0.28);
        }, 280);
      } else {
        setDrillStepFen(item.move.beforeFen);
        setDrillLastMove(null);
      }

      if (item.askIdeaCheck && item.move.ideaCheck) {
        setDrillFeedback({
          tone: 'neutral',
          title: 'Idea Check — Tap a square',
          body: item.move.ideaCheck.prompt,
        });
      } else {
        setDrillFeedback({
          tone: 'neutral',
          title: `${item.opening.shortName} · ${item.variation.name}`,
          body: item.prevMove
            ? `Opponent played ${item.prevMove.san}. Find your book move.`
            : 'Play the opening move.',
        });
      }
    },
    [clearTimers, schedule]
  );

  const drillStatsRef = useRef<{
    clean: number;
    heatUps: Array<{ san: string; opening: string; from: HeatLevel; to: HeatLevel }>;
    watchMove: { san: string; why: string } | null;
  }>({ clean: 0, heatUps: [], watchMove: null });

  const startDrillSession = useCallback(() => {
    const queue = buildDrillQueue();
    drillStatsRef.current = { clean: 0, heatUps: [], watchMove: null };
    setDrillQueue(queue);
    setDrillIdx(0);
    setDrillDoneSummary(null);
    presentDrillCard(queue[0]);
  }, [buildDrillQueue, presentDrillCard]);

  useEffect(() => {
    if (mode === 'drill') {
      startDrillSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, opening.id, variation.id, globalDueSession]);

  // =========================================================================
  // 60s BLITZ STATE
  // =========================================================================
  const [blitzActive, setBlitzActive] = useState(false);
  const [blitzSeconds, setBlitzSeconds] = useState(60);
  const [blitzScore, setBlitzScore] = useState(0);
  const [blitzCombo, setBlitzCombo] = useState(0);
  const [blitzMaxCombo, setBlitzMaxCombo] = useState(0);
  const [blitzCorrect, setBlitzCorrect] = useState(0);
  const [blitzMisses, setBlitzMisses] = useState(0);
  const [blitzPool, setBlitzPool] = useState<DrillCardItem[]>([]);
  const [blitzCurrent, setBlitzCurrent] = useState<DrillCardItem | null>(null);
  const [blitzFen, setBlitzFen] = useState(START_FEN);
  const [blitzLastMove, setBlitzLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [blitzNote, setBlitzNote] = useState('Hit Start to run 60 seconds of rapid-fire opening reps.');
  const [blitzFinished, setBlitzFinished] = useState(false);
  const [comboPopKey, setComboPopKey] = useState(0);

  const buildBlitzPool = useCallback((): DrillCardItem[] => {
    const pool: DrillCardItem[] = [];
    const seen = new Set<string>();
    const learnedIds = new Set(
      Object.values(store.reviews)
        .filter((r) => r.attempts > 0)
        .map((r) => r.cardId)
    );

    const addOpening = (op: CompiledOpening, onlyLearned: boolean) => {
      for (const v of op.variations) {
        v.moves.forEach((mv, idx) => {
          if (!mv.isStudentMove) return;
          const cardId = makeCardIdLocal(op.id, op.side, mv.beforeKey);
          if (onlyLearned && !learnedIds.has(cardId)) return;
          if (seen.has(cardId)) return;
          seen.add(cardId);
          pool.push({
            cardId,
            opening: op,
            variation: v,
            move: mv,
            prevMove: idx > 0 ? v.moves[idx - 1] : null,
            heatBefore: getCardHeatLevel(store.reviews[cardId]),
            askIdeaCheck: false,
          });
        });
      }
    };

    repertoire.openings.forEach((op) => addOpening(op, true));
    if (pool.length < 8) {
      // Include current opening + starter openings so Blitz works even on day 1
      addOpening(opening, false);
      repertoire.openings.filter((o) => o.starter).forEach((o) => addOpening(o, false));
    }
    return pool;
  }, [repertoire, store.reviews, opening]);

  const pickNextBlitzCard = useCallback(
    (pool: DrillCardItem[], avoidId?: string) => {
      if (pool.length === 0) return;
      const candidates = pool.length > 1 ? pool.filter((p) => p.cardId !== avoidId) : pool;
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      setBlitzCurrent(next);
      setBlitzFen(next.move.beforeFen);
      setBlitzLastMove(next.prevMove ? { from: next.prevMove.from, to: next.prevMove.to } : null);
      setBlitzNote(`${next.opening.shortName} · ${next.variation.name}`);
    },
    []
  );

  const startBlitz = useCallback(() => {
    clearTimers();
    const pool = buildBlitzPool();
    setBlitzPool(pool);
    setBlitzActive(true);
    setBlitzFinished(false);
    setBlitzSeconds(60);
    setBlitzScore(0);
    setBlitzCombo(0);
    setBlitzMaxCombo(0);
    setBlitzCorrect(0);
    setBlitzMisses(0);
    pickNextBlitzCard(pool);
  }, [clearTimers, buildBlitzPool, pickNextBlitzCard]);

  useEffect(() => {
    if (!blitzActive || mode !== 'blitz') return;
    const interval = window.setInterval(() => {
      setBlitzSeconds((sec) => {
        if (sec <= 1) {
          window.clearInterval(interval);
          setBlitzActive(false);
          setBlitzFinished(true);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [blitzActive, mode]);

  useEffect(() => {
    if (blitzFinished && blitzScore > 0) {
      onUpdateStore((prev) => recordBlitzScore(prev, blitzScore));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blitzFinished]);

  useEffect(() => {
    if (mode !== 'blitz') {
      setBlitzActive(false);
    }
  }, [mode]);

  // =========================================================================
  // SPAR MODE STATE (Weighted 700-Elo Opponent + Hidden Line Quiz + Off-Book)
  // =========================================================================
  const [sparFen, setSparFen] = useState(START_FEN);
  const [sparLastMove, setSparLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [sparMoves, setSparMoves] = useState<string[]>([]);
  const [sparInBook, setSparInBook] = useState(true);
  const [sparOffBookPlies, setSparOffBookPlies] = useState(0);
  const [sparHintArrows, setSparHintArrows] = useState<BoardArrow[]>([]);
  const [sparStatus, setSparStatus] = useState<{
    tone: 'neutral' | 'good' | 'warn' | 'bad';
    title: string;
    body: string;
  }>({
    tone: 'neutral',
    title: 'Sparring a 700-Elo opponent',
    body: 'Line name is hidden. Read their moves, spot traps, and stay sharp even after they go off book.',
  });
  const [sparActiveVarIds, setSparActiveVarIds] = useState<string[]>([]);
  const [sparQuiz, setSparQuiz] = useState<{
    question: string;
    choices: Array<{ variationId: string; name: string; spotCue: string }>;
    correctVariationId: string;
    pickedId?: string;
  } | null>(null);
  const [sparQuizDone, setSparQuizDone] = useState(false);
  const [sparFirstMiss, setSparFirstMiss] = useState<{
    variationId: string;
    san: string;
    expectedSan: string;
    why: string;
  } | null>(null);
  const [sparComplete, setSparComplete] = useState(false);

  const playSparOpponentTurn = useCallback(
    (currentFen: string, activeVars: string[], currentOffBookPlies: number, quizAlreadyDone: boolean) => {
      const posKey = normalizeFenLocal(currentFen);
      const reply = pickSparOpponentMove({
        opening,
        fen: currentFen,
        positionKey: posKey,
        store,
        allowedVariationIds: activeVars.length > 0 ? activeVars : undefined,
      });

      if (!reply) {
        setSparComplete(true);
        setSparStatus({
          tone: 'good',
          title: 'Spar complete',
          body: 'Game reached a stopping point. Review your opening choices or play another round.',
        });
        return;
      }

      schedule(() => {
        const g = new Chess(currentFen);
        const mv = g.move({
          from: reply.uci.slice(0, 2),
          to: reply.uci.slice(2, 4),
          promotion: reply.uci.length === 5 ? reply.uci[4] : undefined,
        });
        if (!mv) return;
        playSound(mv.captured ? 'capture' : 'move');
        const nextFen = g.fen();
        setSparFen(nextFen);
        setSparLastMove({ from: mv.from, to: mv.to });
        setSparMoves((prev) => [...prev, mv.san]);
        setSparHintArrows([]);

        const nextVars = reply.variationIds.length > 0 ? reply.variationIds : activeVars;
        setSparActiveVarIds(nextVars);

        if (!reply.fromBook) {
          setSparInBook(false);
          const nextOff = currentOffBookPlies + 1;
          setSparOffBookPlies(nextOff);
          if (nextOff >= 6 || g.isGameOver()) {
            setSparComplete(true);
            setSparStatus({
              tone: 'good',
              title: 'Opening survived — well played',
              body: `You navigated the opening and played ${nextOff} off-book moves cleanly.`,
            });
          } else {
            setSparStatus({
              tone: 'warn',
              title: `They went off book with ${mv.san}`,
              body: reply.comment ?? 'What did that move forget to do? Develop, protect hanging pieces, or punish the mistake.',
            });
          }
        } else {
          // Trigger "Which line is this?" quiz once narrowed to a single variation
          if (!quizAlreadyDone && nextVars.length === 1 && opening.variations.length >= 2) {
            const quiz = getBranchQuiz(opening, nextVars[0]);
            if (quiz) {
              setSparQuiz(quiz);
              setSparQuizDone(true);
            }
          }
          setSparStatus({
            tone: 'neutral',
            title: `Opponent played ${mv.san}`,
            body: reply.isTrap
              ? 'Watch closely — that looks like a common 700-Elo trap!'
              : 'Read the position and play your book move.',
          });
        }
      }, 380);
    },
    [opening, store, schedule]
  );

  const startSpar = useCallback(() => {
    clearTimers();
    setSparFen(START_FEN);
    setSparLastMove(null);
    setSparMoves([]);
    setSparInBook(true);
    setSparOffBookPlies(0);
    setSparHintArrows([]);
    setSparActiveVarIds(opening.variations.map((v) => v.id));
    setSparQuiz(null);
    setSparQuizDone(false);
    setSparFirstMiss(null);
    setSparComplete(false);
    setSparStatus({
      tone: 'neutral',
      title: `Sparring ${opening.shortName} (${opening.side === 'w' ? 'White' : 'Black'})`,
      body:
        opening.side === 'w'
          ? 'Line name is hidden. Make your first opening move.'
          : 'Line name is hidden. Wait for White’s first move…',
    });

    if (opening.side === 'b') {
      playSparOpponentTurn(START_FEN, opening.variations.map((v) => v.id), 0, false);
    }
  }, [clearTimers, opening, playSparOpponentTurn]);

  useEffect(() => {
    if (mode === 'spar') {
      startSpar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, opening.id]);

  // =========================================================================
  // UNIFIED MOVE HANDLER FOR ACTIVE BOARD
  // =========================================================================
  const triggerCorrectFlash = (sq: Square) => {
    setCorrectFlash({ square: sq, nonce: ++flashNonceRef.current });
  };

  const triggerWrongShake = (from: Square, to: Square) => {
    setWrongAttempt({ from, to, nonce: ++flashNonceRef.current });
    playSound('wrong');
  };

  const handleBoardMove = (from: Square, to: Square, promotion?: string) => {
    const uci = `${from}${to}${promotion ?? ''}`;

    // --- LEARN MODE ---
    if (mode === 'learn' && !trapPlayback && learnStage !== 'plan') {
      const expected = variation.moves[learnPly];
      if (!expected || !expected.isStudentMove) return;

      if (uci === expected.uci) {
        playSound('correct');
        triggerCorrectFlash(to);
        setLearnHintOn(false);
        const nextPly = learnPly + 1;
        setLearnPly(nextPly);

        // Update SRS lightly on recall pass
        if (learnStage === 'recall') {
          onUpdateStore((prev) =>
            reviewCard(prev, {
              cardId: makeCardIdLocal(opening.id, opening.side, expected.beforeKey),
              openingId: opening.id,
              variationId: variation.id,
              side: opening.side,
              positionKey: expected.beforeKey,
              grade: 'good',
            })
          );
        }

        if (nextPly >= variation.moves.length) {
          if (learnStage === 'guided') {
            setLearnFeedback({
              tone: 'good',
              title: 'Guided pass done!',
              body: 'Now play those exact moves unaided without arrows to lock the line into memory.',
            });
            schedule(() => startLearnStage('recall', variation), 950);
          } else {
            setLearnStage('plan');
            setLearnFeedback({
              tone: 'good',
              title: 'Line locked in! What now?',
              body: 'You reached the end of the opening. Lock in your middlegame plan below.',
            });
          }
          return;
        }

        const opponentMove = variation.moves[nextPly];
        if (opponentMove && !opponentMove.isStudentMove) {
          setLearnFeedback({
            tone: 'good',
            title: `Nice — ${expected.san}`,
            body: learnStage === 'guided' ? expected.why : 'Opponent replying…',
          });
          schedule(() => {
            playSound('move');
            const afterOppPly = nextPly + 1;
            setLearnPly(afterOppPly);
            if (afterOppPly >= variation.moves.length) {
              if (learnStage === 'guided') {
                schedule(() => startLearnStage('recall', variation), 700);
              } else {
                setLearnStage('plan');
              }
            } else {
              const nextStudent = variation.moves[afterOppPly];
              setLearnFeedback({
                tone: 'neutral',
                title:
                  learnStage === 'guided'
                    ? `Opponent played ${opponentMove.san} → play ${nextStudent.san}`
                    : `Opponent played ${opponentMove.san}`,
                body:
                  learnStage === 'guided'
                    ? nextStudent.why
                    : 'Your turn — recall the book response.',
                watchOut: learnStage === 'guided' ? nextStudent.watchOut : undefined,
              });
            }
          }, 360);
        }
        return;
      }

      // Check sound alternative
      const alt = expected.acceptableAlternatives.find((a) => a.uci === uci);
      if (alt) {
        triggerWrongShake(from, to);
        setLearnFeedback({
          tone: 'warn',
          title: `${alt.san} is a sound move, just a different line`,
          body: `For the ${variation.name}, look for ${learnStage === 'guided' ? expected.san : 'the book move'}.`,
        });
        return;
      }

      triggerWrongShake(from, to);
      setLearnHintOn(true);
      setLearnFeedback({
        tone: 'bad',
        title: 'Not quite — check the idea',
        body: expected.watchOut ?? expected.why,
        threatArrows: expected.threatArrows,
      });
      return;
    }

    // --- DRILL MODE ---
    if (mode === 'drill') {
      const card = drillQueue[drillIdx];
      if (!card || !drillIdeaSolved) return;

      if (uci === card.move.uci) {
        playSound('correct');
        triggerCorrectFlash(to);
        setDrillStepFen(card.move.afterFen);
        setDrillLastMove({ from, to });

        const elapsedSec = (Date.now() - drillCardStartMs) / 1000;
        let grade: ReviewGrade = 'good';
        if (drillAttempts > 0) grade = 'again';
        else if (drillHintUsed || elapsedSec > 10) grade = 'hard';
        else if (elapsedSec < 2.2) grade = 'easy';

        if (drillAttempts === 0 && !drillHintUsed) {
          drillStatsRef.current.clean += 1;
        }

        onUpdateStore((prev) => {
          const next = reviewCard(prev, {
            cardId: card.cardId,
            openingId: card.opening.id,
            variationId: card.variation.id,
            side: card.opening.side,
            positionKey: card.move.beforeKey,
            grade,
          });
          const afterLevel = getCardHeatLevel(next.reviews[card.cardId]);
          if (afterLevel > card.heatBefore) {
            drillStatsRef.current.heatUps.push({
              san: card.move.san,
              opening: card.opening.shortName,
              from: card.heatBefore,
              to: afterLevel,
            });
          }
          return next;
        });

        setDrillFeedback({
          tone: 'good',
          title: `Correct — ${card.move.san}`,
          body: card.move.why,
        });

        schedule(() => {
          const nextIdx = drillIdx + 1;
          if (nextIdx >= drillQueue.length) {
            setDrillDoneSummary({
              total: drillQueue.length,
              cleanFirstTry: drillStatsRef.current.clean,
              heatUps: drillStatsRef.current.heatUps,
              watchMove: drillStatsRef.current.watchMove,
            });
          } else {
            setDrillIdx(nextIdx);
            presentDrillCard(drillQueue[nextIdx]);
          }
        }, 420);
        return;
      }

      // Check acceptable alternative — NO penalty!
      const alt = card.move.acceptableAlternatives.find((a) => a.uci === uci);
      if (alt) {
        triggerWrongShake(from, to);
        setDrillFeedback({
          tone: 'warn',
          title: `Good move (${alt.san}), but a different line`,
          body: `No penalty. Find the move from ${card.opening.shortName}.`,
        });
        return;
      }

      // Genuine miss
      triggerWrongShake(from, to);
      const nextAttempts = drillAttempts + 1;
      setDrillAttempts(nextAttempts);

      if (nextAttempts === 1) {
        drillStatsRef.current.watchMove = { san: card.move.san, why: card.move.why };
        // Record lapse immediately & re-queue 3 cards later
        onUpdateStore((prev) =>
          reviewCard(prev, {
            cardId: card.cardId,
            openingId: card.opening.id,
            variationId: card.variation.id,
            side: card.opening.side,
            positionKey: card.move.beforeKey,
            grade: 'again',
            mistakeUci: uci,
          })
        );
        setDrillQueue((q) => {
          const copy = [...q];
          const insertAt = Math.min(copy.length, drillIdx + 4);
          copy.splice(insertAt, 0, { ...card, askIdeaCheck: false });
          return copy;
        });
        setDrillFeedback({
          tone: 'bad',
          title: 'Watch the threat — try again',
          body: card.move.watchOut ?? card.move.why,
          arrows: card.move.threatArrows.length > 0 ? card.move.threatArrows : undefined,
        });
      } else {
        setDrillFeedback({
          tone: 'bad',
          title: `Book move is ${card.move.san}`,
          body: card.move.why,
          arrows: [{ from: card.move.from, to: card.move.to, kind: 'plan' }],
        });
      }
      return;
    }

    // --- 60s BLITZ MODE ---
    if (mode === 'blitz' && blitzActive && blitzCurrent) {
      if (uci === blitzCurrent.move.uci) {
        playSound('correct');
        triggerCorrectFlash(to);
        const nextCombo = blitzCombo + 1;
        setBlitzCombo(nextCombo);
        setBlitzMaxCombo((m) => Math.max(m, nextCombo));
        setBlitzCorrect((c) => c + 1);
        setBlitzScore((s) => s + 10 + Math.min(15, nextCombo * 2));
        setComboPopKey((k) => k + 1);
        setBlitzFen(blitzCurrent.move.afterFen);
        setBlitzLastMove({ from, to });
        schedule(() => pickNextBlitzCard(blitzPool, blitzCurrent.cardId), 240);
      } else {
        triggerWrongShake(from, to);
        setBlitzCombo(0);
        setBlitzMisses((m) => m + 1);
        setBlitzSeconds((s) => Math.max(0, s - 2));
        setBlitzNote(`Miss (−2s): Book move was ${blitzCurrent.move.san}. Queued for your next Drill.`);
        // Put missed card into due queue without smashing stability if already scheduled
        onUpdateStore((prev) =>
          reviewCard(prev, {
            cardId: blitzCurrent.cardId,
            openingId: blitzCurrent.opening.id,
            variationId: blitzCurrent.variation.id,
            side: blitzCurrent.opening.side,
            positionKey: blitzCurrent.move.beforeKey,
            grade: 'again',
            mistakeUci: uci,
          })
        );
      }
      return;
    }

    // --- SPAR MODE ---
    if (mode === 'spar' && !sparComplete && !sparQuiz) {
      const g = new Chess(sparFen);
      const played = g.move({ from, to, promotion });
      if (!played) return;

      const posKey = normalizeFenLocal(sparFen);
      const bookEdges = opening.positions[posKey]?.filter((e) => e.isStudentMove) ?? [];

      if (sparInBook && bookEdges.length > 0) {
        const matched = bookEdges.find((e) => e.uci === uci);
        if (matched) {
          playSound('correct');
          triggerCorrectFlash(to);
          const nextFen = g.fen();
          setSparFen(nextFen);
          setSparLastMove({ from, to });
          setSparMoves((prev) => [...prev, played.san]);
          setSparHintArrows([]);
          const narrowed = sparActiveVarIds.filter((id) => matched.variationIds.includes(id));
          const nextVars = narrowed.length > 0 ? narrowed : matched.variationIds;
          setSparActiveVarIds(nextVars);
          setSparStatus({
            tone: 'good',
            title: `Book move — ${played.san}`,
            body: matched.why,
          });
          playSparOpponentTurn(nextFen, nextVars, sparOffBookPlies, sparQuizDone);
          return;
        }

        // Check sound alternative
        const altMatch = bookEdges.find((e) =>
          e.acceptableAlternatives.some((a) => a.uci === uci)
        );
        if (altMatch) {
          triggerWrongShake(from, to);
          setSparStatus({
            tone: 'warn',
            title: `${played.san} is playable, but off our line`,
            body: `Try the ${opening.shortName} repertoire move instead.`,
          });
          return;
        }

        // Missed book move during Spar
        triggerWrongShake(from, to);
        const expected = bookEdges[0];
        if (!sparFirstMiss) {
          setSparFirstMiss({
            variationId: expected.variationIds[0] ?? variation.id,
            san: played.san,
            expectedSan: expected.san,
            why: expected.why,
          });
        }
        setSparHintArrows(expected.threatArrows.length > 0 ? expected.threatArrows : [{ from: expected.uci.slice(0, 2), to: expected.uci.slice(2, 4), kind: 'plan' }]);
        setSparStatus({
          tone: 'bad',
          title: `${played.san} leaves book — try ${expected.san}`,
          body: expected.watchOut ?? expected.why,
        });
        return;
      }

      // Off-book sparring continuation
      playSound(played.captured ? 'capture' : 'move');
      const nextFen = g.fen();
      setSparFen(nextFen);
      setSparLastMove({ from, to });
      setSparMoves((prev) => [...prev, played.san]);
      setSparHintArrows([]);
      if (g.isGameOver()) {
        setSparComplete(true);
        setSparStatus({
          tone: 'good',
          title: 'Game over!',
          body: 'You played it all the way through.',
        });
      } else {
        playSparOpponentTurn(nextFen, sparActiveVarIds, sparOffBookPlies, sparQuizDone);
      }
    }
  };

  // Idea Check square tap handler (Drill mode)
  const handleSquareTap = (sq: Square) => {
    if (mode !== 'drill') return;
    const card = drillQueue[drillIdx];
    if (!card || !card.move.ideaCheck || drillIdeaSolved) return;
    const target = card.move.ideaCheck.targetSquare;
    if (sq === target) {
      playSound('correct');
      triggerCorrectFlash(sq);
      setDrillIdeaSolved(true);
      setDrillCardStartMs(Date.now());
      setDrillFeedback({
        tone: 'good',
        title: `Spot on — ${target}!`,
        body: `${card.move.ideaCheck.explain} Now play your move.`,
      });
    } else {
      playSound('wrong');
      setHighlightedSquare(target);
      schedule(() => setHighlightedSquare(null), 900);
      setDrillFeedback({
        tone: 'warn',
        title: `Look closer — check ${target}`,
        body: `${card.move.ideaCheck.explain} Now play your move.`,
      });
      setDrillIdeaSolved(true);
    }
  };

  // =========================================================================
  // COMPUTE BOARD PROPS FOR CURRENT MODE (Board stays pixel-identical!)
  // =========================================================================
  const boardView = useMemo(() => {
    const baseOrientation: Color =
      mode === 'drill' && drillQueue[drillIdx]
        ? drillQueue[drillIdx].opening.side
        : mode === 'blitz' && blitzCurrent
          ? blitzCurrent.opening.side
          : opening.side;

    const orientation: Color = flipped
      ? baseOrientation === 'w'
        ? 'b'
        : 'w'
      : baseOrientation;

    if (mode === 'outline') {
      const node = previewNode ?? outlineNode;
      const arrows: BoardArrow[] = node
        ? [...node.arrows, ...node.threatArrows].slice(0, 3)
        : [];
      return {
        fen: node?.afterFen ?? opening.signatureFen,
        orientation,
        interactive: false,
        allowedColor: 'both' as const,
        lastMove: node ? { from: node.uci.slice(0, 2), to: node.uci.slice(2, 4) } : null,
        arrows,
        previewGhost: Boolean(previewNode),
        squareTapMode: false,
        headerTitle: opening.shortName,
        headerSub: variation.name,
        comboLevel: 0 as const,
      };
    }

    if (mode === 'learn') {
      if (trapPlayback?.active) {
        return {
          fen: trapPlayback.fen,
          orientation,
          interactive: false,
          allowedColor: opening.side,
          lastMove: trapPlayback.lastMove,
          arrows: trapPlayback.arrows,
          previewGhost: false,
          squareTapMode: false,
          headerTitle: opening.shortName,
          headerSub: `Trap Demo · ${variation.name}`,
          comboLevel: 0 as const,
        };
      }
      const prevMove = learnPly > 0 ? variation.moves[learnPly - 1] : null;
      const curMove = variation.moves[learnPly];
      const fen = prevMove ? prevMove.afterFen : START_FEN;
      const arrows: BoardArrow[] = [];
      if (learnStage === 'guided' && curMove?.isStudentMove) {
        arrows.push({ from: curMove.from, to: curMove.to, kind: 'plan' });
        if (curMove.arrows.length > 0 && curMove.arrows[0].from !== curMove.from) {
          arrows.push(curMove.arrows[0]);
        }
      } else if (learnHintOn && curMove?.isStudentMove) {
        arrows.push({ from: curMove.from, to: curMove.to, kind: 'plan' });
      }
      if (learnFeedback?.threatArrows) {
        arrows.push(...learnFeedback.threatArrows);
      }

      return {
        fen,
        orientation,
        interactive: learnStage !== 'plan' && Boolean(curMove?.isStudentMove),
        allowedColor: opening.side,
        lastMove: prevMove ? { from: prevMove.from, to: prevMove.to } : null,
        arrows: arrows.slice(0, 3),
        previewGhost: false,
        squareTapMode: false,
        headerTitle: opening.shortName,
        headerSub: variation.name,
        comboLevel: 0 as const,
      };
    }

    if (mode === 'drill') {
      const card = drillQueue[drillIdx];
      const arrows: BoardArrow[] = [];
      if (drillHintUsed && card) {
        arrows.push({ from: card.move.from, to: card.move.to, kind: 'plan' });
      }
      if (drillFeedback?.arrows) {
        arrows.push(...drillFeedback.arrows);
      }
      return {
        fen: drillStepFen ?? card?.move.beforeFen ?? opening.signatureFen,
        orientation,
        interactive: Boolean(card) && !drillDoneSummary,
        allowedColor: card?.opening.side ?? opening.side,
        lastMove: drillLastMove,
        arrows: arrows.slice(0, 3),
        previewGhost: false,
        squareTapMode: Boolean(card && card.askIdeaCheck && !drillIdeaSolved),
        headerTitle: card?.opening.shortName ?? opening.shortName,
        headerSub: globalDueSession ? `Due Reps (${Math.min(drillIdx + 1, drillQueue.length)}/${drillQueue.length})` : variation.name,
        comboLevel: 0 as const,
      };
    }

    if (mode === 'blitz') {
      return {
        fen: blitzFen,
        orientation,
        interactive: blitzActive && Boolean(blitzCurrent),
        allowedColor: blitzCurrent?.opening.side ?? opening.side,
        lastMove: blitzLastMove,
        arrows: [],
        previewGhost: false,
        squareTapMode: false,
        headerTitle: blitzCurrent?.opening.shortName ?? '60s Blitz',
        headerSub: blitzActive ? `Combo ×${blitzCombo}` : 'Ready',
        comboLevel: blitzActive ? comboToGlowLevel(blitzCombo) : (0 as const),
      };
    }

    // Spar
    return {
      fen: sparFen,
      orientation,
      interactive: !sparComplete && !sparQuiz,
      allowedColor: opening.side,
      lastMove: sparLastMove,
      arrows: sparHintArrows,
      previewGhost: false,
      squareTapMode: false,
      headerTitle: opening.shortName,
      headerSub: sparQuizDone && sparActiveVarIds.length === 1
        ? opening.variations.find((v) => v.id === sparActiveVarIds[0])?.name ?? 'Sparring'
        : 'Hidden variation · Read the board',
      comboLevel: 0 as const,
    };
  }, [
    mode,
    opening,
    variation,
    flipped,
    previewNode,
    outlineNode,
    trapPlayback,
    learnPly,
    learnStage,
    learnHintOn,
    learnFeedback,
    drillQueue,
    drillIdx,
    drillHintUsed,
    drillFeedback,
    drillStepFen,
    drillLastMove,
    drillDoneSummary,
    drillIdeaSolved,
    globalDueSession,
    blitzFen,
    blitzActive,
    blitzCurrent,
    blitzLastMove,
    blitzCombo,
    sparFen,
    sparComplete,
    sparQuiz,
    sparLastMove,
    sparHintArrows,
    sparQuizDone,
    sparActiveVarIds,
  ]);

  const varHeat = getVariationHeat(variation, store);

  const handleHintClick = () => {
    if (mode === 'learn') {
      setLearnHintOn(true);
    } else if (mode === 'drill') {
      setDrillHintUsed(true);
    } else if (mode === 'spar') {
      const posKey = normalizeFenLocal(sparFen);
      const book = opening.positions[posKey]?.find((e) => e.isStudentMove);
      if (book) {
        setSparHintArrows([{ from: book.uci.slice(0, 2), to: book.uci.slice(2, 4), kind: 'plan' }]);
        setSparStatus({ tone: 'neutral', title: `Hint: ${book.san}`, body: book.why });
      }
    }
  };

  const currentLearnMove = variation.moves[learnPly];

  return (
    <div className="studio-layout">
      {/* LEFT STICKY BOARD COLUMN — NEVER MOVES OR RESIZES */}
      <div className="board-column">
        <div className="board-header-line">
          <div className="board-title-group">
            <span className={`side-swatch ${opening.side === 'w' ? 'white' : 'black'}`} />
            <span className="board-opening-name">{boardView.headerTitle}</span>
            <span style={{ color: 'var(--line)' }}>/</span>
            <span className="board-var-name">{boardView.headerSub}</span>
          </div>
          <HeatPill level={varHeat.level} score={varHeat.score} />
        </div>

        <div className={`board-stage ${boardView.comboLevel > 0 ? `combo-${boardView.comboLevel}` : ''}`}>
          <ChessBoard
            fen={boardView.fen}
            orientation={boardView.orientation}
            interactive={boardView.interactive}
            allowedColor={boardView.allowedColor}
            lastMove={boardView.lastMove}
            arrows={boardView.arrows}
            highlightedSquare={highlightedSquare}
            correctSquare={correctFlash}
            wrongAttempt={wrongAttempt}
            previewGhost={boardView.previewGhost}
            squareTapMode={boardView.squareTapMode}
            onSquareTap={handleSquareTap}
            onMove={handleBoardMove}
          />
        </div>

        <div className="board-controls-bar">
          <div className="board-controls-group">
            {mode === 'outline' && (
              <>
                <button type="button" className="btn-ghost" onClick={() => outlineStep(-1)} title="Previous move (←)">
                  <ChevronLeft size={18} />
                </button>
                <button type="button" className="btn-ghost" onClick={() => outlineStep(1)} title="Next move (→)">
                  <ChevronRight size={18} />
                </button>
              </>
            )}
            {(mode === 'learn' || mode === 'drill' || mode === 'spar') && (
              <button type="button" className="btn-ghost" onClick={handleHintClick} title="Show move hint">
                <Lightbulb size={16} />
                Hint
              </button>
            )}
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                if (mode === 'learn') startLearnStage('guided', variation);
                if (mode === 'drill') startDrillSession();
                if (mode === 'spar') startSpar();
                if (mode === 'blitz') startBlitz();
                if (mode === 'outline' && opening.tree[0]) setOutlineNode(opening.tree[0]);
              }}
              title="Restart"
            >
              <RotateCcw size={15} />
              Reset
            </button>
          </div>

          <div className="board-controls-group">
            <select
              aria-label="Switch opening"
              value={opening.id}
              onChange={(e) => onSelectOpening(e.target.value)}
              style={{
                height: 32,
                background: 'var(--surface-1)',
                color: 'var(--ink)',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-sm)',
                padding: '0 8px',
                fontSize: 13,
              }}
            >
              <optgroup label="White">
                {repertoire.openings
                  .filter((o) => o.side === 'w')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.shortName}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Black">
                {repertoire.openings
                  .filter((o) => o.side === 'b')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.shortName}
                    </option>
                  ))}
              </optgroup>
            </select>

            <button
              type="button"
              className="btn-ghost"
              onClick={() => setFlipped((f) => !f)}
              title="Flip board"
            >
              Flip
            </button>

            <button
              type="button"
              className="btn-ghost"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
              aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT STUDIO PANEL */}
      <aside className="studio-panel">
        <div className="mode-tabs" role="tablist" aria-label="Study mode">
          {(
            [
              ['outline', 'Outline', MapIcon],
              ['learn', 'Learn', BookOpen],
              ['drill', 'Drill', Repeat],
              ['blitz', 'Blitz', Zap],
              ['spar', 'Spar', Swords],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className={`mode-tab ${mode === id ? 'active' : ''}`}
              onClick={() => onChangeMode(id)}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* OUTLINE TAB */}
        {mode === 'outline' && (
          <OutlineView
            opening={opening}
            store={store}
            selectedNodeId={outlineNode?.id ?? null}
            selectedVariationId={variation.id}
            onSelectNode={(node, varId) => {
              setOutlineNode(node);
              onSelectVariation(varId);
              playSound('move', 0.22);
            }}
            onPreviewNode={setPreviewNode}
            onHighlightSquare={setHighlightedSquare}
            onLaunchMode={(targetMode, varId) => {
              onSelectVariation(varId);
              onChangeMode(targetMode);
            }}
          />
        )}

        {/* LEARN TAB */}
        {mode === 'learn' && (
          <>
            <div className="panel-body" key={`learn-${variation.id}-${learnStage}`}>
              {/* Stage Progress Indicator */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span className={`heat-pill ${learnStage === 'guided' ? 'heat-text-1' : ''}`}>
                    1. Guided
                  </span>
                  <span className={`heat-pill ${learnStage === 'recall' ? 'heat-text-3' : ''}`}>
                    2. Unaided
                  </span>
                  <span className={`heat-pill ${learnStage === 'plan' ? 'heat-text-4' : ''}`}>
                    3. Plan
                  </span>
                </div>
                <span className="tabular" style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                  Move {Math.min(learnPly, variation.moves.length)}/{variation.moves.length}
                </span>
              </div>

              {/* Trap Preview Banner OR Active Coach Card */}
              {trapPlayback?.active ? (
                <div className="coach-card feedback-bad">
                  <span className="coach-slot-label" style={{ color: '#ff8ea1' }}>
                    <AlertTriangle size={14} />
                    Trap Consequence Demo
                  </span>
                  <p className="coach-copy">
                    <CoachText text={trapPlayback.caption} onHighlightSquare={setHighlightedSquare} />
                  </p>
                </div>
              ) : (
                learnFeedback && (
                  <div className={`coach-card feedback-${learnFeedback.tone}`}>
                    <span className="coach-slot-label">{learnFeedback.title}</span>
                    <p className="coach-copy" key={learnFeedback.body}>
                      <CoachText text={learnFeedback.body} onHighlightSquare={setHighlightedSquare} />
                    </p>
                    {learnFeedback.watchOut && (
                      <div className="coach-watch">
                        <strong>Watch out: </strong>
                        <CoachText text={learnFeedback.watchOut} onHighlightSquare={setHighlightedSquare} />
                      </div>
                    )}
                  </div>
                )
              )}

              {/* Optional Trap Demo Trigger when current move has a trapDemo */}
              {currentLearnMove?.trapDemo && !trapPlayback && learnStage !== 'plan' && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => runTrapDemo(currentLearnMove)}
                >
                  <Eye size={15} color="var(--bad)" />
                  See why {currentLearnMove.trapDemo.wrongSan}?? falls into {currentLearnMove.trapDemo.title}
                </button>
              )}

              {/* Move strip showing progress through the line */}
              <div className="move-chain-row">
                {variation.moves.map((mv, idx) => {
                  const done = idx < learnPly;
                  const current = idx === learnPly && learnStage !== 'plan';
                  return (
                    <span
                      key={`${mv.ply}-${mv.uci}`}
                      className={`move-pill ${mv.isStudentMove ? '' : 'opponent'} ${current ? 'selected' : ''}`}
                      style={{ opacity: done ? 1 : current ? 0.95 : 0.35 }}
                    >
                      {mv.turn === 'w' ? `${Math.ceil(mv.ply / 2)}.` : ''}
                      {done || (learnStage === 'guided' && current) ? mv.san : '•••'}
                    </span>
                  );
                })}
              </div>

              {/* WHAT NOW? Middlegame Plan Card */}
              {learnStage === 'plan' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, borderTop: '1px solid var(--line)', paddingTop: 14 }}>
                  <div>
                    <span className="coach-slot-label" style={{ color: 'var(--good)' }}>
                      <CheckCircle2 size={14} />
                      What now? Your Middlegame Plan
                    </span>
                    <ul style={{ margin: '8px 0 0', paddingLeft: 18, display: 'grid', gap: 6, fontSize: 14 }}>
                      {variation.plan.goals.map((goal, i) => (
                        <li key={i}>
                          <CoachText text={goal} onHighlightSquare={setHighlightedSquare} />
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="coach-watch">
                    <strong>Danger square ({variation.plan.dangerSquare}): </strong>
                    <CoachText text={variation.plan.dangerNote} onHighlightSquare={setHighlightedSquare} />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>{variation.plan.question}</strong>
                    <div className="quiz-options">
                      {variation.plan.answers.map((ans, idx) => {
                        const picked = planAnswerIdx === idx;
                        const isRight = idx === variation.plan.correctIndex;
                        const cls =
                          planAnswerIdx === null
                            ? ''
                            : isRight
                              ? 'correct'
                              : picked
                                ? 'wrong'
                                : '';
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={`quiz-option ${cls}`}
                            onClick={() => {
                              setPlanAnswerIdx(idx);
                              playSound(isRight ? 'correct' : 'wrong');
                            }}
                          >
                            {ans}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="panel-footer">
              <button type="button" className="btn-secondary" onClick={() => onChangeMode('outline')}>
                Back to Outline
              </button>
              <div style={{ flex: 1 }} />
              {learnStage === 'plan' ? (
                <button type="button" className="btn-primary" onClick={() => onChangeMode('drill')}>
                  <Repeat size={15} />
                  Drill this line
                </button>
              ) : (
                <button type="button" className="btn-secondary" onClick={() => startLearnStage('recall', variation)}>
                  Skip to Unaided
                </button>
              )}
            </div>
          </>
        )}

        {/* DRILL TAB */}
        {mode === 'drill' && (
          <>
            <div className="panel-body" key="drill-panel">
              {drillDoneSummary ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="coach-card feedback-good">
                    <span className="coach-slot-label" style={{ color: 'var(--good)' }}>
                      <CheckCircle2 size={15} />
                      Session Complete
                    </span>
                    <div className="display tabular" style={{ fontSize: 32, fontWeight: 700 }}>
                      {drillDoneSummary.cleanFirstTry}/{drillDoneSummary.total} clean first try
                    </div>
                    <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 14 }}>
                      Every position is scheduled to return right before you forget it.
                    </p>
                  </div>

                  {drillDoneSummary.heatUps.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <span className="coach-slot-label">Nodes that got hotter</span>
                      {drillDoneSummary.heatUps.slice(0, 6).map((h, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            background: 'var(--surface-0)',
                            border: '1px solid var(--line)',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: 14,
                          }}
                        >
                          <span>
                            <strong>{h.san}</strong> · {h.opening}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span className={`heat-dot heat-bg-${h.from}`} />
                            →
                            <span className={`heat-dot heat-bg-${h.to} bloom`} />
                            <span className={`heat-text-${h.to}`} style={{ fontSize: 13, fontWeight: 600 }}>
                              {HEAT_LABELS[h.to]}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {drillDoneSummary.watchMove && (
                    <div className="coach-watch">
                      <strong>One move to watch ({drillDoneSummary.watchMove.san}): </strong>
                      <CoachText text={drillDoneSummary.watchMove.why} onHighlightSquare={setHighlightedSquare} />
                    </div>
                  )}
                </div>
              ) : drillQueue[drillIdx] ? (
                <>
                  {/* Drill progress bar */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                    <span className="tabular" style={{ color: 'var(--ink-2)' }}>
                      Rep {drillIdx + 1} of {drillQueue.length}
                    </span>
                    <HeatPill level={drillQueue[drillIdx].heatBefore} compact />
                  </div>
                  <div className="heat-bar">
                    {drillQueue.map((c, idx) => (
                      <div
                        key={`${c.cardId}-${idx}`}
                        className={`heat-bar-seg ${
                          idx < drillIdx ? 'heat-bg-4' : idx === drillIdx ? 'heat-bg-1' : 'heat-bg-0'
                        }`}
                      />
                    ))}
                  </div>

                  {drillFeedback && (
                    <div className={`coach-card feedback-${drillFeedback.tone}`}>
                      <span className="coach-slot-label">{drillFeedback.title}</span>
                      <p className="coach-copy" key={drillFeedback.body}>
                        <CoachText text={drillFeedback.body} onHighlightSquare={setHighlightedSquare} />
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="coach-card">
                  <span className="coach-slot-label">All caught up</span>
                  <p className="coach-copy">No cards in this drill queue. Try Sparring this opening instead.</p>
                </div>
              )}
            </div>

            <div className="panel-footer">
              {drillDoneSummary ? (
                <>
                  <button type="button" className="btn-secondary" onClick={startDrillSession}>
                    Drill again
                  </button>
                  <div style={{ flex: 1 }} />
                  <button type="button" className="btn-primary" onClick={() => onChangeMode('spar')}>
                    <Swords size={15} />
                    Spar this line
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn-secondary" onClick={handleHintClick}>
                    <Lightbulb size={15} />
                    Show arrow
                  </button>
                  <div style={{ flex: 1 }} />
                  <button type="button" className="btn-ghost" onClick={() => onChangeMode('outline')}>
                    Outline
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {/* 60s BLITZ TAB */}
        {mode === 'blitz' && (
          <>
            <div className="panel-body" key="blitz-panel">
              <div className="blitz-hud">
                <div className="stat-tile">
                  <span className="stat-label">Time</span>
                  <span
                    className="stat-value"
                    style={{ color: blitzSeconds <= 10 && blitzActive ? 'var(--bad)' : 'var(--ink)' }}
                  >
                    {blitzSeconds}s
                  </span>
                </div>
                <div className="stat-tile">
                  <span className="stat-label">Score</span>
                  <span className="stat-value">{blitzScore}</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-label">Combo</span>
                  <span
                    key={comboPopKey}
                    className={`stat-value combo-pop heat-text-${comboToGlowLevel(blitzCombo)}`}
                  >
                    ×{blitzCombo}
                  </span>
                </div>
              </div>

              <div className="coach-card">
                <span className="coach-slot-label">
                  <Flame size={14} color="var(--heat-4)" />
                  {blitzFinished ? 'Time’s up!' : blitzActive ? 'Rapid Recall' : '60-Second Blitz'}
                </span>
                <p className="coach-copy">
                  {blitzFinished
                    ? `Scored ${blitzScore} points (${blitzCorrect} right, ${blitzMisses} missed, max combo ×${blitzMaxCombo}). Best: ${Math.max(store.blitzHighScore, blitzScore)}.`
                    : blitzNote}
                </p>
                <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                  Heat border climbs at 3, 6, 10 and 15 in a row. A miss resets combo and costs 2s.
                </div>
              </div>
            </div>

            <div className="panel-footer">
              <span style={{ fontSize: 13, color: 'var(--ink-2)' }} className="tabular">
                Best: {Math.max(store.blitzHighScore, blitzScore)}
              </span>
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-primary" onClick={startBlitz}>
                <Zap size={15} />
                {blitzActive ? 'Restart 60s' : blitzFinished ? 'Play again' : 'Start 60s Blitz'}
              </button>
            </div>
          </>
        )}

        {/* SPAR TAB */}
        {mode === 'spar' && (
          <>
            <div className="panel-body" key="spar-panel">
              <div className={`coach-card feedback-${sparStatus.tone}`}>
                <span className="coach-slot-label">{sparStatus.title}</span>
                <p className="coach-copy" key={sparStatus.body}>
                  <CoachText text={sparStatus.body} onHighlightSquare={setHighlightedSquare} />
                </p>
              </div>

              {/* Branch Recognition Quiz ("Which line is this?") */}
              {sparQuiz && (
                <div
                  style={{
                    background: 'var(--surface-0)',
                    border: '1px solid var(--accent)',
                    borderRadius: 'var(--radius-md)',
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <strong style={{ fontSize: 15 }}>{sparQuiz.question}</strong>
                  <div className="quiz-options">
                    {sparQuiz.choices.map((c) => {
                      const picked = sparQuiz.pickedId === c.variationId;
                      const isRight = c.variationId === sparQuiz.correctVariationId;
                      const cls = !sparQuiz.pickedId ? '' : isRight ? 'correct' : picked ? 'wrong' : '';
                      return (
                        <button
                          key={c.variationId}
                          type="button"
                          className={`quiz-option ${cls}`}
                          onClick={() => {
                            if (sparQuiz.pickedId) return;
                            playSound(isRight ? 'correct' : 'wrong');
                            setSparQuiz({ ...sparQuiz, pickedId: c.variationId });
                            schedule(() => setSparQuiz(null), 1100);
                          }}
                        >
                          <div style={{ fontWeight: 600 }}>{c.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>{c.spotCue}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Moves played so far */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span className="coach-slot-label">
                  Game Moves {sparInBook ? '· In Book' : '· Off Book'}
                </span>
                <div className="move-chain-row">
                  {sparMoves.length === 0 ? (
                    <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>No moves yet.</span>
                  ) : (
                    sparMoves.map((san, i) => (
                      <span key={i} className={`move-pill ${i % 2 === 0 ? '' : 'opponent'}`}>
                        {i % 2 === 0 ? `${Math.floor(i / 2) + 1}.` : ''}
                        {san}
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Post-spar missed-decision drill CTA */}
              {sparComplete && sparFirstMiss && (
                <div className="coach-watch">
                  <strong>First missed move:</strong> played {sparFirstMiss.san} instead of{' '}
                  <strong>{sparFirstMiss.expectedSan}</strong>.{' '}
                  <CoachText text={sparFirstMiss.why} onHighlightSquare={setHighlightedSquare} />
                </div>
              )}
            </div>

            <div className="panel-footer">
              <button type="button" className="btn-secondary" onClick={startSpar}>
                New Spar
              </button>
              <div style={{ flex: 1 }} />
              {sparComplete && sparFirstMiss && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    onSelectVariation(sparFirstMiss.variationId);
                    onChangeMode('drill');
                  }}
                >
                  <Repeat size={15} />
                  Drill missed move
                </button>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
