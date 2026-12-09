"use client";

import type { Side } from "@/lib/coinflipFair";

const SEGS = [0, 60, 120, 180, 240, 300];

/** One face of the chip: purple with the Solzino S (heads) or gold with a crown (tails). */
export function CoinFace({ side }: { side: Side }) {
  const gold = side === "tails";
  const id = gold ? "cg" : "cp";
  const c = gold
    ? { rimA: "#f0b24a", rimB: "#8a5518", seg: "#f6b83c", seg2: "#e69a24", dark: "#5a3d16", dark2: "#3d2a0f", disc: "#33232a", discHi: "#3a2628", line: "#d9962e", mark: "#f2a82f", mark2: "#e89a22", glow: "#f5a623" }
    : { rimA: "#5a38d6", rimB: "#2a1478", seg: "#8a63ff", seg2: "#6c45e6", dark: "#22124f", dark2: "#1a0d3f", disc: "#1c0f48", discHi: "#241458", line: "#6d45f0", mark: "#8f6bff", mark2: "#6a42ea", glow: "#6d45f0" };
  const ring = (r1: number, r2: number, a1: number, a2: number) => {
    const p = (r: number, a: number) => `${(100 + r * Math.sin((a * Math.PI) / 180)).toFixed(2)} ${(100 - r * Math.cos((a * Math.PI) / 180)).toFixed(2)}`;
    return `M${p(r2, a1)}A${r2} ${r2} 0 0 1 ${p(r2, a2)}L${p(r1, a2)}A${r1} ${r1} 0 0 0 ${p(r1, a1)}Z`;
  };
  return (
    <svg viewBox="0 0 200 200" aria-hidden className="cf-svg">
      <defs>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c.rimA} /><stop offset="1" stopColor={c.rimB} /></linearGradient>
        <linearGradient id={`${id}-seg`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.seg} /><stop offset="1" stopColor={c.seg2} /></linearGradient>
        <linearGradient id={`${id}-dk`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c.dark} /><stop offset="1" stopColor={c.dark2} /></linearGradient>
        <radialGradient id={`${id}-disc`} cx=".4" cy=".3" r=".9"><stop offset="0" stopColor={c.discHi} /><stop offset="1" stopColor={c.disc} /></radialGradient>
        <linearGradient id={`${id}-mark`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.mark} /><stop offset="1" stopColor={c.mark2} /></linearGradient>
      </defs>
      <circle cx="100" cy="100" r="98" fill={c.glow} opacity=".18" />
      <circle cx="100" cy="100" r="96" fill={`url(#${id}-rim)`} />
      <circle cx="100" cy="100" r="93.500" fill="#1a0e08" opacity={gold ? 0.9 : 0.6} />
      <path d={ring(60, 92.500, 0, 360 - 0.01)} fill={`url(#${id}-dk)`} />
      {SEGS.map((a) => (
        <path key={a} d={ring(62, 90, a - 13, a + 13)} fill={`url(#${id}-seg)`} stroke="rgba(0,0,0,.35)" strokeWidth="1" strokeLinejoin="round" />
      ))}
      <circle cx="100" cy="100" r="61" fill="#120a0a" opacity=".85" />
      <circle cx="100" cy="100" r="58.500" fill={`url(#${id}-disc)`} stroke={c.line} strokeWidth="2.200" />
      {gold ? (
        <g fill={`url(#${id}-mark)`}>
          <polygon points="63.8,86.6 85.2,100 100.6,73.9 116.9,99.4 138,86.6 135,119.3 69.4,119.3" />
          <circle cx="61.400" cy="80.700" r="6.500" /><circle cx="100.600" cy="68.200" r="6.700" /><circle cx="139.500" cy="80.700" r="6.500" />
          <rect x="70.300" y="124.400" width="60.900" height="9.800" rx="1.500" />
        </g>
      ) : (
        <g fill={`url(#${id}-mark)`} stroke={`url(#${id}-mark)`} strokeWidth="1" strokeLinejoin="miter">
          <polygon points="89.6,70.6 142.2,69.1 134.5,82.2 105.9,83.1 136.2,97.0 103.6,112.5 63.8,126.7 73.3,112.8 105.3,111.9 69.1,97.0" />
        </g>
      )}
      <circle cx="100" cy="100" r="95.500" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1" />
      <ellipse cx="72" cy="48" rx="46" ry="17" fill="#fff" opacity=".07" transform="rotate(-30 72 52)" />
    </svg>
  );
}

const EDGE = 12;

/** A 3D coin. Rotate it from outside with `transform: rotateX(..)`; the faces and the rim follow. */
export function Coin3D({ size, innerRef }: { size: number; innerRef?: React.Ref<HTMLDivElement> }) {
  const t = Math.round(size * 0.1);
  return (
    <div className="cf-coin" style={{ width: size, height: size }} ref={innerRef}>
      {Array.from({ length: EDGE }, (_, i) => (
        <i key={i} className="cf-edge" style={{ transform: `translateZ(${-t / 2 + (i * t) / (EDGE - 1)}px)` }} />
      ))}
      <span className="cf-face front" style={{ transform: `translateZ(${t / 2}px)` }}><CoinFace side="heads" /></span>
      <span className="cf-face back" style={{ transform: `rotateX(180deg) translateZ(${t / 2}px)` }}><CoinFace side="tails" /></span>
    </div>
  );
}

/** A flat chip for lists and badges. */
export function CoinChip({ side, size = 40, dim = false }: { side: Side; size?: number; dim?: boolean }) {
  return (
    <span className={`cf-chip${dim ? " dim" : ""}`} style={{ width: size, height: size }} title={side === "heads" ? "Heads (S)" : "Tails (crown)"}>
      <CoinFace side={side} />
    </span>
  );
}
