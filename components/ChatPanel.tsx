"use client";

import { useEffect, useRef, useState } from "react";
import { Mark } from "@/components/Mark";
import { formatTime, type ChatMessage } from "@/lib/game";

export function ChatPanel({
  messages,
  seated,
  onSend,
  error,
}: {
  messages: ChatMessage[];
  seated: boolean;
  onSend: (text: string) => void | Promise<void>;
  error?: string | null;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [rules, setRules] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);

  useEffect(() => {
    const el = logRef.current;
    if (!el || !stickRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  const submit = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    if (!seated) {
      onSend(text);
      return;
    }
    setSending(true);
    setDraft("");
    try {
      await onSend(text);
    } finally {
      setSending(false);
    }
  };

  const talks = messages.filter((message) => message.kind !== "system");

  return (
    <section className="chat">
      <header className="chat-head">
        <div className="chat-title">
          <span className="chat-badge" aria-hidden>
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h11a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H9l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" opacity=".95"/><path fill="#2a1468" d="M8 8.2h6.2v1.6H8zm0 3h4.2v1.6H8z"/></svg>
          </span>
          <div>
            <strong>General chat</strong>
            <em>Room talk</em>
          </div>
        </div>
        <span className="online"><i />Online</span>
      </header>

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
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h11a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H9l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>
            </span>
            <strong>General chat</strong>
            <p>No messages yet. Say hello.</p>
          </div>
        )}
        {talks.map((message) => (
            <div key={message.id} className={`msg${message.you ? " you" : ""}${message.id === "pending" ? " pending" : ""}`}>
              <Mark name={message.name} hue={message.hue ?? 30} size={34} pid={message.pid} src={message.pfp} />
              <div className="bubble">
                <div className="meta">
                  <b>{message.you ? `${message.name} · you` : message.name}</b>
                  {message.at > 0 && <time>{formatTime(message.at)}</time>}
                </div>
                <p>{message.text}</p>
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

      <form
        className="cf"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={seated ? "Type a message…" : "Sign in to chat"}
          maxLength={180}
          aria-label="Chat message"
          disabled={sending}
        />
        <button type="submit" aria-label="Send" disabled={sending || !draft.trim()}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
            <path fill="#fff" d="M3 20l18-8L3 4v6l11 2-11 2z" />
          </svg>
        </button>
      </form>
    </section>
  );
}
