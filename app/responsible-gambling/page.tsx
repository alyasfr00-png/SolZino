import type { Metadata } from "next";
import { Callout, InfoPage, Section } from "@/components/info/InfoPage";

export const metadata: Metadata = { title: "Responsible Gambling | Solzino" };

const HELP = [
  { name: "BeGambleAware", url: "https://www.begambleaware.org", note: "Free advice and support (UK and worldwide)" },
  { name: "Gamblers Anonymous", url: "https://www.gamblersanonymous.org", note: "Peer support groups" },
  { name: "National Council on Problem Gambling", url: "https://www.ncpgambling.org", note: "24/7 helpline and chat (US)" },
  { name: "GamCare", url: "https://www.gamcare.org.uk", note: "Support and counselling" },
];

export default function Responsible() {
  return (
    <InfoPage
      eyebrow="Your safety"
      title="Responsible gambling"
      intro="Gambling should be entertainment, never a way to make money or solve money problems."
    >
      <Callout tone="warn">
        <strong>Gambling involves risk of loss.</strong> You can lose all the money you stake. Play only with money you can afford to lose.
      </Callout>
      <Section title="Keep it healthy">
        <ul>
          <li>Set a budget before you play and stick to it.</li>
          <li>Never chase losses. A loss does not make the next bet more likely to win.</li>
          <li>Do not gamble with rent, bills, savings or borrowed money.</li>
          <li>Take breaks. Do not play when tired, upset or drunk.</li>
          <li>Keep track of time and money. Your profile shows your wagered total and net profit.</li>
        </ul>
      </Section>
      <Section title="Signs of a problem">
        <ul>
          <li>Betting more than you planned, or for longer than you planned.</li>
          <li>Hiding your gambling or lying about it.</li>
          <li>Feeling anxious, irritable or guilty about it.</li>
          <li>Needing to bet bigger amounts to feel the same excitement.</li>
        </ul>
      </Section>
      <Section title="Need to stop?">
        <p>If you want a break or a permanent exclusion, ask us on <a href="https://discord.gg/NCJ6uyCUHH" target="_blank" rel="noopener noreferrer">Discord</a> and we will close your access. You must be 18 or older, or the legal age where you live, to play.</p>
      </Section>
      <Section title="Free, confidential help">
        <div className="info-cards">
          {HELP.map((h) => (
            <a key={h.name} className="info-card" href={h.url} target="_blank" rel="noopener noreferrer">
              <strong>{h.name}</strong>
              <span>{h.note}</span>
            </a>
          ))}
        </div>
      </Section>
    </InfoPage>
  );
}
