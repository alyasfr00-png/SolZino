let cached: { usd: number; at: number } | null = null;

/** Live SOL/USD. Cached for 30s so the balance hover does not hit the price feed on every move. */
export async function GET() {
  if (cached && Date.now() - cached.at < 30_000) {
    return Response.json({ usd: cached.usd }, { headers: { "cache-control": "public, max-age=30" } });
  }
  const urls = [
    "https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT",
    "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd",
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const body = await res.json() as { price?: string; solana?: { usd?: number } };
      const usd = body.price != null ? Number(body.price) : Number(body.solana?.usd);
      if (Number.isFinite(usd) && usd > 0) {
        cached = { usd, at: Date.now() };
        return Response.json({ usd }, { headers: { "cache-control": "public, max-age=30" } });
      }
    } catch {
      /* try the next feed */
    }
  }
  if (cached) return Response.json({ usd: cached.usd });
  return Response.json({ error: "Live SOL price is unavailable." }, { status: 503 });
}
