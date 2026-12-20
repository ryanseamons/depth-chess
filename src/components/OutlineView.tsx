import { useEffect, useMemo, useRef } from 'react';
import { AlertTriangle, BookOpen, Repeat, Swords } from 'lucide-react';
import type { CompiledOpening, HeatLevel, OutlineNode, ProgressStore, Square, StudioMode } from '../types';
import { getCardHeatLevel, getVariationHeat } from '../engine/srs';
import { CoachText } from './CoachText';
import { HEAT_LABELS, HeatPill } from './HeatBadge';

interface OutlineViewProps {
  opening: CompiledOpening;
  store: ProgressStore;
  selectedNodeId: string | null;
  selectedVariationId: string;
  onSelectNode: (node: OutlineNode, variationId: string) => void;
  onPreviewNode: (node: OutlineNode | null) => void;
  onHighlightSquare: (sq: Square | null) => void;
  onLaunchMode: (mode: StudioMode, variationId: string) => void;
}

// Flatten linear chains (single-child runs without a new branchLabel) into one horizontal pill row
interface ChainSegment {
  nodes: OutlineNode[];
  branchHeaderNode: OutlineNode | null;
  heatLevel: HeatLevel;
  children: ChainSegment[];
}

function buildSegments(
  roots: OutlineNode[],
  store: ProgressStore,
  opening: CompiledOpening
): ChainSegment[] {
  return roots.map((start) => {
    const chain: OutlineNode[] = [start];
    let cur = start;
    while (cur.children.length === 1 && !cur.children[0].branchLabel) {
      cur = cur.children[0];
      chain.push(cur);
    }

    // Heat level for this connector: if branchHeaderNode belongs to a single variation use variation heat,
    // else min heat of student nodes in the chain
    let heatLevel: HeatLevel = 0;
    if (start.branchLabel && start.variationIds.length === 1) {
      const v = opening.variations.find((item) => item.id === start.variationIds[0]);
      heatLevel = v ? getVariationHeat(v, store).level : 0;
    } else {
      const studentLevels = chain
        .filter((n) => n.cardId)
        .map((n) => getCardHeatLevel(store.reviews[n.cardId!]));
      if (studentLevels.length > 0) {
        heatLevel = Math.min(...studentLevels) as HeatLevel;
      }
    }

    return {
      nodes: chain,
      branchHeaderNode: start.branchLabel ? start : null,
      heatLevel,
      children: buildSegments(cur.children, store, opening),
    };
  });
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
  onSelectNode,
  onPreviewNode,
  onHighlightSquare,
  onLaunchMode,
}: OutlineViewProps) {
  const hoverTimerRef = useRef<number | null>(null);

  const segments = useMemo(() => buildSegments(opening.tree, store, opening), [opening, store]);

  // Flat map of all nodes by id for keyboard nav & coach card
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

  const activeNode = (selectedNodeId ? allNodes.get(selectedNodeId) : null) ?? opening.tree[0] ?? null;
  const activeVariation =
    opening.variations.find((v) => v.id === selectedVariationId) ?? opening.variations[0];
  const varHeat = getVariationHeat(activeVariation, store);

  // Highlight recommended action from variation heat
  const recommendedMode: StudioMode =
    varHeat.level === 0 ? 'learn' : varHeat.level <= 2 ? 'drill' : 'spar';

  // Keyboard navigation: Left/Right moves along variation, Up/Down cycles variations, L/D/S launch modes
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
        // Find the branch node of targetVar
        const findVarNode = (nodes: OutlineNode[]): OutlineNode | null => {
          for (const n of nodes) {
            if (n.branchLabel && n.primaryVariationId === targetVar.id) return n;
            const found = findVarNode(n.children);
            if (found) return found;
          }
          return null;
        };
        const branchNode = findVarNode(opening.tree) ?? opening.tree[0];
        if (branchNode) onSelectNode(branchNode, targetVar.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [opening, activeVariation, onLaunchMode, onSelectNode]);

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

  const renderSegment = (seg: ChainSegment, depth: number) => {
    const header = seg.branchHeaderNode;
    const isBranchSelected = header ? header.primaryVariationId === activeVariation.id : false;

    return (
      <div
        key={seg.nodes[0].id}
        className={`tree-branch-block ${depth === 0 ? 'root-level' : `heat-border-${seg.heatLevel}`}`}
      >
        {header && (
          <button
            type="button"
            className={`branch-banner ${isBranchSelected ? 'selected' : ''}`}
            onMouseEnter={() => schedulePreview(header)}
            onMouseLeave={() => schedulePreview(null)}
            onClick={() => onSelectNode(header, header.primaryVariationId)}
          >
            <div style={{ minWidth: 0 }}>
              <div className="branch-banner-title">
                <span className={`heat-dot heat-bg-${seg.heatLevel}`} />
                <span>{header.branchLabel}</span>
                {header.trapBadge && <span className="trap-chip">Trap</span>}
              </div>
              {header.spotCue && <div className="branch-banner-cue">{header.spotCue}</div>}
            </div>
            {header.frequencyLabel && <span className="freq-chip">{header.frequencyLabel}</span>}
          </button>
        )}

        <div className="move-chain-row">
          {seg.nodes.map((node) => {
            const isSelected = activeNode?.id === node.id;
            const nodeHeat: HeatLevel = node.cardId
              ? getCardHeatLevel(store.reviews[node.cardId])
              : 0;
            return (
              <button
                key={node.id}
                type="button"
                className={`move-pill ${node.isStudentMove ? '' : 'opponent'} ${isSelected ? 'selected' : ''}`}
                title={
                  node.cardId
                    ? `${formatMoveChip(node)} · Heat: ${HEAT_LABELS[nodeHeat]}`
                    : `${formatMoveChip(node)} (Opponent reply)`
                }
                onMouseEnter={() => schedulePreview(node)}
                onMouseLeave={() => schedulePreview(null)}
                onClick={() => {
                  schedulePreview(null);
                  const varId = node.variationIds.includes(activeVariation.id)
                    ? activeVariation.id
                    : node.primaryVariationId;
                  onSelectNode(node, varId);
                }}
              >
                {node.isStudentMove && <span className={`heat-dot heat-bg-${nodeHeat}`} />}
                <span>{formatMoveChip(node)}</span>
              </button>
            );
          })}
        </div>

        {seg.children.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 2 }}>
            {seg.children.map((child) => renderSegment(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="panel-body">
        {/* Coach Card — Fixed two slots */}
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
                  : `${opening.tagline} Click any move in the outline below to inspect it.`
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

        {/* 3 Golden Rules */}
        <div className="outline-rules">
          <strong>3 Rules for the {opening.shortName}</strong>
          {opening.goldenRules.map((rule, i) => (
            <div key={i}>
              <span className="tabular" style={{ color: 'var(--accent)', marginRight: 6 }}>
                {i + 1}.
              </span>
              <CoachText text={rule} onHighlightSquare={onHighlightSquare} />
            </div>
          ))}
        </div>

        {/* Variation Outline Tree */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="coach-slot-label">Variation Outline</span>
            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
              Hover to preview · Keys ← → ↑ ↓ · L / D / S
            </span>
          </div>
          <div className="tree-wrap">{segments.map((s) => renderSegment(s, 0))}</div>
        </div>
      </div>

      {/* Pinned Learn / Drill / Spar bar for selected variation */}
      <div className="panel-footer">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {activeVariation.name}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
            Heat: <span className={`heat-text-${varHeat.level}`}>{HEAT_LABELS[varHeat.level]}</span> ({varHeat.score}%)
          </div>
        </div>

        <button
          type="button"
          className={recommendedMode === 'learn' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => onLaunchMode('learn', activeVariation.id)}
        >
          <BookOpen size={15} />
          Learn
        </button>
        <button
          type="button"
          className={recommendedMode === 'drill' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => onLaunchMode('drill', activeVariation.id)}
        >
          <Repeat size={15} />
          Drill
        </button>
        <button
          type="button"
          className={recommendedMode === 'spar' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => onLaunchMode('spar', activeVariation.id)}
        >
          <Swords size={15} />
          Spar
        </button>
      </div>
    </>
  );
}
