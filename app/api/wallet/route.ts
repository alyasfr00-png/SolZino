import { requireDid } from "@/lib/server/auth";
import { setPayoutWallet } from "@/lib/server/engine";
import { readJson, respond } from "@/lib/server/http";

/** Save the wallet used for automatic 90% pot payouts when this user wins. */
export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    const body = await readJson(req);
    const address = typeof body.address === "string" ? body.address : "";
    const wallet = setPayoutWallet(did, address);
    return { wallet };
  });
}
