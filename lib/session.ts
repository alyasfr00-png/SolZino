import { useSyncExternalStore } from "react";
import type { Notice } from "./types";

export type ArmedTip = { id: number; lamports: number };

export type Session = {
  pid: string | null;
  balance: number | null; // game balance in SOL
  walletSol: number | null; // on-chain wallet balance in SOL
  tipLamports: number;
  notices: Notice[];
  armedTip: ArmedTip | null;
  depositCode: string | null;
  house: string | null;
  network: string;
  devCredit: boolean;
  minBet: number;
  maxWithdraw: number;
};

let state: Session = { pid: null, balance: null, walletSol: null, tipLamports: 0, notices: [], armedTip: null, depositCode: null, house: null, network: "devnet", devCredit: false, minBet: 0.01, maxWithdraw: 5 };
const subs = new Set<() => void>();

export const getSession = () => state;
export function setSession(patch: Partial<Session>) {
  state = { ...state, ...patch };
  subs.forEach((fn) => fn());
}
export function resetSession() {
  setSession({ pid: null, balance: null, tipLamports: 0, notices: [], armedTip: null, depositCode: null });
}

/** How much of this bet the armed voucher covers. Zero unless they tapped that voucher. */
export function armedTipCover(betLamports: number) {
  const armed = state.armedTip;
  if (!armed) return { cover: 0, noticeId: null as number | null };
  const cover = Math.min(armed.lamports, state.tipLamports, Math.max(0, betLamports));
  return { cover, noticeId: cover > 0 ? armed.id : null };
}
const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => void subs.delete(fn);
};
export const useSession = () => useSyncExternalStore(subscribe, getSession, getSession);
