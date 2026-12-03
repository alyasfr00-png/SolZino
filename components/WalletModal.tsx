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
      <div className="wm-card panel" role="dialog" aria-modal="true" aria-label="Wallet">
        <div className="wm-head">
          <h2>Wallet</h2>
          <button type="button" className="x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="wbal">
          <div>
            <p className="small">Privy wallet</p>
            <b><svg className="sol" aria-hidden><use href="#sol" /></svg>{walletSol == null ? "…" : walletSol.toFixed(4)}</b>
          </div>
          <span className={`net${live ? " live" : ""}`}>{live ? "Mainnet" : `${network} (test network)`}</span>
        </div>
        <p className="small">This is the only wallet. Deposit SOL to it, and withdraw from it to any Solana address. Bets and wins use this same wallet.</p>
        <div className="tabs" role="tablist">
          <button type="button" className={tab === "add" ? "on" : ""} onClick={() => { setTab("add"); setNote(null); }}>Deposit</button>
          <button type="button" className={tab === "cash" ? "on" : ""} onClick={() => { setTab("cash"); setNote(null); }}>Withdraw</button>
        </div>
        {tab === "add" ? (
          <div className="wm-form">
            <p className="small">Send SOL to this Privy address. It shows up here after the network confirms it.</p>
            <p className="addr">{address}</p>
            <div className="row">
              <button type="button" className="btn" onClick={copy}>{copied ? "Copied" : "Copy address"}</button>
              {!live && <button type="button" className="btn" disabled={busy} onClick={() => act(onAirdrop, "Requested 1 test SOL into your Privy wallet.")}>Get 1 test SOL</button>}
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="wm-form">
            <label className="fld">
              Solana address
              <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="Destination address" aria-label="Solana address" autoComplete="off" spellCheck={false} />
            </label>
            <label className="fld">
              Amount
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" aria-label="SOL amount" />
            </label>
            <p className="small">Available to send: {available.toFixed(4)} SOL.</p>
            <button className="go" type="submit" disabled={busy}>{busy ? "Working…" : "Withdraw"}</button>
          </form>
        )}
        {note && <p className={`msgb ${note.ok ? "ok" : "bad"}`}>{note.text}</p>}
      </div>
    </div>
  );
}
