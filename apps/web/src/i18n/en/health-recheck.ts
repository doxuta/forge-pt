/** English lines for answering the health questions again and for a height and weight that cannot fit, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // Cài đặt › Sức khỏe
  "Sức khỏe": "Health",
  "Có gì thay đổi (hết cho con bú, bác sĩ đã đồng ý, bệnh mới, thuốc mới) thì sửa ở đây.":
    "If something changed (no longer breastfeeding, your doctor cleared you, a new illness or medicine), update it here.",

  // Height and weight read together (Hồ sơ, onboarding, PUT /api/profile)
  "Chiều cao và cân nặng này không thể cùng đúng. Xem lại hai số này.":
    "This height and weight can't both be right. Check the two numbers.",
  "Chiều cao và cân nặng này rất hiếm gặp, có thể bạn gõ nhầm. Nếu đúng, bấm lại lần nữa.":
    "This height and weight are very rare, so it may be a typo. If they're right, tap again.",

  // Mục tiêu under Ẩn số
  "BMI của bạn dưới 20, nên Forge không cắt calo. Muốn bớt mỡ mà vẫn lên cơ, chọn “Thể trạng đẹp”.":
    "Your BMI is under 20, so Forge won't cut calories. To lose fat and still build muscle, pick “Recomp”.",

  // Tiến độ's verdict while the target is held at maintenance
  "Chỉ tiêu đang ở mức ăn đủ giữ cân, nên Forge chưa xét cân lên hay xuống.":
    "Your target is at maintenance, so Forge isn't judging your weight going up or down.",
  "Khi bạn mang thai hoặc cho con bú, Forge không đặt chỉ tiêu calo, nên chưa xét cân lên hay xuống.":
    "While you're pregnant or breastfeeding, Forge sets no calorie target, so it isn't judging your weight going up or down.",
} satisfies Record<string, string>;
