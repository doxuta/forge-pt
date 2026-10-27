import { useRegisterSW } from "virtual:pwa-register/react";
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
      if (r) watchForUpdates(r);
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
