/** Shared by the server and the browser: Rock Paper Scissors rules and the commit check. */
export type Move = "rock" | "paper" | "scissors";
export type Seat = "A" | "B";
export const MOVES: Move[] = ["rock", "paper", "scissors"];
export const validMove = (m: unknown): m is Move => m === "rock" || m === "paper" || m === "scissors";
const BEATS: Record<Move, Move> = { rock: "scissors", scissors: "paper", paper: "rock" };
/** Who wins a round: the seat that wins, or null for a tie. */
export const roundWinner = (a: Move, b: Move): Seat | null => (a === b ? null : BEATS[a] === b ? "A" : "B");

/** Timings shared with the server so the animation and the payout stay in step. */
export const PICK_MS = 15_000;
export const SHAKE_MS = 3000;   // three fist pumps, one per second: 3, 2, 1, then the reveal
export const LEAD_MS = 1200;    // a result is stamped this far ahead, so every screen has it before the shake starts
export const READY_MS = 3000;   // the "get ready" count before round 1 opens
export const REVEAL_MS = 4400;  // shake, snap to the moves, hold on the result
export const WINS_NEEDED = 2;
export const MAX_TIES = 3;

export type RoundProof = { n: number; a: Move; b: Move; aSalt: string; bSalt: string; aHash: string; bHash: string };

async function sha(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, "0")).join("");
}
/** Every move was locked in as SHA-256("move:salt") before the round opened for reveal. */
export async function verifyRounds(rounds: RoundProof[]) {
  const out: boolean[] = [];
  for (const r of rounds) out.push((await sha(`${r.a}:${r.aSalt}`)) === r.aHash && (await sha(`${r.b}:${r.bSalt}`)) === r.bHash);
  return out;
}
