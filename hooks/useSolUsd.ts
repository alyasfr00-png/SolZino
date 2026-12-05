"use client";

import { useEffect, useState } from "react";

/** Live SOL price in USD, from the same endpoint the header uses. */
export function useSolUsd() {
  const [usd, setUsd] = useState<number | null>(null);
  useEffect(() => {
    let stop = false;
    fetch("/api/sol-price")
      .then((r) => r.json())
      .then((b: { usd?: number }) => { if (!stop && typeof b.usd === "number" && b.usd > 0) setUsd(b.usd); })
      .catch(() => {});
    return () => { stop = true; };
  }, []);
  return usd;
}
