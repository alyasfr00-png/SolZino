"use client";

import { useEffect, useState } from "react";
import { ProfitChart } from "@/components/ProfitChart";
import { Mark } from "@/components/Mark";
import { formatUsd } from "@/lib/game";
import { getPayTip } from "@/lib/pay-tip";
import { savePfp } from "@/lib/pfp";
import type { ProfileStats } from "@/lib/types";

const L = 1e9;

function SolIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="sol-ico">
      <path fill="currentColor" d="M5 4h17l-3.5 4H1.5zM1.5 10H19l3.5 4H5zM5 16h17l-3.5 4H1.5z" />
    </svg>
  );
}

function TrendIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 17l6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M20 7h-2.2A3 3 0 0 0 12 4.6 3 3 0 0 0 6.2 7H4a1 1 0 0 0-1 1v3h8V7h2v4h8V8a1 1 0 0 0-1-1ZM9 7a1 1 0 1 1 0-2c.8 0 1.600.9 2 2H9Zm6 0h-2c.4-1.100 1.200-2 2-2a1 1 0 1 1 0 2ZM4 13v6a1 1 0 0 0 1 1h6v-7H4Zm9 0v7h6a1 1 0 0 0 1-1v-6h-7Z" />
    </svg>
  );
}

/** Hover shows USD; leave shows SOL. No broken attribute text. */
function HoverMoney({ sol, signed = false, className = "" }: { sol: number; signed?: boolean; className?: string }) {
  const [showUsd, setShowUsd] = useState(false);
  const sign = signed ? (sol > 0 ? "+" : sol < 0 ? "−" : "") : "";
  const abs = Math.abs(sol);
  const label = showUsd ? `${sign}${formatUsd(abs)}` : `${sign}${abs.toFixed(3)} SOL`;
  return (
    <span
      className={`hover-money ${className}`}
      onMouseEnter={() => setShowUsd(true)}
      onMouseLeave={() => setShowUsd(false)}
      title="Hover for USD"
    >
      {label}
    </span>
  );
}

export function ProfileView({
  stats,
  wagerNow: _wagerNow,
  onClose,
}: {
  stats: ProfileStats;
  wagerNow: number | null;
  onClose: () => void;
}) {
  const wagered = stats.wagered / L;
  const pnl = stats.pnl / L;
  const up = pnl >= 0;
  const [chartGame, setChartGame] = useState<"jackpot" | "blackjack" | "coinflip" | "rps">("jackpot");
  const [pfp, setPfp] = useState<string | null>(stats.pfp);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const [tipSol, setTipSol] = useState("0.01");
  const [tipBusy, setTipBusy] = useState(false);
  const [tipMsg, setTipMsg] = useState<string | null>(null);
  const [tipErr, setTipErr] = useState<string | null>(null);

  useEffect(() => {
    setPfp(stats.pfp || localStorage.getItem(`solzino-pfp-${stats.pid}`));
  }, [stats.pid, stats.pfp]);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoErr(null);
    void savePfp(stats.pid, file).then(setPfp).catch((err) => {
      setPhotoErr(err instanceof Error ? err.message : "Could not save that photo.");
    });
  }

  async function sendTip(e: React.FormEvent) {
    e.preventDefault();
    setTipErr(null);
    setTipMsg(null);
    const sol = Number(tipSol);
    if (!Number.isFinite(sol) || sol < 0.001) {
      setTipErr("Tips start at 0.001 SOL.");
      return;
    }
    const pay = getPayTip();
    if (!pay) {
      setTipErr("Sign in to tip.");
      return;
    }
    setTipBusy(true);
    try {
      await pay(stats.pid, sol);
      setTipMsg(`Tipped ${sol} SOL. They have to play it in the jackpot.`);
    } catch (err) {
      setTipErr(err instanceof Error ? err.message : "Could not send that tip.");
    } finally {
      setTipBusy(false);
    }
  }

  const ownTip = stats.self ? (stats.tipBalance ?? 0) / L : 0;

  return (
    <div className="rc-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <article className="pf-card" role="dialog" aria-modal="true" aria-label={`${stats.name} profile`}>
        <div className="pf-card-glow" aria-hidden />
        <div className="pf-in">
        <button type="button" className="pf-x" onClick={onClose} aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" /></svg>
        </button>

        <header className="pf-card-head">
          {pfp ? (
            <img src={pfp} alt="" className="pf-pfp" />
          ) : (
            <Mark name={stats.name} hue={stats.hue} size={72} />
          )}
          <div>
            <h3>{stats.name}</h3>
            <p><SolIcon size={38} /> {stats.self ? "Your stats" : "Player stats"}</p>
            {stats.self && (
              <label className="pf-upload">
                Change photo
                <input type="file" accept="image/*" onChange={onPick} hidden />
              </label>
            )}
            {photoErr && <p className="err">{photoErr}</p>}
          </div>
        </header>

        <div className="pf-card-metrics">
          <div className="pf-metric">
            <SolIcon size={64} />
            <span className="pf-metric-label">
              <SolIcon size={42} /> Solana wagered
            </span>
            <strong>
              <HoverMoney sol={wagered} />
            </strong>
          </div>
          <div className={`pf-metric ${up ? "is-up" : "is-down"}`}>
            <span className="pf-metric-mark" aria-hidden><TrendIcon /></span>
            <span className="pf-metric-label">
              <span className="pf-trend"><TrendIcon /></span> Net profit
            </span>
            <strong className={up ? "up" : "down"}>
              <HoverMoney sol={pnl} signed />
            </strong>
          </div>
        </div>

        <div className="pf-games" role="tablist" aria-label="Chart game">
          {([["jackpot", "Jackpot"], ["blackjack", "Blackjack"], ["coinflip", "Coinflip"], ["rps", "RPS"]] as const).map(([id, label]) => (
            <button
              key={id} type="button" role="tab" aria-selected={chartGame === id} onClick={() => setChartGame(id)}
              className={chartGame === id ? "on" : ""}
            >{label}</button>
          ))}
        </div>
        <ProfitChart history={(chartGame === "blackjack" ? stats.bjHistory : chartGame === "coinflip" ? stats.cfHistory : chartGame === "rps" ? stats.rpsHistory : stats.history) ?? []} />

        {stats.self && ownTip > 0 && (
          <p className="pf-tip-note">
            You have {ownTip.toFixed(3)} SOL in tip vouchers. Open notifications, tap one, then join the jackpot or a Blackjack match. Needs 1x playthrough. A win pays your wallet.
          </p>
        )}

        {!stats.self && !stats.bot && !tipOpen && (
          <button type="button" className="pf-tip-btn" onClick={() => setTipOpen(true)}><GiftIcon /> Tip</button>
        )}

        {!stats.self && !stats.bot && tipOpen && (
          <form className="pf-tip" onSubmit={(e) => void sendTip(e)}>
            <p>They get a voucher. Needs 1x playthrough. A win pays their wallet.</p>
            <div className="pf-tip-row">
              <input
                inputMode="decimal"
                value={tipSol}
                onChange={(e) => setTipSol(e.target.value)}
                aria-label="Tip amount in SOL"
              />
              <span>SOL</span>
              <button type="submit" disabled={tipBusy}>{tipBusy ? "Sending…" : "Send"}</button>
            </div>
            {tipErr && <p className="err">{tipErr}</p>}
            {tipMsg && <p className="pf-tip-ok">{tipMsg}</p>}
          </form>
        )}
        </div>
      </article>
    </div>
  );
}
