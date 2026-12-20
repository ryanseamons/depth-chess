import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, ChevronDown, ChevronRight, Repeat, Swords } from 'lucide-react';
import type { CompiledOpening, HeatLevel, OutlineNode, ProgressStore, Square, StudioMode } from '../types';
import { getCardHeatLevel, getVariationHeat } from '../engine/srs';
import { CoachText } from './CoachText';
import { HEAT_LABELS, HeatPill } from './HeatBadge';

interface OutlineViewProps {
  opening: CompiledOpening;
  store: ProgressStore;
  selectedNodeId: string | null;
  selectedVariationId: string;
  offBookNote: string | null;
  onClearOffBook: () => void;
  onSelectNode: (node: OutlineNode, variationId: string) => void;
  onPreviewNode: (node: OutlineNode | null) => void;
  onHighlightSquare: (sq: Square | null) => void;
  onLaunchMode: (mode: StudioMode, variationId: string) => void;
}

function formatMoveChip(node: OutlineNode): string {
  const moveNo = Math.ceil(node.ply / 2);
  return node.turn === 'w' ? `${moveNo}.${node.san}` : `${moveNo}…${node.san}`;
}

export function OutlineView({
  opening,
  store,
  selectedNodeId,
  selectedVariationId,
  offBookNote,
  onClearOffBook,
  onSelectNode,
  onPreviewNode,
  onHighlightSquare,
  onLaunchMode,
}: OutlineViewProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);

  // Flat map of all nodes by id
  const allNodes = useMemo(() => {
    const map = new Map<string, OutlineNode>();
    const walk = (nodes: OutlineNode[]) => {
      for (const n of nodes) {
        map.set(n.id, n);
        walk(n.children);
      }
    };
    walk(opening.tree);
    return map;
  }, [opening.tree]);

  const activeVariation =
    opening.variations.find((v) => v.id === selectedVariationId) ?? opening.variations[0];

  // Collect the linear list of OutlineNodes for the active variation
  const activeLineNodes = useMemo(() => {
    const list: OutlineNode[] = [];
    let current = opening.tree;
    while (current.length > 0) {
      const match = current.find((n) => n.variationIds.includes(activeVariation.id));
      if (!match) break;
      list.push(match);
      current = match.children;
    }
    return list;
  }, [opening.tree, activeVariation.id]);

  // Helper to find the first branch node for any variation
  const getBranchNode = useMemo(() => {
    const cache = new Map<string, OutlineNode>();
    const walk = (nodes: OutlineNode[]) => {
      for (const n of nodes) {
        if (n.branchLabel && !cache.has(n.primaryVariationId)) {
          cache.set(n.primaryVariationId, n);
        }
        walk(n.children);
      }
    };
    walk(opening.tree);
    return (varId: string) => cache.get(varId) ?? opening.tree[0] ?? null;
  }, [opening.tree]);

  const activeNode = (selectedNodeId ? allNodes.get(selectedNodeId) : null) ?? activeLineNodes[0] ?? null;
  const varHeat = getVariationHeat(activeVariation, store);
  const recommendedMode: StudioMode =
    varHeat.level === 0 ? 'learn' : varHeat.level <= 2 ? 'drill' : 'spar';

  // Keyboard shortcuts: Up/Down cycles variations, L/D/S launch modes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'l') {
        e.preventDefault();
        onLaunchMode('learn', activeVariation.id);
        return;
      }
      if (key === 'd') {
        e.preventDefault();
        onLaunchMode('drill', activeVariation.id);
        return;
      }
      if (key === 's') {
        e.preventDefault();
        onLaunchMode('spar', activeVariation.id);
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const idx = opening.variations.findIndex((v) => v.id === activeVariation.id);
        const nextIdx =
          e.key === 'ArrowDown'
            ? (idx + 1) % opening.variations.length
            : (idx - 1 + opening.variations.length) % opening.variations.length;
        const targetVar = opening.variations[nextIdx];
        const branchNode = getBranchNode(targetVar.id);
        if (branchNode) onSelectNode(branchNode, targetVar.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [opening, activeVariation, onLaunchMode, onSelectNode, getBranchNode]);

  const schedulePreview = (node: OutlineNode | null) => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (!node) {
      onPreviewNode(null);
      return;
    }
    hoverTimerRef.current = window.setTimeout(() => {
      onPreviewNode(node);
    }, 120);
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    };
  }, []);

  const trunkNodes = activeLineNodes.filter((n) => n.ply < activeVariation.branchPly);
  const branchNodes = activeLineNodes.filter((n) => n.ply >= activeVariation.branchPly);

  return (
    <>
      <div className="panel-body">
        {/* Coach Card — sized cleanly to its content */}
        {offBookNote ? (
          <div className="coach-card feedback-warn">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="coach-slot-label" style={{ color: 'var(--warn)' }}>
                Off-book preview
              </span>
              <button type="button" className="btn-ghost" style={{ height: 28, fontSize: 13 }} onClick={onClearOffBook}>
                Back to book
              </button>
            </div>
            <p className="coach-copy">{offBookNote}</p>
          </div>
        ) : (
          <div className="coach-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="coach-slot-label">
                {activeNode ? `Why ${formatMoveChip(activeNode)}?` : 'Opening Idea'}
              </span>
              {activeNode?.cardId && (
                <HeatPill level={getCardHeatLevel(store.reviews[activeNode.cardId])} compact />
              )}
            </div>

            <p className="coach-copy" key={activeNode?.id ?? 'intro'}>
              <CoachText
                text={
                  activeNode
                    ? activeNode.why
                    : `${opening.tagline} Click any move below or play moves directly on the board.`
                }
                onHighlightSquare={onHighlightSquare}
              />
            </p>

            {activeNode?.watchOut && (
              <div className="coach-watch">
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginRight: 6 }}>
                  <AlertTriangle size={14} />
                  Watch out:
                </strong>
                <CoachText text={activeNode.watchOut} onHighlightSquare={onHighlightSquare} />
              </div>
            )}
          </div>
        )}

        {/* Active Variation Moves (15px readable pills, playable directly on board too!) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span className="coach-slot-label">{activeVariation.name}</span>
            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
              Play on board or click moves · ← →
            </span>
          </div>

          <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>
            Spot it: <strong style={{ color: 'var(--ink)' }}>{activeVariation.spotCue}</strong>{' '}
            <span className="freq-chip" style={{ marginLeft: 4 }}>{activeVariation.frequencyLabel}</span>
          </div>

          {trunkNodes.length > 0 && (
            <div className="move-chain-row">
              {trunkNodes.map((node) => {
                const isSelected = activeNode?.id === node.id && !offBookNote;
                const nodeHeat: HeatLevel = node.cardId
                  ? getCardHeatLevel(store.reviews[node.cardId])
                  : 0;
                return (
                  <button
                    key={node.id}
                    type="button"
                    className={`move-pill ${node.isStudentMove ? '' : 'opponent'} ${isSelected ? 'selected' : ''}`}
                    title={node.cardId ? `${formatMoveChip(node)} · ${HEAT_LABELS[nodeHeat]}` : formatMoveChip(node)}
                    onMouseEnter={() => schedulePreview(node)}
                    onMouseLeave={() => schedulePreview(null)}
                    onClick={() => {
                      schedulePreview(null);
                      onSelectNode(node, activeVariation.id);
                    }}
                  >
                    {node.isStudentMove && <span className={`heat-dot heat-bg-${nodeHeat}`} />}
                    <span>{formatMoveChip(node)}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className={`tree-branch-block heat-border-${varHeat.level}`}>
            <div className="move-chain-row">
              {branchNodes.map((node) => {
                const isSelected = activeNode?.id === node.id && !offBookNote;
                const nodeHeat: HeatLevel = node.cardId
                  ? getCardHeatLevel(store.reviews[node.cardId])
                  : 0;
                return (
                  <button
                    key={node.id}
                    type="button"
                    className={`move-pill ${node.isStudentMove ? '' : 'opponent'} ${isSelected ? 'selected' : ''}`}
                    title={node.cardId ? `${formatMoveChip(node)} · ${HEAT_LABELS[nodeHeat]}` : formatMoveChip(node)}
                    onMouseEnter={() => schedulePreview(node)}
                    onMouseLeave={() => schedulePreview(null)}
                    onClick={() => {
                      schedulePreview(null);
                      onSelectNode(node, activeVariation.id);
                    }}
                  >
                    {node.isStudentMove && <span className={`heat-dot heat-bg-${nodeHeat}`} />}
                    <span>{formatMoveChip(node)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Collapsible 3 Golden Rules */}
        <div>
          <button
            type="button"
            className="rules-toggle"
            aria-expanded={rulesOpen}
            onClick={() => setRulesOpen((o) => !o)}
          >
            <span>3 Rules for the {opening.shortName}</span>
            {rulesOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </button>
          {rulesOpen && (
            <div className="outline-rules" style={{ marginTop: 6 }}>
              {opening.goldenRules.map((rule, i) => (
                <div key={i}>
                  <span className="tabular" style={{ color: 'var(--accent)', marginRight: 6 }}>
                    {i + 1}.
                  </span>
                  <CoachText text={rule} onHighlightSquare={onHighlightSquare} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Other Variations (compact collapsed rows) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="coach-slot-label">Other variations in {opening.shortName}</span>
          {opening.variations
            .filter((v) => v.id !== activeVariation.id)
            .map((v) => {
              const vHeat = getVariationHeat(v, store);
              const branchNode = getBranchNode(v.id);
              return (
                <button
                  key={v.id}
                  type="button"
                  className="branch-banner"
                  onMouseEnter={() => schedulePreview(branchNode)}
                  onMouseLeave={() => schedulePreview(null)}
                  onClick={() => {
                    schedulePreview(null);
                    if (branchNode) onSelectNode(branchNode, v.id);
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="branch-banner-title">
                      <span className={`heat-dot heat-bg-${vHeat.level}`} />
                      <span>{v.name}</span>
                      {v.trapBadge && <span className="trap-chip">Trap</span>}
                    </div>
                    <div className="branch-banner-cue">{v.spotCue}</div>
                  </div>
                  <span className="freq-chip">{v.frequencyLabel}</span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Footer: ONE primary CTA (recommended from heat), other two as clean ghosts */}
      <div className="panel-footer">
        <button
          type="button"
          className={recommendedMode === 'learn' ? 'btn-primary' : 'btn-ghost'}
          onClick={() => onLaunchMode('learn', activeVariation.id)}
        >
          <BookOpen size={15} />
          {recommendedMode === 'learn' ? 'Learn this line' : 'Learn'}
        </button>
        <button
          type="button"
          className={recommendedMode === 'drill' ? 'btn-primary' : 'btn-ghost'}
          onClick={() => onLaunchMode('drill', activeVariation.id)}
        >
          <Repeat size={15} />
          {recommendedMode === 'drill' ? 'Drill this line' : 'Drill'}
        </button>
        <button
          type="button"
          className={recommendedMode === 'spar' ? 'btn-primary' : 'btn-ghost'}
          onClick={() => onLaunchMode('spar', activeVariation.id)}
        >
          <Swords size={15} />
          {recommendedMode === 'spar' ? 'Spar this line' : 'Spar'}
        </button>
      </div>
    </>
  );
}
