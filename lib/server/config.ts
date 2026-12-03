export const LAMPORTS = 1_000_000_000;
export const NETWORK = process.env.NEXT_PUBLIC_SOLANA_NETWORK || "mainnet-beta";
export const IS_MAINNET = NETWORK === "mainnet-beta";

export const ROUND_MS = 50_000; // betting window once two players are in
export const SHOW_MS = 12_800; // hash beat + spin, then the winner stays up about two seconds
export const FEE_BPS = 1000; // 10% house fee
// Chosen the moment the 50s timer hits 0, so a bet at 5 seconds left still counts.
export const HASH_LEAD = 2;

export const MIN_BET = 1_000_000; // 0.001 SOL
export const MAX_BET = Math.round(Number(process.env.MAX_BET_SOL ?? 100) * LAMPORTS);
export const MIN_WITHDRAW = 10_000_000;
export const MAX_WITHDRAW = Math.round(Number(process.env.MAX_WITHDRAW_SOL ?? 5) * LAMPORTS);

// Play-money helpers only ever run on test networks.
export const DEMO_BOTS = !IS_MAINNET && process.env.DEMO_BOTS !== "0";
export const DEV_CREDIT = !IS_MAINNET && process.env.DEV_CREDIT !== "0";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Real-money mode has to be switched on on purpose. */
export function assertEnabled() {
  if (IS_MAINNET && process.env.ALLOW_MAINNET !== "yes") {
    throw new ApiError("Mainnet play is switched off on this server.", 403);
  }
}
