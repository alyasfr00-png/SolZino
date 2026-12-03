import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  clusterApiUrl,
} from "@solana/web3.js";
import { ApiError, NETWORK } from "./config";

type Cluster = "devnet" | "testnet" | "mainnet-beta";
const g = globalThis as { __solzinoConn?: Connection; __solzinoHouse?: Keypair | null };

function connection() {
  if (!g.__solzinoConn) {
    const url = process.env.NEXT_PUBLIC_SOLANA_RPC || clusterApiUrl(NETWORK as Cluster);
    g.__solzinoConn = new Connection(url, "confirmed");
  }
  return g.__solzinoConn;
}

function house(): Keypair | null {
  if (g.__solzinoHouse !== undefined) return g.__solzinoHouse;
  const raw = process.env.HOUSE_SECRET_KEY;
  if (!raw) return (g.__solzinoHouse = null);
  try {
    g.__solzinoHouse = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw) as number[]));
  } catch {
    throw new ApiError("HOUSE_SECRET_KEY is not valid. Run `npm run house-key` to create one.", 500);
  }
  return g.__solzinoHouse;
}

export type Incoming = { sig: string; memo: string | null; lamports: number };

type ParsedIx = { program?: string; parsed?: unknown };

/** All the Solana access in one object, so tests can swap it out. */
export const chain = {
  houseAddress(): string | null {
    return house()?.publicKey.toBase58() ?? null;
  },

  async houseLamports(): Promise<number | null> {
    const h = house();
    if (!h) return null;
    return connection().getBalance(h.publicKey);
  },

  isValidAddress(address: string): boolean {
    try {
      return new PublicKey(address).toBase58() === address;
    } catch {
      return false;
    }
  },

  async getSlot(): Promise<number> {
    return connection().getSlot("confirmed");
  },

  /**
   * The blockhash of the first confirmed block at or after `target`.
   * null = not mined yet. { skipped: true } = no block in the next 25 slots (round gets voided).
   * Confirmed (not finalized) so the draw can start as soon as the slot is mined.
   */
  async blockhashFor(target: number): Promise<{ slot: number; blockhash: string } | { skipped: true } | null> {
    const c = connection();
    const tip = await c.getSlot("confirmed");
    if (tip < target) return null;
    const end = Math.min(tip, target + 25);
    const blocks = await c.getBlocks(target, end, "confirmed");
    if (blocks.length === 0) return tip >= target + 25 ? { skipped: true } : null;
    const block = (await c.getBlock(blocks[0], {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
      transactionDetails: "none",
      rewards: false,
    })) as { blockhash?: string } | null;
    if (!block?.blockhash) return null;
    return { slot: blocks[0], blockhash: block.blockhash };
  },

  /** Recent successful transfers into the house wallet that we have not processed yet. */
  async recentDeposits(isSeen: (sig: string) => boolean): Promise<Incoming[]> {
    const h = house();
    if (!h) throw new ApiError("The house wallet is not set up. Run `npm run house-key`.", 500);
    const c = connection();
    const houseAddr = h.publicKey.toBase58();
    const sigs = await c.getSignaturesForAddress(h.publicKey, { limit: 30 }, "confirmed");
    const out: Incoming[] = [];
    for (const s of sigs) {
      if (s.err || isSeen(s.signature)) continue;
      const parsed = await c.getParsedTransaction(s.signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      if (!parsed || parsed.meta?.err) continue;
      let memo: string | null = null;
      let lamports = 0;
      for (const ix of parsed.transaction.message.instructions as ParsedIx[]) {
        if (ix.program === "spl-memo" && typeof ix.parsed === "string") memo = ix.parsed;
        if (ix.program === "system") {
          const p = ix.parsed as { type?: string; info?: { destination?: string; lamports?: number } } | undefined;
          if (p?.type === "transfer" && p.info?.destination === houseAddr) lamports += Number(p.info?.lamports ?? 0);
        }
      }
      out.push({ sig: s.signature, memo, lamports });
    }
    return out;
  },

  /**
   * Confirm a tx sent SOL to the house wallet. Returns amount + optional memo + sender.
   */
  async verifyIncomingTx(sig: string): Promise<{ lamports: number; from: string | null; feePayer: string | null; memo: string | null }> {
    const h = house();
    if (!h) throw new ApiError("The house wallet is not set up.", 500);
    const houseAddr = h.publicKey.toBase58();
    const c = connection();
    const parsed = await c.getParsedTransaction(sig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    if (!parsed || parsed.meta?.err) throw new ApiError("That payment transaction failed or was not found.", 400);
    let lamports = 0;
    let memo: string | null = null;
    let from: string | null = null;
    const accountKeys = parsed.transaction.message.accountKeys.map((k) =>
      typeof k === "string" ? k : (k as { pubkey: PublicKey }).pubkey?.toBase58?.() ?? String(k),
    );
    const feePayer = accountKeys[0] ?? null;
    for (const ix of parsed.transaction.message.instructions as ParsedIx[]) {
      if (ix.program === "spl-memo" && typeof ix.parsed === "string") memo = ix.parsed;
      if (ix.program === "system") {
        const p = ix.parsed as {
          type?: string;
          info?: { source?: string; destination?: string; lamports?: number };
        } | undefined;
        if (p?.type === "transfer" && p.info?.destination === houseAddr) {
          lamports += Number(p.info?.lamports ?? 0);
          if (p.info?.source) from = p.info.source;
        }
      }
    }
    if (lamports <= 0) throw new ApiError("No SOL was sent to the site wallet in that transaction.", 400);
    // The wallet that signed must be the wallet that paid. A copied signature cannot point the payout somewhere else.
    if (from && feePayer && from !== feePayer) {
      throw new ApiError("That payment was not signed by the wallet that sent the SOL.", 400);
    }
    return { lamports, from, feePayer, memo };
  },

  /** Broadcast a payout. The signature is returned immediately so a dropped confirm can be retried without paying twice. */
  async sendSol(to: string, lamports: number): Promise<string> {
    const h = house();
    if (!h) throw new ApiError("The house wallet is not set up.", 500);
    const c = connection();
    const balance = await c.getBalance(h.publicKey);
    // The account must stay rent-exempt. Sending the last lamports makes the transfer fail and still burns the fee.
    const rent = await c.getMinimumBalanceForRentExemption(0).catch(() => 890_880);
    const keep = rent + 10_000;
    if (balance < lamports + keep) throw new ApiError("Cash-outs are paused: the house wallet needs topping up.", 503);
    const t = new Transaction().add(
      SystemProgram.transfer({ fromPubkey: h.publicKey, toPubkey: new PublicKey(to), lamports }),
    );
    const { blockhash } = await c.getLatestBlockhash("confirmed");
    t.recentBlockhash = blockhash;
    t.feePayer = h.publicKey;
    return c.sendTransaction(t, [h], { skipPreflight: false, preflightCommitment: "confirmed" });
  },

  async txStatus(sig: string): Promise<"confirmed" | "failed" | "pending"> {
    const st = await connection().getSignatureStatuses([sig], { searchTransactionHistory: true });
    const v = st.value[0];
    if (!v) return "pending";
    if (v.err) return "failed";
    if (v.confirmationStatus === "confirmed" || v.confirmationStatus === "finalized") return "confirmed";
    return "pending";
  },
};
