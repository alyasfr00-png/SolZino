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


/* ---------- blackjack ---------- */

/** Short filtered noise burst: the body of a card sliding, flipping or tapping the felt. */
function noise(dur: number, vol: number, opts: { from: number; to?: number; q?: number; type?: BiquadFilterType; delay?: number }) {
  if (!enabled || !ctx || ctx.state !== "running") return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? "bandpass";
  filter.Q.value = opts.q ?? 1.2;
  const t = ctx.currentTime + (opts.delay ?? 0);
  filter.frequency.setValueAtTime(opts.from, t);
  if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t);
}

const later = (ms: number, fn: () => void) => void window.setTimeout(fn, ms);

/** A card leaves the deck: a quick swish that ends in a soft tap on the felt. */
export function cardDeal() {
  noise(0.22, 0.22, { from: 1200, to: 5200, q: 0.8 });
  later(300, () => { noise(0.07, 0.3, { from: 700, q: 1.5 }); tone(150, 0.09, 0.07, "sine", { slideTo: 90 }); });
}

/** A card turns over. */
export function cardFlip() {
  noise(0.06, 0.2, { from: 3200, type: "highpass", q: 0.7 });
  later(55, () => noise(0.05, 0.16, { from: 2400, type: "highpass", q: 0.7 }));
}

/** Hit pressed: two quick taps. */
export function bjHit() {
  noise(0.05, 0.3, { from: 900, q: 1.4 });
  later(70, () => noise(0.05, 0.26, { from: 1100, q: 1.4 }));
  tone(260, 0.08, 0.06, "triangle");
}

/** Stand pressed: a firm double knock on the table. */
export function bjStand() {
  tone(110, 0.14, 0.2, "sine", { slideTo: 70 });
  noise(0.08, 0.3, { from: 400, q: 1 });
  later(130, () => { tone(98, 0.18, 0.22, "sine", { slideTo: 60 }); noise(0.09, 0.34, { from: 350, q: 1 }); });
}

/** Busted: a falling buzz. */
export function bjBust() {
  tone(300, 0.4, 0.1, "sawtooth", { slideTo: 90 });
  later(120, () => tone(220, 0.45, 0.08, "square", { slideTo: 60 }));
}

/** Match won: fanfare with a coin shimmer on top. */
export function bjWin() {
  unlockAudio();
  const play = () => {
    chime();
    [1568, 2093, 2637, 3136].forEach((f, i) => later(500 + i * 70, () => tone(f, 0.3, 0.035, "sine")));
    later(0, () => noise(0.5, 0.08, { from: 4000, to: 9000, type: "highpass", q: 0.5 }));
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** Match lost: a low drop, then the usual sigh. */
export function bjLose() {
  unlockAudio();
  const play = () => {
    tone(140, 0.5, 0.18, "sine", { slideTo: 55 });
    later(120, lose);
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** One beat of the mining phase: a low machine pulse that rises a little each time. */
export function minePulse(step: number) {
  const f = 110 + (step % 8) * 14;
  tone(f, 0.12, 0.09, "square", { slideTo: f * 0.7 });
  noise(0.05, 0.12, { from: 2200, q: 2 });
}

/** The block is hashed: a bright rising sweep that lands on a stamp. */
export function blockHashed() {
  unlockAudio();
  const play = () => {
    tone(330, 0.28, 0.09, "triangle", { slideTo: 990 });
    later(260, () => {
      tone(659.25, 0.3, 0.09, "sine");
      tone(987.77, 0.4, 0.07, "sine");
      tone(80, 0.25, 0.22, "sine", { slideTo: 50 });
      noise(0.1, 0.3, { from: 1500, q: 1 });
    });
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** Someone joined your lobby. A clear two-note ding that stands out from the game sounds. */
export function joinPing() {
  unlockAudio();
  const play = () => {
    tone(880, 0.18, 0.12, "sine");
    later(110, () => tone(1318.5, 0.26, 0.12, "sine"));
    later(230, () => tone(1760, 0.4, 0.08, "triangle"));
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/* ---------- coinflip ---------- */

/** The coin leaves the table: a quick rising ping and an airy whoosh. */
export function coinToss() {
  unlockAudio();
  const play = () => {
    tone(900, 0.2, 0.07, "sine", { slideTo: 2400 });
    tone(1800, 0.3, 0.03, "triangle", { slideTo: 3600 });
    noise(0.5, 0.12, { from: 600, to: 5200, q: 0.7 });
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** One flicker of the spinning coin each time it passes edge-on. `speed` is 0..1 (fast to slow). */
export function coinSpin(speed: number, air: boolean) {
  const s = Math.max(0, Math.min(1, speed));
  const vol = (air ? 0.05 : 0.07) * (0.35 + 0.65 * s);
  tone(2300 + s * 1400, 0.035, vol, "triangle");
  noise(0.03, 0.05 * (0.4 + s), { from: 5200, type: "highpass", q: 0.6 });
}

/** The coin hits the ground. `strength` is 1 for the first hard hit and falls with every bounce. */
export function coinClink(strength: number) {
  const k = Math.max(0.1, Math.min(1, strength));
  tone(180, 0.1, 0.22 * k, "sine", { slideTo: 90 });
  noise(0.05, 0.3 * k, { from: 2600, q: 1.2 });
  const partials: [number, number, number][] = [[2637, 0.1, 0.45], [3520, 0.07, 0.36], [5274, 0.045, 0.26], [7040, 0.025, 0.18]];
  partials.forEach(([f, v, d]) => tone(f * (0.97 + 0.06 * k), d * (0.5 + k * 0.7), v * k, "sine", { attack: 0.002 }));
}

/** The coin has stopped: one soft metallic ring that fades out. */
export function coinRing() {
  tone(3136, 0.9, 0.035, "sine", { attack: 0.004 });
  tone(4699, 0.6, 0.02, "sine", { attack: 0.004 });
  later(120, () => tone(3136, 0.5, 0.014, "sine"));
  noise(0.06, 0.1, { from: 2200, q: 1.5 });
}

/** Low rising hum under the spinning coin. `speed` is 0..1. */
export function coinHum(speed: number) {
  const s = Math.max(0, Math.min(1, speed));
  tone(110 + s * 420, 0.16, 0.012 + s * 0.03, "sine", { slideTo: 120 + s * 520 });
  if (s > 0.5) tone(220 + s * 840, 0.12, 0.012 * s, "triangle");
}

/** The bright white flash at the top of the spin: a fast upward sweep and a burst of air. */
export function coinFlash() {
  unlockAudio();
  const play = () => {
    tone(500, 0.3, 0.09, "sawtooth", { slideTo: 3200 });
    tone(1000, 0.35, 0.06, "sine", { slideTo: 5200 });
    noise(0.4, 0.2, { from: 900, to: 9000, type: "highpass", q: 0.6 });
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** The result is decided: a soft thud with a bright purple shimmer on top. */
export function coinPulse() {
  unlockAudio();
  const play = () => {
    tone(150, 0.3, 0.2, "sine", { slideTo: 60 });
    noise(0.06, 0.25, { from: 2400, q: 1.2 });
    [784, 1175, 1568, 2349].forEach((f, i) => later(i * 60, () => tone(f, 0.55 - i * 0.06, 0.05, "sine")));
    later(60, () => coinRing());
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** The energy ring charging before the throw: a hum that climbs with `charge` (0..1). */
export function coinCharge(charge: number) {
  const c = Math.max(0, Math.min(1, charge));
  tone(90 + c * 380, 0.2, 0.02 + c * 0.04, "sine", { slideTo: 110 + c * 460 });
  tone(180 + c * 760, 0.16, 0.008 + c * 0.02, "triangle");
  if (c > 0.6) noise(0.06, 0.03 * c, { from: 3000 + c * 3000, type: "highpass", q: 0.6 });
}

/** Air rushing past the coin on the way up and down. `lift` is 1 at the throw and fades as it slows. */
export function coinWhoosh(strength: number) {
  const s = Math.max(0, Math.min(1, strength));
  noise(0.14, 0.05 + 0.06 * s, { from: 700 + s * 1500, to: 2400 + s * 2600, q: 0.8 });
}

/** The coin rattling flat on the table: a tiny bright tick. `k` is 1 for the first tick and fades. */
export function coinRattle(k: number) {
  const s = Math.max(0.1, Math.min(1, k));
  tone(3300 + s * 600, 0.07 * (0.5 + s), 0.05 * s, "sine", { attack: 0.002 });
  noise(0.025, 0.12 * s, { from: 3600, q: 1.5 });
}

/* ---------- rock paper scissors ---------- */

/** One fist pump: a low thump with a short air swish. `beat` is 0, 1, 2 and each is a little higher. */
export function rpsShake(beat: number) {
  unlockAudio();
  const play = () => {
    tone(150 + beat * 38, 0.16, 0.16, "sine", { slideTo: 70 + beat * 14 });
    tone(420 + beat * 90, 0.06, 0.05, "triangle");
    noise(0.12, 0.08, { from: 900 + beat * 500, to: 3200, q: 0.8 });
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** The hands snap open to their moves: a crack and a bright whoosh. */
export function rpsReveal() {
  unlockAudio();
  const play = () => {
    noise(0.09, 0.2, { from: 2600, type: "highpass", q: 0.6 });
    tone(220, 0.22, 0.14, "square", { slideTo: 110 });
    tone(880, 0.25, 0.06, "sine", { slideTo: 1760 });
    noise(0.35, 0.09, { from: 500, to: 5200, q: 0.7 });
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** A tied round: two matching soft clinks, then a low hum. */
export function rpsTie() {
  unlockAudio();
  const play = () => {
    tone(660, 0.22, 0.08, "triangle");
    later(130, () => tone(660, 0.22, 0.08, "triangle"));
    later(300, () => tone(330, 0.4, 0.07, "sine"));
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** Won the round: a quick rising two-note chirp. */
export function rpsPoint(won: boolean) {
  unlockAudio();
  const play = () => {
    if (won) {
      tone(660, 0.14, 0.09, "triangle");
      later(110, () => tone(990, 0.28, 0.09, "triangle"));
    } else {
      tone(330, 0.16, 0.09, "triangle");
      later(110, () => tone(220, 0.32, 0.09, "sawtooth", { slideTo: 150 }));
    }
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}

/** A move is locked in: a short latch click. */
export function rpsLock() {
  unlockAudio();
  const play = () => {
    tone(520, 0.05, 0.08, "square");
    later(60, () => tone(780, 0.09, 0.07, "triangle"));
  };
  if (ctx?.state === "running") play();
  else if (ctx) void ctx.resume().then(play);
}
