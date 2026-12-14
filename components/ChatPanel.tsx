"use client";

import { useEffect, useRef, useState } from "react";
import { Emoji, EMOJI_NAMES, EMOJIS, RichText } from "@/components/Emoji";
import { Mark } from "@/components/Mark";
import { formatTime, type ChatMessage } from "@/lib/game";
import type { ChatPin } from "@/lib/types";
import type { OwnerData } from "@/hooks/useServerTable";

export function ChatPanel({
  messages,
  seated,
  onSend,
  error,
  isOwner = false,
  ownerData = null,
  pin = null,
  onMod,
}: {
  messages: ChatMessage[];
  seated: boolean;
  onSend: (text: string, replyTo?: number | null) => void | Promise<void>;
  error?: string | null;
  isOwner?: boolean;
  ownerData?: OwnerData | null;
  pin?: ChatPin | null;
  onMod?: (body: Record<string, unknown>) => void | Promise<void>;
}) {
  const [menu, setMenu] = useState<string | null>(null);
  const [desk, setDesk] = useState(false);
  const failed = ownerData?.payouts.filter((p) => p.status === "failed").length ?? 0;
  const problems = ownerData?.payouts.length ?? 0;
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [rules, setRules] = useState(false);
  const [picker, setPicker] = useState(false);
  const [replying, setReplying] = useState<{ id: number; name: string; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const scrolledOnce = useRef(false);
  const seen = useRef<Set<string> | null>(null);
  const fresh = useRef<Set<string>>(new Set());

  useEffect(() => {
    const el = logRef.current;
    if (!el || !stickRef.current) return;
    const first = !scrolledOnce.current;
    scrolledOnce.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: first ? "auto" : "smooth" });
  }, [messages]);

  const submit = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    if (!seated) {
      onSend(text);
      return;
    }
    const replyTo = replying?.id ?? null;
    setSending(true);
    setDraft("");
    setReplying(null);
    try {
      await onSend(text, replyTo);
    } finally {
      setSending(false);
    }
  };

  const talks = messages.filter((message) => message.kind !== "system");
  // Animate only messages that arrive after the first load; own sent message already popped in as pending.
  if (seen.current === null) {
    if (talks.length > 0) seen.current = new Set(talks.map((m) => m.id));
  } else {
    for (const m of talks) {
      if (!seen.current.has(m.id)) {
        seen.current.add(m.id);
        if (!m.you || m.id === "pending") fresh.current.add(m.id);
      }
    }
  }

  return (
    <section className="chat">
      <header className="chat-head">
        <div className="chat-title">
          <span className="chat-badge" aria-hidden>
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 4h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-7l-5 4v-4H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" opacity=".9"/><circle className="cd" cx="8" cy="11" r="1.4" fill="#150d2c"/><circle className="cd" cx="12" cy="11" r="1.4" fill="#150d2c"/><circle className="cd" cx="16" cy="11" r="1.4" fill="#150d2c"/></svg>
          </span>
          <div>
            <strong>General chat</strong>
            <em>Room talk</em>
          </div>
        </div>
        {isOwner ? (
          <button type="button" className={`owner-btn${desk ? " on" : ""}${failed ? " alert" : ""}`} aria-expanded={desk} onClick={() => setDesk((v) => !v)}>
            Owner{problems > 0 && <b>{problems}</b>}
          </button>
        ) : (
          <span className="online"><i />Online</span>
        )}
      </header>

      {isOwner && desk && (
        <div className="owner-desk" role="region" aria-label="Owner tools">
          <p className="od-h">Payouts</p>
          {problems === 0 ? <p className="od-ok">No payout problems.</p> : (
            <ul>
              {ownerData!.payouts.slice(0, 8).map((p, i) => (
                <li key={i} className={p.status === "failed" ? "bad" : ""}>
                  <span>{p.label} · {p.player}</span>
                  <em>{(p.lamports / 1e9).toFixed(4)} SOL · {p.status}</em>
                </li>
              ))}
            </ul>
          )}
          <p className="od-h">Muted</p>
          {(ownerData?.mutes.length ?? 0) === 0 ? <p className="od-ok">Nobody is muted.</p> : (
            <ul>
              {ownerData!.mutes.map((m) => (
                <li key={m.pid}><span>{m.name} · {m.minsLeft} min left</span><button type="button" onClick={() => void onMod?.({ action: "unmute", pid: m.pid })}>Unmute</button></li>
              ))}
            </ul>
          )}
          <p className="od-h">Banned from chat</p>
          {(ownerData?.bans.length ?? 0) === 0 ? <p className="od-ok">Nobody is banned.</p> : (
            <ul>
              {ownerData!.bans.map((b) => (
                <li key={b.pid}><span>{b.name}</span><button type="button" onClick={() => void onMod?.({ action: "unban", pid: b.pid })}>Unban</button></li>
              ))}
            </ul>
          )}
        </div>
      )}

      {pin && (
        <div className={`chat-pin${pin.role === "owner" ? " owner" : ""}`}>
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M14 3l7 7-2 1-3-1-4 4v5l-2 2-3-6-6-3 2-2h5l4-4-1-3z" /></svg>
          <div><b>{pin.name}{pin.role === "owner" ? " · OWNER" : ""}</b><p>{pin.text}</p></div>
          {isOwner && <button type="button" onClick={() => void onMod?.({ action: "unpin" })} aria-label="Unpin">×</button>}
        </div>
      )}

      <div
        className="log"
        ref={logRef}
        onScroll={() => {
          const el = logRef.current;
          if (!el) return;
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
      >
        {talks.length === 0 && (
          <div className="chat-empty">
            <span className="chat-badge" aria-hidden>
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 4h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-7l-5 4v-4H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" opacity=".9"/><circle className="cd" cx="8" cy="11" r="1.4" fill="#150d2c"/><circle className="cd" cx="12" cy="11" r="1.4" fill="#150d2c"/><circle className="cd" cx="16" cy="11" r="1.4" fill="#150d2c"/></svg>
            </span>
            <strong>General chat</strong>
            <p>No messages yet. Say hello.</p>
          </div>
        )}
        {talks.map((message) => (
            <div key={message.id} className={`msg${message.you ? " you" : ""}${message.role === "owner" ? " owner" : ""}${message.id === "pending" ? " pending" : ""}${fresh.current.has(message.id) ? " in" : ""}`}>
              <Mark name={message.name} hue={message.hue ?? 30} size={34} pid={message.pid} src={message.pfp} />
              <div className="bubble">
                <div className="meta">
                  <b>
                    {message.level != null && <span className={`lv-tag lv${Math.min(message.level, 8)}`} title={message.levelName}>{message.level}</span>}
                    {message.role === "owner" && <span className="owner-tag">Owner</span>}
                    {message.you ? `${message.name} · you` : message.name}
                  </b>
                  {message.at > 0 && <time>{formatTime(message.at)}</time>}
                  {seated && message.rowId != null && (
                    <button
                      type="button"
                      className="reply-btn"
                      aria-label={`Reply to ${message.name}`}
                      title="Reply"
                      onClick={() => { setReplying({ id: message.rowId!, name: message.name, text: message.text }); inputRef.current?.focus(); }}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z" /></svg>
                      Reply
                    </button>
                  )}
                  {isOwner && message.rowId != null && message.pid && (
                    <button type="button" className="mod-dot" aria-label="Moderate" aria-expanded={menu === message.id} onClick={() => setMenu(menu === message.id ? null : message.id)}>⋯</button>
                  )}
                </div>
                {isOwner && menu === message.id && message.rowId != null && message.pid && (
                  <div className="mod-menu">
                    <button type="button" onClick={() => { void onMod?.({ action: "pin", id: message.rowId }); setMenu(null); }}>Pin</button>
                    <button type="button" className="danger" onClick={() => { void onMod?.({ action: "delete", id: message.rowId }); setMenu(null); }}>Delete</button>
                    {!message.you && message.role !== "owner" && (
                      <>
                        <button type="button" onClick={() => { void onMod?.({ action: "mute", pid: message.pid, minutes: 10 }); setMenu(null); }}>Mute 10m</button>
                        <button type="button" onClick={() => { void onMod?.({ action: "mute", pid: message.pid, minutes: 60 }); setMenu(null); }}>Mute 1h</button>
                        <button type="button" onClick={() => { void onMod?.({ action: "mute", pid: message.pid, minutes: 1440 }); setMenu(null); }}>Mute 24h</button>
                        <button type="button" className="danger" onClick={() => { void onMod?.({ action: "ban", pid: message.pid }); setMenu(null); }}>Ban from chat</button>
                      </>
                    )}
                  </div>
                )}
                {message.replyName && (
                  <div className="reply-quote"><b>@{message.replyName}</b> {message.replyText}</div>
                )}
                <p><RichText text={message.text} /></p>
              </div>
            </div>
        ))}
      </div>

      {error && <p className="chat-err">{error}</p>}

      <div className="chat-rules">
        {rules && (
          <div className="rules-card" role="region" aria-label="Chat rules">
            <p>Chat rules</p>
            <ol>
              <li>No promoting other sites</li>
              <li>No begging</li>
            </ol>
          </div>
        )}
        <button type="button" className={`rules-btn${rules ? " on" : ""}`} aria-expanded={rules} onClick={() => setRules((v) => !v)}>
          Rules
        </button>
      </div>

      {replying && (
        <div className="reply-bar">
          <div><span>Replying to <b>{replying.name}</b></span><p>{replying.text}</p></div>
          <button type="button" aria-label="Cancel reply" onClick={() => setReplying(null)}>×</button>
        </div>
      )}

      {picker && (
        <div className="em-pop" role="dialog" aria-label="Emoji picker">
          <header><span>Solzino emojis</span></header>
          <div className="em-grid">
            {EMOJI_NAMES.map((n) => (
              <button
                key={n} type="button" title={`:${n}:`} aria-label={EMOJIS[n].label}
                onClick={() => { setDraft((d) => (`${d}${d && !d.endsWith(" ") ? " " : ""}:${n}: `).slice(0, 180)); inputRef.current?.focus(); }}
              >
                <Emoji name={n} size={30} />
              </button>
            ))}
          </div>
        </div>
      )}

      <form
        className="cf"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={seated ? "Type a message…" : "Sign in to chat"}
          maxLength={180}
          aria-label="Chat message"
          disabled={sending}
        />
        <button type="button" className={`em-btn${picker ? " on" : ""}`} aria-label="Emoji" aria-expanded={picker} disabled={!seated} onClick={() => setPicker((v) => !v)}>
          <Emoji name="cool" size={24} />
        </button>
        <button type="submit" aria-label="Send" disabled={sending || !draft.trim()}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
            <path fill="#fff" d="M3 20l18-8L3 4v6l11 2-11 2z" />
          </svg>
        </button>
      </form>
    </section>
  );
}
