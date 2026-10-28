import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** The browser's online flag, kept current by its online/offline events. */
export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

export function OfflineBadge() {
  if (useOnline()) return null;
  return (
    <p
      role="status"
      className="pointer-events-none fixed top-[max(0.5rem,env(safe-area-inset-top))] left-1/2 z-50 -translate-x-1/2 rounded-full bg-text px-3 py-1 text-xs text-bg shadow-lg"
    >
      Đang offline
    </p>
  );
}
