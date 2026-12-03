/** Client bridge: PrivyAccount registers the wallet transfer used to tip a player. */
let payTipFn: ((pid: string, sol: number) => Promise<void>) | null = null;

export function setPayTip(fn: ((pid: string, sol: number) => Promise<void>) | null) {
  payTipFn = fn;
}

export function getPayTip() {
  return payTipFn;
}
