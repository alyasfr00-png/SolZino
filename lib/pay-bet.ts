/** Client bridge: PrivyAccount registers the real pay-from-wallet bet function. */
export type PayTarget = { path: string; body: Record<string, unknown> };
/** Pays `sol` from the wallet, then registers it with `target` (default: the jackpot bet endpoint). */
let payBetFn: ((sol: number, target?: PayTarget) => Promise<unknown>) | null = null;

export function setPayBet(fn: ((sol: number, target?: PayTarget) => Promise<unknown>) | null) {
  payBetFn = fn;
}

export function getPayBet() {
  return payBetFn;
}
