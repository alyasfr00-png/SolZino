import { Mark } from "@/components/Mark";
import { formatChance, formatSol, padRound, type Win } from "@/lib/game";

function Card({
  badge,
  badgeCls,
  win,
}: {
  badge: string;
  badgeCls: string;
  win: Win | null;
}) {
  return (
    <section className={`wr-card panel ${badgeCls}`}>
      {win ? (
        <>
          <div className="wr-round">ROUND <span>#{padRound(win.round)}</span></div>
          <div className="wr-body">
            <Mark name={win.name} hue={win.hue} size={56} pid={win.pid} src={win.pfp} />
            <div className="wr-name">
              <strong>{win.you ? `${win.name} (you)` : win.name}</strong>
              <span className={`wr-badge ${badgeCls}`}>{badge}</span>
            </div>
          </div>
          <div className="wr-stats">
            <div><span>Won</span><strong><svg className="sol" aria-hidden><use href="#sol" /></svg> {formatSol(win.payout)}</strong></div>
            <div><span>Chance</span><strong>{formatChance(win.chance)}</strong></div>
          </div>
        </>
      ) : (
        <p className="none">Nothing recorded yet.</p>
      )}
    </section>
  );
}

export function WinnerRail({ lastWin, luckiest }: { lastWin: Win | null; luckiest: Win | null }) {
  return (
    <div className="wr-col">
      <Card badge="LAST WINNER" badgeCls="last" win={lastWin} />
      <Card badge="LUCK OF THE DAY" badgeCls="lucky" win={luckiest} />
    </div>
  );
}
