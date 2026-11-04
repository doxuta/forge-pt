import { forge } from "../evidence.ts";
import type { TopicCard } from "./types.ts";

/**
 * Explanations moved off the "sheets" screens into the library (Thư viện), so the screen keeps one
 * short line. Same rules as every topic card: a topicId whose middle part names a library group
 * (training, volume, rir, deload, energy, protein, supplement, nutrition, habit, sleep, reminder,
 * ai, technique, safety, weigh, body, gain), plain Vietnamese, 1–2 sources.
 */
export const FROM_SHEETS_TOPICS: TopicCard[] = [
  {
    // From the meal sheet's footnote; the ranges are the design spec's error bands for a dish.
    topicId: "edu.nutrition.food_estimates",
    titleVi: "Số calo của món ăn là ước tính",
    bodyVi:
      "Số calo Forge ghi cho mỗi món là số ước tính cho một phần ăn thường gặp, không phải số đo chính xác. " +
      "Cùng một món, mỗi nơi nấu một kiểu và mỗi phần to nhỏ khác nhau, nên calo thật có thể lệch. " +
      "Món chưa kiểm chứng có thể lệch khoảng ±35%, món đã kiểm chứng khoảng ±20%. " +
      "Món lạ do AI ước tính có thể lệch nhiều hơn, nên hãy sửa số nếu bạn biết rõ hơn, ví dụ theo nhãn trên bao bì. " +
      "Chọn đúng cỡ phần (S, M, L) và số phần sẽ giúp số gần thật hơn.",
    titleEn: "Food calories are estimates",
    bodyEn:
      "The calories Forge shows for a dish are an estimate for a typical portion, not an exact measurement. " +
      "The same dish is cooked differently from place to place and portions vary, so the real number can differ. " +
      "Unverified dishes can be off by about ±35%, verified ones by about ±20%. " +
      "Unfamiliar dishes estimated by AI can be off by more, so change the numbers if you know better, for example from the label on the package. " +
      "Picking the right size (S, M, L) and number of servings brings the number closer.",
    sources: [
      forge(
        "khoảng lệch của số calo một món: món chưa kiểm chứng ±35%, món đã kiểm chứng ±20%; món AI ước tính được ghi là ước tính",
        "how far a dish's calories can be off: ±35% for an unverified dish, ±20% for a verified one; a dish the AI estimated is logged as an estimate",
      ),
    ],
  },
  {
    // From the "Ngày khác thường" sheet's paragraph: what a marked day changes.
    topicId: "edu.weigh.day_flag",
    titleVi: "Ngày ốm, ngày đi xa",
    bodyVi:
      "Đánh dấu ngày ốm, đi xa hay nghỉ vì việc khác để Forge không hiểu sai số liệu của ngày đó. " +
      "Những ngày này cân thường lệch vì nước trong người và ăn uống khác ngày thường. " +
      "Vì vậy Forge không dùng số cân của ngày được đánh dấu để chỉnh chỉ tiêu calo, và không tính ngày đó là bỏ buổi tập. " +
      "Nếu bạn đánh dấu ốm, buổi tập đầu tiên sau đó sẽ nhẹ hơn một chút: mức tạ khoảng 90% và mỗi hiệp dừng sớm hơn 1 lần, chỉ trong 1 buổi. " +
      "Bạn có thể đánh dấu hôm nay hoặc một trong 6 ngày trước, và bỏ đánh dấu lúc nào cũng được.",
    titleEn: "Sick days and days away",
    bodyEn:
      "Mark a day when you're sick, away or off for another reason so Forge doesn't misread that day's numbers. " +
      "On these days your weight often swings because of water and eating differently than usual. " +
      "So Forge leaves that day's weigh-in out when adjusting your calorie target, and doesn't count the day as a missed workout. " +
      "If you mark a sick day, your first workout afterwards is a little lighter: about 90% of the load and each set stopped 1 rep earlier, for 1 session only. " +
      "You can mark today or any of the 6 days before, and clear the mark at any time.",
    sources: [
      forge(
        "ngày được đánh dấu: không dùng số cân ngày đó khi chỉnh chỉ tiêu calo, không tính là bỏ buổi",
        "a marked day: its weigh-in is left out when the calorie target is adjusted, and it doesn't count as a missed workout",
      ),
      forge(
        "buổi đầu sau ngày ốm: 90% mức tạ, dừng sớm hơn 1 lần, chỉ 1 buổi",
        "the first workout after a sick day: 90% of the weight, stop 1 rep earlier, one workout only",
      ),
    ],
  },
  {
    // From Hỏi Forge's greeting and guide footer: how the chat logs things.
    topicId: "edu.ai.assistant",
    titleVi: "Hỏi Forge ghi giúp bạn thế nào",
    bodyVi:
      "Hỏi Forge ghi giúp bạn từ một câu nhắn, và chỉ lưu khi bạn bấm Áp dụng. " +
      "Bạn gõ, hoặc bấm mic trên bàn phím để nói: bữa vừa ăn, cân nặng sáng nay, giấc ngủ đêm qua, số bước, buổi đá bóng hay ngày ốm. " +
      "AI đọc câu rồi gửi lại từng thẻ với các số nó hiểu được; bạn xem lại rồi bấm Áp dụng, hoặc Áp dụng tất cả. " +
      "Áp dụng làm đúng việc của nút + tương ứng, nên số liệu được kiểm tra như khi bạn tự ghi. " +
      "Bạn cũng có thể hỏi về hôm nay và tuần này, ví dụ hôm nay còn thiếu bao nhiêu đạm. " +
      "Hỏi Forge cần mạng, và AI phải đang bật cho tài khoản của bạn.",
    titleEn: "How Ask Forge logs for you",
    bodyEn:
      "Ask Forge logs things from a single message, and saves only when you tap Apply. " +
      "Type, or tap the mic on the keyboard to speak: a meal you just had, this morning's weight, last night's sleep, your steps, a football match or a sick day. " +
      "The AI reads the message and sends back a card for each thing with the numbers it understood; check them, then tap Apply, or Apply all. " +
      "Apply does exactly what the matching + button does, so the numbers are checked the same way as when you log them yourself. " +
      "You can also ask about today and this week, for example how much protein you still need today. " +
      "Ask Forge needs a connection, and AI has to be on for your account.",
    sources: [
      forge(
        "Hỏi Forge: AI chỉ đề xuất từng thẻ; chỉ lưu khi bạn bấm Áp dụng, qua cùng đường ghi như nút +",
        "Ask Forge: the AI only suggests cards; nothing is saved until you tap Apply, which logs the same way as the + button",
      ),
    ],
  },
];
