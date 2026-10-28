import { useRegisterSW } from "virtual:pwa-register/react";
import { api } from "../lib/api.ts";
import { refreshPush } from "../lib/push.ts";
import { watchForUpdates } from "../lib/pwa.ts";
import { UpdatePrompt } from "./UpdatePrompt.tsx";

// Kept apart from UpdatePrompt so tests need neither the virtual module nor a service worker.
export function PwaUpdater() {
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, r) {
      if (!r) return;
      watchForUpdates(r);
      // Keep the server's copy of this device's subscription fresh; no key (404) or any error: skip.
      api<{ publicKey: string }>("/api/push/key").then(
        ({ publicKey }) => refreshPush(r, publicKey),
        () => {},
      );
    },
  });
  return (
    <UpdatePrompt
      needRefresh={needRefresh}
      onUpdate={() => updateServiceWorker(true)}
      offlineReady={offlineReady}
      onDismissOfflineReady={() => setOfflineReady(false)}
    />
  );
}
