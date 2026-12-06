"use client";

import { useEffect, useState } from "react";
import { LogoMark } from "@/components/LogoMark";

/**
 * Short branded intro. Pure CSS so it paints with the first HTML and fades itself out in ~1.4s.
 * A timer also unmounts it, so a stalled CSS animation (throttled or battery-saver browsers)
 * can never leave a full-screen overlay on top of the app.
 */
export function Splash() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setGone(true), 2000);
    return () => window.clearTimeout(t);
  }, []);
  if (gone) return null;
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
