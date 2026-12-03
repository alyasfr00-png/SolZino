export type PnlData = {
  kind: "win" | "loss";
  round: number;
  name: string;
  hue: number;
  net: number; // SOL, signed
  wager: number;
  payout: number;
  pot: number;
  chance: number;
  mult: number;
  winnerName: string;
};

const sol = (n: number) => `${n >= 0 ? "+" : "\u2212"}${Math.abs(n).toFixed(3)}`;

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Draws the shareable PnL card (1000 x 560) onto a canvas. */
export function renderPnlCard(canvas: HTMLCanvasElement, d: PnlData) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const W = 1000;
  const H = 560;
  const win = d.kind === "win";
  const font = (w: number, px: number) => `${w} ${px}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  const jade = "#3fe0a0";
  const red = "#ff6b6b";
  const muted = "#9a92ba";

  const bg = c.createLinearGradient(0, 0, W, H);
  if (win) { bg.addColorStop(0, "#0c1d2c"); bg.addColorStop(0.6, "#130b33"); bg.addColorStop(1, "#07040f"); }
  else { bg.addColorStop(0, "#17151f"); bg.addColorStop(1, "#0b0a10"); }
  roundRect(c, 0, 0, W, H, 36);
  c.fillStyle = bg;
  c.fill();
  c.save();
  c.clip();
  if (win) {
    const g1 = c.createRadialGradient(150, 0, 0, 150, 0, 520);
    g1.addColorStop(0, "rgba(63,224,160,.30)"); g1.addColorStop(1, "rgba(63,224,160,0)");
    c.fillStyle = g1; c.fillRect(0, 0, W, H);
    const g2 = c.createRadialGradient(W, H, 0, W, H, 560);
    g2.addColorStop(0, "rgba(124,92,255,.5)"); g2.addColorStop(1, "rgba(124,92,255,0)");
    c.fillStyle = g2; c.fillRect(0, 0, W, H);
  }
  c.restore();
  roundRect(c, 1.5, 1.5, W - 3, H - 3, 35);
  c.lineWidth = 3;
  c.strokeStyle = win ? "rgba(63,224,160,.65)" : "rgba(255,255,255,.14)";
  c.stroke();

  c.fillStyle = "#f4f1ff"; c.font = font(800, 34); c.textBaseline = "alphabetic";
  c.fillText("SOLZINO", 56, 84);
  c.textAlign = "right"; c.fillStyle = muted; c.font = font(700, 24);
  c.fillText(`ROUND #${d.round}`, W - 56, 82);
  c.textAlign = "left";

  // default profile picture
  const ax = 56, ay = 130, ar = 48;
  const ag = c.createLinearGradient(ax, ay, ax + ar * 2, ay + ar * 2);
  ag.addColorStop(0, `hsl(${d.hue} 62% 56%)`); ag.addColorStop(1, `hsl(${(d.hue + 28) % 360} 55% 26%)`);
  c.save();
  c.beginPath(); c.arc(ax + ar, ay + ar, ar, 0, Math.PI * 2); c.clip();
  c.fillStyle = ag; c.fillRect(ax, ay, ar * 2, ar * 2);
  c.fillStyle = "rgba(255,255,255,.9)";
  c.beginPath(); c.arc(ax + ar, ay + ar * 0.72, ar * 0.34, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(ax + ar * 0.15, ay + ar * 2); c.quadraticCurveTo(ax + ar * 0.2, ay + ar * 1.28, ax + ar, ay + ar * 1.28);
  c.quadraticCurveTo(ax + ar * 1.8, ay + ar * 1.28, ax + ar * 1.85, ay + ar * 2); c.fill();
  c.fillStyle = "#120b2c"; roundRect(c, ax + ar * 0.62, ay + ar * 0.6, ar * 0.76, ar * 0.22, 6); c.fill();
  c.restore();

  c.fillStyle = "#f4f1ff"; c.font = font(700, 38);
  c.fillText(d.name, ax + ar * 2 + 24, ay + 48);
  const tag = win ? "WINNER" : "NOT THIS TIME";
  c.font = font(800, 18);
  const tw = c.measureText(tag).width + 36;
  roundRect(c, ax + ar * 2 + 24, ay + 62, tw, 36, 18);
  c.fillStyle = win ? "rgba(63,224,160,.16)" : "rgba(255,255,255,.07)"; c.fill();
  c.lineWidth = 2; c.strokeStyle = win ? "rgba(63,224,160,.55)" : "rgba(255,255,255,.14)"; c.stroke();
  c.fillStyle = win ? jade : muted; c.fillText(tag, ax + ar * 2 + 42, ay + 88);

  c.font = font(800, 132);
  c.fillStyle = win ? jade : red;
  if (win) { c.shadowColor = "rgba(63,224,160,.6)"; c.shadowBlur = 40; }
  c.fillText(sol(d.net), 56, 360);
  c.shadowBlur = 0;
  const bw = c.measureText(sol(d.net)).width;
  c.font = font(700, 36); c.fillStyle = muted; c.fillText("SOL", 56 + bw + 16, 360);
  c.font = font(600, 26); c.fillStyle = muted;
  c.fillText(win ? `${d.mult.toFixed(2)}x return on your bet` : `${d.winnerName} took the pot`, 56, 402);

  const stats: [string, string][] = [
    ["Wagered", d.wager.toFixed(3)],
    [win ? "Payout" : "Winner got", d.payout.toFixed(3)],
    ["Win chance", `${(d.chance * 100).toFixed(2)}%`],
  ];
  stats.forEach(([label, value], i) => {
    const x = 56 + i * 300;
    roundRect(c, x, 430, 276, 84, 18);
    c.fillStyle = "rgba(255,255,255,.06)"; c.fill();
    c.fillStyle = muted; c.font = font(600, 18); c.fillText(label, x + 20, 462);
    c.fillStyle = "#f4f1ff"; c.font = font(800, 30); c.fillText(value, x + 20, 497);
  });
  c.fillStyle = muted; c.font = font(600, 16); c.textAlign = "right";
  c.fillText("Provably fair draw on Solana", W - 56, 540);
}
