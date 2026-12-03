"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The wallet balance is polled on its own clock. While a round is spinning,
 * freeze the number the player already sees and release it only after the
 * winning tile has finished landing.
 */
let holding = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function isHoldingBalance() {
  return holding;
}

export function holdBalance() {
  if (holding) return;
  holding = true;
  emit();
}

export function releaseBalance() {
  if (!holding) return;
  holding = false;
  emit();
}

export function subscribeBalanceHold(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The SOL figure to render. While held, this stays on the value from the moment the hold began. */
export function useHeldSol(sol: number | null) {
  const [, setEpoch] = useState(0);
  const frozen = useRef<number | null>(null);
  const wasHolding = useRef(false);
  useEffect(() => subscribeBalanceHold(() => setEpoch((n) => n + 1)), []);
  if (!holding) {
    frozen.current = null;
    wasHolding.current = false;
    return sol;
  }
  if (!wasHolding.current) {
    wasHolding.current = true;
    frozen.current = sol;
  }
  return frozen.current;
}
