/** English lines for the "fewer taps, fewer dead ends" round, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // Cân nặng (WeighInSheet): the steps under the field
  "Giảm {step} kg": "{step} kg less",
  "Tăng {step} kg": "{step} kg more",

  // A weigh-in typed with no connection (WeighInSheet, WeightCard)
  "Đã giữ {kg} kg trên máy này.": "{kg} kg is kept on this phone.",
  "Đã giữ số cân hôm nay trên máy này.": "Today's weight is kept on this phone.",
  "Đã giữ {kg} kg của ngày {day} trên máy này.": "{kg} kg from {day} is kept on this phone.",
  "Đã giữ số cân ngày {day} trên máy này.": "The weight from {day} is kept on this phone.",
  "Khi kết nối lại được, Forge sẽ tự gửi.": "Forge sends it once the connection is back.",
  "Chờ kết nối để gửi": "Waiting for a connection",
  // One the server refused
  "Máy chủ không nhận {kg} kg của ngày {day} nên số đó chưa được tính.":
    "The server didn't take {kg} kg from {day}, so it isn't counted.",
  "Máy chủ không nhận lần cân ngày {day} nên số đó chưa được tính.":
    "The server didn't take the weigh-in from {day}, so it isn't counted.",
  "Hãy nhập lại số cân sáng nay. Nếu vẫn không được, xem lại ngày giờ trên điện thoại.":
    "Enter this morning's weight again. If it still fails, check the date and time on your phone.",
  "Bỏ số đó": "Drop that number",
  "Có lần cân chưa lưu được": "A weigh-in wasn't saved",

  // Cài đặt → Lịch tập: under "Số buổi mỗi tuần"
  "Đổi số buổi là chuyển sang giáo án khác, nên các buổi trong tuần cũng đổi theo.":
    "Changing the number of sessions switches to another program, so the week's sessions change too.",

  // Cài đặt: the back button on a form with edits not saved yet (BackLink)
  "Thay đổi chưa lưu": "Unsaved changes",
  "Các thay đổi ở trang này chưa được lưu. Rời trang thì sẽ mất.":
    "The changes on this page aren't saved. Leaving the page drops them.",
  "Bỏ thay đổi": "Drop changes",
  "Ở lại": "Stay",

  // Ghi bữa ăn: one of his own dishes saved with the protein left empty
  "{kcal} kcal · chưa nhập đạm": "{kcal} kcal · protein not entered",
  "chưa nhập đạm": "protein not entered",

  // Hôm nay (SyncWaiting): what the outbox still holds
  "{n} lần ghi đang chờ kết nối để gửi.":
    "{n} entry is waiting for a connection.|{n} entries are waiting for a connection.",
} satisfies Record<string, string>;
