"use client";

import type { Side } from "@/lib/coinflipFair";

const SEGS = [0, 60, 120, 180, 240, 300];

/** One face of the chip: purple with the Solzino S (heads) or gold with a crown (tails). */
export function CoinFace({ side }: { side: Side }) {
  const gold = side === "tails";
  const id = gold ? "cg" : "cp";
  const c = gold
    ? { rim: "#7a4f16", rim2: "#c78a2c", seg: "#ffd77a", seg2: "#f0b24a", disc: "#2b2024", discHi: "#4a3a3c", line: "#e8b155", mark: "#f6c768" }
    : { rim: "#2c1486", rim2: "#5a38d6", seg: "#c8b6ff", seg2: "#9a7cf5", disc: "#271063", discHi: "#3d1f9c", line: "#8f72ff", mark: "#8a63ff" };
  return (
    <svg viewBox="0 0 200 200" aria-hidden className="cf-svg">
      <defs>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c.rim2} /><stop offset="1" stopColor={c.rim} /></linearGradient>
        <linearGradient id={`${id}-seg`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.seg} /><stop offset="1" stopColor={c.seg2} /></linearGradient>
        <radialGradient id={`${id}-disc`} cx=".35" cy=".3" r=".9"><stop offset="0" stopColor={c.discHi} /><stop offset="1" stopColor={c.disc} /></radialGradient>
        <linearGradient id={`${id}-mark`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={gold ? "#ffe3a0" : "#b9a1ff"} /><stop offset="1" stopColor={c.mark} /></linearGradient>
      </defs>
      <circle cx="100" cy="100" r="98" fill="#0a0418" opacity=".55" />
      <circle cx="100" cy="100" r="96" fill={`url(#${id}-rim)`} />
      {SEGS.map((a) => (
        <rect key={a} x="78" y="6" width="44" height="26" rx="5" fill={`url(#${id}-seg)`} transform={`rotate(${a} 100 100)`} stroke="rgba(0,0,0,.25)" strokeWidth="1" />
      ))}
      <circle cx="100" cy="100" r="68" fill="rgba(0,0,0,.35)" />
      <circle cx="100" cy="100" r="64" fill={`url(#${id}-disc)`} stroke={c.line} strokeOpacity=".7" strokeWidth="2" />
      {gold ? (
        <g fill={`url(#${id}-mark)`}>
          <path d="M66 126L57 84L82 104L100 68L118 104L143 84L134 126Z" />
          <circle cx="57" cy="82" r="7" /><circle cx="100" cy="64" r="7.500" /><circle cx="143" cy="82" r="7" />
          <rect x="66" y="132" width="68" height="10" rx="2.500" />
        </g>
      ) : (
        <g transform="translate(100 100) scale(.78) skewX(-20) translate(-50 -50)">
          <path d="M84 25H36L24 41L72 55L62 76H14" fill="none" stroke={`url(#${id}-mark)`} strokeWidth="15" strokeLinecap="butt" strokeLinejoin="miter" strokeMiterlimit="4" />
        </g>
      )}
      <circle cx="100" cy="100" r="95" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="1.5" />
      <circle cx="100" cy="100" r="66" fill="none" stroke="#000" strokeOpacity=".35" strokeWidth="3" />
      <ellipse cx="72" cy="48" rx="46" ry="17" fill="#fff" opacity=".14" transform="rotate(-30 72 52)" />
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
