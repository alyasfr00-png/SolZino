import { createPublicKey, verify, type JsonWebKey, type KeyObject } from "node:crypto";
import { ApiError } from "./config";

type Jwk = JsonWebKey & { kid?: string };
const g = globalThis as { __solzinoJwks?: { at: number; keys: Jwk[] } };
const JWKS_TTL_MS = 60 * 60 * 1000;

/** Privy publishes the public keys that sign login tokens for your app. We fetch and cache them. */
async function jwks(appId: string, force = false): Promise<Jwk[]> {
  const cached = g.__solzinoJwks;
  if (!force && cached && Date.now() - cached.at < JWKS_TTL_MS) return cached.keys;
  const res = await fetch(`https://auth.privy.io/api/v1/apps/${appId}/jwks.json`, { cache: "no-store" });
  if (!res.ok) throw new ApiError("Could not load Privy's signing keys. Check NEXT_PUBLIC_PRIVY_APP_ID.", 502);
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  g.__solzinoJwks = { at: Date.now(), keys };
  return keys;
}

/** Optional: a PEM public key pasted into PRIVY_VERIFICATION_KEY is used instead of fetching. */
function pemKey(): KeyObject | null {
  const pem = (process.env.PRIVY_VERIFICATION_KEY ?? "").replace(/\\n/g, "\n").trim();
  return pem ? createPublicKey(pem) : null;
}

const b64json = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;

/** Checks signature and claims of a Privy access token (ES256 JWT) and returns the user's DID. */
export function verifyWithKeys(token: string, appId: string, keys: KeyObject[], nowMs = Date.now()) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new ApiError("Invalid sign-in token.", 401);
  try {
    const header = b64json(parts[0]);
    const claims = b64json(parts[1]);
    if (header.alg !== "ES256") throw new Error("alg");
    const signed = Buffer.from(`${parts[0]}.${parts[1]}`);
    const sig = Buffer.from(parts[2], "base64url");
    const ok = keys.some((key) => verify("sha256", signed, { key, dsaEncoding: "ieee-p1363" }, sig));
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const exp = typeof claims.exp === "number" ? claims.exp : 0;
    if (!ok || claims.iss !== "privy.io" || !aud.includes(appId) || exp * 1000 <= nowMs) throw new Error("claims");
    if (typeof claims.sub !== "string" || !claims.sub) throw new Error("sub");
    return claims.sub;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("Your sign-in expired. Please sign in again.", 401);
  }
}

async function verifyToken(token: string): Promise<string> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "";
  if (!appId) throw new ApiError("Server is missing NEXT_PUBLIC_PRIVY_APP_ID.", 500);
  const pem = pemKey();
  if (pem) return verifyWithKeys(token, appId, [pem]);
  const kid = (() => {
    try { return b64json(token.split(".")[0]).kid as string | undefined; } catch { return undefined; }
  })();
  const toKeys = (list: Jwk[]) => list.filter((k) => !kid || k.kid === kid).map((k) => createPublicKey({ key: k, format: "jwk" }));
  let keys = toKeys(await jwks(appId));
  if (keys.length === 0) keys = toKeys(await jwks(appId, true)); // key rotation: refetch once
  return verifyWithKeys(token, appId, keys);
}

export async function optionalDid(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  try {
    return await verifyToken(auth.slice(7));
  } catch {
    return null;
  }
}

export async function requireDid(req: Request): Promise<string> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) throw new ApiError("Sign in first.", 401);
  return verifyToken(auth.slice(7));
}
