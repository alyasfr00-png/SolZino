import { ApiError } from "./config";

export async function respond(fn: () => Promise<unknown>) {
  try {
    return Response.json(await fn(), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof ApiError) return Response.json({ error: err.message }, { status: err.status });
    console.error("[solzino]", err);
    return Response.json({ error: "Something went wrong on the server." }, { status: 500 });
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export const toLamports = (sol: unknown) => Math.round(Number(sol) * 1_000_000_000);
