"use client";

import { useEffect, useRef, useState } from "react";
import { Money } from "./Money";

/**
 * A rand amount that counts to its value: up from zero when the page opens,
 * and from the old figure to the new one after you log something. Without
 * motion (reduced-motion setting, or an automated test browser) it simply
 * shows the figure.
 */
export function CountUp({ cents, className, signed }: { cents: number; className?: string; signed?: boolean }) {
  const [moving, setMoving] = useState<number | null>(null);
  const previous = useRef(0);
  useEffect(() => {
    const from = previous.current;
    previous.current = cents;
    if (from === cents || navigator.webdriver || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now(), duration = 700;
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setMoving(t < 1 ? Math.round((from + (cents - from) * eased) / 100) * 100 : null);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [cents]);
  return <Money cents={moving ?? cents} className={className} signed={signed} />;
}
