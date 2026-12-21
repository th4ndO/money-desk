"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

interface Stop {
  /** The page it happens on (path only). */
  path: string;
  /** The [data-tour] element to light up. When it isn't on the page, the note shows on its own. */
  target: string;
  title: string;
  body: string;
  /** Said instead of body when the element isn't there today. */
  missing?: string;
}

/** The walk through the app, in the order money moves through it. */
export const TOUR: Stop[] = [
  { path: "/", target: "today-hero", title: "Your month at a glance", body: "What's left to spend this cycle, and a safe amount for each day." },
  {
    path: "/",
    target: "today-todo",
    title: "Your to-do list",
    body: "Anything that needs a tap shows here, most urgent first: bills due, money to give a job, last month's leftover.",
    missing: "Nothing needs you right now. When a bill is due or money is waiting, it shows here on Today.",
  },
  { path: "/", target: "today-quick", title: "Shortcuts", body: "Give money jobs, split a payment, check your bank or record income." },
  { path: "/", target: "nav-log", title: "Log what you spend", body: "Tap + whenever you spend. It takes a few seconds." },
  { path: "/log", target: "log-form", title: "Amount, envelope, done", body: "Pick the envelope it came from. The category fills itself in from what you type." },
  { path: "/plan", target: "plan-room", title: "Plan your day", body: "Your room for today: envelope money shared over the days left." },
  { path: "/plan", target: "plan-add", title: "Add what you expect to spend", body: "It's held from the right envelope. Tick it when it happens and it's logged for you." },
  { path: "/allocate", target: "allocate-ready", title: "Give every rand a job", body: "Money that comes in waits here. Send it to bills, envelopes, savings, or next month." },
  { path: "/insights", target: "insights-guide", title: "How you're doing", body: "Your needs, wants and savings next to the 50/30/20 guide." },
  {
    path: "/insights",
    target: "insights-improve",
    title: "Where to improve",
    body: "Up to four things to work on, biggest first. Tap Why? to see where the advice comes from.",
  },
  { path: "/", target: "bank", title: "Weekly bank check", body: "Once a week, type what your bank shows. Money Desk spots anything you didn't log." },
  { path: "/settings", target: "settings-notify", title: "Morning reminders", body: "A short note at about 7am when a bill is due or plans are waiting. You're all set." },
];

const KEY = "md-tour-step";
const EVENT = "md-tour-start";

/** Starts the tour from the first stop, from anywhere in the app. */
export function startTour() {
  try {
    sessionStorage.setItem(KEY, "0");
  } catch {
    // Private mode: the tour still runs, but won't survive a reload.
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: 0 }));
}

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A guided walk through the real app: it opens each page in turn, dims it,
 * lights up one part and says what it's for, with Back and Next. Lives in the
 * app layout so it carries on across pages (and a reload) until it's ended.
 */
export function GuidedTour() {
  const pathname = usePathname();
  const router = useRouter();
  const [step, setStep] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [found, setFound] = useState<boolean | null>(null);
  const el = useRef<Element | null>(null);
  const next = useRef<HTMLButtonElement>(null);

  // Pick up a tour already under way (after moving page or reloading), or a new start.
  useEffect(() => {
    const read = () => {
      try {
        const v = sessionStorage.getItem(KEY);
        const n = v === null ? null : Number(v);
        return n !== null && Number.isInteger(n) && n >= 0 && n < TOUR.length ? n : null;
      } catch {
        return null;
      }
    };
    void Promise.resolve().then(() => setStep((s) => s ?? read()));
    const onStart = (e: Event) => setStep((e as CustomEvent<number>).detail);
    window.addEventListener(EVENT, onStart);
    return () => window.removeEventListener(EVENT, onStart);
  }, []);

  const go = useCallback((n: number | null) => {
    try {
      if (n === null) sessionStorage.removeItem(KEY);
      else sessionStorage.setItem(KEY, String(n));
    } catch {
      // Kept in memory only.
    }
    setStep(n);
  }, []);

  const stop = step === null ? null : TOUR[step];

  // Open the stop's page, then find and light up its part.
  useEffect(() => {
    if (!stop) return;
    if (pathname !== stop.path) {
      router.push(stop.path);
      return;
    }
    let cancelled = false;
    let tries = 0;
    const clear = () => {
      el.current?.classList.remove("tour-lit");
      el.current = null;
    };
    // Follow the lit part every frame (scrolling, late-loading content), updating only when it moves.
    let frame = 0;
    const follow = () => {
      if (cancelled) return;
      const r = el.current?.getBoundingClientRect();
      if (r) setRect((old) => (old && Math.abs(old.top - r.top) < 0.5 && Math.abs(old.left - r.left) < 0.5 && Math.abs(old.height - r.height) < 0.5 && Math.abs(old.width - r.width) < 0.5 ? old : r));
      frame = requestAnimationFrame(follow);
    };
    const find = () => {
      if (cancelled) return;
      const found = document.querySelector(`main [data-tour="${CSS.escape(stop.target)}"], nav [data-tour="${CSS.escape(stop.target)}"]`);
      // Wait for the page to finish loading (its heading shows when it has).
      if ((!found || !document.querySelector("main h1")) && tries++ < 30) return void setTimeout(find, 100);
      clear();
      if (!found) {
        setRect(null);
        setFound(false);
        return;
      }
      el.current = found;
      found.classList.add("tour-lit");
      found.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
      setFound(true);
      frame = requestAnimationFrame(follow);
    };
    void Promise.resolve().then(() => {
      setFound(null);
      setRect(null);
      find();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      clear();
    };
  }, [stop, pathname, router]);

  // Keys: arrows move, Escape ends. Focus goes to Next so Enter moves on.
  useEffect(() => {
    if (step === null || found === null) return;
    next.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") go(null);
      else if (e.key === "ArrowRight") go(step + 1 < TOUR.length ? step + 1 : null);
      else if (e.key === "ArrowLeft" && step > 0) go(step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, found, go]);

  if (!stop || step === null || found === null || pathname !== stop.path) return null;
  const last = step === TOUR.length - 1;
  const finish = () => {
    go(null);
    router.push("/");
  };

  // Below the lit part when there's room, otherwise above it; centred when it isn't on the page.
  let style: React.CSSProperties = { top: "50%", transform: "translateY(-50%)" };
  if (found && rect) {
    const room = window.innerHeight;
    style = rect.bottom + 230 < room ? { top: rect.bottom + 14 } : rect.top > 230 ? { bottom: room - rect.top + 14 } : { bottom: 96 };
  }

  return (
    <>
      <div className={`tour-block ${found ? "" : "tour-block-dim"}`} aria-hidden="true" />
      {found && rect && (
        // A window cut in the dimmed page, over the part being explained. It glides between stops.
        <div
          className="tour-hole"
          aria-hidden="true"
          style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }}
        />
      )}
      <div role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body" className="tour-guide" style={style} key={step}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold tracking-wide uppercase opacity-75">
            {step + 1} of {TOUR.length}
          </p>
          <button type="button" className="tour-x" onClick={() => go(null)} aria-label="End the tour">
            ✕
          </button>
        </div>
        <h2 id="tour-title" className="mt-1 text-lg font-semibold">{stop.title}</h2>
        <p id="tour-body" className="mt-1 text-[0.9375rem] opacity-90">{found ? stop.body : (stop.missing ?? stop.body)}</p>
        <div className="tour-dots" aria-hidden="true">
          {TOUR.map((_, i) => (
            <span key={i} className={i === step ? "on" : i < step ? "done" : ""} />
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn btn-secondary flex-1" onClick={() => go(step - 1)} disabled={step === 0}>
            Back
          </button>
          <button ref={next} type="button" className="btn btn-primary flex-1" onClick={last ? finish : () => go(step + 1)}>
            {last ? "Finish" : "Next"}
          </button>
        </div>
      </div>
    </>
  );
}
