"use client";

import { useId } from "react";
import type { Move } from "@/lib/rpsFair";

/** A glossy hand drawn as layered SVG. Seat A is purple, seat B is gold. Points up; the stage rotates it. */
export function RpsHand({ move, tone = "A", size = 150 }: { move: Move | "fist"; tone?: "A" | "B"; size?: number }) {
  const id = useId().replace(/:/g, "");
  const [c1, c2, c3] = tone === "A" ? ["#e4d9ff", "#9a7bff", "#4b2bc0"] : ["#fff0c9", "#f0b24a", "#a8661a"];
  const edge = tone === "A" ? "#2a1470" : "#6b3d08";
  const fill = `url(#g${id})`;
  const common = { fill, stroke: edge, strokeWidth: 2.5, strokeLinejoin: "round" as const };
  const crease = { stroke: edge, strokeWidth: 2, strokeLinecap: "round" as const, opacity: 0.55, fill: "none" };
  const fist = move === "rock" || move === "fist";
  return (
    <svg className={`rps-hand-svg ${move}`} width={size} height={size * 1.2} viewBox="0 0 120 150" aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor={c1} /><stop offset="0.5" stopColor={c2} /><stop offset="1" stopColor={c3} />
        </linearGradient>
        <radialGradient id={`s${id}`} cx="0.35" cy="0.2" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="144" rx="34" ry="5" fill="#000" opacity="0.35" />
      <rect x="36" y="108" width="48" height="40" rx="12" {...common} />
      {fist && (
        <g>
          <rect x="20" y="42" width="80" height="74" rx="30" {...common} />
          {[0, 1, 2, 3].map((i) => <rect key={i} x={24 + i * 19} y="46" width="17" height="44" rx="8.500" {...common} />)}
          <rect x="12" y="84" width="62" height="24" rx="12" transform="rotate(-8 43 96)" {...common} />
          <path d="M30 78v8M49 78v8M68 78v8M87 78v8" {...crease} />
          <ellipse cx="46" cy="58" rx="22" ry="9" fill={`url(#s${id})`} />
        </g>
      )}
      {move === "paper" && (
        <g>
          <rect x="26" y="66" width="68" height="54" rx="18" {...common} />
          <rect x="26" y="14" width="15" height="62" rx="7.500" {...common} />
          <rect x="43" y="4" width="15" height="72" rx="7.500" {...common} />
          <rect x="60" y="8" width="15" height="68" rx="7.500" {...common} />
          <rect x="77" y="20" width="15" height="58" rx="7.500" {...common} />
          <rect x="4" y="74" width="16" height="48" rx="8" transform="rotate(-38 12 96)" {...common} />
          <path d="M34 36v22M51 30v26M68 32v24M85 40v20" {...crease} />
          <ellipse cx="50" cy="84" rx="20" ry="9" fill={`url(#s${id})`} />
        </g>
      )}
      {move === "scissors" && (
        <g>
          <rect x="26" y="76" width="68" height="44" rx="18" {...common} />
          <rect x="62" y="6" width="16" height="78" rx="8" transform="rotate(15 70 84)" {...common} />
          <rect x="36" y="6" width="16" height="78" rx="8" transform="rotate(-15 44 84)" {...common} />
          <rect x="62" y="70" width="15" height="26" rx="7.500" {...common} />
          <rect x="78" y="72" width="14" height="24" rx="7" {...common} />
          <rect x="8" y="86" width="42" height="18" rx="9" transform="rotate(12 29 95)" {...common} />
          <ellipse cx="50" cy="96" rx="18" ry="8" fill={`url(#s${id})`} />
        </g>
      )}
    </svg>
  );
}
