// Money Desk service worker: shows push notifications and opens the app when
// one is tapped. It caches nothing, so money figures never sit on the device
// outside the browser's normal page cache.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let m = { title: "Money Desk", body: "Something needs your attention.", url: "/", tag: "money-desk" };
  try {
    if (event.data) m = { ...m, ...event.data.json() };
  } catch {
    // Not JSON: keep the generic message.
  }
  event.waitUntil(
    self.registration.showNotification(m.title, {
      body: m.body,
      tag: m.tag,
      renotify: false,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: m.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/";
  const target = new URL(path, self.location.origin);
  // Only ever open Money Desk itself.
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => new URL(w.url).origin === target.origin);
      if (open) return open.focus().then((w) => (w && "navigate" in w ? w.navigate(target.href) : w));
      return self.clients.openWindow(target.href);
    }),
  );
});
