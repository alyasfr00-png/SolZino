import type { Metadata } from "next";
import { InfoPage } from "@/components/info/InfoPage";

export const metadata: Metadata = { title: "FAQ | Solzino" };

const QA: [string, React.ReactNode][] = [
  ["What does Solzino charge?", "A 10% fee on the pot of a won jackpot round, blackjack match, coinflip or Rock Paper Scissors match. A blackjack tie or a drawn Rock Paper Scissors match is refunded with no fee. Solana network fees are separate."],
  ["Can the casino rig a result?", <>No. Seeds are committed before play and revealed after, and a future block hash or the players&apos; own seeds feed in. See <a href="/fairness">Provably fair</a>.</>],
  ["Do I need a wallet?", "Signing in with Privy can create a Solana wallet for you. You can also withdraw to any Solana address."],
  ["What is the minimum bet?", "0.001 SOL. The maximum is set by the site and shown in the game."],
  ["Are the coinflip odds really 50/50?", <>Yes. The result comes from a committed seed and both players&apos; seeds, and heads or tails depends on whether a number is even or odd, so each side is exactly 50%. See <a href="/fairness">Provably fair</a>.</>],
  ["Can I cancel a coinflip?", "Yes, while it is still waiting for an opponent. The creator gets the stake back in full."],
  ["What happens if I go idle in blackjack?", "After 45 seconds without a move you are stood automatically."],
  ["What if my opponent busts and I bust too?", "If both players bust, the match is a tie and both stakes are refunded."],
  ["What if there is a problem mid-round?", "If the service pauses, rounds are completed or refunded. Ask us on Discord and include the round or match number."],
  ["Are my winnings paid automatically?", "Yes, winnings are paid to your wallet. Withdrawals may be capped per request."],
  ["Who can play?", <>Adults only, in places where online gambling is legal. Read the <a href="/terms">Terms</a>.</>],
  ["I think I am gambling too much.", <>Please stop and see <a href="/responsible-gambling">Responsible gambling</a> for free help. We can also close your access on request.</>],
];

export default function Faq() {
  return (
    <InfoPage eyebrow="Help" title="Frequently asked questions" intro="Quick answers. For anything else, find us on Discord.">
      <div className="info-faq">
        {QA.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </InfoPage>
  );
}
