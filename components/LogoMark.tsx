import { useId } from "react";

/** Drawn 3D mark: crowned robot head. Not a photo. */
export function LogoMark() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="logo-svg" viewBox="0 0 72 72" aria-hidden>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4eeff" />
          <stop offset=".35" stopColor="#c4b0ff" />
          <stop offset=".7" stopColor="#6a47e8" />
          <stop offset="1" stopColor="#24105a" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".4" stopColor="#d9ccff" />
          <stop offset="1" stopColor="#7c5cff" />
        </linearGradient>
        <linearGradient id={`${id}v`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a0b3a" />
          <stop offset="1" stopColor="#070212" />
        </linearGradient>
        <radialGradient id={`${id}g`} cx="50%" cy="40%" r="55%">
          <stop offset="0" stopColor="#b9a0ff" stopOpacity=".9" />
          <stop offset="1" stopColor="#3a1878" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}f`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="4" stdDeviation="2" floodColor="#120828" floodOpacity=".7" />
        </filter>
      </defs>
      <ellipse cx="36" cy="64" rx="16" ry="4" fill="#140828" opacity=".55" />
      <circle cx="36" cy="34" r="26" fill={`url(#${id}g)`} />
      <path filter={`url(#${id}f)`} fill={`url(#${id}c)`} d="M22 22l5 8h4l5-10 5 10h4l5-8 2 14H20z" />
      <circle cx="36" cy="38" r="18" fill={`url(#${id}b)`} />
      <ellipse cx="28" cy="32" rx="7" ry="4" fill="#fff" opacity=".35" />
      <rect x="22" y="36" width="28" height="12" rx="6" fill={`url(#${id}v)`} />
      <path d="M26 42c1.2-2.4 3.2-3.4 5-3.4s3.6 1 4.6 3.2" fill="none" stroke="#c9b6ff" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M38.4 42c1-2.2 2.8-3.2 4.6-3.2s3.6 1 4.8 3.2" fill="none" stroke="#c9b6ff" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="31" cy="41.5" r="1.1" fill="#efe8ff" />
      <circle cx="43" cy="41.5" r="1.1" fill="#efe8ff" />
    </svg>
  );
}
