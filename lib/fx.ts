const COLORS = ["#a995ff", "#7c5cff", "#ffffff", "#3fe0a0", "#f5c04a"];

export function burst(canvas: HTMLCanvasElement | null, reel: HTMLElement | null) {
  if (!canvas || !reel || !canvas.parentElement) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const host = canvas.parentElement.getBoundingClientRect();
  const q = reel.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = host.width * dpr;
  canvas.height = host.height * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  const ox = q.left - host.left + q.width / 2;
  const oy = q.top - host.top + q.height * 0.55;
  const parts = Array.from({ length: 170 }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = 3 + Math.random() * 10;
    return {
      x: ox,
      y: oy,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 3,
      s: 2 + Math.random() * 3.5,
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
      l: 1,
    };
  });
  const frame = () => {
    ctx.clearRect(0, 0, host.width, host.height);
    let alive = false;
    for (const p of parts) {
      p.vy += 0.22;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.l -= 0.011;
      if (p.l <= 0) continue;
      alive = true;
      ctx.globalAlpha = p.l;
      ctx.fillStyle = p.c;
      ctx.shadowColor = p.c;
      ctx.shadowBlur = 10;
      ctx.fillRect(p.x, p.y, p.s, p.s);
    }
    if (alive) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, host.width, host.height);
  };
  frame();
}
