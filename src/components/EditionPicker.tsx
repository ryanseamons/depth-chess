import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import type { BoardTheme, StudioEdition } from '../types';

export interface EditionMeta {
  id: StudioEdition;
  name: string;
  shortName: string;
  mode: 'dark' | 'light';
  swatches: [string, string, string, string];
  note: string;
}

export const STUDIO_EDITIONS: EditionMeta[] = [
  {
    id: 'neon-noir',
    name: 'Neon Noir',
    shortName: 'Neon Noir',
    mode: 'dark',
    swatches: ['#121418', '#f0e038', '#49cfdf', '#e1436a'],
    note: 'Carbon · Acid · Cyan · Rose',
  },
  {
    id: 'gris-paper',
    name: 'GRIS Paper',
    shortName: 'GRIS Paper',
    mode: 'light',
    swatches: ['#f6f2ec', '#272d36', '#3e8ba3', '#d46b76'],
    note: 'Cotton · Graphite · Cerulean · Blush',
  },
  {
    id: 'hades-gold',
    name: 'Hades Ink & Gold',
    shortName: 'Hades Ink',
    mode: 'dark',
    swatches: ['#160f14', '#e8a948', '#31b889', '#d9423b'],
    note: 'Abyss Ink · Gold · Jade · Crimson',
  },
  {
    id: 'frontier-leather',
    name: 'Frontier Leather',
    shortName: 'Frontier',
    mode: 'dark',
    swatches: ['#1b1411', '#efa239', '#536b80', '#c92017'],
    note: 'Leather · Sun · Dusk · Vermilion',
  },
  {
    id: 'swiss-graphite',
    name: 'Swiss Graphite',
    shortName: 'Swiss',
    mode: 'dark',
    swatches: ['#121316', '#f4f4f0', '#f97316', '#2563eb'],
    note: 'Graphite · Bone · Tangerine · Cobalt',
  },
];

export const BOARD_STYLE_OPTIONS: Array<{ id: BoardTheme; label: string; bg: string }> = [
  { id: 'auto', label: 'Match Studio', bg: 'linear-gradient(135deg, var(--sq-light) 50%, var(--sq-dark) 50%)' },
  { id: 'linen', label: 'Warm Linen', bg: 'linear-gradient(135deg, #efeae0 50%, #7d927d 50%)' },
  { id: 'walnut', label: 'Walnut', bg: 'linear-gradient(135deg, #ede2cf 50%, #9e7b59 50%)' },
  { id: 'green', label: 'Club Green', bg: 'linear-gradient(135deg, #ebecd0 50%, #739552 50%)' },
  { id: 'slate', label: 'Slate', bg: 'linear-gradient(135deg, #e3e8eb 50%, #6f8796 50%)' },
];

interface EditionPickerProps {
  edition: StudioEdition;
  boardTheme: BoardTheme;
  onChangeEdition: (next: StudioEdition) => void;
  onChangeBoardTheme: (next: BoardTheme) => void;
}

export function EditionPicker({
  edition,
  boardTheme,
  onChangeEdition,
  onChangeBoardTheme,
}: EditionPickerProps) {
  const [open, setOpen] = useState(false);
  const lastDarkRef = useRef<StudioEdition>('neon-noir');
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const active = STUDIO_EDITIONS.find((e) => e.id === edition) ?? STUDIO_EDITIONS[0];
  if (active.mode === 'dark') {
    lastDarkRef.current = active.id;
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggleLightDark = () => {
    if (active.mode === 'light') {
      onChangeEdition(lastDarkRef.current);
    } else {
      onChangeEdition('gris-paper');
    }
  };

  return (
    <div className="edition-controls" ref={wrapRef}>
      <button
        type="button"
        className="edition-pill"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Studio edition: ${active.name}`}
        title="Switch studio edition and board style"
        onClick={() => setOpen((cur) => !cur)}
      >
        <span className="edition-dots" aria-hidden="true">
          {active.swatches.map((hex, i) => (
            <span key={i} className="edition-dot" style={{ background: hex }} />
          ))}
        </span>
        <span className="edition-pill-name">{active.shortName}</span>
      </button>

      <button
        type="button"
        className="header-icon-btn"
        title={active.mode === 'light' ? 'Switch to dark edition' : 'Switch to GRIS Paper light mode'}
        aria-label={active.mode === 'light' ? 'Switch to dark edition' : 'Switch to light mode'}
        onClick={toggleLightDark}
      >
        {active.mode === 'light' ? <Moon size={16} /> : <Sun size={16} />}
      </button>

      {open && (
        <div className="edition-popover" role="dialog" aria-label="Studio edition and board style">
          <div className="edition-pop-head">
            <span className="mono-kicker">Studio Edition</span>
            <span className="edition-pop-sub">Saved per player</span>
          </div>

          <div className="edition-list">
            {STUDIO_EDITIONS.map((item) => {
              const selected = item.id === active.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`edition-option ${selected ? 'active' : ''}`}
                  onClick={() => onChangeEdition(item.id)}
                >
                  <span className="edition-option-swatches" aria-hidden="true">
                    {item.swatches.map((hex, idx) => (
                      <span key={idx} className="edition-swatch-chip" style={{ background: hex }} />
                    ))}
                  </span>
                  <span className="edition-option-copy">
                    <span className="edition-option-title">
                      {item.name}
                      <span className="edition-mode-tag">{item.mode}</span>
                    </span>
                    <span className="edition-option-note">{item.note}</span>
                  </span>
                  {selected && <Check size={14} className="edition-check" />}
                </button>
              );
            })}
          </div>

          <div className="edition-divider" />

          <div className="edition-pop-head">
            <span className="mono-kicker">Playing Board</span>
            <span className="edition-pop-sub">
              {BOARD_STYLE_OPTIONS.find((b) => b.id === boardTheme)?.label ?? 'Match Studio'}
            </span>
          </div>
          <div className="edition-board-row">
            {BOARD_STYLE_OPTIONS.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`edition-board-btn ${boardTheme === b.id ? 'active' : ''}`}
                title={b.label}
                aria-label={b.label}
                aria-pressed={boardTheme === b.id}
                onClick={() => onChangeBoardTheme(b.id)}
              >
                <span className="edition-board-swatch" style={{ background: b.bg }} />
                <span className="edition-board-label">{b.id === 'auto' ? 'Studio' : b.label.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
