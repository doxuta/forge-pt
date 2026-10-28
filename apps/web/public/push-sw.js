// Imported by the generated sw.js via workbox.importScripts.
// Fallback only: iOS 18.4+ shows declarative messages itself and never fires this event.
self.addEventListener("push", (event) => {
  let n = null;
  try {
    n = event.data?.json()?.notification ?? null;
  } catch {
    // Not JSON: show the default notification below.
  }
  const title = n?.title || "Forge";
  // Always show something: a push without a notification can get the permission revoked.
  event.waitUntil(
    self.registration.showNotification(title, {
      body: n?.body,
      tag: n?.tag,
      lang: "vi",
      icon: "/pwa-192x192.png",
      data: { navigate: n?.navigate || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.navigate || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      // Controlled clients only: navigate() rejects for a client this worker does not control.
      const [w] = await clients.matchAll({ type: "window" });
      if (w)
        return w
          .focus()
          .then(() => w.navigate(url))
          .catch(() => clients.openWindow(url));
      return clients.openWindow(url);
    })(),
  );
});
