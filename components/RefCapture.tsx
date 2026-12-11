"use client";

import { useEffect } from "react";
import { api } from "@/lib/api-client";
import { useSession } from "@/lib/session";

const KEY = "sz_ref";

/** Remembers a ?ref= code from the landing URL and ties it to the account once the player is signed in. */
export function RefCapture() {
  const { pid } = useSession();

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("ref");
    if (code && /^[0-9a-zA-Z_-]{4,40}$/.test(code)) localStorage.setItem(KEY, code);
  }, []);

  useEffect(() => {
    if (!pid) return;
    const code = localStorage.getItem(KEY);
    if (!code) return;
    localStorage.removeItem(KEY);
    void api("/api/growth", { method: "POST", body: { action: "attach", code } }).catch(() => {});
  }, [pid]);

  return null;
}
