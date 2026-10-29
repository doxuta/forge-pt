import { useRegisterSW } from "virtual:pwa-register/react";
import { onAppOpen } from "../lib/push.ts";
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
      // Keep the server's copy of this device's subscription fresh.
      void onAppOpen(r);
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
