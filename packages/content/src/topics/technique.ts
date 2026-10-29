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
      "Đây là hai nghiên cứu nhỏ trên hai bài cụ thể, nên Forge chỉ cho các bài nhấn đoạn cơ dài thêm chút điểm khi xếp bài thay thế, không bắt buộc.",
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
    sources: [KUBO_2019],
  },
  {
    topicId: "edu.technique.tempo",
    titleVi: "Tốc độ lên xuống",
    bodyVi:
      "Không cần đếm nhịp: lên xuống có kiểm soát và đúng kỹ thuật là đủ. " +
      "Một tổng hợp 8 nghiên cứu: mỗi lần lặp dài từ 0,5 tới 8 giây cho mức tăng cơ tương tự. " +
      "Lặp rất chậm, trên 10 giây mỗi lần, có vẻ kém hơn, dù còn ít nghiên cứu. " +
      "Vì vậy Forge không bắt đếm nhịp.",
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
    sources: [FRADKIN_2010, forge("1–3 hiệp làm nóng nhẹ dần trước bài chính")],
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
    sources: [KASSIANO_2025],
  },
  {
    topicId: "edu.safety.injury_risk",
    titleVi: "Tập tạ có dễ chấn thương?",
    bodyVi:
      "Tập tạ ít chấn thương hơn các môn đồng đội phổ biến. " +
      "Một tổng hợp 20 nghiên cứu về chấn thương ở vận động viên các môn tạ cho thấy tỉ lệ chấn thương tương đối thấp so với các môn đồng đội phổ biến; thấp nhất là thể hình, khoảng 0,24–1 chấn thương mỗi 1.000 giờ, cao nhất là strongman (4,5–6,1) và Highland Games (7,5). " +
      "Chỗ hay bị nhất là vai, lưng dưới, gối, khuỷu tay và cổ tay, bàn tay; thường là căng cơ, viêm gân và bong gân. " +
      "Số liệu này từ vận động viên thi đấu và phần lớn là hồi cứu, nên chỉ là ước lượng thô cho người tập phòng gym.",
    sources: [KEOGH_2017],
    readFrom: ["screening.see_doctor"],
  },
  {
    topicId: "edu.safety.pain_during",
    titleVi: "Hơi đau khi tập có phải dừng?",
    bodyVi:
      "Hơi đau khi tập chưa chắc phải dừng, nhưng đau mới, đau nhói hay đau tăng dần thì nên dừng. " +
      "Một tổng hợp 7 thử nghiệm với 385 người đau cơ xương khớp mạn tính cho thấy bài tập cho phép hơi đau giảm đau ngắn hạn nhỉnh hơn bài tập không đau một chút (hệ số ảnh hưởng 0,27), còn về lâu dài thì không khác. " +
      "Hơi đau khi tập vì vậy không nhất thiết là lý do phải dừng, và đó là lý do của đèn vàng ở Forge. " +
      "Nghiên cứu này ở người đau mạn tính: đau mới xuất hiện, đau nhói hay đau tăng dần thì dừng bài đó và ghi mức đau.",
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
    sources: [BULL_2020, SCHUMANN],
    readFrom: ["sport.no_heavy_lower"],
  },
];
