"use client";

import { useId } from "react";
import type { Move } from "@/lib/rpsFair";

/**
 * Layered SVG hand: sleeve cuff, shaded fingers with highlights, knuckle creases and a soft specular.
 * Seat A is purple, seat B is gold. "side" poses (default) turn the hand to face the opponent;
 * `up` keeps it upright for buttons and history chips.
 */
export function RpsHand({ move, tone = "A", size = 150, up = false }: { move: Move | "fist"; tone?: "A" | "B"; size?: number; up?: boolean }) {
  const id = useId().replace(/:/g, "");
  const A = tone === "A";
  const [c1, c2, c3, c4] = A ? ["#f3ecff", "#b79cff", "#7a52f0", "#3d1fa8"] : ["#fff6dc", "#ffd27a", "#f0a63a", "#a85f12"];
  const edge = A ? "#22104f" : "#5c3205";
  const cuff = A ? ["#3a2490", "#1a0f48"] : ["#7a4a12", "#3d2307"];
  const trim = A ? "#cdbfff" : "#ffe3a0";
  const base = { fill: `url(#g${id})`, stroke: edge, strokeWidth: 2.4, strokeLinejoin: "round" as const };
  const shade = { fill: `url(#v${id})`, pointerEvents: "none" as const };
  const crease = { stroke: edge, strokeWidth: 1.8, strokeLinecap: "round" as const, opacity: 0.5, fill: "none" };
  const m = move === "fist" ? "rock" : move;

  // One finger or block: base fill, bottom shading and a bright stripe down its lit side.
  const Part = ({ x, y, w, h, rx, t, hi = true }: { x: number; y: number; w: number; h: number; rx: number; t?: string; hi?: boolean }) => (
    <g transform={t}>
      <rect x={x} y={y} width={w} height={h} rx={rx} {...base} />
      <rect x={x} y={y} width={w} height={h} rx={rx} {...shade} />
      {hi && <rect x={x + w * 0.16} y={y + 4} width={Math.max(2.5, w * 0.2)} height={Math.max(6, h - 14)} rx={Math.max(1.5, w * 0.1)} fill="#fff" opacity="0.42" pointerEvents="none" />}
    </g>
  );

  const box = up ? { w: size, h: size * 1.2 } : { w: size * 1.2, h: size };
  const turn = up ? "" : A ? "rotate(90deg)" : "rotate(-90deg) scaleX(-1)";
  return (
    <span className="rps-svg" style={{ width: box.w, height: box.h }}>
      <svg
        className={`rps-hand-svg ${m}`} width={size} height={size * 1.2} viewBox="0 0 120 150" aria-hidden
        style={turn ? { transform: turn } : undefined}
      >
        <defs>
          <linearGradient id={`g${id}`} x1="0.05" y1="0" x2="0.95" y2="1">
            <stop offset="0" stopColor={c1} /><stop offset="0.32" stopColor={c2} /><stop offset="0.68" stopColor={c3} /><stop offset="1" stopColor={c4} />
          </linearGradient>
          <linearGradient id={`v${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0" /><stop offset="0.55" stopColor="#000" stopOpacity="0.04" /><stop offset="1" stopColor="#000" stopOpacity="0.32" />
          </linearGradient>
          <radialGradient id={`s${id}`} cx="0.35" cy="0.2" r="0.7">
            <stop offset="0" stopColor="#fff" stopOpacity="0.8" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`c${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={cuff[0]} /><stop offset="0.5" stopColor={cuff[1]} /><stop offset="1" stopColor={cuff[0]} />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="145" rx="36" ry="4.500" fill="#000" opacity="0.38" />
        {/* wrist and sleeve cuff */}
        <Part x={38} y={104} w={44} h={26} rx={10} hi={false} />
        <rect x="32" y="124" width="56" height="22" rx="8" fill={`url(#c${id})`} stroke={edge} strokeWidth="2.400" />
        <rect x="32" y="124" width="56" height="5" rx="2.500" fill={trim} opacity="0.85" />
        <rect x="36" y="130" width="6" height="12" rx="3" fill="#fff" opacity="0.14" />

        {m === "rock" && (
          <g>
            <Part x={20} y={42} w={80} h={74} rx={30} hi={false} />
            {[0, 1, 2, 3].map((i) => <Part key={i} x={24 + i * 19} y={46} w={17} h={44} rx={8.500} />)}
            <Part x={12} y={84} w={62} h={24} rx={12} t="rotate(-8 43 96)" />
            <path d="M30 80v8M49 80v8M68 80v8M87 80v8" {...crease} />
            <ellipse cx="44" cy="56" rx="24" ry="9" fill={`url(#s${id})`} />
          </g>
        )}
        {m === "paper" && (
          <g>
            <Part x={4} y={74} w={16} h={48} rx={8} t="rotate(-38 12 96)" />
            <Part x={26} y={66} w={68} h={54} rx={18} hi={false} />
            <Part x={26} y={14} w={15} h={62} rx={7.500} />
            <Part x={43} y={4} w={15} h={72} rx={7.500} />
            <Part x={60} y={8} w={15} h={68} rx={7.500} />
            <Part x={77} y={20} w={15} h={58} rx={7.500} />
            <path d="M34 38v20M51 32v24M68 34v22M85 42v18M40 92q20 8 40 0" {...crease} />
            <ellipse cx="50" cy="84" rx="22" ry="9" fill={`url(#s${id})`} />
          </g>
        )}
        {m === "scissors" && (
          <g>
            <Part x={26} y={76} w={68} h={44} rx={18} hi={false} />
            <Part x={62} y={6} w={16} h={78} rx={8} t="rotate(15 70 84)" />
            <Part x={36} y={6} w={16} h={78} rx={8} t="rotate(-15 44 84)" />
            <Part x={62} y={70} w={15} h={26} rx={7.500} />
            <Part x={78} y={72} w={14} h={24} rx={7} />
            <Part x={8} y={86} w={42} h={18} rx={9} t="rotate(12 29 95)" />
            <path d="M69 84v8M85 86v6" {...crease} />
            <ellipse cx="50" cy="96" rx="20" ry="8" fill={`url(#s${id})`} />
          </g>
        )}
      </svg>
    </span>
  );
}
