"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { getSession, setSession, useSession } from "@/lib/session";
import { tipChime } from "@/lib/sound";
import type { Notice } from "@/lib/types";

const L = 1e9;

function leftOf(n: Notice) {
  return Math.max(0, n.lamports - (n.played ?? 0));
}

/** Bell at the top right. Each tip is a voucher: tap it, then join a jackpot round or a Blackjack match. */
export function TipInbox() {
  const { notices, armedTip } = useSession();
  const [open, setOpen] = useState(false);
  const heard = useRef(new Set<number>());
  const primed = useRef(false);
  const unplayed = notices.filter((n) => leftOf(n) > 0).length;

  useEffect(() => {
    if (!primed.current) {
      for (const n of notices) heard.current.add(n.id);
      primed.current = true;
      return;
    }
    const fresh = notices.filter((n) => !heard.current.has(n.id));
    if (!fresh.length) return;
    for (const n of fresh) heard.current.add(n.id);
    tipChime();
  }, [notices]);

  async function toggle() {
    setOpen((v) => !v);
    if (!open) {
      try {
        await api("/api/notices", { method: "POST", body: {} });
      } catch {
        /* the next state refresh still shows them */
      }
    }
  }

  function arm(n: Notice) {
    if (leftOf(n) <= 0) return;
    const cur = getSession().armedTip;
    setSession({
      armedTip: cur?.id === n.id ? null : { id: n.id, lamports: leftOf(n) },
    });
  }

  return (
    <div className="bell-wrap">
      <button type="button" className="bell" onClick={() => void toggle()} aria-label="Notifications" aria-expanded={open}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
          <path fill="currentColor" d="M12 22a2.4 2.4 0 0 0 2.35-1.9h-4.7A2.4 2.4 0 0 0 12 22Zm7-6.2V11a7 7 0 0 0-5.2-6.75V3.5a1.8 1.8 0 0 0-3.6 0v.75A7 7 0 0 0 5 11v4.8L3.4 17.4A1 1 0 0 0 4.2 19h15.6a1 1 0 0 0 .8-1.6Z" />
        </svg>
        {unplayed > 0 && <em className="bell-count">{unplayed > 9 ? "9+" : unplayed}</em>}
      </button>
      {open && (
        <div className="bell-card" role="dialog" aria-label="Notifications">
          <p>Notifications</p>
          {notices.length === 0 ? (
            <span className="bell-empty">No tips yet.</span>
          ) : (
            <ul>
              {notices.map((n) => {
                const left = leftOf(n);
                const on = armedTip?.id === n.id;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      className={on ? "voucher on" : "voucher"}
                      disabled={left <= 0}
                      onClick={() => arm(n)}
                    >
                      <strong>{n.fromName} tipped you {(n.lamports / L).toFixed(3)} SOL</strong>
                      <small>
                        {left <= 0
                          ? "Already played."
                          : on
                            ? "Ready. Join the jackpot or a Blackjack match. Needs 1x playthrough. A win pays your wallet."
                            : "Needs 1x playthrough. Tap this, then join the jackpot or Blackjack. A win pays your wallet."}
                      </small>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
