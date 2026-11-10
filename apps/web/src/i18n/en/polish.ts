/** English lines for the 2026-11-11 UI polish pass, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // A short reading and the sheet with its full text (Phân tích cơ thể, InBody's Đánh giá).
  "Xem cách tính": "See how it's worked out",
  "Xem cách tính: {name}": "See how it's worked out: {name}",
  "Mức chắc chắn: {note}": "How sure: {note}",
  "Cách tính": "How it's worked out",
  "Mức tối đa theo khung xương": "Ceilings for your frame",
  "Vạch: 90% và 95% mức tối đa.": "Marks: 90% and 95% of the ceiling.",

  // Empty and zero states: one sentence and the one action that fills the area.
  "Ghi bữa đầu tiên": "Log your first meal",
  "Chưa ghi món nào": "Nothing logged yet",
  "Ghi cân nặng": "Log your weight",
  "Xem buổi tiếp theo": "See your next workout",
  "Chưa có số đo nào. Thước dây cho thấy lên cơ hay lên mỡ rõ hơn cái cân.":
    "No measurements yet. A tape shows muscle or fat gain more clearly than the scale.",
  "Chưa đo: {sites}.": "Not measured: {sites}.",
  "Chưa đủ dữ liệu để chấm: {items}.": "Not enough data to rate: {items}.",
  "Ghi món thêm {n} ngày nữa là Forge chấm được.":
    "Log food on {n} more day and Forge can rate it.|Log food on {n} more days and Forge can rate it.",
  "Ghi giấc ngủ thêm {n} đêm nữa.": "Log {n} more night of sleep.|Log {n} more nights of sleep.",
  calo: "calories",
  đạm: "protein",
  "bước chân": "steps",
  "Chưa có kết quả InBody": "No InBody result yet",
  "Một kết quả cho bạn thấy": "What a result shows you",
  "Cơ và mỡ của từng tay, chân và thân trên mô hình 3D.":
    "Muscle and fat of each arm, leg and your trunk on a 3D model.",
  "Nhóm cơ đang kém, để Forge thêm hiệp cho đúng chỗ.":
    "The muscles that lag, so Forge adds sets where they count.",
  "Từ lần đo thứ hai: bạn đang lên cơ hay lên mỡ.":
    "From the second scan on: whether you are gaining muscle or fat.",

  // Charts: two plain numbers under three points.
  "không đổi": "no change",

  // Copy pass: fewer "hôm nay" on Hôm nay, the streak's rule in the ring's own numbers, and the
  // strings that read as log output or were left in English.
  "Việc cần làm": "To do",
  "Chỉ tiêu": "Targets",
  "Bật nhảy": "Plyometrics",
  "Bật nhảy: {names}": "Plyometrics: {names}",
  "Bụng: {names}": "Core: {names}",
  "Bật nhảy cả tuần: {count} lần":
    "Plyometrics this week: {count} jump|Plyometrics this week: {count} jumps",
  "Chưa có nhận xét cho tuần này.": "No note for this week yet.",
  "Tập {n} buổi tuần này để bắt đầu chuỗi":
    "Do {n} workout this week to start a streak|Do {n} workouts this week to start a streak",
  "cần {n} trong {planned} buổi mỗi tuần": "{n} of {planned} workouts a week keep it",
  "cần {n} buổi mỗi tuần": "{n} workout a week keeps it|{n} workouts a week keep it",
  "Chưa tập buổi nào, kế hoạch {planned} buổi.": "No workout yet, {planned} planned.",

  // Nhập số đo: the row's quiet label; its unit is a suffix.
  "Lần {n}": "Reading {n}",

  // Tuần này: the sets-per-muscle bars, their legend above the list.
  "Đã tập": "Done",
  "Còn lại": "Still planned",
  "Khoảng nên tập": "Advised range",
  "nên {min}–{max}": "aim for {min}–{max}",
  "Xem cả {n} nhóm": "Show all {n} groups",
} as const;
