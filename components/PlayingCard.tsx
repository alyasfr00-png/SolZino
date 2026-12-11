"use client";

import { useId } from "react";
import type { Card } from "@/lib/blackjackFair";

const GLYPH = { S: "♠", H: "♥", D: "♦", C: "♣" } as const;

/**
 * The Solzino S mark, drawn as a path centred on the middle of its box so it fits evenly.
 * `ribbon` gives the sharp slanted ends used on card faces; the default is the rounded mark used on card backs.
 */
export function SolzinoS({ className, stroke }: { className?: string; stroke: string; ribbon?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <g transform="translate(50 50) skewX(-20) translate(-50 -50)">
        <path
          d="M84 25H36L24 41L72 55L62 76H14"
          fill="none" stroke={stroke} strokeWidth={14}
          strokeLinecap="butt" strokeLinejoin="miter" strokeMiterlimit={4}
        />
      </g>
    </svg>
  );
}

/**
 * The Solzino card back, drawn as vector: a lattice field inside a double frame, with the S mark on a
 * medallion in the middle. Every instance gets its own ids so several backs on screen never share a pattern.
 */
export function CardBack() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="pc-back" viewBox="0 0 250 350" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`bg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b2194" /><stop offset="0.55" stopColor="#24125f" /><stop offset="1" stopColor="#150a3a" />
        </linearGradient>
        <pattern id={`lt${id}`} width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0H22M0 0V22" stroke="#b9a6ff" strokeOpacity=".2" strokeWidth="1.200" fill="none" />
          <circle cx="11" cy="11" r="1.800" fill="#b9a6ff" fillOpacity=".22" />
        </pattern>
        <radialGradient id={`md${id}`} cx="0.5" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#4a2cb8" /><stop offset="1" stopColor="#1a0d4a" />
        </radialGradient>
        <linearGradient id={`sg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#bba6ff" />
        </linearGradient>
        <clipPath id={`cp${id}`}><rect x="20" y="20" width="210" height="310" rx="10" /></clipPath>
      </defs>
      <rect width="250" height="350" fill={`url(#bg${id})`} />
      <rect x="9" y="9" width="232" height="332" rx="14" fill="none" stroke="#d9ccff" strokeOpacity=".7" strokeWidth="2" />
      <g clipPath={`url(#cp${id})`}>
        <rect x="20" y="20" width="210" height="310" fill="#1b0f4d" />
        <rect x="20" y="20" width="210" height="310" fill={`url(#lt${id})`} />
      </g>
      <rect x="20" y="20" width="210" height="310" rx="10" fill="none" stroke="#d9ccff" strokeOpacity=".55" strokeWidth="1.400" />
      <g fill="#d9ccff" fillOpacity=".8">
        {[[34, 34], [216, 34], [34, 316], [216, 316]].map(([x, y]) => <path key={`${x}${y}`} transform={`translate(${x} ${y})`} d="M0-7L5 0 0 7-5 0z" />)}
      </g>
      <circle cx="125" cy="175" r="66" fill={`url(#md${id})`} stroke="#d9ccff" strokeOpacity=".85" strokeWidth="2.400" />
      <circle cx="125" cy="175" r="57" fill="none" stroke="#d9ccff" strokeOpacity=".4" strokeWidth="1.200" strokeDasharray="2 5" />
      <g transform="translate(125 175) scale(.62) translate(-50 -50)">
        <g transform="translate(50 50) skewX(-20) translate(-50 -50)">
          <path d="M84 25H36L24 41L72 55L62 76H14" fill="none" stroke={`url(#sg${id})`} strokeWidth="15" strokeLinejoin="miter" strokeMiterlimit="4" />
        </g>
      </g>
    </svg>
  );
}

function Face({ card }: { card: Card }) {
  const red = card.s === "H" || card.s === "D";
  const g = GLYPH[card.s];
  return (
    <div className={`pc-face${red ? " red" : ""}`}>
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

/** A tidy pile of face-down cards: edges peek out layer by layer, the top card shows the back. */
export function Deck({ left }: { left: number }) {
  const layers = Math.max(1, Math.min(9, Math.ceil(left / 6)));
  return (
    <div className="bj-deck" aria-label={`${left} cards left in the deck`}>
      <div className="bj-deck-shadow" />
      {Array.from({ length: layers - 1 }, (_, i) => (
        <div key={i} className="bj-deck-edge" style={{ transform: `translate(${(layers - 1 - i) * -1.6}px, ${(layers - 1 - i) * 2.4}px)` }} />
      ))}
      <div className="bj-deck-top"><CardBack /></div>
      <span className="bj-deck-n">{left}</span>
    </div>
  );
}
