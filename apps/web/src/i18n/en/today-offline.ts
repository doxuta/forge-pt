/** English lines for Hôm nay's checklist shortcuts and the offline copies, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // Việc hôm nay (TodayChecklist): a food row before the first meal of the day is logged.
  "chưa ghi": "not logged",
  "Đã tập xong. Đêm nay ngủ sớm để cơ phục hồi.":
    "Workout done. Get to bed early tonight so your muscles recover.",

  // Tiến độ and Tuần này offline: the copy saved on this device.
  "Đang xem bản lưu lúc {time} ngày {day}. Có mạng là Forge cập nhật.":
    "Showing the copy saved {day} at {time}. Forge updates once you're online.",
} satisfies Record<string, string>;
