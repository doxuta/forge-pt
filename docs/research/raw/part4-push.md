# Part 4 research: Web Push to the installed iOS PWA (late 2026)

Scope: the three reminders the owner chose (morning weigh-in, training day, weekly check-in), sent
from the Forge API on the owner's Mac to his home-screen PWA on iPhone. Repo:
`/Users/xuantai/forge-pt/.claude/worktrees/part4-habits` (read-only during this research).

How each fact was established, marked inline:
- **[probed]**: run here on 2026-10-29 (Node v22.23.0, web-push 3.6.7 installed into a scratch dir, never into the repo).
- **[doc]**: read from a primary source listed at the end.
- **[repo]**: read from the worktree.
- **[recall]**: from prior knowledge, not re-read in this session.
- **[unknown]**: not confirmed; the design must not depend on it.

---

## 0. TL;DR: recommended minimal design

1. **Library: `web-push@3.6.7`** (+ `@types/web-push@3.6.4` as a dev dep) in `apps/api`. Do not hand-roll RFC 8291/8292 crypto.
2. **VAPID:** generate once with `npx web-push generate-vapid-keys --json`. Put `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in `~/.config/forge/forge.env` (the owner does this; the plan never touches that file). Pass them through `docker-compose.yml` as optional (`${VAPID_PUBLIC_KEY:-}`, same pattern as `AI_API_KEY`). Both are optional in `env.ts`. **If either is unset, push is off and everything else works.** The VAPID `subject` is `env.ORIGIN` (`https://forge.tail165c5b.ts.net`): no new variable, and no email address in the JWT sent to Apple.
3. **One payload shape for every reminder: a Declarative Web Push message** (`{"web_push":8030,"notification":{title, body, navigate, lang:"vi", tag}}`, with no `mutable`). On iOS/iPadOS 18.4+ the OS shows it natively and opens `navigate` on tap. **No service-worker code runs on the iPhone.**
4. **Keep `strategies: "generateSW"`** (the repo default) and add `workbox.importScripts: ["push-sw.js"]`, with the file in `apps/web/public/push-sw.js`. It is a ~25-line fallback for browsers that do not parse declarative messages (desktop Chromium for testing, Safari before 18.4): read the same JSON, always call `showNotification` inside `waitUntil`, and handle `notificationclick` by focusing a client or opening `notification.data.navigate`. Do not switch to `injectManifest`.
5. **Subscribe:** one "Bật nhắc nhở" button, shown only when `'PushManager' in window` and the app runs standalone. Fetch the public key from `GET /api/push/key` and get the SW registration on screen load. In the tap handler, the **first await is `reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`**. Then POST the subscription JSON to the API.
6. **Freshness:** on every app open, if `Notification.permission === "granted"`, call `reg.pushManager.getSubscription()` and upsert it by endpoint. Do not rely on `pushsubscriptionchange`.
7. **Server tables:** `push_subscriptions` (already named in spec §12) with a unique `endpoint`, and `push_log (user_id, kind, local_date)` with a unique constraint on those three columns.
8. **Scheduler:** a `setInterval` tick every 5 minutes, started in `apps/api/src/index.ts` and never in `createApp` (tests stay timer-free), plus one tick at startup. Each reminder has a **send window** in VN local time. A tick does this for each reminder:
   - if inside the window and the condition holds, claim `(user, kind, today)` with `INSERT … ON CONFLICT DO NOTHING RETURNING`;
   - only if a row came back, send once with `TTL` = seconds left in the window, `Topic` = kind, `Urgency: high`.
   - It never retries. After the window closes it sends nothing, so a sleeping Mac never spams on wake.
   - It respects spec §7.9: at most 2 reminders per local day, with quiet hours. How to reconcile 3 chosen reminders with that cap on Mondays is an owner decision (proposal in §8b).
9. **Error handling on send:**
   - `404`, `410`, or `403` with reason `VapidPkHashMismatch`: delete the subscription.
   - Other errors: log them, keep the `push_log` row (the slot is used up; no retry storm).
10. **Tests:** inject a `push` sender into `createApp` deps exactly like `ai` and `now`. Unit-test windows, dedupe, catch-up, and 410 cleanup with a fake sender. Assert the request shape with `webpush.generateRequestDetails` (no network). Do the end-to-end check on the Mac with Safari (real Apple push service) and Chrome (fallback SW path), then run a short on-device checklist on the iPhone.

---

## 1. What the repo has today [repo]

- `apps/web/vite.config.ts`: `VitePWA({ registerType: "prompt", workbox: {...} })` with no `strategies`, so the default **`generateSW`** applies. Workbox options in use: `navigateFallback`, `navigateFallbackDenylist: [/^\/api\//]`, `globPatterns: ["**/*.{js,css,html,woff2}"]`, `runtimeCaching` for jsDelivr images. There is no custom SW source file.
- SW registration: `apps/web/src/components/PwaUpdater.tsx` uses `useRegisterSW` from `virtual:pwa-register/react`, which registers `/sw.js` at scope `/`.
- Installed versions: `vite-plugin-pwa@2.0.0` and `workbox-build@7.4.1`. Workbox's `importScripts` option exists in 7.4.1. Its type doc says it is "useful when you want to let Workbox create your top-level service worker file, but want to include some additional code, such as a push event listener" (`workbox-build/build/types.d.ts:225`).
- API: Hono on Node 22 (`node:22-slim` in the Dockerfile; TS runs via native type stripping). `createApp({ db, env, ai, now })` in `apps/api/src/index.ts`, with dependency injection already in place. The shutdown handler exists, and the push tick's interval must be cleared or `unref()`ed there.
- Env handling: `apps/api/src/env.ts` uses zod. Optional keys use the `optional` helper, and empty strings count as unset.
- Time: `packages/engine/src/time.ts` has `localDate`, `localMidnight`, `weekStartLocal`, and `addDays`, all hard-wired to `Asia/Ho_Chi_Minh` (+07, no DST). Reuse them; add nothing.
- Spec: §14 Phần 4 lists "thông báo đẩy". The infra section names "Web Push (VAPID / Declarative Web Push)" and "Cron cho … nhắc nhở". The data model already names `push_subscriptions`. The ops section already says push pauses while the Mac sleeps, and that the Mac is kept awake with Amphetamine.
- **Week plan has no weekdays.** `engine/week.ts` (`slotsLeft`) and `engine/streak.ts` (`weekStreak`) model a queue: a `daysPerWeek` target with sessions done Mon–Sun. There is no "Tuesday is a training day" concept, so the training-day reminder needs a new engine rule. See §9.

## 2. Library choice: `web-push` vs hand-rolled

- **Version [probed]:** `web-push` latest is **3.6.7**, published 2024-01-16. `engines: { node: ">= 16" }`. Dependencies: `asn1.js`, `http_ece@1.2.0`, `https-proxy-agent`, `jws`, `minimist`, which installs **17 packages** in total. `@types/web-push` latest is **3.6.4** (2024-10).
- **Maintenance [probed]:** the GitHub repo `web-push-libs/web-push` is not archived. It was last pushed 2026-10-26, and its most recent commits (Sept 2026) are dependency bumps plus a docs commit, "warn against localhost VAPID subjects". It has no release since Jan 2024; the protocol has not changed since either.
- **Node 22 [probed]:**
  - `generateVAPIDKeys()` and `generateRequestDetails()` ran under `node --trace-deprecation` with no warnings.
  - `src/web-push-lib.js` still calls the legacy `url.parse()` at lines 274 and 348. Line 274 sits on the `generateRequestDetails` path that was exercised. Line 348 sits on the `sendNotification` path, which was not exercised (it needs a real endpoint).
  - [recall] DEP0169 (`url.parse`) is not a default runtime warning on Node 22, and the probe printed none [probed]. A future Node major may print one, which would be cosmetic. The Dockerfile pins `node:22-slim`.
  - The package is CommonJS, so `import webpush from "web-push"` works from the ESM API.
- **Hand-rolled alternative:** Node 22 has everything needed (`crypto.createECDH('prime256v1')`, `hkdfSync`, `aes-128-gcm`, ES256 with `dsaEncoding: 'ieee-p1363'`, global `fetch`). It would be about 80–120 lines of security-sensitive crypto (RFC 8291 key derivation, RFC 8188 record framing, RFC 8292 JWT).
- **Verdict:** `web-push`, per the ponytail ladder: a well-known dep over custom crypto. Keep it behind one small module (`apps/api/src/push/send.ts`) so the rest of the code sees an injected `PushSender` function. Swapping it out later is then a one-file change.

## 3. VAPID keys

- **Generate (owner, once):** `npx web-push generate-vapid-keys --json`, or `node -e "console.log(require('web-push').generateVAPIDKeys())"`.
  - [probed] The output is base64url. The public key is 87 chars (65-byte uncompressed P-256 point) and the private key is 43 chars (32 bytes).
- **Store:** add `VAPID_PUBLIC_KEY=…` and `VAPID_PRIVATE_KEY=…` to `~/.config/forge/forge.env`. That file is outside the repo and already holds `POSTGRES_PASSWORD`, `TS_AUTHKEY`, and `AI_API_KEY`.
  - Compose: `VAPID_PUBLIC_KEY: ${VAPID_PUBLIC_KEY:-}` and `VAPID_PRIVATE_KEY: ${VAPID_PRIVATE_KEY:-}`.
  - `env.ts`: both use the `optional` helper, plus a refine that requires **both or neither**.
  - The public key never gets baked into the web build: the Dockerfile builds `apps/web` without `forge.env`. Serve it from `GET /api/push/key`, which returns `{ publicKey }`, or 404 when push is off so the UI hides the button.
- **Never commit:** the keys live only in `forge.env`. `.env` files in the repo stay git-ignored. The owner should keep a backup of `forge.env` with the encrypted nightly dump. Losing the key is not a disaster, though: you just resubscribe.
- **Subject:** use `env.ORIGIN` (`https://forge.tail165c5b.ts.net`). RFC 8292 §2.1: the `sub` claim SHOULD be a `mailto:` or `https:` URI [doc]. Apple makes it mandatory: `BadJwtToken` if "the JWT subject claim isn't a URL or mailto:" [doc Apple].
  - [doc web-push README] Apple rejects `https://localhost` and `mailto:…@localhost` subjects with `403 BadJwtToken`.
  - In dev (`ORIGIN=http://localhost:5173`), push either stays off or uses a dev-only key pair and an `https:` subject. Simplest: no keys in dev means push is off.
- **Rotation:** if the private/public key changes, every existing subscription fails with **403 `VapidPkHashMismatch`** [doc Apple]. Treat that like 410: delete the row; the next app open re-subscribes. So never rotate casually.
- **JWT lifetime [probed]:** web-push signs a fresh JWT per send with `exp` = now + 12 h. Apple requires `exp` ≤ 24 h [doc Apple, `BadJwtToken`]. Apple also says "Don't refresh your JWT more frequently than once per hour" [doc Apple]. With at most 3 sends a day this is harmless; caching the JWT is not worth the code.

## 4. Subscription flow on iOS

Facts:
- iOS/iPadOS: Web Push only for **Home Screen web apps**, iOS 16.4+ [doc Apple: "Add web push to Home Screen web apps in iOS 16.4 or later"]. In a normal Safari tab on iPhone, `PushManager` / `Notification` are not exposed (consistent with spec §5 Ràng buộc).
- Permission needs a user gesture. Apple says: "Provide a method for the user to grant permission with a gesture … When the user completes the gesture, call the push subscription method immediately from the gesture's event handler code." [doc Apple]
- `userVisibleOnly: true` is required. "Safari doesn't support invisible push notifications. Present push notifications to the user immediately after your service worker receives them. If you don't, Safari revokes the push notification permission for your site." [doc Apple]
- Declarative Web Push adds `window.pushManager`, which subscribes without a SW. With a root-scoped SW, both share the same subscription [doc WebKit]. Forge's SW is root-scoped (`/sw.js`, scope `/`), so either works. Use `reg.pushManager` because the fallback path needs the SW anyway.

Client code shape (Settings screen, or the onboarding step "bật thông báo" in spec §7.1 step 10):
```ts
// On mount: preload everything so the tap handler's first await is subscribe().
const reg = await navigator.serviceWorker.getRegistration();         // registered by PwaUpdater
const { publicKey } = await api.get("/api/push/key");                 // 404 => hide the feature
// base64url -> bytes up front, so no string-key compatibility question and no work in the tap.
const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const canPush = "PushManager" in window && matchMedia("(display-mode: standalone)").matches;
// iOS tab (not installed): show "Thêm Forge vào Màn hình chính để bật nhắc nhở" instead.

async function onEnableTap() {
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await api.post("/api/push/subscriptions", sub.toJSON()); // { endpoint, expirationTime, keys: { p256dh, auth } }
}
```
- `applicationServerKey`: MDN says "A Base64-encoded string or ArrayBuffer" [doc MDN] without naming the base64 variant. Passing bytes (`Uint8Array`, converted at mount as above) sidesteps that. `atob` needs `=` padding only in some engines; an 87-char key decodes fine in WebKit/Chromium [recall]. Add `"="` padding if a test shows otherwise.
- MDN: "`subscribe()` calls should be done in response to a user gesture" [doc MDN].
- **Server validation (trust boundary; the API is public via Funnel):**
  - zod-validate `{ endpoint: https URL, keys: { p256dh: base64url, auth: base64url } }`.
  - **Allowlist the endpoint host**: `web.push.apple.com` / `*.push.apple.com`, `fcm.googleapis.com`, `updates.push.services.mozilla.com`. The server later POSTs to whatever URL is stored, so an unchecked endpoint is an SSRF primitive.
  - Scope rows to `user_id` like every other query.
  - Upsert by `endpoint`.
- **Unsubscribe:** a "Tắt nhắc nhở" toggle calls `sub.unsubscribe()` and `DELETE /api/push/subscriptions` for that endpoint. Per-reminder on/off is out of scope ("làm đơn giản thôi"). The owner chose exactly three reminders, so one switch is enough; iOS Settings can also mute the app.

## 5. Declarative Web Push and whether a SW handler is still needed

Facts:
- **Support:** iOS 18.4, iPadOS 18.4, and macOS 15.5 (Safari 18.5) [doc WebKit; Safari 18.5 version from search results only]. Chromium and Firefox support is **[unknown]**: no shipping status found. Design for "not supported".
- **Format** [doc W3C Push API ED]: the top-level `web_push` must be the integer `8030`. `notification` is required, with **required `title` and `navigate`** (strings). Optional: `dir`, `lang`, `body`, `tag`, `image`, `icon`, `badge`, `vibrate`, `timestamp`, `renotify`, `silent`, `requireInteraction`, `data`, and `actions[]` (each with `action`, `title`, `navigate`). There is also a top-level `app_badge` [doc WebKit].
- **`mutable`** [doc W3C, parser]: "Let mutable be false. If message["mutable"] exists and is a boolean, then set mutable to message["mutable"]." The receive steps fire a `push` event **only if mutable is true and a registration exists**. Otherwise the UA shows the notification directly.
  - The WebKit blog describes the SW being able to replace the proposed notification; that is the `mutable: true` case.
  - **Forge never sets `mutable`.** On iOS 18.4+, the SW is not woken, nothing can fail to display, and the "invisible push → permission revoked" risk disappears.
- **Content-Type:** the parser runs on the decrypted bytes as JSON. It does not look at a content type [doc W3C]. web-push sends `Content-Type: application/octet-stream` and `Content-Encoding: aes128gcm` [probed], which is fine.
- **`navigate`:** it is parsed against the base URL, and a null (unparseable) URL makes the whole message fail to parse. A same-origin requirement was **[unknown]**: the parser text read here did not state one. Always send an absolute same-origin URL (`${ORIGIN}/…`) to be safe.
- **Backward compatibility** [doc WebKit]: a declarative message sent to a browser without DWP support is delivered as a normal push event to the SW. That is why the fallback `push-sw.js` reads the same JSON.

**Answer: is a classic SW push handler still required with vite-plugin-pwa?** Not for the owner's iPhone on iOS 18.4+ (late 2026 means iOS 26.x). Keep a tiny one anyway, for three reasons:
- testing in desktop Chrome on the Mac;
- an iPhone that somehow runs iOS 16.4–18.3;
- robustness.

It costs one public file and one config line, and generateSW stays.

```js
// apps/web/public/push-sw.js: imported by the generated sw.js via workbox.importScripts.
// Fallback only: iOS 18.4+ shows declarative messages itself and never fires this event.
self.addEventListener("push", (event) => {
  let n = null;
  try { n = event.data?.json()?.notification ?? null; } catch {}
  const title = n?.title || "Forge";
  // Always show something: a push without a notification can get the permission revoked.
  event.waitUntil(self.registration.showNotification(title, {
    body: n?.body, tag: n?.tag, lang: "vi", icon: "/pwa-192x192.png",
    data: { navigate: n?.navigate || "/" },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.navigate || "/", self.location.origin).href;
  event.waitUntil((async () => {
    // Controlled clients only: navigate() rejects for a client this worker does not control.
    const [w] = await clients.matchAll({ type: "window" });
    if (w) return w.focus().then(() => w.navigate(url)).catch(() => clients.openWindow(url));
    return clients.openWindow(url);
  })());
});
```
- Config: `workbox: { …existing, importScripts: ["push-sw.js"] }`. The file sits in `public/`, so Vite copies it to `dist/` as is.
  - `globPatterns` includes `js`, so it is also precached.
  - Browsers byte-compare imported scripts on SW update. But with the default `updateViaCache: "imports"`, imported scripts may come from the HTTP cache.
  - [repo] `apps/api/src/static.ts` sets `Cache-Control: no-cache` only on the `index.html` shell. Other files, `sw.js` included, get no Cache-Control from the code.
  - **Plan step:** in `serveWeb`, also send `Cache-Control: no-cache` for `/sw.js` and `/push-sw.js`. Then edits reliably ship with the normal "Cập nhật" prompt.
- **Deep links:** reminders point at existing routes, for example:
  - weigh-in: `${ORIGIN}/` or the weigh-in screen;
  - training: `${ORIGIN}/` or today's workout;
  - weekly: the weekly check-in route.
  The plan picks the exact paths from `apps/web/src/routes`.

## 6. Expiry, 410 cleanup, and error handling

Apple status codes [doc Apple]:

| Status | Apple's meaning | Reason codes |
|---|---|---|
| 201 | OK | |
| 400 | Bad request | `BadTtl`, `BadUrgency`, `BadWebPushTopic`, `BadWebPushRequest` |
| 403 | Authentication error | `BadJwtToken`, `VapidPkHashMismatch`, `BadAuthorizationHeader`, `BadVapidPublicKey` |
| 404 | Invalid path | |
| 410 | "The device token has expired" | |
| 413 | Payload over 4 KB | `PayloadTooLarge` |
| 429 | Too many requests | `TooManyRequests` |
| 500 / 503 | Server error / shutting down | |

The body is JSON `{ reason }`. web-push rejects with a `WebPushError` carrying `statusCode`, `headers`, and `body` [doc README].

Rule in `push/send.ts`:
- **Delete the subscription** on `404`, `410`, and `403` when `body` contains `VapidPkHashMismatch`.
- **Log everything else** with status and reason (`console.error`, same as the rest of the API).
- No retries. Three daily reminders are not worth a retry queue, and the `push_log` row already marks the slot as used.
- Set `timeout: 10_000` on `sendNotification` so a hung connection cannot stall the tick.

`expirationTime`:
- Store it if the browser provides it; it is null on Apple in practice.
- Do not schedule anything around it. The "upsert on every app open" step (§0.6) heals rotated or expired subscriptions.
- The Push API leaves `pushsubscriptionchange` to UAs. Do not depend on it on iOS **[unknown support]**.
- Deleting the home-screen app kills the subscription. The next send gets 410 and the row is deleted.

## 7. Network reachability from the Mac

- [doc Apple] "If your network infrastructure limits which URLs your server can access, allow access for `https://*.push.apple.com`." TLS with SNI is required. HTTP/1.1 is the default; web-push uses `https.request`, which is HTTP/1.1. Don't send more than 100 unacknowledged requests per connection, which is irrelevant at 3 a day.
- [probed from the Mac host, not the container] `curl -X POST https://web.push.apple.com/` returned `403 {"reason":"Forbidden"}` from `17.188.178.107`. The host reaches Apple's push service.
- The API container has default Docker egress; nothing in `docker-compose.yml` restricts it. **Deploy step (owner), which does not touch project `forge`:** `docker run --rm node:22-slim node -e "fetch('https://web.push.apple.com/',{method:'POST'}).then(r=>console.log(r.status))"` should print `403`.
- Tailscale Funnel is only for inbound traffic. Push is outbound from the API to Apple, and Apple never calls Forge.

## 8. Timing: local-time sends from a Mac that may sleep

Facts:
- Node timers run on a monotonic clock. While the Mac (and the Docker Desktop VM) sleeps, nothing runs. After wake, a `setInterval` tick fires within about one interval. So "fire at exactly 07:00" is not achievable on this host; a **window** is.
- Docker Desktop resyncs the VM clock after host sleep. The tick must read wall-clock `new Date()` each time and never derive time from elapsed intervals.
- Spec ops: Amphetamine keeps the Mac awake, so sleep is the exception, not the norm.

Why a tick plus a DB claim, and not cron:
- A cron library (`node-cron`, `croner`) adds a dep and still has to answer "what about the run missed during sleep?": skip, fire late, or fire all.
- launchd or host cron would sit outside Docker and need an HTTP trigger.
- The tick plus a unique DB claim needs no dep. It is idempotent across restarts, overlapping ticks, and a deploy that briefly overlaps old and new containers, and the window encodes the catch-up rule explicitly.

Design:
```ts
// apps/api/src/push/tick.ts (pure decision + side effects through injected deps)
type ReminderKind = "weigh_in" | "training" | "weekly";
// Windows in VN local time. ponytail: fixed constants, no per-user settings until the owner asks.
const WINDOWS: Record<ReminderKind, { from: string; to: string }> = {
  weigh_in: { from: "07:00", to: "10:00" },  // skip once he has weighed in today
  training: { from: "16:00", to: "19:00" },  // time TBD with owner (see §9)
  weekly:   { from: "08:00", to: "12:00" },  // Mondays only
};
// Every 5 min (+ once at startup). index.ts owns the interval; clear it in shutdown().
for each user with ≥1 subscription, for each kind:
  if (!inWindow(now, kind) || !conditionHolds(kind)) continue;
  claimed = INSERT INTO push_log (user_id, kind, local_date) VALUES (…, localDate(now))
            ON CONFLICT DO NOTHING RETURNING id;
  if (!claimed) continue;                     // already sent (or attempted) today
  ttl = seconds(windowEnd - now);             // a 07:00 reminder never lands at 15:00
  send to each subscription: TTL=ttl, urgency "high", topic=kind
```
- **Catch-up rule:**
  - Mac asleep 06:30–08:10: sends at 08:10 (inside the window).
  - Mac asleep 06:30–11:00: weigh-in skipped today, with no late send and no backlog.
  - It never sends two of the same kind on one local day.
- **Conditions:**
  - weigh-in: no body-weight row for `localDate(now)`;
  - weekly: today is Monday and the engine's weekly evaluation for last week is ready;
  - training: see §9.
  All conditions are computed by the engine or with plain queries, never by AI.
- **Weekly reminder and AI:** spec §7.7 computes the weekly check-in lazily, on the first app open from Monday 00:00 (+07). So the intake question is effectively "ready" all Monday. The condition is: Monday, and this week's check-in has not been opened or computed yet. It is **not** "the AI comment exists". If 9router is down, the reminder still goes out and the screen shows the engine numbers with the comment missing or placeholder. That honours "app must work fully when AI is down".
- **Headers [doc Apple]:**
  - `TTL`: seconds the push service may store the message, up to 30 days. A missing or non-positive TTL gets `BadTtl`, so the minimum is 1.
  - `Urgency`: `very-low | low | normal | high`. Apple: "To attempt to deliver the notification immediately, specify `high`." Use `high`; these are time-bound and only 3 a day.
  - `Topic`: ≤32 base64url chars. It coalesces undelivered messages, so use the kind name.
  [probed] web-push emits `TTL, Content-Length, Content-Type, Content-Encoding, Authorization, Urgency, Topic`.
- **`tag`** in the notification (`weigh_in-2026-10-29`) replaces an older visible one of the same tag on the device.

## 8b. Spec §7.9 constraints: owner decisions for the plan [repo]

Everything in this section is a **proposal to take to the owner**, not settled design. The owner picked exactly three reminders, and the spec's cap can conflict with that on Mondays.

Spec §7.9 (Thói quen) already says:
- "Nhắc tối đa 2 lần mỗi ngày, có giờ im lặng."
- "[Claude] Nhắc check-in lúc 7:00, mỗi người tự đổi được."

Consequences:
- **Cap of 2 a day (owner decision).** On a Monday, the weigh-in, weekly, and training reminders could make three. Proposed simplest fix: on Mondays the weekly reminder replaces the weigh-in one, with one notification such as "Cân sáng nay rồi xem check-in tuần" pointing at the weekly screen. Then no day exceeds 2. Enforce it in the tick by counting today's `push_log` rows before claiming a new one.
- **Quiet hours.** The fixed windows (07:00–19:00 at most) already sit outside a 21:00–07:00 quiet period. Also, no window may start before 07:00. Write the quiet hours down as a constant and test it.
- **"Tự đổi được" (user-changeable time).** The morning check-in it referred to was part of the dropped Part 3. Owner decides whether the weigh-in time needs a setting. The minimal version is a constant 07:00 with one `profiles` column added later if asked.

## 9. Open item for the plan: what is "a training day"?

The engine has no weekday schedule [repo §1], so the plan must add one small pure function in `packages/engine` with tests. One candidate rule, kept simple and tied to "không bỏ 2 lần liền":

> Remind today if no gym session is done today and the week is behind an even pace:
> `done < ceil(target × daysElapsedIncludingToday / 7)`, where `target = daysPerWeek` and `done` = sessions this week.
> Also remind if the last expected day was missed: the "lỡ 1 lần rồi, đừng lỡ lần 2" copy variant.

The send window time (16:00–19:00 above) is a placeholder. When the owner trains should come from him or from the median start hour of past sessions. Not decided here.

## 10. Content limits

- [doc Apple] "The payload size is over the limit of 4 KB" leads to `413 PayloadTooLarge`. RFC 8030 §7.2: push services must accept at least 4096 octets.
- [probed] With web-push `aes128gcm`, the **maximum plaintext is 3993 bytes**: 3994 bytes encrypts to more than 4096. A typical Forge payload is ~120–250 bytes. Vietnamese with diacritics is 1–3 UTF-8 bytes per char, which still leaves a huge margin.
- Display: iOS truncates long titles and bodies on the lock screen. Keep the title ≤ ~40 chars and the body ≤ ~120 chars, as a guideline only; no exact iOS limit was found.
- Add a unit test asserting `Buffer.byteLength(JSON.stringify(payload)) < 1024` for every reminder's longest copy.

## 11. Testing without an iPhone

1. **Unit (Vitest, no network):** `createApp` deps gain `push?: PushSender`, where `type PushSender = (sub, payload: string, opts) => Promise<{ statusCode: number }>`. The tick function takes `{ db, now, send }`.
   - Tests: inside/outside window; Monday only; already weighed-in means no send; two ticks send once (unique claim); restart (new process, same DB) sends once; sender throws 410 and the row is deleted; sender throws 500 and the row is kept with no retry.
   - Uses the existing `packages/db/src/testing.ts` DB harness.
2. **Request shape (no network):** `webpush.generateRequestDetails(sub, payload, { vapidDetails, TTL, urgency, topic })` with a fake P-256 subscription, as in this research's probe. Assert the headers, `aud` = endpoint origin, `exp` ≤ now + 24 h, and body ≤ 4096.
3. **SW fallback in desktop Chrome on the Mac:**
   - Option A: run `pnpm --filter @forge/web build && preview`, or open the Funnel URL in Chrome; push works on `localhost` as a secure context. Subscribe (Chrome gets an `fcm.googleapis.com` endpoint) and send a real push with `npx web-push send-notification --endpoint=… --key=… --auth=… --payload='{"web_push":8030,…}' --vapid-subject=… --vapid-pubkey=… --vapid-pvtkey=…`.
   - Option B: Chrome DevTools → Application → Service workers → **Push** button, which delivers a test payload to `push-sw.js` without a push service.
4. **Real Apple push service without an iPhone:** Safari on macOS 15.5+ supports Web Push in a normal window and DWP [doc Apple/WebKit]. Opening the Funnel URL in Mac Safari exercises the real `web.push.apple.com` path, VAPID subject, and the declarative display end to end.
5. **Headless/Playwright:** skip. Headless Chromium push depends on FCM and is flaky, so it is not worth it.
6. **On-device checklist (owner, once):**
   1. Add to Home Screen.
   2. Open from the icon and tap "Bật nhắc nhở"; the iOS prompt appears.
   3. Trigger a test send (a `POST /api/push/test` route behind auth, or a temporary window).
   4. Lock the phone. The notification appears with Vietnamese text, and tapping it opens the right screen inside the PWA, not Safari.
   5. Delete and reinstall the app. The next send gets 410, the row is deleted, and the app re-subscribes on open.

## 12. Things deliberately left out ("làm đơn giản thôi")

- Per-reminder settings and quiet hours: fixed windows already sit in waking hours.
- Retry queues, a JWT cache, and HTTP/2 multiplexing.
- `mutable: true` / SW-rewritten notifications.
- `app_badge`: possible later as `app_badge: 1` in the payload, but not chosen.
- Action buttons: `actions[]` would need per-action `navigate`, and no feature needs them.
- A `pushsubscriptionchange` handler.
- `injectManifest`.

---

## Sources

- WebKit blog, "Meet Declarative Web Push" (iOS/iPadOS 18.4, macOS 15.5; `web_push: 8030`; `window.pushManager`; SW interaction): https://webkit.org/blog/16535/meet-declarative-web-push/
- W3C Push API Editor's Draft (declarative push message members, parser, `mutable` default false, push event only if mutable and registration; `userVisibleOnly`): https://w3c.github.io/push-api/
- Apple Developer, "Sending web push notifications in web apps and browsers" (iOS 16.4 Home Screen web apps; gesture; no invisible pushes; `*.push.apple.com`; TTL/Urgency/Topic; JWT ≤ 1 day, no refresh more than hourly; status and reason codes; 4 KB): https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers (read via the JSON at https://developer.apple.com/tutorials/data/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.json)
- WWDC25 session 235, "Meet Declarative Web Push" (seen in search results, not watched): https://developer.apple.com/videos/play/wwdc2025/235/
- web-push README (API, options `TTL`/`urgency`/`topic`/`timeout`, `WebPushError.statusCode`, localhost-subject warning): https://github.com/web-push-libs/web-push/blob/master/README.md
- web-push on npm (3.6.7, 2024-01-16; engines node ≥16): https://www.npmjs.com/package/web-push and https://registry.npmjs.org/web-push
- @types/web-push (3.6.4): https://www.npmjs.com/package/@types/web-push
- RFC 8030, Generic Event Delivery Using HTTP Push: §5.2 TTL ("MUST include the TTL"), §5.3 Urgency (`very-low`/`low`/`normal`/`high`), §5.4 Topic (≤32 base64url chars), §7.2 ("MUST NOT return a 413 … 4096 bytes or less"): https://www.rfc-editor.org/rfc/rfc8030
- RFC 8291, Message Encryption for Web Push (aes128gcm) [recall; behaviour probed through web-push]: https://www.rfc-editor.org/rfc/rfc8291
- RFC 8292, VAPID: §2 "exp … MUST NOT be more than 24 hours from the time of the request"; §2.1 `sub` SHOULD be `mailto:` or `https:`: https://www.rfc-editor.org/rfc/rfc8292
- MDN, PushManager.subscribe (`applicationServerKey` = "Base64-encoded string or ArrayBuffer"; user-gesture note): https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe
- Workbox `generateSW` `importScripts` option: read from the installed `node_modules/.pnpm/workbox-build@7.4.1/node_modules/workbox-build/build/types.d.ts` line 225 [repo]
- vite-plugin-pwa strategies: https://vite-pwa-org.netlify.app/guide/inject-manifest
