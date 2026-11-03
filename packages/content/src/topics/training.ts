import { BULL_2020, CURRIER_2026, HALPERIN, type Source } from "../evidence.ts";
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
    titleEn: "General lifting advice",
    bodyEn:
      "Any kind of lifting beats none; what matters is enough sets, gradually heavier weights and training regularly. " +
      "The American College of Sports Medicine's new guidance pooled 137 reviews covering over 30,000 people: compared with not training, lifting makes muscles stronger and bigger and helps many physical functions. " +
      "Most ways of arranging lifts, sets and weights don't change results much. " +
      "Muscles grow more with 10 or more sets per muscle group a week; strength rises more with weights from 80% of your max, full range of motion, 2–3 sets and 2 or more sessions a week. " +
      "A review of 178 strength studies and 119 muscle-growth studies: every program beat not training, heavy weights gave the most strength, and muscle growth was about equal across programs, with heavy weights, many sets and 2 sessions a week ranked first. " +
      "Forge's plan follows that: plenty of weekly sets, each major muscle group trained about twice a week, and weights going up gradually.",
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
    titleEn: "Minimum workouts per week",
    bodyEn:
      "A little training still beats none, so Forge counts a week as done when you're at most one workout short. " +
      "The World Health Organization's 2020 guidelines advise every adult to do regular muscle-strengthening, and note that some activity is better than none. " +
      "Forge counts a week as done when you complete your plan's workouts minus one: 3 of 4, or 4 of 5. " +
      "On busy days a short 25-minute workout still counts, so keeping a steady rhythm matters more than doing every workout.",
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
    titleEn: "How often to train each muscle",
    bodyEn:
      "Training each muscle group about twice a week is enough; total sets are what matter most. " +
      "A review of 10 studies with equal total sets: training each muscle twice a week grew more muscle than once a week; whether 3 times beats twice is unclear. " +
      "Another review of 25 studies: with equal total sets, training more or less often gave the same results; more frequent training only helped when it meant more sets, and not by much. " +
      "So Forge treats weekly sets as the main thing, and splits each major muscle's sets over about 2 workouts so no workout runs too long.",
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
      "Vì vậy Forge để phần lớn bài một khớp ở 10–20 lần và bài nhiều khớp ở 6–10 lần, tăng số lần trong dải trước rồi mới tăng tạ.",
    titleEn: "Heavy or light both build muscle",
    bodyEn:
      "Heavy and light weights build muscle equally, but heavy weights make you stronger. " +
      "A review of 21 studies comparing light weights (60% of max or less) with heavy weights (over 60% of max): muscles grew the same, but max strength rose more with heavy weights. " +
      "A review of 28 studies with 747 people: muscle growth didn't differ between light (over 15 reps), moderate (9–15 reps) and heavy (up to 8 reps) weights, while strength rose more with moderate and heavy weights. " +
      "In both, every set went to failure; Forge stops a few reps earlier (see the “Reps in reserve (RIR)” card). " +
      "So Forge keeps most single-joint lifts at 10–20 reps and multi-joint lifts at 6–10, adding reps within the range before adding weight.",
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
    titleEn: "Same weight, different reps",
    bodyEn:
      "At the same percentage of max, each lift and each person manages a different number of reps, so Forge sets weights per lift. " +
      "A review of 269 studies with 7,289 people training to failure at different percentages of max found: at the same percentage, people do more reps on the leg press than the bench press, and reps still vary from person to person; sex, age and training level matter little. " +
      "So a general percentage chart is only a rough guide: Forge works out each lift's weight from the weight, reps and reps left you log on that lift, then fine-tunes it over the next workouts.",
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
      "Đồng hồ nghỉ của Forge mặc định 120 giây cho bài nhiều khớp và 90 giây cho bài một khớp; chưa thấy hồi thì cứ nghỉ thêm một chút.",
    titleEn: "How long to rest between sets",
    bodyEn:
      "Resting about 1.5–2 minutes between sets is about right; rest longer if you haven't recovered. " +
      "An 8-week study with 21 trained men: the group resting 3 minutes between sets gained more strength and quad size than the group resting 1 minute. " +
      "A review of 9 studies: resting over 60 seconds gave a small benefit for muscle growth, probably by allowing more weight and reps; beyond 90 seconds, no clear difference showed. " +
      "Forge's rest timer defaults to 120 seconds for multi-joint lifts and 90 seconds for single-joint lifts; if you're not recovered yet, rest a little longer.",
    sources: [SCHOENFELD_2016_REST, SINGER_2024],
  },
  {
    topicId: "edu.training.failure",
    titleVi: "Có cần tập tới kiệt sức?",
    bodyVi:
      "Không cần tập tới kiệt sức: dừng khi còn dư 1–2 lần vẫn tăng cơ gần như tương đương. " +
      "Một tổng hợp 15 nghiên cứu: tập tới hết sức chỉ nhỉnh hơn rất ít so với dừng sớm về tăng cơ; nếu chỉ tính các nghiên cứu tập tới đúng lúc cơ không đẩy nổi thêm lần nào thì không thấy lợi rõ. " +
      "Một tổng hợp 15 nghiên cứu khác: tập tới hết sức hay dừng sớm cho sức mạnh và độ to của cơ như nhau; riêng ở người đã tập, tới hết sức nhỉnh hơn một chút về tăng cơ. " +
      "Vì vậy tăng cơ không đòi hỏi tập tới kiệt sức. " +
      "Forge nhắm dừng khi còn khoảng 2 lần ở bài nhiều khớp và 1 lần ở bài một khớp, đủ gần để cơ phát triển mà không phải gồng những lần cuối.",
    titleEn: "Do I need to train to failure?",
    bodyEn:
      "No need to train to failure: stopping with 1–2 reps left builds nearly as much muscle. " +
      "A review of 15 studies: training to failure was only very slightly better than stopping short for muscle growth; counting only true momentary failure, no clear benefit showed. " +
      "Another review of 15 studies: going to failure or not made no difference to strength or muscle size; only in trained lifters did failure edge ahead slightly for growth. " +
      "So building muscle doesn't require training to failure. " +
      "Forge aims to stop with about 2 reps left on multi-joint lifts and 1 on single-joint lifts, close enough for growth without grinding out the last reps.",
    sources: [REFALO_2023, GRGIC_2022],
    readFrom: ["rir.target"],
  },
  {
    topicId: "edu.training.recovery_time",
    titleVi: "Cơ cần bao lâu để hồi phục",
    bodyVi:
      "Tập tới kiệt sức làm cơ hồi chậm hơn, có khi tới 1–2 ngày; dừng sớm hơn thì hồi nhanh hơn. " +
      "Trong một nghiên cứu, 10 nam đã tập làm đẩy ngực và squat theo ba cách, trong đó một cách tập mọi hiệp tới hết sức. " +
      "Tập tới hết sức làm sức bật và tốc độ đẩy tạ giảm nhiều hơn ngay sau buổi, và làm chậm hồi phục tới 24–48 giờ sau buổi, kể cả khi so với cách chia nhỏ hiệp có cùng tổng số lần. " +
      "Dừng trước khi hết sức thì cơ thể hồi lại nhanh hơn cho buổi kế tiếp. " +
      "Vì vậy Forge giữ số lần còn dư như mục tiêu, và cho tập nhẹ sớm khi bạn chững lại kèm đau hoặc mệt nhiều.",
    titleEn: "How long muscles take to recover",
    bodyEn:
      "Training to failure slows recovery, sometimes by 1–2 days; stopping earlier means faster recovery. " +
      "In one study, 10 trained men did the bench press and squat three ways, one of them with every set to failure. " +
      "Training to failure cut explosiveness and bar speed more right after the workout, and slowed recovery for up to 24–48 hours, even when total reps matched the version with split sets. " +
      "Stopping before failure lets your body recover faster for the next workout. " +
      "That's why Forge keeps your reps-left target, and brings a lighter week forward when you stall along with pain or heavy fatigue.",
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
    titleEn: "Does next-day soreness mean a good workout?",
    bodyEn:
      "Next-day soreness doesn't tell you whether a workout was good: no soreness can still mean a good workout. " +
      "Muscle soreness after training, especially hard training, is very common, and many people see it as a sign of an effective workout. " +
      "A review asked whether soreness is a reliable measure of muscle growth, and found no evidence that it is. " +
      "So Forge doesn't use soreness to adjust your workouts. " +
      "Next-day soreness is normal; joint pain or pain during training is what to log as the set's pain level, so Forge can apply a yellow or red light.",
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
    titleEn: "How to rate reps left",
    bodyEn:
      "At the end of each set, ask yourself how many more reps you could do if you had to, then pick that number under “How many more reps could you do?”. " +
      "Reps in reserve (RIR) is how many more reps you could do with good form before failure. " +
      "One study set out an effort scale based on reps left (hardest is none left, then 1 left, and so on), and found the bar moves slower the closer you get to failure, in both experienced lifters and beginners. " +
      "In another study, 24 trained people bench-pressed 75% of their max to failure and called out when they felt 1 or 3 reps were left; on average they were off by only 0.65 reps, leaning slightly toward underestimating, and accuracy didn't depend on sex or years of training. " +
      "Being a bit off is normal; logging every set consistently matters more than being exact.",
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
    titleEn: "Is adjusting by reps left better?",
    bodyEn:
      "Adjusting weight by reps left won't make you much stronger, but it's no worse, and it's easier to follow. " +
      "A review in trained lifters found: across 6 studies comparing ways to pick the weight, choosing by reps left or by bar speed gave strength gains similar to a fixed percentage (a 2.07 kg difference that may be chance). " +
      "Forge uses this method because it needs no max-weight test and keeps up with your strong and tired days on its own.",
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
    titleEn: "How far off are reps-left guesses?",
    bodyEn:
      "Lifters usually guess about 1 rep off, so Forge adjusts the weight gradually over many workouts, not from one guess. " +
      "A review of 12 studies with 414 people: on average lifters underestimated by about 1 rep (0.95), meaning they could actually do more than they thought. " +
      "Guesses were more accurate close to failure and on sets of 12 reps or fewer; training level made almost no difference. " +
      "In another study, 25 trained men squatted 70% of their max to failure, 16 reps per set on average; when they called “1 left”, they were actually off by about 2 reps (2.05), and the further from failure they called, the further off they were. " +
      "So Forge adjusts from the reps left you log over many workouts, not just one: 1 rep off is ignored, 2 or more lightly adjusts the next set, and the weight in later workouts only rises in small steps, so one wrong guess gets corrected gradually.",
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
    titleEn: "Do I need complex periodization?",
    bodyEn:
      "No complex cycles needed: adding weight gradually plus lighter weeks is enough. " +
      "A review of 35 studies with equal total sets: periodization, meaning planned changes in sets and weight, raised max strength a little more but didn't build more muscle. " +
      "Daily or weekly variation only beat steady progression for strength in trained lifters. " +
      "So Forge keeps the plan simple: add weight gradually, add scheduled lighter weeks, no complex cycles.",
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
    titleEn: "Do I need to change exercises often?",
    bodyEn:
      "No need to change exercises often; keeping them over the weeks helps you add weight and see progress. " +
      "A review of 8 studies with 241 young men found that changing exercises on purpose, choosing ones that hit different parts of a muscle, may help all regions grow and build strength. " +
      "But constant, random changes, or switching to lifts with overlapping stimulus, may make results worse. " +
      "So Forge's plan sets up workouts with different main lifts, then keeps them over the weeks so you can add weight and see progress. " +
      "When something hurts, a machine is missing or you want a change, Forge ranks replacements by how close they are to the original.",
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
    titleEn: "Are more sets always better?",
    bodyEn:
      "More sets only help up to a point; beyond about 20 sets a week per muscle group, no clear benefit has been shown. " +
      "A review of studies in trained young men: 12–20 sets per muscle group a week gave the same results as over 20 for the quads and biceps, with only the triceps benefiting from more; the authors suggest 12–20 sets a week. " +
      "In another study, 27 strength athletes raised their weekly sets 1.5 times for 7 weeks but got no bigger or stronger than the group training as before. " +
      "So Forge's set range for advanced lifters is 12–20 sets a week: beyond that the evidence is unclear and it costs extra time.",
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
    titleEn: "More sets build size more than strength",
    bodyEn:
      "Extra sets mainly make muscles bigger, while strength rises at its own pace. " +
      "In one study, 34 trained men trained 3 times a week for 8 weeks, doing 1, 3 or 5 sets per exercise each workout. " +
      "Strength and endurance rose the same in all three groups, even the one training only about 13 minutes per workout; but muscles grew more with more sets. " +
      "So slow strength gains don't necessarily mean your muscles aren't growing.",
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
    titleEn: "Everyone suits a different number of sets",
    bodyEn:
      "Everyone suits a different number of sets, so Forge's set range is only a starting point. " +
      "In one study, 16 trained people trained their two legs two different ways for 8 weeks. " +
      "One leg followed a standard 22 sets a week, the other 1.2 times the weekly sets they had logged in their training diary. " +
      "The leg trained at its own level grew more, about 1.08 cm² of outer-thigh cross-section. " +
      "So Forge's sets by level are only a starting point, not the right number for everyone; Forge doesn't yet adjust the range to the sets you've done.",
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
    titleEn: "Train lighter, don't stop",
    bodyEn:
      "A lighter week still means training, just lighter, because stopping completely can slow strength gains. " +
      "In one study, 39 trained people followed a 9-week program; one group took a full week off in the middle, the other trained straight through. " +
      "Leg muscles grew the same, but the group that kept training gained more leg strength and felt slightly more ready to train. " +
      "A survey of 246 strength athletes and bodybuilders: all used lighter weeks, lasting 6.4 days on average and coming about every 5.6 weeks; they kept their lifts and workouts, cut sets and weight, and stopped each set earlier. " +
      "Forge's lighter week also keeps the same lifts, cuts about 40% of sets and ends each set 2 reps earlier, rather than stopping completely.",
    sources: [COLEMAN_2024, ROGERSON_2024],
    readFrom: ["deload.scheduled"],
  },
];
