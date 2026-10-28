import { api, postJson } from "./api.ts";

const SUBSCRIPTIONS = "/api/push/subscriptions";

/** The VAPID public key (base64url, unpadded) as the bytes `subscribe` takes. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** A Safari tab on iOS has neither; the installed Home Screen app (iOS 16.4+) has both. */
export function canPush(w: Window): boolean {
  return "PushManager" in w && "Notification" in w;
}

/** Call straight from the tap: subscribe is the first await, as iOS requires a user gesture. */
export async function enablePush(
  reg: ServiceWorkerRegistration,
  key: Uint8Array<ArrayBuffer>,
): Promise<void> {
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await postJson(SUBSCRIPTIONS, sub.toJSON());
}

/** Server first: if the DELETE fails nothing has changed and the user can try again. */
export async function disablePush(reg: ServiceWorkerRegistration): Promise<void> {
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  await api(SUBSCRIPTIONS, { method: "DELETE", body: JSON.stringify({ endpoint: sub.endpoint }) });
  await sub.unsubscribe();
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * On app open: re-send a live subscription so the server keeps it (it drops gone ones). If the
 * server key changed, drop the device's subscription instead; Cài đặt then shows "Bật nhắc nhở"
 * again and one tap re-subscribes (iOS needs the tap). Never throws.
 */
export async function refreshPush(
  reg: ServiceWorkerRegistration,
  publicKey: string,
): Promise<void> {
  try {
    if (Notification.permission !== "granted") return;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    // ponytail: a subscription without applicationServerKey is POSTed as before; upgrade path:
    // save the key in localStorage at subscribe time and compare against that.
    const current = sub.options.applicationServerKey;
    if (current && !sameBytes(new Uint8Array(current), keyBytes(publicKey))) {
      await sub.unsubscribe();
      return;
    }
    await postJson(SUBSCRIPTIONS, sub.toJSON());
  } catch {
    // Offline or refused: the next app open tries again.
  }
}
