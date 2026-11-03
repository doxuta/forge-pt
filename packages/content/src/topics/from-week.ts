import { BULL_2020, BURROWS_2019, forge } from "../evidence.ts";
import type { TopicCard } from "./types.ts";

/**
 * Explanations moved off the "week" screens into the library (Thư viện), so the screen keeps one
 * short line. Same rules as every topic card: a topicId whose middle part names a library group
 * (training, volume, rir, deload, energy, protein, supplement, nutrition, habit, sleep, reminder,
 * ai, technique, safety, weigh, body, gain), plain Vietnamese, 1–2 sources.
 */
export const FROM_WEEK_TOPICS: TopicCard[] = [
  {
    topicId: "edu.energy.cardio_cut",
    titleVi: "Đi bộ, cardio khi đang giảm mỡ",
    bodyVi:
      "Muốn giảm mỡ nhanh hơn thì thêm đi bộ hoặc cardio vừa sức, không cần ép quá nhiều. " +
      "Ngoài các buổi tạ, Tổ chức Y tế Thế giới khuyên người lớn vận động vừa 150–300 phút mỗi tuần (đi bộ nhanh cũng tính), hoặc vận động mạnh 75–150 phút. " +
      "Nếu tập cardio cùng ngày với tạ thì tập tạ trước, để còn sức cho các hiệp nặng. " +
      "Forge không cộng calo vận động vào chỉ tiêu ăn: calo đốt thêm sẽ hiện ra qua cân nặng trung bình, và mỗi thứ Hai Forge chỉnh chỉ tiêu theo đó.",
    titleEn: "Walking and cardio on a cut",
    bodyEn:
      "To lose fat faster, add walking or moderate cardio; there is no need to overdo it. " +
      "On top of strength training, the World Health Organization recommends 150–300 minutes of moderate activity a week (brisk walking counts), or 75–150 minutes of vigorous activity. " +
      "If you do cardio on a lifting day, lift first so fatigue does not drag down your heavy sets. " +
      "Forge never adds exercise calories to your target: the extra burn shows up in your average weight, and Forge adjusts the target from it every Monday.",
    sources: [
      BULL_2020,
      forge(
        "không cộng calo vận động vào chỉ tiêu, để cân nặng trung bình cho thấy; cùng ngày thì tập tạ trước cardio",
        "exercise calories are never added to the target, the average weight shows them; on the same day, lift before cardio",
      ),
    ],
  },
  {
    topicId: "edu.volume.week_bars",
    titleVi: "Đọc thanh số hiệp mỗi nhóm cơ",
    bodyVi:
      "Mỗi thanh cho biết một nhóm cơ có bao nhiêu hiệp trong tuần này. " +
      "Phần đậm là hiệp đã tập, phần nhạt là hiệp còn trong kế hoạch, nền mờ phía sau là khoảng nên tập mỗi tuần. " +
      "Số đầu dòng là tổng cả tuần, gồm hiệp đã tập và hiệp còn lại; số trong ngoặc là phần đã tập. " +
      "Bài dùng nhóm cơ đó làm chính tính 1 hiệp, bài chỉ dùng nó phụ tính nửa hiệp, rồi Forge làm tròn để không hiện nửa hiệp.",
    titleEn: "Reading the sets-per-muscle bars",
    bodyEn:
      "Each bar shows how many sets a muscle gets this week. " +
      "The dark part is sets done, the light part is sets still planned, and the shaded band behind is the weekly range to aim for. " +
      "The first number is the week's total, done plus still planned; the one in brackets is what you have done. " +
      "An exercise that works the muscle as its main target counts 1 set, one that only works it as a helper counts half a set, and Forge rounds so you never see half a set.",
    sources: [
      forge(
        "bài chính tính 1 hiệp, bài phụ tính nửa hiệp; làm tròn khi hiện",
        "a main exercise counts 1 set, a helper half a set; rounded for display",
      ),
    ],
  },
  {
    topicId: "edu.nutrition.intake_question",
    titleVi: "Câu hỏi tuần qua ăn thế nào",
    bodyVi:
      "Mỗi tuần Forge hỏi một câu: bạn ăn ít hơn, gần đúng hay nhiều hơn chỉ tiêu, vì cân nặng chỉ nói đúng khi biết bạn đã ăn ra sao. " +
      "Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu. " +
      "Nếu bạn ghi món ít nhất 4 trong 7 ngày, Forge so trung bình calo ghi được với chỉ tiêu. " +
      "Người ta thường ghi thiếu calo so với lượng ăn thật, nên Forge chỉ điền sẵn “Nhiều hơn” khi số ghi đã cao hơn chỉ tiêu quá 10%; số ghi bằng hoặc thấp hơn có thể chỉ là quên ghi, nên Forge cho bạn xem mà không tự điền. " +
      "Trả lời thật giúp Forge chỉnh đúng hơn; không có câu trả lời nào là sai.",
    titleEn: "The weekly eating question",
    bodyEn:
      "Once a week Forge asks one question: did you eat less than, about, or more than your target? Your weight only tells the truth once Forge knows how you ate. " +
      "No answer counts as about right. " +
      "If you logged food on at least 4 of the 7 days, Forge compares your average logged calories with the target. " +
      "People tend to log fewer calories than they actually eat, so Forge only picks “More” for you when your log is over 10% above target; a log at or below target may just be missed entries, so Forge shows it without picking. " +
      "An honest answer helps Forge adjust better; there is no wrong answer.",
    sources: [
      BURROWS_2019,
      forge(
        "điền sẵn “Nhiều hơn” khi ghi món ít nhất 4/7 ngày và trung bình vượt chỉ tiêu quá 10%; chưa trả lời thì coi là gần đúng",
        "picks “More” only with food logged on at least 4 of 7 days and an average over 10% above target; no answer counts as about right",
      ),
    ],
  },
];
