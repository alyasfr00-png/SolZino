import { api } from "@/lib/api-client";
import { getPayBet } from "@/lib/pay-bet";
import { armedTipCover, setSession } from "@/lib/session";

const L = 1e9;

/** Pays a coinflip stake (armed tip voucher first, wallet for the rest), then refreshes balances and vouchers. */
export async function payCoinflip(sol: number, body: Record<string, unknown>): Promise<unknown> {
  const target = { path: "/api/coinflip", body };
  const pay = getPayBet();
  let out: unknown;
  try {
    if (pay) out = await pay(sol, target);
    else out = await api("/api/coinflip", { method: "POST", body: { ...body, sol, noticeId: armedTipCover(Math.round(sol * L)).noticeId } });
  } finally {
    void api<{ me?: { balance: number; tipBalance: number; notices: never[] } | null }>("/api/state")
      .then((s) => s.me && setSession({ balance: s.me.balance / L, tipLamports: s.me.tipBalance, notices: s.me.notices }))
      .catch(() => {});
  }
  setSession({ armedTip: null });
  return out;
}
