"use client";

import { useEffect, useRef } from "react";
import { Coin3D } from "@/components/Coin";
import type { Side } from "@/lib/coinflipFair";
import { coinFlash, coinHum, coinPulse, coinSpin } from "@/lib/sound";

/**
 * One continuous 7.4 second sequence, timed from the moment the flip starts:
 *   0.0s  the coin floats in the centre with a soft purple glow and begins to turn, very slowly
 *   2.6s  "block hashed": a bright purple energy ring appears and the spin builds fast
 *   4.3s  full speed: a white flash, then the coin spins and flips at its quickest
 *   4.7s  it slows down naturally, easing to a stop on the face that won
 *   7.4s  the result is decided: a bright purple pulse
 * Every sound is fired from the same frame that draws the matching moment, so picture and sound can't drift.
 */
export const MINE_MS = 2600;
export const HASH_MS = 4300;
const DECEL_AT = 4700;
export const SEQ_MS = 7400;
const PEAK = 1.5; // degrees per ms at full speed (about 4 turns a second)

/** Spin speed in degrees per ms while it is still building. */
function omega(t: number) {
  if (t < MINE_MS) {
    const x = t / MINE_MS;
    return 0.02 + 0.1 * x * x;
  }
  if (t < HASH_MS) return 0.12 + (PEAK - 0.12) * Math.pow((t - MINE_MS) / (HASH_MS - MINE_MS), 2.2);
  return PEAK;
}

type Plan = { pre: Float64Array; at: number; span: number; p: number };

/** Works out the whole spin ahead of time so it ends exactly on heads (0 deg) or tails (180 deg), with no jump in speed. */
function plan(result: Side): Plan {
  const pre = new Float64Array(DECEL_AT + 1);
  let a = 0;
  for (let t = 1; t <= DECEL_AT; t++) {
    a += omega(t - 0.5);
    pre[t] = a;
  }
  const r = result === "tails" ? 180 : 0;
  const target = Math.ceil((a + 1350 - r) / 360) * 360 + r;
  const span = target - a;
  const p = Math.min(6, Math.max(1.5, (PEAK * (SEQ_MS - DECEL_AT)) / span));
  return { pre, at: a, span, p };
}

function angleAt(b: Plan, t: number) {
  if (t <= DECEL_AT) {
    const i = Math.floor(t);
    return b.pre[i] + (b.pre[Math.min(i + 1, DECEL_AT)] - b.pre[i]) * (t - i);
  }
  const x = Math.min(1, (t - DECEL_AT) / (SEQ_MS - DECEL_AT));
  return b.at + b.span * (1 - Math.pow(1 - x, b.p));
}

/** Spin speed as 0..1 of full speed. */
function speedAt(b: Plan, t: number) {
  if (t < DECEL_AT) return omega(t) / PEAK;
  const x = Math.min(1, (t - DECEL_AT) / (SEQ_MS - DECEL_AT));
  return (b.p * b.span / (SEQ_MS - DECEL_AT) * Math.pow(1 - x, b.p - 1)) / PEAK;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** The coin on its stage. With `startAt` set (a local timestamp) it plays the sequence; otherwise it rests on `rest`. */
export function CoinStage({ size, result, startAt, rest, onDone }: { size: number; result: Side | null; startAt: number | null; rest: Side; onDone?: () => void }) {
  const coin = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const pulse = useRef<HTMLElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });

  useEffect(() => {
    const draw = (deg: number, o: { speed: number; ring: number; flash: number; lift: number; boost: number; t: number }) => {
      const sp = o.speed;
      if (coin.current) {
        const tiltY = 11 * Math.sin(o.t / 260) * sp;
        const tiltZ = 4 * Math.sin(o.t / 410 + 1) * sp;
        coin.current.style.transform = `rotateX(${deg}deg) rotateY(${tiltY}deg) rotateZ(${tiltZ}deg)`;
      }
      if (box.current) box.current.style.transform = `translateY(${-o.lift * size}px) scale(${1 + 0.06 * sp + 0.1 * o.flash})`;
      if (glow.current) {
        glow.current.style.opacity = String(clamp(0.4 + 0.1 * Math.sin(o.t / 500) + 0.5 * Math.pow(sp, 0.7) + o.boost));
        glow.current.style.transform = `scale(${1 + 0.25 * sp + 0.4 * o.boost})`;
      }
      if (ring.current) {
        ring.current.style.opacity = String(o.ring);
        ring.current.style.transform = `scale(${0.9 + 0.2 * o.ring + 0.1 * sp})`;
      }
      if (flash.current) flash.current.style.opacity = String(o.flash);
      if (shadow.current) {
        shadow.current.style.opacity = String(0.35 - 0.15 * clamp(o.lift * 6));
        shadow.current.style.transform = `translateX(-50%) scale(${1 - o.lift * 1.5})`;
      }
    };
    const restDeg = rest === "tails" ? 180 : 0;
    if (startAt == null || !result) {
      draw(restDeg, { speed: 0, ring: 0, flash: 0, lift: 0, boost: 0, t: 0 });
      return;
    }
    const b = plan(result);
    let raf = 0;
    let last = Math.max(-1, Date.now() - startAt - 50);
    let lastEdge = Math.floor((angleAt(b, Math.max(0, last)) + 90) / 180);
    let lastTick = 0;
    let lastHum = 0;
    let finished = false;
    const burst = (el: HTMLElement | null) => {
      if (!el) return;
      el.classList.remove("go");
      void el.offsetWidth;
      el.classList.add("go");
    };
    const frame = () => {
      const t = Date.now() - startAt;
      if (t >= 0) {
        const tt = Math.min(t, SEQ_MS);
        const a = angleAt(b, tt);
        const sp = clamp(speedAt(b, tt));
        const ringIn = tt < MINE_MS ? 0 : clamp((tt - MINE_MS) / 700);
        const ringOut = tt < DECEL_AT ? 1 : clamp(sp * 1.6);
        const f = Math.exp(-Math.pow((tt - (HASH_MS + 120)) / 110, 2));
        const lift = tt > HASH_MS ? 0.1 * Math.sin(Math.PI * clamp((tt - HASH_MS) / (SEQ_MS - HASH_MS))) : 0;
        const boost = t >= SEQ_MS ? 0.5 : 0;
        draw(a, { speed: sp, ring: ringIn * ringOut, flash: f * 0.95, lift, boost, t: tt });

        if (last < HASH_MS + 40 && t >= HASH_MS + 40) coinFlash();
        if (t - lastHum >= 110 && t > 900 && t < SEQ_MS) { coinHum(sp); lastHum = t; }
        const edge = Math.floor((a + 90) / 180);
        if (edge > lastEdge && t > 1200 && t < SEQ_MS) {
          const gap = 45 + (1 - sp) * 60;
          if (t - lastTick >= gap) { coinSpin(sp, true); lastTick = t; }
        }
        lastEdge = edge;
        if (last < SEQ_MS && t >= SEQ_MS) {
          coinPulse();
          burst(pulse.current);
        }
        last = t;
        if (t >= SEQ_MS && !finished) {
          finished = true;
          done.current?.();
          return;
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [startAt, result, rest, size]);

  return (
    <div className="cf-stage" style={{ width: size * 1.9, height: size * 1.6 }}>
      <div className="cf-float" style={{ width: size, height: size }}>
        <div ref={glow} className="cf-glow" />
        <div ref={ring} className="cf-ring"><i /><i /></div>
        <div ref={box} className="cf-spinbox">
          <Coin3D size={size} innerRef={coin} />
        </div>
        <div ref={flash} className="cf-flash" />
        <i ref={pulse} className="cf-pulse" />
      </div>
      <div ref={shadow} className="cf-shadow" style={{ width: size * 0.8, height: size * 0.12 }} />
    </div>
  );
}
