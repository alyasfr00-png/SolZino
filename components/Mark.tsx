"use client";

import { useContext } from "react";
import { ProfileContext } from "@/components/ProfileContext";

/** Default profile picture: gradient disc with up to 2 initials. */
export function Mark({
  name,
  hue,
  size = 36,
  pid,
  src,
}: {
  name: string;
  hue: number;
  size?: number;
  pid?: string;
  src?: string | null;
}) {
  const { open } = useContext(ProfileContext);

  const initials = (name || "?")
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

  const pic = src ? (
    <span
      className="mark"
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${src})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
      role="img"
      aria-label={`${name} profile picture`}
    />
  ) : (
    <span
      className="mark"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        background: `linear-gradient(160deg, hsl(${hue} 62% 56%), hsl(${(hue + 28) % 360} 55% 28%))`,
      }}
      role="img"
      aria-label={`${name} profile picture`}
    >
      {initials}
    </span>
  );

  if (!pid) return pic;
  return (
    <button
      type="button"
      className="pfp"
      onClick={() => open({ pid, name, hue })}
      aria-label={`View ${name}'s profile`}
    >
      {pic}
    </button>
  );
}
