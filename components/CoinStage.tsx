"use client";

import { useEffect, useRef } from "react";
import { Coin3D } from "@/components/Coin";
import type { Side } from "@/lib/coinflipFair";
import { coinClink, coinCharge, coinPulse, coinRattle, coinSpin, coinToss, coinWhoosh } from "@/lib/sound";

/**
 * The sequence, timed from the moment the flip starts (t = 0):
 *   0.0s - 2.6s  mining: the coin floats on the table with a soft purple glow
 *   2.6s - 4.3s  block hashed: an energy ring charges up around the coin, the glow builds
 *   4.3s         the coin crouches for a beat, then is thrown straight up, spinning fast
 *   ~5.8s        it comes back down and hits the ground hard
 *   ~6.0s-7.2s   it bounces back up, still spinning a little less each time, three smaller bounces
 *   ~7.2s        it settles flat with a quick rattle and lands on the face that won
 *   7.8s         a bright purple pulse: the result is decided
 * (The glow and charge ring were toned down: the coin now just hovers, then throws.) Every sound is fired from the same frame that draws the matching moment, so picture and sound cannot drift.
 */
export const MINE_MS = 2600;
export const HASH_MS = 4300; // the throw starts here
const TOSS_MS = 3500;
export const SEQ_MS = HASH_MS + TOSS_MS;

const CROUCH = 250;
const RATTLE = [110, 195, 255]; // little ticks as it settles, after the last bounce

/** Every flip picks one of these, so no two feel the same. All of them land at the same moment (SPIN_END). */
type Cfg = { hops: [number, number][]; turns: number; power: number; z: number; yTurns: number; wobble: number };
const VARIANTS: Cfg[] = [
  { hops: [[1500, 1.5], [620, 0.42], [340, 0.14], [190, 0.045]], turns: 5, power: 2.2, z: 0, yTurns: 0, wobble: 1 },   // classic toss
  { hops: [[1900, 2.3], [480, 0.3], [270, 0.09]], turns: 7, power: 2, z: 0, yTurns: 0, wobble: 0.6 },                    // high throw
  { hops: [[1000, 0.9], [700, 0.5], [500, 0.25], [300, 0.1], [150, 0.04]], turns: 4, power: 1.7, z: 0, yTurns: 0, wobble: 1.2 }, // low skipping flip
  { hops: [[1700, 1.9], [650, 0.3], [300, 0.08]], turns: 6, power: 1.9, z: 38, yTurns: 1, wobble: 1 },                  // diagonal tumble
  { hops: [[1300, 1.2], [700, 0.5], [400, 0.18], [250, 0.05]], turns: 3, power: 2.4, z: -32, yTurns: 2, wobble: 1.4 },  // top spin
  { hops: [[1600, 1.7], [550, 0.4], [330, 0.12], [170, 0.03]], turns: 6, power: 2.6, z: 22, yTurns: 0, wobble: 0.8 },   // slow fall
];
const hashSeed = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0); };
const hopEnds = (c: Cfg) => c.hops.reduce<number[]>((acc, [d]) => [...acc, (acc[acc.length - 1] ?? CROUCH) + d], []);
const SPIN_END = CROUCH + 2650; // 2900: the last bounce lands, for every variant

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Height above the ground in coin sizes (negative = the crouch). Each flight is a parabola. */
function lift(u: number, c: Cfg) {
  if (u < 0) return 0;
  if (u < CROUCH) return -0.07 * Math.sin((Math.PI * u) / CROUCH);
  let start = CROUCH;
  for (const [d, h] of c.hops) {
    if (u < start + d) {
      const x = (u - start) / d;
      return 4 * h * x * (1 - x);
    }
    start += d;
  }
  return 0;
}

/** Spins fastest in the air, slows with every bounce, and ends exactly on heads (0) or tails (180). */
function angle(u: number, result: Side, c: Cfg) {
  const total = c.turns * 360 + (result === "tails" ? 180 : 0);
  if (u <= CROUCH) return 0;
  if (u < SPIN_END) return total * (1 - Math.pow(1 - (u - CROUCH) / (SPIN_END - CROUCH), c.power));
  const w = u - SPIN_END;
  return total + 9 * Math.sin(w * 0.034) * Math.exp(-w / 190);
}

/** 0 at the throw, 1 when it has landed. */
const progress = (u: number) => clamp((u - CROUCH) / (SPIN_END - CROUCH));

/** Spin speed as 0..1 of the throw's speed. */
function speed(u: number, c: Cfg) {
  if (u <= CROUCH || u >= SPIN_END) return 0;
  return Math.pow(1 - progress(u), c.power - 1);
}

type Fx = { lift: number; deg: number; speed: number; charge: number; ring: number; flash: number; boost: number; squash: number; u: number };

/** The coin on its table. With `startAt` set (a local timestamp) it plays the sequence; otherwise it rests on `rest`. */
export function CoinStage({ size, result, startAt, rest, onDone, seed }: { size: number; result: Side | null; startAt: number | null; rest: Side; onDone?: () => void; seed?: string }) {
  const floater = useRef<HTMLDivElement>(null);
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
    // The same flip on every screen of a match (the seed is the public commit), a different one for the next match.
    const cfg = VARIANTS[hashSeed(seed ?? String(startAt ?? 0)) % VARIANTS.length];
    const HOP_ENDS = hopEnds(cfg);
    const draw = (f: Fx) => {
      const sp = f.speed;
      if (coin.current) {
        const pr = progress(f.u);
        const tiltY = 10 * cfg.wobble * Math.sin(f.u / 240) * sp + 5 * cfg.wobble * Math.sin(f.u / 90) * Math.exp(-Math.max(0, f.u - SPIN_END) / 160) * (f.u > SPIN_END ? 1 : 0)
          + cfg.yTurns * 360 * (1 - Math.pow(1 - pr, 2));
        const tiltZ = 5 * Math.sin(f.u / 380 + 1) * sp + cfg.z * (1 - pr);
        coin.current.style.transform = `rotateZ(${tiltZ}deg) rotateX(${f.deg}deg) rotateY(${tiltY}deg)`;
      }
      if (box.current) {
        box.current.style.transform = `translateY(${-f.lift * size}px) scale(${1 + 0.1 * f.flash + 0.03 * f.charge + 0.06 * f.boost}, ${f.squash + 0.1 * f.flash + 0.03 * f.charge})`;
      }
      if (glow.current) {
        glow.current.style.opacity = String(clamp(0.1 + 0.1 * sp + 0.5 * f.boost, 0, 0.7));
        glow.current.style.transform = `scale(${0.9 + 0.1 * sp + 0.4 * f.boost})`;
      }
      if (ring.current) {
        ring.current.style.opacity = String(f.ring);
        ring.current.style.transform = `translateY(${-f.lift * size}px) scale(${0.85 + 0.25 * f.ring})`;
      }
      if (flash.current) flash.current.style.opacity = String(f.flash);
      if (shadow.current) {
        const k = clamp(1 - Math.max(0, f.lift) / 1.9);
        shadow.current.style.opacity = String(0.7 * k);
        shadow.current.style.transform = `translateX(-50%) scale(${0.35 + 0.65 * k})`;
      }
    };
    const idle = (on: boolean) => floater.current?.classList.toggle("idle", on);
    const restDeg = rest === "tails" ? 180 : 0;
    const still: Fx = { lift: 0, deg: restDeg, speed: 0, charge: 0, ring: 0, flash: 0, boost: 0, squash: 1, u: 0 };
    if (startAt == null || !result) {
      idle(true);
      draw(still);
      return;
    }
    let raf = 0;
    let last = Math.max(-1, Date.now() - startAt - 50);
    let lastEdge = Math.floor((angle(Math.max(0, last - HASH_MS), result, cfg) + 90) / 180);
    let lastTick = 0;
    let lastHum = 0;
    let finished = false;
    const burst = (el: HTMLElement | null) => {
      if (!el) return;
      el.classList.remove("go");
      void el.offsetWidth;
      el.classList.add("go");
    };
    const crossed = (t: number, at: number) => last < at && t >= at;
    const frame = () => {
      const t = Date.now() - startAt;
      if (t >= 0) {
        const tt = Math.min(t, SEQ_MS);
        const u = tt - HASH_MS; // time since the throw began
        const charge = clamp((tt - MINE_MS) / (HASH_MS - MINE_MS));
        const air = u > CROUCH && u < SPIN_END;
        const sinceHit = HOP_ENDS.map((e) => u - e).find((d) => d >= 0 && d < 110);
        const squash = sinceHit != null ? 1 - 0.07 * (1 - sinceHit / 110) : 1;
        const launchFlash = Math.exp(-Math.pow((u - (CROUCH + 40)) / 90, 2));
        const ringNow = u < CROUCH ? 0.95 * charge : clamp(1 - (u - CROUCH) / 2100) * 0.95;
        const settle = u > SPIN_END ? clamp(1 - (u - SPIN_END) / (TOSS_MS - SPIN_END)) : 0;
        const a = u < 0 ? 0 : angle(u, result, cfg);
        draw({
          lift: lift(u, cfg), deg: a, speed: speed(u, cfg), charge, ring: 0, flash: launchFlash * 0.25,
          boost: t >= SEQ_MS ? 0.5 : u > SPIN_END ? 0.12 * settle : 0, squash, u,
        });
        idle(u < 0);

        // Sounds, from the same frame that draws them.
        if (t > MINE_MS && t < HASH_MS && t - lastHum >= 120) { coinCharge(charge); lastHum = t; }
        if (crossed(t, HASH_MS + CROUCH)) coinToss();
        if (air && u < HOP_ENDS[0] && t - lastHum >= 110) { coinWhoosh(1 - (u - CROUCH) / (HOP_ENDS[0] - CROUCH)); lastHum = t; }
        HOP_ENDS.forEach((e, i) => { if (crossed(t, HASH_MS + e)) coinClink(1 / (1 + i * 1.25)); });
        RATTLE.forEach((r, i) => { if (crossed(t, HASH_MS + SPIN_END + r)) coinRattle(1 - i * 0.28); });
        const edge = Math.floor((a + 90) / 180);
        if (edge > lastEdge && u > CROUCH && u < SPIN_END) {
          const sp = speed(u, cfg);
          if (t - lastTick >= 45 + (1 - sp) * 70) { coinSpin(sp, lift(u, cfg) > 0.02); lastTick = t; }
        }
        lastEdge = edge;
        if (crossed(t, SEQ_MS)) { coinPulse(); burst(pulse.current); }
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
  }, [startAt, result, rest, size, seed]);

  return (
    <div className="cf-stage" style={{ width: size * 2, height: size * 2.7 }}>
      <div className="cf-ground" style={{ bottom: size * 0.2 }}><i /></div>
      <div ref={shadow} className="cf-shadow" style={{ width: size * 0.95, height: size * 0.14, bottom: size * 0.2 - size * 0.07 }} />
      <div className="cf-spot" />
      <div ref={floater} className="cf-float idle" style={{ width: size, height: size, bottom: size * 0.2 + size * 0.04 }}>
        <div ref={glow} className="cf-glow" />
        <div ref={ring} className="cf-ring"><i /><i /></div>
        <div ref={box} className="cf-spinbox">
          <Coin3D size={size} innerRef={coin} />
        </div>
        <div ref={flash} className="cf-flash" />
        <i ref={pulse} className="cf-pulse" />
      </div>
    </div>
  );
}
