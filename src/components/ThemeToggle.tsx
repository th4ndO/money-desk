"use client";

import { useSyncExternalStore } from "react";

export type ThemeChoice = "light" | "dark" | "system";
const COLORS = { light: "#f2f7f4", dark: "#09110d" } as const;

function systemTheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function savedChoice(): ThemeChoice {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : "system";
}

function subscribe(onChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onChange);
  window.addEventListener("themechange", onChange);
  return () => {
    mq.removeEventListener("change", onChange);
    window.removeEventListener("themechange", onChange);
  };
}

/** The theme on screen now, and what the person chose. */
export function useTheme() {
  const choice = useSyncExternalStore(subscribe, savedChoice, () => "system" as ThemeChoice);
  const shown = useSyncExternalStore(
    subscribe,
    () => (savedChoice() === "system" ? systemTheme() : (savedChoice() as "light" | "dark")),
    () => "light" as const,
  );
  return { choice, shown };
}

function apply(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  try {
    if (choice === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", choice);
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
  const color = COLORS[choice === "system" ? systemTheme() : choice];
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
  window.dispatchEvent(new Event("themechange"));
}

/** Switch theme with a circle that grows from (x, y) to cover the screen. */
export function setTheme(choice: ThemeChoice, from?: { x: number; y: number }) {
  const before = savedChoice() === "system" ? systemTheme() : savedChoice();
  const after = choice === "system" ? systemTheme() : choice;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (before === after || reduce || !document.startViewTransition) {
    apply(choice);
    return;
  }
  const x = from?.x ?? window.innerWidth / 2;
  const y = from?.y ?? 0;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const t = document.startViewTransition(() => apply(choice));
  t.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {});
}

/** Round sun/moon button. */
export function ThemeToggle() {
  const { shown } = useTheme();
  const dark = shown === "dark";
  return (
    <button
      type="button"
      className="icon-btn theme-toggle"
      data-dark={dark}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setTheme(dark ? "light" : "dark", { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
    >
      <svg viewBox="0 0 24 24" className="theme-sun h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg viewBox="0 0 24 24" className="theme-moon h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      </svg>
    </button>
  );
}

/** Light / Dark / Match phone, for Settings. */
export function ThemePicker() {
  const { choice } = useTheme();
  const options: { key: ThemeChoice; label: string }[] = [
    { key: "light", label: "Light" },
    { key: "dark", label: "Dark" },
    { key: "system", label: "Match phone" },
  ];
  return (
    <div className="chips mx-0 px-0" role="group" aria-label="Appearance">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          className="chip"
          aria-pressed={choice === o.key}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setTheme(o.key, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
