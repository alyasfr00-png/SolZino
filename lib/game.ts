export const ROUND_MS = 50_000;
/** How long "Block hashed" sits on the reel before the wheel starts moving. */
export const HASH_BEAT_MS = 1_600;
export const HOUSE_FEE = 0.1;
export const MIN_BET = 0.001;
export const MAX_BET = 100;
export const SOL_USD = 71.26;

export type Phase = "betting" | "mining" | "hashed" | "drawing" | "reveal";

export type Seat = {
  id: string;
  name: string;
  hue: number;
  wager: number;
  you?: boolean;
  pfp?: string | null;
};

export type Profile = {
  id: string;
  name: string;
  hue: number;
  address: string;
};

export type Win = {
  pid?: string;
  name: string;
  hue: number;
  you?: boolean;
  payout: number;
  fee: number;
  pot: number;
  chance: number;
  round: number;
  at: number;
  pfp?: string | null;
};

export type ChatMessage = {
  id: string;
  name: string;
  hue?: number;
  text: string;
  kind: "talk" | "system";
  you?: boolean;
  at: number;
  pid?: string;
  pfp?: string | null;
  role?: "owner" | null;
  level?: number;
  levelName?: string;
  /** Server chat row id, for moderation. */
  rowId?: number;
  replyTo?: string | null;
  replyName?: string | null;
  replyText?: string | null;
};

export type BotBet = {
  id: string;
  name: string;
  hue: number;
  amount: number;
  delay: number;
  line?: string;
};

export const REGULARS = [
  { id: "mara", name: "Mara", hue: 16 },
  { id: "kite", name: "Kite", hue: 158 },
  { id: "nox", name: "Nox", hue: 222 },
  { id: "vela", name: "Vela", hue: 336 },
  { id: "jun", name: "Jun", hue: 46 },
  { id: "orin", name: "Orin", hue: 198 },
] as const;

const BET_SIZES = [0.05, 0.1, 0.1, 0.25, 0.25, 0.5, 0.5, 1, 1.25];

const LINES = [
  "pot's moving",
  "gl table",
  "clock's loud",
  "one more ticket",
  "I'm in",
  "this one's heavy",
  "fifty seconds goes quick",
];

export const OPENING_CHAT: ChatMessage[] = [
  {
    id: "open-1",
    kind: "system",
    name: "Solzino",
    text: "Rounds last 50 seconds. One player takes the pot.",
    at: 0,
  },
  {
    id: "open-2",
    kind: "system",
    name: "Solzino",
    text: "Your chance is your SOL divided by the pot. The house keeps 10% of a win.",
    at: 0,
  },
];

export function roundSol(n: number) {
  return Math.round(n * 1000) / 1000;
}

export function potOf(seats: Seat[]) {
  return roundSol(seats.reduce((sum, seat) => sum + seat.wager, 0));
}

export function chanceOf(wager: number, pot: number) {
  if (pot <= 0 || wager <= 0) return 0;
  return wager / pot;
}

export function splitPot(pot: number) {
  const fee = roundSol(pot * HOUSE_FEE);
  const payout = roundSol(pot - fee);
  return { fee, payout };
}

export function randomUnit() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 4294967296;
}

export function pickWeighted(seats: Seat[], roll: number) {
  const pot = seats.reduce((sum, seat) => sum + seat.wager, 0);
  let cursor = roll * pot;
  for (const seat of seats) {
    cursor -= seat.wager;
    if (cursor <= 0) return seat;
  }
  return seats[seats.length - 1];
}

export const SPIN_MS = 9_800;
/** Winner tile settle. The result and the balance wait until this finishes. */
export const LAND_MS = 700;
export const SPIN_CARDS = 36;
export const WIN_INDEX = SPIN_CARDS - 8;

function rng(seed: number) {
  let state = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * The reel is only a visual: the server already picked the winner. Cards are filled in proportion to each
 * player's bet (seeded by the round, so every screen draws the same reel) and the winner sits at WIN_INDEX.
 */
export function buildSpin(seats: Seat[], winnerId: string, seed: number) {
  const rand = rng(seed);
  const total = seats.reduce((sum, seat) => sum + seat.wager, 0) || 1;
  const pick = () => {
    let r = rand() * total;
    for (const seat of seats) {
      r -= seat.wager;
      if (r <= 0) return seat.id;
    }
    return seats[seats.length - 1].id;
  };
  const seq: string[] = [];
  for (let i = 0; i < SPIN_CARDS; i += 1) seq.push(pick());
  seq[WIN_INDEX] = winnerId;
  return seq;
}

export const signedSol = (n: number) => `${n >= 0 ? "+" : "\u2212"}${Math.abs(n).toFixed(3)}`;

export function planBotBets(): BotBet[] {
  const pool = [...REGULARS];
  const count = 3 + Math.floor(randomUnit() * 2);
  const bets: BotBet[] = [];

  for (let i = 0; i < count && pool.length > 0; i += 1) {
    const index = Math.floor(randomUnit() * pool.length);
    const [regular] = pool.splice(index, 1);
    bets.push({
      id: regular.id,
      name: regular.name,
      hue: regular.hue,
      amount: BET_SIZES[Math.floor(randomUnit() * BET_SIZES.length)],
      delay: 700 + Math.floor(randomUnit() * 30000),
      line: randomUnit() < 0.55 ? LINES[Math.floor(randomUnit() * LINES.length)] : undefined,
    });
  }

  if (bets.length > 0 && randomUnit() < 0.65) {
    const again = bets[Math.floor(randomUnit() * bets.length)];
    bets.push({
      id: again.id,
      name: again.name,
      hue: again.hue,
      amount: BET_SIZES[Math.floor(randomUnit() * BET_SIZES.length)],
      delay: 4000 + Math.floor(randomUnit() * 28000),
    });
  }

  return bets.sort((a, b) => a.delay - b.delay);
}

export function addWager(seats: Seat[], ticket: Seat, amount: number) {
  const nextAmount = roundSol(amount);
  const existing = seats.find((seat) => seat.id === ticket.id);
  if (!existing) return [...seats, { ...ticket, wager: nextAmount }];
  return seats.map((seat) =>
    seat.id === ticket.id
      ? {
          ...seat,
          name: ticket.name,
          hue: ticket.hue,
          you: ticket.you ?? seat.you,
          wager: roundSol(seat.wager + nextAmount),
        }
      : seat,
  );
}

export function formatSol(n: number) {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

export function formatUsd(sol: number) {
  return (sol * SOL_USD).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

export function formatChance(n: number) {
  return `${(n * 100).toFixed(2)}%`;
}

export function formatClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function padRound(n: number) {
  return String(n).padStart(5, "0");
}

export function dayKey(ts: number) {
  const date = new Date(ts);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function shortAddress() {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return `${out.slice(0, 4)}…${out.slice(-4)}`;
}

export function uid(prefix: string) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function considerLuck(current: Win | null, next: Win) {
  if (!current || dayKey(current.at) !== dayKey(next.at)) return next;
  if (next.chance < current.chance) return next;
  return current;
}

export function sortedSeats(seats: Seat[]) {
  return [...seats].sort((a, b) => b.wager - a.wager || a.name.localeCompare(b.name));
}
