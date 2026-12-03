/** Client bridge: PrivyAccount registers the real pay-from-wallet bet function. */
let payBetFn: ((sol: number) => Promise<void>) | null = null;

export function setPayBet(fn: ((sol: number) => Promise<void>) | null) {
  payBetFn = fn;
}

export function getPayBet() {
  return payBetFn;
}
