export type SoundName = 'move' | 'capture' | 'correct' | 'wrong';

const FILES: Record<SoundName, string> = {
  move: '/sounds/move.mp3',
  capture: '/sounds/capture.mp3',
  correct: '/sounds/correct.mp3',
  wrong: '/sounds/wrong.mp3',
};

const cache: Partial<Record<SoundName, HTMLAudioElement>> = {};

let muted = false;

export function setSoundMuted(isMuted: boolean): void {
  muted = isMuted;
}

export function playSound(name: SoundName, volume = 0.36, combo = 0): void {
  if (muted || typeof window === 'undefined') return;
  try {
    let base = cache[name];
    if (!base) {
      base = new Audio(FILES[name]);
      cache[name] = base;
    }
    const audio = base.cloneNode(true) as HTMLAudioElement;
    audio.volume = Math.min(1, volume * (0.92 + Math.random() * 0.16));
    const comboLift = name === 'correct' && combo > 0 ? Math.min(combo, 12) * 0.032 : 0;
    audio.playbackRate = 0.96 + comboLift + Math.random() * 0.05;
    void audio.play().catch(() => {});
  } catch {
    // Audio playback blocked or unavailable in headless browser
  }
}
