// Blackjack provably fair shuffle + hand maths. Pure functions, Web Crypto only, so the server
// (to deal) and the browser (to verify) run exactly the same code.
import { hmacSha256Hex, sha256Hex } from "./fair";

export type Card = { r: string; s: "S" | "H" | "D" | "C" };
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUITS = ["S", "H", "D", "C"] as const;

export const cardFromIndex = (i: number): Card => ({ r: RANKS[i % 13], s: SUITS[Math.floor(i / 13)] });

/**
 * Deck order: Fisher-Yates over 52 cards (index = suit*13 + rank).
 * Random stream: HMAC-SHA256(key = serverSeed, message = "<clientSeed>:<nonce>:<counter>"),
 * read as 32-bit big-endian integers (8 per digest). Each pick in [0, i] uses rejection
 * sampling, so there is no modulo bias.
 */
export async function shuffleDeck(serverSeed: string, clientSeed: string, nonce: number): Promise<Card[]> {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  let counter = 0;
  let words: number[] = [];
  const next32 = async () => {
    if (words.length === 0) {
      const hex = await hmacSha256Hex(serverSeed, `${clientSeed}:${nonce}:${counter++}`);
      for (let k = 0; k < 8; k++) words.push(parseInt(hex.slice(k * 8, k * 8 + 8), 16));
      words = words.reverse();
    }
    return words.pop()!;
  };
  for (let i = 51; i > 0; i--) {
    const range = i + 1;
    const limit = Math.floor(0x100000000 / range) * range;
    let v = await next32();
    while (v >= limit) v = await next32();
    const j = v % range;
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.map(cardFromIndex);
}

const pts = (c: Card) => (c.r === "A" ? 11 : ["J", "Q", "K"].includes(c.r) ? 10 : Number(c.r));

/** Best total, counting aces as 11 while that does not bust. */
export function handValue(cards: Card[]) {
  let total = cards.reduce((s, c) => s + pts(c), 0);
  let aces = cards.filter((c) => c.r === "A").length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 && total <= 21, bust: total > 21 };
}

export const isNatural = (cards: Card[]) => cards.length === 2 && handValue(cards).total === 21;

/** Rank of a finished hand: bust 0, normal totals 1-21, natural blackjack 22. */
export const handScore = (cards: Card[]) => {
  const v = handValue(cards);
  return v.bust ? 0 : isNatural(cards) ? 22 : v.total;
};


export type Seat = "A" | "B";

export type BlackjackProof = {
  matchId: number;
  serverSeed: string;
  seedHash: string;
  creatorSeed: string;
  joinerSeed: string;
  /** Who took each hit, in the order the hits happened. Hit n takes deck card 4 + n. */
  hits: Seat[];
  handA: Card[];
  handB: Card[];
};

export const combinedClientSeed = (creatorSeed: string, joinerSeed: string) => `${creatorSeed}:${joinerSeed}`;

/** Deals both hands from the deck order the seeds produce. Used by the server and by the verifier. */
export function dealFromDeck(deck: Card[], hits: Seat[]) {
  const a = [deck[0], deck[2]];
  const b = [deck[1], deck[3]];
  hits.forEach((seat, n) => (seat === "A" ? a : b).push(deck[4 + n]));
  return { a, b };
}

export async function verifyBlackjack(p: BlackjackProof) {
  const commitMatches = (await sha256Hex(p.serverSeed)) === p.seedHash;
  const deck = await shuffleDeck(p.serverSeed, combinedClientSeed(p.creatorSeed, p.joinerSeed), p.matchId);
  const { a, b } = dealFromDeck(deck, p.hits);
  const same = (x: Card[], y: Card[]) => x.length === y.length && x.every((c, i) => c.r === y[i].r && c.s === y[i].s);
  return { commitMatches, handsMatch: same(a, p.handA) && same(b, p.handB) };
}
