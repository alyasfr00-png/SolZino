import type { Metadata } from "next";
import { Callout, InfoPage, Section } from "@/components/info/InfoPage";

export const metadata: Metadata = { title: "Provably Fair | Solzino" };

export default function Fairness() {
  return (
    <InfoPage
      eyebrow="Trust"
      title="Provably fair"
      intro="You do not have to trust us. Every result can be re-computed by you, after the fact, with a few lines of code."
    >
      <Section title="The idea in one minute">
        <ol className="info-steps">
          <li><strong>Commit.</strong> Before bets open, the server picks a secret seed and publishes its SHA-256 fingerprint. It cannot change the seed later without the fingerprint no longer matching.</li>
          <li><strong>Add something we cannot control.</strong> The jackpot uses the hash of a future Solana block. Blackjack and Coinflip use seeds from both players.</li>
          <li><strong>Reveal.</strong> After the result, the seed is published. Anyone can check the fingerprint and re-run the draw.</li>
        </ol>
      </Section>
      <Section title="Jackpot">
        <p>Every lamport (the smallest unit of SOL) in the pot is one ticket. Bets own consecutive ticket ranges in the order they were placed. When the timer ends, a future Solana slot is chosen. Nobody, including us, knows its block hash until that block exists.</p>
        <pre>{`digest = HMAC-SHA256(key = serverSeed, message = "<blockhash>:<roundId>")
ticket = first 64 bits of digest  mod  total lamports in the pot
winner = the bet whose ticket range contains that number`}</pre>
        <p>Because the block hash did not exist when the seed was locked, we cannot steer the draw. Because the seed was locked before the block, nobody can pick bets after seeing the hash.</p>
      </Section>
      <Section title="PvP Blackjack">
        <p>Each match has its own shuffle. The server commits to a seed. When the second player joins, both players have supplied a client seed, and the deck is fixed from the three together.</p>
        <pre>{`clientSeed = "<creatorSeed>:<joinerSeed>"
stream     = HMAC-SHA256(key = serverSeed,
                         message = "<clientSeed>:<matchId>:<counter>")
deck       = Fisher-Yates shuffle of 52 cards,
             reading the stream as 32-bit numbers
             (rejection sampling, so there is no modulo bias)`}</pre>
        <p>Cards are dealt from the top of that deck in order. Neither the server nor one player alone can predict or choose the deck.</p>
      </Section>
      <Section title="Coinflip">
        <p>Each match has one flip. The server commits to a seed hash when the match is created. The creator and the joiner each supply a client seed, and the flip is decided by the three together.</p>
        <pre>{`digest = HMAC-SHA256(key = serverSeed,
                     message = "<creatorSeed>:<joinerSeed>:<matchId>")
n      = first 32 bits of digest, as an integer
result = heads if n is even, tails if n is odd`}</pre>
        <p>2^32 is even, so heads and tails are each exactly 50%. The creator&apos;s side is chosen before the opponent joins, and the server cannot change its seed after committing.</p>
      </Section>
      <Section title="Rock Paper Scissors">
        <p>Each round, both players lock a move. The server stores SHA-256 of the move and a random salt at that moment, and both moves open together, so nobody can see or change theirs. After each round the moves and salts are shown and your browser checks every hash.</p>
        <pre>{`commit = SHA-256("<move>:<salt>")`}</pre>
        <p>First to 2 rounds wins. A player who does not pick in 15 seconds gets a random move, marked as auto in the proof.</p>
      </Section>
      <Section title="Check a past result yourself">
        <ol className="info-steps">
          <li>Open a finished round or match. Its seed, block hash (jackpot) or client seeds (blackjack and coinflip) are shown.</li>
          <li>Hash the revealed seed with SHA-256. It must equal the fingerprint that was shown before the bets.</li>
          <li>Run the formula above with the revealed values. You will get the same ticket, deck or coin result.</li>
          <li>For the jackpot, look up the block at the shown slot on Solana Explorer and confirm the hash.</li>
        </ol>
        <p>The Provably fair panels in the games have a one-click verifier that does these steps in your browser. The same code the server uses to draw is used to verify.</p>
        <Callout tone="ok">Fairness proves the draw was not rigged. It does not change the odds: the house keeps a 10% fee on won pots, and gambling still carries risk of loss.</Callout>
      </Section>
    </InfoPage>
  );
}
