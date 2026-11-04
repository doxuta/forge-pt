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
    titleEn: "How big a surplus to eat",
    bodyEn:
      "When building muscle, eat only a small surplus: Forge adds just what you need to gain at the rate you chose, with no extra percentage cap. " +
      "A review on natural bodybuilders advises a surplus of about 10–20% and gaining about 0.25–0.5% of body weight a week for beginners and intermediate lifters; long-time lifters should eat a smaller surplus and gain more slowly. " +
      "But no one knows which surplus is best for building muscle, and the commonly advised numbers have never been tested in lifters. " +
      "With so little evidence, Forge takes the cautious side: gain at most 0.5% of body weight a week, 0.25% once you've trained over 3 years. " +
      "The aim is steady muscle without more fat than needed.",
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
    titleEn: "Gaining fast adds fat",
    bodyEn:
      "Eating far too much mostly adds fat, not muscle. " +
      "One study randomly split 39 elite athletes into two groups for an 8–12 week gaining phase; both added 4 strength sessions a week. " +
      "The group on a surplus meal plan ate more (about 3,585 vs 2,964 kcal a day) and gained more weight (3.9% vs 1.5%). " +
      "But that group's fat also rose far more (15% vs 3%), while lean mass rose the same in both groups. " +
      "That's why Forge caps the gain rate: at most 0.5% of body weight a week (0.25% once you've trained over 3 years).",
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
    titleEn: "Eating a lot but not gaining",
    bodyEn:
      "Some people eat a lot and still struggle to gain, because the body burns more when overfed; Forge handles this by working out maintenance from your own weight. " +
      "One study had 16 lean people eat 1,000 kcal a day extra for 8 weeks. " +
      "Two thirds of the extra calories burned came from activity outside workouts: fidgeting, posture, moving around during the day. " +
      "Fat gained differed up to 10-fold between people, and those who moved more on their own gained less fat. " +
      "Another study of 1,754 people found the body offsets on average 28% of the energy spent on exercise, and the offset varies a lot between people, so no formula can predict it for each person. " +
      "Each week the target moves at most 150 kcal a day, and the number from weigh-ins is held to 115% of the formula estimate. " +
      "In any week you answer “About right” on your eating, Forge trusts your weigh-ins and lets maintenance go past that 115% limit. " +
      "If your weight still won't budge, check: are you eating close to your target and weighing in at least 4 mornings a week?",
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
    titleEn: "A first-week weight jump",
    bodyEn:
      "In the first days of a surplus, your weight can jump fast, mostly from water rather than muscle or fat. " +
      "The body stores carbs in the liver and muscles (glycogen), and each part of glycogen is stored with about 3–4 parts water. " +
      "In people on very-low-calorie diets, fast early weight changes are mostly glycogen and water, and weight jumps when they eat more carbs again. " +
      "By the same mechanism, when you start a surplus, especially with more rice and carbs, your weight can jump in the first few days (inferred from that mechanism; the research didn't measure people in a surplus). " +
      "That's why Forge looks at average weight and the 14-day rate, and after a big target change skips the first 7 days of weigh-ins when adjusting calories.",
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
      "Chỉ cách ăn là khác, và khác ở số calo: giữ cân thay vì ăn dư. Đạm gần giống mục tiêu tăng cân, vì tập tạ cần đủ đạm ở cả hai: Forge đặt 1,6 g đạm mỗi kg cân nặng; mục tiêu tăng cân đặt 2,0 g để bù phần nhật ký ăn thường ghi thiếu (xem thẻ “Đạm mỗi ngày”). " +
      "Ăn ít hơn mức giữ cân khoảng 500 kcal mỗi ngày đã làm mất phần cơ tăng thêm (xem thẻ “Giảm cân mà vẫn giữ sức”). Bằng chứng cho phép ăn ít hơn mức giữ cân một chút, nhưng Forge không đặt mức ăn ít hơn cho mục tiêu này. " +
      "Vì ăn ở mức giữ cân nên cân gần như đứng yên: hãy theo dõi vòng eo và sức nâng tối đa thay vì cân. " +
      "Nếu ưu tiên của bạn là lên cơ nhanh hơn, mục tiêu tăng cân hợp hơn: tập y như vậy, chỉ ăn dư một chút.",
    titleEn: "Can you lose fat and build muscle at once?",
    bodyEn:
      "Yes: losing fat and building muscle at the same time can happen, even if you've trained for a while. " +
      "A review shows that losing fat while gaining muscle happens not only in beginners or overweight people, but also in trained lifters. " +
      "The two main factors are progressive lifting and evidence-based eating; sleep plays a part too. " +
      "The review also notes that body-composition measurements have errors, so each result should be read with caution. " +
      "So the training for “Recomp” is exactly the same as for the gain goal, not something halfway between gaining and losing: 10 or more sets per muscle group a week, gradually heavier weights, stopping with 1–3 reps left. " +
      "A large review by the American College of Sports Medicine found muscles grow more with 10 or more sets per muscle group a week and gradually heavier weights, in beginners and trained lifters alike. " +
      "Only the eating differs, and only in calories: maintenance instead of a surplus. " +
      "Protein is close to the gain goal's, since lifting needs enough protein in both: Forge sets 1.6 g of protein per kg of body weight; the gain goal sets 2.0 g to make up for food logs that usually miss things (see the “Daily protein” card). " +
      "Eating about 500 kcal a day below maintenance already cancels the extra muscle (see the “Losing weight, keeping strength” card). " +
      "The evidence allows eating slightly below maintenance, but Forge doesn't set a deficit for this goal. " +
      "Because you eat at maintenance, your weight stays nearly flat: track your waist and estimated max instead of the scale. " +
      "If building muscle faster is your priority, the gain goal fits better: train exactly the same, just eat a small surplus.",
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
    titleEn: "Formulas run low for muscular people",
    bodyEn:
      "The formula is only a starting point, because it often underestimates for muscular people. " +
      "One study measured the resting calorie burn of 22 female and 28 male athletes and compared it with 5 common formulas: all 5 came in below the real measurement. " +
      "A review of 29 studies with 1,430 athletes found the formulas' accuracy varied widely. " +
      "The formula Forge uses for its first estimate is among those clearly off from real measurements in athletes. " +
      "That's why Forge adjusts your maintenance every week from your average weight.",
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
    titleEn: "How Forge learns your maintenance from your weigh-ins",
    bodyEn:
      "Forge compares the target you ate with how fast your weight changed, to learn how many calories your body really needs. " +
      "Specifically: it takes the target you ate minus the calories that match your 28-day rate of weight change, then each week moves your maintenance 40% toward that number. " +
      "Any single week can be off, so Forge needs enough weigh-ins and never changes your target by more than 150 kcal a week. " +
      "This method was tested on 140 people eating fewer calories for 2 years (people losing weight, not gaining), using only starting information and weigh-ins. " +
      "Compared with a gold-standard lab measurement, it was off by under 40 kcal a day on average, and about 215 kcal a day for individuals.",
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
    titleEn: "Forge doesn't add your watch's calories",
    bodyEn:
      "Forge doesn't add your watch's exercise calories to your food target, because that would count them twice, and that number isn't accurate anyway. " +
      "Forge's maintenance already includes your training time, and it's adjusted from your average weight. " +
      "A review of 56 studies on the Apple Watch found heart rate and steps fairly close, but calories burned much less accurate: every analysis group had an average error above the 10% usually considered acceptable. " +
      "The body also offsets on average 28% of the energy spent on exercise (a study of 1,754 people), so only about 72% of the extra calories burned really raise your total daily burn.",
    sources: [CHOE_2025, CAREAU_2021],
    readFrom: ["energy.maintenance"],
  },
  {
    topicId: "edu.protein.per_meal",
    titleVi: "Mỗi bữa hấp thu được bao nhiêu đạm?",
    bodyVi:
      "Không có trần cứng cho mỗi bữa: cơ vẫn dùng đạm của bữa nhiều đạm, chỉ dùng chậm và kéo dài hơn. " +
      "Nhiều người cho rằng mỗi bữa cơ chỉ dùng được khoảng 20–25 g đạm, phần dư bị đốt bỏ. " +
      "Một bài tổng quan xem lại bằng chứng: ăn quá 20 g thì cơ thể đốt nhiều đạm hơn, nhưng không phải toàn bộ phần thêm bị bỏ phí; các tác giả gợi ý khoảng 0,4 g/kg mỗi bữa, chia ít nhất 4 bữa để đạt tối thiểu 1,6 g/kg mỗi ngày. " +
      "Một nghiên cứu khác cho người vừa tập ăn 100 g đạm thì phản ứng tạo cơ lớn hơn và kéo dài hơn (trên 12 giờ) so với 25 g. " +
      "Forge gợi ý mỗi bữa khoảng 0,4 g/kg vì chia đều nhiều bữa là cách dễ ăn đủ đạm cả ngày, không phải vì phần dư bị bỏ phí.",
    titleEn: "How much protein can you absorb per meal?",
    bodyEn:
      "There's no hard cap per meal: your muscles still use protein from a high-protein meal, just more slowly and over a longer time. " +
      "A common belief is that muscles can only use about 20–25 g of protein per meal and the rest is burned off. " +
      "A review looked again at the evidence: above 20 g the body burns more protein, but not all of the extra is wasted; the authors suggest about 0.4 g/kg per meal, over at least 4 meals, to reach at least 1.6 g/kg a day. " +
      "Another study gave people 100 g of protein after training, and the muscle-building response was larger and longer (over 12 hours) than with 25 g. " +
      "Forge suggests about 0.4 g/kg per meal because spreading it over several meals is an easy way to hit your daily protein, not because the extra is wasted.",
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
    titleEn: "Protein right after training?",
    bodyEn:
      "No rush to eat protein right after training: getting enough across the day is what matters. " +
      "A review of 23 studies (525 people) on muscle growth and 20 studies (478 people) on strength found that, pooled simply, protein around training seemed to help muscle growth by a small to moderate amount. " +
      "But once other factors were counted, especially total protein, there was no difference in muscle or strength; for muscle growth, total daily protein matters most. " +
      "That's why Forge only sets a protein target for the whole day.",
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
    titleEn: "Does protein in rice count?",
    bodyEn:
      "Protein in rice still counts, because Forge's protein target is your total protein for the day. " +
      "But protein quality, meaning whether it has all the essential amino acids and how much is digested, differs between foods. " +
      "One study scored the protein quality of 9 cooked grains (tested in rats): white rice scored 37, brown rice 42, and buckwheat highest at 68. " +
      "So don't let rice carry most of your protein target: add meat, fish, eggs, dairy or beans to each meal.",
    sources: [HAN_2019],
    readFrom: ["protein.target"],
  },
  {
    topicId: "edu.protein.kidney_healthy",
    titleVi: "Ăn nhiều đạm có hại thận?",
    bodyVi:
      "Ở người khỏe, ăn nhiều đạm không hại thận; người đã có bệnh thận thì khác. " +
      "Một tổng hợp 28 nghiên cứu (1.358 người lớn không có bệnh thận) đã so chế độ nhiều đạm (từ 1,5 g/kg mỗi ngày) với chế độ đạm thường hoặc ít. " +
      "Cuối nghiên cứu, mức lọc của thận ở nhóm nhiều đạm nhỉnh hơn một chút, nhưng mức thay đổi thì như nhau ở hai nhóm. " +
      "Kết luận: ở người lớn khỏe mạnh, ăn nhiều đạm không làm hại chức năng thận. " +
      "Điều này không áp dụng cho người đã có bệnh thận. " +
      "Khi bạn khai có bệnh thận ở phần câu hỏi sức khỏe lúc đầu, Forge giữ đạm tối đa 0,8 g/kg, và mức phù hợp do bác sĩ quyết định.",
    titleEn: "Is lots of protein bad for your kidneys?",
    bodyEn:
      "In healthy people, eating lots of protein doesn't harm the kidneys; with existing kidney disease it's different. " +
      "A review of 28 studies (1,358 adults without kidney disease) compared high-protein diets (1.5 g/kg a day or more) with normal or low-protein diets. " +
      "After the studies, kidney filtration in the high-protein groups was slightly higher, but the change didn't differ between groups. " +
      "Conclusion: in healthy adults, eating lots of protein doesn't harm kidney function. " +
      "This doesn't apply to people who already have kidney disease. " +
      "When you report kidney disease in the health questions at the start, Forge keeps protein at most 0.8 g/kg, and the right level is your doctor's call.",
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
    titleEn: "Creatine",
    bodyEn:
      "Creatine helps you train hard and is safe for healthy people, but it's optional. " +
      "According to the International Society of Sports Nutrition, creatine raises creatine levels in muscle, helping high-intensity training and so more progress over time; it may also help recovery after training. " +
      "Short- and long-term use, up to 30 g a day for 5 years, has been reported safe and well tolerated in healthy people; that figure is the amount studied, not a dose to take. " +
      "Creatine is optional, and Forge doesn't count it toward any target. " +
      "If you have a medical condition or take medication, ask your doctor before using it.",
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
    titleEn: "Do you need whey?",
    bodyEn:
      "Whey is optional: regular food is enough to hit your protein target. " +
      "According to the International Society of Sports Nutrition, most lifters need about 1.4–2.0 g of protein per kg a day, and can get all of it from regular food. " +
      "Protein powders like whey are just a handy way to get enough quality protein. " +
      "The society suggests about 20–40 g of high-quality protein per serving (about 0.25 g/kg), spread every 3–4 hours; before or after training both work, whichever suits you. " +
      "If your daily meals already hit Forge's protein target, you don't need whey.",
    sources: [JAGER_2017],
    readFrom: ["protein.target"],
  },
  {
    topicId: "edu.supplement.caffeine",
    titleVi: "Cà phê trước buổi tập",
    bodyVi:
      "Cà phê trước buổi tập giúp tập tốt hơn một chút, nhưng có thể làm khó ngủ. " +
      "Theo Hội Dinh dưỡng Thể thao Quốc tế, caffeine giúp tập tốt hơn ở nhiều mặt như sức bền cơ, tốc độ động tác và sức mạnh, với mức lợi nhỏ đến vừa, dù không phải nghiên cứu nào cũng thấy vậy. " +
      "Liều cho tác dụng ổn định là 3–6 mg mỗi kg cân nặng, thường dùng khoảng 60 phút trước khi tập; liều rất cao như 9 mg/kg gây nhiều tác dụng phụ mà không cần thiết. " +
      "Mỗi người phản ứng khác nhau: có người khó ngủ hay bồn chồn sau khi dùng caffeine. " +
      "Nếu bạn tập buổi tối và thấy khó ngủ, hãy bớt hoặc bỏ cà phê trước buổi tập. " +
      "Caffeine không bắt buộc; tập không có cà phê vẫn tiến bộ.",
    titleEn: "Coffee before training",
    bodyEn:
      "Coffee before training helps a little, but it can make sleep harder. " +
      "According to the International Society of Sports Nutrition, caffeine improves many aspects of performance, such as muscular endurance, movement speed and strength, by a small to moderate amount, though not every study finds this. " +
      "The dose with a consistent effect is 3–6 mg per kg of body weight, usually about 60 minutes before training; very high doses like 9 mg/kg cause more side effects for no added benefit. " +
      "People respond differently: some sleep badly or feel jittery after caffeine. " +
      "If you train in the evening and struggle to sleep, cut down or skip coffee before training. " +
      "Caffeine is optional; you'll still progress without it.",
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
      "Số sức mạnh vẫn hiện, vì đó không phải số đo cơ thể. " +
      "Lựa chọn này chỉ lưu trên máy bạn đang dùng.",
    titleEn: "Hide numbers mode",
    bodyEn:
      "If seeing numbers stresses you out, turn on “Hide numbers”: Forge works as before, it just doesn't show the numbers. " +
      "A survey of 493 students: calorie-counting app users worried more about eating and dieting; it was a one-time survey, so it's unclear which causes which. " +
      "A review of 9 studies (13,507 people) found self-tracking weight or food wasn't linked to eating disorder symptoms in the general population; the authors suggest individual factors decide who is affected. " +
      "So for most people, seeing numbers does no harm. " +
      "When hidden, calories, protein, fat, carbs and weight are hidden, while your targets, weekly calorie adjustments and workouts carry on as before. " +
      "Strength numbers still show, since they aren't body measurements. " +
      "This choice is saved only on the device you're using.",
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
      "Một nghiên cứu theo dõi 9.768 người dùng cân thông minh: trung bình họ cân 2,8 lần mỗi tuần, và cân nhiều ngày hơn chỉ liên quan yếu với giảm cân. " +
      "Đây là nghiên cứu về giảm và giữ cân, không nói gì về lên cơ. " +
      "Với bạn, cân đều là để Forge thấy cân nặng đang đi về đâu và chỉnh calo đúng hướng; quên vài ngày cũng không sao.",
    titleEn: "Why weigh in every day",
    bodyEn:
      "Weighing in each morning helps Forge filter out noise: a single weigh-in says very little, because weight moves with the water and food in your body. " +
      "The more weigh-ins, the closer your average weight is to reality; Forge needs at least 4 weigh-ins in the 7 days before Monday to adjust the week's calories. " +
      "The evidence on regular weighing comes from people losing weight. " +
      "A review of 17 studies in adults in weight-loss treatment: regular weighing went with more weight lost, and not with depression or anxiety. " +
      "A study following 9,768 smart-scale users: they weighed in 2.8 times a week on average, and weighing on more days was only weakly linked to weight loss. " +
      "This research is about losing and maintaining weight and says nothing about building muscle. " +
      "For you, regular weigh-ins let Forge see where your weight is heading and adjust calories the right way; missing a few days is fine.",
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
    titleEn: "Heavier on Monday is normal",
    bodyEn:
      "Weighing more on Monday than on other days is normal and doesn't mean you're gaining weight. " +
      "A study tracking daily weigh-ins of 80 adults (4,657 weigh-ins): weight was usually highest on Sunday and Monday, then fell through the week; the rise started on Saturday and the fall on Tuesday. " +
      "This pattern was strongest in people losing or maintaining weight and weakest in people gaining slowly. " +
      "That's why Forge adjusts calories from 28 days of weigh-ins, not from one.",
    sources: [ORSAMA_2014],
    readFrom: ["weight.trend"],
  },
  {
    topicId: "edu.weigh.mood",
    titleVi: "Cân mỗi ngày có làm mình lo?",
    bodyVi:
      "Với đa số người, cân đều không làm tâm trạng tệ đi, nhưng không phải ai cũng vậy. " +
      "Một tổng hợp 29 nghiên cứu thấy nhìn chung, tự cân không liên quan tới cảm xúc (như lo âu, trầm cảm), cách nhìn về cơ thể hay rối loạn ăn uống. " +
      "Có liên quan xấu nhưng nhỏ với vài mặt tâm lý như lòng tự trọng, và với một số người ảnh hưởng có thể nặng hơn. " +
      "Một tổng hợp khác với 9 nghiên cứu (13.507 người) cũng không thấy theo dõi cân nặng đi kèm triệu chứng rối loạn ăn uống ở mức chung; ai bị ảnh hưởng là tùy từng người. " +
      "Nếu nhìn số cân làm bạn thấy nặng nề, hãy bật “Ẩn số”: số cân được ẩn đi, còn cân nặng trung bình và việc chỉnh calo mỗi tuần vẫn chạy như cũ.",
    titleEn: "Will daily weigh-ins make me anxious?",
    bodyEn:
      "For most people, regular weighing doesn't worsen mood, but not for everyone. " +
      "A review of 29 studies found that, overall, self-weighing wasn't linked to emotions (like anxiety or depression), body image or eating disorders. " +
      "There was a small negative link with some psychological aspects such as self-esteem, and for some people the effect may be stronger. " +
      "Another review of 9 studies (13,507 people) also found no link overall between weight tracking and eating disorder symptoms; who is affected depends on the person. " +
      "If seeing your weight feels heavy, turn on “Hide numbers”: your weight is hidden, while your average weight and weekly calorie adjustments carry on as before.",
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
      "Còn suy từ chính cách tính BMI: khi bạn lên cơ, BMI có thể vào dải “thừa cân” dù mỡ không tăng. " +
      "Đừng dựa riêng vào BMI: theo dõi thêm vòng eo, tỉ lệ eo/chiều cao và sức mạnh của bạn.",
    titleEn: "BMI can't tell muscle from fat",
    bodyEn:
      "BMI is just your weight divided by your height squared, so it can't tell whether that weight is muscle or fat. " +
      "A World Health Organization expert group found that in Asian people, the risk of type 2 diabetes and heart disease is already high at a BMI below the organization's overweight cutoff of 25; the risk point ranges from 22 to 25 depending on the population, and the group proposed an action point of 23. " +
      "Vietnam's Ministry of Health overweight band also starts at 23. " +
      "Separately, it follows from how BMI is calculated: as you build muscle, your BMI can move into the “overweight” band even if your fat doesn't rise. " +
      "Don't rely on BMI alone: also track your waist, waist-to-height ratio and strength.",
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
      "Khi một bài chững lại, giấc ngủ là thứ đáng xem lại, cùng với ăn uống.",
    titleEn: "How much sleep is enough",
    bodyEn:
      "Adults should sleep 7 hours or more a night. " +
      "This is the consensus of US sleep societies: sleep enough and regularly for the best health. " +
      "Enough sleep is also part of recovering from training. " +
      "This is general advice: Forge doesn't measure your sleep. " +
      "When a lift stalls, sleep is one of the things worth checking, along with food.",
    sources: [WATSON_2015],
    readFrom: ["stall.detected"],
  },
  {
    topicId: "edu.sleep.muscle",
    titleVi: "Thiếu ngủ và cơ bắp",
    bodyVi:
      "Thiếu ngủ làm cơ khó phát triển và làm buổi tập kém đi. " +
      "Một nghiên cứu cho 13 người trẻ khỏe thức trắng một đêm: so với khi ngủ bình thường, lượng đạm cơ tạo mới sau bữa ăn giảm 18%, cortisol tăng 21% và testosterone giảm 24%. " +
      "Một tổng hợp 69 bài báo: ngủ từ 6 giờ trở xuống trước khi tập làm hiệu suất giảm trung bình 7,56%, ở mọi loại bài kiểm tra, kể cả sức mạnh. " +
      "Ảnh hưởng rõ nhất khi thức trắng hoặc phải dậy sớm hơn thường lệ; bài kiểm tra buổi sáng hầu như không bị ảnh hưởng, còn buổi chiều thì có. " +
      "Đây là lời khuyên chung: Forge không đo giấc ngủ của bạn. " +
      "Nếu một bài chững lại, hãy xem lại cả giấc ngủ lẫn ăn uống.",
    titleEn: "Sleep loss and muscle",
    bodyEn:
      "Lack of sleep makes muscle harder to build and workouts worse. " +
      "One study kept 13 healthy young people awake all night: compared with normal sleep, muscle protein building after a meal fell 18%, cortisol rose 21% and testosterone fell 24%. " +
      "A review of 69 papers: sleeping 6 hours or less before training cut performance by 7.56% on average, across every type of test, strength included. " +
      "The effect was clearest after a sleepless night or waking earlier than usual; morning tests were barely affected, while afternoon tests were. " +
      "This is general advice: Forge doesn't measure your sleep. " +
      "If a lift stalls, look at both sleep and food.",
    sources: [LAMON_2021, CRAVEN_2022],
    readFrom: ["stall.detected"],
  },
  {
    topicId: "edu.sleep.regular",
    titleVi: "Giờ ngủ đều",
    bodyVi:
      "Đi ngủ và thức dậy vào giờ gần giống nhau mỗi ngày tốt cho sức khỏe, có khi hơn cả ngủ dài. " +
      "Một nghiên cứu dùng dữ liệu vòng đeo tay của 60.977 người trong UK Biobank (tuổi trung bình 62,8) để chấm độ đều của giờ ngủ và giờ dậy. " +
      "Sau trung bình 6,3 năm theo dõi, các nhóm ngủ đều hơn có nguy cơ tử vong thấp hơn 20–48% so với nhóm ngủ thất thường nhất, và độ đều đặn liên quan tới nguy cơ rõ hơn cả số giờ ngủ. " +
      "Đây là nghiên cứu quan sát ở người phần lớn đã lớn tuổi, chưa chứng minh ngủ đều gây ra kết quả đó. " +
      "Lời khuyên chung: cố đi ngủ và thức dậy vào giờ gần giống nhau mỗi ngày, kể cả cuối tuần. " +
      "Forge không đo giấc ngủ của bạn.",
    titleEn: "A regular sleep schedule",
    bodyEn:
      "Going to bed and getting up at about the same time every day is good for your health, sometimes more than sleeping longer. " +
      "One study used wristband data from 60,977 people in the UK Biobank (average age 62.8) to score how regular their bed and wake times were. " +
      "After 6.3 years of follow-up on average, the more regular sleepers had a 20–48% lower risk of death than the least regular group, and regularity was a stronger sign than hours slept. " +
      "This is an observational study in mostly older people, and doesn't prove regular sleep causes that result. " +
      "General advice: try to go to bed and get up at about the same time every day, weekends included. " +
      "Forge doesn't measure your sleep.",
    sources: [WINDRED_2024],
    readFrom: ["stall.detected"],
  },
];
