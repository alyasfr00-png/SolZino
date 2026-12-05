"use client";

import type { Card } from "@/lib/blackjackFair";

const GLYPH = { S: "♠", H: "♥", D: "♦", C: "♣" } as const;
const FACE = { J: "♞", Q: "♛", K: "♚" } as Record<string, string>;

/** The Solzino card back: purple lattice with the S mark. */
export function CardBack() {
  return (
    <div className="pc-back">
      <svg viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden>
        <defs>
          <pattern id="bj-lat" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0H12M0 0V12" stroke="rgba(190,170,255,.16)" strokeWidth=".8" fill="none" />
          </pattern>
        </defs>
        <rect x="7" y="7" width="86" height="126" rx="7" fill="url(#bj-lat)" stroke="rgba(190,170,255,.4)" strokeWidth="1" />
      </svg>
      <span className="pc-s">S</span>
    </div>
  );
}

function Face({ card }: { card: Card }) {
  const red = card.s === "H" || card.s === "D";
  const g = GLYPH[card.s];
  const face = FACE[card.r];
  return (
    <div className={`pc-face${red ? " red" : ""}`}>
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

/** A 3D stack of face-down cards. One layer per two cards, each nudged a little so it looks hand-stacked. */
export function Deck({ left }: { left: number }) {
  const layers = Math.max(1, Math.ceil(left / 2));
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
              style={{ transform: `translateZ(${i * 2.4}px) translate(${(j * 1.6).toFixed(2)}px,${(jitter(i + 7) * 1.6).toFixed(2)}px) rotate(${(j * 1.2).toFixed(2)}deg)` }}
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
