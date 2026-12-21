import { useState } from 'react';
import { AlertTriangle, ArrowRight, BookOpen, ExternalLink, Map as MapIcon, Play, Video, X } from 'lucide-react';
import type { CompiledOpening, Square, StudioMode } from '../types';
import { OPENING_GUIDES } from '../data/guides';
import { CoachText } from './CoachText';

interface GuideViewProps {
  opening: CompiledOpening;
  onHighlightSquare: (sq: Square | null) => void;
  onLaunchMode: (mode: StudioMode, variationId?: string, learnStage?: 'guided' | 'recall') => void;
}

export function GuideView({ opening, onHighlightSquare, onLaunchMode }: GuideViewProps) {
  const guide = OPENING_GUIDES[opening.id];
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  if (!guide) {
    return (
      <div className="panel-body">
        <p className="guide-prose">{opening.tagline}</p>
      </div>
    );
  }

  return (
    <>
      <div className="panel-body" key={`guide-${opening.id}`}>
        {/* Why it works */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="coach-slot-label">Why the {opening.name} works</span>
          {guide.whyItWorks.map((para, idx) => (
            <p key={idx} className="guide-prose">
              <CoachText text={para} onHighlightSquare={onHighlightSquare} />
            </p>
          ))}
        </section>

        {/* How it works — 3 phases */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="coach-slot-label">How it works</span>
          <div className="guide-phase-list">
            {guide.howItWorks.map((step, i) => (
              <div key={i} className="guide-phase">
                <span className="guide-phase-tag tabular">{step.phase}</span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--ink)' }}>{step.title}</div>
                  <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 2, lineHeight: 1.5 }}>
                    <CoachText text={step.detail} onHighlightSquare={onHighlightSquare} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Key Trap callout */}
        {guide.keyTrap && (
          <section className="coach-watch" style={{ maxWidth: 'none' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <AlertTriangle size={14} />
                Trap to know: {guide.keyTrap.title}
              </strong>
              <button
                type="button"
                className="btn-ghost"
                style={{ height: 28, fontSize: 12, color: '#ffd0d8', padding: '0 8px' }}
                onClick={() => onLaunchMode('learn', guide.keyTrap!.variationId)}
              >
                Practice trap
                <ArrowRight size={13} />
              </button>
            </div>
            <div style={{ marginTop: 6, lineHeight: 1.5 }}>
              <CoachText text={guide.keyTrap.summary} onHighlightSquare={onHighlightSquare} />
            </div>
          </section>
        )}

        {/* Curated YouTube Lessons */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="coach-slot-label">
              <Video size={13} />
              Video lessons
            </span>
            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>Watch inline or open on YouTube</span>
          </div>

          <div className="video-list">
            {guide.videos.map((vid) => {
              const isOpen = activeVideoId === vid.youtubeId;
              const watchUrl = `https://www.youtube.com/watch?v=${vid.youtubeId}`;
              return (
                <div key={vid.youtubeId} className="video-card">
                  <div className="video-card-row">
                    <button
                      type="button"
                      className="video-thumb-btn"
                      aria-label={isOpen ? `Close ${vid.title}` : `Play ${vid.title}`}
                      onClick={() => setActiveVideoId(isOpen ? null : vid.youtubeId)}
                    >
                      <img
                        src={`https://i.ytimg.com/vi/${vid.youtubeId}/mqdefault.jpg`}
                        alt={vid.title}
                        loading="lazy"
                      />
                      <span className="video-play-badge">
                        <span className="video-play-circle">
                          {isOpen ? <X size={15} /> : <Play size={15} fill="currentColor" />}
                        </span>
                      </span>
                    </button>

                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 14,
                          lineHeight: 1.3,
                          color: 'var(--ink)',
                        }}
                      >
                        {vid.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>
                        {vid.channel}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.38 }}>
                        {vid.focus}
                      </div>
                      <div style={{ display: 'flex', gap: 10, marginTop: 3 }}>
                        <button
                          type="button"
                          style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', padding: 0 }}
                          onClick={() => setActiveVideoId(isOpen ? null : vid.youtubeId)}
                        >
                          {isOpen ? 'Hide player' : 'Watch here'}
                        </button>
                        <a
                          href={watchUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            fontSize: 12,
                            color: 'var(--ink-2)',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          YouTube
                          <ExternalLink size={11} />
                        </a>
                      </div>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="video-embed-wrap">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${vid.youtubeId}?rel=0&modestbranding=1`}
                        title={vid.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="panel-footer">
        <button
          type="button"
          className="btn-primary"
          onClick={() => onLaunchMode('learn', opening.variations[0]?.id, 'guided')}
        >
          <BookOpen size={15} />
          Walk through with me
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onLaunchMode('learn', opening.variations[0]?.id, 'recall')}
        >
          Practice by myself
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => onLaunchMode('outline', opening.variations[0]?.id)}
        >
          <MapIcon size={15} />
          Outline
        </button>
      </div>
    </>
  );
}
