import { CURRIER_2026, type Source, TRAN_2026, VUORINEN_2021, ZHENG_2015 } from "../evidence.ts";
import type { TopicCard } from "./types.ts";

// Each DOI below was checked on Crossref (first author, journal, title) and each PMID on PubMed
// (esearch by DOI) on 2026-10-29. Barakat 2020 has no PubMed record; its abstract comes from Crossref.
// Years are the issue years PubMed lists (Garthe 2013, Han 2019 and Windred 2024 were online a year
// earlier). Kept module-local so the other topic batches cannot collide with these names through
// index.ts.
const ORSAMA_2014: Source = {
  citation: "Orsama AL et al. 2014, Obes Facts",
  doi: "10.1159/000356147",
  pmid: "24504358",
  strength: "weak",
};
const SANGHVI_2015: Source = {
  citation: "Sanghvi A et al. 2015, Am J Clin Nutr",
  doi: "10.3945/ajcn.115.111070",
  pmid: "26040640",
  strength: "moderate",
};
const IRAKI_2019: Source = {
  citation: "Iraki J et al. 2019, Sports (Basel)",
  doi: "10.3390/sports7070154",
  pmid: "31247944",
  strength: "weak",
};
const SLATER_2019: Source = {
  citation: "Slater GJ et al. 2019, Front Nutr",
  doi: "10.3389/fnut.2019.00131",
  pmid: "31482093",
  strength: "weak",
};
const GARTHE_2013: Source = {
  citation: "Garthe I et al. 2013, Eur J Sport Sci",
  doi: "10.1080/17461391.2011.643923",
  pmid: "23679146",
  strength: "weak",
};
const LEVINE_1999: Source = {
  citation: "Levine JA et al. 1999, Science",
  doi: "10.1126/science.283.5399.212",
  pmid: "9880251",
  strength: "weak",
};
const CAREAU_2021: Source = {
  citation: "Careau V et al. 2021, Curr Biol",
  doi: "10.1016/j.cub.2021.08.016",
  pmid: "34453886",
  strength: "moderate",
};
const KREITZMAN_1992: Source = {
  citation: "Kreitzman SN et al. 1992, Am J Clin Nutr",
  doi: "10.1093/ajcn/56.1.292S",
  pmid: "1615908",
  strength: "moderate",
};
const BARAKAT_2020: Source = {
  citation: "Barakat C et al. 2020, Strength Cond J",
  doi: "10.1519/SSC.0000000000000584",
  strength: "weak",
};
const JAGIM_2018: Source = {
  citation: "Jagim AR et al. 2018, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000002111",
  pmid: "28682934",
  strength: "moderate",
};
const ONEILL_2023: Source = {
  citation: "O'Neill JER et al. 2023, Sports Med",
  doi: "10.1007/s40279-023-01896-z",
  pmid: "37632665",
  strength: "moderate",
};
const CHOE_2025: Source = {
  citation: "Choe JP, Kang M 2025, Physiol Meas",
  doi: "10.1088/1361-6579/adca82",
  pmid: "40199339",
  strength: "moderate",
};
const TROMMELEN_2023: Source = {
  citation: "Trommelen J et al. 2023, Cell Rep Med",
  doi: "10.1016/j.xcrm.2023.101324",
  pmid: "38118410",
  strength: "weak",
};
const SCHOENFELD_ARAGON_2018: Source = {
  citation: "Schoenfeld BJ, Aragon AA 2018, J Int Soc Sports Nutr",
  doi: "10.1186/s12970-018-0215-1",
  pmid: "29497353",
  strength: "weak",
};
const SCHOENFELD_2013_TIMING: Source = {
  citation: "Schoenfeld BJ et al. 2013, J Int Soc Sports Nutr",
  doi: "10.1186/1550-2783-10-53",
  pmid: "24299050",
  strength: "moderate",
};
const HAN_2019: Source = {
  citation: "Han F et al. 2019, Br J Nutr",
  doi: "10.1017/S0007114518003033",
  pmid: "30396372",
  strength: "weak",
};
const DEVRIES_2018: Source = {
  citation: "Devries MC et al. 2018, J Nutr",
  doi: "10.1093/jn/nxy197",
  pmid: "30383278",
  strength: "moderate",
};
const KREIDER_2017: Source = {
  citation: "Kreider RB et al. 2017, J Int Soc Sports Nutr (ISSN)",
  doi: "10.1186/s12970-017-0173-z",
  pmid: "28615996",
  strength: "strong",
};
const JAGER_2017: Source = {
  citation: "Jäger R et al. 2017, J Int Soc Sports Nutr (ISSN)",
  doi: "10.1186/s12970-017-0177-8",
  pmid: "28642676",
  strength: "strong",
};
const GUEST_2021: Source = {
  citation: "Guest NS et al. 2021, J Int Soc Sports Nutr (ISSN)",
  doi: "10.1186/s12970-020-00383-4",
  pmid: "33388079",
  strength: "strong",
};
const SIMPSON_2017: Source = {
  citation: "Simpson CC, Mazzeo SE 2017, Eat Behav",
  doi: "10.1016/j.eatbeh.2017.02.002",
  pmid: "28214452",
  strength: "weak",
};
const ROTH_2024: Source = {
  citation: "Roth AM et al. 2024, Appetite",
  doi: "10.1016/j.appet.2024.107610",
  pmid: "39069082",
  strength: "moderate",
};
const BENN_2016: Source = {
  citation: "Benn Y et al. 2016, Health Psychol Rev",
  doi: "10.1080/17437199.2016.1138871",
  pmid: "26742706",
  strength: "moderate",
};
const WHO_2004: Source = {
  citation: "WHO Expert Consultation 2004, Lancet",
  doi: "10.1016/S0140-6736(03)15268-3",
  pmid: "14726171",
  strength: "strong",
};
const WATSON_2015: Source = {
  citation: "Watson NF et al. 2015, Sleep (AASM/SRS)",
  doi: "10.5665/sleep.4716",
  pmid: "26039963",
  strength: "strong",
};
const LAMON_2021: Source = {
  citation: "Lamon S et al. 2021, Physiol Rep",
  doi: "10.14814/phy2.14660",
  pmid: "33400856",
  strength: "weak",
};
const CRAVEN_2022: Source = {
  citation: "Craven J et al. 2022, Sports Med",
  doi: "10.1007/s40279-022-01706-y",
  pmid: "35708888",
  strength: "moderate",
};
const WINDRED_2024: Source = {
  citation: "Windred DP et al. 2024, Sleep",
  doi: "10.1093/sleep/zsad253",
  pmid: "37738616",
  strength: "weak",
};

// Every figure below is read from the PubMed (or Crossref) abstract of the card's own source, with
// two kinds of exception. Forge's own constants: ENERGY (0,5% and 0,25% gain rates, 3 years),
// CHECKIN (150 kcal step, 115% edge, 4 weigh-ins in 7 days, 7 days skipped after a large
// change, 14-day rate), MACROS (0,4 g/kg per meal, 0,8 g/kg kidney cap). And "7 giờ" in
// edu.sleep.hours: Watson's PubMed abstract only says a recommendation was made; the number is the
// consensus statement itself (PMC4434546, "Adults should sleep 7 or more hours per night").
export const NUTRITION_TOPICS: TopicCard[] = [
  {
    topicId: "edu.gain.surplus_size",
    titleVi: "Ăn dư bao nhiêu là vừa",
    bodyVi:
      "Khi tăng cơ, chỉ nên ăn dư một chút: Forge cho ăn dư đúng phần cần để tăng theo tốc độ bạn chọn, không đặt thêm trần theo phần trăm. " +
      "Tổng hợp nghiên cứu ở người tập thể hình tự nhiên khuyên ăn dư khoảng 10–20% và tăng khoảng 0,25–0,5% cân nặng mỗi tuần với người mới và người tập trung bình; người tập lâu năm nên dư ít hơn và tăng chậm hơn. " +
      "Nhưng chưa ai biết mức dư nào là tốt nhất cho tăng cơ, và các con số hay được khuyên chưa từng được kiểm chứng ở người tập tạ. " +
      "Vì bằng chứng còn ít, Forge chọn phía thận trọng: tăng tối đa 0,5% cân nặng mỗi tuần, 0,25% khi bạn đã tập trên 3 năm. " +
      "Mục tiêu là lên cơ đều mà không thêm mỡ nhiều hơn cần thiết.",
    sources: [IRAKI_2019, SLATER_2019],
    readFrom: ["energy.rate"],
  },
  {
    topicId: "edu.gain.fast_gain_fat",
    titleVi: "Tăng nhanh thì thêm mỡ",
    bodyVi:
      "Ăn dư quá tay chủ yếu thêm mỡ chứ không thêm cơ. " +
      "Một nghiên cứu chia ngẫu nhiên 39 vận động viên đỉnh cao vào hai nhóm trong một đợt tăng cân 8–12 tuần; cả hai nhóm tập thêm 4 buổi sức mạnh mỗi tuần. " +
      "Nhóm ăn theo thực đơn dư năng lượng ăn nhiều hơn (khoảng 3.585 so với 2.964 kcal mỗi ngày) và tăng cân nhiều hơn (3,9% so với 1,5%). " +
      "Nhưng mỡ của nhóm này cũng tăng nhiều hơn hẳn (15% so với 3%), trong khi khối nạc tăng như nhau ở hai nhóm. " +
      "Vì vậy Forge giới hạn tốc độ tăng: tối đa 0,5% cân nặng mỗi tuần (0,25% khi đã tập trên 3 năm).",
    sources: [GARTHE_2013],
    readFrom: ["energy.caps"],
  },
  {
    topicId: "edu.gain.hard_gainer",
    titleVi: "Ăn nhiều mà không lên cân",
    bodyVi:
      "Có người ăn nhiều mà vẫn khó lên cân, vì cơ thể tự đốt thêm khi ăn dư; Forge xử lý bằng cách tính lượng calo giữ cân từ chính cân nặng của bạn. " +
      "Một nghiên cứu cho 16 người không béo ăn dư 1.000 kcal mỗi ngày trong 8 tuần. " +
      "Hai phần ba phần calo đốt thêm đến từ vận động ngoài giờ tập: cựa quậy, giữ tư thế, đi lại trong ngày. " +
      "Lượng mỡ tích thêm chênh nhau tới 10 lần giữa người này với người kia, và ai tự vận động thêm nhiều thì ít lên mỡ. " +
      "Một nghiên cứu khác với 1.754 người thấy cơ thể bù lại trung bình 28% năng lượng tiêu cho vận động, và mức bù khác nhau nhiều giữa người với người, nên không công thức nào đoán trước được cho từng người. " +
      "Mỗi tuần chỉ tiêu đổi tối đa 150 kcal mỗi ngày, và số tính từ cân được giữ tới 115% ước tính theo công thức. " +
      "Tuần nào bạn trả lời “Gần đúng” về lượng ăn, Forge tin cân của bạn và cho lượng calo giữ cân vượt giới hạn 115% đó. " +
      "Nếu cân vẫn đứng yên, hãy kiểm tra lại: bạn có ăn gần đúng chỉ tiêu và cân ít nhất 4 buổi sáng mỗi tuần không?",
    sources: [LEVINE_1999, CAREAU_2021],
    readFrom: ["checkin.recheck"],
  },
  {
    topicId: "edu.gain.first_week_jump",
    titleVi: "Tuần đầu cân tăng vọt",
    bodyVi:
      "Mấy ngày đầu ăn dư, cân có thể nhảy nhanh, phần lớn là nước chứ chưa phải cơ hay mỡ. " +
      "Cơ thể trữ tinh bột trong gan và cơ (glycogen), và mỗi phần glycogen được trữ kèm khoảng 3–4 phần nước. " +
      "Ở người ăn kiêng rất ít calo, cân thay đổi nhanh lúc đầu phần lớn do glycogen và nước, và khi ăn nhiều tinh bột trở lại thì cân tăng vọt. " +
      "Cùng cơ chế đó, khi bạn bắt đầu ăn dư, nhất là ăn thêm cơm và tinh bột, cân mấy ngày đầu có thể nhảy nhanh (suy ra từ cơ chế trên, nghiên cứu không đo ở người ăn dư). " +
      "Vì vậy Forge nhìn cân nặng trung bình và tốc độ theo 14 ngày, và sau khi chỉ tiêu đổi nhiều thì bỏ qua 7 ngày cân đầu khi chỉnh calo.",
    sources: [KREITZMAN_1992],
    readFrom: ["weight.trend"],
  },
  {
    topicId: "edu.gain.recomp",
    titleVi: "Vừa giảm mỡ vừa tăng cơ được không?",
    bodyVi:
      "Được: vừa giảm mỡ vừa tăng cơ có thể xảy ra, kể cả khi bạn đã tập lâu. " +
      "Một bài tổng quan cho thấy giảm mỡ và tăng cơ cùng lúc không chỉ xảy ra ở người mới tập hay người thừa cân, mà cả ở người đã tập tạ. " +
      "Hai yếu tố chính là tập tạ có tăng tiến và ăn uống theo bằng chứng; giấc ngủ cũng góp phần. " +
      "Bài cũng lưu ý rằng cách đo thành phần cơ thể có sai số, nên cần đọc từng kết quả thận trọng. " +
      "Vì vậy phần tập của “Thể trạng đẹp” giống hệt mục tiêu tăng cân, không phải một mức nằm giữa tăng và giảm: mỗi nhóm cơ từ 10 hiệp mỗi tuần, tạ tăng dần, dừng khi còn dư 1–3 lần. " +
      "Một tổng hợp lớn của hội y học thể thao Mỹ thấy cơ to hơn khi mỗi nhóm cơ có từ 10 hiệp mỗi tuần và tạ tăng dần, ở cả người mới lẫn người đã tập. " +
      "Chỉ cách ăn là khác, và khác ở số calo: giữ cân thay vì ăn dư. Đạm thì giống mục tiêu tăng cân, vì tập tạ cần đủ đạm ở cả hai: Forge đặt 1,6 g đạm mỗi kg cân nặng (xem thẻ “Đạm mỗi ngày”). " +
      "Ăn ít hơn mức giữ cân khoảng 500 kcal mỗi ngày đã làm mất phần cơ tăng thêm (xem thẻ “Giảm cân mà vẫn giữ sức”). Bằng chứng cho phép ăn ít hơn mức giữ cân một chút, nhưng Forge không đặt mức ăn ít hơn cho mục tiêu này. " +
      "Vì ăn ở mức giữ cân nên cân gần như đứng yên: hãy theo dõi vòng eo và sức nâng tối đa thay vì cân. " +
      "Nếu ưu tiên của bạn là lên cơ nhanh hơn, mục tiêu tăng cân hợp hơn: tập y như vậy, chỉ ăn dư một chút.",
    sources: [BARAKAT_2020, CURRIER_2026],
    readFrom: ["progress.lean_gain_range"],
  },
  {
    topicId: "edu.energy.rmr_muscular",
    titleVi: "Công thức tính sai với người nhiều cơ",
    bodyVi:
      "Công thức chỉ là điểm xuất phát, vì nó hay tính thiếu với người nhiều cơ. " +
      "Một nghiên cứu đo số calo đốt lúc nghỉ của 22 nữ và 28 nam vận động viên rồi so với 5 công thức hay dùng: cả 5 đều tính thấp hơn số đo thật. " +
      "Một tổng hợp 29 nghiên cứu với 1.430 vận động viên thấy độ chính xác của các công thức chênh nhau nhiều. " +
      "Công thức Forge dùng để ước tính ban đầu nằm trong nhóm lệch rõ so với số đo thật ở vận động viên. " +
      "Vì vậy mỗi tuần Forge chỉnh lượng calo giữ cân theo cân nặng trung bình của bạn.",
    sources: [JAGIM_2018, ONEILL_2023],
    readFrom: ["energy.maintenance"],
  },
  {
    topicId: "edu.energy.how_learned",
    titleVi: "Forge tính lượng calo giữ cân từ cân của bạn thế nào",
    bodyVi:
      "Forge so chỉ tiêu bạn đã ăn với tốc độ cân thay đổi, để biết cơ thể bạn thật sự cần bao nhiêu calo. " +
      "Cụ thể: lấy chỉ tiêu bạn đã ăn trừ phần calo ứng với tốc độ thay đổi cân trong 28 ngày, rồi mỗi tuần chỉ dịch lượng calo giữ cân 40% về phía con số đó. " +
      "Từng tuần có thể lệch, nên Forge cần đủ lần cân và không đổi chỉ tiêu quá 150 kcal mỗi tuần. " +
      "Cách này đã được thử trên 140 người ăn giảm calo trong 2 năm (người giảm cân, không phải người tăng cân), chỉ dùng thông tin ban đầu và các lần cân. " +
      "So với cách đo chuẩn trong phòng thí nghiệm, trung bình nó lệch dưới 40 kcal mỗi ngày, còn từng người lệch khoảng 215 kcal mỗi ngày.",
    sources: [SANGHVI_2015],
    readFrom: ["checkin.weekly_adjust"],
  },
  {
    topicId: "edu.energy.no_watch_kcal",
    titleVi: "Forge không cộng calo của đồng hồ",
    bodyVi:
      "Forge không cộng calo vận động của đồng hồ vào chỉ tiêu ăn, vì làm vậy là đếm trùng mà số đó lại không chính xác. " +
      "Lượng calo giữ cân của Forge đã tính giờ tập của bạn, và được chỉnh theo cân nặng trung bình. " +
      "Một tổng hợp 56 nghiên cứu về Apple Watch thấy nhịp tim và số bước khá sát, nhưng calo tiêu hao thì kém chính xác: mọi nhóm phân tích đều có sai số trung bình vượt ngưỡng 10% thường coi là đạt. " +
      "Cơ thể còn bù lại trung bình 28% năng lượng tiêu cho vận động (nghiên cứu 1.754 người), nên chỉ khoảng 72% số calo đốt thêm thật sự làm tổng tiêu hao trong ngày tăng lên.",
    sources: [CHOE_2025, CAREAU_2021],
    readFrom: ["energy.maintenance"],
  },
  {
    topicId: "edu.protein.per_meal",
    titleVi: "Mỗi bữa hấp thu được bao nhiêu đạm?",
    bodyVi:
      "Không có trần cứng cho mỗi bữa: cơ vẫn dùng đạm của bữa nhiều đạm, chỉ dùng chậm và kéo dài hơn. " +
      "Có ý cho rằng mỗi bữa cơ chỉ dùng được khoảng 20–25 g đạm, phần dư bị đốt bỏ. " +
      "Một bài tổng quan xem lại bằng chứng: ăn quá 20 g thì cơ thể đốt nhiều đạm hơn, nhưng không phải toàn bộ phần thêm bị bỏ phí; các tác giả gợi ý khoảng 0,4 g/kg mỗi bữa, chia ít nhất 4 bữa để đạt tối thiểu 1,6 g/kg mỗi ngày. " +
      "Một nghiên cứu khác cho người vừa tập ăn 100 g đạm thì phản ứng tạo cơ lớn hơn và kéo dài hơn (trên 12 giờ) so với 25 g. " +
      "Forge gợi ý mỗi bữa khoảng 0,4 g/kg vì chia đều nhiều bữa là cách dễ ăn đủ đạm cả ngày, không phải vì phần dư bị bỏ phí.",
    sources: [TROMMELEN_2023, SCHOENFELD_ARAGON_2018],
    readFrom: ["protein.target"],
  },
  {
    topicId: "edu.protein.timing",
    titleVi: "Ăn đạm ngay sau tập?",
    bodyVi:
      "Không cần vội ăn đạm ngay sau tập: ăn đủ đạm cả ngày mới là điều quan trọng. " +
      "Một tổng hợp 23 nghiên cứu (525 người) về tăng cơ và 20 nghiên cứu (478 người) về sức mạnh cho thấy: khi gộp đơn giản, ăn đạm quanh buổi tập có vẻ giúp tăng cơ ở mức nhỏ đến vừa. " +
      "Nhưng khi tính cả các yếu tố khác, nhất là tổng lượng đạm, thì không còn khác biệt về tăng cơ lẫn sức mạnh; với tăng cơ, tổng đạm cả ngày mới là điều quan trọng nhất. " +
      "Vì vậy Forge chỉ đặt chỉ tiêu đạm cho cả ngày.",
    sources: [SCHOENFELD_2013_TIMING],
    readFrom: ["protein.target"],
  },
  {
    topicId: "edu.protein.rice_quality",
    titleVi: "Đạm trong cơm có tính không?",
    bodyVi:
      "Đạm trong cơm vẫn được tính, vì chỉ tiêu đạm của Forge là tổng lượng đạm trong ngày. " +
      "Nhưng chất lượng đạm, tức đủ các axit amin thiết yếu và tiêu hóa được bao nhiêu, khác nhau giữa các loại thực phẩm. " +
      "Một nghiên cứu chấm điểm chất lượng đạm của 9 loại ngũ cốc nấu chín (thí nghiệm trên chuột): gạo trắng được 37, gạo lứt 42, cao nhất là kiều mạch 68. " +
      "Vì vậy đừng để cơm gánh phần lớn chỉ tiêu đạm: mỗi bữa nên có thêm thịt, cá, trứng, sữa hoặc đậu.",
    sources: [HAN_2019],
    readFrom: ["protein.target"],
  },
  {
    topicId: "edu.protein.kidney_healthy",
    titleVi: "Ăn nhiều đạm có hại thận?",
    bodyVi:
      "Ở người khỏe, ăn nhiều đạm không hại thận; người đã có bệnh thận thì khác. " +
      "Một tổng hợp 28 nghiên cứu (1.358 người lớn không có bệnh thận) đã so chế độ nhiều đạm (từ 1,5 g/kg mỗi ngày) với chế độ đạm thường hoặc ít. " +
      "Kết quả cho thấy sau nghiên cứu, mức lọc của thận ở nhóm nhiều đạm nhỉnh hơn một chút, nhưng mức thay đổi không khác giữa hai nhóm. " +
      "Kết luận: ở người lớn khỏe mạnh, ăn nhiều đạm không làm hại chức năng thận. " +
      "Điều này không áp dụng cho người đã có bệnh thận. " +
      "Khi bạn khai có bệnh thận ở phần câu hỏi sức khỏe lúc đầu, Forge giữ đạm tối đa 0,8 g/kg, và mức phù hợp do bác sĩ quyết định.",
    sources: [DEVRIES_2018],
    readFrom: ["protein.target"],
  },
  {
    topicId: "edu.supplement.creatine",
    titleVi: "Creatine",
    bodyVi:
      "Creatine giúp tập nặng tốt hơn và an toàn với người khỏe, nhưng không bắt buộc. " +
      "Theo Hội Dinh dưỡng Thể thao Quốc tế, creatine làm tăng lượng creatine trong cơ, giúp tập cường độ cao tốt hơn và từ đó tiến bộ hơn theo thời gian; nó cũng có thể giúp hồi phục sau tập. " +
      "Dùng ngắn hạn và dài hạn, tới 30 g mỗi ngày trong 5 năm, được ghi nhận là an toàn và dung nạp tốt ở người khỏe; con số này là mức đã được nghiên cứu, không phải liều nên uống. " +
      "Creatine không bắt buộc, và Forge không tính nó vào chỉ tiêu nào. " +
      "Nếu bạn đang có bệnh hoặc dùng thuốc, hãy hỏi bác sĩ trước khi dùng.",
    sources: [KREIDER_2017],
    readFrom: ["macros.split"],
  },
  {
    topicId: "edu.supplement.whey",
    titleVi: "Whey có cần không?",
    bodyVi:
      "Whey không bắt buộc: đồ ăn thường đủ cho bạn đạt chỉ tiêu đạm. " +
      "Theo Hội Dinh dưỡng Thể thao Quốc tế, đa số người tập cần khoảng 1,4–2,0 g đạm mỗi kg mỗi ngày, và hoàn toàn có thể ăn đủ bằng đồ ăn thường. " +
      "Bột đạm như whey chỉ là một cách tiện để ăn đủ đạm có chất lượng. " +
      "Hội này gợi ý mỗi lần ăn khoảng 20–40 g đạm chất lượng cao (khoảng 0,25 g/kg), chia đều mỗi 3–4 giờ; ăn trước hay sau buổi tập đều được, tùy bạn thấy hợp. " +
      "Nếu bữa ăn hằng ngày đã đủ chỉ tiêu đạm của Forge thì không cần whey.",
    sources: [JAGER_2017],
    readFrom: ["protein.target"],
  },
  {
    topicId: "edu.supplement.caffeine",
    titleVi: "Cà phê trước buổi tập",
    bodyVi:
      "Cà phê trước buổi tập giúp tập tốt hơn một chút, nhưng có thể làm khó ngủ. " +
      "Theo Hội Dinh dưỡng Thể thao Quốc tế, caffeine giúp nhiều mặt của hiệu suất tập, như sức bền cơ, tốc độ động tác và sức mạnh, ở nhiều nhưng không phải mọi nghiên cứu, với mức lợi nhỏ đến vừa. " +
      "Liều cho tác dụng ổn định là 3–6 mg mỗi kg cân nặng, thường dùng khoảng 60 phút trước khi tập; liều rất cao như 9 mg/kg gây nhiều tác dụng phụ mà không cần thiết. " +
      "Mỗi người phản ứng khác nhau: có người khó ngủ hay bồn chồn sau khi dùng caffeine. " +
      "Nếu bạn tập buổi tối và thấy khó ngủ, hãy bớt hoặc bỏ cà phê trước buổi tập. " +
      "Caffeine không bắt buộc; tập không có cà phê vẫn tiến bộ.",
    sources: [GUEST_2021],
    readFrom: ["macros.split"],
  },
  {
    topicId: "edu.nutrition.hide_numbers",
    titleVi: "Chế độ ẩn số",
    bodyVi:
      "Nếu nhìn số làm bạn căng thẳng, hãy bật “Ẩn số”: Forge vẫn chạy như cũ, chỉ không hiện số. " +
      "Một khảo sát 493 sinh viên: người dùng app đếm calo lo lắng về ăn uống và kiêng khem nhiều hơn; đây là khảo sát một thời điểm nên chưa biết cái nào gây ra cái nào. " +
      "Một tổng hợp 9 nghiên cứu (13.507 người) không thấy việc tự theo dõi cân nặng hay ăn uống đi kèm triệu chứng rối loạn ăn uống ở người bình thường; các tác giả cho rằng yếu tố riêng của từng người quyết định ai bị ảnh hưởng. " +
      "Vì vậy với đa số, nhìn số không có hại. " +
      "Khi ẩn, số calo, đạm, béo, tinh bột và cân được ẩn đi, còn chỉ tiêu, việc chỉnh calo mỗi tuần và buổi tập vẫn chạy như cũ. " +
      "Số sức mạnh vẫn hiện vì đó không phải số cơ thể. " +
      "Lựa chọn này được nhớ trên máy bạn đang dùng.",
    sources: [SIMPSON_2017, ROTH_2024],
  },
  {
    topicId: "edu.weigh.daily_ok",
    titleVi: "Cân mỗi ngày để làm gì",
    bodyVi:
      "Cân mỗi sáng giúp Forge lọc nhiễu: một lần cân riêng lẻ nói được rất ít, vì cân lên xuống theo nước và thức ăn trong người. " +
      "Càng nhiều lần cân, cân nặng trung bình càng sát thực tế; Forge cần ít nhất 4 lần cân trong 7 ngày trước thứ Hai để chỉnh calo của tuần. " +
      "Bằng chứng về cân đều đặn đến từ người giảm cân. " +
      "Tổng hợp 17 nghiên cứu ở người lớn đang điều trị giảm cân: cân đều đi kèm giảm được nhiều cân hơn, và không đi kèm trầm cảm hay lo âu. " +
      "Một nghiên cứu theo dõi 9.768 người dùng cân thông minh: trung bình họ cân 2,8 lần mỗi tuần, và cân nhiều ngày hơn chỉ liên quan yếu với giảm cân (r = −0,111). " +
      "Đây là nghiên cứu về giảm và giữ cân, không nói gì về lên cơ. " +
      "Với bạn, cân đều là để Forge thấy cân nặng đang đi về đâu và chỉnh calo đúng hướng; quên vài ngày cũng không sao.",
    sources: [ZHENG_2015, VUORINEN_2021],
    readFrom: ["weight.trend"],
  },
  {
    topicId: "edu.weigh.weekend",
    titleVi: "Cân thứ Hai cao hơn là bình thường",
    bodyVi:
      "Cân thứ Hai cao hơn ngày thường là bình thường, không phải bạn đang tăng cân. " +
      "Một nghiên cứu theo dõi cân mỗi ngày của 80 người lớn (4.657 lần cân): cân thường cao nhất vào Chủ nhật và thứ Hai, rồi giảm dần trong tuần; tăng bắt đầu từ thứ Bảy, giảm bắt đầu từ thứ Ba. " +
      "Kiểu lên xuống này rõ nhất ở người giảm hoặc giữ cân và yếu nhất ở người tăng cân chậm. " +
      "Vì vậy Forge chỉnh calo theo cân nặng của 28 ngày chứ không theo một lần cân.",
    sources: [ORSAMA_2014],
    readFrom: ["weight.trend"],
  },
  {
    topicId: "edu.weigh.mood",
    titleVi: "Cân mỗi ngày có làm mình lo?",
    bodyVi:
      "Với đa số người, cân đều không làm tâm trạng tệ đi, nhưng không phải ai cũng vậy. " +
      "Một tổng hợp 29 nghiên cứu thấy nhìn chung, tự cân không liên quan tới cảm xúc (như lo âu, trầm cảm), cách nhìn về cơ thể hay rối loạn ăn uống. " +
      "Có một liên quan xấu nhỏ với một số mặt tâm lý như lòng tự trọng, và ở một số người ảnh hưởng có thể nặng hơn. " +
      "Một tổng hợp khác với 9 nghiên cứu (13.507 người) cũng không thấy theo dõi cân nặng đi kèm triệu chứng rối loạn ăn uống ở mức chung; ai bị ảnh hưởng là tùy từng người. " +
      "Nếu nhìn số cân làm bạn thấy nặng nề, hãy bật “Ẩn số”: số cân được ẩn đi, còn cân nặng trung bình và việc chỉnh calo mỗi tuần vẫn chạy như cũ.",
    sources: [BENN_2016, ROTH_2024],
    readFrom: ["weight.trend"],
  },
  {
    topicId: "edu.body.bmi_muscle",
    titleVi: "BMI không phân biệt cơ và mỡ",
    bodyVi:
      "BMI chỉ lấy cân nặng chia cho bình phương chiều cao, nên không biết phần cân đó là cơ hay mỡ. " +
      "Một nhóm chuyên gia của Tổ chức Y tế Thế giới thấy ở người châu Á, nguy cơ đái tháo đường týp 2 và bệnh tim mạch đã cao ở BMI thấp hơn ngưỡng thừa cân 25 của tổ chức này; mốc nguy cơ thay đổi từ 22 đến 25 tùy quần thể, và nhóm đề xuất mốc hành động 23. " +
      "Ngưỡng thừa cân của Bộ Y tế cũng bắt đầu từ 23. " +
      "Ngoài hai nguồn trên, theo chính cách tính BMI: khi bạn lên cơ, BMI có thể vào dải “thừa cân” dù mỡ không tăng. " +
      "Đừng dựa riêng vào BMI: theo dõi thêm vòng eo, tỉ lệ eo/chiều cao và sức mạnh của bạn.",
    sources: [WHO_2004, TRAN_2026],
    readFrom: ["body.measures"],
  },
  {
    topicId: "edu.sleep.hours",
    titleVi: "Ngủ bao nhiêu là đủ",
    bodyVi:
      "Người lớn nên ngủ từ 7 giờ trở lên mỗi đêm. " +
      "Đây là đồng thuận của các hội giấc ngủ Hoa Kỳ: ngủ đủ và đều đặn để có sức khỏe tốt nhất. " +
      "Ngủ đủ cũng là một phần của hồi phục sau tập. " +
      "Đây là lời khuyên chung: Forge không đo giấc ngủ của bạn. " +
      "Bài tập chững lại thì giấc ngủ là một trong những thứ đáng xem lại, cùng với ăn uống.",
    sources: [WATSON_2015],
    readFrom: ["stall.detected"],
  },
  {
    topicId: "edu.sleep.muscle",
    titleVi: "Thiếu ngủ và cơ bắp",
    bodyVi:
      "Thiếu ngủ làm cơ khó phát triển và làm buổi tập kém đi. " +
      "Một nghiên cứu cho 13 người trẻ khỏe thức trắng một đêm: so với khi ngủ bình thường, tổng hợp đạm cơ sau bữa ăn giảm 18%, cortisol tăng 21% và testosterone giảm 24%. " +
      "Một tổng hợp 69 bài báo: ngủ từ 6 giờ trở xuống trước khi tập làm hiệu suất giảm trung bình 7,56%, ở mọi loại bài kiểm tra, kể cả sức mạnh. " +
      "Ảnh hưởng rõ nhất khi thức trắng hoặc phải dậy sớm hơn thường lệ; bài kiểm tra buổi sáng hầu như không bị ảnh hưởng, còn buổi chiều thì có. " +
      "Đây là lời khuyên chung: Forge không đo giấc ngủ của bạn. " +
      "Nếu một bài chững lại, hãy xem lại cả giấc ngủ lẫn ăn uống.",
    sources: [LAMON_2021, CRAVEN_2022],
    readFrom: ["stall.detected"],
  },
  {
    topicId: "edu.sleep.regular",
    titleVi: "Giờ ngủ đều",
    bodyVi:
      "Đi ngủ và thức dậy vào giờ gần giống nhau mỗi ngày tốt cho sức khỏe, có khi hơn cả ngủ dài. " +
      "Một nghiên cứu dùng dữ liệu vòng đeo tay của 60.977 người trong UK Biobank (tuổi trung bình 62,8) để chấm độ đều của giờ ngủ và giờ dậy. " +
      "Sau trung bình 6,3 năm theo dõi, các nhóm ngủ đều hơn có nguy cơ tử vong thấp hơn 20–48% so với nhóm ngủ thất thường nhất, và ngủ đều cho biết nhiều hơn số giờ ngủ. " +
      "Đây là nghiên cứu quan sát ở người phần lớn đã lớn tuổi, chưa chứng minh ngủ đều gây ra kết quả đó. " +
      "Lời khuyên chung: cố đi ngủ và thức dậy vào giờ gần giống nhau mỗi ngày, kể cả cuối tuần. " +
      "Forge không đo giấc ngủ của bạn.",
    sources: [WINDRED_2024],
    readFrom: ["stall.detected"],
  },
];
