"use client";

import type { Card } from "@/lib/blackjackFair";

const GLYPH = { S: "♠", H: "♥", D: "♦", C: "♣" } as const;
const FACE = { J: "♞", Q: "♛", K: "♚" } as Record<string, string>;

/** The Solzino S mark, drawn as a path so it renders the same everywhere. */
export function SolzinoS({ className, stroke }: { className?: string; stroke: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <g transform="translate(6 0) skewX(-12)">
        <path d="M76 24H38Q22 24 22 38Q22 48 38 50L62 54Q78 56 78 68Q78 78 62 78H20" fill="none" stroke={stroke} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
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
  const face = FACE[card.r];
  return (
    <div className={`pc-face${red ? " red" : ""}`}>
      <SolzinoS className="pc-logo" stroke="#6a47e8" />
      <span className="pc-corner tl"><b>{card.r}</b><i>{g}</i></span>
      <span className="pc-corner br"><b>{card.r}</b><i>{g}</i></span>
      {face ? (
        <span className="pc-court"><em>{face}</em><i>{g}</i></span>
      ) : (
        <span className="pc-pip">{g}</span>
      )}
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
              style={{ transform: `translateZ(${(i * 1.25).toFixed(2)}px) translate(${(j * 1.8).toFixed(2)}px,${(jitter(i + 7) * 1.8).toFixed(2)}px) rotate(${(j * 1.4).toFixed(2)}deg)` }}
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
