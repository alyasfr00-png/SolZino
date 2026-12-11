"use client";

import { Mark } from "@/components/Mark";

export type Duo = {
  creator: string; opponent: string | null;
  creatorPid: string | null; creatorHue: number | null; creatorPfp: string | null;
  opponentPid: string | null; opponentHue: number | null; opponentPfp: string | null;
};

/** Both players of a lobby row: creator, VS, and the opponent (or an empty slot while the game waits). */
export function DuoAvatars({ m, size = 40 }: { m: Duo; size?: number }) {
  return (
    <span className="bj-duo" aria-label={`${m.creator} versus ${m.opponent ?? "open seat"}`}>
      <span className="duo-ava"><Mark name={m.creator} hue={m.creatorHue ?? 0} size={size} src={m.creatorPfp} /></span>
      <i className="duo-vs">VS</i>
      <span className={`duo-ava${m.opponent ? "" : " open"}`}>
        {m.opponent ? <Mark name={m.opponent} hue={m.opponentHue ?? 0} size={size} src={m.opponentPfp} /> : <b aria-hidden>?</b>}
      </span>
    </span>
  );
}
