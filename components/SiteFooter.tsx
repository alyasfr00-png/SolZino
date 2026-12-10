import Link from "next/link";
import { LogoMark } from "@/components/LogoMark";
import { INFO_LINKS } from "@/components/info/InfoPage";

const DISCORD = "https://discord.gg/NCJ6uyCUHH";
const X = "https://x.com/SolZinoDotApp";

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="site-foot-top">
        <span className="brand">
          <span className="logo" aria-hidden>
            <LogoMark />
          </span>
          <span className="wordmark"><span>SOL</span><span className="zino">ZINO</span></span>
        </span>
        <span className="site-foot-sep" aria-hidden />
        <a className="site-soc" href={DISCORD} target="_blank" rel="noopener noreferrer" aria-label="Join our Discord">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
            <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.3 18.3 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.4C.6 9 -.2 13.5.2 18a19.9 19.9 0 0 0 6 3l1.3-2.1a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.1 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.9 19.9 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.6ZM8.5 15.3c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm7 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Z" />
          </svg>
        </a>
        <a className="site-soc" href={X} target="_blank" rel="noopener noreferrer" aria-label="Follow us on X">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
            <path d="M18.2 2.2h3.4l-7.4 8.5 8.7 11.5h-6.8l-5.3-7-6.1 7H1.3l7.9-9.1L.9 2.2h7l4.8 6.4 5.5-6.4Zm-1.2 18h1.9L6.9 4.1H4.9L17 20.2Z" />
          </svg>
        </a>
      </div>
      <nav className="site-foot-links" aria-label="Legal and help">
        {INFO_LINKS.map((l) => (
          <Link key={l.href} href={l.href}>{l.label}</Link>
        ))}
      </nav>
      <p>
        Solzino is an on-chain Solana casino with two games. In the jackpot, every round is one pot and one winner, and your chance of winning is your share of the pot.
        In Blackjack you play one on one against another player for the same stake: highest hand without going over 21 wins, a bust waits for the other player to finish, and a tie refunds both stakes.
        Every round and every deck is provably fair, so anyone can check the result afterwards. Play from your wallet in seconds, use tip vouchers in either game, and winnings are paid straight to your wallet.
        Tip other players, watch the live winners, and track your wagered total and net profit on your profile, with a chart for each game.
      </p>
      <p className="site-foot-risk">Gambling involves risk of loss. Play only with money you can afford to lose. 18+ only.</p>
    </footer>
  );
}
