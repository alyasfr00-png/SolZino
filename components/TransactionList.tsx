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
        <div role="tablist" aria-label="Game" className="txr-tabs">
          {([["all", "All"], ["jackpot", "Jackpot"], ["blackjack", "Blackjack"], ["coinflip", "Coinflip"], ["rps", "RPS"]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
      )}
      {items && items.length === 0 && <p className="small">No transactions yet.</p>}
      {shown && items && items.length > 0 && shown.length === 0 && <p className="small">No {tab} transactions yet.</p>}
      {shown && shown.length > 0 && (
        <ul className="txr">
          {shown.map((t, i) => (
            <li key={t.id} className={`txr-item ${t.status === "failed" ? "failed" : t.lamports >= 0 ? "up" : "down"}`} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <span className="txr-ico" aria-hidden>{t.lamports >= 0 ? "\u2197" : "\u2199"}</span>
              <div className="txr-main">
                <div className="txr-top">
                  <span className="txr-label">{t.label}{t.status !== "done" && <em> {t.status}</em>}</span>
                  <strong className="txr-amt">{sol(t.lamports)}</strong>
                </div>
                {t.detail && <DetailView d={t.detail} />}
                <div className="txr-foot">
                  <span>{new Date(t.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>
                  <span className="txr-links">
                    {t.card && <button type="button" onClick={() => setCard(t.card)}>View PnL</button>}
                    {t.sig && <a href={`https://explorer.solana.com/tx/${t.sig}${cluster}`} target="_blank" rel="noreferrer">Explorer</a>}
                  </span>
                </div>
              </div>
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
