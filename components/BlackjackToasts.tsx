"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { useSession } from "@/lib/session";
import { joinPing } from "@/lib/sound";

type Row = { id: number; stake: number; status: "waiting" | "playing" | "settled"; seat: "A" | "B" | null; opponent: string | null };
type Toast = { key: number; id: number; name: string; stake: number };
const L = 1_000_000_000;

/** Tells the creator, on any tab, the moment an opponent takes a seat in one of their waiting matches. */
export function BlackjackToasts({ onOpen, game = "blackjack" }: { onOpen: (id: number) => void; game?: "blackjack" | "coinflip" | "rps" }) {
  const title = game === "coinflip" ? "Coinflip" : game === "rps" ? "Rock Paper Scissors" : "Blackjack";
  const { pid } = useSession();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef<Map<number, string> | null>(null);

  useEffect(() => {
    if (!pid) return;
    seen.current = null;
    let stop = false;
    const poll = async () => {
      try {
        const { matches } = await api<{ matches: Row[] }>(`/api/${game}`);
        if (stop) return;
        const prev = seen.current;
        const next = new Map(matches.map((m) => [m.id, m.status] as const));
        if (prev) {
          for (const m of matches) {
            if (m.seat === "A" && prev.get(m.id) === "waiting" && m.status !== "waiting") {
              const t: Toast = { key: Date.now() + m.id, id: m.id, name: m.opponent ?? "A player", stake: m.stake };
              setToasts((cur) => [...cur, t]);
              joinPing();
              window.setTimeout(() => setToasts((cur) => cur.filter((x) => x.key !== t.key)), 9000);
            }
          }
        }
        seen.current = next;
      } catch { /* try again next tick */ }
    };
    void poll();
    const id = window.setInterval(poll, 2500);
    return () => { stop = true; window.clearInterval(id); };
  }, [pid, game]);

  if (toasts.length === 0) return null;
  return (
    <div className="bj-toasts" role="region" aria-label={`${title} notifications`}>
      {toasts.map((t) => (
        <div key={t.key} className="bj-toast" role="status">
          <span className="t-ico" aria-hidden>
            <svg width="26" height="26" viewBox="0 0 24 24"><path fill="#cdbfff" d="M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zm6.500 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3 0-6 1.500-6 4v2h12v-2c0-2.500-3-4-6-4zm6.500.500c-.4 0-.8 0-1.200.1 1.200.9 1.900 2.100 1.900 3.400v2h5v-1.500c0-2.300-2.500-4-5.700-4z" /></svg>
          </span>
          <div className="t-body">
            <b>{t.name} joined your lobby</b>
            <small>{title} #{t.id} · {t.stake / L} SOL each</small>
          </div>
          <button type="button" className="t-go" onClick={() => { setToasts((c) => c.filter((x) => x.key !== t.key)); onOpen(t.id); }}>Play</button>
          <button type="button" className="t-x" aria-label="Dismiss" onClick={() => setToasts((c) => c.filter((x) => x.key !== t.key))}>×</button>
        </div>
      ))}
    </div>
  );
}
