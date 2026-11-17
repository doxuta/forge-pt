/** English lines for "ăn đủ, ngủ đủ" marks (MissedDays, the checklist, Bữa ăn, Hỏi Forge's card), keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  "Mấy ngày chưa ghi": "Days not logged",
  "Chưa ghi món và giấc ngủ: {days}.": "No meals or sleep logged: {days}.",
  "Chưa ghi món: {days}.": "No meals logged: {days}.",
  "Chưa ghi giấc ngủ: {days}.": "No sleep logged: {days}.",
  "Những ngày đó bạn ăn đủ chỉ tiêu, ngủ đủ giấc? Forge chỉ đánh dấu là đã xong, không bịa số liệu và không tính như đã ghi.":
    "Did you eat to your targets and sleep enough on those days? Forge only marks them done: it makes up no numbers and doesn't count them as logged.",
  "Ăn đủ, ngủ đủ": "Ate and slept enough",
  "Ăn đủ": "Ate enough",
  "Ngủ đủ": "Slept enough",
  "Đã đánh dấu ăn đủ, ngủ đủ cho {n} ngày.":
    "Marked {n} day as eaten and slept enough.|Marked {n} days as eaten and slept enough.",
  "Đã đánh dấu ăn đủ cho {n} ngày.":
    "Marked {n} day as eaten enough.|Marked {n} days as eaten enough.",
  "Đã đánh dấu ngủ đủ cho {n} ngày.":
    "Marked {n} night as slept enough.|Marked {n} nights as slept enough.",
  "đã đánh dấu ăn đủ": "marked as enough",
  "đã đánh dấu ngủ đủ": "marked as enough",
  "Bạn đã đánh dấu ngày này ăn đủ chỉ tiêu. Không có món nào được ghi.":
    "You marked this day as eaten to your targets. No dishes were logged.",
  "{from} – {to}: {what}": "{from} – {to}: {what}",
  "{day}: đã đánh dấu ăn đủ": "{day}: marked as eaten enough",
  "Vòng đầy có dấu tích là ngày bạn đánh dấu ăn đủ, không tính vào trung bình.":
    "A full ring with a tick is a day you marked as eaten enough; it isn't in the average.",
  "Bạn đã đánh dấu ăn đủ chỉ tiêu. Không có món nào được ghi.":
    "You marked this day as eaten to your targets. No dishes were logged.",
  "Chỉ đánh dấu là đã xong, không ghi món hay giờ ngủ.":
    "Only marks them done; logs no dishes or sleep times.",
  // Server messages (routes/nutrition.ts, ai/assistant.ts)
  "Chọn ăn đủ hoặc ngủ đủ": "Choose ate enough or slept enough",
} as const;
