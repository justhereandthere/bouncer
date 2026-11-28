import { useId, useMemo } from "react";

const RING = 2 * Math.PI * 41 - 3; // the text circle, less a hair so the ends never touch

/**
 * A rubber hand-stamp whose middle is a lattice drawn from the pass's own bytes (its key hash
 * or signature). ML-DSA is lattice cryptography; no two passes print the same stamp.
 */
export function Stamp({ seed, label = "ML-DSA-87 · CHECKED ON CHAIN · BOUNCER · ", color = "currentColor", land = false, size = 118 }: {
  seed: string;
  label?: string;
  color?: string;
  land?: boolean;
  size?: number;
}) {
  const id = useId().replace(/:/g, "");
  const bytes = useMemo(() => {
    const h = seed.replace(/^0x/, "").padEnd(64, "0");
    const out: number[] = [];
    for (let i = 0; i < h.length - 1; i += 2) out.push(parseInt(h.slice(i, i + 2), 16) || 0);
    return out;
  }, [seed]);

  const dots = useMemo(() => {
    const n = 7;
    const pts: { x: number; y: number; r: number }[] = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = 60 + (j - (n - 1) / 2) * 7.2 + ((i % 2) * 3.6 - 1.8);
        const y = 60 + (i - (n - 1) / 2) * 6.3;
        if ((x - 60) ** 2 + (y - 60) ** 2 > 24 ** 2) continue;
        const b = bytes[(i * n + j) % bytes.length];
        const r = b % 5 === 0 ? 0 : 0.9 + (b % 7) * 0.32;
        if (r) pts.push({ x, y, r });
      }
    }
    return pts;
  }, [bytes]);

  const rot = (bytes[0] ?? 0) % 360;
  return (
    <svg className={`stamp-svg${land ? " stamp-land" : ""}`} width={size} height={size} style={{ width: size, height: size }} viewBox="0 0 120 120" role="img" aria-label="Bouncer stamp">
      <defs>
        <filter id={`rough-${id}`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={bytes[1] ?? 3} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" result="d" />
          <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="1" seed={bytes[2] ?? 7} result="m" />
          <feColorMatrix in="m" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.75" result="holes" />
          <feComposite in="d" in2="holes" operator="in" />
        </filter>
        <path id={`ring-${id}`} d="M60,60 m-41,0 a41,41 0 1,1 82,0 a41,41 0 1,1 -82,0" />
      </defs>
      <g filter={`url(#rough-${id})`} fill={color} stroke={color}>
        <circle cx="60" cy="60" r="55" fill="none" strokeWidth="3" />
        <circle cx="60" cy="60" r="49.5" fill="none" strokeWidth="1" />
        <circle cx="60" cy="60" r="31" fill="none" strokeWidth="1.4" />
        <text fontFamily="Archivo Variable, sans-serif" fontWeight="800" fontSize="8.4" stroke="none" style={{ fontStretch: "125%" }} transform={`rotate(${rot} 60 60)`}>
          <textPath href={`#ring-${id}`} startOffset="0" textLength={RING} lengthAdjust="spacingAndGlyphs">
            {label}
          </textPath>
        </text>
        <g stroke="none">
          {dots.map((d, k) => (
            <circle key={k} cx={d.x} cy={d.y} r={d.r} />
          ))}
        </g>
      </g>
    </svg>
  );
}
