"use client";

import { useEffect, useState, useTransition } from "react";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";
import { type ActionResult, UNREACHABLE } from "@/lib/actions";
import type { NotifyPrefs } from "@/lib/notify";
import { removePushSubscription, saveNotifyPrefs, savePushSubscription, sendTestPush } from "./notify-actions";

type State = "loading" | "unsupported" | "ios-install" | "blocked" | "off" | "on";

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([work, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && Boolean((navigator as { standalone?: boolean }).standalone));

export function NotificationsCard({ publicKey, prefs }: { publicKey: string | null; prefs: NotifyPrefs | null }) {
  const toast = useToast();
  const [state, setState] = useState<State>("loading");
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      const why: State = isIOS() && !isInstalled() ? "ios-install" : "unsupported";
      void Promise.resolve().then(() => setState(why));
      return;
    }
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => reg.pushManager.getSubscription())
      .then((s) => {
        // Re-send the address the phone already has, so the server can't drift out of step.
        if (s) void savePushSubscription(s.toJSON()).catch(() => {});
        setSub(s);
        setState(s ? "on" : Notification.permission === "denied" ? "blocked" : "off");
      })
      .catch(() => setState("unsupported"));
  }, []);

  const run = (work: () => Promise<ActionResult | null>) =>
    start(async () => {
      try {
        const r = await work();
        if (r) toast(r);
      } catch {
        toast({ ok: false, message: UNREACHABLE, at: Date.now() });
      }
    });

  const turnOn = () =>
    run(async () => {
      if (!publicKey) return null;
      const fail = (message: string) => ({ ok: false, message, at: Date.now() });
      // Asked first, straight from the tap: iPhones only show the prompt for a tap.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return fail(permission === "denied" ? "Notifications are blocked. Allow them in your phone's settings." : "Notifications weren't allowed.");
      }
      let s: PushSubscription;
      try {
        const reg = await withTimeout(navigator.serviceWorker.ready, 10_000);
        s = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      } catch {
        return fail("This phone wouldn't sign up for notifications. Close Money Desk fully, open it again and retry.");
      }
      const r = await savePushSubscription(s.toJSON());
      if (r.ok) {
        setSub(s);
        setState("on");
      } else {
        await s.unsubscribe().catch(() => {});
      }
      return r;
    });

  const turnOff = () =>
    run(async () => {
      if (!sub) return null;
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      setSub(null);
      setState("off");
      return removePushSubscription(endpoint);
    });

  return (
    <section id="notifications" data-tour="settings-notify" className="card scroll-mt-4 space-y-3" aria-labelledby="notify-title">
      <h2 id="notify-title" className="font-semibold">Notifications</h2>

      {!publicKey || !prefs ? (
        <p className="notice text-sm">Not set up yet.</p>
      ) : state === "loading" ? (
        <p className="text-sm text-muted">Checking this device…</p>
      ) : state === "ios-install" ? (
        <p className="notice text-sm">
          On iPhone, notifications only work in the installed app. In Safari tap Share, then{" "}
          <strong>Add to Home Screen</strong>. Open Money Desk from the new icon, sign in, and turn them on there.
        </p>
      ) : state === "unsupported" ? (
        <p className="notice text-sm">This browser can&apos;t show notifications.</p>
      ) : state === "blocked" ? (
        <p className="notice text-sm">
          Blocked. Allow them in your phone&apos;s settings, then reload.
        </p>
      ) : state === "on" ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="w-full text-sm font-medium text-good">On for this device</p>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => run(sendTestPush)}>
            Send a test
          </button>
          <button type="button" className="btn btn-quiet btn-sm" disabled={busy} onClick={turnOff}>
            Turn off
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-primary" disabled={busy} onClick={turnOn}>
          {busy ? "Turning on…" : "Turn on notifications"}
        </button>
      )}

      {publicKey && prefs && (
        <ActionForm action={saveNotifyPrefs} className="space-y-2 border-t border-border pt-3" aria-label="What to be told about">
          <p className="label">Tell me about</p>
          <Check name="bills" label="Bills due soon" on={prefs.bills} />
          {prefs.plans !== undefined && <Check name="plans" label="Today's plans" on={prefs.plans} />}
          <Check name="log" label="Nothing logged for 3 days" on={prefs.log} />
          <Check name="bank" label="Sunday bank check" on={prefs.bank} />
          <Check
            name="details"
            label="Show bill names and amounts"
            on={prefs.details}
          />
          <SubmitButton className="btn btn-secondary btn-sm" pending="Saving…">Save</SubmitButton>
        </ActionForm>
      )}
    </section>
  );
}

function Check({ name, label, hint, on }: { name: string; label: string; hint?: string; on: boolean }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={on} className="mt-1" />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}
