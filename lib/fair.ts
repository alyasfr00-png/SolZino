// Provably fair draw. Pure functions, shared by the server (to draw) and the browser (to verify).
// Uses Web Crypto only, so the exact same code runs in Node and in the browser.

const enc = new TextEncoder();
const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

export async function sha256Hex(text: string) {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

export async function hmacSha256Hex(key: string, message: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", k, enc.encode(message)));
}

export type FairBet = { pid: string; lamports: number };

export type Proof = {
  roundId: number;
  seed: string;
  seedHash: string;
  blockhash: string;
  drawSlot: number;
  bets: FairBet[];
  winnerPid: string;
  ticket: number;
  digest: string;
  total: number;
};

export type Outcome = { digest: string; ticket: number; total: number; winnerPid: string };

/**
 * digest = HMAC-SHA256(key = serverSeed, message = "<blockhash>:<roundId>")
 * ticket = first 64 bits of digest, modulo the total lamports in the pot
 * Every lamport in the pot is a ticket; bets own consecutive ranges in the order they were placed.
 */
export async function computeOutcome(
  seed: string,
  blockhash: string,
  roundId: number,
  bets: FairBet[],
): Promise<Outcome> {
  const total = bets.reduce((sum, b) => sum + b.lamports, 0);
  if (total <= 0 || bets.length === 0) throw new Error("Cannot draw an empty pot.");
  const digest = await hmacSha256Hex(seed, `${blockhash}:${roundId}`);
  const ticket = Number(BigInt(`0x${digest.slice(0, 16)}`) % BigInt(total));
  let acc = 0;
  let winner = bets[bets.length - 1];
  for (const bet of bets) {
    acc += bet.lamports;
    if (ticket < acc) {
      winner = bet;
      break;
    }
  }
  return { digest, ticket, total, winnerPid: winner.pid };
}

export async function verifyProof(p: Proof) {
  const commitMatches = (await sha256Hex(p.seed)) === p.seedHash;
  const outcome = await computeOutcome(p.seed, p.blockhash, p.roundId, p.bets);
  return {
    commitMatches,
    digestMatches: outcome.digest === p.digest,
    ticketMatches: outcome.ticket === p.ticket,
    winnerMatches: outcome.winnerPid === p.winnerPid,
    outcome,
  };
}
