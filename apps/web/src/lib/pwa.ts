import { isOnline } from "./online.ts";

// `navigator.standalone` is an iOS-only extension that lib.dom does not declare.
export function isStandalone(
  w: Pick<Window, "matchMedia"> & { navigator: Partial<Navigator> & { standalone?: boolean } },
): boolean {
  return w.matchMedia("(display-mode: standalone)").matches || w.navigator.standalone === true;
}

// Other iOS browsers (Chrome, Firefox, Edge, Opera) cannot add to the home screen the same way.
export function isIosSafari(ua: string): boolean {
  return /iPhone|iPad|iPod/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

const HOUR_MS = 60 * 60 * 1000;

// An installed SPA returning from the background never navigates, so the browser would not look
// for a new service worker on its own. Check when the app is shown again and once an hour.
export function watchForUpdates(r: Pick<ServiceWorkerRegistration, "installing" | "update">) {
  const check = () => {
    if (r.installing || !isOnline()) return;
    r.update().catch(() => {}); // a failed check is retried on the next trigger
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
  setInterval(check, HOUR_MS);
}
