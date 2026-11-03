import { forge } from "../evidence.ts";
import type { TopicCard } from "./types.ts";

/**
 * Explanations moved off the "settings" screens into the library (Thư viện), so the screen keeps one
 * short line. Same rules as every topic card: a topicId whose middle part names a library group
 * (training, volume, rir, deload, energy, protein, supplement, nutrition, habit, sleep, reminder,
 * ai, technique, safety, weigh, body, gain), plain Vietnamese, 1–2 sources.
 */
export const FROM_SETTINGS_TOPICS: TopicCard[] = [
  {
    // Hồ sơ's weight field: what Lưu does with a new number (PUT /api/profile, POST /api/weigh-ins
    // with restart). The screen keeps one line, START_WEIGHT_NOTE.
    topicId: "edu.weigh.profile_weight",
    titleVi: "Cân nặng trong Hồ sơ",
    bodyVi:
      "Ô cân nặng trong Hồ sơ là số cân mới nhất của bạn; lưu số mới thì Forge tính lại từ số đó. " +
      "Khi chưa có lần cân nào, đây là số bạn nhập lúc bắt đầu, và chỉ tiêu calo được tính lại theo số mới. " +
      "Khi đã có lần cân, số mới được lưu thành lần cân hôm nay: cân nặng trung bình và BMI tính lại từ đó, calo mỗi ngày cũng theo số mới. " +
      "Số bạn nhập lúc bắt đầu vẫn được giữ lại làm mốc cũ. " +
      "Cân hằng ngày thì nhập ở Hôm nay; ô này để sửa khi cân nặng của bạn đã khác hẳn.",
    titleEn: "Your weight in Profile",
    bodyEn:
      "The weight in Profile is your latest weight; save a new number and Forge recalculates from it. " +
      "Before your first weigh-in, it is the weight you entered at the start, and your calorie target is worked out again from the new number. " +
      "Once you have weigh-ins, the new number is saved as today's weigh-in: your average weight and BMI restart from it, and your daily calories follow the new number. " +
      "The weight you started with is kept as history. " +
      "Log your daily weigh-ins on Today; use this field when your weight has really changed.",
    sources: [
      forge(
        "trước lần cân đầu, cân nặng trong Hồ sơ là cân nặng lúc bắt đầu; sau đó số mới lưu thành lần cân hôm nay và cân nặng trung bình, BMI, calo tính lại từ đó",
        "before the first weigh-in, the weight in Profile is the start weight; after that a new number is saved as today's weigh-in and the average weight, BMI and calories are recalculated from it",
      ),
    ],
  },
];
