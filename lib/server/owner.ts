import { failedPayouts as bjFailed } from "./blackjack";
import { failedPayouts as cfFailed } from "./coinflip";
import { failedPayouts as rpsFailed } from "./rps";
import { listChatBans, listChatMutes, payoutIssues } from "./engine";

export type PayoutProblem = {
  game: "jackpot" | "blackjack" | "coinflip" | "rps";
  label: string;
  player: string;
  lamports: number;
  status: string;
  error: string | null;
};

/** Every payout that has not reached the player, across all three games. Failed ones come first. */
export function payoutProblems(): PayoutProblem[] {
  const jackpot = payoutIssues().map((p): PayoutProblem => ({
    game: "jackpot", label: `Jackpot round ${p.id}`, player: p.winner ?? "unknown", lamports: p.payout, status: p.status, error: p.error,
  }));
  const others = [...bjFailed(), ...cfFailed(), ...rpsFailed()].map((p): PayoutProblem => ({
    game: p.game, label: p.label, player: p.player, lamports: p.lamports, status: p.status, error: null,
  }));
  return [...jackpot, ...others].sort((a, b) => Number(b.status === "failed") - Number(a.status === "failed"));
}

export function ownerOverview() {
  return { payouts: payoutProblems(), mutes: listChatMutes(), bans: listChatBans() };
}
