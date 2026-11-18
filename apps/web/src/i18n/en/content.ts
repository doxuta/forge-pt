import {
  EQUIPMENT,
  EXERCISES,
  GUIDE_FOOTER_VI,
  guideFor,
  MEASURE_LEAD,
  MUSCLE_EN,
  MUSCLE_VI,
  SITE_HOW_VI,
  SITE_SHORT_VI,
  SITE_VI,
  TOPIC_CARDS,
} from "@forge/content";
import { JOINT_EN, JOINT_VI, JOINTS, type Muscle, SITES, type Site } from "@forge/engine";

/**
 * English lines for the library, the explanation sheet and every fixed Vietnamese string that
 * packages/content and packages/engine hand to other screens (see lib/i18n.ts). Lines built from
 * content data are paired here by key, so they follow the data: muscle names, sites, equipment, the
 * exercise guides and cues (English in guide.json), topic card titles.
 */

const pairs = (vi: readonly string[] = [], en: readonly string[] = []): Array<[string, string]> =>
  vi.flatMap((line, i) => (en[i] ? [[line, en[i]] as [string, string]] : []));

const EQUIPMENT_EN: Readonly<Record<string, string>> = {
  barbell: "Barbell",
  squat_rack: "Squat rack",
  bench: "Flat bench",
  incline_bench: "Incline bench",
  dumbbells: "Dumbbells",
  cable: "Cable machine",
  lat_pulldown: "Lat pulldown machine",
  seated_row: "Seated row machine",
  leg_press: "Leg press",
  leg_extension: "Leg extension machine",
  leg_curl: "Leg curl machine",
  smith: "Smith machine",
  pullup_bar: "Pull-up bar",
  dip_bars: "Dip bars",
  chest_press: "Chest press machine",
  shoulder_press: "Shoulder press machine",
  pec_deck: "Pec deck",
  hack_squat: "Hack squat machine",
  calf_machine: "Calf raise machine",
  ez_bar: "EZ bar",
  kettlebell: "Kettlebell",
  plyo_box: "Plyo box",
  medicine_ball: "Medicine ball",
  jump_rope: "Jump rope",
  mini_hurdle: "Low hurdles",
  ab_wheel: "Ab wheel",
  decline_bench: "Decline bench",
  bodyweight: "No equipment",
};

const SITE_EN: Record<Site, string> = {
  chest: "Chest",
  waist: "Waist",
  hip: "Hips",
  shoulder: "Shoulders",
  arm: "Upper arm (flexed)",
  forearm: "Forearm",
  wrist: "Wrist",
  neck: "Neck",
  thigh: "Thigh",
  calf: "Calf",
  ankle: "Ankle",
};

const SITE_SHORT_EN: Record<Site, string> = { ...SITE_EN, arm: "Arm" };

const SITE_HOW_EN: Record<Site, string> = {
  chest:
    "Wrap the tape across your nipples and under your armpits, keeping it level. Arms down, breathe out normally, then read it; don't puff out your chest.",
  waist:
    "Wrap the tape midway between your lowest rib and your hip bone (usually just above the navel). Relax your belly, breathe out normally, then read it.",
  hip: "Stand with your feet together and wrap the tape around the widest part of your buttocks (check side-on in a mirror). Keep it level, snug but not digging in.",
  shoulder:
    "Stand straight, arms relaxed at your sides. Keep the tape level around the widest point of both deltoids and read it on a normal breath out. It's easiest with someone helping; alone, use a mirror to keep the tape level at the back.",
  arm: "Raise your right arm in front to shoulder height, bend the elbow to a right angle and flex hard. Wrap the tape around the widest part.",
  forearm:
    "Let your right arm hang by your side, hand open, not clenched. Wrap the tape around the widest part of the forearm, near the elbow.",
  wrist:
    "Relax your right arm, hand open. Wrap the tape just below the bony bump on your wrist, on the hand side.",
  neck: "Look straight ahead, shoulders relaxed. Wrap the tape just below the Adam's apple, sloping slightly down at the front.",
  thigh:
    "Stand with your weight on both legs. Wrap the tape midway between the groin crease and the top of your right kneecap.",
  calf: "Stand with your weight on both legs. Wrap the tape around the widest part of your right calf.",
  ankle:
    "Stand with your weight on both legs. Wrap the tape around the narrowest part of your right ankle, just above the ankle bone.",
};

const guides = EXERCISES.flatMap((e) => {
  const g = guideFor(e.id);
  if (!g) return [];
  return [
    ...pairs(e.cuesVi, g.cuesEn),
    ...pairs(g.setupVi, g.setupEn),
    ...pairs(g.mistakesVi, g.mistakesEn),
    ...pairs([g.breathingVi, g.safetyVi], [g.breathingEn ?? "", g.safetyEn ?? ""]),
  ];
});

export default {
  // The library (Thư viện) and the explanation sheet.
  "Tìm hiểu thêm": "Learn more",
  "Không có gì thay đổi, mọi thứ vẫn theo kế hoạch.":
    "Nothing has changed; everything is going to plan.",
  "Bài: {names}": "Exercise: {names}|Exercises: {names}",
  "Xem chi tiết": "See details",
  "Đọc thêm": "Read more",
  "Bằng chứng: mạnh": "Evidence: strong",
  "Bằng chứng: vừa": "Evidence: moderate",
  "Bằng chứng: yếu": "Evidence: weak",
  "Thư viện kiến thức": "Knowledge library",
  "Cách Forge chọn bài, chỉnh tạ và đặt chỉ tiêu ăn":
    "How Forge picks lifts, sets weights and food targets",
  "Chủ đề": "Topics",
  "{n} thẻ": "{n} card|{n} cards",
  "Bài đọc hôm nay": "Today's read",
  "Đọc tiếp": "Read on",
  "Cách Forge làm": "How Forge does it",
  "Tập luyện": "Training",
  "Chọn bài, tăng tạ, nghỉ bao lâu.": "Picking lifts, adding weight, rest times.",
  "Dinh dưỡng": "Nutrition",
  "Calo, đạm và chỉ tiêu mỗi ngày.": "Calories, protein and daily targets.",
  "Thói quen": "Habits",
  "Giữ nhịp tập, ngủ đủ, nhắc nhở.": "Staying consistent, sleep, reminders.",
  "Kỹ thuật và an toàn": "Technique and safety",
  "Tập đúng tư thế, đổi bài khi đau.": "Good form, and swapping lifts when it hurts.",
  "Cân nặng và cơ thể": "Weight and body",
  "Cân lúc nào, đọc số thế nào.": "When to weigh in, how to read the numbers.",

  // Workout names from the engine's templates.
  "Thân trên A": "Upper A",
  "Thân dưới A": "Lower A",
  "Thân trên B": "Upper B",
  "Thân dưới B": "Lower B",
  "Thân trên": "Upper",
  "Thân dưới": "Lower",
  Đẩy: "Push",
  Kéo: "Pull",
  Chân: "Legs",

  // Why a replacement lift ranks where it does (engine substitution.ts).
  "Cùng kiểu chuyển động, cùng nhóm cơ chính": "Same movement, same main muscles",
  "Cùng nhóm cơ chính": "Same main muscles",
  "Bài thay thế gần nhất": "Closest replacement",

  // An AI food estimate's source (engine food.ts).
  "Ước tính (Claude), chưa kiểm chứng": "Estimate (Claude), not verified",

  // Exercise screen: the guide's footer and a photo caption.
  [GUIDE_FOOTER_VI]:
    "If you feel sharp joint pain (not muscle burn), stop the set and tap Report pain.",
  "ảnh biến thể gần giống": "photo of a close variation",

  // Tape measurements (body-copy.ts); the composed lines pass t() in through their `say` argument.
  [MEASURE_LEAD]:
    "Measure after you wake up, after the toilet, before eating and before training. Stand in front of a mirror, measure on bare skin, and use a non-stretch tape. Measure each site twice; leave any site you skip blank.",
  "Tăng rõ so với 4 tuần trước": "Clearly up from 4 weeks ago",
  "Tăng {cm} cm so với 4 tuần trước": "Up {cm} cm from 4 weeks ago",
  "Giảm rõ so với 4 tuần trước": "Clearly down from 4 weeks ago",
  "Giảm {cm} cm so với 4 tuần trước": "Down {cm} cm from 4 weeks ago",
  "Gần như giữ nguyên so với 4 tuần trước": "About the same as 4 weeks ago",
  "Mới đo, cần thêm vài tuần để so": "Just measured; needs a few more weeks to compare",
  "Lần trước bỏ qua, chưa có số mới để so": "Skipped last time; nothing new to compare",
  "Chưa đo": "Not measured",
  "{name} tăng rõ so với 4 tuần trước, nhiều hơn sai số của thước dây.":
    "{name} is clearly up from 4 weeks ago, more than the tape's margin of error.",
  "{name}{now}, tăng {cm} cm so với 4 tuần trước. Mức này lớn hơn sai số của thước dây ({error} cm), nên nhiều khả năng là thay đổi thật.":
    "{name}{now}, up {cm} cm from 4 weeks ago. That's more than the tape's margin of error ({error} cm), so it's most likely a real change.",
  "{name} giảm rõ so với 4 tuần trước, nhiều hơn sai số của thước dây.":
    "{name} is clearly down from 4 weeks ago, more than the tape's margin of error.",
  "{name}{now}, giảm {cm} cm so với 4 tuần trước. Mức này lớn hơn sai số của thước dây ({error} cm), nên nhiều khả năng là thay đổi thật.":
    "{name}{now}, down {cm} cm from 4 weeks ago. That's more than the tape's margin of error ({error} cm), so it's most likely a real change.",
  "{name} gần như giữ nguyên so với 4 tuần trước.": "{name} is about the same as 4 weeks ago.",
  "{name}{now}, gần như giữ nguyên: chênh {cm} cm, chưa vượt sai số của thước dây ({error} cm).":
    "{name}{now}, about the same: {cm} cm apart, within the tape's margin of error ({error} cm).",
  "{name}: mới đo gần đây, cần thêm vài tuần để so sánh.":
    "{name}: measured recently; needs a few more weeks to compare.",
  "{name}: mới đo từ {date}, cần thêm vài tuần để so sánh.":
    "{name}: first measured on {date}; needs a few more weeks to compare.",
  "{name}: chưa có số mới để so sánh.": "{name}: nothing new to compare yet.",
  "{name}: lần đo gần nhất {date}, chưa có số mới để so sánh.":
    "{name}: last measured on {date}; nothing new to compare yet.",
  "{name}: chưa đo.": "{name}: not measured yet.",
  "Nhập {site} từ {min} đến {max} cm, ví dụ {example}.":
    "Enter {site} between {min} and {max} cm, for example {example}.",
  "Hai lần đo lệch {gap} cm, nhiều hơn {limit} cm. Đo thêm lần 3, Forge sẽ lấy số ở giữa.":
    "The two readings are {gap} cm apart, more than {limit} cm. Take a third and Forge will use the middle one.",
  "Số này lệch hơn {limit} cm so với số đo lúc bắt đầu. Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.":
    "This is more than {limit} cm off your starting measurement. Measure again as shown; if the tape really says this, confirm it.",
  "Số này lệch hơn {limit} cm so với số đo lúc bắt đầu ({prev} cm). Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.":
    "This is more than {limit} cm off your starting measurement ({prev} cm). Measure again as shown; if the tape really says this, confirm it.",
  "Số này lệch hơn {limit} cm so với lần đo ngày {date}. Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.":
    "This is more than {limit} cm off your measurement on {date}. Measure again as shown; if the tape really says this, confirm it.",
  "Số này lệch hơn {limit} cm so với lần đo ngày {date} ({prev} cm). Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.":
    "This is more than {limit} cm off your measurement on {date} ({prev} cm). Measure again as shown; if the tape really says this, confirm it.",
  "Đến lịch đo số đo (mỗi tuần). Mất khoảng 5 phút.":
    "Time to take your measurements (weekly). It takes about 5 minutes.",
  "Đến lịch đo số đo (mỗi 3 ngày). Mất khoảng 5 phút.":
    "Time to take your measurements (every 3 days). It takes about 5 minutes.",

  // Built from the data: muscles, equipment, sites, topic card titles, guides and cues.
  ...Object.fromEntries(
    (Object.keys(MUSCLE_VI) as Muscle[]).map((m) => [MUSCLE_VI[m], MUSCLE_EN[m]]),
  ),
  ...Object.fromEntries(JOINTS.map((j) => [JOINT_VI[j], JOINT_EN[j]])),
  ...Object.fromEntries(
    EQUIPMENT.flatMap((q) => (EQUIPMENT_EN[q.id] ? [[q.nameVi, EQUIPMENT_EN[q.id]]] : [])),
  ),
  ...Object.fromEntries(
    SITES.flatMap((s) => [
      [SITE_VI[s], SITE_EN[s]],
      [SITE_SHORT_VI[s], SITE_SHORT_EN[s]],
      [SITE_HOW_VI[s], SITE_HOW_EN[s]],
    ]),
  ),
  ...Object.fromEntries(TOPIC_CARDS.flatMap((c) => (c.titleEn ? [[c.titleVi, c.titleEn]] : []))),
  ...Object.fromEntries(guides),
} satisfies Record<string, string>;
