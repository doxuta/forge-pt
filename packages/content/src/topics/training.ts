import { BULL_2020, HALPERIN, type Source } from "../evidence.ts";
import type { TopicCard } from "./types.ts";

// Each DOI below was checked on Crossref (first author, journal, title) and each PMID on PubMed
// (esearch by DOI) on 2026-10-29. Schoenfeld & Contreras 2013 and Räntilä 2026 have no PubMed record;
// their abstracts come from OpenAlex and Crossref. Years are the issue years PubMed lists (Scarpelli
// was online in 2020, in print in 2022). Kept module-local so the other topic batches cannot collide
// with these names through index.ts.
const HICKMOTT_2022: Source = {
  citation: "Hickmott LM et al. 2022, Sports Med Open",
  doi: "10.1186/s40798-021-00404-9",
  pmid: "35038063",
  strength: "moderate",
};
const CURRIER_2026: Source = {
  citation: "Currier BS et al. 2026, Med Sci Sports Exerc (ACSM)",
  doi: "10.1249/MSS.0000000000003897",
  pmid: "41843416",
  strength: "strong",
};
const CURRIER_2023: Source = {
  citation: "Currier BS et al. 2023, Br J Sports Med",
  doi: "10.1136/bjsports-2023-106807",
  pmid: "37414459",
  strength: "moderate",
};
const SCHOENFELD_2016_FREQUENCY: Source = {
  citation: "Schoenfeld BJ et al. 2016, Sports Med",
  doi: "10.1007/s40279-016-0543-8",
  pmid: "27102172",
  strength: "moderate",
};
const SCHOENFELD_2019_FREQUENCY: Source = {
  citation: "Schoenfeld BJ et al. 2019, J Sports Sci",
  doi: "10.1080/02640414.2018.1555906",
  pmid: "30558493",
  strength: "moderate",
};
const SCHOENFELD_2017_LOAD: Source = {
  citation: "Schoenfeld BJ et al. 2017, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000002200",
  pmid: "28834797",
  strength: "moderate",
};
const LOPEZ_2021: Source = {
  citation: "Lopez P et al. 2021, Med Sci Sports Exerc",
  doi: "10.1249/MSS.0000000000002585",
  pmid: "33433148",
  strength: "moderate",
};
const NUZZO_2024: Source = {
  citation: "Nuzzo JL et al. 2024, Sports Med",
  doi: "10.1007/s40279-023-01937-7",
  pmid: "37792272",
  strength: "moderate",
};
const SCHOENFELD_2016_REST: Source = {
  citation: "Schoenfeld BJ et al. 2016, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000001272",
  pmid: "26605807",
  strength: "weak",
};
const SINGER_2024: Source = {
  citation: "Singer A et al. 2024, Front Sports Act Living",
  doi: "10.3389/fspor.2024.1429789",
  pmid: "39205815",
  strength: "moderate",
};
const REFALO_2023: Source = {
  citation: "Refalo MC et al. 2023, Sports Med",
  doi: "10.1007/s40279-022-01784-y",
  pmid: "36334240",
  strength: "moderate",
};
// Not the GRGIC (2020) of evidence.ts.
const GRGIC_2022: Source = {
  citation: "Grgic J et al. 2022, J Sport Health Sci",
  doi: "10.1016/j.jshs.2021.01.007",
  pmid: "33497853",
  strength: "moderate",
};
const MORAN_NAVARRO_2017: Source = {
  citation: "Morán-Navarro R et al. 2017, Eur J Appl Physiol",
  doi: "10.1007/s00421-017-3725-7",
  pmid: "28965198",
  strength: "weak",
};
const SCHOENFELD_CONTRERAS_2013: Source = {
  citation: "Schoenfeld BJ, Contreras B 2013, Strength Cond J",
  doi: "10.1519/SSC.0b013e3182a61820",
  strength: "weak",
};
const ZOURDOS_2016: Source = {
  citation: "Zourdos MC et al. 2016, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000001049",
  pmid: "26049792",
  strength: "weak",
};
const REFALO_2024: Source = {
  citation: "Refalo MC et al. 2024, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000004653",
  pmid: "37967832",
  strength: "moderate",
};
const ZOURDOS_2021: Source = {
  citation: "Zourdos MC et al. 2021, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000002995",
  pmid: "30747900",
  strength: "moderate",
};
const MOESGAARD_2022: Source = {
  citation: "Moesgaard L et al. 2022, Sports Med",
  doi: "10.1007/s40279-021-01636-1",
  pmid: "35044672",
  strength: "moderate",
};
const KASSIANO_2022: Source = {
  citation: "Kassiano W et al. 2022, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000004258",
  pmid: "35438660",
  strength: "moderate",
};
const BAZ_VALLE_2022: Source = {
  citation: "Baz-Valle E et al. 2022, J Hum Kinet",
  doi: "10.2478/hukin-2022-0017",
  pmid: "35291645",
  strength: "moderate",
};
const RANTILA_2026: Source = {
  citation: "Räntilä A et al. 2026, J Sci Sport Exerc",
  doi: "10.1007/s42978-026-00387-7",
  strength: "weak",
};
const SCHOENFELD_2019_VOLUME: Source = {
  citation: "Schoenfeld BJ et al. 2019, Med Sci Sports Exerc",
  doi: "10.1249/MSS.0000000000001764",
  pmid: "30153194",
  strength: "weak",
};
const SCARPELLI_2022: Source = {
  citation: "Scarpelli MC et al. 2022, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000003558",
  pmid: "32108724",
  strength: "weak",
};
const COLEMAN_2024: Source = {
  citation: "Coleman M et al. 2024, PeerJ",
  doi: "10.7717/peerj.16777",
  pmid: "38274324",
  strength: "weak",
};
const ROGERSON_2024: Source = {
  citation: "Rogerson D et al. 2024, Sports Med Open",
  doi: "10.1186/s40798-024-00691-y",
  pmid: "38499934",
  strength: "weak",
};

// Every figure below is read from the abstract of the card's own source, except Forge's own settings,
// which match the engine: the week target max(1, days − 1) of weekStreak for 4- or 5-day templates,
// the 25-minute short session, REST_SEC (120 s / 90 s), TARGET_RIR (2 / 1), REP_RANGE (6–10 / 10–20),
// AUTOREG (a 1-rep miss is ignored, 2+ adjusts the next set), the advanced VOLUME_BAND (12–20) and
// DELOAD (60% of the sets, +2 RIR).
export const TRAINING_TOPICS: TopicCard[] = [
  {
    topicId: "edu.training.basics",
    titleVi: "Khuyến nghị chung về tập tạ",
    bodyVi:
      "Tập tạ kiểu nào cũng hơn không tập; điều quan trọng là đủ hiệp, tạ tăng dần và tập đều. " +
      "Khuyến nghị mới của Hội Y học Thể thao Mỹ tổng hợp 137 bài tổng quan với hơn 30.000 người: so với không tập, tập tạ làm cơ khỏe hơn, to hơn và giúp nhiều chức năng vận động. " +
      "Phần lớn cách sắp xếp bài, hiệp và tạ không làm kết quả khác nhau nhiều. " +
      "Cơ to hơn khi mỗi nhóm cơ có từ 10 hiệp mỗi tuần; sức mạnh tăng hơn với tạ từ 80% mức tạ tối đa, tập hết biên độ, 2–3 hiệp và từ 2 buổi mỗi tuần. " +
      "Một tổng hợp 178 nghiên cứu về sức mạnh và 119 nghiên cứu về tăng cơ: chương trình nào cũng hơn không tập, tạ nặng cho sức mạnh nhiều nhất, còn mức tăng cơ gần như ngang nhau giữa các chương trình, xếp đầu là tạ nặng, nhiều hiệp, 2 buổi mỗi tuần. " +
      "Giáo án của Forge đi theo hướng đó: nhiều hiệp mỗi tuần, mỗi nhóm cơ lớn được tập khoảng 2 buổi mỗi tuần, và tạ tăng dần.",
    sources: [CURRIER_2026, CURRIER_2023],
  },
  {
    topicId: "edu.training.minimum_days",
    titleVi: "Tối thiểu mấy buổi mỗi tuần",
    bodyVi:
      "Tập ít vẫn hơn không tập, nên Forge tính tuần đạt khi bạn thiếu tối đa một buổi. " +
      "Hướng dẫn năm 2020 của Tổ chức Y tế Thế giới khuyên mọi người lớn tập tăng sức cơ đều đặn, và nhắc rằng vận động một ít vẫn hơn không vận động. " +
      "Forge tính một tuần là đạt khi bạn tập đủ số buổi của giáo án trừ một: 3 trên 4 buổi, hoặc 4 trên 5 buổi. " +
      "Hôm bận, một buổi ngắn 25 phút vẫn được tính, nên giữ nhịp đều quan trọng hơn tập đủ mọi buổi.",
    sources: [BULL_2020],
    readFrom: ["habit.minimum_session"],
  },
  {
    topicId: "edu.training.frequency",
    titleVi: "Mỗi nhóm cơ mấy lần mỗi tuần",
    bodyVi:
      "Mỗi nhóm cơ tập khoảng 2 lần mỗi tuần là đủ; tổng số hiệp mới là điều chính. " +
      "Một tổng hợp 10 nghiên cứu cùng tổng số hiệp: tập mỗi nhóm cơ 2 lần mỗi tuần cho cơ to hơn 1 lần mỗi tuần; 3 lần có hơn 2 lần hay không thì chưa rõ. " +
      "Một tổng hợp 25 nghiên cứu khác: khi tổng số hiệp bằng nhau, tập nhiều hay ít lần mỗi tuần cho kết quả như nhau; tập nhiều lần hơn chỉ có lợi khi nó kéo theo nhiều hiệp hơn, và lợi đó không lớn. " +
      "Vì vậy Forge coi tổng số hiệp mỗi tuần là chính, và chia hiệp của mỗi nhóm cơ lớn ra khoảng 2 buổi để buổi nào cũng không quá dài.",
    sources: [SCHOENFELD_2016_FREQUENCY, SCHOENFELD_2019_FREQUENCY],
    readFrom: ["volume.band"],
  },
  {
    topicId: "edu.training.load_range",
    titleVi: "Nặng hay nhẹ đều tăng cơ",
    bodyVi:
      "Tạ nặng hay nhẹ đều giúp cơ to lên như nhau, nhưng tạ nặng giúp khỏe hơn. " +
      "Một tổng hợp 21 nghiên cứu so tạ nhẹ (từ 60% mức tạ tối đa trở xuống) với tạ nặng (trên 60% mức tạ tối đa): cơ to lên như nhau, nhưng mức tạ tối đa tăng nhiều hơn với tạ nặng. " +
      "Một tổng hợp 28 nghiên cứu với 747 người: tăng cơ không khác giữa tạ nhẹ (trên 15 lần), vừa (9–15 lần) và nặng (tối đa 8 lần), còn sức mạnh tăng hơn với tạ vừa và nặng. " +
      "Trong cả hai, mọi hiệp đều tập tới khi hết sức; Forge thì dừng sớm hơn vài lần (xem thẻ “Còn dư mấy lần (RIR)”). " +
      "Vì vậy Forge để phần lớn bài đơn khớp ở 10–20 lần và bài đa khớp ở 6–10 lần, tăng số lần trong dải trước rồi mới tăng tạ.",
    sources: [SCHOENFELD_2017_LOAD, LOPEZ_2021],
    readFrom: ["progression.double"],
  },
  {
    topicId: "edu.training.reps_vary",
    titleVi: "Cùng mức tạ nhưng số lần khác nhau",
    bodyVi:
      "Cùng một phần trăm mức tạ, mỗi bài và mỗi người làm được số lần khác nhau, nên Forge tính tạ riêng cho từng bài. " +
      "Một tổng hợp 269 nghiên cứu với 7.289 người tập tới hết sức ở các mức phần trăm mức tạ tối đa khác nhau cho thấy: ở cùng một mức phần trăm, đạp đùi làm được nhiều lần hơn đẩy ngực, và số lần còn chênh nhau giữa người với người; giới, tuổi và trình độ tập thì ảnh hưởng ít. " +
      "Vì vậy bảng phần trăm chung chỉ là ước lượng thô: Forge tính mức tạ cho từng bài từ chính mức tạ, số lần và số lần còn dư bạn ghi ở bài đó, rồi chỉnh dần qua các buổi sau.",
    sources: [NUZZO_2024],
    readFrom: ["calibration.first_set"],
  },
  {
    topicId: "edu.training.rest",
    titleVi: "Nghỉ giữa hiệp bao lâu",
    bodyVi:
      "Nghỉ khoảng 1,5–2 phút giữa các hiệp là vừa; chưa hồi thì nghỉ thêm. " +
      "Một nghiên cứu 8 tuần với 21 nam đã tập: nhóm nghỉ 3 phút giữa các hiệp tăng sức mạnh và cơ đùi trước nhiều hơn nhóm nghỉ 1 phút. " +
      "Một tổng hợp 9 nghiên cứu: nghỉ trên 60 giây có lợi nhỏ cho tăng cơ, có lẽ vì giúp làm được nhiều tạ và số lần hơn; nghỉ quá 90 giây thì không thấy khác biệt rõ nữa. " +
      "Đồng hồ nghỉ của Forge mặc định 120 giây cho bài đa khớp và 90 giây cho bài đơn khớp; chưa thấy hồi thì cứ nghỉ thêm một chút.",
    sources: [SCHOENFELD_2016_REST, SINGER_2024],
  },
  {
    topicId: "edu.training.failure",
    titleVi: "Có cần tập tới kiệt sức?",
    bodyVi:
      "Không cần tập tới kiệt sức: dừng khi còn dư 1–2 lần vẫn tăng cơ gần như tương đương. " +
      "Một tổng hợp 15 nghiên cứu: tập tới hết sức chỉ nhỉnh hơn rất ít so với dừng sớm về tăng cơ; khi chỉ tính đúng lúc cơ không đẩy nổi lần nữa thì không thấy lợi rõ. " +
      "Một tổng hợp 15 nghiên cứu khác: tới hết sức hay không không khác về sức mạnh và kích thước cơ; riêng ở người đã tập, tới hết sức nhỉnh hơn một chút về tăng cơ. " +
      "Vì vậy tăng cơ không đòi hỏi tập tới kiệt sức. " +
      "Forge nhắm dừng khi còn khoảng 2 lần ở bài đa khớp và 1 lần ở bài đơn khớp, đủ gần để cơ phát triển mà không phải gồng những lần cuối.",
    sources: [REFALO_2023, GRGIC_2022],
    readFrom: ["rir.target"],
  },
  {
    topicId: "edu.training.recovery_time",
    titleVi: "Cơ cần bao lâu để hồi phục",
    bodyVi:
      "Tập tới kiệt sức làm cơ hồi chậm hơn, có khi tới 1–2 ngày; dừng sớm hơn thì hồi nhanh hơn. " +
      "Trong một nghiên cứu, 10 nam đã tập làm đẩy ngực và squat theo ba cách, trong đó một cách tập mọi hiệp tới hết sức. " +
      "Tập tới hết sức làm sức bật và tốc độ đẩy tạ giảm nhiều hơn ngay sau buổi, và làm chậm hồi phục tới 24–48 giờ sau buổi, kể cả khi tổng số lần bằng cách chia nhỏ hiệp. " +
      "Dừng trước khi hết sức thì cơ thể hồi lại nhanh hơn cho buổi kế tiếp. " +
      "Vì vậy Forge giữ số lần còn dư như mục tiêu, và cho tập nhẹ sớm khi bạn chững lại kèm đau hoặc mệt nhiều.",
    sources: [MORAN_NAVARRO_2017],
    readFrom: ["deload.reactive"],
  },
  {
    topicId: "edu.training.doms",
    titleVi: "Đau mỏi cơ hôm sau có phải tập tốt?",
    bodyVi:
      "Đau mỏi hôm sau không cho biết buổi tập tốt hay không: không đau vẫn có thể là một buổi tập tốt. " +
      "Đau mỏi cơ sau buổi tập, nhất là sau buổi tập nặng, rất hay gặp, và nhiều người coi đó là dấu hiệu buổi tập hiệu quả. " +
      "Một bài tổng quan đặt câu hỏi liệu mức đau mỏi có phải thước đo đáng tin cho việc cơ phát triển hay không, và chưa có bằng chứng cho thấy là có. " +
      "Vì vậy Forge không dựa vào độ mỏi để chỉnh buổi tập. " +
      "Mỏi cơ hôm sau là bình thường; đau ở khớp hay đau trong lúc tập mới là thứ nên ghi ở mức đau của hiệp, để Forge áp đèn vàng hoặc đèn đỏ.",
    sources: [SCHOENFELD_CONTRERAS_2013],
    readFrom: ["pain.light"],
  },
  {
    topicId: "edu.rir.how_to_rate",
    titleVi: "Cách chọn số lần còn dư",
    bodyVi:
      "Cuối mỗi hiệp, tự hỏi nếu phải làm tiếp thì mình còn được mấy lần nữa, rồi chọn số đó ở mục “Còn làm thêm được mấy lần?”. " +
      "Số lần còn dư (RIR) là số lần bạn còn làm thêm được, đúng kỹ thuật, trước khi hết sức. " +
      "Một nghiên cứu đưa ra thang độ nặng theo số lần còn dư (nặng nhất là không còn lần nào, kế đó là còn 1 lần, cứ thế), và thấy càng gần hết sức thì thanh tạ đi càng chậm, ở cả người tập lâu lẫn người mới. " +
      "Trong một nghiên cứu khác, 24 người đã tập đẩy ngực ở 75% mức tạ tối đa tới hết sức và báo lúc thấy còn 1 hoặc còn 3; trung bình họ chỉ đoán lệch 0,65 lần, hơi nghiêng về đoán thiếu, và độ chính xác không phụ thuộc giới hay số năm tập. " +
      "Đoán lệch một chút là bình thường; ghi đều mỗi hiệp quan trọng hơn ghi thật chính xác.",
    sources: [ZOURDOS_2016, REFALO_2024],
    readFrom: ["rir.target"],
  },
  {
    topicId: "edu.rir.autoreg_evidence",
    titleVi: "Chỉnh tạ theo số lần còn dư có tốt hơn không",
    bodyVi:
      "Chỉnh tạ theo số lần còn dư không làm bạn mạnh hơn hẳn, nhưng cũng không kém, và dễ theo hơn. " +
      "Một tổng hợp nghiên cứu ở người đã tập tạ cho thấy: trong 6 nghiên cứu so cách chọn mức tạ, chọn theo số lần còn dư hay theo tốc độ thanh tạ cho sức mạnh tăng tương đương cách dùng một phần trăm cố định (chênh 2,07 kg, có thể chỉ do ngẫu nhiên). " +
      "Forge chọn cách này vì không cần thử mức tạ nặng nhất và tự theo kịp những ngày bạn khỏe hay mệt.",
    sources: [HICKMOTT_2022],
    readFrom: ["autoreg.adjust"],
  },
  {
    topicId: "edu.rir.accuracy",
    titleVi: "Người tập đoán số lần còn dư lệch bao nhiêu",
    bodyVi:
      "Người tập thường đoán lệch khoảng 1 lần, nên Forge chỉnh tạ dần qua nhiều buổi chứ không theo một lần đoán. " +
      "Một tổng hợp 12 nghiên cứu với 414 người: trung bình người tập đoán thiếu khoảng 1 lần (0,95 lần), tức thực tế còn làm được nhiều hơn mình nghĩ. " +
      "Đoán chính xác hơn khi đã gần hết sức và khi hiệp không quá 12 lần; trình độ tập gần như không ảnh hưởng. " +
      "Trong một nghiên cứu khác, 25 nam đã tập squat ở 70% mức tạ tối đa tới hết sức, trung bình 16 lần một hiệp; lúc gọi “còn 1”, thực tế lệch khoảng 2 lần (2,05), và gọi càng xa lúc hết sức thì càng lệch. " +
      "Vì vậy Forge chỉnh tạ theo số lần còn dư bạn ghi qua nhiều buổi chứ không theo một lần: lệch 1 lần thì bỏ qua, lệch từ 2 lần trở lên mới chỉnh nhẹ hiệp sau, còn mức tạ các buổi sau chỉ tăng từng bước nhỏ, nên một lần đoán sai được sửa dần.",
    sources: [HALPERIN, ZOURDOS_2021],
    readFrom: ["rir.target", "autoreg.adjust"],
  },
  {
    topicId: "edu.training.periodization",
    titleVi: "Có cần chu kỳ phức tạp?",
    bodyVi:
      "Không cần chu kỳ phức tạp: tăng tạ dần và có tuần tập nhẹ là đủ. " +
      "Một tổng hợp 35 nghiên cứu có cùng tổng số hiệp: chia chu kỳ, tức đổi số hiệp và mức tạ theo kế hoạch, giúp mức tạ tối đa tăng hơn một chút nhưng không giúp cơ to hơn. " +
      "Kiểu đổi theo ngày hoặc theo tuần chỉ hơn kiểu tăng dần đều về sức mạnh ở người đã tập. " +
      "Vì vậy Forge giữ giáo án đơn giản: tăng tạ dần, thêm tuần tập nhẹ theo lịch, không xếp chu kỳ phức tạp.",
    sources: [MOESGAARD_2022],
    readFrom: ["deload.scheduled"],
  },
  {
    topicId: "edu.training.variation",
    titleVi: "Có cần đổi bài thường xuyên?",
    bodyVi:
      "Không cần đổi bài thường xuyên; giữ bài qua các tuần giúp bạn tăng tạ và thấy tiến bộ. " +
      "Một tổng hợp 8 nghiên cứu với 241 nam trẻ cho thấy đổi bài có chủ đích, chọn bài tác động vào các phần khác nhau của cơ, có thể giúp cơ phát triển đều từng vùng và tăng sức mạnh. " +
      "Còn đổi bài liên tục, ngẫu nhiên, hoặc đổi sang bài có kích thích trùng lặp, thì có thể làm kết quả kém đi. " +
      "Vì vậy giáo án của Forge chia sẵn các buổi với bài chính khác nhau, rồi giữ bài qua các tuần để bạn tăng tạ và thấy tiến bộ. " +
      "Khi đau, thiếu máy hoặc bạn muốn đổi, Forge xếp bài thay thế theo độ giống bài gốc.",
    sources: [KASSIANO_2022],
    readFrom: ["swap.ranked"],
  },
  {
    topicId: "edu.volume.upper_limit",
    titleVi: "Thêm hiệp mãi có tốt hơn?",
    bodyVi:
      "Thêm hiệp chỉ có lợi tới một mức; quá khoảng 20 hiệp mỗi tuần cho một nhóm cơ thì chưa thấy lợi rõ. " +
      "Một tổng hợp các nghiên cứu ở nam trẻ đã tập: 12–20 hiệp mỗi tuần cho một nhóm cơ cho kết quả như trên 20 hiệp ở đùi trước và tay trước, chỉ tay sau thấy lợi khi tập nhiều hơn; các tác giả gợi ý 12–20 hiệp mỗi tuần. " +
      "Trong một nghiên cứu khác, 27 vận động viên sức mạnh tăng số hiệp mỗi tuần lên 1,5 lần trong 7 tuần nhưng không to hơn hay khỏe hơn nhóm tập như cũ. " +
      "Vì vậy dải hiệp của Forge cho trình độ nâng cao là 12–20 hiệp mỗi tuần: quá mức đó, bằng chứng còn chưa rõ mà tốn thêm thời gian.",
    sources: [BAZ_VALLE_2022, RANTILA_2026],
    readFrom: ["volume.band"],
  },
  {
    topicId: "edu.volume.size_vs_strength",
    titleVi: "Thêm hiệp giúp cơ to hơn là khỏe hơn",
    bodyVi:
      "Thêm hiệp chủ yếu giúp cơ to hơn, còn sức mạnh tăng theo nhịp riêng. " +
      "Trong một nghiên cứu, 34 nam đã tập, 3 buổi mỗi tuần trong 8 tuần, mỗi bài 1, 3 hoặc 5 hiệp mỗi buổi. " +
      "Sức mạnh và sức bền tăng như nhau ở cả ba nhóm, kể cả nhóm chỉ tập khoảng 13 phút mỗi buổi; còn cơ to thêm nhiều hơn khi tập nhiều hiệp hơn. " +
      "Vì vậy sức mạnh tăng chậm chưa chắc là cơ không phát triển.",
    sources: [SCHOENFELD_2019_VOLUME],
    readFrom: ["progress.strength_range"],
  },
  {
    topicId: "edu.volume.individual",
    titleVi: "Mỗi người hợp một mức hiệp khác nhau",
    bodyVi:
      "Mỗi người hợp một số hiệp khác nhau, nên dải hiệp của Forge chỉ là điểm khởi đầu. " +
      "Trong một nghiên cứu, 16 người đã tập, mỗi người tập hai chân theo hai cách trong 8 tuần. " +
      "Một chân theo mức chung 22 hiệp mỗi tuần, chân kia theo 1,2 lần số hiệp mỗi tuần họ đã ghi trong sổ tập. " +
      "Chân tập theo mức của riêng mình to thêm nhiều hơn, khoảng 1,08 cm² tiết diện cơ đùi ngoài. " +
      "Vì vậy dải hiệp theo trình độ của Forge chỉ là điểm khởi đầu, không phải con số đúng cho mọi người; Forge chưa tự đổi dải này theo số hiệp bạn đã tập.",
    sources: [SCARPELLI_2022],
    readFrom: ["volume.band"],
  },
  {
    topicId: "edu.deload.not_rest",
    titleVi: "Tập nhẹ chứ không nghỉ hẳn",
    bodyVi:
      "Tuần tập nhẹ vẫn tập, chỉ nhẹ hơn, vì nghỉ hẳn có thể làm sức mạnh tăng chậm hơn. " +
      "Trong một nghiên cứu, 39 người đã tập theo chương trình 9 tuần; một nhóm nghỉ hẳn 1 tuần ở giữa, nhóm kia tập liên tục. " +
      "Cơ chân to lên như nhau, nhưng nhóm tập liên tục tăng sức mạnh chân nhiều hơn và thấy sẵn sàng tập hơn một chút. " +
      "Một khảo sát 246 vận động viên sức mạnh và thể hình: ai cũng có tuần tập nhẹ, trung bình dài 6,4 ngày và cứ khoảng 5,6 tuần một lần; họ giữ bài và số buổi, bớt hiệp, bớt tạ và dừng mỗi hiệp sớm hơn. " +
      "Tuần tập nhẹ của Forge cũng giữ nguyên bài, bớt khoảng 40% số hiệp và dừng mỗi hiệp sớm hơn 2 lần, chứ không nghỉ hẳn.",
    sources: [COLEMAN_2024, ROGERSON_2024],
    readFrom: ["deload.scheduled"],
  },
];
