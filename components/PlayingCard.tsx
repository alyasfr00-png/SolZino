"use client";

import type { Card } from "@/lib/blackjackFair";

const GLYPH = { S: "♠", H: "♥", D: "♦", C: "♣" } as const;

/**
 * The Solzino S mark, drawn as a path centred on the middle of its box so it fits evenly.
 * `ribbon` gives the sharp slanted ends used on card faces; the default is the rounded mark used on card backs.
 */
export function SolzinoS({ className, stroke, ribbon }: { className?: string; stroke: string; ribbon?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <g transform={`translate(50 50) skewX(${ribbon ? -20 : -14}) translate(-50 -50)`}>
        <path
          d="M80 24H42Q20 24 20 38Q20 49 42 51L58 53Q80 55 80 67Q80 78 58 78H20"
          fill="none" stroke={stroke} strokeWidth={ribbon ? 17 : 16}
          strokeLinecap={ribbon ? "butt" : "round"} strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/** The Solzino card back: purple lattice with the S mark. */
export function CardBack() {
  return (
    <div className="pc-back">
      <svg viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="bj-sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e4daff" /><stop offset="1" stopColor="#7c5cff" /></linearGradient>
          <pattern id="bj-lat" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0H12M0 0V12" stroke="rgba(190,170,255,.16)" strokeWidth=".8" fill="none" />
          </pattern>
        </defs>
        <rect x="7" y="7" width="86" height="126" rx="7" fill="url(#bj-lat)" stroke="rgba(190,170,255,.4)" strokeWidth="1" />
      </svg>
      <SolzinoS className="pc-s" stroke="url(#bj-sg)" />
    </div>
  );
}

function Face({ card }: { card: Card }) {
  const red = card.s === "H" || card.s === "D";
  const g = GLYPH[card.s];
  return (
    <div className={`pc-face${red ? " red" : ""}`}>
      <SolzinoS className="pc-logo" stroke="#7b5ce0" ribbon />
      <span className="pc-corner tl"><b>{card.r}</b><i>{g}</i></span>
      <span className="pc-corner br"><b>{card.r}</b><i>{g}</i></span>
    </div>
  );
}

/**
 * One card. `card` null means the player cannot see it (shows the back only).
 * Cards fly in from the deck on mount; `delay` staggers the opening deal.
 */
export function PlayingCard({ card, faceUp, delay = 0, from, label }: {
  card: Card | null; faceUp: boolean; delay?: number; from: "top" | "bottom"; label?: string;
}) {
  const up = faceUp && card != null;
  return (
    <div
      className={`pc from-${from}${up ? " up" : ""}`}
      style={{ animationDelay: `${delay}ms` }}
      role="img"
      aria-label={up && card ? `${card.r} of ${card.s}` : label ?? "Face-down card"}
    >
      <div className="pc-in">
        <div className="pc-side pc-bk"><CardBack /></div>
        <div className="pc-side pc-fr">{card ? <Face card={card} /> : null}</div>
      </div>
    </div>
  );
}

/** A 3D stack of face-down cards: one layer per card, each nudged slightly so it looks hand-stacked. */
export function Deck({ left }: { left: number }) {
  const layers = Math.max(1, Math.min(52, left));
  const jitter = (i: number) => ((Math.sin(i * 12.9898) * 43758.5453) % 1);
  return (
    <div className="bj-deck" aria-label={`${left} cards left in the deck`}>
      <div className="bj-deck-shadow" />
      <div className="bj-deck-3d">
        {Array.from({ length: layers }, (_, i) => {
          const j = jitter(i);
          return (
            <div
              key={i}
              className={`bj-deck-card${i % 2 ? " alt" : ""}`}
              style={{ transform: `translateZ(${(i * 1.7).toFixed(2)}px) translate(${(j * 1.8).toFixed(2)}px,${(jitter(i + 7) * 1.8).toFixed(2)}px) rotate(${(j * 1.4).toFixed(2)}deg)` }}
            >
              {i === layers - 1 && <CardBack />}
            </div>
          );
        })}
      </div>
      <span className="bj-deck-n">{left}</span>
    </div>
  );
}
