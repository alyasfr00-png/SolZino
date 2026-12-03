"use client";

import { useContext, useEffect, useState } from "react";
import { ProfileContext } from "@/components/ProfileContext";

/** Default profile picture: a shaded silhouette on a gradient picked from the player's colour. */
export function Mark({ name, hue, size = 36, pid, src }: { name: string; hue: number; size?: number; pid?: string; src?: string | null }) {
  const { open } = useContext(ProfileContext);
  const [photo, setPhoto] = useState<string | null>(src ?? null);
  useEffect(() => {
    if (src) {
      setPhoto(src);
      return;
    }
    if (!pid) return;
    const read = () => setPhoto(localStorage.getItem(`solzino-pfp-${pid}`));
    read();
    window.addEventListener("solzino:pfp", read);
    return () => window.removeEventListener("solzino:pfp", read);
  }, [pid, src]);
  const pic = (src || photo) ? (
    <img className="mark photo" src={src || photo || ""} alt="" style={{ width: size, height: size }} />
  ) : (
    <span
      className="mark"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(160deg, hsl(${hue} 62% 56%), hsl(${(hue + 28) % 360} 55% 26%))`,
      }}
      role="img"
      aria-label={`${name} profile picture`}
    >
      <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden>
        <circle cx="20" cy="14.5" r="7" fill="rgba(255,255,255,.92)" />
        <path d="M6 40c.8-9 7-13.2 14-13.2S33.2 31 34 40z" fill="rgba(255,255,255,.88)" />
        <rect x="12.4" y="12.4" width="15.2" height="4.4" rx="2.2" fill="#120b2c" />
        <rect x="14" y="13.2" width="4" height="1" rx=".5" fill="rgba(255,255,255,.45)" />
      </svg>
    </span>
  );
  if (!pid) return pic;
  return (
    <button type="button" className="pfp" onClick={() => open({ pid, name, hue })} aria-label={`View ${name}'s profile`}>
      {pic}
    </button>
  );
}
