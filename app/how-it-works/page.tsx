import type { Metadata } from "next";
import { Callout, InfoPage, Section } from "@/components/info/InfoPage";

export const metadata: Metadata = { title: "How It Works | Solzino" };

export default function How() {
  return (
    <InfoPage
      eyebrow="Guide"
      title="How Solzino works"
      intro="Three games, both paid in SOL, both provably fair. Here is each in plain words."
    >
      <Section title="Jackpot: one pot, one winner">
        <ol className="info-steps">
          <li><strong>Add to the pot.</strong> Pick an amount and bet. Everyone&apos;s bets go into the same pot.</li>
          <li><strong>Timer starts.</strong> Once two players are in, a countdown runs. You can keep adding until it ends.</li>
          <li><strong>The reel spins.</strong> One player is drawn. Your chance equals your share of the pot, so 25% of the pot means a 25% chance.</li>
          <li><strong>Winner is paid.</strong> The winner gets the pot minus a 10% fee, sent straight to their wallet.</li>
        </ol>
      </Section>
      <Section title="PvP Blackjack: you against another player">
        <ol className="info-steps">
          <li><strong>Create or join.</strong> Open a match with a stake, or join one from the lobby. Both players stake the same amount.</li>
          <li><strong>Play your hand.</strong> Hit to take a card, stand to stop. You have 45 seconds per turn before you are stood automatically.</li>
          <li><strong>Highest hand wins.</strong> Closest to 21 without going over. A natural blackjack beats a normal 21. A bust waits for the other player to finish.</li>
          <li><strong>Payout.</strong> The winner gets the pot minus 10%. A tie refunds both stakes with no fee.</li>
        </ol>
      </Section>
      <Section title="Coinflip: heads or tails, 50/50">
        <ol className="info-steps">
          <li><strong>Create or join.</strong> Open a match with a stake and pick heads or tails, or join one from the lobby. You get the opposite side.</li>
          <li><strong>The coin flips.</strong> Once both players are in, the result is drawn from the committed seed and both players&apos; seeds.</li>
          <li><strong>Payout.</strong> The winner gets the pot minus 10%, sent to their wallet after the flip animation ends. Cancel a waiting match any time for a full refund.</li>
        </ol>
      </Section>
      <Section title="Rock Paper Scissors: best of 3">
        <ol className="info-steps">
          <li><strong>Create or join.</strong> Open a game with a stake, or join one from the lobby. Both players pay the same stake.</li>
          <li><strong>Pick in 15 seconds.</strong> Each round you lock rock, paper or scissors. Moves open together. No pick means a random move.</li>
          <li><strong>First to 2 rounds.</strong> Ties replay the round. Three ties in a row end it: the leader wins, and a level match is refunded with no fee.</li>
          <li><strong>Payout.</strong> The winner gets the pot minus 10%, sent after the final reveal animation ends.</li>
        </ol>
      </Section>
      <Section title="Money in, money out">
        <ul>
          <li>Sign in with Privy to get a Solana wallet.</li>
          <li>Deposit SOL, play, and withdraw to any wallet you like.</li>
          <li>Tip other players or use tip vouchers in any game.</li>
        </ul>
        <Callout tone="ok">Want proof it is fair? Read <a href="/fairness">Provably fair</a>.</Callout>
        <Callout tone="warn">Gambling involves risk of loss. Play only with money you can afford to lose.</Callout>
      </Section>
    </InfoPage>
  );
}
