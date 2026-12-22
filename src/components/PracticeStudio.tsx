import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Lightbulb,
  Lock,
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
  BoardTheme,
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
  countGuidedMove,
  getCardHeatLevel,
  getDueQueue,
  getStreakInfo,
  getVariationHeat,
  recordBlitzScore,
  recordWalkthrough,
  reviewCard,
} from '../engine/srs';
import { getBranchQuiz, judgeMove, materialLead, sparReply } from '../engine/spar';
import { playSound } from '../utils/sound';
import { OPENING_GUIDES } from '../data/guides';
import { ChessBoard, type WrongAttempt } from './ChessBoard';
import { CoachText } from './CoachText';
import { GuideView } from './GuideView';
import { HEAT_LABELS, HeatPill } from './HeatBadge';
import { OutlineView } from './OutlineView';

const SPAR_LENGTH = 8; // replies past the book before the round is judged
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BLITZ_UNLOCK_COUNT = 8;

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
  initialLearnStage?: 'guided' | 'recall';
  boardTheme: BoardTheme;
  globalDueSession?: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onChangeBoardTheme: (theme: BoardTheme) => void;
  onChangeMode: (mode: StudioMode) => void;
  onSelectOpening: (openingId: string, variationId?: string) => void;
  onSelectVariation: (variationId: string) => void;
  onBackToLibrary: () => void;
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
  initialLearnStage = 'guided',
  boardTheme,
  globalDueSession = false,
  soundEnabled,
  onToggleSound,
  onChangeBoardTheme,
  onChangeMode,
  onSelectOpening,
  onSelectVariation,
  onBackToLibrary,
  onUpdateStore,
}: PracticeStudioProps) {
  const opening = repertoire.openingById[openingId] ?? repertoire.openings[0];
  const variation =
    opening.variations.find((v) => v.id === variationId) ?? opening.variations[0];

  const [flipped, setFlipped] = useState(false);
  const [highlightedSquare, setHighlightedSquare] = useState<Square | null>(null);
  const [correctFlash, setCorrectFlash] = useState<{ square: Square; nonce: number } | null>(null);
  const [wrongAttempt, setWrongAttempt] = useState<WrongAttempt | null>(null);
  const [celebrateNonce, setCelebrateNonce] = useState(0);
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

  const triggerCelebration = useCallback(() => {
    setCelebrateNonce((n) => n + 1);
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  useEffect(() => {
    setFlipped(false);
  }, [opening.id]);

  // =========================================================================
  // GUIDE BOARD STEPPING STATE (step through signature main line beside Guide)
  // =========================================================================
  const [guidePly, setGuidePly] = useState(6);

  useEffect(() => {
    if (mode === 'guide') {
      const mainLen = opening.variations[0]?.moves.length ?? 0;
      setGuidePly(Math.min(6, mainLen));
    }
  }, [mode, opening]);

  // =========================================================================
  // OUTLINE STATE (with Playable Board!)
  // =========================================================================
  const [outlineNode, setOutlineNode] = useState<OutlineNode | null>(null);
  const [outlineOffBook, setOutlineOffBook] = useState<{
    fen: string;
    lastMove: { from: Square; to: Square };
    note: string;
  } | null>(null);

  useEffect(() => {
    if (mode !== 'outline') return;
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
    setOutlineOffBook(null);
  }, [mode, opening, variation.id]);

  const stepBoard = useCallback(
    (delta: -1 | 1) => {
      if (mode === 'guide') {
        const mainMoves = opening.variations[0]?.moves ?? [];
        setGuidePly((p) => {
          const next = Math.max(0, Math.min(mainMoves.length, p + delta));
          if (next !== p) playSound('move', 0.22);
          return next;
        });
        return;
      }
      if (mode === 'outline') {
        setOutlineOffBook(null);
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
          playSound('move', 0.24);
        }
      }
    },
    [mode, variation, outlineNode, opening]
  );

  useEffect(() => {
    if (mode !== 'outline' && mode !== 'guide') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBoard(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBoard(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, stepBoard]);

  // =========================================================================
  // PRACTICE WALKTHROUGH STATE (Walk through with me <-> Practice by myself -> Benefits & Counters)
  // =========================================================================
  const [learnStage, setLearnStage] = useState<'guided' | 'recall' | 'plan'>(initialLearnStage);
  const [learnLastStage, setLearnLastStage] = useState<'guided' | 'recall'>('guided');
  const [learnPly, setLearnPly] = useState(0);
  const [learnInspectPly, setLearnInspectPly] = useState<number | null>(null);
  const [learnHintOn, setLearnHintOn] = useState(false);
  const [learnMoveMissed, setLearnMoveMissed] = useState(false);
  const [learnOpponentNote, setLearnOpponentNote] = useState<{ san: string; why: string } | null>(null);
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
  const [showPlanQuiz, setShowPlanQuiz] = useState(false);

  const startLearnStage = useCallback(
    (stage: 'guided' | 'recall', targetVar: CompiledVariation) => {
      clearTimers();
      setLearnStage(stage);
      setLearnLastStage(stage);
      setLearnPly(0);
      setLearnInspectPly(null);
      setLearnHintOn(false);
      setLearnMoveMissed(false);
      setLearnOpponentNote(null);
      setTrapPlayback(null);
      setPlanAnswerIdx(null);
      setShowPlanQuiz(false);

      const first = targetVar.moves[0];
      if (first && first.isStudentMove) {
        setLearnFeedback({
          tone: 'neutral',
          title:
            stage === 'guided'
              ? `Step 1: Play ${first.san} (${first.from} → ${first.to})`
              : 'Your turn — play the opening move',
          body:
            stage === 'guided'
              ? first.why
              : `No arrows this time. Start the ${targetVar.name} from memory.`,
          watchOut: stage === 'guided' ? first.watchOut : undefined,
        });
      } else if (first) {
        setLearnFeedback({
          tone: 'neutral',
          title: stage === 'guided' ? 'Watch how the opponent opens…' : 'Opponent moving…',
          body: targetVar.spotCue,
        });
        schedule(() => {
          setLearnPly(1);
          playSound('move');
          setLearnOpponentNote({ san: first.san, why: first.why });
          const studentMove = targetVar.moves[1];
          if (studentMove) {
            setLearnFeedback({
              tone: 'neutral',
              title:
                stage === 'guided'
                  ? `Your response: Play ${studentMove.san} (${studentMove.from} → ${studentMove.to})`
                  : 'Your turn — play your response',
              body:
                stage === 'guided'
                  ? studentMove.why
                  : `Find the right reply to ${first.san} on your own.`,
              watchOut: stage === 'guided' ? studentMove.watchOut : undefined,
            });
          }
        }, 420);
      }
    },
    [clearTimers, schedule]
  );

  useEffect(() => {
    if (mode === 'learn') {
      startLearnStage(initialLearnStage, variation);
    }
  }, [mode, variation, initialLearnStage, startLearnStage]);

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
  // DRILL MODE STATE (FSRS Active Recall + readable Why hold + side grouping)
  // =========================================================================
  const [drillQueue, setDrillQueue] = useState<DrillCardItem[]>([]);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillAttempts, setDrillAttempts] = useState(0);
  const [drillHintUsed, setDrillHintUsed] = useState(false);
  const [drillCardStartMs, setDrillCardStartMs] = useState(Date.now());
  const [drillIdeaSolved, setDrillIdeaSolved] = useState(false);
  const [drillWaitingAdvance, setDrillWaitingAdvance] = useState(false);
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
      // Already grouped by side (White first, then Black) inside getDueQueue!
      const due = getDueQueue(repertoire, store).slice(0, 14);
      for (const d of due) {
        const op = repertoire.openingById[d.openingId];
        const v = repertoire.variationById[d.variationId];
        if (!op || !v) continue;
        const idx = v.moves.findIndex((m) => m.isStudentMove && m.beforeKey === d.positionKey);
        if (idx !== -1) pushFromMove(op, v, idx);
      }
    } else {
      const dueInVar = new Set(
        getDueQueue(repertoire, store, { openingId: opening.id, variationId: variation.id }).map(
          (d) => d.cardId
        )
      );
      const studentIndices = variation.moves
        .map((m, idx) => (m.isStudentMove ? idx : -1))
        .filter((i) => i !== -1);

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
      setDrillWaitingAdvance(false);
      setDrillIdeaSolved(!item?.askIdeaCheck);
      setDrillCardStartMs(Date.now());
      if (!item) return;

      if (item.prevMove) {
        setDrillStepFen(item.prevMove.beforeFen);
        setDrillLastMove(null);
        schedule(() => {
          setDrillStepFen(item.move.beforeFen);
          setDrillLastMove({ from: item.prevMove!.from, to: item.prevMove!.to });
          playSound('move', 0.28);
        }, 260);
      } else {
        setDrillStepFen(item.move.beforeFen);
        setDrillLastMove(null);
      }

      if (item.askIdeaCheck && item.move.ideaCheck) {
        setDrillFeedback({
          tone: 'neutral',
          title: 'Idea Check — Tap a square on the board',
          body: item.move.ideaCheck.prompt,
        });
      } else {
        setDrillFeedback({
          tone: 'neutral',
          title: `${item.opening.shortName} · ${item.variation.name}`,
          body: item.prevMove
            ? `Opponent played ${item.prevMove.san}. Play your book move.`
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

  const advanceDrillCard = useCallback(
    (queue: DrillCardItem[], currentIdx: number) => {
      clearTimers();
      setDrillWaitingAdvance(false);
      const nextIdx = currentIdx + 1;
      if (nextIdx >= queue.length) {
        setDrillDoneSummary({
          total: queue.length,
          cleanFirstTry: drillStatsRef.current.clean,
          heatUps: drillStatsRef.current.heatUps,
          watchMove: drillStatsRef.current.watchMove,
        });
        if (drillStatsRef.current.heatUps.length > 0) {
          triggerCelebration();
        }
      } else {
        setDrillIdx(nextIdx);
        presentDrillCard(queue[nextIdx]);
      }
    },
    [clearTimers, presentDrillCard, triggerCelebration]
  );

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
  // 60s BLITZ STATE (Learned cards ONLY, locked until 8 learned, grouped by side)
  // =========================================================================
  const learnedCardsCount = useMemo(
    () => Object.values(store.reviews).filter((r) => r.attempts > 0).length,
    [store.reviews]
  );
  const blitzUnlocked = learnedCardsCount >= BLITZ_UNLOCK_COUNT;

  const [blitzActive, setBlitzActive] = useState(false);
  const [blitzSeconds, setBlitzSeconds] = useState(60);
  const [blitzScore, setBlitzScore] = useState(0);
  const [blitzCombo, setBlitzCombo] = useState(0);
  const [blitzMaxCombo, setBlitzMaxCombo] = useState(0);
  const [blitzCorrect, setBlitzCorrect] = useState(0);
  const [blitzMisses, setBlitzMisses] = useState(0);
  const [blitzQueue, setBlitzQueue] = useState<DrillCardItem[]>([]);
  const [blitzPtr, setBlitzPtr] = useState(0);
  const [blitzFen, setBlitzFen] = useState(START_FEN);
  const [blitzLastMove, setBlitzLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [blitzNote, setBlitzNote] = useState('Hit Start to run 60 seconds of rapid recall from your learned moves.');
  const [blitzFinished, setBlitzFinished] = useState(false);
  const [comboPopKey, setComboPopKey] = useState(0);

  const blitzCurrent = blitzActive ? blitzQueue[blitzPtr % Math.max(1, blitzQueue.length)] ?? null : null;

  const buildBlitzQueue = useCallback((): DrillCardItem[] => {
    const whitePool: DrillCardItem[] = [];
    const blackPool: DrillCardItem[] = [];
    const seen = new Set<string>();
    const learnedIds = new Set(
      Object.values(store.reviews)
        .filter((r) => r.attempts > 0)
        .map((r) => r.cardId)
    );

    for (const op of repertoire.openings) {
      for (const v of op.variations) {
        v.moves.forEach((mv, idx) => {
          if (!mv.isStudentMove) return;
          const cardId = makeCardIdLocal(op.id, op.side, mv.beforeKey);
          if (!learnedIds.has(cardId) || seen.has(cardId)) return;
          seen.add(cardId);
          const item: DrillCardItem = {
            cardId,
            opening: op,
            variation: v,
            move: mv,
            prevMove: idx > 0 ? v.moves[idx - 1] : null,
            heatBefore: getCardHeatLevel(store.reviews[cardId]),
            askIdeaCheck: false,
          };
          if (op.side === 'w') whitePool.push(item);
          else blackPool.push(item);
        });
      }
    }

    // Shuffle within each color so the board flips at most ONCE!
    const shuffle = (arr: DrillCardItem[]) => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    return [...shuffle(whitePool), ...shuffle(blackPool)];
  }, [repertoire, store.reviews]);

  const showBlitzItem = useCallback((item: DrillCardItem | undefined) => {
    if (!item) return;
    setBlitzFen(item.move.beforeFen);
    setBlitzLastMove(item.prevMove ? { from: item.prevMove.from, to: item.prevMove.to } : null);
    setBlitzNote(`${item.opening.shortName} · ${item.variation.name}`);
  }, []);

  const startBlitz = useCallback(() => {
    if (!blitzUnlocked) return;
    clearTimers();
    const queue = buildBlitzQueue();
    if (queue.length === 0) return;
    setBlitzQueue(queue);
    setBlitzPtr(0);
    setBlitzActive(true);
    setBlitzFinished(false);
    setBlitzSeconds(60);
    setBlitzScore(0);
    setBlitzCombo(0);
    setBlitzMaxCombo(0);
    setBlitzCorrect(0);
    setBlitzMisses(0);
    showBlitzItem(queue[0]);
  }, [blitzUnlocked, clearTimers, buildBlitzQueue, showBlitzItem]);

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
      if (blitzScore > store.blitzHighScore) {
        triggerCelebration();
      }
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
  // SPAR MODE STATE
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
    body: 'Line name is hidden. Read their moves, spot traps, and stay sharp even after they leave book.',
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

  const sparRun = useRef(0); // a reply from an earlier round is ignored
  const sparJudged = useRef<Promise<{ from: number; to: number; best: string } | null>>(Promise.resolve(null));

  const playSparOpponentTurn = useCallback(
    (currentFen: string, activeVars: string[], offBookPlies: number, quizAlreadyDone: boolean, yourMove?: { before: string; san: string }) => {
      const run = sparRun.current;
      if (yourMove) sparJudged.current = judgeMove(yourMove.before, currentFen);
      const judged = yourMove ? sparJudged.current : Promise.resolve(null);
      const board = new Chess(currentFen);
      schedule(async () => {
        const reply = await sparReply({
          opening, fen: currentFen, positionKey: normalizeFenLocal(currentFen), store,
          allowedVariationIds: activeVars.length > 0 ? activeVars : undefined,
          offBook: Boolean(yourMove) || offBookPlies > 0, ply: (board.moveNumber() - 1) * 2 + (board.turn() === 'b' ? 1 : 0),
        });
        const verdict = await judged;
        if (sparRun.current !== run) return;
        if (!reply) {
          setSparComplete(true);
          setSparStatus({ tone: 'good', title: 'Game over', body: 'Play another round to see a different reply.' });
          return;
        }
        const mv = board.move({ from: reply.uci.slice(0, 2), to: reply.uci.slice(2, 4), promotion: reply.uci[4] });
        playSound(mv.captured ? 'capture' : 'move');
        setSparFen(board.fen());
        setSparLastMove({ from: mv.from, to: mv.to });
        setSparMoves((prev) => [...prev, mv.san]);
        setSparHintArrows([]);
        const nextVars = reply.variationIds.length > 0 ? reply.variationIds : activeVars;
        setSparActiveVarIds(nextVars);

        if (reply.fromBook) {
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
            body: reply.isTrap ? 'Careful. That can be the start of a trap.' : 'Read the position and play your book move.',
          });
          return;
        }

        setSparInBook(false);
        const played = offBookPlies + 1;
        setSparOffBookPlies(played);
        const slip = verdict && verdict.from - verdict.to >= 10 && yourMove
          ? `${yourMove.san} took your winning chance from ${verdict.from}% to ${verdict.to}%. ${verdict.best} was better. ` : '';
        if (board.isGameOver() || played === SPAR_LENGTH) {
          const mated = board.isCheckmate();
          setSparComplete(true);
          const now = mated ? null : await judgeMove(board.fen(), board.fen());
          if (sparRun.current !== run) return;
          const chance = now?.from ?? null;
          const lead = materialLead(board.fen(), opening.side);
          if (!mated && (chance ?? 50 + lead) >= 50) triggerCelebration();
          setSparStatus({
            tone: mated || (chance ?? 50 + lead) < 45 ? 'warn' : 'good',
            title: mated ? 'Checkmate. They got you.' : board.isGameOver() ? 'It’s a draw'
              : chance === null ? (lead > 0 ? `You’re ahead by ${lead}` : lead < 0 ? `You’re behind by ${-lead}` : 'Even material')
              : chance >= 65 ? 'You came out ahead' : chance >= 45 ? 'You held your own' : 'They came out ahead',
            body: mated ? `${slip}Play it again and look for the check that started it.`
              : board.isGameOver() ? slip || 'Neither side can win from here.'
              : `${slip}${chance === null ? 'Counting pieces: pawn 1, knight or bishop 3, rook 5, queen 9.' : `Stockfish gives you a ${chance}% winning chance here${lead ? `, and you’re ${lead > 0 ? 'up' : 'down'} ${Math.abs(lead)} in pieces` : ''}.`}`,
          });
          return;
        }
        setSparStatus({
          tone: slip || reply.surprise ? 'warn' : 'neutral',
          title: reply.surprise ? `${mv.san} isn’t in your book` : played === 1 ? `Your line is finished. They played ${mv.san}` : `Opponent played ${mv.san}`,
          body: `${slip}${reply.surprise ? 'Real opponents do this. What does it attack, and what did it leave loose?' : slip ? '' : played === 1 ? 'You’re on your own now. Finish developing and watch for loose pieces.' : 'What does it attack, and what did it leave loose?'}`.trim(),
        });
      }, 380);
    },
    [opening, store, schedule, triggerCelebration]
  );

  /** Past the end of the round, against the same opponent. */
  const keepSparring = () => {
    setSparComplete(false);
    setSparOffBookPlies(SPAR_LENGTH + 1);
    setSparStatus({ tone: 'neutral', title: 'Playing on', body: 'Your move. See if you can finish it.' });
  };

  const startSpar = useCallback(() => {
    clearTimers();
    sparRun.current++;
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
    if (mode === 'spar') startSpar();
    return () => {
      sparRun.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, opening.id]);

  // =========================================================================
  // UNIFIED MOVE HANDLER
  // =========================================================================
  const triggerCorrectFlash = (sq: Square) => {
    setCorrectFlash({ square: sq, nonce: ++flashNonceRef.current });
  };

  const triggerWrongShake = (from: Square, to: Square) => {
    setWrongAttempt({ from, to, nonce: ++flashNonceRef.current });
    playSound('wrong');
  };

  const applyReviewAndCheckDailyGoal = (
    params: Parameters<typeof reviewCard>[1]
  ) => {
    onUpdateStore((prev) => {
      const beforeReps = getStreakInfo(prev).todayReps;
      const next = reviewCard(prev, params);
      const afterReps = getStreakInfo(next).todayReps;
      if (beforeReps < 5 && afterReps >= 5) {
        triggerCelebration();
      }
      return next;
    });
  };

  const handleBoardMove = (from: Square, to: Square, promotion?: string) => {
    const uci = `${from}${to}${promotion ?? ''}`;

    // --- OUTLINE PLAYABLE BOARD ---
    if (mode === 'outline') {
      const baseFen = outlineOffBook?.fen ?? outlineNode?.afterFen ?? START_FEN;
      const g = new Chess(baseFen);
      const played = g.move({ from, to, promotion });
      if (!played) return;

      // Check if this move matches a child of the current outlineNode (or root if none)
      const candidates = outlineOffBook ? [] : outlineNode ? outlineNode.children : opening.tree;
      const matchingChild = candidates.find((c) => c.uci === uci);
      if (matchingChild) {
        playSound(played.captured ? 'capture' : 'move', 0.3);
        setOutlineOffBook(null);
        setOutlineNode(matchingChild);
        if (!matchingChild.variationIds.includes(variation.id)) {
          onSelectVariation(matchingChild.primaryVariationId);
        }
        return;
      }

      // Off-book exploration — calm neutral preview, no penalty, no SRS write
      playSound(played.captured ? 'capture' : 'move', 0.26);
      setOutlineOffBook({
        fen: g.fen(),
        lastMove: { from, to },
        note: `${played.san} isn’t in your ${opening.shortName} book yet. Keep exploring freely, or click Back to book.`,
      });
      return;
    }

    // --- LEARN MODE ---
    if (mode === 'learn' && !trapPlayback && learnStage !== 'plan') {
      const expected = variation.moves[learnPly];
      if (!expected || !expected.isStudentMove) return;

      if (uci === expected.uci) {
        playSound('correct');
        triggerCorrectFlash(to);

        // Accurate grading on From-Memory pass!
        if (learnStage === 'recall') {
          const grade: ReviewGrade = learnMoveMissed ? 'again' : learnHintOn ? 'hard' : 'good';
          applyReviewAndCheckDailyGoal({
            cardId: makeCardIdLocal(opening.id, opening.side, expected.beforeKey),
            openingId: opening.id,
            variationId: variation.id,
            side: opening.side,
            positionKey: expected.beforeKey,
            grade,
          });
        }

        const lastOfMine = !variation.moves.slice(learnPly + 1).some((m) => m.isStudentMove);
        if (learnStage === 'guided') {
          // Guided moves count toward today; finishing the line marks it as walked through.
          onUpdateStore((prev) => {
            const next = countGuidedMove(prev);
            if (getStreakInfo(prev).todayReps < 5 && getStreakInfo(next).todayReps >= 5) triggerCelebration();
            return lastOfMine ? recordWalkthrough(next, variation.id) : next;
          });
        }

        setLearnHintOn(false);
        setLearnMoveMissed(false);
        const nextPly = learnPly + 1;
        setLearnPly(nextPly);

        if (nextPly >= variation.moves.length) {
          triggerCelebration();
          setLearnOpponentNote(null);
          setLearnStage('plan');
          setLearnFeedback({
            tone: 'good',
            title:
              learnStage === 'guided'
                ? 'Walkthrough complete!'
                : 'Nailed it on your own!',
            body:
              learnStage === 'guided'
                ? 'See why this setup pays off, how to counter tricky gambits, then try it by yourself.'
                : 'You played the full line from memory. Ready for a gambit counter or a real Spar?',
          });
          return;
        }

        const opponentMove = variation.moves[nextPly];
        if (opponentMove && !opponentMove.isStudentMove) {
          setLearnFeedback({
            tone: 'good',
            title: `Nice — ${expected.san}`,
            body: expected.why,
          });
          schedule(() => {
            playSound('move');
            const afterOppPly = nextPly + 1;
            setLearnPly(afterOppPly);
            setLearnOpponentNote({ san: opponentMove.san, why: opponentMove.why });
            if (afterOppPly >= variation.moves.length) {
              triggerCelebration();
              setLearnStage('plan');
              setLearnFeedback({
                tone: 'good',
                title:
                  learnStage === 'guided'
                    ? 'Walkthrough complete!'
                    : 'Nailed it on your own!',
                body: 'See the benefits of this setup and how to counter opponent gambits below.',
              });
            } else {
              const nextStudent = variation.moves[afterOppPly];
              const stepNum = variation.moves
                .slice(0, afterOppPly + 1)
                .filter((m) => m.isStudentMove).length;
              setLearnFeedback({
                tone: 'neutral',
                title:
                  learnStage === 'guided'
                    ? `Step ${stepNum}: Play ${nextStudent.san} (${nextStudent.from} → ${nextStudent.to})`
                    : 'Your turn — play the response',
                body:
                  learnStage === 'guided'
                    ? nextStudent.why
                    : `How do you answer ${opponentMove.san}?`,
                watchOut: learnStage === 'guided' ? nextStudent.watchOut : undefined,
              });
            }
          }, 480);
        }
        return;
      }

      // Sound alternative: neutral amber nudge, NO shake, NO wrong sound!
      const alt = expected.acceptableAlternatives.find((a) => a.uci === uci);
      if (alt) {
        playSound('move', 0.24);
        setLearnFeedback({
          tone: 'warn',
          title: `${alt.san} is a sound move — just a different line`,
          body: `No penalty. For ${variation.name}, look for ${learnStage === 'guided' ? expected.san : 'the book move'}.`,
        });
        return;
      }

      triggerWrongShake(from, to);
      setLearnHintOn(true);
      setLearnMoveMissed(true);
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
      if (!card || !drillIdeaSolved || drillWaitingAdvance) return;

      if (uci === card.move.uci) {
        const elapsedSec = (Date.now() - drillCardStartMs) / 1000;
        let grade: ReviewGrade = 'good';
        if (drillAttempts > 0) grade = 'again';
        else if (drillHintUsed || elapsedSec > 10) grade = 'hard';
        else if (elapsedSec < 2.2) grade = 'easy';

        playSound('correct', 0.38, drillStatsRef.current.clean);
        triggerCorrectFlash(to);
        setDrillStepFen(card.move.afterFen);
        setDrillLastMove({ from, to });

        if (drillAttempts === 0 && !drillHintUsed) {
          drillStatsRef.current.clean += 1;
        }

        onUpdateStore((prev) => {
          // The miss was already recorded when it happened; fixing it isn't a second miss.
          if (drillAttempts > 0) return prev;
          const beforeReps = getStreakInfo(prev).todayReps;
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
          if (beforeReps < 5 && getStreakInfo(next).todayReps >= 5) {
            triggerCelebration();
          }
          return next;
        });

        setDrillFeedback({
          tone: 'good',
          title: `Correct — ${card.move.san}`,
          body: card.move.why,
        });

        // Fast auto-advance on Easy (<2.2s); hold 1.7s on Good/Hard/Again so "Why" is readable (with instant Next button)
        const holdMs = grade === 'easy' ? 450 : 1700;
        setDrillWaitingAdvance(true);
        schedule(() => advanceDrillCard(drillQueue, drillIdx), holdMs);
        return;
      }

      // Sound alternative: neutral amber nudge, NO shake, NO wrong sound, NO penalty!
      const alt = card.move.acceptableAlternatives.find((a) => a.uci === uci);
      if (alt) {
        playSound('move', 0.24);
        setDrillFeedback({
          tone: 'warn',
          title: `Good move (${alt.san}), just a different line`,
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
        applyReviewAndCheckDailyGoal({
          cardId: card.cardId,
          openingId: card.opening.id,
          variationId: card.variation.id,
          side: card.opening.side,
          positionKey: card.move.beforeKey,
          grade: 'again',
          mistakeUci: uci,
        });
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
          arrows: [{ from: card.move.from, to: card.move.to, kind: 'play' }],
        });
      }
      return;
    }

    // --- 60s BLITZ MODE ---
    if (mode === 'blitz' && blitzActive && blitzCurrent) {
      if (uci === blitzCurrent.move.uci) {
        const nextCombo = blitzCombo + 1;
        playSound('correct', 0.38, nextCombo);
        triggerCorrectFlash(to);
        setBlitzCombo(nextCombo);
        setBlitzMaxCombo((m) => Math.max(m, nextCombo));
        setBlitzCorrect((c) => c + 1);
        setBlitzScore((s) => s + 10 + Math.min(15, nextCombo * 2));
        setComboPopKey((k) => k + 1);
        setBlitzFen(blitzCurrent.move.afterFen);
        setBlitzLastMove({ from, to });
        const nextPtr = blitzPtr + 1;
        schedule(() => {
          setBlitzPtr(nextPtr);
          showBlitzItem(blitzQueue[nextPtr % blitzQueue.length]);
        }, 240);
      } else if (blitzCurrent.move.acceptableAlternatives.some((a) => a.uci === uci)) {
        playSound('move', 0.24);
        setBlitzNote('Good move, but not the one in your book. Try again, no penalty.');
      } else {
        triggerWrongShake(from, to);
        setBlitzCombo(0);
        setBlitzMisses((m) => m + 1);
        setBlitzSeconds((s) => Math.max(0, s - 2));
        setBlitzNote(`Miss (−2s): Book move was ${blitzCurrent.move.san}. Added to your next Drill.`);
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

        // Sound alternative: neutral amber nudge, NO shake, NO wrong sound!
        const altMatch = bookEdges.find((e) =>
          e.acceptableAlternatives.some((a) => a.uci === uci)
        );
        if (altMatch) {
          playSound('move', 0.24);
          setSparStatus({
            tone: 'warn',
            title: `${played.san} is playable — just off our line`,
            body: `No penalty. Try the ${opening.shortName} repertoire move instead.`,
          });
          return;
        }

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
        setSparHintArrows(
          expected.threatArrows.length > 0
            ? expected.threatArrows
            : [{ from: expected.uci.slice(0, 2), to: expected.uci.slice(2, 4), kind: 'play' }]
        );
        setSparStatus({
          tone: 'bad',
          title: `${played.san} leaves book — try ${expected.san}`,
          body: expected.watchOut ?? expected.why,
        });
        return;
      }

      playSound(played.captured ? 'capture' : 'move');
      const nextFen = g.fen();
      setSparFen(nextFen);
      setSparLastMove({ from, to });
      setSparMoves((prev) => [...prev, played.san]);
      setSparHintArrows([]);
      if (g.isGameOver()) {
        setSparComplete(true);
        if (g.isCheckmate()) triggerCelebration();
        setSparStatus({
          tone: 'good',
          title: g.isCheckmate() ? 'Checkmate. You won!' : 'Draw',
          body: g.isCheckmate() ? 'You took the opening all the way to mate.' : 'Neither side can win from here.',
        });
      } else {
        playSparOpponentTurn(nextFen, sparActiveVarIds, sparOffBookPlies, sparQuizDone, { before: sparFen, san: played.san });
      }
    }
  };

  // Idea Check square tap handler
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
  // COMPUTE BOARD PROPS (Board position & size NEVER change!)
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

    if (mode === 'guide') {
      const mainMoves = opening.variations[0]?.moves ?? [];
      const mv = guidePly > 0 ? mainMoves[guidePly - 1] : null;
      const arrows: BoardArrow[] = mv
        ? mv.arrows.slice(0, 1).map<BoardArrow>((a) => ({
            ...a,
            kind: mv.isStudentMove ? 'idea' : 'threat',
          }))
        : [];
      return {
        fen: mv ? mv.afterFen : START_FEN,
        orientation,
        interactive: false,
        allowedColor: 'both' as const,
        lastMove: mv ? { from: mv.from, to: mv.to } : null,
        arrows,
        previewGhost: false,
        squareTapMode: false,
        headerTitle: opening.shortName,
        headerSub: mv ? `Main line · Move ${Math.ceil(mv.ply / 2)}` : 'Opening overview',
        comboLevel: 0 as const,
      };
    }

    if (mode === 'outline') {
      if (outlineOffBook) {
        return {
          fen: outlineOffBook.fen,
          orientation,
          interactive: true,
          allowedColor: 'both' as const,
          lastMove: outlineOffBook.lastMove,
          arrows: [] as BoardArrow[],
          previewGhost: false,
          squareTapMode: false,
          headerTitle: opening.shortName,
          headerSub: 'Off-book preview',
          comboLevel: 0 as const,
        };
      }

      const node = outlineNode;
      // Show at most 1 clean editorial arrow per move (threat dashed red for opponent, slim idea blue for student)
      const arrows: BoardArrow[] = node
        ? [
            ...(node.threatArrows.length > 0
              ? node.threatArrows.slice(0, 1)
              : node.arrows.slice(0, 1).map<BoardArrow>((a) => ({
                  ...a,
                  kind: !node.isStudentMove ? 'threat' : 'idea',
                }))),
          ]
        : [];
      return {
        fen: node?.afterFen ?? opening.signatureFen,
        orientation,
        interactive: true,
        allowedColor: 'both' as const,
        lastMove: node ? { from: node.uci.slice(0, 2), to: node.uci.slice(2, 4) } : null,
        arrows,
        previewGhost: false,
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
      // If inspecting an earlier move in the strip, show that exact position cleanly
      if (learnInspectPly !== null) {
        const inspected = variation.moves[learnInspectPly - 1];
        return {
          fen: inspected ? inspected.afterFen : START_FEN,
          orientation,
          interactive: false,
          allowedColor: opening.side,
          lastMove: inspected ? { from: inspected.from, to: inspected.to } : null,
          arrows: inspected
            ? inspected.arrows.slice(0, 1).map<BoardArrow>((a) => ({
                ...a,
                kind: inspected.isStudentMove ? 'idea' : 'threat',
              }))
            : [],
          previewGhost: false,
          squareTapMode: false,
          headerTitle: opening.shortName,
          headerSub: `Reviewing move ${learnInspectPly} · ${variation.name}`,
          comboLevel: 0 as const,
        };
      }
      const prevMove = learnPly > 0 ? variation.moves[learnPly - 1] : null;
      const curMove = variation.moves[learnPly];
      const fen = prevMove ? prevMove.afterFen : START_FEN;
      // Clean single arrow in Guided mode (never floating secondary arrows from empty squares!)
      const arrows: BoardArrow[] = [];
      if (learnStage === 'guided' && curMove?.isStudentMove) {
        arrows.push({ from: curMove.from, to: curMove.to, kind: 'play' });
      } else if (learnHintOn && curMove?.isStudentMove) {
        arrows.push({ from: curMove.from, to: curMove.to, kind: 'play' });
      }
      if (learnFeedback?.threatArrows && learnFeedback.tone === 'bad') {
        arrows.push(...learnFeedback.threatArrows.slice(0, 1));
      }

      return {
        fen,
        orientation,
        interactive: learnStage !== 'plan' && Boolean(curMove?.isStudentMove),
        allowedColor: opening.side,
        lastMove: prevMove ? { from: prevMove.from, to: prevMove.to } : null,
        arrows: arrows.slice(0, 2),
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
        arrows.push({ from: card.move.from, to: card.move.to, kind: 'play' });
      }
      if (drillFeedback?.arrows) {
        arrows.push(...drillFeedback.arrows);
      }
      return {
        fen: drillStepFen ?? card?.move.beforeFen ?? opening.signatureFen,
        orientation,
        interactive: Boolean(card) && !drillDoneSummary && !drillWaitingAdvance,
        allowedColor: card?.opening.side ?? opening.side,
        lastMove: drillLastMove,
        arrows: arrows.slice(0, 3),
        previewGhost: false,
        squareTapMode: Boolean(card && card.askIdeaCheck && !drillIdeaSolved),
        headerTitle: card?.opening.shortName ?? opening.shortName,
        headerSub: globalDueSession
          ? `Due Reps (${Math.min(drillIdx + 1, drillQueue.length)}/${drillQueue.length})`
          : variation.name,
        comboLevel: 0 as const,
      };
    }

    if (mode === 'blitz') {
      return {
        fen: blitzActive ? blitzFen : opening.signatureFen,
        orientation,
        interactive: blitzActive && Boolean(blitzCurrent),
        allowedColor: blitzCurrent?.opening.side ?? opening.side,
        lastMove: blitzActive ? blitzLastMove : null,
        arrows: [],
        previewGhost: false,
        squareTapMode: false,
        headerTitle: blitzCurrent?.opening.shortName ?? '60s Blitz',
        headerSub: blitzActive ? `Combo ×${blitzCombo}` : blitzUnlocked ? 'Ready' : `${learnedCardsCount}/${BLITZ_UNLOCK_COUNT} learned`,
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
      headerSub:
        sparQuizDone && sparActiveVarIds.length === 1
          ? opening.variations.find((v) => v.id === sparActiveVarIds[0])?.name ?? 'Sparring'
          : 'Hidden line · Read the board',
      comboLevel: 0 as const,
    };
  }, [
    mode,
    opening,
    variation,
    flipped,
    guidePly,
    outlineOffBook,
    outlineNode,
    trapPlayback,
    learnPly,
    learnInspectPly,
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
    drillWaitingAdvance,
    drillIdeaSolved,
    globalDueSession,
    blitzFen,
    blitzActive,
    blitzCurrent,
    blitzLastMove,
    blitzCombo,
    blitzUnlocked,
    learnedCardsCount,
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
        setSparHintArrows([{ from: book.uci.slice(0, 2), to: book.uci.slice(2, 4), kind: 'play' }]);
        setSparStatus({ tone: 'neutral', title: `Hint: ${book.san}`, body: book.why });
      }
    }
  };

  const currentLearnMove = variation.moves[learnPly];

  // Next variation helper for seamless progression after finishing a Learn line
  const nextVariation = useMemo(() => {
    const idx = opening.variations.findIndex((v) => v.id === variation.id);
    if (idx === -1 || opening.variations.length <= 1) return null;
    return opening.variations[(idx + 1) % opening.variations.length];
  }, [opening.variations, variation.id]);

  const cycleOpening = (delta: -1 | 1) => {
    const idx = repertoire.openings.findIndex((o) => o.id === opening.id);
    if (idx === -1) return;
    const nextIdx = (idx + delta + repertoire.openings.length) % repertoire.openings.length;
    onSelectOpening(repertoire.openings[nextIdx].id);
  };

  return (
    <div className="studio-layout">
      {/* LEFT STICKY BOARD COLUMN — NEVER MOVES OR RESIZES */}
      <div className="board-column">
        <div className="studio-nav-bar">
          <div className="board-title-group">
            <button
              type="button"
              className="studio-back-btn"
              onClick={onBackToLibrary}
              title="Back to all openings"
            >
              <ArrowLeft size={15} />
              <span>Openings</span>
            </button>
            <span style={{ color: 'var(--line)' }}>/</span>
            <span className={`side-swatch ${opening.side === 'w' ? 'white' : 'black'}`} />
            <span className="board-opening-name">{boardView.headerTitle}</span>
            <span className="nav-sep-sub" style={{ color: 'var(--line)' }}>·</span>
            <span className="board-var-name">{boardView.headerSub}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn-ghost opening-cycle-btn"
              style={{ height: 30, padding: '0 6px' }}
              onClick={() => cycleOpening(-1)}
              title="Previous opening"
              aria-label="Previous opening"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="btn-ghost opening-cycle-btn"
              style={{ height: 30, padding: '0 6px' }}
              onClick={() => cycleOpening(1)}
              title="Next opening"
              aria-label="Next opening"
            >
              <ChevronRight size={16} />
            </button>
            <HeatPill level={varHeat.level} score={varHeat.score} />
          </div>
        </div>

        <div
          key={`stage-${celebrateNonce}`}
          className={[
            'board-stage',
            boardView.comboLevel > 0 ? `combo-${boardView.comboLevel}` : '',
            celebrateNonce > 0 ? 'celebrate-sweep' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <ChessBoard
            fen={boardView.fen}
            orientation={boardView.orientation}
            theme={boardTheme}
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
            {(mode === 'outline' || mode === 'guide') && (
              <>
                <button type="button" className="btn-ghost" onClick={() => stepBoard(-1)} title="Previous move (←)">
                  <ChevronLeft size={18} />
                </button>
                <button type="button" className="btn-ghost" onClick={() => stepBoard(1)} title="Next move (→)">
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
                if (mode === 'guide') setGuidePly(0);
                if (mode === 'learn') startLearnStage(learnStage === 'plan' ? learnLastStage : learnStage, variation);
                if (mode === 'drill') startDrillSession();
                if (mode === 'spar') startSpar();
                if (mode === 'blitz') startBlitz();
                if (mode === 'outline') {
                  setOutlineOffBook(null);
                  if (opening.tree[0]) setOutlineNode(opening.tree[0]);
                }
              }}
              title="Restart"
            >
              <RotateCcw size={15} />
              Reset
            </button>
          </div>

          <div className="board-controls-group">
            {/* 4 Refined Board Themes: Warm Linen & Sage (default), Walnut, Classic Green, Quiet Slate */}
            <div className="theme-swatches desk-only" role="group" aria-label="Board theme">
              {(
                [
                  ['linen', 'Warm Linen & Sage', 'linear-gradient(135deg, #efeae0 50%, #7d927d 50%)'],
                  ['walnut', 'Warm Walnut', 'linear-gradient(135deg, #ede2cf 50%, #9e7b59 50%)'],
                  ['green', 'Tournament Green', 'linear-gradient(135deg, #ebecd0 50%, #739552 50%)'],
                  ['slate', 'Quiet Slate', 'linear-gradient(135deg, #e3e8eb 50%, #6f8796 50%)'],
                ] as const
              ).map(([id, label, bg]) => (
                <button
                  key={id}
                  type="button"
                  className={`theme-swatch-btn ${boardTheme === id ? 'active' : ''}`}
                  style={{ background: bg }}
                  title={label}
                  aria-label={label}
                  aria-pressed={boardTheme === id}
                  onClick={() => onChangeBoardTheme(id)}
                />
              ))}
            </div>

            <select
              aria-label="Switch opening"
              className="desk-only"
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
              ['learn', 'Practice', BookOpen],
              ['drill', 'Drill', Repeat],
              ['spar', 'Spar', Swords],
              ['outline', 'Outline', MapIcon],
              ['guide', 'Guide', BookMarked],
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

        {/* VARIATION SWITCHER CHIPS — visible across Outline, Learn, Drill (when single opening) */}
        {(mode === 'outline' || mode === 'learn' || (mode === 'drill' && !globalDueSession)) && (
          <div className="var-strip" role="group" aria-label="Select variation">
            {opening.variations.map((v) => {
              const vh = getVariationHeat(v, store);
              const active = v.id === variation.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  className={`var-chip ${active ? 'active' : ''}`}
                  onClick={() => onSelectVariation(v.id)}
                >
                  <span className={`heat-dot heat-bg-${vh.level}`} />
                  <span>{v.name}</span>
                  {v.trapBadge && <span className="trap-chip">Trap</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* GUIDE TAB (Why it works, How it works, Traps, & Verified YouTube Lessons) */}
        {mode === 'guide' && (
          <GuideView
            opening={opening}
            onHighlightSquare={setHighlightedSquare}
            onLaunchMode={(targetMode, varId, targetLearnStage) => {
              const nextV = varId ? opening.variations.find((v) => v.id === varId) : variation;
              if (varId) onSelectVariation(varId);
              onChangeMode(targetMode);
              if (targetMode === 'learn' && targetLearnStage && nextV) {
                schedule(() => startLearnStage(targetLearnStage, nextV), 0);
              }
            }}
          />
        )}

        {/* OUTLINE TAB */}
        {mode === 'outline' && (
          <OutlineView
            opening={opening}
            store={store}
            selectedNodeId={outlineNode?.id ?? null}
            selectedVariationId={variation.id}
            offBookNote={outlineOffBook?.note ?? null}
            onClearOffBook={() => setOutlineOffBook(null)}
            onSelectNode={(node, varId) => {
              setOutlineOffBook(null);
              setOutlineNode(node);
              onSelectVariation(varId);
              playSound('move', 0.22);
            }}
            onHighlightSquare={setHighlightedSquare}
            onLaunchMode={(targetMode, varId, targetLearnStage) => {
              const nextV = opening.variations.find((v) => v.id === varId) ?? variation;
              onSelectVariation(varId);
              onChangeMode(targetMode);
              if (targetMode === 'learn' && targetLearnStage) {
                schedule(() => startLearnStage(targetLearnStage, nextV), 0);
              }
            }}
          />
        )}

        {/* PRACTICE / WALKTHROUGH TAB */}
        {mode === 'learn' && (() => {
          const guideData = OPENING_GUIDES[opening.id];
          const studentTotal = variation.moves.filter((m) => m.isStudentMove).length;
          const studentDone = variation.moves.slice(0, learnPly).filter((m) => m.isStudentMove).length;
          const playedMoves = variation.moves.slice(0, learnPly);

          return (
            <>
              <div className="panel-body" key={`learn-${variation.id}-${learnStage}`}>
                {/* 1-Click Switcher: Walk through with me <-> Practice by myself */}
                <div className="practice-toggle" role="group" aria-label="Practice style">
                  <button
                    type="button"
                    className={`practice-toggle-btn ${learnStage === 'guided' || (learnStage === 'plan' && learnLastStage === 'guided') ? 'active' : ''}`}
                    onClick={() => startLearnStage('guided', variation)}
                  >
                    Walk through with me
                  </button>
                  <button
                    type="button"
                    className={`practice-toggle-btn ${learnStage === 'recall' || (learnStage === 'plan' && learnLastStage === 'recall') ? 'active' : ''}`}
                    onClick={() => startLearnStage('recall', variation)}
                  >
                    Practice by myself
                  </button>
                </div>

                {/* Progress bar (never spoils upcoming moves!) */}
                {learnStage !== 'plan' && (
                  <div className="learn-progress" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--ink-2)' }}>
                      <span>{variation.name}</span>
                      <span className="tabular">
                        Your move {Math.min(studentDone + 1, studentTotal)} of {studentTotal}
                      </span>
                    </div>
                    <div className="progress-track">
                      {Array.from({ length: studentTotal }).map((_, i) => (
                        <div
                          key={i}
                          className={`progress-seg ${
                            i < studentDone ? 'done' : i === studentDone ? 'current' : ''
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Dedicated Opponent Response Callout — explains HOW and WHY the opponent replied */}
                {learnOpponentNote && learnStage !== 'plan' && !trapPlayback && learnInspectPly === null && (
                  <div className="opponent-callout" key={`${learnPly}-${learnOpponentNote.san}`}>
                    <span className="coach-slot-label" style={{ color: 'var(--accent)' }}>
                      Opponent responds: {learnOpponentNote.san}
                    </span>
                    <div style={{ fontSize: 14, color: 'var(--ink)', lineHeight: 1.48 }}>
                      <CoachText text={learnOpponentNote.why} onHighlightSquare={setHighlightedSquare} />
                    </div>
                  </div>
                )}

                {/* Active Coach Prompt / Trap Demo / Inspected Past Move */}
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
                ) : learnInspectPly !== null && variation.moves[learnInspectPly - 1] ? (
                  <div className="coach-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span className="coach-slot-label">
                        Reviewing {Math.ceil(learnInspectPly / 2)}
                        {variation.moves[learnInspectPly - 1].turn === 'w' ? '.' : '…'}
                        {variation.moves[learnInspectPly - 1].san}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ height: 26, fontSize: 12 }}
                        onClick={() => setLearnInspectPly(null)}
                      >
                        Resume →
                      </button>
                    </div>
                    <p className="coach-copy">
                      <CoachText text={variation.moves[learnInspectPly - 1].why} onHighlightSquare={setHighlightedSquare} />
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

                {/* Moves played so far (only revealed after playing — tap any past move to review!) */}
                {playedMoves.length > 0 && learnStage !== 'plan' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span className="coach-slot-label" style={{ fontSize: 11 }}>
                      Played so far (tap any move to review)
                    </span>
                    <div className="move-chain-row">
                      {playedMoves.map((mv, idx) => {
                        const inspecting = learnInspectPly === idx + 1;
                        return (
                          <button
                            key={`${mv.ply}-${mv.uci}`}
                            type="button"
                            className={`move-pill ${mv.isStudentMove ? '' : 'opponent'} ${inspecting ? 'selected' : ''}`}
                            onClick={() => setLearnInspectPly(inspecting ? null : idx + 1)}
                          >
                            {mv.turn === 'w' ? `${Math.ceil(mv.ply / 2)}.` : ''}
                            {mv.san}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* COMPLETION WRAP-UP: Benefits + Gambit Counters + Middlegame Plan */}
                {learnStage === 'plan' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* 1. Benefits of this opening */}
                    {guideData && (
                      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <span className="coach-slot-label" style={{ color: 'var(--good)' }}>
                          <CheckCircle2 size={14} />
                          Benefits of the {opening.shortName}
                        </span>
                        <ul className="benefit-list">
                          {guideData.benefits.map((b, i) => (
                            <li key={i} className="benefit-item">
                              <CheckCircle2 size={15} color="var(--good)" style={{ marginTop: 3 }} />
                              <span>
                                <CoachText text={b} onHighlightSquare={setHighlightedSquare} />
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {/* 2. Gambits & tricky moves opponents try — and how to counter them */}
                    {guideData && guideData.counters.length > 0 && (
                      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <span className="coach-slot-label">
                          How to counter gambits &amp; tricky moves
                        </span>
                        {guideData.counters.map((c) => {
                          const isCurrent = c.variationId === variation.id;
                          return (
                            <div key={c.variationId} className="counter-card">
                              <div className="counter-card-head">
                                <strong style={{ fontSize: 14, color: 'var(--ink)' }}>{c.name}</strong>
                                {!isCurrent && (
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                                    onClick={() => {
                                      onSelectVariation(c.variationId);
                                      const nextV = opening.variations.find((v) => v.id === c.variationId);
                                      if (nextV) startLearnStage('guided', nextV);
                                    }}
                                  >
                                    Walk through counter
                                    <ArrowRight size={13} />
                                  </button>
                                )}
                              </div>
                              <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.45 }}>
                                <strong style={{ color: '#f6b9c3' }}>Their idea:</strong>{' '}
                                <CoachText text={c.threat} onHighlightSquare={setHighlightedSquare} />
                              </div>
                              <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.45 }}>
                                <strong style={{ color: 'var(--accent)' }}>Your counter:</strong>{' '}
                                <CoachText text={c.counter} onHighlightSquare={setHighlightedSquare} />
                              </div>
                            </div>
                          );
                        })}
                      </section>
                    )}

                    {/* 3. What to do next (Middlegame Plan + Optional Quick Check) */}
                    <section style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span className="coach-slot-label">What to do next (Middlegame)</span>
                        <button
                          type="button"
                          className="btn-ghost"
                          style={{ height: 26, fontSize: 12 }}
                          onClick={() => setShowPlanQuiz((q) => !q)}
                        >
                          {showPlanQuiz ? 'Hide quiz' : 'Quick check'}
                        </button>
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 5, fontSize: 14, color: 'var(--ink-2)' }}>
                        {variation.plan.goals.map((goal, i) => (
                          <li key={i}>
                            <CoachText text={goal} onHighlightSquare={setHighlightedSquare} />
                          </li>
                        ))}
                      </ul>
                      {showPlanQuiz && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                          <strong style={{ fontSize: 14 }}>{variation.plan.question}</strong>
                          <div className="quiz-options">
                            {variation.plan.answers.map((ans, idx) => {
                              const picked = planAnswerIdx === idx;
                              const isRight = idx === variation.plan.correctIndex;
                              const cls =
                                planAnswerIdx === null ? '' : isRight ? 'correct' : picked ? 'wrong' : '';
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
                      )}
                    </section>
                  </div>
                )}
              </div>

              {/* Pinned Bottom Practice Actions */}
              <div className="panel-footer" style={{ flexWrap: 'wrap' }}>
                {learnStage === 'plan' ? (
                  <>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => startLearnStage('recall', variation)}
                    >
                      <Repeat size={15} />
                      Practice by myself
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => startLearnStage('guided', variation)}
                    >
                      Walk through again
                    </button>
                    <div style={{ flex: 1 }} />
                    {nextVariation && (
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => {
                          onSelectVariation(nextVariation.id);
                          startLearnStage('guided', nextVariation);
                        }}
                      >
                        Next: {nextVariation.name}
                        <ArrowRight size={14} />
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => onChangeMode('guide')}
                    >
                      Guide &amp; Videos
                    </button>
                    <div style={{ flex: 1 }} />
                    {learnStage === 'guided' ? (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => startLearnStage('recall', variation)}
                      >
                        Try by myself
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => startLearnStage('guided', variation)}
                      >
                        Walk through with me
                      </button>
                    )}
                  </>
                )}
              </div>
            </>
          );
        })()}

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
                      {drillDoneSummary.cleanFirstTry}/{drillDoneSummary.total} right on first try
                    </div>
                    <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 14 }}>
                      Every position is scheduled to return right before you forget it.
                    </p>
                  </div>

                  {drillDoneSummary.heatUps.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <span className="coach-slot-label">Moves that leveled up</span>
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
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                    <span className="tabular" style={{ color: 'var(--ink-2)' }}>
                      Rep {drillIdx + 1} of {drillQueue.length}
                    </span>
                    <HeatPill level={drillQueue[drillIdx].heatBefore} compact />
                  </div>

                  {/* Neutral progress bar (heat colors reserved for mastery!) */}
                  <div className="progress-track">
                    {drillQueue.map((c, idx) => (
                      <div
                        key={`${c.cardId}-${idx}`}
                        className={`progress-seg ${
                          idx < drillIdx ? 'done' : idx === drillIdx ? 'current' : ''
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
                      {drillWaitingAdvance && (
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ height: 32, fontSize: 13 }}
                            onClick={() => advanceDrillCard(drillQueue, drillIdx)}
                          >
                            Next move
                            <ArrowRight size={14} />
                          </button>
                        </div>
                      )}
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
                  <button type="button" className="btn-primary" onClick={() => onChangeMode('spar')}>
                    <Swords size={15} />
                    Spar this line
                  </button>
                  <button type="button" className="btn-ghost" onClick={startDrillSession}>
                    Drill again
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
              {!blitzUnlocked ? (
                <div className="coach-card">
                  <span className="coach-slot-label">
                    <Lock size={14} />
                    Unlock 60s Blitz
                  </span>
                  <p className="coach-copy">
                    Blitz only tests moves you’ve already learned so you’re building speed, not guessing blind.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--ink-2)' }}>
                      <span>Moves learned</span>
                      <span className="tabular" style={{ fontWeight: 600, color: 'var(--ink)' }}>
                        {learnedCardsCount} / {BLITZ_UNLOCK_COUNT}
                      </span>
                    </div>
                    <div className="progress-track">
                      {Array.from({ length: BLITZ_UNLOCK_COUNT }).map((_, i) => (
                        <div key={i} className={`progress-seg ${i < learnedCardsCount ? 'done' : ''}`} />
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>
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
                      Grouped by color so the board flips at most once. Border climbs the heat ramp at 3, 6, 10, and 15 in a row.
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="panel-footer">
              {!blitzUnlocked ? (
                <button type="button" className="btn-primary" onClick={() => onChangeMode('learn')}>
                  <BookOpen size={15} />
                  Learn {opening.shortName} ({BLITZ_UNLOCK_COUNT - learnedCardsCount} more to unlock)
                </button>
              ) : (
                <>
                  <span style={{ fontSize: 13, color: 'var(--ink-2)' }} className="tabular">
                    Best: {Math.max(store.blitzHighScore, blitzScore)}
                  </span>
                  <div style={{ flex: 1 }} />
                  <button type="button" className="btn-primary" onClick={startBlitz}>
                    <Zap size={15} />
                    {blitzActive ? 'Restart 60s' : blitzFinished ? 'Play again' : 'Start 60s Blitz'}
                  </button>
                </>
              )}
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
              {sparComplete && !new Chess(sparFen).isGameOver() && (
                <button type="button" className={sparFirstMiss ? 'btn-secondary' : 'btn-primary'} onClick={keepSparring}>
                  Keep playing
                </button>
              )}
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
