import "server-only";
import webpush from "web-push";
import { vapidPrivateKey, vapidPublicKey } from "./env";
import type { PushMessage } from "./notify";

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function pushConfigured(): boolean {
  return Boolean(vapidPublicKey() && vapidPrivateKey());
}

/**
 * Sends one message to each device. The payload is encrypted for the device
 * (RFC 8291), so the push service passing it on can't read it. Returns the
 * addresses the push service says no longer exist.
 */
export async function sendPush(targets: PushTarget[], message: PushMessage): Promise<{ sent: number; gone: string[] }> {
  const publicKey = vapidPublicKey(), privateKey = vapidPrivateKey();
  if (!publicKey || !privateKey) throw new Error("Push notifications aren't set up.");
  const payload = JSON.stringify(message);
  const results = await Promise.allSettled(
    targets.map((t) =>
      webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, {
        // Contact for push services, as a URL so no email address is shared.
        vapidDetails: { subject: "https://thendo-money-desk.vercel.app", publicKey, privateKey },
        TTL: 12 * 60 * 60,
        urgency: "normal",
        topic: message.tag.slice(0, 32).replace(/[^A-Za-z0-9_-]/g, ""),
      }),
    ),
  );
  const gone: string[] = [];
  let sent = 0;
  results.forEach((r, i) => {
    if (r.status === "fulfilled") sent++;
    else if (r.reason instanceof webpush.WebPushError && (r.reason.statusCode === 404 || r.reason.statusCode === 410)) gone.push(targets[i].endpoint);
  });
  return { sent, gone };
}
