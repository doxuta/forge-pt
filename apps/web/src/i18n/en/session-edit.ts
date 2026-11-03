/** English lines for fixing past sets, the far-off load check and cancelling a session, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // A finished session, its logged sets still open for a week (SessionPlayer review)
  "Buổi đã qua ngày. Bạn vẫn sửa hoặc xoá được hiệp đã ghi trong 7 ngày.":
    "This workout's day is over. You can still edit or delete logged sets for 7 days.",

  // A load far off the plan (SessionPlayer)
  "Kiểm tra số ký": "Check the weight",
  "Bạn nhập {kg} kg, khác xa mức {ref} kg. Lưu đúng số này?":
    "You entered {kg} kg, far from {ref} kg. Save that weight?",
  "Lưu {kg} kg": "Save {kg} kg",
  "Sửa lại": "Change it",

  // Cancelling a session started by mistake (SessionPlayer)
  "Huỷ buổi": "Cancel workout",
  "Không huỷ được buổi tập. Thử lại.": "Couldn't cancel the workout. Try again.",
  "Buổi này mở từ hôm trước và chưa ghi hiệp nào. Huỷ nó rồi bắt đầu buổi mới ở Hôm nay.":
    "This workout was opened on an earlier day and has no sets yet. Cancel it and start a new one from Today.",
} satisfies Record<string, string>;
