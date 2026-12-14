"use client";

import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { FEE_RESERVE } from "@/lib/solana";

type Tab = "add" | "cash";
type Note = { ok: boolean; text: string };

export function WalletModal({
  address, walletSol, network, initialTab, onClose, onWithdraw, onAirdrop,
}: {
  address: string;
  walletSol: number | null;
  network: string;
  initialTab: "add" | "cash" | "receive";
  onClose: () => void;
  onWithdraw: (to: string, sol: number) => Promise<void>;
  onAirdrop: () => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>(initialTab === "cash" ? "cash" : "add");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [copied, setCopied] = useState(false);
  const live = network === "mainnet-beta";
  const available = Math.max(0, (walletSol ?? 0) - FEE_RESERVE);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function act(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    setNote(null);
    try {
      await fn();
      setNote({ ok: true, text: ok });
      setAmount("");
      setTo("");
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : "That did not go through." });
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    const dest = to.trim();
    if (!Number.isFinite(value) || value <= 0) return setNote({ ok: false, text: "Enter an amount greater than 0." });
    let parsed: PublicKey;
    try {
      parsed = new PublicKey(dest);
    } catch {
      return setNote({ ok: false, text: "Enter a valid Solana address." });
    }
    if (parsed.toBase58() === address) return setNote({ ok: false, text: "That is already your Privy wallet. Use a different Solana address." });
    if (value > available) return setNote({ ok: false, text: `You can send up to ${available.toFixed(4)} SOL. A little stays in the wallet for the network fee.` });
    void act(() => onWithdraw(parsed.toBase58(), value), `Sent ${value} SOL from your Privy wallet.`);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setNote({ ok: false, text: "Could not copy. Select the address and copy it by hand." });
    }
  }

  return (
    <div className="wm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="wl-card" role="dialog" aria-modal="true" aria-label="Wallet">
        <div className="wl-head">
          <span className="wl-ico" aria-hidden>
            <svg width="26" height="26" viewBox="0 0 24 24"><path fill="currentColor" d="M4 6.500A2.500 2.500 0 0 1 6.500 4H17a2 2 0 0 1 2 2H6.500a.5.5 0 0 0 0 1H19.500A1.500 1.500 0 0 1 21 8.500v9a2.500 2.500 0 0 1-2.500 2.500h-12A2.500 2.500 0 0 1 4 17.500zM16.500 13a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400z" /></svg>
          </span>
          <h2>Wallet</h2>
          <button type="button" className="wl-x" onClick={onClose} aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" /></svg>
          </button>
        </div>

        <div className="wl-top">
          <div className="wl-bal">
            <svg className="wl-sol" aria-hidden><use href="#sol" /></svg>
            <div>
              <p>Privy wallet</p>
              <b>{walletSol == null ? "…" : walletSol.toFixed(4)}</b>
              <span className={`wl-net${live ? " live" : ""}`}><i />{live ? "Mainnet" : `${network} (test network)`}</span>
            </div>
          </div>
          <div className="wl-acts" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "add"} className={tab === "add" ? "on" : ""} onClick={() => { setTab("add"); setNote(null); }}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M12 4v11m0 0l-4.500-4.500M12 15l4.500-4.500M5 19h14" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Deposit
            </button>
            <button type="button" role="tab" aria-selected={tab === "cash"} className={tab === "cash" ? "on" : ""} onClick={() => { setTab("cash"); setNote(null); }}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M12 15V4m0 0L7.500 8.500M12 4l4.500 4.500M5 19h14" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Withdraw
            </button>
          </div>
        </div>

        <div className="wl-info">
          <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9.500" fill="none" stroke="currentColor" strokeWidth="1.800" /><path d="M12 11v6" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /><circle cx="12" cy="7.600" r="1.300" fill="currentColor" /></svg>
          <p>This is the only wallet. Deposit SOL to it, and withdraw from it to any Solana address. Bets and wins use this same wallet.</p>
        </div>

        {tab === "add" ? (
          <div className="wl-box">
            <div className="wl-box-h">
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><rect x="5" y="5" width="14" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="1.800" /><path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" fill="none" stroke="currentColor" strokeWidth="1.800" /></svg>
              <b>Wallet Address</b>
            </div>
            <div className="wl-addr">
              <code title={address}>{address}</code>
              <button type="button" className={copied ? "ok" : ""} onClick={copy} aria-label={copied ? "Copied" : "Copy address"}>
                {copied
                  ? <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M5 12.500l4.500 4.500L19 7.500" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  : <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><rect x="9" y="9" width="11" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M15 9V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v5a3 3 0 0 0 3 3h2" fill="none" stroke="currentColor" strokeWidth="2" /></svg>}
              </button>
            </div>
            <p className="wl-hint">Send SOL to this Privy address. It shows up here after the network confirms it.</p>
            {!live && <button type="button" className="wl-test" disabled={busy} onClick={() => act(onAirdrop, "Requested 1 test SOL into your Privy wallet.")}>Get 1 test SOL</button>}
          </div>
        ) : (
          <form onSubmit={submit} className="wl-box">
            <label className="wl-fld">
              Solana address
              <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="Destination address" aria-label="Solana address" autoComplete="off" spellCheck={false} />
            </label>
            <label className="wl-fld">
              Amount
              <span className="wl-amt">
                <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" aria-label="SOL amount" />
                <button type="button" onClick={() => setAmount(available > 0 ? String(Math.floor(available * 1e4) / 1e4) : "")}>Max</button>
              </span>
            </label>
            <p className="wl-hint">Available to send: {available.toFixed(4)} SOL.</p>
            <button className="wl-go" type="submit" disabled={busy}>{busy ? "Working…" : "Withdraw"}</button>
          </form>
        )}
        {note && <p className={`wl-note ${note.ok ? "ok" : "bad"}`}>{note.text}</p>}
      </div>
    </div>
  );
}
