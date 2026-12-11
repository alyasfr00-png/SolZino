"use client";

import { useId, useMemo, useState } from "react";
import type { ProfileStats } from "@/lib/types";

const L = 1e9;
type Range = "daily" | "weekly" | "monthly" | "all";
const TABS: { id: Range; label: string }[] = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "all", label: "All-Time" },
];
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const pad = (n: number) => String(n).padStart(2, "0");

type Pt = { label: string; v: number };

function build(history: ProfileStats["history"], range: Range, now: number): Pt[] {
  const edges: number[] = []; // bucket end times, ascending
  let start: number;
  let fmt: (t: number) => string;
  if (range === "daily" || range === "weekly" || range === "monthly") {
    const step = range === "daily" ? HOUR : DAY;
    const n = range === "daily" ? 24 : range === "weekly" ? 7 : 30;
    const end = Math.ceil(now / step) * step;
    start = end - n * step;
    for (let i = 1; i <= n; i++) edges.push(start + i * step);
    fmt = (t) => {
      const d = new Date(t - step);
      return range === "daily" ? `${pad(d.getHours())}:00` : `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };
  } else {
    const first = history.length ? history[0].at : now;
    const f = new Date(first);
    if (now - first <= 60 * DAY) {
      const day0 = new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime();
      start = day0;
      for (let t = day0 + DAY; t < now + DAY; t += DAY) edges.push(t);
      fmt = (t) => {
        const d = new Date(t - DAY / 2);
        return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      };
    } else {
      start = new Date(f.getFullYear(), f.getMonth(), 1).getTime();
      let y = f.getFullYear();
      let m = f.getMonth() + 1;
      for (;;) {
        const t = new Date(y, m, 1).getTime();
        edges.push(t);
        if (t > now) break;
        m++;
        if (m > 11) { m = 0; y++; }
      }
      fmt = (t) => {
        const d = new Date(t - 1);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      };
    }
  }
  const out: Pt[] = [];
  let cum = 0;
  let i = 0;
  while (i < history.length && history[i].at < start) i++;
  for (const e of edges) {
    while (i < history.length && history[i].at < e) cum += history[i++].d;
    out.push({ label: fmt(e), v: cum / L });
  }
  return out;
}

function niceMax(x: number) {
  if (x <= 0) return 0.1;
  const p = 10 ** Math.floor(Math.log10(x));
  const r = x / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p;
}

const fmtTick = (v: number) => (v === 0 ? "0" : Math.abs(v) >= 1 ? v.toFixed(Math.abs(v) % 1 ? 1 : 0) : String(+v.toPrecision(2)));
const fmtVal = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(3)}`;

/** Monotone cubic path: never overshoots between points, so the curve stays accurate. */
function smooth(p: [number, number][]) {
  const n = p.length;
  if (n < 2) return "";
  const dx: number[] = [], m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(p[i + 1][0] - p[i][0]);
    m.push((p[i + 1][1] - p[i][1]) / dx[i]);
  }
  t.push(m[0]);
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = Math.hypot(a, b);
    if (h > 3) { t[i] = (3 * a / h) * m[i]; t[i + 1] = (3 * b / h) * m[i]; }
  }
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const w = dx[i] / 3;
    d += `C${p[i][0] + w},${p[i][1] + t[i] * w} ${p[i + 1][0] - w},${p[i + 1][1] - t[i + 1] * w} ${p[i + 1][0]},${p[i + 1][1]}`;
  }
  return d;
}

const W = 945, H = 420, PL = 126, PR = 51, PT = 42, PB = 63;

export function ProfitChart({ history }: { history: ProfileStats["history"] }) {
  const [range, setRange] = useState<Range>("all");
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  const pts = useMemo(() => build(history, range, Date.now()), [history, range]);

  const max = niceMax(Math.max(0, ...pts.map((p) => Math.abs(p.v))));
  const x = (i: number) => PL + (pts.length < 2 ? 0 : (i / (pts.length - 1)) * (W - PL - PR));
  const y = (v: number) => PT + ((max - v) / (2 * max)) * (H - PT - PB);
  const xy: [number, number][] = pts.map((p, i) => [x(i), y(p.v)]);
  const line = smooth(xy);
  const zero = y(0);
  const area = xy.length > 1 ? `${line}L${xy[xy.length - 1][0]},${zero}L${xy[0][0]},${zero}Z` : "";
  const last = pts[pts.length - 1];
  const up = !last || last.v >= 0;
  void up;
  const color = "#a66bff";
  const labelEvery = Math.max(1, Math.ceil(pts.length / 5));
  const active = hover != null ? pts[hover] : null;
  const tipX = hover != null ? Math.min(Math.max(x(hover), PL + 95), W - PR - 95) : 0;

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - PL) / (W - PL - PR)) * (pts.length - 1));
    setHover(Math.min(pts.length - 1, Math.max(0, i)));
  }

  return (
    <section className="pf-chart" aria-label="Net profit chart">
      <div className="pf-chart-head">
        <span>Net profit</span>
        <div className="pf-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={range === t.id}
              className={range === t.id ? "on" : ""}
              onClick={() => { setRange(t.id); setHover(null); }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {history.length === 0 ? (
        <p className="pf-chart-empty">No settled rounds yet.</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="pf-chart-svg" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          <defs>
            <linearGradient id={`g${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity=".38" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[max, 0, -max].map((v) => (
            <g key={v}>
              <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke={v === 0 ? "rgba(190,170,255,.22)" : "rgba(190,170,255,.3)"} strokeWidth="2" strokeDasharray={v === 0 ? undefined : "10 10"} />
              <text x={PL - 26} y={y(v) + 9} textAnchor="end" className="pf-ax">{fmtTick(v)}</text>
            </g>
          ))}
          <line x1={PL} x2={PL} y1={PT} y2={H - PB} stroke="rgba(190,170,255,.25)" strokeWidth="2" />
          <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="rgba(190,170,255,.3)" strokeWidth="2" strokeDasharray="10 10" />
          {pts.map((p, i) =>
            i % labelEvery === 0 || i === pts.length - 1 ? (
              <line key={`t${i}`} x1={x(i)} x2={x(i)} y1={H - PB} y2={H - PB + 12} stroke="rgba(190,170,255,.35)" strokeWidth="2" />
            ) : null,
          )}
          {pts.map((p, i) =>
            i % labelEvery === 0 || i === pts.length - 1 ? (
              <text key={i} x={x(i)} y={H - PB + 44} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} className="pf-ax">
                {p.label}
              </text>
            ) : null,
          )}
          {area && <path d={area} fill={`url(#g${gid})`} />}
          <path d={line} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          {hover != null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} stroke="rgba(200,180,255,.45)" strokeWidth="2" strokeDasharray="8 8" />
              <circle cx={x(hover)} cy={y(pts[hover].v)} r="18" fill={color} opacity=".25" />
              <circle cx={x(hover)} cy={y(pts[hover].v)} r="8" fill={color} />
            </g>
          )}
          {!active && last && <circle cx={x(pts.length - 1)} cy={y(last.v)} r="10" fill={color} />}
          {active && (
            <g transform={`translate(${tipX - 95},${Math.max(PT, y(active.v) - 120)})`} pointerEvents="none">
              <rect width="190" height="96" rx="20" fill="#120a2a" stroke="rgba(165,135,255,.4)" />
              <text x="95" y="40" textAnchor="middle" className="pf-tip-v" fill={active.v >= 0 ? "#3fe0a0" : "#ff8a8a"}>{fmtVal(active.v)}</text>
              <text x="95" y="78" textAnchor="middle" className="pf-ax">{active.label}</text>
            </g>
          )}
        </svg>
      )}
    </section>
  );
}
