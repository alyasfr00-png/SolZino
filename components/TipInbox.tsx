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
          <p className="bell-h">Notifications{unplayed > 0 && <span>{unplayed} new</span>}</p>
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
                      className={`voucher${on ? " on" : ""}${left <= 0 ? " used" : ""}`}
                      disabled={left <= 0}
                      onClick={() => arm(n)}
                    >
                      <span className="v-ico" aria-hidden>
                        <svg width="20" height="20" viewBox="0 0 24 24"><path fill="currentColor" d="M20 7h-2.2A3 3 0 0 0 12 4.6 3 3 0 0 0 6.2 7H4a1 1 0 0 0-1 1v3h18V8a1 1 0 0 0-1-1ZM9 7a1 1 0 1 1 1 1H9Zm6 1h-1a1 1 0 1 1 1-1ZM4 13v6a1 1 0 0 0 1 1h6v-7Zm9 0v7h6a1 1 0 0 0 1-1v-6Z" /></svg>
                      </span>
                      <span className="v-body">
                        <span className="v-top">
                          <b>{n.fromName}</b>
                          <em className="v-amt"><svg className="sol" aria-hidden><use href="#sol" /></svg>{(n.lamports / L).toFixed(3)}</em>
                        </span>
                        <small>
                          {left <= 0
                            ? "Already played"
                            : on
                              ? "Armed. Join the jackpot, Blackjack or Coinflip."
                              : "Tip voucher. Tap to use it, 1x playthrough."}
                        </small>
                      </span>
                      <span className={`v-tag${left <= 0 ? " off" : on ? " on" : ""}`}>{left <= 0 ? "Used" : on ? "Armed" : "Use"}</span>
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
