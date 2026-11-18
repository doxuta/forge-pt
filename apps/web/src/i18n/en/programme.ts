/** English lines for the 2- and 3-day programmes (the days choice, Tuần này's offer and note), keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // The days choice (onboarding, Cài đặt)
  "2 buổi: toàn thân mỗi buổi": "2 days: full body every workout",
  "3 buổi: toàn thân mỗi buổi": "3 days: full body every workout",
  "4 buổi: thân trên và thân dưới xen kẽ": "4 days: upper and lower body in turn",
  "5 buổi: thân trên, thân dưới, đẩy, kéo, chân": "5 days: upper, lower, push, pull, legs",
  // Session names
  "Toàn thân A": "Full body A",
  "Toàn thân B": "Full body B",
  "Toàn thân C": "Full body C",
  // Tuần này: the offer
  "Giáo án {days} buổi mỗi tuần": "The {days}-day program",
  "Tuần trước nữa bạn tập {older} buổi, tuần trước {last} buổi; kế hoạch là {planned} buổi mỗi tuần.":
    "Workouts two weeks ago: {older}; last week: {last}. Your plan is {planned} a week.",
  "Giáo án {days} buổi tập toàn thân mỗi buổi, nên tuần ít buổi vẫn tập được mọi nhóm cơ lớn; muốn đổi lại thì vào Cài đặt.":
    "The {days}-day program trains your whole body every workout, so a week with few workouts still reaches every major muscle; to switch back, go to Settings.",
  "Đổi sang {days} buổi": "Switch to {days} days",
  "Giữ {planned} buổi": "Keep {planned} days",
  "Tìm hiểu thêm về giáo án {days} buổi": "Learn more about the {days}-day program",
  // Tuần này: under the sets per muscle
  "Giáo án {slots} buổi tập ít hiệp hơn khoảng nên tập ở mỗi nhóm cơ. Đó là do số buổi của giáo án, không phải bạn tập thiếu.":
    "The {slots}-day program gives each muscle fewer sets than the range to aim for. That comes from the program's days, not from you falling short.",
  // Server message (routes/profile.ts)
  "Forge có giáo án 2, 3, 4 hoặc 5 buổi mỗi tuần":
    "Forge has programs for 2, 3, 4 or 5 days a week",
} as const;
