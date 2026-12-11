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
 * The Solzino card back, drawn flat in vector: dark field with a faint diamond lattice, a double frame with
 * notched corners, corner sparkles, and the crowned S inside an orbit ring. Solid fills only, no bevels or gloss.
 */
export function CardBack() {
  const id = useId().replace(/:/g, "");
  const spark = "M0-7C1.100-2 2-1.100 7 0 2 1.100 1.100 2 0 7-1.100 2-2 1.100-7 0-2-1.100-1.100-2 0-7z";
  return (
    <svg className="pc-back" viewBox="0 0 250 350" preserveAspectRatio="none" aria-hidden>
      <defs>
        <pattern id={`lt${id}`} width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0H30M0 0V30" stroke="#6a45d6" strokeOpacity=".16" strokeWidth="1" fill="none" />
          <path transform="translate(15 15) rotate(-45)" d="M0-3L1 0 0 3-1 0z" fill="#8f6cf5" fillOpacity=".45" />
        </pattern>
        <clipPath id={`in${id}`}>
          <path d="M26 24H224V326H26z" />
        </clipPath>
      </defs>
      <rect width="250" height="350" fill="#0c0722" />
      <rect x="5" y="5" width="240" height="340" rx="16" fill="#120a30" stroke="#6b43e0" strokeWidth="2.400" />
      {/* inner panel with notched corners */}
      <path
        d="M34 18H216Q216 38 232 34V316Q216 312 216 332H34Q34 312 18 316V34Q34 38 34 18z"
        fill="#0f0828" stroke="#7a52f0" strokeWidth="1.800" strokeLinejoin="round"
      />
      <g clipPath={`url(#in${id})`}>
        <rect x="18" y="18" width="214" height="314" fill={`url(#lt${id})`} />
        {/* soft corner swooshes */}
        <g fill="#5b36c4" fillOpacity=".38">
          <path d="M34 40C38 70 52 88 70 96 56 72 50 56 54 36z" /><path d="M216 40C212 70 198 88 180 96 194 72 200 56 196 36z" />
          <path d="M34 310C38 280 52 262 70 254 56 278 50 294 54 314z" /><path d="M216 310C212 280 198 262 180 254 194 278 200 294 196 314z" />
        </g>
      </g>
      <g fill="#d9ccff">
        {[[27, 27], [223, 27], [27, 323], [223, 323]].map(([x, y]) => <path key={`${x}${y}`} transform={`translate(${x} ${y}) scale(.9)`} d={spark} />)}
      </g>
      {/* long sparkles above and below the mark */}
      <path transform="translate(125 108)" d="M0-24L3 0 0 24-3 0z" fill="#6b43e0" fillOpacity=".55" />
      <path transform="translate(125 252)" d="M0-24L3 0 0 24-3 0z" fill="#6b43e0" fillOpacity=".55" />
      {/* orbit ring behind and in front of the S */}
      <g transform="translate(125 178) rotate(-24)">
        <ellipse rx="70" ry="24" fill="none" stroke="#7a4df0" strokeWidth="6" />
        <ellipse rx="70" ry="24" fill="none" stroke="#0f0828" strokeWidth="1.400" />
      </g>
      {/* S, solid */}
      <g transform="translate(125 178) scale(.74) translate(-50 -50)">
        <g transform="translate(50 50) skewX(-20) translate(-50 -50)">
          <path d="M84 25H36L24 41L72 55L62 76H14" fill="none" stroke="#9467ff" strokeWidth="15" strokeLinejoin="miter" strokeMiterlimit="4" />
        </g>
      </g>
      {/* ring crossing over the S bottom-right */}
      <g transform="translate(125 178) rotate(-24)">
        <path d="M-70 0A70 24 0 0 0 0 24A70 24 0 0 0 70 0" fill="none" stroke="#7a4df0" strokeWidth="6" strokeLinecap="round" />
      </g>
      {/* crown */}
      <g transform="translate(125 122)" fill="#9467ff">
        <path d="M-24 18L-28 0-14 8-6-6 0 4 6-6 14 8 28 0 24 18z" />
        <rect x="-24" y="19" width="48" height="4" rx="1.500" fill="#7a4df0" />
        <circle cx="0" cy="-9" r="2.200" /><circle cx="-28" cy="-2" r="2" /><circle cx="28" cy="-2" r="2" />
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

/** A flat pile of face-down cards lying on the table: each card sits a hair lower and to the side of the one above. */
export function Deck({ left }: { left: number }) {
  const layers = Math.max(1, Math.min(8, Math.ceil(left / 7)));
  return (
    <div className="bj-deck" aria-label={`${left} cards left in the deck`}>
      {Array.from({ length: layers - 1 }, (_, i) => (
        <div key={i} className="bj-deck-edge" style={{ transform: `translate(${(layers - 1 - i) * 1.5}px, ${(layers - 1 - i) * 1.5}px)` }} />
      ))}
      <div className="bj-deck-top"><CardBack /></div>
      <span className="bj-deck-n">{left}</span>
    </div>
  );
}
