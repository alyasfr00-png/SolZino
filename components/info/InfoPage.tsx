import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/LogoMark";

export const INFO_LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/fairness", label: "Provably fair" },
  { href: "/faq", label: "FAQ" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/responsible-gambling", label: "Responsible gambling" },
];

export function InfoPage({
  eyebrow,
  title,
  intro,
  updated,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <div className="legal">
      <header className="info-top">
        <Link href="/" className="brand" aria-label="Back to Solzino">
          <span className="logo" aria-hidden><LogoMark /></span>
          <span className="wordmark"><span>SOL</span><span className="zino">ZINO</span></span>
        </Link>
        <Link href="/" className="info-back">Back to the casino</Link>
      </header>
      <div className="info-wrap">
        <nav className="info-nav panel" aria-label="Information pages">
          {INFO_LINKS.map((l) => (
            <Link key={l.href} href={l.href}>{l.label}</Link>
          ))}
        </nav>
        <main className="info-main panel">
          <p className="info-eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="info-intro">{intro}</p>
          {updated && <p className="info-updated">Last updated {updated}</p>}
          {children}
        </main>
      </div>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="info-sec">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Callout({ tone = "info", children }: { tone?: "info" | "warn" | "ok"; children: ReactNode }) {
  return <div className={`info-callout ${tone}`}>{children}</div>;
}
