import type { MissState, ReminderKind, ReminderVariant } from "@forge/engine";

type Message = { body: string; path: string };
// Every pair dueReminders can return; a missing text fails tsc, not a tick.
type MessageKey = "weigh_in" | "weekly/plain" | "weekly/weigh_first" | `training/${MissState}`;

// weigh_in has one text; the others depend on the variant dueReminders picked.
const MESSAGES: Record<MessageKey, Message> = {
  weigh_in: { body: "Cân sáng nay nhé: sau khi đi vệ sinh, trước khi ăn.", path: "/" },
  "weekly/plain": {
    body: "Check-in tuần đã sẵn sàng: xem calo tuần mới và trả lời một câu hỏi.",
    path: "/tuan-nay",
  },
  "weekly/weigh_first": { body: "Cân sáng nay rồi xem check-in tuần nhé.", path: "/" },
  "training/none": { body: "Hôm nay là ngày tập. Buổi tiếp theo đã sẵn sàng.", path: "/" },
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
