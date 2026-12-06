"use client";

import { useEffect, useRef } from "react";
import { Coin3D } from "@/components/Coin";
import type { Side } from "@/lib/coinflipFair";
import { coinClink, coinRing, coinSpin, coinToss } from "@/lib/sound";

/** Hops after the throw: [duration ms, peak height in coin-size units]. The throw itself is the first entry. */
const HOPS: [number, number][] = [[1400, 1.15], [500, 0.34], [280, 0.12], [160, 0.04]];
const HOP_ENDS = HOPS.reduce<number[]>((acc, [d]) => [...acc, (acc[acc.length - 1] ?? 0) + d], []);
const SPIN_MS = HOP_ENDS[HOP_ENDS.length - 1]; // the coin stops turning when the last hop lands
export const TOSS_MS = 3100; // spin, bounces, then a short wobble before it rests
const TURNS = 4;

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

/** Height above the ground (0 = resting) at time t, in coin-size units. Each hop is a parabola. */
function lift(t: number) {
  let start = 0;
  for (let i = 0; i < HOPS.length; i++) {
    const [d, h] = HOPS[i];
    if (t < start + d) {
      const x = (t - start) / d;
      return 4 * h * x * (1 - x);
    }
    start += d;
  }
  return 0;
}

/** Total angle at time t. Spins fast, slows with every bounce, ends exactly on the face that won. */
function angle(t: number, result: Side) {
  const total = TURNS * 360 + (result === "tails" ? 180 : 0);
  if (t < SPIN_MS) return total * easeOut(t / SPIN_MS);
  const w = t - SPIN_MS;
  return total + 7 * Math.sin(w * 0.032) * Math.exp(-w / 170);
}

/**
 * The coin on its table. While `startAt` is set it throws the coin once at that moment (a local timestamp):
 * it spins up, hits the ground, bounces back and lands on `result`. Every sound is fired from the same
 * frame that draws the matching moment, so the sound and the picture can't drift apart.
 * With no `startAt` the coin simply rests on `rest`.
 */
export function CoinStage({ size, result, startAt, rest, onDone }: { size: number; result: Side | null; startAt: number | null; rest: Side; onDone?: () => void }) {
  const coin = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  const set = (h: number, deg: number, squash = 1) => {
    if (coin.current) coin.current.style.transform = `translateY(${-h * size}px) rotateX(${deg}deg) scale(${squash})`;
    if (shadow.current) {
      const k = Math.max(0, 1 - h / 1.5);
      shadow.current.style.transform = `translateX(-50%) scale(${0.35 + 0.65 * k})`;
      shadow.current.style.opacity = String(0.18 + 0.5 * k);
    }
  };

  useEffect(() => {
    if (startAt == null || !result) {
      set(0, rest === "tails" ? 180 : 0);
      return;
    }
    let raf = 0;
    let last = Math.max(-1, Date.now() - startAt - 50);
    let lastEdge = Math.floor((angle(Math.max(0, last), result) + 90) / 180);
    let lastTick = 0;
    let finished = false;
    const frame = () => {
      const t = Date.now() - startAt;
      if (t >= 0) {
        const a = angle(Math.min(t, TOSS_MS), result);
        const h = lift(Math.min(t, TOSS_MS));
        // A little squash on the frame after each impact.
        const sinceHit = HOP_ENDS.map((e) => t - e).find((d) => d >= 0 && d < 90);
        const squash = sinceHit != null ? 1 - 0.035 * (1 - sinceHit / 90) : 1;
        set(h, a, squash);

        if (last < 0 && t >= 0) coinToss();
        HOP_ENDS.forEach((e, i) => { if (last < e && t >= e) coinClink(1 / (1 + i * 1.15)); });
        if (last < SPIN_MS && t >= SPIN_MS) window.setTimeout(coinRing, 40);
        const edge = Math.floor((a + 90) / 180);
        if (edge > lastEdge && t < SPIN_MS) {
          const speed = 1 - Math.min(1, t / SPIN_MS);
          const gap = 38 + (1 - speed) * 90;
          if (t - lastTick >= gap) { coinSpin(speed, h > 0.02); lastTick = t; }
        }
        lastEdge = edge;
        last = t;
        if (t >= TOSS_MS && !finished) {
          finished = true;
          done.current?.();
          return;
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt, result, rest, size]);

  return (
    <div className="cf-stage" style={{ width: size * 1.5, height: size * 2.2 }}>
      <div className="cf-ground" />
      <div ref={shadow} className="cf-shadow" style={{ width: size * 0.9, height: size * 0.16 }} />
      <div className="cf-pos" style={{ width: size, height: size }}>
        <Coin3D size={size} innerRef={coin} />
      </div>
    </div>
  );
}
