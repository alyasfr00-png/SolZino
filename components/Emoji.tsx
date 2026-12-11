"use client";

import type { ReactNode } from "react";

/**
 * Solzino's own animated emojis: small vector drawings that loop forever (CSS keyframes in globals.css).
 * They travel through chat as `:name:` shortcodes, so the server only ever stores plain text.
 */
const G = ({ c, d = 0, children }: { c: string; d?: number; children: ReactNode }) => (
  <g className={c} style={d ? { animationDelay: `${d}s` } : undefined}>{children}</g>
);

/** The shared yellow face with a soft shade and highlight. */
const Face = ({ fill = "#ffcf3f", rim = "#c9800d", shade = "#f2a516" }: { fill?: string; rim?: string; shade?: string }) => (
  <>
    <circle cx="24" cy="24" r="21" fill={fill} stroke={rim} strokeWidth="2" />
    <path d="M8 29a18 18 0 0 0 32 0 21 21 0 0 1-32 0z" fill={shade} opacity=".55" />
    <ellipse cx="17" cy="11.500" rx="7" ry="3.200" fill="#fff" opacity=".42" />
  </>
);
const Eye = ({ x, y = 20, r = 3 }: { x: number; y?: number; r?: number }) => (
  <><ellipse cx={x} cy={y} rx={r} ry={r * 1.25} fill="#3a2406" /><circle cx={x - r * 0.35} cy={y - r * 0.5} r={r * 0.38} fill="#fff" /></>
);
const Spark = ({ x, y, s = 1, d = 0, fill = "#fff" }: { x: number; y: number; s?: number; d?: number; fill?: string }) => (
  <G c="a-twinkle" d={d}><path transform={`translate(${x} ${y}) scale(${s})`} d="M0-5C.8-1.500 1.500-.8 5 0 1.500.8.8 1.500 0 5-.8 1.500-1.500.8-5 0-1.500-.8-.8-1.500 0-5z" fill={fill} /></G>
);

export const EMOJIS: Record<string, { label: string; art: ReactNode }> = {
  fire: {
    label: "Fire",
    art: (
      <G c="a-flick">
        <path d="M24 4c2 7 11 11 11 22a11 11 0 0 1-22 0c0-5 2-8 4-10 0 4 2 6 4 6-2-6 0-12 3-18z" fill="#ff7a1a" stroke="#c2410c" strokeWidth="1.600" strokeLinejoin="round" />
        <G c="a-flick2"><path d="M24 20c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3-1-3 0-6 1-9z" fill="#ffd23f" /></G>
      </G>
    ),
  },
  rocket: {
    label: "Rocket",
    art: (
      <G c="a-bob">
        <G c="a-flick"><path d="M19 34c1 6 3 10 5 12 2-2 4-6 5-12z" fill="#ff9a2a" /><path d="M21.500 34c.5 3 1.500 5 2.500 6 1-1 2-3 2.500-6z" fill="#ffe27a" /></G>
        <path d="M24 3c6 5 8 13 7 24H17c-1-11 1-19 7-24z" fill="#f4f1ff" stroke="#6a4fd0" strokeWidth="1.800" strokeLinejoin="round" />
        <circle cx="24" cy="16" r="4" fill="#7c5cff" stroke="#4b32a8" strokeWidth="1.400" /><circle cx="22.800" cy="14.800" r="1.200" fill="#fff" />
        <path d="M17 22l-6 9 7-2zm14 0l6 9-7-2z" fill="#7c5cff" stroke="#4b32a8" strokeWidth="1.400" strokeLinejoin="round" />
      </G>
    ),
  },
  gem: {
    label: "Diamond",
    art: (
      <>
        <G c="a-pulse"><path d="M12 8h24l8 11-20 25L4 19z" fill="#4fd6ff" stroke="#1584b8" strokeWidth="1.800" strokeLinejoin="round" /></G>
        <path d="M4 19h40M17 8l-5 11 12 25 12-25-5-11M17 8l7 11 7-11M12 19l12 25" fill="none" stroke="#fff" strokeWidth="1.200" opacity=".7" strokeLinejoin="round" />
        <path d="M12 8h12l-7 11H4z" fill="#fff" opacity=".28" />
        <Spark x={38} y={9} s={1.300} /><Spark x={9} y={34} s={0.900} d={0.7} />
      </>
    ),
  },
  crown: {
    label: "Crown",
    art: (
      <>
        <G c="a-bob">
          <path d="M6 36L4 14l11 9 9-15 9 15 11-9-2 22z" fill="#ffc83a" stroke="#b9770a" strokeWidth="1.800" strokeLinejoin="round" />
          <rect x="6" y="34" width="36" height="6" rx="2" fill="#f0a21a" stroke="#b9770a" strokeWidth="1.600" />
          <circle cx="24" cy="30" r="2.600" fill="#ff4d6d" /><circle cx="14" cy="30" r="2" fill="#4fd6ff" /><circle cx="34" cy="30" r="2" fill="#4fd6ff" />
          <path d="M9 31l-1-9 5 4z" fill="#fff" opacity=".35" />
        </G>
        <Spark x={40} y={8} s={1.200} /><Spark x={7} y={9} s={0.900} d={0.8} />
      </>
    ),
  },
  heart: {
    label: "Heart",
    art: (
      <G c="a-beat">
        <path d="M24 42S5 30 5 17a10 10 0 0 1 19-4 10 10 0 0 1 19 4c0 13-19 25-19 25z" fill="#ff3d6b" stroke="#b81d45" strokeWidth="1.800" strokeLinejoin="round" />
        <path d="M11 15a5 5 0 0 1 6-5" fill="none" stroke="#fff" strokeWidth="2.400" strokeLinecap="round" opacity=".6" />
      </G>
    ),
  },
  lol: {
    label: "Laughing",
    art: (
      <G c="a-wig">
        <Face />
        <path d="M11 19q4-4 8 0M29 19q4-4 8 0" fill="none" stroke="#3a2406" strokeWidth="2.400" strokeLinecap="round" />
        <path d="M11 27h26c0 8-5 12-13 12s-13-4-13-12z" fill="#7a2b12" stroke="#3a2406" strokeWidth="1.800" strokeLinejoin="round" />
        <path d="M14 28h20v3H14z" fill="#fff" /><path d="M18 36q6 4 12 0-2-3-6-3t-6 3z" fill="#ff6b7a" />
        <G c="a-fall"><path d="M8 24c-2 3-2 5 0 6 2-1 2-3 0-6z" fill="#5ac8fa" /></G>
        <G c="a-fall" d={0.5}><path d="M40 24c-2 3-2 5 0 6 2-1 2-3 0-6z" fill="#5ac8fa" /></G>
      </G>
    ),
  },
  cry: {
    label: "Crying",
    art: (
      <>
        <Face />
        <path d="M10 15l8 2M38 15l-8 2" stroke="#3a2406" strokeWidth="2.200" strokeLinecap="round" />
        <Eye x={16} y={22} /><Eye x={32} y={22} />
        <path d="M16 36q8-7 16 0" fill="none" stroke="#3a2406" strokeWidth="2.600" strokeLinecap="round" />
        <G c="a-fall"><path d="M14 27c-2 4-2 6 0 7 2-1 2-3 0-7z" fill="#5ac8fa" stroke="#2a8fc0" strokeWidth=".8" /></G>
        <G c="a-fall" d={0.6}><path d="M34 27c-2 4-2 6 0 7 2-1 2-3 0-7z" fill="#5ac8fa" stroke="#2a8fc0" strokeWidth=".8" /></G>
      </>
    ),
  },
  cool: {
    label: "Cool",
    art: (
      <>
        <G c="a-bob">
          <Face />
          <path d="M6 18h36v3q0 8-8 8-6 0-8-7h-4q-2 7-8 7-8 0-8-8z" fill="#1b1230" stroke="#000" strokeWidth="1.200" strokeLinejoin="round" />
          <G c="a-glint"><path d="M12 20l5-2v3zM30 20l5-2v3z" fill="#fff" opacity=".55" /></G>
          <path d="M16 35q8 6 16 0" fill="none" stroke="#3a2406" strokeWidth="2.600" strokeLinecap="round" />
        </G>
      </>
    ),
  },
  eyes: {
    label: "Eyes",
    art: (
      <>
        <ellipse cx="15" cy="24" rx="10" ry="13" fill="#fff" stroke="#9a92ba" strokeWidth="2" />
        <ellipse cx="33" cy="24" rx="10" ry="13" fill="#fff" stroke="#9a92ba" strokeWidth="2" />
        <G c="a-look"><circle cx="15" cy="25" r="5" fill="#2a1a60" /><circle cx="33" cy="25" r="5" fill="#2a1a60" /><circle cx="13.500" cy="23" r="1.600" fill="#fff" /><circle cx="31.500" cy="23" r="1.600" fill="#fff" /></G>
      </>
    ),
  },
  skull: {
    label: "Skull",
    art: (
      <>
        <path d="M24 4C13 4 7 12 7 21c0 6 3 9 6 11v6h22v-6c3-2 6-5 6-11C41 12 35 4 24 4z" fill="#f4f1ff" stroke="#6b6491" strokeWidth="1.800" strokeLinejoin="round" />
        <ellipse cx="16" cy="22" rx="5" ry="6" fill="#1b1230" /><ellipse cx="32" cy="22" rx="5" ry="6" fill="#1b1230" />
        <G c="a-glint"><circle cx="16" cy="22" r="1.800" fill="#ff4d6d" /><circle cx="32" cy="22" r="1.800" fill="#ff4d6d" /></G>
        <path d="M24 28l-2.500 4h5z" fill="#1b1230" />
        <G c="a-jaw"><path d="M15 36v7h18v-7z" fill="#e6e1fa" stroke="#6b6491" strokeWidth="1.600" strokeLinejoin="round" /><path d="M20 37v6M24 37v6M28 37v6" stroke="#6b6491" strokeWidth="1.400" /></G>
      </>
    ),
  },
  hundred: {
    label: "100",
    art: (
      <G c="a-pulse">
        <text x="24" y="31" textAnchor="middle" fontSize="25" fontWeight="900" fontStyle="italic" fill="#ff3d52" stroke="#8d1022" strokeWidth="1" fontFamily="system-ui,sans-serif">100</text>
        <path d="M6 36q18 6 36-1M8 41q16 4 32-1" fill="none" stroke="#ff3d52" strokeWidth="2.600" strokeLinecap="round" />
      </G>
    ),
  },
  clover: {
    label: "Lucky clover",
    art: (
      <>
        <G c="a-spin">
          <g fill="#2fcf6a" stroke="#168a3f" strokeWidth="1.600" strokeLinejoin="round">
            <path d="M24 24C16 20 14 10 20 7c4-2 8 1 4 6 0-5 8-6 8-1 0 4-6 6-8 12z" /><path d="M24 24c4-8 14-10 17-4 2 4-1 8-6 4 5 0 6 8 1 8-4 0-6-6-12-8z" />
            <path d="M24 24c8 4 10 14 4 17-4 2-8-1-4-6 0 5-8 6-8 1 0-4 6-6 8-12z" /><path d="M24 24c-4 8-14 10-17 4-2-4 1-8 6-4-5 0-6-8-1-8 4 0 6 6 12 8z" />
          </g>
          <circle cx="24" cy="24" r="2.600" fill="#9af5b8" />
        </G>
        <Spark x={39} y={8} s={1.100} fill="#fff6a8" />
      </>
    ),
  },
  seven: {
    label: "Lucky seven",
    art: (
      <>
        <rect x="6" y="5" width="36" height="38" rx="8" fill="#1b1230" stroke="#7c5cff" strokeWidth="2" />
        <G c="a-bounce"><text x="24" y="37" textAnchor="middle" fontSize="34" fontWeight="900" fill="#ff3d52" stroke="#fff" strokeWidth="1.200" fontFamily="Georgia,serif">7</text></G>
        <G c="a-sweep"><path d="M-6 5l6 0 -12 38h-6z" fill="#fff" opacity=".25" /></G>
      </>
    ),
  },
  dice: {
    label: "Dice",
    art: (
      <G c="a-roll">
        <rect x="7" y="7" width="34" height="34" rx="8" fill="#f4f1ff" stroke="#6b6491" strokeWidth="2" />
        <rect x="9" y="9" width="30" height="12" rx="6" fill="#fff" opacity=".6" />
        <g fill="#2a1a60"><circle cx="16" cy="16" r="3" /><circle cx="32" cy="16" r="3" /><circle cx="24" cy="24" r="3" /><circle cx="16" cy="32" r="3" /><circle cx="32" cy="32" r="3" /></g>
      </G>
    ),
  },
  sol: {
    label: "SOL coin",
    art: (
      <G c="a-flip">
        <circle cx="24" cy="24" r="21" fill="#1b1230" stroke="#9b6bff" strokeWidth="2.400" />
        <circle cx="24" cy="24" r="16.500" fill="none" stroke="#5b3fc0" strokeWidth="1.200" />
        <path d="M14 17h19l-3 4H11zM14 26h19l-3 4H11zM17 35h19l-3 4H14z" transform="translate(1 -3)" fill="#7ef0c0" />
        <path d="M14 17h19l-3 4H11z" transform="translate(1 -3)" fill="#9b6bff" />
      </G>
    ),
  },
  moon: {
    label: "To the moon",
    art: (
      <>
        <G c="a-bob"><path d="M30 5a19 19 0 1 0 13 28A15 15 0 0 1 30 5z" fill="#ffe27a" stroke="#c9980d" strokeWidth="1.800" strokeLinejoin="round" /><circle cx="17" cy="28" r="3" fill="#e6c250" /><circle cx="24" cy="38" r="2" fill="#e6c250" /><circle cx="12" cy="18" r="2" fill="#e6c250" /></G>
        <Spark x={39} y={12} s={1.300} fill="#fff6a8" /><Spark x={43} y={25} s={0.900} d={0.6} fill="#fff6a8" /><Spark x={32} y={6} s={0.800} d={1.200} fill="#fff6a8" />
      </>
    ),
  },
  money: {
    label: "Money bag",
    art: (
      <G c="a-bounce">
        <path d="M16 8l4 5h8l4-5q-8-3-16 0z" fill="#d9a028" stroke="#8d610a" strokeWidth="1.600" strokeLinejoin="round" />
        <path d="M20 13C8 20 5 30 8 37c3 6 10 7 16 7s13-1 16-7c3-7 0-17-12-24z" fill="#35c97a" stroke="#168a4c" strokeWidth="1.800" strokeLinejoin="round" />
        <rect x="19" y="11" width="10" height="3.500" rx="1.700" fill="#ffd23f" stroke="#8d610a" strokeWidth="1.200" />
        <text x="24" y="37" textAnchor="middle" fontSize="19" fontWeight="900" fill="#fff" fontFamily="system-ui,sans-serif">$</text>
        <path d="M11 27q1-6 5-9" fill="none" stroke="#fff" strokeWidth="2.200" strokeLinecap="round" opacity=".5" />
      </G>
    ),
  },
  angry: {
    label: "Angry",
    art: (
      <G c="a-shake">
        <Face fill="#ff7a5a" rim="#b13318" shade="#e0452a" />
        <path d="M9 14l11 5M39 14l-11 5" stroke="#3a1006" strokeWidth="3" strokeLinecap="round" />
        <Eye x={16} y={24} r={2.600} /><Eye x={32} y={24} r={2.600} />
        <path d="M15 37q9-7 18 0" fill="none" stroke="#3a1006" strokeWidth="2.800" strokeLinecap="round" />
      </G>
    ),
  },
  love: {
    label: "In love",
    art: (
      <>
        <Face />
        <G c="a-beat"><path d="M16 17c-4-3-8 1-5 5l5 5 5-5c3-4-1-8-5-5z" fill="#ff3d6b" stroke="#b81d45" strokeWidth="1.200" strokeLinejoin="round" /><path d="M32 17c-4-3-8 1-5 5l5 5 5-5c3-4-1-8-5-5z" fill="#ff3d6b" stroke="#b81d45" strokeWidth="1.200" strokeLinejoin="round" /></G>
        <path d="M15 32q9 9 18 0" fill="none" stroke="#3a2406" strokeWidth="2.600" strokeLinecap="round" />
        <G c="a-float"><path d="M40 12c-2-2-5 0-3 3l3 3 3-3c2-3-1-5-3-3z" fill="#ff8aa8" /></G>
        <G c="a-float" d={0.9}><path d="M6 14c-2-2-5 0-3 3l3 3 3-3c2-3-1-5-3-3z" fill="#ff8aa8" /></G>
      </>
    ),
  },
  sleep: {
    label: "Sleepy",
    art: (
      <>
        <Face />
        <path d="M10 21q5 4 10 0M28 21q5 4 10 0" fill="none" stroke="#3a2406" strokeWidth="2.400" strokeLinecap="round" />
        <G c="a-breathe"><ellipse cx="24" cy="35" rx="4" ry="3" fill="#7a2b12" stroke="#3a2406" strokeWidth="1.400" /></G>
        <G c="a-float"><text x="34" y="14" fontSize="11" fontWeight="900" fill="#9b8cff" fontFamily="system-ui,sans-serif">z</text></G>
        <G c="a-float" d={0.8}><text x="39" y="9" fontSize="8" fontWeight="900" fill="#b9acff" fontFamily="system-ui,sans-serif">z</text></G>
      </>
    ),
  },
  wow: {
    label: "Wow",
    art: (
      <G c="a-pop">
        <Face />
        <path d="M9 12q5-4 10-1M29 11q5-3 10 1" fill="none" stroke="#3a2406" strokeWidth="2.200" strokeLinecap="round" />
        <G c="a-blink"><Eye x={16} y={21} r={3.400} /><Eye x={32} y={21} r={3.400} /></G>
        <G c="a-breathe"><ellipse cx="24" cy="35" rx="5" ry="6" fill="#7a2b12" stroke="#3a2406" strokeWidth="1.800" /></G>
      </G>
    ),
  },
  rich: {
    label: "Rich",
    art: (
      <>
        <Face />
        <G c="a-flip"><circle cx="16" cy="20" r="6" fill="#ffd23f" stroke="#b9770a" strokeWidth="1.400" /><text x="16" y="24" textAnchor="middle" fontSize="9" fontWeight="900" fill="#8d610a" fontFamily="system-ui,sans-serif">$</text></G>
        <G c="a-flip" d={0.4}><circle cx="32" cy="20" r="6" fill="#ffd23f" stroke="#b9770a" strokeWidth="1.400" /><text x="32" y="24" textAnchor="middle" fontSize="9" fontWeight="900" fill="#8d610a" fontFamily="system-ui,sans-serif">$</text></G>
        <path d="M12 30h24c0 7-5 11-12 11s-12-4-12-11z" fill="#7a2b12" stroke="#3a2406" strokeWidth="1.800" strokeLinejoin="round" /><path d="M13 31h22v3H13z" fill="#fff" />
        <Spark x={42} y={8} s={1} d={0.3} />
      </>
    ),
  },
  gg: {
    label: "GG",
    art: (
      <G c="a-pulse">
        <rect x="3" y="9" width="42" height="30" rx="10" fill="#7c5cff" stroke="#4b32a8" strokeWidth="2" />
        <path d="M14 39l-3 6 9-6z" fill="#7c5cff" stroke="#4b32a8" strokeWidth="1.600" strokeLinejoin="round" />
        <rect x="6" y="11" width="36" height="9" rx="4.500" fill="#fff" opacity=".22" />
        <text x="24" y="32" textAnchor="middle" fontSize="19" fontWeight="900" fontStyle="italic" fill="#fff" fontFamily="system-ui,sans-serif">GG</text>
      </G>
    ),
  },
};

export const EMOJI_NAMES = Object.keys(EMOJIS);

export function Emoji({ name, size = 22 }: { name: string; size?: number }) {
  const e = EMOJIS[name];
  if (!e) return <>{`:${name}:`}</>;
  return (
    <svg className="em" width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={e.label}>
      {e.art}
    </svg>
  );
}

const CODE = /:([a-z0-9]+):/g;

/** Chat text with `:name:` swapped for the animated emoji. A message of only emoji (up to 4) is shown large. */
export function RichText({ text }: { text: string }) {
  const found = [...text.matchAll(CODE)].filter((m) => EMOJIS[m[1]]);
  if (found.length === 0) return <>{text}</>;
  const rest = text.replace(CODE, (all, n) => (EMOJIS[n] ? "" : all)).trim();
  const size = !rest && found.length <= 4 ? 44 : 22;
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of found) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    out.push(<Emoji key={i} name={m[1]} size={size} />);
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}
