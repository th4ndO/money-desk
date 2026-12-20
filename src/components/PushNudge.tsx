"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "md-push-nudge-hidden";

type Show = "none" | "turn-on" | "install";

/**
 * A one-line prompt on Today for a phone that isn't getting notifications yet.
 * Hidden once notifications are on, once they're blocked, or once dismissed.
 */
export function PushNudge() {
  const [show, setShow] = useState<Show>("none");

  useEffect(() => {
    let hidden = false;
    try {
      hidden = localStorage.getItem(KEY) === "1";
    } catch {
      // Private mode: show it; dismissing just won't stick.
    }
    if (hidden) return;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const installed = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as { standalone?: boolean }).standalone);
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      if (ios && !installed) void Promise.resolve().then(() => setShow("install"));
      return;
    }
    if (Notification.permission === "denied") return;
    navigator.serviceWorker
      .getRegistration("/")
      .then((reg) => (reg ? reg.pushManager.getSubscription() : null))
      .then((s) => {
        if (!s) setShow("turn-on");
      })
      .catch(() => {});
  }, []);

  if (show === "none") return null;
  const hide = () => {
    setShow("none");
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // Nothing to keep.
    }
  };

  return (
    <aside className="notice flex items-center gap-3 text-sm" aria-label="Notifications">
      <p className="flex-1">
        {show === "install" ? (
          <>For morning reminders, add Money Desk to your Home Screen (Share, then Add to Home Screen) and open it from there.</>
        ) : (
          <>Get a morning reminder when a bill is due. <Link href="/settings#notifications" className="link font-medium">Turn on</Link></>
        )}
      </p>
      <button type="button" className="btn btn-quiet btn-sm" onClick={hide} aria-label="Hide this">
        ✕
      </button>
    </aside>
  );
}
