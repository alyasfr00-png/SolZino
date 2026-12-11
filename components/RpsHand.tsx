"use client";

import type { Move } from "@/lib/rpsFair";

/**
 * Glossy 3D hands (Microsoft Fluent Emoji, MIT licence), tinted purple for seat A and left in gold for seat B.
 * "side" poses face the opponent: fists use the left/right-facing fist, the other moves are turned on their side.
 * "up" poses are upright, for buttons and history chips.
 */
export function RpsHand({ move, tone = "A", size = 150, up = false }: { move: Move | "fist"; tone?: "A" | "B"; size?: number; up?: boolean }) {
  const t = tone === "A" ? "a" : "b";
  const m = move === "fist" ? "rock" : move;
  const file = m === "rock" ? (up ? "raised" : "fist") : m;
  const turn = !up && m !== "rock" ? (tone === "A" ? 90 : -90) : 0;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={`rps-img ${m}`} src={`/rps/${t}-${file}.png`} width={size} height={size} alt="" draggable={false}
      style={turn ? { transform: `rotate(${turn}deg)` } : undefined}
    />
  );
}
