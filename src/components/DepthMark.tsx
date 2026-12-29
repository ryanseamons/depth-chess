interface DepthMarkProps {
  size?: number;
  className?: string;
}

/**
 * Stacked isometric chessboards mark for Depth:
 * three layered board planes suggesting thinking moves ahead beneath the surface.
 * Uses theme tokens so the top lit plane adapts cleanly to every Studio Edition.
 */
export function DepthMark({ size = 28, className = '' }: DepthMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Bottom plane (depth layer 3) */}
      <path
        d="M18 32L4.5 24.5L18 17L31.5 24.5L18 32Z"
        fill="var(--surface-3)"
        stroke="var(--ink-3)"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Middle plane (depth layer 2) */}
      <path
        d="M18 26.5L4.5 19L18 11.5L31.5 19L18 26.5Z"
        fill="var(--surface-2)"
        stroke="var(--ink-2)"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Top plane (active board, lit with edition accent/primary) */}
      <path
        d="M18 20.5L4.5 13L18 5.5L31.5 13L18 20.5Z"
        fill="var(--mark-top, var(--btn))"
        stroke="var(--ink)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Crisp 2x2 checkered inlay on the top plane */}
      <path
        d="M18 5.5L24.75 9.25L18 13L11.25 9.25L18 5.5Z"
        fill="var(--mark-check, var(--ink-inverse))"
        fillOpacity="0.22"
      />
      <path
        d="M18 13L24.75 16.75L18 20.5L11.25 16.75L18 13Z"
        fill="var(--mark-check, var(--ink-inverse))"
        fillOpacity="0.22"
      />
      <path
        d="M11.25 9.25L18 13L11.25 16.75L4.5 13L11.25 9.25Z"
        fill="var(--mark-check, var(--ink-inverse))"
        fillOpacity="0.58"
      />
      <path
        d="M24.75 9.25L31.5 13L24.75 16.75L18 13L24.75 9.25Z"
        fill="var(--mark-check, var(--ink-inverse))"
        fillOpacity="0.58"
      />
    </svg>
  );
}
