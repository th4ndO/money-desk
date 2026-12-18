"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** What each spotlight says, keyed by the element's data-tour value. */
const TIPS: Record<string, string> = {
  "today-hero": "Left in pocket: what this cycle still has to pay and spend.",
  "next-cycle": "Tap the next month to put money into it before it starts.",
  "plan-add":
    "Add what you expect to spend today. It's held from the envelope it picks.",
  "plan-room":
    "Your room for the day: envelope money spread over the days left.",
  "log-form": "Amount, envelope, done. The category follows your note.",
  "split-form":
    "Type what came in or what's in the bank, and see where it should go.",
  bank: "Type your real bank balance once a week to catch anything not logged.",
  "insights-improve":
    "Up to four things to work on, biggest first, with where the advice comes from.",
  "insights-guide": "How this cycle compares with the 50/30/20 guide.",
  "today-plan": "Today's plan at a glance.",
};

/**
 * Opened with ?tour=key from the guide: dims the page, rings the matching
 * [data-tour] element and says what it's for. Tap anywhere to close.
 */
export function TourSpotlight() {
  const pathname = usePathname();
  const [tip, setTip] = useState<{ key: string; rect: DOMRect } | null>(null);

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("tour");
    if (!key || !TIPS[key]) return;
    let tries = 0;
    let el: Element | null = null;
    const find = () => {
      el = document.querySelector(`[data-tour="${CSS.escape(key)}"]`);
      if (!el && tries++ < 20) return void setTimeout(find, 100);
      if (!el) return;
      el.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
      el.classList.add("tour-focus");
      setTimeout(
        () => el && setTip({ key, rect: el.getBoundingClientRect() }),
        450,
      );
    };
    find();
    const close = () => {
      el?.classList.remove("tour-focus");
      setTip(null);
    };
    const onScroll = () =>
      el &&
      setTip((t) => (t ? { ...t, rect: el!.getBoundingClientRect() } : t));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", close, { once: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", close);
      el?.classList.remove("tour-focus");
    };
  }, [pathname]);

  if (!tip) return null;
  const below = tip.rect.bottom + 120 < window.innerHeight;
  return (
    <div
      role="status"
      className="tour-bubble"
      style={
        below
          ? { top: tip.rect.bottom + 12 }
          : { bottom: Math.max(12, window.innerHeight - tip.rect.top + 12) }
      }
    >
      {TIPS[tip.key]}
      <span className="mt-1 block text-xs opacity-75">
        Tap anywhere to close
      </span>
    </div>
  );
}
