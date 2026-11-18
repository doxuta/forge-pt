import type { MissState, ReminderKind, ReminderVariant } from "@forge/engine";

type Message = { body: string; path: string };
// Every pair dueReminders can return; a missing text fails tsc, not a tick.
type MessageKey =
  | "weigh_in"
  | "weekly/plain"
  | "weekly/weigh_first"
  | "weekly/hold"
  | "weekly/hold_weigh"
  | `training/${MissState}`;

// weigh_in has one text; the others depend on the variant dueReminders picked. The weigh-in is
// asked for "after waking", never "this morning": the reminder follows his wake time, up to 20:00.
const MESSAGES: Record<MessageKey, Message> = {
  // Hôm nay opens Nhập cân nặng on ?ghi=can-nang.
  weigh_in: {
    body: "Cân sau khi dậy nhé: sau khi đi vệ sinh, trước khi ăn.",
    path: "/?ghi=can-nang",
  },
  "weekly/plain": {
    body: "Đã có calo tuần mới. Mở tab Tuần để xem và trả lời một câu hỏi.",
    path: "/tuan-nay",
  },
  // Monday's weigh-in ask: it opens Nhập cân nặng too.
  "weekly/weigh_first": {
    body: "Cân sau khi dậy rồi xem calo tuần mới nhé.",
    path: "/?ghi=can-nang",
  },
  // A week held for weigh-ins has no new calories to announce; the question still waits (§7.9).
  // No "weigh more": a calibrating week waits for a date no weigh-in brings forward. Tuần names
  // that date, or the weigh-ins still missing.
  "weekly/hold": {
    body: "Calo tuần này giữ như cũ. Mở tab Tuần để xem vì sao và trả lời một câu hỏi.",
    path: "/tuan-nay",
  },
  // Held because last week's weigh-ins were too few (few_weighins, too_little_data): more of them
  // do end this hold, so the push says what it waits for (owner 2026-11-11).
  "weekly/hold_weigh": {
    body: "Calo tuần này giữ như cũ: Forge cần thêm lần cân để chỉnh chỉ tiêu. Mở tab Tuần để xem và trả lời một câu hỏi.",
    path: "/tuan-nay",
  },
  "training/none": { body: "Hôm nay là ngày tập. Buổi tập đã sẵn sàng.", path: "/" },
  "training/once": {
    body: "Hôm nay là ngày tập. Quay lại nhịp thôi, buổi ngắn 25 phút cũng được tính.",
    path: "/",
  },
  "training/twice_plus": {
    body: "Quay lại thôi, không cần bù. Buổi ngắn 25 phút hôm nay cũng được tính.",
    path: "/",
  },
};

/** Declarative Web Push (Safari 18.4+): the system shows it without waking the service worker. */
function payload({ body, path }: Message, origin: string, tag: string): string {
  return JSON.stringify({
    web_push: 8030,
    notification: { title: "Forge", body, navigate: origin + path, lang: "vi", tag },
  });
}

export function reminderPayload(
  kind: ReminderKind,
  variant: ReminderVariant,
  origin: string,
  day: string,
): string {
  const key = kind === "weigh_in" ? kind : `${kind}/${variant}`;
  const message = (MESSAGES as Record<string, Message | undefined>)[key];
  if (!message) throw new Error(`no reminder text for ${kind}/${variant}`);
  return payload(message, origin, `${kind}-${day}`);
}

export function testPayload(origin: string): string {
  return payload({ body: "Thông báo thử của Forge đã tới.", path: "/cai-dat" }, origin, "test");
}

/** A line from the host's watcher (push/ops.ts): the newest one replaces the one before. */
export function opsPayload(body: string, origin: string): string {
  return payload({ body, path: "/" }, origin, "ops");
}

/**
 * The nudge when a match ends on the owner's Mac (push/ops.ts nudgeAfterGame). It shares the
 * day's training tag, so it and the evening reminder never sit on the lock screen together.
 */
export function gamePayload(origin: string, day: string): string {
  return payload(
    {
      body: "Vừa xong trận. Hôm nay là ngày tập: buổi đã sẵn sàng, bản ngắn 25 phút cũng được tính.",
      path: "/",
    },
    origin,
    `training-${day}`,
  );
}

/** The rest between two sets is over (routes/rest-push.ts); it opens the session being trained. */
export function restPayload(origin: string, sessionId: string): string {
  return payload(
    { body: "Hết giờ nghỉ. Vào hiệp tiếp theo thôi.", path: `/tap/${sessionId}` },
    origin,
    "rest",
  );
}
