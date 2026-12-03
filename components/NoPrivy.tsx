"use client";

import { useEffect, useState, type ReactNode } from "react";

export function NoPrivy({ children }: { children: ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const open = () => setShow(true);
    window.addEventListener("solzino:login", open);
    return () => window.removeEventListener("solzino:login", open);
  }, []);
  return (
    <div className="me" style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <button type="button" className="signin" onClick={() => setShow((v) => !v)}>
        Sign in
      </button>
      {children}
      {show && (
        <div className="dd panel">
          <p>
            Email sign-in is off. Add NEXT_PUBLIC_PRIVY_APP_ID to .env.local and restart the dev server.
          </p>
        </div>
      )}
    </div>
  );
}
