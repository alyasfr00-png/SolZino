"use client";

import { useState } from "react";
import { verifyProof, type Proof } from "@/lib/fair";

type Result = Awaited<ReturnType<typeof verifyProof>>;

export function FairPanel({
  seedHash,
  status,
  targetSlot,
  proof,
  network,
  demoBots,
}: {
  seedHash: string;
  status: string;
  targetSlot: number | null;
  proof: Proof | null;
  network: string;
  demoBots: boolean;
}) {
  const [result, setResult] = useState<{ round: number; r: Result } | null>(null);
  const cluster = network === "mainnet-beta" ? "" : `?cluster=${network}`;
  const block = (slot: number) => `https://explorer.solana.com/block/${slot}${cluster}`;

  return (
    <section className="fairp panel">
      <div className="lh">
        <svg aria-hidden width="26" height="26" viewBox="0 0 24 24">
          <path fill="#3fe0a0" d="M12 2 4 5v6c0 5 3.400 9.300 8 11 4.600-1.700 8-6 8-11V5zm-1.200 14.200-3.500-3.500 1.400-1.400 2.100 2.100 4.600-4.600 1.400 1.400z" />
        </svg>
        <h2>Provably fair</h2>
      </div>
      <p className="small">
        Before anyone can bet, the server locks in a secret seed and publishes its fingerprint. The winner is then
        drawn from that seed plus the hash of a Solana block that does not exist yet, so neither the server nor the
        players can steer the result. After the draw the seed is revealed, and you can re-run the draw yourself.
      </p>
      <dl className="fk">
        <div>
          <dt>This round: seed fingerprint (SHA-256)</dt>
          <dd className="mono">{seedHash}</dd>
        </div>
        <div>
          <dt>This round: result block</dt>
          <dd>
            {targetSlot ? (
              <>
                Solana slot {targetSlot.toLocaleString()} <span className="small">({status === "settled" ? "used" : "not produced yet"})</span>
              </>
            ) : (
              <span className="small">Chosen when the timer hits zero</span>
            )}
          </dd>
        </div>
      </dl>
      {proof ? (
        <div className="lastproof">
          <p className="lbl2">Last round (#{proof.roundId}), revealed</p>
          <dl className="fk">
            <div>
              <dt>Secret seed</dt>
              <dd className="mono">{proof.seed}</dd>
            </div>
            <div>
              <dt>Block hash used (slot {proof.drawSlot.toLocaleString()})</dt>
              <dd className="mono">
                {proof.blockhash} <a href={block(proof.drawSlot)} target="_blank" rel="noreferrer">view block</a>
              </dd>
            </div>
            <div>
              <dt>Ticket drawn</dt>
              <dd>
                {proof.ticket.toLocaleString()} of {proof.total.toLocaleString()} lamports
              </dd>
            </div>
          </dl>
          <button
            type="button"
            className="btn"
            onClick={async () => setResult({ round: proof.roundId, r: await verifyProof(proof) })}
          >
            Verify this round in my browser
          </button>
          {result && result.round === proof.roundId && (
            <ul className="checks">
              <li className={result.r.commitMatches ? "ok" : "bad"}>Seed matches the fingerprint shown before betting</li>
              <li className={result.r.digestMatches && result.r.ticketMatches ? "ok" : "bad"}>Digest and ticket recompute correctly</li>
              <li className={result.r.winnerMatches ? "ok" : "bad"}>Winner matches the ticket</li>
            </ul>
          )}
          <p className="small">
            Formula: digest = HMAC-SHA256(seed, &quot;blockhash:round&quot;). ticket = first 64 bits of the digest mod the pot in
            lamports. Bets own consecutive ranges of lamports in the order they were placed.
          </p>
        </div>
      ) : (
        <p className="small">No finished round yet. Once one finishes, its seed is revealed here for checking.</p>
      )}
      {demoBots && <p className="small">Test network: the named bot players are play money.</p>}
    </section>
  );
}
