import { api, postJson } from "./api.ts";

const SUBSCRIPTIONS = "/api/push/subscriptions";

/**
 * iOS answers PushManager calls through a system daemon; when that daemon is down (it crashes at
 * launch in the iOS 27.0 Simulator) the calls never settle. Give up instead of hanging the screen.
 */
export const PUSH_TIMEOUT_MS = 10_000;
function timed<T>(call: Promise<T>): Promise<T> {
  return Promise.race([
    call,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("push service did not answer")), PUSH_TIMEOUT_MS),
    ),
  ]);
}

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

/** The device refused to subscribe (permission prompt dismissed, push service error). */
export class SubscribeError extends Error {
  constructor(cause: unknown) {
    super("subscribe failed", { cause });
    this.name = "SubscribeError";
  }
}

/**
 * Call straight from the tap: subscribe is the first await, as iOS requires a user gesture. If the
 * server never stores the subscription, the device drops it too, so Cài đặt does not show
 * "Đang bật" for a device the server cannot reach.
 */
export async function enablePush(
  reg: ServiceWorkerRegistration,
  key: Uint8Array<ArrayBuffer>,
): Promise<void> {
  const sub = await timed(
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }),
  ).catch((err: unknown) => {
    throw new SubscribeError(err);
  });
  try {
    await postJson(SUBSCRIPTIONS, sub.toJSON());
  } catch (err) {
    await sub.unsubscribe().catch(() => {});
    throw err;
  }
}

/** Server first: if the DELETE fails nothing has changed and the user can try again. */
export async function disablePush(reg: ServiceWorkerRegistration): Promise<void> {
  const sub = await timed(reg.pushManager.getSubscription());
  if (!sub) return;
  await api(SUBSCRIPTIONS, { method: "DELETE", body: JSON.stringify({ endpoint: sub.endpoint }) });
  await sub.unsubscribe();
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * The device's subscription if it was made with `key`; one made with another key (the server's
 * VAPID key changed) can never be sent to, so it is dropped and null returned.
 */
export async function liveSubscription(
  reg: ServiceWorkerRegistration,
  key: Uint8Array,
): Promise<PushSubscription | null> {
  const sub = await timed(reg.pushManager.getSubscription());
  if (!sub) return null;
  // ponytail: a subscription without applicationServerKey counts as live; upgrade path: save the
  // key in localStorage at subscribe time and compare against that.
  const current = sub.options.applicationServerKey;
  if (current && !sameBytes(new Uint8Array(current), key)) {
    await sub.unsubscribe();
    return null;
  }
  return sub;
}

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
    const sub = await liveSubscription(reg, keyBytes(publicKey));
    if (sub) await postJson(SUBSCRIPTIONS, sub.toJSON());
  } catch {
    // Offline or refused: the next app open tries again.
  }
}

/**
 * Called once the service worker registers. Asks the server for its key only when this device
 * already has a subscription, so signed-out pages and devices without push send nothing.
 */
export async function onAppOpen(reg: ServiceWorkerRegistration, w: Window = window): Promise<void> {
  try {
    if (!canPush(w) || Notification.permission !== "granted") return;
    if (!(await timed(reg.pushManager.getSubscription()))) return;
    const { publicKey } = await api<{ publicKey: string }>("/api/push/key");
    await refreshPush(reg, publicKey);
  } catch {
    // No key (404), signed out or offline: nothing to refresh.
  }
}
