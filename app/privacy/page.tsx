import type { Metadata } from "next";
import { Callout, InfoPage, Section } from "@/components/info/InfoPage";

export const metadata: Metadata = { title: "Privacy Policy | Solzino" };

export default function Privacy() {
  return (
    <InfoPage
      eyebrow="Legal"
      title="Privacy Policy"
      intro="What we collect, why, and who else sees it. We keep it to what the casino needs to run."
      updated="December 2026"
    >
      <Section title="What we collect">
        <ul>
          <li><strong>Login data via Privy.</strong> When you sign in, Privy handles authentication and may process your email address, social account or wallet. We receive an account ID and, where you used one, your login method. Privy also creates or links your Solana wallet address.</li>
          <li><strong>Wallet and game activity.</strong> Your wallet address, deposits, withdrawals, bets, results, tips, wagered total and net profit. Blockchain transactions are public by nature.</li>
          <li><strong>Profile.</strong> Your username and profile picture, and the messages you post in chat.</li>
          <li><strong>Technical data.</strong> IP address and basic request logs, used for security and abuse prevention.</li>
        </ul>
      </Section>
      <Section title="How we use it">
        <ul>
          <li>To run your account, settle bets and send payouts.</li>
          <li>To show leaderboards, live winners and your own stats.</li>
          <li>To prevent fraud, bots, multiple accounts and abuse, and to enforce our Terms.</li>
          <li>To meet legal obligations when they apply.</li>
        </ul>
      </Section>
      <Section title="Who we share it with">
        <p>We do not sell your data. We share it only with:</p>
        <ul>
          <li><strong>Privy</strong>, for login and wallet services, under its own privacy policy.</li>
          <li><strong>Infrastructure providers</strong>, such as hosting and Solana RPC providers, who process data for us.</li>
          <li><strong>Authorities</strong>, when the law requires it.</li>
        </ul>
        <p>Your username, picture, chat messages, bets and results are visible to other players. Anything you do on the Solana blockchain is public and cannot be deleted.</p>
      </Section>
      <Section title="Cookies and tracking">
        <p>We use only what is needed to keep you signed in: Privy session tokens and local browser storage for your settings, such as sound. We do not use advertising cookies or sell tracking data. If we add analytics, we will list it here.</p>
      </Section>
      <Section title="Your choices">
        <p>You can ask to see or delete the account data we hold, except what we must keep for legal or security reasons and what lives on the blockchain. Contact us on <a href="https://discord.gg/NCJ6uyCUHH" target="_blank" rel="noopener noreferrer">Discord</a>.</p>
      </Section>
      <Callout>This policy describes how the site works today and may change. Material changes will be reflected by the date above.</Callout>
    </InfoPage>
  );
}
