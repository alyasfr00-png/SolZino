export const CARD = 156;
export const STEP = CARD + 14;

/** translateX that puts card number `idx` under the pointer (the track starts at the middle of the reel). */
export const offsetFor = (idx: number, pitch = STEP) => -(idx * pitch + CARD / 2);

/** Real distance from one card to the next. A guessed step leaves the winner off the pointer. */
export function pitchOf(track: HTMLElement) {
  const a = track.children[0] as HTMLElement | undefined;
  const b = track.children[1] as HTMLElement | undefined;
  if (a && b && b.offsetLeft > a.offsetLeft) return b.offsetLeft - a.offsetLeft;
  return STEP;
}

/** Marks one card as the one under the pointer. Same frame as the track transform, so it cannot lag a re-render. */
export function setActiveCard(track: HTMLElement, idx: number) {
  const cards = track.children;
  const n = cards.length;
  if (!n) return;
  const on = ((idx % n) + n) % n;
  const marked = track as HTMLElement & { _on?: number };
  if (marked._on === on && cards[on]?.classList.contains("on")) return;
  marked._on = on;
  for (let i = 0; i < n; i++) {
    const card = cards[i];
    if (i === on) card.classList.add("on");
    else if (card.classList.contains("on")) card.classList.remove("on");
  }
}

/** Card index sitting under the pointer when the track is translated by `x` pixels. */
export function indexAt(x: number, count: number, pitch = STEP) {
  if (count <= 0) return 0;
  const raw = Math.round((-x - CARD / 2) / pitch);
  return ((raw % count) + count) % count;
}

/**
 * Lights the card whose center is closest to the pointer, using the pixels on screen.
 * This stays correct even while the track is moving, because it reads the layout instead of a stale index.
 */
export function syncActiveToPointer(track: HTMLElement) {
  const reel = track.parentElement;
  if (!reel) return 0;
  const ptr = reel.querySelector(".ptr");
  const pb = (ptr ?? reel).getBoundingClientRect();
  const px = pb.left + pb.width / 2;
  const cards = track.children;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < cards.length; i++) {
    const b = (cards[i] as HTMLElement).getBoundingClientRect();
    const dist = Math.abs(b.left + b.width / 2 - px);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  setActiveCard(track, best);
  return best;
}

export function readX(track: HTMLElement) {
  const m = /translate3d\(([-\d.]+)px/.exec(track.style.transform);
  return m ? Number(m[1]) : 0;
}

/**
 * Distance travelled after `elapsed` ms.
 * Speed eases up from the waiting reel, holds one cruise speed, then eases down to a stop.
 * The cruise and the slowdown meet at the same speed, so it never pauses or kicks.
 */
export function travelAt(elapsed: number, ms: number, distance: number, v0: number) {
  if (elapsed <= 0) return 0;
  if (elapsed >= ms) return distance;
  // Reach cruise a little sooner, then a slightly longer ease onto the winner.
  const ramp = Math.min(120, ms * 0.03);
  const decel = Math.min(5_200, Math.max(0, ms - ramp - 2_000));
  const hold = Math.max(0, ms - ramp - decel);
  const ease = 1.35;
  const decelShare = 1 / (ease + 1);
  const denom = ramp / 2 + hold + decel * decelShare;
  const vC = Math.max(v0, (distance - (v0 * ramp) / 2) / denom);
  const rampDist = ((v0 + vC) / 2) * ramp;
  if (elapsed <= ramp) {
    const s = elapsed / ramp;
    return v0 * elapsed + ((vC - v0) * ramp * (s - Math.sin(Math.PI * s) / Math.PI)) / 2;
  }
  if (elapsed <= ramp + hold) return rampDist + vC * (elapsed - ramp);
  const s = (elapsed - ramp - hold) / decel;
  return rampDist + vC * hold + (vC * decel * (1 - Math.pow(1 - s, ease + 1))) / (ease + 1);
}

/** Drop the per-card tilt so the row sits straight again under the pointer. */
export function clearSpinPose(track: HTMLElement) {
  for (const child of track.children) {
    const el = child as HTMLElement;
    el.style.transform = "";
    el.style.opacity = "";
    el.style.zIndex = "";
  }
}

/** Stop the running spin (if any) without firing its callback, e.g. when the tab slept through it. */
export function cancelSpin(track?: HTMLElement | null) {
  spinRun = null;
  if (track) track.dataset.spinning = "";
}

type SpinRun = { round: number; target: number; done: () => void };

let spinRun: SpinRun | null = null;

/**
 * Start the result spin once per round. A second call for the same round
 * (strict mode, a clock render) does not rewind the wheel.
 */
export function beginSpin(opts: {
  round: number;
  track: HTMLElement;
  winIndex: number;
  seqLen: number;
  copies: number;
  ms: number;
  v0: number;
  reduced?: boolean;
  onTarget: (idx: number) => void;
  onIndex: (idx: number, pxPerMs?: number) => void;
  onDone: () => void;
}) {
  if (spinRun && spinRun.round === opts.round) {
    spinRun.done = opts.onDone;
    opts.onTarget(spinRun.target);
    return;
  }
  if (spinRun) spinRun = null;
  const pitch = pitchOf(opts.track);
  const from = readX(opts.track);
  let target = opts.winIndex;
  let to = offsetFor(target, pitch);
  const minTravel = pitch * 16;
  for (let c = 0; c < opts.copies; c++) {
    const idx = opts.winIndex + c * opts.seqLen;
    const x = offsetFor(idx, pitch);
    const travel = from - x;
    if (travel >= minTravel) {
      target = idx;
      to = x;
      break;
    }
  }
  if (from - to < minTravel) {
    target = opts.winIndex + Math.max(0, opts.copies - 1) * opts.seqLen;
    to = offsetFor(target, pitch);
  }
  const run: SpinRun = { round: opts.round, target, done: opts.onDone };
  spinRun = run;
  opts.onTarget(target);
  const distance = Math.max(0, from - to);
  opts.track.dataset.spinning = "1";
  opts.track.style.animation = "none";
  opts.track.style.transition = "none";
  opts.track.classList.remove("blur");
  opts.track.classList.add("spinning");
  clearSpinPose(opts.track);

  if (opts.reduced || distance < 1) {
    opts.track.style.transform = `translate3d(${to}px,0,0)`;
    clearSpinPose(opts.track);
    setActiveCard(opts.track, target);
    opts.onIndex(target, 0);
    opts.track.dataset.spinning = "";
    if (spinRun === run) spinRun = null;
    opts.onDone();
    return;
  }

  let raf = 0;
  let lastIdx = indexAt(from, opts.track.children.length, pitch);
  let lastX = from;
  let lastT = performance.now();
  const start = lastT;
  const frame = (now: number) => {
    if (spinRun !== run || !opts.track.isConnected) return;
    const elapsed = now - start;
    const moved = travelAt(elapsed, opts.ms, distance, opts.v0);
    const x = from - moved;
    const v = (lastX - x) / Math.max(1, now - lastT);
    lastX = x;
    lastT = now;
    opts.track.style.transform = `translate3d(${x}px,0,0)`;
    const idx = elapsed >= opts.ms ? target : indexAt(x, opts.track.children.length, pitch);
    if (idx !== lastIdx) {
      lastIdx = idx;
      setActiveCard(opts.track, idx);
      opts.onIndex(idx, v);
    }
    if (elapsed < opts.ms) {
      raf = requestAnimationFrame(frame);
      return;
    }
    opts.track.style.transform = `translate3d(${to}px,0,0)`;
    clearSpinPose(opts.track);
    setActiveCard(opts.track, target);
    opts.onIndex(target, 0);
    opts.track.dataset.spinning = "";
    if (spinRun === run) spinRun = null;
    run.done();
  };
  raf = requestAnimationFrame(frame);
  void raf;
}
