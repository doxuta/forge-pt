import { BULL_2020, forge, RIEBE, SCHUMANN, type Source } from "../evidence.ts";
import type { TopicCard } from "./types.ts";

// Each DOI below was checked on Crossref (first author, journal, title) and each PMID on PubMed
// (esearch by DOI) on 2026-10-29; Wolf 2023 has no PubMed record, its abstract comes from Crossref.
// Years are the issue years PubMed lists (Crossref gives the earlier online date for Maeo and Keogh).
// Kept module-local so the other topic batches cannot collide with these names through index.ts.
const WOLF_2023: Source = {
  citation: "Wolf M et al. 2023, Int J Strength Cond",
  doi: "10.47206/ijsc.v3i1.182",
  strength: "moderate",
};
const VAROVIC_2025: Source = {
  citation: "Varovic D et al. 2025, Int J Sports Med",
  doi: "10.1055/a-2615-4935",
  pmid: "40570881",
  strength: "weak",
};
const MAEO_2021: Source = {
  citation: "Maeo S et al. 2021, Med Sci Sports Exerc",
  doi: "10.1249/MSS.0000000000002523",
  pmid: "33009197",
  strength: "weak",
};
const MAEO_2023: Source = {
  citation: "Maeo S et al. 2023, Eur J Sport Sci",
  doi: "10.1080/17461391.2022.2100279",
  pmid: "35819335",
  strength: "weak",
};
const KUBO_2019: Source = {
  citation: "Kubo K et al. 2019, Eur J Appl Physiol",
  doi: "10.1007/s00421-019-04181-y",
  pmid: "31230110",
  strength: "weak",
};
const SCHOENFELD_2015: Source = {
  citation: "Schoenfeld BJ et al. 2015, Sports Med",
  doi: "10.1007/s40279-015-0304-0",
  pmid: "25601394",
  strength: "moderate",
};
const FRADKIN_2010: Source = {
  citation: "Fradkin AJ et al. 2010, J Strength Cond Res",
  doi: "10.1519/JSC.0b013e3181c643a0",
  pmid: "19996770",
  strength: "moderate",
};
const KASSIANO_2025: Source = {
  citation: "Kassiano W et al. 2025, Sports Med",
  doi: "10.1007/s40279-024-02169-z",
  pmid: "39794667",
  strength: "moderate",
};
const KEOGH_2017: Source = {
  citation: "Keogh JW, Winwood PW 2017, Sports Med",
  doi: "10.1007/s40279-016-0575-0",
  pmid: "27328853",
  strength: "moderate",
};
const SMITH_2017: Source = {
  citation: "Smith BE et al. 2017, Br J Sports Med",
  doi: "10.1136/bjsports-2016-097383",
  pmid: "28596288",
  strength: "moderate",
};

// Every figure below is read from the PubMed (or Crossref) abstract of the card's own source; 5 minutes
// and 24 hours are the engine's SESSION_TIME.warmupMin and AFTER_SPORT_NO_HEAVY_LOWER_HOURS, 115 is
// the emergency number EmergencyStop already dials.
export const TECHNIQUE_TOPICS: TopicCard[] = [
  {
    topicId: "edu.technique.full_rom",
    titleVi: "Tập hết biên độ",
    bodyVi:
      "Cứ tập hết biên độ mà bạn kiểm soát được; tập một phần cũng không kém bao nhiêu. " +
      "Một tổng hợp các nghiên cứu so tập hết biên độ với tập một phần biên độ: hết biên độ nhỉnh hơn ở hầu hết kết quả, nhưng chênh lệch rất nhỏ. " +
      "Tập một phần biên độ ở đoạn cơ bị kéo dài có thể cho cơ phát triển không kém, dù bằng chứng chưa chắc. " +
      "Một tổng hợp 12 nghiên cứu khác: tập ở chiều dài cơ dài hơn hay ngắn hơn cho mức tăng cơ từng vùng gần như nhau. " +
      "Khi đau hay vướng thì bớt phần cuối biên độ thay vì bỏ bài.",
    titleEn: "Full range of motion",
    bodyEn:
      "Use the full range of motion you can control; partial reps aren't much worse. " +
      "A review comparing full and partial range of motion: full range came out slightly ahead on most outcomes, but the differences were very small. " +
      "Partial reps in the stretched position may build muscle just as well, though the evidence is uncertain. " +
      "Another review of 12 studies: training at longer or shorter muscle lengths gave nearly the same regional growth. " +
      "When something hurts or catches, cut the end of the range instead of dropping the lift.",
    sources: [WOLF_2023, VAROVIC_2025],
  },
  {
    topicId: "edu.technique.long_length",
    titleVi: "Bài nhấn đoạn cơ dài",
    bodyVi:
      "Bài để cơ được kéo dài ra có thể giúp cơ to hơn một chút. " +
      "Trong một nghiên cứu 12 tuần, chân tập cuộn đùi ngồi có cả nhóm đùi sau to thêm 14%, chân tập cuộn đùi nằm chỉ 9%. " +
      "Trong một nghiên cứu 12 tuần khác, tay tập duỗi tay sau với cáp qua đầu có cơ tay sau to thêm 19,9%, tay tập với cánh tay dọc thân 13,9%, dù mức tạ dùng nhẹ hơn. " +
      "Ở cả hai, tư thế để cơ được kéo dài hơn cho cơ to hơn. " +
      "Đây là hai nghiên cứu nhỏ trên hai bài cụ thể, nên Forge chỉ cộng chút điểm cho bài nhấn đoạn cơ dài khi xếp bài thay thế, không bắt buộc bạn tập.",
    titleEn: "Lifts that stretch the muscle",
    bodyEn:
      "Lifts that work the muscle in a stretched position may build a bit more muscle. " +
      "In one 12-week study, the leg trained with seated leg curls grew the whole hamstring group by 14%, the leg trained with lying leg curls only 9%. " +
      "In another 12-week study, the arm trained with overhead cable triceps extensions grew the triceps by 19.9%, the arm trained with the arm at the side 13.9%, even with lighter weights. " +
      "In both, the position that stretched the muscle more built more muscle. " +
      "These are two small studies on two specific lifts, so Forge only gives stretch-focused lifts a few extra points when ranking replacements; they're not required.",
    sources: [MAEO_2021, MAEO_2023],
  },
  {
    topicId: "edu.technique.squat_depth",
    titleVi: "Squat sâu tới đâu",
    bodyVi:
      "Nên squat sâu trong mức bạn vẫn giữ được kỹ thuật, vì squat sâu giúp mông và đùi trong to hơn. " +
      "Trong một nghiên cứu, 17 nam tập squat 10 tuần, một nhóm squat sâu, một nhóm squat nửa. " +
      "Đùi trước to thêm gần như nhau (4,9% và 4,6%), nhưng squat sâu làm cơ mông (6,7% so với 2,2%) và cơ khép đùi trong (6,2% so với 2,7%) to hơn. " +
      "Đùi sau không đổi ở cả hai nhóm. " +
      "Giữ lưng dưới thẳng là gợi ý của Forge, không phải kết quả của nghiên cứu.",
    titleEn: "How deep to squat",
    bodyEn:
      "Squat as deep as you can while keeping good form, because deep squats grow the glutes and inner thighs more. " +
      "In one study, 17 men squatted for 10 weeks, one group deep and one group half. " +
      "The quads grew almost the same (4.9% and 4.6%), but deep squats grew the glutes (6.7% vs 2.2%) and the adductors (6.2% vs 2.7%) more. " +
      "The hamstrings didn't change in either group. " +
      "Keeping the lower back straight is Forge's advice, not a finding of the study.",
    sources: [KUBO_2019],
  },
  {
    topicId: "edu.technique.tempo",
    titleVi: "Tốc độ lên xuống",
    bodyVi:
      "Không cần đếm nhịp: lên xuống có kiểm soát và đúng kỹ thuật là đủ. " +
      "Một tổng hợp 8 nghiên cứu: mỗi lần nâng hạ kéo dài từ 0,5 tới 8 giây đều cho mức tăng cơ tương tự. " +
      "Nâng hạ rất chậm, trên 10 giây mỗi lần, có vẻ kém hơn, dù còn ít nghiên cứu. " +
      "Vì vậy Forge không bắt đếm nhịp.",
    titleEn: "Lifting speed",
    bodyEn:
      "No need to count tempo: controlled reps with good form are enough. " +
      "A review of 8 studies: reps lasting 0.5 to 8 seconds gave similar muscle growth. " +
      "Very slow reps, over 10 seconds each, seem worse, though research is limited. " +
      "So Forge doesn't make you count tempo.",
    sources: [SCHOENFELD_2015],
  },
  {
    topicId: "edu.technique.warmup",
    titleVi: "Khởi động và hiệp làm nóng",
    bodyVi:
      "Khởi động và vài hiệp làm nóng trước bài chính giúp tập tốt hơn mà hầu như không có hại. " +
      "Một tổng hợp 32 nghiên cứu về khởi động có vận động (không chỉ giãn cơ): khởi động giúp thành tích tốt hơn ở 79% chỉ số được đo, và hầu như không thấy hại. " +
      "Forge tính sẵn 5 phút khởi động vào thời gian mỗi buổi. " +
      "Trước bài chính, làm 1–3 hiệp làm nóng với mức tạ tăng dần; số hiệp này là ngưỡng Forge tự đặt. " +
      "Hiệp làm nóng không tính vào số hiệp của tuần và không dùng để ước tính sức nâng tối đa, nên hiệp thử tạ hãy làm sau khi đã làm nóng.",
    titleEn: "Warm-up and warm-up sets",
    bodyEn:
      "A warm-up and a few warm-up sets before main lifts help you train better with almost no downside. " +
      "A review of 32 studies on active warm-ups (not just stretching): warming up improved performance on 79% of the measures, with almost no harm seen. " +
      "Forge builds 5 minutes of warm-up into every workout's time. " +
      "Before main lifts, do 1–3 warm-up sets with increasing weight; that number is Forge's own choice. " +
      "Warm-up sets don't count toward your weekly sets and aren't used to estimate your max, so do test sets after warming up.",
    sources: [
      FRADKIN_2010,
      forge(
        "1–3 hiệp làm nóng nhẹ dần trước bài chính",
        "1–3 warm-up sets of rising weight before main lifts",
      ),
    ],
    readFrom: ["calibration.first_set"],
  },
  {
    topicId: "edu.technique.unilateral",
    titleVi: "Bài một bên",
    bodyVi:
      "Tập từng bên hay cả hai bên đều làm cơ to như nhau; chọn theo dụng cụ và sở thích. " +
      "Một tổng hợp 9 nghiên cứu: tập từng tay, từng chân và tập cả hai bên cùng lúc làm cơ to tương đương. " +
      "Sức mạnh thì theo đúng kiểu đã tập: tập hai bên khỏe hơn ở bài hai bên, tập một bên khỏe hơn ở bài một bên. " +
      "Vì vậy bài một bên trong giáo án là một lựa chọn ngang hàng, dùng khi hợp dụng cụ hay khi bạn thích, không phải vì giúp to cơ hơn.",
    titleEn: "One side at a time",
    bodyEn:
      "Training one side at a time or both sides together builds muscle equally; choose by equipment and preference. " +
      "A review of 9 studies: training one arm or leg at a time and both together grew muscle about the same. " +
      "Strength follows what you trained: two-sided training makes you stronger on two-sided lifts, one-sided training on one-sided lifts. " +
      "So single-side lifts in your plan are an equal option, used when they suit your equipment or you like them, not because they build more muscle.",
    sources: [KASSIANO_2025],
  },
  {
    topicId: "edu.safety.injury_risk",
    titleVi: "Tập tạ có dễ chấn thương?",
    bodyVi:
      "Tập tạ ít chấn thương hơn các môn đồng đội phổ biến. " +
      "Một tổng hợp 20 nghiên cứu về chấn thương ở vận động viên các môn tạ cho thấy tỉ lệ chấn thương tương đối thấp so với các môn đồng đội phổ biến; thấp nhất là thể hình, khoảng 0,24–1 chấn thương mỗi 1.000 giờ, cao nhất là strongman (4,5–6,1) và Highland Games (7,5). " +
      "Chỗ hay bị nhất là vai, lưng dưới, gối, khuỷu tay và cổ tay, bàn tay; thường là căng cơ, viêm gân và bong gân. " +
      "Số liệu này lấy từ vận động viên thi đấu, phần lớn là hỏi lại chấn thương đã qua, nên với người tập gym chỉ là ước lượng thô.",
    titleEn: "Is lifting risky for injuries?",
    bodyEn:
      "Lifting causes fewer injuries than popular team sports. " +
      "A review of 20 studies on injuries in weight-sport athletes found injury rates relatively low compared with popular team sports; lowest in bodybuilding, about 0.24–1 injuries per 1,000 hours, highest in strongman (4.5–6.1) and Highland Games (7.5). " +
      "The most common spots are the shoulder, lower back, knee, elbow and wrist or hand; usually strains, tendinitis and sprains. " +
      "These figures come from competitive athletes, mostly looking back at past injuries, so for regular gym-goers they're only a rough guide.",
    sources: [KEOGH_2017],
    readFrom: ["screening.see_doctor"],
  },
  {
    topicId: "edu.safety.pain_during",
    titleVi: "Hơi đau khi tập có phải dừng?",
    bodyVi:
      "Hơi đau khi tập chưa chắc phải dừng, nhưng đau mới, đau nhói hay đau tăng dần thì nên dừng. " +
      "Một tổng hợp 7 thử nghiệm với 385 người đau cơ xương khớp lâu ngày cho thấy: tập có cho phép hơi đau giảm đau ngắn hạn nhỉnh hơn một chút so với tập tránh hẳn đau, còn về lâu dài thì như nhau. " +
      "Vì vậy hơi đau khi tập chưa chắc phải dừng; đó là lý do Forge có đèn vàng. " +
      "Nghiên cứu này làm ở người đau lâu ngày; còn đau mới, đau nhói hay đau tăng dần thì dừng bài đó và ghi mức đau.",
    titleEn: "Do I stop if it hurts a little?",
    bodyEn:
      "A little pain during training doesn't always mean you must stop, but new, sharp or rising pain does. " +
      "A review of 7 trials with 385 people with long-term muscle and joint pain found that exercise allowing a little pain eased pain slightly more in the short term than exercise avoiding pain, with no difference in the long run. " +
      "So a little pain during training isn't necessarily a reason to stop; that's why Forge has a yellow light. " +
      "This research was in people with long-term pain; for new pain, sharp pain or rising pain, stop that lift and log the pain level.",
    sources: [SMITH_2017],
    readFrom: ["pain.light"],
  },
  {
    topicId: "edu.safety.emergency_stop",
    titleVi: "Khi nào bấm dừng khẩn cấp",
    bodyVi:
      "Đau ngực, khó thở bất thường, chóng mặt hay sắp ngất khi tập thì bấm Dừng khẩn cấp và gọi 115. " +
      "Theo Hội Y học Thể thao Mỹ, với đa số người, tập luyện là an toàn, và biến cố tim mạch khi tập thường có dấu hiệu báo trước. " +
      "Đang tập mà đau hay tức ngực, khó thở bất thường, chóng mặt hoặc thấy sắp ngất thì bấm Dừng khẩn cấp: dừng tập ngay, và gọi 115. " +
      "Đau ở cơ hay khớp mà không có các dấu hiệu trên thì ghi mức đau ở hiệp đó thay vì dừng khẩn cấp. " +
      "Forge hỗ trợ tập luyện, không thay thế cấp cứu hay tư vấn y tế.",
    titleEn: "When to hit Emergency stop",
    bodyEn:
      "Chest pain, unusual shortness of breath, dizziness or feeling faint during training: hit Emergency stop and call 115. " +
      "According to the American College of Sports Medicine, exercise is safe for most people, and heart events during exercise usually come with warning signs. " +
      "If during training you feel chest pain or tightness, unusual shortness of breath, dizziness or like you might faint, hit Emergency stop: stop training right away, and call 115. " +
      "For muscle or joint pain without those signs, log the pain level on that set instead of an emergency stop. " +
      "Forge supports training; it doesn't replace emergency care or medical advice.",
    sources: [RIEBE],
  },
  {
    topicId: "edu.training.cardio",
    titleVi: "Có nên chạy, đá bóng khi đang tăng cơ?",
    bodyVi:
      "Có, cứ giữ chạy hay đá bóng: tập sức bền không làm giảm tăng cơ hay sức mạnh, chỉ ảnh hưởng sức bật. " +
      "Tổ chức Y tế Thế giới khuyên người lớn vận động vừa 150–300 phút hoặc vận động mạnh 75–150 phút mỗi tuần, cùng với tập tăng sức cơ đều đặn. " +
      "Một tổng hợp 43 nghiên cứu: tập sức bền cùng giai đoạn với tập tạ không làm giảm tăng cơ hay sức mạnh tối đa, chỉ làm giảm sức bật, rõ hơn khi tập chung một buổi. " +
      "Vì vậy chạy hay đá bóng vẫn nên giữ; calo đốt thêm sẽ hiện ra qua cân nặng trung bình, và mỗi thứ Hai Forge chỉnh chỉ tiêu theo đó. " +
      "Forge tránh buổi chân nặng và bài bật nhảy trong 24 giờ sau một buổi thể thao nặng.",
    titleEn: "Should I run or play football while building muscle?",
    bodyEn:
      "Yes, keep running or playing football: endurance training doesn't reduce muscle or strength gains, it only affects explosiveness. " +
      "The World Health Organization advises adults to do 150–300 minutes of moderate or 75–150 minutes of vigorous activity a week, along with regular muscle-strengthening. " +
      "A review of 43 studies: endurance training alongside lifting didn't reduce muscle gain or max strength, only explosiveness, more so when done in the same session. " +
      "So keep your running or football; the extra calories burned show up in your average weight, and Forge adjusts your target every Monday. " +
      "Forge avoids heavy leg workouts and jumps for 24 hours after a hard sports session.",
    sources: [BULL_2020, SCHUMANN],
    readFrom: ["sport.no_heavy_lower"],
  },
];
