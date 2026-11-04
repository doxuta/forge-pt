import { SILBERNAGEL, SMITH_2017 } from "../evidence.ts";
import type { TopicCard } from "./types.ts";

/**
 * Explanations moved off the "session" screens into the library (Thư viện), so the screen keeps one
 * short line. Same rules as every topic card: a topicId whose middle part names a library group
 * (training, volume, rir, deload, energy, protein, supplement, nutrition, habit, sleep, reminder,
 * ai, technique, safety, weigh, body, gain), plain Vietnamese, 1–2 sources.
 */
export const FROM_SESSION_TOPICS: TopicCard[] = [
  {
    // From the pain sheet (Báo đau): what new and long-standing pain mean, and what Forge does.
    topicId: "edu.safety.pain_report",
    titleVi: "Báo đau trong buổi tập",
    bodyVi:
      "Đang tập mà đau thì bấm Báo đau và chấm từ 0 tới 10: 0 là không đau, 10 là đau nhất. " +
      "Đau mới là khi mới chấn thương, bị sưng, đau tăng dần, tê hay yếu đi, hoặc đau nhói. " +
      "Gặp đau mới thì dừng bài đó; nếu đổi, chọn bài không đụng tới chỗ đau, và nên đi khám bác sĩ hoặc chuyên viên vật lý trị liệu. " +
      "Từ 3 điểm trở lên, Forge hỏi đau ở đâu. Các buổi sau, trong 7 ngày, Forge tránh mọi bài đè lên khớp đó; chưa rõ chỗ đau thì tránh nhóm cơ chính và phụ của bài vừa đau. " +
      "Đau đã lâu, quen thuộc và không nặng thêm thì không cần bỏ bài: giảm tạ, làm biên độ ngắn hơn hoặc đổi kiểu bài, miễn đau vẫn chịu được. " +
      "Sau buổi tập, cơn đau nên về mức thường ngày trong khoảng 24 giờ; chưa về thì lần sau tập nhẹ hơn nữa. " +
      "Đau đã lâu mà lên từ 8 trở lên thì Forge tính như đau mới. " +
      "Chưa chọn loại đau mà đau trên 5 thì nên đổi bài hoặc giảm tạ 10%. Đã chỉ khớp thì dù chưa chọn loại đau, Forge vẫn tránh khớp đó. " +
      "Một tổng hợp 7 thử nghiệm ở người đau cơ xương lâu ngày thấy tập có cho phép hơi đau giảm đau ngắn hạn nhỉnh hơn tập tránh hẳn đau; về lâu dài hai cách như nhau. " +
      "Còn mốc 8 điểm, 7 ngày và 24 giờ là quy tắc thực hành của Forge, nghiên cứu trên chưa kiểm tra chúng.",
    titleEn: "Reporting pain during a workout",
    bodyEn:
      "If something hurts while you train, tap Report pain and rate it from 0 to 10: 0 is no pain, 10 is the worst. " +
      "New pain means a fresh injury, swelling, pain that keeps rising, numbness or weakness, or sharp pain. " +
      "With new pain, stop that exercise; if you swap, pick one that spares the sore spot, and see a doctor or physiotherapist. " +
      "From 3 up, Forge asks where it hurts. For the next 7 days, Forge avoids every exercise that loads that joint; if you can't tell where, it avoids the main and supporting muscles of the exercise that hurt. " +
      "Long-standing, familiar pain that isn't getting worse doesn't mean dropping the exercise: lower the weight, shorten the range or switch to another variation, as long as the pain stays tolerable. " +
      "After the workout, the pain should settle back to its usual level within about 24 hours; if it doesn't, go lighter next time. " +
      "Long-standing pain that reaches 8 or more counts as new pain. " +
      "If you haven't said which kind it is and it's above 5, swap the exercise or lower the weight by 10%. Once you've named a joint, Forge avoids it even if you haven't said which kind. " +
      "A review of 7 trials in people with long-term musculoskeletal pain found that exercise allowing a little pain eased it slightly more in the short term than exercise avoiding pain; in the long run the two were the same. " +
      "The 8-point, 7-day and 24-hour marks are Forge's practical rules; the research above didn't test them.",
    sources: [SMITH_2017, SILBERNAGEL],
  },
];
