/** English lines for the calorie check-in and its reminders, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // Calo tuần này (CheckinBlock): a check-in held for weigh-ins, with its numbers
  "Forge đang làm quen với cơ thể bạn và sẽ chỉnh calo sớm nhất từ thứ Hai {day}.":
    "Forge is still getting to know your body and will adjust calories from Monday, {day} at the earliest.",
  "Tuần từ thứ Hai {off} bạn báo ăn lệch chỉ tiêu, nên Forge không tính. Forge sẽ chỉnh calo sớm nhất từ thứ Hai {day}, nếu các tuần tới đó bạn ăn gần đúng chỉ tiêu.":
    "You said you ate off target in the week from Monday, {off}, so Forge leaves it out. Forge will adjust calories from Monday, {day} at the earliest, if you eat close to target in the weeks until then.",
  "Tuần qua Forge dùng được {n} lần cân của bạn (không tính ngày khác thường hay số khác xa chưa xác nhận).":
    "Forge could use {n} of your weigh-ins from last week (sick days, days away and unconfirmed far-off numbers don't count).",
  "Cân ít nhất {min} buổi sáng mỗi tuần thì Forge mới chỉnh calo.":
    "Weigh in at least {min} mornings a week so Forge can adjust calories.",
  "Forge chưa đủ số cân để chỉnh calo.":
    "Forge doesn't have enough weigh-ins to adjust calories yet.",
  "Còn thiếu {n} lần cân.": "{n} more weigh-in needed.|{n} more weigh-ins needed.",
  "Các lần cân cần kéo dài thêm {n} ngày.":
    "Your weigh-ins need to cover {n} more day.|Your weigh-ins need to cover {n} more days.",
  // A target the safety limits held
  "Forge muốn hạ chỉ tiêu xuống {wanted}, nhưng giới hạn an toàn giữ ở {kcal}.":
    "Forge wanted to lower your target to {wanted}, but its safety limits keep it at {kcal}.",
  // A gain goal whose weight is not rising: never a cut
  "Mục tiêu là tăng cân, nên Forge không hạ calo và giữ {kcal}.":
    "Your goal is to gain, so Forge won't lower your calories and keeps {kcal}.",
} satisfies Record<string, string>;
