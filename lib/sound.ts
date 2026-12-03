let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(next: boolean) {
  enabled = next;
}

export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
}

function tone(
  freq: number,
  dur: number,
  vol: number,
  type: OscillatorType = "triangle",
  opts?: { attack?: number; slideTo?: number },
) {
  if (!enabled || !ctx || ctx.state !== "running") return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  const attack = opts?.attack ?? 0.008;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (opts?.slideTo != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t + dur);
  }
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

/** Soft click used when placing a bet. */
export function click() {
  tone(880, 0.04, 0.06, "square");
  window.setTimeout(() => tone(1320, 0.05, 0.04, "triangle"), 30);
}

/**
 * Countdown tick.
 * - mild: 10 → 6 seconds
 * - urgent: 5 → 1 seconds
 */
export function tick(urgent: boolean) {
  // One sound per second.
  // mild (10→6): soft mid tick
  // urgent (5→1): higher, sharper tick — clearly different
  if (urgent) tone(1480, 0.07, 0.14, "square");
  else tone(740, 0.055, 0.08, "triangle");
}

/**
 * Last 10 seconds. Starts with a short sting at 10, then a tick that climbs
 * in pitch and gets sharper as the clock runs out.
 */
export function countdown(sec: number) {
  const left = Math.max(1, Math.min(10, Math.round(sec)));
  const urgent = left <= 5;
  const climb = (11 - left) / 10;
  const freq = urgent ? 880 + climb * 720 : 420 + climb * 260;
  const vol = urgent ? 0.2 : 0.11;
  const play = () => {
    if (left === 10) {
      tone(392, 0.14, 0.13, "sine");
      window.setTimeout(() => tone(523.25, 0.16, 0.12, "sine"), 100);
      window.setTimeout(() => tone(659.25, 0.2, 0.11, "triangle"), 200);
    }
    tone(freq, urgent ? 0.12 : 0.08, vol, urgent ? "square" : "triangle", urgent ? { slideTo: freq * 1.15 } : undefined);
    if (urgent) window.setTimeout(() => tone(Math.min(2400, freq * 1.5), 0.06, vol * 0.75, "square"), 75);
    if (left <= 3) window.setTimeout(() => tone(freq * 2, 0.05, vol * 0.55, "square"), 140);
  };
  unlockAudio();
  if (ctx && ctx.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** Final second / lock buzzer. */
export function buzzer() {
  tone(220, 0.35, 0.12, "sawtooth", { slideTo: 90 });
  window.setTimeout(() => tone(160, 0.4, 0.08, "square", { slideTo: 70 }), 80);
}

/** Win fanfare. */
export function chime() {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((f, i) => {
    window.setTimeout(() => tone(f, 0.42, 0.09 - i * 0.008, "sine"), i * 95);
  });
  window.setTimeout(() => tone(1568, 0.55, 0.06, "triangle"), 480);
}

/** Soft "you didn't win" sigh. */
export function lose() {
  tone(330, 0.28, 0.08, "sine", { slideTo: 220 });
  window.setTimeout(() => tone(247, 0.42, 0.07, "sine", { slideTo: 180 }), 200);
}

/** Neutral settle for spectators. */
export function settle() {
  tone(660, 0.22, 0.05, "sine");
  window.setTimeout(() => tone(880, 0.28, 0.04, "triangle"), 120);
}

let lastReel = 0;

/** One click as a card passes the pointer. Faster spins click softer and less often. */
export function reelPass(pxPerMs: number) {
  const nowMs = performance.now();
  const minGap = pxPerMs > 0.5 ? 64 : pxPerMs > 0.2 ? 40 : 0;
  if (nowMs - lastReel < minGap) return;
  lastReel = nowMs;
  const vol = pxPerMs > 0.5 ? 0.028 : 0.048;
  tone(640 + Math.min(280, pxPerMs * 160), 0.018, vol, "triangle");
}

/** The wheel has stopped on a card. */
export function reelLand() {
  tone(196, 0.07, 0.055, "sine");
  window.setTimeout(() => tone(392, 0.12, 0.04, "triangle"), 45);
}

// Keep old name used elsewhere
export const beep = tone;

/** A tip arrived. Short rising chime, separate from a jackpot win. */
export function tipChime() {
  unlockAudio();
  const play = () => {
    tone(523.25, 0.09, 0.07, "sine");
    window.setTimeout(() => tone(659.25, 0.1, 0.065, "sine"), 80);
    window.setTimeout(() => tone(783.99, 0.12, 0.06, "triangle"), 160);
    window.setTimeout(() => tone(1046.5, 0.22, 0.05, "sine"), 250);
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** Soft calm cue when someone joins the pot. */
export function placeSoft() {
  // low soft pad + light chime — quiet and non-aggressive
  beep(196, 0.12, 0.035, "sine");
  window.setTimeout(() => beep(294, 0.1, 0.028, "sine"), 55);
  window.setTimeout(() => beep(392, 0.14, 0.022, "triangle"), 110);
}

