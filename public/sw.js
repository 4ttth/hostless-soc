// Hostless service worker: shows push notifications and opens the right page when one is tapped.
// It doesn't cache pages: the app is live (chat, polls), so it always talks to the network.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Hostless", body: event.data ? event.data.text() : "" };
  }
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/home";
  const sound = typeof data.sound === "string" ? data.sound : null;
  event.waitUntil(
    (async () => {
      // Browsers can't play a custom sound on a notification. If Hostless is open and visible, the
      // page plays the push's own sound instead and the notification stays silent (no double tone).
      const windows = sound ? await self.clients.matchAll({ type: "window", includeUncontrolled: true }) : [];
      const visible = windows.filter((w) => w.visibilityState === "visible");
      for (const w of visible) w.postMessage({ type: "hostless:sound", sound });
      await self.registration.showNotification(data.title || "Hostless", {
        body: data.body || "",
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        tag: data.tag || undefined,
        renotify: Boolean(data.tag),
        silent: visible.length > 0,
        data: { url },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/home", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const same = windows.find((w) => w.url === url);
      if (same) return same.focus();
      const any = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (any) {
        await any.focus();
        return any.navigate(url);
      }
      return self.clients.openWindow(url);
    })(),
  );
});
