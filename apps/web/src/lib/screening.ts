import type { ScreeningAnswers, ScreeningResult } from "@forge/engine";
import { queryOptions } from "@tanstack/react-query";
import { api } from "./api.ts";

export type YesNoKey = Exclude<keyof ScreeningAnswers, "age">;

// Forge's own questions on the ACSM 2015 logic (not PAR-Q+, whose licence forbids embedding it).
// Question 3 still names kidney disease: ACSM counts it as known disease, so a yes to question 7
// counts as one too, and also sets the protein limit. Every line here is Vietnamese and goes
// through t() where it is shown.
export const QUESTIONS: [YesNoKey, string][] = [
  [
    "exercisesRegularly",
    "3 tháng qua, bạn có tập đều ít nhất 3 buổi/tuần, mỗi buổi từ 30 phút ở mức vừa trở lên không?",
  ],
  [
    "knownDisease",
    "Bạn có được bác sĩ chẩn đoán bệnh tim mạch, chuyển hóa (như tiểu đường) hoặc bệnh thận không?",
  ],
  [
    "symptoms",
    "Gần đây bạn có bị đau tức ngực, khó thở bất thường, chóng mặt hoặc ngất khi gắng sức không?",
  ],
  ["pregnantOrBreastfeeding", "Bạn có đang mang thai hoặc cho con bú không?"],
  [
    "insulinOrSulfonylurea",
    "Bạn có đang dùng insulin hoặc thuốc tiểu đường nhóm sulfonylurea không?",
  ],
  ["kidneyDisease", "Bạn có bệnh thận mạn hoặc được bác sĩ dặn hạn chế đạm không?"],
];

export const YES_NO = [
  ["yes", "Có"],
  ["no", "Không"],
] as const;

export const SEE_DOCTOR =
  "Bạn nên hỏi bác sĩ trước khi bắt đầu tập. Khi bác sĩ đồng ý, bấm “Bác sĩ đã đồng ý” để đi tiếp.";
// Pregnant or breastfeeding (one question): every guideline assumes an obstetric check before
// exercise (ACOG 804, 2020), so this reminds, without the see_doctor gate, which would also stop
// a breastfeeding user. The core lifts named are PREGNANCY_NO_AUTO_CORE; jumps: plyoSkillCap 0.
export const PREGNANCY_DOCTOR =
  "Nếu bạn đang mang thai, hãy hỏi bác sĩ hoặc nữ hộ sinh khám thai trước khi tập, và hỏi lại khi có gì thay đổi. Khi bạn mang thai hoặc cho con bú, Forge không xếp bài bật nhảy, và không tự xếp bài bụng nằm ngửa, treo xà hay lăn bánh xe tập bụng (vẫn chọn được khi đổi bài). Thấy chóng mặt hay buồn nôn khi nằm ngửa thì đổi tư thế.";
export const MODERATE_ONLY =
  "Bạn có bệnh đã được bác sĩ chẩn đoán, nên Forge chỉ cho tập mức vừa tới khi bác sĩ đồng ý. Mỗi hiệp dừng khi còn làm thêm được ít nhất 3 lần, và không có bài bật nhảy.";
export const MODERATE_LIFTED =
  "Bạn đã tập đều và không có đau mới, nên Forge đã bỏ giới hạn mức vừa. Bỏ tập hoặc có đau mới thì giới hạn quay lại.";
export const CLEARED_MODERATE =
  "Bác sĩ đã đồng ý, nhưng 3 tháng qua bạn chưa tập đều, nên Forge cho bạn tập ở mức vừa. Mỗi hiệp dừng khi còn làm thêm được ít nhất 3 lần, và không có bài bật nhảy. Giới hạn này tự hết khi ít nhất 8 trong 12 tuần gần nhất bạn tập từ 2 buổi trở lên và 14 ngày gần nhất không báo đau mới.";

// docs/research/06-an-toan-phap-ly-va-rui-ro.md, references [39] (Vietnamese) and [38] (English).
export const PARQ_VI =
  "https://eparmedx.com/wp-content/uploads/2026/01/VIETNAMESE-PARQPLUS-2026-WORD-VERSION.pdf";
export const PARQ_EN = "https://eparmedx.com/wp-content/uploads/2025/01/PARQPlus2025Fillable.pdf";

export type LatestScreening = ScreeningResult & { answers: ScreeningAnswers; attested: boolean };

/** The newest answers, which the screening guard, targets and sessions all read. */
export const screeningQueryOptions = queryOptions({
  queryKey: ["screening"],
  queryFn: () => api<{ screening: LatestScreening | null }>("/api/screening/latest"),
  networkMode: "always",
  retry: false,
});
