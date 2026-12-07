"use client";

import { useEffect, useId, useState } from "react";
import { Mark } from "@/components/Mark";
import { LogoMark } from "@/components/LogoMark";

function SolIcon({ size = 16 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="sol-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id={id} x1="2" y1="30" x2="30" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#00ffa3" />
          <stop offset="0.55" stopColor="#19c8ff" />
          <stop offset="1" stopColor="#c044ff" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M8.2 21.2c.3-.3.7-.5 1.1-.5h16.2c.7 0 1 .8.5 1.3l-2.9 2.9c-.3.3-.7.5-1.1.5H5.8c-.7 0-1-.8-.5-1.3l2.9-2.9zm0-6.4c.3-.3.7-.5 1.1-.5h16.2c.7 0 1 .8.5 1.3l-2.9 2.9c-.3.3-.7.5-1.1.5H5.8c-.7 0-1-.8-.5-1.3l2.9-2.9zM23.1 6.6c-.3-.3-.7-.5-1.1-.5H5.8c-.7 0-1 .8-.5 1.3l2.9 2.9c.3.3.7.5 1.1.5h16.2c.7 0 1-.8.5-1.3l-2.9-2.9z" />
    </svg>
  );
}

function sol4(n: number) {
  const sign = n > 0 ? "+" : n < 0 ? "-" : "";
  return `${sign}${Math.abs(n).toFixed(4)}`;
}

export function ResultCard({
  kind, round, name, hue, pid, pfp, wager, payout, pot, chance, onClose,
}: {
  kind: "win" | "loss";
  round: number;
  name: string;
  hue: number;
  pid: string;
  pfp?: string | null;
  wager: number;
  payout: number;
  pot: number;
  chance: number;
  winnerName: string;
  onClose: () => void;
}) {
  const win = kind === "win";
  const shown = win ? payout - wager : -wager;
  const [copyNote, setCopyNote] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function copyImage() {
    setCopyNote(null);
    try {
      const blob = await paintCard({ win, name, hue, pfp, wager, payout: win ? payout : 0, shown });
      const item = new ClipboardItem({ "image/png": blob });
      await navigator.clipboard.write([item]);
      setCopyNote("Image copied");
    } catch {
      try {
        const blob = await paintCard({ win, name, hue, pfp, wager, payout: win ? payout : 0, shown });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = win ? "solzino-win.png" : "solzino-loss.png";
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setCopyNote("Saved image");
      } catch {
        setCopyNote("Could not copy");
      }
    }
  }

  const payoutShown = win ? payout : 0;
  const chanceLabel = `${(chance * 100).toFixed(1)}%`;

  const tilt = (e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * 10).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 12).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${((x + 0.5) * 100).toFixed(0)}%`);
  };
  const untilt = (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  };
  const gold = win ? "Winning ticket" : "Your ticket";

  return (
    <div className="rc-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rk-scene">
        <article
          className={`rk ${win ? "is-win" : "is-loss"}`} role="dialog" aria-modal="true" aria-label={win ? "You won" : "You lost"}
          onMouseMove={tilt} onMouseLeave={untilt}
        >
          <i className="rk-sheen" aria-hidden />
          {win && <div className="rk-sparks" aria-hidden>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</div>}
          <header className="rk-top">
            <div className="rk-brand">
              <span className="rk-logo" aria-hidden><LogoMark /></span>
              <span className="rk-brand-name">SOL<span>ZINO</span></span>
            </div>
            <span className="rk-round">Jackpot · Round {round}</span>
          </header>

          <section className="rk-hero">
            <div className="rk-medal" aria-hidden>
              <span className="rk-rays" />
              <span className="rk-ring"><span className="rk-core">{win ? "★" : "✕"}</span></span>
              <span className="rk-floor" />
            </div>
            <h2 className="rk-title"><span>{win ? "You won" : "You lost"}</span></h2>
            <p className={`rk-figure ${win ? "up" : "down"}`}>{sol4(shown)}<small>SOL</small></p>
            <p className="rk-sub">{win ? "Paid to your wallet after the 10% fee" : "Your stake stayed in the pot"}</p>
          </section>

          <section className="rk-player">
            <span className="rk-ava"><Mark name={name} hue={hue} size={50} pid={pid} src={pfp} /></span>
            <div className="rk-who"><strong>{name}</strong><span>{gold}</span></div>
            <span className={`rk-pill ${win ? "win" : "loss"}`}>{win ? "Won" : "Lost"}</span>
          </section>

          <dl className="rk-stats">
            <div><dt>Bet</dt><dd>{wager.toFixed(4)} <SolIcon size={13} /></dd></div>
            <div><dt>{win ? "Payout" : "Returned"}</dt><dd>{payoutShown.toFixed(4)} <SolIcon size={13} /></dd></div>
            <div><dt>Pot</dt><dd>{pot.toFixed(4)} <SolIcon size={13} /></dd></div>
            <div><dt>Chance</dt><dd>{chanceLabel}</dd></div>
          </dl>

          <footer className="rk-actions">
            <button type="button" className="rk-play" onClick={onClose}>Play now</button>
            <button type="button" className="rk-copy" onClick={() => void copyImage()}>Copy image</button>
          </footer>
          {copyNote && <p className="rk-note">{copyNote}</p>}
        </article>
      </div>
    </div>
  );
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

async function paintCard(d: { win: boolean; name: string; hue: number; pfp?: string | null; wager: number; payout: number; shown: number }) {
  const W = 920;
  const H = 1040;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("canvas");
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1a1430");
  bg.addColorStop(1, "#100b20");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W, 0, 20, W, 0, 420);
  glow.addColorStop(0, "rgba(124,92,255,.28)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);

  c.fillStyle = "#f4f0ff";
  c.font = "800 32px ui-sans-serif, system-ui, sans-serif";
  c.fillText("SOLZINO", 88, 92);
  c.fillStyle = "#a99bc8";
  c.font = "700 22px ui-sans-serif, system-ui, sans-serif";
  c.fillText("JACKPOT", 720, 92);

  c.fillStyle = "#c8bde4";
  c.font = "650 28px ui-sans-serif, system-ui, sans-serif";
  c.fillText(d.win ? "You won" : "You lost", 56, 210);
  c.fillStyle = d.win ? "#7dffc0" : "#ff8a9a";
  c.font = "750 84px ui-sans-serif, system-ui, sans-serif";
  c.fillText(`${sol4(d.shown)} SOL`, 56, 310);
  c.fillStyle = "#8f84aa";
  c.font = "500 26px ui-sans-serif, system-ui, sans-serif";
  c.fillText(d.win ? "Profit after the house fee" : "Stake returned to the pot", 56, 360);

  c.fillStyle = "rgba(255,255,255,.04)";
  c.strokeStyle = "rgba(167,139,255,.28)";
  c.lineWidth = 2;
  roundRect(c, 48, 420, 824, 150, 28);
  c.fill();
  c.stroke();
  c.fillStyle = "#f4f0ff";
  c.font = "750 34px ui-sans-serif, system-ui, sans-serif";
  c.fillText(d.name.slice(0, 22), 200, 490);
  c.fillStyle = "#8f84aa";
  c.font = "500 24px ui-sans-serif, system-ui, sans-serif";
  c.fillText(d.win ? "Winner" : "This round", 200, 530);

  const box = (x: number, label: string, value: string) => {
    c.fillStyle = "rgba(8,6,18,.55)";
    c.strokeStyle = "rgba(167,139,255,.22)";
    roundRect(c, x, 610, 396, 150, 24);
    c.fill();
    c.stroke();
    c.fillStyle = "#8f84aa";
    c.font = "700 22px ui-sans-serif, system-ui, sans-serif";
    c.fillText(label, x + 28, 668);
    c.fillStyle = "#f4f0ff";
    c.font = "750 32px ui-sans-serif, system-ui, sans-serif";
    c.fillText(value, x + 28, 720);
  };
  box(48, "BET", `${d.wager.toFixed(4)} SOL`);
  box(476, d.win ? "PAYOUT" : "RETURNED", `${d.payout.toFixed(4)} SOL`);

  const btn = c.createLinearGradient(48, 800, 48, 900);
  btn.addColorStop(0, "#8b74e8");
  btn.addColorStop(1, "#5b45c4");
  c.fillStyle = btn;
  roundRect(c, 48, 810, 824, 110, 24);
  c.fill();
  c.fillStyle = "#f7f4ff";
  c.font = "750 36px ui-sans-serif, system-ui, sans-serif";
  c.fillText("Play now", 360, 878);

  c.save();
  roundRect(c, 76, 452, 96, 96, 20);
  c.clip();
  const photo = d.pfp ? await loadImage(d.pfp) : null;
  if (photo) c.drawImage(photo, 76, 452, 96, 96);
  else {
    const g = c.createLinearGradient(76, 452, 172, 548);
    g.addColorStop(0, `hsl(${d.hue} 62% 56%)`);
    g.addColorStop(1, `hsl(${(d.hue + 28) % 360} 55% 26%)`);
    c.fillStyle = g;
    c.fillRect(76, 452, 96, 96);
  }
  c.restore();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("png");
  return blob;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
