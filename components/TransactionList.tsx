"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ResultCard } from "@/components/ResultCard";
import { api } from "@/lib/api-client";
import { NETWORK } from "@/lib/solana";

type Card = {
  kind: "win" | "loss"; round: number; name: string; hue: number; pid: string; pfp: string | null;
  wager: number; payout: number; pot: number; chance: number;
};
type Item = {
  id: string; kind: string; label: string; lamports: number; at: number;
  status: "done" | "pending" | "failed"; sig: string | null; round: number | null; card: Card | null;
};

const sol = (lamports: number) => `${lamports >= 0 ? "+" : "\u2212"}${(Math.abs(lamports) / 1e9).toFixed(4)} SOL`;

export function TransactionList() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [card, setCard] = useState<Card | null>(null);

  useEffect(() => {
    let stop = false;
    api<{ items: Item[] }>("/api/transactions")
      .then((r) => !stop && setItems(r.items))
      .catch((e) => !stop && setErr(e instanceof Error ? e.message : "Could not load transactions."));
    return () => { stop = true; };
  }, []);

  const cluster = NETWORK === "mainnet-beta" ? "" : `?cluster=${NETWORK}`;

  return (
    <section className="tx-list">
      {err && <p className="err">{err}</p>}
      {!err && items == null && <p className="small">Loading...</p>}
      {items && items.length === 0 && <p className="small">No transactions yet.</p>}
      {items && items.length > 0 && (
        <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, maxHeight: 420, overflowY: "auto" }}>
          {items.map((t) => (
            <li key={t.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderTop: "1px solid rgba(255,255,255,.08)", fontSize: 13 }}>
              <span>
                {t.label}
                {t.card && (
                  <> · <button type="button" onClick={() => setCard(t.card)} style={{ background: "none", border: 0, padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", font: "inherit" }}>
                    View PnL
                  </button></>
                )}
                {t.status !== "done" && <em style={{ opacity: 0.7 }}> ({t.status})</em>}
                <br />
                <span className="small" style={{ opacity: 0.7 }}>
                  {new Date(t.at).toLocaleString()}
                  {t.sig && <> · <a href={`https://explorer.solana.com/tx/${t.sig}${cluster}`} target="_blank" rel="noreferrer">tx</a></>}
                </span>
              </span>
              <strong style={{ color: t.status === "failed" ? "inherit" : t.lamports >= 0 ? "#7dcea0" : "#e57373", whiteSpace: "nowrap", textDecoration: t.status === "failed" ? "line-through" : "none" }}>
                {sol(t.lamports)}
              </strong>
            </li>
          ))}
        </ul>
      )}
      {card && typeof document !== "undefined" && createPortal(
        <ResultCard {...card} winnerName={card.name} onClose={() => setCard(null)} />,
        document.body,
      )}
    </section>
  );
}
