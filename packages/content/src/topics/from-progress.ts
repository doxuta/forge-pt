import { BROWNING_2010, BURROWS_2019, forge, KRAEMER } from "../evidence.ts";
import type { TopicCard } from "./types.ts";

/**
 * Explanations moved off the "progress" screens into the library (Thư viện), so the screen keeps one
 * short line. Same rules as every topic card: a topicId whose middle part names a library group
 * (training, volume, rir, deload, energy, protein, supplement, nutrition, habit, sleep, reminder,
 * ai, technique, safety, weigh, body, gain), plain Vietnamese, 1–2 sources.
 */
// Figures are Forge's own constants: E1RM_GAIN_PCT_4W (constants.ts), INTAKE_BAND, PROTEIN_OK,
// INTAKE_MIN_DAYS, SLEEP_OK_MINUTES, SLEEP_MIN_NIGHTS, STEP_KCAL_PER_KG_PER_1000 and STEPS_DROP
// (progress.ts), LIFT_UP and LIFT_DOWN (verdict.ts).
export const FROM_PROGRESS_TOPICS: TopicCard[] = [
  {
    topicId: "edu.training.reading_strength",
    titleVi: "Đọc số sức nâng",
    bodyVi:
      "Sức nâng tối đa (ước tính) là mức tạ bạn nâng được đúng 1 lần, Forge tính từ các hiệp bạn ghi nên không cần thử tạ nặng. " +
      "Người mới tập tăng nhanh, càng tập lâu càng tăng chậm. " +
      "Mốc Forge dùng cho mỗi 4 tuần: mới tập tăng khoảng 2–8%, tập đều 1–3 năm khoảng 1–4%, trên 3 năm khoảng 0–1,5%. " +
      "Mỗi người một khác, nên hãy nhìn sức nâng qua nhiều tuần, đừng nhìn một buổi. " +
      "Khi đang giảm cân, giữ được mức tạ cũ đã là tốt.",
    titleEn: "Reading your strength numbers",
    bodyEn:
      "Your estimated max is the weight you could lift for exactly one rep; Forge works it out from the sets you log, so you never need to test a heavy single. " +
      "Beginners gain fast, and progress slows the longer you train. " +
      "Forge's yardstick for every 4 weeks: about 2–8% for beginners, 1–4% after 1–3 years of steady training, and 0–1.5% after 3 years. " +
      "Everyone is different, so look at your strength over several weeks, not one session. " +
      "While you are losing weight, holding your loads is already a win.",
    sources: [
      KRAEMER,
      forge(
        "sức nâng tối đa (ước tính) mỗi 4 tuần: mới tập 2–8%, đã tập đều 1–3 năm 1–4%, trên 3 năm 0–1,5%",
        "estimated max every 4 weeks: beginners 2–8%, 1–3 years of steady training 1–4%, over 3 years 0–1.5%",
      ),
    ],
  },
  {
    topicId: "edu.nutrition.food_rings",
    titleVi: "Đọc lịch ăn uống",
    bodyVi:
      "Mỗi ngày có hai vòng: vòng ngoài là calo, vòng trong là đạm, so với chỉ tiêu của chính ngày đó. " +
      "Vòng đầy khi bạn ăn tới chỉ tiêu, ăn hơn thì vòng vẫn chỉ đầy. " +
      "Calo là “đủ” khi lệch chỉ tiêu không quá 10%, ít hơn là “thiếu”, nhiều hơn là “dư”. " +
      "Đạm là “đủ” từ 90% chỉ tiêu trở lên; ăn nhiều đạm hơn không bị đánh dấu. " +
      "Hôm nay chưa hết ngày nên chưa chấm, và ngày chưa ghi món không bị tính là ăn 0 kcal. " +
      "Người ta thường ghi thiếu món, nên một ngày “thiếu” có thể chỉ là quên ghi. " +
      "Món ghi bằng số ước lượng thì tổng của ngày đó cũng chỉ là ước lượng.",
    titleEn: "Reading the food calendar",
    bodyEn:
      "Each day has two rings: the outer one is calories, the inner one is protein, both against that day's own target. " +
      "A ring is full once you reach the target; eating more never pushes it past full. " +
      "Calories count as “on target” within 10% of the target, “low” below that and “over” above it. " +
      "Protein is “on target” from 90% of the target up; more protein is never flagged. " +
      "Today is not over yet, so it is not judged, and a day with nothing logged never counts as eating 0 kcal. " +
      "People tend to log less than they eat, so a “low” day may just be a forgotten meal. " +
      "When a food was logged as an estimate, that day's total is an estimate too.",
    sources: [
      BURROWS_2019,
      forge(
        "calo đủ khi lệch chỉ tiêu không quá 10%; đạm đủ từ 90% chỉ tiêu trở lên",
        "calories on target within 10% of the target; protein on target from 90% of the target",
      ),
    ],
  },
  {
    topicId: "edu.habit.week_check",
    titleVi: "Cách Forge chấm tuần qua",
    bodyVi:
      "Forge xem 7 ngày trước hôm nay để tìm lý do khi cân hay sức nâng chưa đi đúng hướng. " +
      "Calo là “đủ” khi trung bình lệch chỉ tiêu không quá 10%, và cần ghi món ít nhất 4 trong 7 ngày mới chấm. " +
      "Đạm là “đủ” từ 90% chỉ tiêu. " +
      "Buổi tập là “đủ” khi thiếu không quá 1 buổi so với kế hoạch, đếm theo buổi đã xong như chuỗi tuần; ngày bạn đánh dấu khác thường và những ngày trước khi giáo án bắt đầu được trừ bớt khỏi số buổi cần tập. " +
      "Giấc ngủ là “đủ” từ 7 tiếng mỗi đêm, theo khuyến nghị của Hội Y học Giấc ngủ Mỹ, và cần ghi ít nhất 3 đêm. " +
      "Đi bộ đốt thêm khoảng 0,5 kcal cho mỗi kg cân nặng mỗi km, theo cách tính của Hội Y học Thể thao Mỹ; Forge chỉ nhắc tới bước chân khi số bước mỗi ngày giảm từ 2.000 trở lên so với tuần trước. " +
      "Người ghi món thường ghi thiếu calo, nên “thiếu” có thể chỉ là quên ghi; cân nặng mới là số Forge dùng để chỉnh calo.",
    titleEn: "How Forge checks your week",
    bodyEn:
      "Forge looks at the 7 days before today to find a likely reason when your weight or strength is not moving the right way. " +
      "Calories are “on target” when the average is within 10% of the target, and Forge needs food logged on at least 4 of the 7 days to judge. " +
      "Protein is “on target” from 90% of the target. " +
      "Workouts are “on target” when you are at most 1 session short of the plan, counted by finished sessions as your week streak is; days you mark as off days and days before your plan started come off the number needed. " +
      "Sleep is “on target” from 7 hours a night, as the American Academy of Sleep Medicine recommends, and Forge needs at least 3 nights logged. " +
      "Walking burns about 0.5 kcal per kg of body weight per km, by the American College of Sports Medicine's formula; Forge only brings up steps when your daily steps drop by 2,000 or more from the week before. " +
      "People usually log fewer calories than they eat, so “low” may just mean a forgotten meal; your weight is what Forge uses to adjust calories.",
    sources: [
      BURROWS_2019,
      forge(
        "calo đủ khi lệch chỉ tiêu không quá 10%, cần ghi món 4/7 ngày; đạm đủ từ 90%; buổi tập thiếu không quá 1 buổi; giấc ngủ cần 3 đêm có ghi; nêu bước chân khi giảm từ 2.000 bước mỗi ngày",
        "calories on target within 10%, food logged on 4 of 7 days; protein from 90%; workouts at most 1 short; sleep needs 3 logged nights; steps named from a 2,000-a-day drop",
      ),
    ],
  },
  {
    topicId: "edu.body.verdict",
    titleVi: "Lên cơ hay lên mỡ: Forge đoán thế nào",
    bodyVi:
      "Đây là ước đoán từ cân, thước dây và sức nâng trong 4 tuần qua, không phải đo mỡ cơ thể. " +
      "Từng số riêng lẻ đều nhiễu: cân lên xuống theo nước, thước dây có sai số, sức nâng có ngày tốt ngày xấu. " +
      "Đọc chung với nhau, chúng cho biết cơ thể đang đi về hướng nào. " +
      "Số cân ở đây so các tuần gần nhất với chính các tuần đó cách đây 4 tuần, nên từ tuần thứ 5 phần nước giữ theo chu kỳ không làm lệch số. Số này có thể khác đường cân nặng trung bình trên biểu đồ. " +
      "Cân được tính là đã lên hoặc xuống khi đi được ít nhất nửa mức mục tiêu của 4 tuần, và ít nhất 0,2 kg. " +
      "Vòng eo phản ánh mỡ bụng, nhưng chỉ được tính là lên mỡ khi mỡ bụng đã trên mức khỏe (vòng eo chia chiều cao từ 0,5) mà vòng eo còn tăng. " +
      "Dưới mức đó, eo nhích lên một chút khi tăng cân là bình thường, Forge không xem là vấn đề. " +
      "Ngực, bắp tay, cẳng tay, đùi hay bắp chân to ra, hoặc sức nâng tăng từ 2,5% (khoảng thêm 1 lần ở cùng mức tạ), là dấu hiệu lên cơ. " +
      "Sức nâng giảm từ 5% khi đang giảm cân là dấu hiệu có thể mất cơ. " +
      "Nhận định này không tự đổi gì trong kế hoạch: bạn quyết định có đổi mục tiêu hay không.",
    titleEn: "Muscle or fat: how Forge tells",
    bodyEn:
      "This is an estimate from your scale, tape measure and lifts over the last 4 weeks, not a body-fat measurement. " +
      "Each number on its own is noisy: weight moves with water, the tape has an error margin, and lifts have good and bad days. " +
      "Read together, they show which way your body is heading. " +
      "The weight figure compares your latest weeks with the same weeks 4 weeks earlier, so from week 5 monthly water swings don't skew it. It can differ from the average weight line on the chart. " +
      "Weight counts as up or down once it has moved at least half of the goal's 4-week change, and at least 0.2 kg. " +
      "The waist reflects belly fat, but it counts as fat gain only when belly fat is already above the healthy level (a waist-to-height ratio of 0.5 or more) and the waist is still growing. " +
      "Below that, a waist that creeps up a little while gaining is normal, and Forge doesn't treat it as a problem. " +
      "A bigger chest, arm, forearm, thigh or calf, or an estimated max up by 2.5% or more (about one more rep at the same weight), is a sign of muscle gain. " +
      "An estimated max down by 5% or more while losing weight is a sign you may be losing muscle. " +
      "This reading changes nothing in your plan on its own: you decide whether to change your goal.",
    sources: [
      BROWNING_2010,
      forge(
        "cân tính là đổi khi đạt ít nhất nửa mức mục tiêu 4 tuần và ít nhất 0,2 kg; sức nâng tăng từ 2,5%, giảm từ 5%; số đo tay chân chỉ tính khi vượt sai số của thước dây; vòng eo chỉ tính là lên mỡ khi eo/chiều cao từ 0,5 và còn tăng (chủ dự án 04/11/2026)",
        "weight counts as moved at half the goal's 4-week change and at least 0.2 kg; lifts up from 2.5%, down from 5%; limb girths count only past the tape's error; the waist counts as fat only at a waist-to-height ratio of 0.5 or more and still growing (owner, 2026-11-04)",
      ),
    ],
  },
];
