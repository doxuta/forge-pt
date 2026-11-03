/** English lines for removing a wrong weigh-in and the far-off check, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // The far-off question (WeighInSheet)
  "Ăn mặn hay giữ nước có thể làm cân buổi sáng tăng 1–2 kg.":
    "A salty meal or water weight can add 1–2 kg to a morning weigh-in.",
  "Không tính lần này": "Leave this one out",
  "{kg} kg ngày {day} khác xa các lần cân trước và sau nó. Có phải bạn nhập nhầm?":
    "{kg} kg on {day} is far from the weigh-ins before and after it. Was it a typo?",
  "Số ngày {day} khác xa các lần cân trước và sau nó. Có phải bạn nhập nhầm?":
    "The number on {day} is far from the weigh-ins before and after it. Was it a typo?",
  "Đúng, xoá số ngày {day}": "Yes, delete the one from {day}",
  "Không, số đó đúng": "No, it was right",

  // The last 7 days' weigh-ins, each to delete
  "Lần cân 7 ngày qua": "Weigh-ins, last 7 days",
  "Nhập nhầm một số? Xoá lần cân đó, Forge sẽ tính lại trung bình.":
    "Typed a wrong number? Delete that weigh-in and Forge works out the average again.",
  Xoá: "Delete",
  "Xoá lần cân ngày {day}": "Delete the weigh-in from {day}",
  "Xoá lần cân ngày {day}?": "Delete the weigh-in from {day}?",
  "Xoá lần cân": "Delete weigh-in",
  // "Huỷ" is settings.ts's line ("Cancel").
  "Không xoá được lần cân.": "Couldn't delete the weigh-in.",

  // API messages (routes/nutrition.ts)
  "Chỉ xoá được lần cân hôm nay hoặc tối đa 6 ngày trước":
    "You can delete a weigh-in from today or up to 6 days back",
  "Không có lần cân nào ngày này": "There's no weigh-in on that day",
} satisfies Record<string, string>;
