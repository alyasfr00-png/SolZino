import { useEffect, type RefObject } from "react";

/**
 * Curves the jackpot reel into a 3D drum: every frame each card gets --d (its offset from the
 * pointer, -1 left edge .. 1 right edge) and --a (|d|). CSS turns those into a rotation and depth.
 * Uses CSS variables only, so it never fights the spin's translate or the cards' own transforms.
 */
export function useReel3D(reelRef: RefObject<HTMLElement | null>, trackRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const reel = reelRef.current;
      const track = trackRef.current;
      if (!reel || !track) return;
      const half = reel.clientWidth / 2 || 1;
      const tf = getComputedStyle(track).transform;
      const tx = tf && tf !== "none" ? new DOMMatrixReadOnly(tf).m41 : 0;
      const cards = track.children;
      for (let i = 0; i < cards.length; i++) {
        const el = cards[i] as HTMLElement & { _d?: number };
        const center = tx + el.offsetLeft + el.offsetWidth / 2;
        const d = Math.max(-1.4, Math.min(1.4, center / half));
        const r = Math.round(d * 1000) / 1000;
        if (el._d === r) continue;
        el._d = r;
        el.style.setProperty("--d", String(r));
        el.style.setProperty("--a", String(Math.abs(r)));
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reelRef, trackRef]);
}
