import { isMaintenance } from "@/lib/server/engine";

export function GET() {
  return Response.json({ maintenance: isMaintenance() }, { headers: { "cache-control": "no-store" } });
}
