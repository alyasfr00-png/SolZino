import type { Seat } from "./game";
import type { Proof } from "./fair";

export type { Proof };

export type Spin = { seq: string[]; seats: Seat[]; winnerId: string; ms: number };

export type ProfileStats = {
  pid: string;
  name: string;
  hue: number;
  bot: boolean;
  self: boolean;
  wagered: number;
  won: number;
  pnl: number;
  rounds: number;
  wins: number;
  balance: number | null;
  tipBalance: number | null;
  playthrough: number | null;
  pfp: string | null;
  /** Net result of each settled round (lamports) with settle time (ms), oldest → newest */
  history: { at: number; d: number }[];
  /** Same for settled Blackjack matches */
  bjHistory?: { at: number; d: number }[];
  cfHistory?: { at: number; d: number }[];
  rpsHistory?: { at: number; d: number }[];
};

export type RoundStatus = "open" | "countdown" | "locked" | "settled" | "void";

export type PublicBet = { pid: string; name: string; hue: number; lamports: number; at: number; pfp?: string | null };

export type WinInfo = {
  pid: string;
  name: string;
  hue: number;
  payout: number;
  fee: number;
  pot: number;
  chance: number;
  round: number;
  at: number;
  pfp?: string | null;
};

/** Public chat line returned to every client. */
export type Notice = {
  id: number;
  kind: "tip";
  fromName: string;
  lamports: number;
  played: number;
  at: number;
  seen: boolean;
};

export type ChatLine = {
  id: number;
  pid: string;
  name: string;
  hue: number;
  text: string;
  at: number;
  replyTo?: number | null;
  replyName?: string | null;
  replyText?: string | null;
  pfp?: string | null;
  /** "owner" for the site owner's messages. */
  role?: "owner" | null;
  /** Wager level badge. */
  level?: number;
  levelName?: string;
};

/** The message the owner pinned to the top of chat. */
export type ChatPin = { id: number; pid: string; name: string; text: string; at: number; role?: "owner" | null };

export type ServerState = {
  now: number;
  config: {
    network: string;
    minBet: number;
    maxBet: number;
    maxWithdraw: number;
    feeBps: number;
    roundMs: number;
    showMs: number;
    house: string | null;
    demoBots: boolean;
    devCredit: boolean;
  };
  round: {
    id: number;
    status: RoundStatus;
    seedHash: string;
    endsAt: number | null;
    targetSlot: number | null;
    settledAt: number | null;
    total: number;
    bets: PublicBet[];
  };
  result: {
    winnerPid: string;
    winnerName: string;
    winnerHue: number;
    /** Full pot at settle (lamports) */
    total: number;
    /** House cut = 10% of pot (lamports) */
    fee: number;
    /** Winner receives this = pot - fee (lamports) */
    payout: number;
    winnerLamports: number;
    /** ledger = in-app balance only; sent = on-chain tx done; failed = chain send failed */
    payoutStatus: "ledger" | "sent" | "failed" | "pending" | "submitted" | null;
    payoutSig: string | null;
  } | null;
  proof: Proof | null;
  maintenance: boolean;
  chatPin: ChatPin | null;
  lastWin: WinInfo | null;
  luckiest: WinInfo | null;
  me: { pid: string; name: string; hue: number; balance: number; tipBalance: number; playthrough: number; depositCode: string; wallet: string | null; needsUsername: boolean; pfp: string | null; isOwner: boolean; notices: Notice[] } | null;
  /** Recent live chat messages (newest last). */
  chat: ChatLine[];
};
