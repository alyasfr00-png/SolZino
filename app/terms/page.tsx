import type { Metadata } from "next";
import { Callout, InfoPage, Section } from "@/components/info/InfoPage";

export const metadata: Metadata = { title: "Terms of Service | Solzino" };

export default function Terms() {
  return (
    <InfoPage
      eyebrow="Legal"
      title="Terms of Service"
      intro="The rules for using Solzino. By connecting a wallet or placing a bet you agree to them."
      updated="December 2026"
    >
      <Section title="1. Who can play">
        <ul>
          <li>You must be at least 18 years old, or the legal age for gambling where you live if that is higher.</li>
          <li>You must be allowed to gamble online where you are. Online gambling is restricted or banned in some places, and it is your job to check your local law.</li>
          <li>We do not offer the service to people in jurisdictions where it is prohibited, or to anyone on a sanctions list. We may block access from those regions.</li>
          <li>One person, one account. Using multiple accounts, bots or scripts to gain an edge is not allowed.</li>
        </ul>
      </Section>
      <Section title="2. How bets work">
        <p><strong>Jackpot.</strong> Each round is one pot. Players add SOL to the pot, and your chance of winning is your share of it. One winner takes the pot minus the house fee.</p>
        <p><strong>PvP Blackjack.</strong> You play one on one against another player for the same stake. The highest hand without going over 21 wins. A bust waits for the other player to finish. A tie refunds both stakes. A player who does nothing for 45 seconds is stood automatically.</p>
        <p>A bet is final once it is confirmed. Bets cannot be changed or taken back after a round locks. A blackjack match that is still waiting for an opponent can be cancelled for a full refund.</p>
        <p><strong>Coinflip.</strong> A 50/50 match between two players for the same stake. The creator picks heads or tails and the joiner gets the other side. The winner takes the pot minus the house fee. A match that is still waiting for an opponent can be cancelled by its creator for a full refund.</p>
      </Section>
      <Section title="3. House edge and fees">
        <p>Solzino keeps a <strong>10% fee</strong> on the pot of a won jackpot round, blackjack match, coinflip or Rock Paper Scissors match. The winner receives the other 90%. A blackjack tie is refunded in full with no fee. There are no deposit fees from us. Solana network fees apply to your own transactions and are paid to the network, not to us.</p>
      </Section>
      <Section title="4. Account and wallet rules">
        <ul>
          <li>You sign in with Privy, which can create a Solana wallet for you. You are responsible for keeping your login and any wallet keys safe. We cannot recover lost access or reverse blockchain transactions.</li>
          <li>Only send SOL on the Solana network. Funds sent on another network or to a wrong address cannot be recovered.</li>
          <li>Deposits are credited after the transaction confirms. Withdrawals are paid to your wallet and may be capped per request.</li>
          <li>Tips and vouchers move value between players. Tips are final.</li>
          <li>Do not abuse chat, harass players, exploit bugs or attack the service. We may mute, suspend or ban accounts that do, and may withhold winnings obtained by cheating.</li>
        </ul>
      </Section>
      <Section title="5. Maintenance and availability">
        <p>We may pause the service for maintenance or technical problems. Rounds in progress are completed or refunded. We do not promise uninterrupted service.</p>
      </Section>
      <Section title="6. Risk and liability">
        <p>Gambling can lead to losing everything you stake. The service is provided as is, without warranties. To the extent the law allows, we are not liable for losses from gambling, blockchain faults, wallet compromise or network outages.</p>
        <Callout tone="warn">Only play with money you can afford to lose. See our <a href="/responsible-gambling">Responsible gambling</a> page.</Callout>
      </Section>
      <Section title="7. Changes and contact">
        <p>We may update these terms. The date above shows the latest version, and continued use means you accept it. Questions go to us on <a href="https://discord.gg/NCJ6uyCUHH" target="_blank" rel="noopener noreferrer">Discord</a>.</p>
      </Section>
    </InfoPage>
  );
}
