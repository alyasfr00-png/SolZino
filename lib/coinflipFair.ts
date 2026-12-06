// Coinflip provably fair result. Pure functions, Web Crypto only, so the server (to flip)
// and the browser (to verify) run exactly the same code.
import { hmacSha256Hex, sha256Hex } from "./fair";

export type Side = "heads" | "tails";
export type CoinSeat = "A" | "B";

export const otherSide = (s: Side): Side => (s === "heads" ? "tails" : "heads");

/**
 * digest = HMAC-SHA256(key = serverSeed, message = "<creatorSeed>:<joinerSeed>:<matchId>")
 * The first 32 bits of the digest, read as an integer, decide the flip: even = heads, odd = tails.
 * 2^32 is even, so both sides are exactly 50%.
 */
export async function flipCoin(serverSeed: string, creatorSeed: string, joinerSeed: string, matchId: number) {
  const digest = await hmacSha256Hex(serverSeed, `${creatorSeed}:${joinerSeed}:${matchId}`);
  const n = parseInt(digest.slice(0, 8), 16);
  return { digest, number: n, result: (n % 2 === 0 ? "heads" : "tails") as Side };
}

export type CoinflipProof = {
  matchId: number;
  serverSeed: string;
  seedHash: string;
  creatorSeed: string;
  joinerSeed: string;
  creatorSide: Side;
  digest: string;
  result: Side;
};

export async function verifyCoinflip(p: CoinflipProof) {
  const commitMatches = (await sha256Hex(p.serverSeed)) === p.seedHash;
  const r = await flipCoin(p.serverSeed, p.creatorSeed, p.joinerSeed, p.matchId);
  return { commitMatches, digestMatches: r.digest === p.digest, resultMatches: r.result === p.result, outcome: r };
}
