"use client";

import { RpsHand } from "@/components/RpsHand";
import type { Move } from "@/lib/rpsFair";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ResultCard } from "@/components/ResultCard";
import { api } from "@/lib/api-client";
import { CoinChip } from "@/components/Coin";
import { NETWORK } from "@/lib/solana";

type Card = {
  kind: "win" | "loss"; round: number; name: string; hue: number; pid: string; pfp: string | null;
  wager: number; payout: number; pot: number; chance: number;
};
type Item = {
  id: string; kind: string; game: "jackpot" | "blackjack" | "coinflip" | "rps" | null; label: string; lamports: number; at: number;
  status: "done" | "pending" | "failed"; sig: string | null; round: number | null; card: Card | null; detail?: Detail | null;
};
type MiniCard = { r: string; s: string };
type Detail =
  | { type: "cf"; match: number; side: "heads" | "tails"; result: "heads" | "tails"; won: boolean; opponent: string | null }
  | { type: "rps"; match: number; rounds: { me: string; them: string; won: boolean | null }[]; won: boolean | null; opponent: string | null }
  | { type: "bj"; match: number; mine: MiniCard[]; theirs: MiniCard[]; myTotal: number; theirTotal: number; outcome: "win" | "loss" | "push"; opponent: string | null };

const GLYPH: Record<string, string> = { S: "\u2660", H: "\u2665", D: "\u2666", C: "\u2663" };
function Hand({ cards }: { cards: MiniCard[] }) {
  return (
    <span className="tx-hand">
      {cards.map((c, i) => (
        <i key={i} className={`tx-card${c.s === "H" || c.s === "D" ? " red" : ""}`}><b>{c.r}</b>{GLYPH[c.s]}</i>
      ))}
    </span>
  );
}
function DetailView({ d }: { d: Detail }) {
  if (d.type === "cf") {
    return (
      <span className={`tx-detail ${d.won ? "won" : "lost"}`}>
        <CoinChip side={d.result} size={26} />
        <span>Landed <b>{d.result === "heads" ? "Heads" : "Tails"}</b>. You picked {d.side === "heads" ? "Heads" : "Tails"} and {d.won ? "won" : "lost"}{d.opponent ? ` vs ${d.opponent}` : ""}.</span>
      </span>
    );
  }
  if (d.type === "rps") {
    return (
      <span className={`tx-detail ${d.won == null ? "" : d.won ? "won" : "lost"}`}>
        <span>
          <span className="tx-rps">
            {d.rounds.map((r, i) => (
              <span key={i} className="tx-rround">
                <RpsHand move={r.me as Move} tone="A" size={20} /><i>vs</i><RpsHand move={r.them as Move} tone="B" size={20} />
              </span>
            ))}
          </span>
          {d.won == null ? "Drawn, stakes returned" : d.won ? "Won" : "Lost"}{d.opponent ? ` vs ${d.opponent}` : ""}.
        </span>
      </span>
    );
  }
  const word = d.outcome === "win" ? "Won" : d.outcome === "push" ? "Push" : "Lost";
  return (
    <span className={`tx-detail bj ${d.outcome}`}>
      <span className="tx-hrow"><small>You {d.myTotal}</small><Hand cards={d.mine} /></span>
      <span className="tx-hrow"><small>{d.opponent ?? "Opponent"} {d.theirTotal}</small><Hand cards={d.theirs} /></span>
      <em>{word}</em>
    </span>
  );
}

const sol = (lamports: number) => `${lamports >= 0 ? "+" : "\u2212"}${(Math.abs(lamports) / 1e9).toFixed(4)} SOL`;

export function TransactionList() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [tab, setTab] = useState<"all" | "jackpot" | "blackjack" | "coinflip" | "rps">("all");

  useEffect(() => {
    let stop = false;
    api<{ items: Item[] }>("/api/transactions")
      .then((r) => !stop && setItems(r.items))
      .catch((e) => !stop && setErr(e instanceof Error ? e.message : "Could not load transactions."));
    return () => { stop = true; };
  }, []);

  const shown = items ? items.filter((t) => tab === "all" || t.game === tab) : null;
  const cluster = NETWORK === "mainnet-beta" ? "" : `?cluster=${NETWORK}`;

  return (
    <section className="tx-list">
      {err && <p className="err">{err}</p>}
      {!err && items == null && <p className="small">Loading...</p>}
      {items && items.length > 0 && (
        <div role="tablist" aria-label="Game" style={{ display: "flex", gap: 6, margin: "4px 0 2px", flexWrap: "wrap" }}>
          {([["all", "All"], ["jackpot", "Jackpot"], ["blackjack", "Blackjack"], ["coinflip", "Coinflip"], ["rps", "RPS"]] as const).map(([id, label]) => (
            <button
              key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              style={{ padding: "4px 12px", borderRadius: 999, whiteSpace: "nowrap", font: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer", color: "inherit",
                border: "1px solid rgba(255,255,255,.18)", background: tab === id ? "rgba(124,92,255,.45)" : "transparent" }}
            >{label}</button>
          ))}
        </div>
      )}
      {items && items.length === 0 && <p className="small">No transactions yet.</p>}
      {shown && items && items.length > 0 && shown.length === 0 && <p className="small">No {tab} transactions yet.</p>}
      {shown && shown.length > 0 && (
        <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, maxHeight: 420, overflowY: "auto" }}>
          {shown.map((t) => (
            <li key={t.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderTop: "1px solid rgba(255,255,255,.08)", fontSize: 13 }}>
              <span>
                {t.label}
                {t.card && (
                  <> · <button type="button" onClick={() => setCard(t.card)} style={{ background: "none", border: 0, padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", font: "inherit" }}>
                    View PnL
                  </button></>
                )}
                {t.status !== "done" && <em style={{ opacity: 0.7 }}> ({t.status})</em>}
                {t.detail && <DetailView d={t.detail} />}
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
