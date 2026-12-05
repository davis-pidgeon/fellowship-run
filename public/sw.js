// Fellowship Run Service Worker — handles Web Push notifications and deep-link opening.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "Fellowship Run";
  const options = {
    body: data.body || "New update from your Fellowship.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.tag || "fellowship-run",
    renotify: Boolean(data.renotify ?? true),
    data: { url: data.url || "/" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const existing = await self.registration.pushManager.getSubscription();
        const subOptions =
          event.oldSubscription && event.oldSubscription.options
            ? event.oldSubscription.options
            : existing && existing.options
              ? existing.options
              : undefined;
        const nextSub =
          event.newSubscription ||
          existing ||
          (subOptions ? await self.registration.pushManager.subscribe(subOptions) : null);
        if (!nextSub) return;

        await fetch("/api/me?kind=push", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subscription: typeof nextSub.toJSON === "function" ? nextSub.toJSON() : nextSub,
            enabled: true,
          }),
        });
      } catch {
        // Non-fatal: client boot self-heal will resync on next PWA open.
      }
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client && targetUrl) {
            return client.navigate(targetUrl).catch(() => client);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
