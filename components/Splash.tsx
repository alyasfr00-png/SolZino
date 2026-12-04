"use client";

import { LogoMark } from "@/components/LogoMark";

/** Short branded intro. Pure CSS so it paints with the first HTML and clears itself in ~1.2s. */
export function Splash() {
  return (
    <div className="splash" aria-hidden>
      <div className="splash-in">
        <span className="logo splash-logo">
          <LogoMark />
        </span>
        <span className="wordmark splash-word"><span>SOL</span><span className="zino">ZINO</span></span>
        <i className="splash-bar" />
      </div>
    </div>
  );
}
