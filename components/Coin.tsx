"use client";

import type { Side } from "@/lib/coinflipFair";

const SEGS = [0, 60, 120, 180, 240, 300];

/** One face of the chip: purple with the Solzino S (heads) or gold with a crown (tails). Flat, matte colors. */
export function CoinFace({ side }: { side: Side }) {
  const gold = side === "tails";
  const id = gold ? "cg" : "cp";
  const c = gold
    ? { rimA: "#e0a03a", rimB: "#9a5e1c", gap: "#1c1208", dark: "#55391a", dark2: "#4a3216", tile: "#f4b23c", tile2: "#eaa52f", tileEdge: "#a8691f", disc: "#2f2024", line: "#c98a2e", mark: "#f2ad35", mark2: "#e9a02c" }
    : { rimA: "#4a2aa8", rimB: "#241266", gap: "#120a30", dark: "#24144f", dark2: "#1f1146", tile: "#875cf6", tile2: "#7449ec", tileEdge: "#4a2aa8", disc: "#1d1048", line: "#6a3fe6", mark: "#9670ff", mark2: "#7046ea" };
  const ring = (r1: number, r2: number, a1: number, a2: number) => {
    const p = (r: number, a: number) => `${(100 + r * Math.sin((a * Math.PI) / 180)).toFixed(2)} ${(100 - r * Math.cos((a * Math.PI) / 180)).toFixed(2)}`;
    return `M${p(r2, a1)}A${r2} ${r2} 0 0 1 ${p(r2, a2)}L${p(r1, a2)}A${r1} ${r1} 0 0 0 ${p(r1, a1)}Z`;
  };
  return (
    <svg viewBox="0 0 200 200" aria-hidden className="cf-svg">
      <defs>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.rimA} /><stop offset="1" stopColor={c.rimB} /></linearGradient>
        <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.tile} /><stop offset="1" stopColor={c.tile2} /></linearGradient>
        <linearGradient id={`${id}-mark`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.mark} /><stop offset="1" stopColor={c.mark2} /></linearGradient>
      </defs>
      <circle cx="100" cy="100" r="97" fill={`url(#${id}-rim)`} />
      <circle cx="100" cy="100" r="93" fill={c.gap} />
      {SEGS.map((a) => (
        <path key={`d${a}`} d={ring(61, 91, a + 16, a + 44)} fill={a % 120 === 0 ? c.dark : c.dark2} />
      ))}
      {SEGS.map((a) => (
        <path key={a} d={ring(62, 90, a - 14, a + 14)} fill={`url(#${id}-tile)`} stroke={c.tileEdge} strokeWidth="1" strokeLinejoin="round" />
      ))}
      <circle cx="100" cy="100" r="59" fill={c.gap} />
      <circle cx="100" cy="100" r="56" fill={c.disc} stroke={c.line} strokeWidth="2.500" />
      {gold ? (
        <g fill={`url(#${id}-mark)`}>
          <polygon points="66,86 85,101 100.5,73 116,101 135,86 131,117 70,117" />
          <circle cx="63" cy="83" r="6.500" /><circle cx="100.500" cy="69" r="6.800" /><circle cx="138" cy="83" r="6.500" />
          <rect x="70" y="123" width="61" height="9.500" rx="1.200" />
        </g>
      ) : (
        <polygon fill={`url(#${id}-mark)`} points="85.5,70.4 141.5,70.4 133.4,82.6 98,82.6 94,88 136,88 116,126 64.6,126 72.7,113.3 104,113.3 110,104 66,104" />
      )}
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
    <span className={`cf-chip${dim ? " dim" : ""}`} style={{ width: size, height: size }} data-side={side} title={side === "heads" ? "Heads (S)" : "Tails (crown)"}>
      <CoinFace side={side} />
    </span>
  );
}
