"use client";

import type { Side } from "@/lib/coinflipFair";

/** One face of the chip, drawn from the reference art: purple S (heads) or gold crown (tails). */
export function CoinFace({ side }: { side: Side }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/coins/${side}.webp`} alt="" aria-hidden className="cf-svg" draggable={false} />;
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
