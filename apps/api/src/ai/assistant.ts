import { exerciseById, rangeText, SITE_EXAMPLE, SITE_SHORT_VI } from "@forge/content";
import { foodById } from "@forge/content/foods";
import { profiles } from "@forge/db";
import {
  type AssistantAction,
  type AssistantLang,
  type AssistantReply,
  type AssistantSession,
  type AssistantTurn,
  addDays,
  type BmiBand,
  bmiShown,
  buildSession,
  ddmm,
  type FoodParse,
  formatNumberVi,
  GIRTH,
  JARGON,
  JARGON_PATTERN,
  localDate,
  MUSCLE_VI,
  normalizeVi,
  nutrientsFor,
  type ProgressView,
  type RecentFood,
  SITES,
  type Site,
  setLogShape,
  sportLogShape,
  type VerdictKind,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { loadTargets } from "../nutrition/targets.ts";
import { measureEntry } from "../routes/body.ts";
import { parseBody as foodParseBody, foodToday } from "../routes/food.ts";
import {
  FLAG_DAY_MESSAGE,
  flagBody,
  flagDayOk,
  sleepBody,
  stepsBody,
  weighInBody,
} from "../routes/nutrition.ts";
import { progressView, statsView } from "../routes/progress.ts";
import { loadEngineInputs } from "../training/assemble.ts";
import { parseFood } from "./food-parse.ts";
import { AiUnavailableError, type ChatMessage } from "./gateway.ts";

// "Hỏi Forge": the AI reads a sentence and proposes actions from a closed set; every action is
// checked here against the bounds of the endpoint or op it maps to, food numbers come from the
// food parse (store picks and guarded estimates), and the user applies each one with a tap. This
// module never writes.
export const ASSISTANT = {
  /** The whole turn, the food parse included: someone is waiting on the chat. */
  budgetMs: 15_000,
  /** The chat call and its one repair; the rest of the budget is the food parse's. */
  chatMs: 10_000,
  maxRepairs: 1,
  maxTokens: 2048,
  maxActions: 8,
  maxReplyChars: 800,
} as const;

export const AI_FAILED = "Không gửi được cho AI, thử lại hoặc ghi bằng nút +.";
const NOT_UNDERSTOOD = "Mình chưa hiểu ý bạn, nói rõ hơn giúp mình nhé.";
const WITHOUT_AI = "AI đang bận nên Forge tự đọc câu của bạn. Kiểm tra lại trước khi bấm Áp dụng.";
/** A meal or a match on a day the outbox would refuse. */
const DAYS_BACK = "Chỉ ghi được hôm nay hoặc tối đa 6 ngày trước.";

type Vars = Record<string, string | number>;

/**
 * Forge's own lines in the chat in English, keyed by the Vietnamese as the web's t() does: the
 * fixed replies and every reason an action is left out, the endpoints' messages included. A line
 * missing here stays Vietnamese (the English test catches one).
 */
const EN: Record<string, string> = {
  [AI_FAILED]: "Couldn't reach the AI. Try again, or log it with the + button.",
  [NOT_UNDERSTOOD]: "I didn't quite get that. Could you say it another way?",
  [WITHOUT_AI]: "The AI is busy, so Forge read your message itself. Check it before you tap Apply.",
  "Bấm Áp dụng để lưu.": "Tap Apply to save.",
  "Mình chưa ghi được: {why}": "Couldn't log that: {why}",
  "Phần chưa ghi được: {why}": "Not logged: {why}",
  "Một bữa ăn không có tên món.": "A meal has no dish name.",
  "Giờ ăn {at} chưa tới hoặc sai dạng giờ.":
    "Meal time {at} is in the future or isn't a valid time.",
  [DAYS_BACK]: "You can only log today or up to 6 days back.",
  "Forge chỉ đo các vòng: {sites}.": "Forge only measures: {sites}.",
  "Buổi thể thao cần có môn và số phút từ 1 đến 600.":
    "A sport session needs a sport and 1–600 minutes.",
  "Mức nặng của buổi thể thao phải từ 1 đến 10.": "Effort must be 1–10.",
  "Giờ kết thúc buổi thể thao không được ở tương lai.": "A sport session can't end in the future.",
  "Chưa có buổi đang tập nên chưa ghi được hiệp.":
    "There's no workout in progress, so sets can't be logged.",
  "Bài này không có trong buổi đang tập.": "That exercise isn't in this workout.",
  "Số ký hoặc số lần của hiệp chưa đúng.": "The set's weight or reps don't look right.",
  "Không tìm thấy món nào trong “{text}”, ghi bằng nút + nhé.":
    "Couldn't find a dish in “{text}”. Log it with the + button.",
  "Có một đề xuất mình không đọc được.": "One suggestion couldn't be read.",
  // The endpoints' messages (routes/nutrition.ts), when an action breaks their bounds.
  "Cân nặng phải từ 30 đến 250 kg": "Weight must be 30–250 kg",
  "Nhập giờ dạng 23:30": "Enter a time like 23:30",
  "Giấc ngủ phải dài từ 30 phút đến 18 tiếng": "Sleep must be between 30 minutes and 18 hours",
  "Số bước phải từ 0 đến 100.000": "Steps must be 0–100,000",
  // The day sheet's labels (web i18n/en/sheets.ts).
  "Chọn ốm, đi xa hoặc nghỉ vì việc khác": "Choose Sick, Away or Off for another reason",
  "Ngày không hợp lệ": "That date isn't valid",
  [FLAG_DAY_MESSAGE]: "You can mark today or up to 6 days back",
};

/** One of Forge's own lines in the chat's language, {placeholders} filled. */
function say(lang: AssistantLang, vi: string, vars: Vars = {}): string {
  const line = lang === "en" ? (EN[vi] ?? vi) : vi;
  return line.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
}

/** Tape sites in English, for the measure lines (the web names them from its own catalog). */
const SITE_EN: Record<Site, string> = {
  chest: "chest",
  waist: "waist",
  hip: "hips",
  shoulder: "shoulders",
  arm: "upper arm",
  forearm: "forearm",
  wrist: "wrist",
  neck: "neck",
  thigh: "thigh",
  calf: "calf",
  ankle: "ankle",
};
const siteName = (lang: AssistantLang, s: Site) =>
  lang === "en" ? SITE_EN[s] : SITE_SHORT_VI[s].toLowerCase();
/** The measure screen's range line (rangeText), or its English. */
function rangeLine(lang: AssistantLang, s: Site): string {
  if (lang !== "en") return rangeText(s);
  const { minCm, maxCm } = GIRTH[s];
  const name = SITE_EN[s].charAt(0).toUpperCase() + SITE_EN[s].slice(1);
  return `${name} must be ${minCm}–${maxCm} cm, e.g. ${SITE_EXAMPLE[s]}.`;
}

/** A minute of clock slack: "ăn lúc 12:00" said at 11:59:30 is not the future. */
const FUTURE_SLACK_MS = 60_000;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const VN_TIME = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});
const VN_WEEKDAY = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long",
  timeZone: "Asia/Ho_Chi_Minh",
});
/** The instant of "07:30" on a Vietnam day. */
const atTime = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
/** A meal said by its time of day, as RULES tell the AI (normalized words). */
const MEAL_HOURS = [
  ["sang", "07:00"],
  ["trua", "12:00"],
  ["chieu", "16:00"],
  ["toi", "19:00"],
  ["dem", "19:00"],
] as const;
const n1 = (x: number) => formatNumberVi(Math.round(x * 10) / 10);
const hoursVi = (minutes: number) => `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút`;

const FLAG_VI = { sick: "ốm", travel: "đi xa", other: "nghỉ vì việc khác" };
const SEX_VI: Record<string, string> = { male: "nam", female: "nữ" };
const GOAL_VI: Record<string, string> = {
  gain: "tăng cân, lên cơ",
  lose: "giảm mỡ",
  recomp: "giữ cân, bớt mỡ thêm cơ",
};
const LEVEL_VI: Record<string, string> = {
  novice: "mới tập",
  intermediate: "đã tập một thời gian",
  advanced: "tập lâu năm",
};
const BMI_VI: Record<BmiBand, string> = {
  under: "thiếu cân",
  low: "bình thường, hơi gầy",
  normal: "bình thường",
  over: "thừa cân",
  obese: "béo phì",
};
/** Vietnam MoH 2022's normal band, the same cut-offs as bmiBand. */
const BMI_NORMAL = [18.5, 22.9] as const;
const VERDICT_VI: Record<VerdictKind, string> = {
  unclear: "chưa đủ 3 tuần cân để đọc",
  // Fat counts only above its healthy level (owner ruling 2026-11-04): a waist that grows while
  // waist/height stays under 0,5 is not fat gain.
  lean_gain: "cân lên, có dấu hiệu cơ tăng: lên cơ là chính",
  mixed_gain:
    "cân lên, có dấu hiệu cơ tăng, vòng eo tăng khi mỡ bụng đã trên mức khỏe (eo/chiều cao từ 0,5): lên cả cơ lẫn mỡ",
  fat_gain:
    "cân lên, vòng eo tăng khi mỡ bụng đã trên mức khỏe (eo/chiều cao từ 0,5), chưa thấy dấu hiệu cơ: lên mỡ là chính",
  gain_unknown: "cân lên, chưa thấy sức nâng hay số đo cơ tăng",
  not_gaining: "mục tiêu tăng cân nhưng cân chưa lên",
  fat_loss: "cân giảm, sức nâng giữ được: giảm mỡ đúng hướng",
  muscle_risk: "cân giảm nhưng có bài chính yếu đi: có thể đang mất cơ",
  not_losing: "mục tiêu giảm mỡ nhưng cân chưa xuống",
  recomp_on_track: "có dấu hiệu cơ tăng: đúng hướng",
  recomp_fat: "vòng eo tăng khi mỡ bụng đã trên mức khỏe (eo/chiều cao từ 0,5)",
  recomp_slow: "chưa thấy thay đổi",
};

// ---------------------------------------------------------------- context

/**
 * What the AI may answer from: today's numbers in plain Vietnamese, a few hundred tokens. Each
 * part is left out when it cannot be read (no profile yet: 409), never failing the chat.
 */
const SIGNAL_VI = {
  tape: { clear: "thước dây cho thấy kém rõ", possible: "thước dây cho thấy có thể kém" },
  inbody: { clear: "InBody cho thấy kém rõ", possible: "InBody cho thấy có thể kém" },
} as const;
const VERDICT_FOCUS_VI = {
  working: "sau 8 tuần ưu tiên nhóm này đang lớn hoặc mạnh lên",
  inputs_missing:
    "sau 8 tuần Forge chưa đánh giá được vì còn thiếu điều kiện (ăn, đạm, ngủ, đi tập hoặc đo lại)",
  not_working: "sau 8 tuần đủ điều kiện mà nhóm này chưa lên",
  too_early: "chưa đánh giá: cần đủ 8 tuần liền đủ điều kiện",
} as const;

/** One priority muscle in brief: who chose it, on what evidence, and §8's verdict (§11.3). */
function focusWhy(m: NonNullable<ProgressView["analysis"]>["focus"][number]): string {
  const seen = m.signals.map((g) => SIGNAL_VI[g.source][g.level]).join(", ");
  const who =
    m.source === "owner"
      ? `người dùng tự chọn${seen ? `; Forge cũng thấy ${seen}` : ""}`
      : `Forge chọn vì ${seen || "số đo trước đó cho thấy nhóm này kém"}`;
  const step =
    m.extraSets > 0 ? `; Forge đã thêm ${m.extraSets} hiệp mỗi tuần theo thang leo thang` : "";
  return `${who}${m.verdict ? `; ${VERDICT_FOCUS_VI[m.verdict]}` : ""}${step}.`;
}

export async function contextOf(
  db: AppDeps["db"],
  userId: string,
  at: Date,
  session: AssistantSession | undefined,
): Promise<string> {
  const quiet = <T>(p: Promise<T>) => p.catch(() => null);
  // Targets first: it writes this week's check-in, which the progress view reads again.
  const targets = await quiet(loadTargets(db, userId, at));
  const [food, stats, progress, profile, engine] = await Promise.all([
    quiet(foodToday(db, userId, at)),
    quiet(statsView(db, userId, at)),
    quiet(progressView(db, userId, at)),
    quiet(db.select().from(profiles).where(eq(profiles.userId, userId))).then((r) => r?.[0]),
    session ? null : quiet(loadEngineInputs(db, userId, at)),
  ]);
  const day = localDate(at);
  const out = [
    `Bây giờ: ${VN_WEEKDAY.format(at)}, ngày ${ddmm(day)}/${day.slice(0, 4)} (${day}), lúc ${VN_TIME.format(at)} giờ Việt Nam.`,
  ];
  if (profile)
    out.push(
      `Hồ sơ: ${SEX_VI[profile.sex] ?? profile.sex}, ${Number(day.slice(0, 4)) - profile.birthYear} tuổi, cao ${n1(profile.heightCm)} cm; mục tiêu ${GOAL_VI[profile.goal] ?? profile.goal}${profile.goal === "recomp" ? "" : ` khoảng ${n1(profile.ratePctPerWeek)}% cân nặng mỗi tuần`}; ${LEVEL_VI[profile.level] ?? profile.level}; kế hoạch ${profile.daysPerWeek} buổi mỗi tuần, mỗi buổi ${profile.minutesPerSession} phút.`,
    );
  if (targets) {
    const m = targets.macros;
    const kcal = targets.targetKcal + targets.sportKcal;
    out.push(
      `Chỉ tiêu ăn hôm nay: ${kcal} kcal${targets.sportKcal > 0 ? ` (đã cộng ${targets.sportKcal} kcal thể thao)` : ""}, đạm ${m.proteinG} g, béo ${m.fatG} g, tinh bột ${m.carbG} g.`,
    );
    const w = targets.weighIn;
    out.push(
      w
        ? `Cân sáng nay: ${n1(w.kg)} kg${w.status === "excluded" ? " (khác xa các lần trước, chưa tính vào trung bình)" : ""}.`
        : "Hôm nay chưa cân.",
    );
    if (targets.trendKg !== null)
      out.push(
        `Cân nặng trung bình: ${n1(targets.trendKg)} kg${targets.rateKgPerWeek === null ? "" : `, thay đổi ${n1(targets.rateKgPerWeek)} kg mỗi tuần`}.`,
      );
    out.push(
      targets.sleepMinutes === null
        ? "Giấc ngủ đêm qua: chưa ghi."
        : `Giấc ngủ đêm qua: ${hoursVi(targets.sleepMinutes)}.`,
    );
    if (targets.dayFlag) out.push(`Hôm nay đánh dấu: ${FLAG_VI[targets.dayFlag]}.`);
    if (food) {
      const t = food.totals;
      out.push(
        food.items.length === 0
          ? "Hôm nay chưa ghi món nào."
          : `Đã ăn hôm nay: ${food.items
              .map(
                (i) =>
                  `${VN_TIME.format(new Date(i.loggedAt))} ${i.name}${i.size ? ` (${i.size} × ${formatNumberVi(i.quantity)})` : ""} ${i.kcal} kcal, ${n1(i.proteinG)} g đạm`,
              )
              .join("; ")}.`,
        `Tổng đã ăn: ${t.kcal} kcal, ${n1(t.proteinG)} g đạm, ${n1(t.fatG)} g béo, ${n1(t.carbG)} g tinh bột.`,
        `Còn lại so với chỉ tiêu: ${kcal - t.kcal} kcal, ${n1(m.proteinG - t.proteinG)} g đạm (số âm là đã vượt).`,
      );
    }
  }
  if (stats)
    out.push(
      `Buổi tập tuần này: ${stats.thisWeekDone} buổi, cần ${stats.weekTarget} buổi để giữ chuỗi; chuỗi ${stats.streakWeeks} tuần liền.`,
    );
  if (progress) {
    const c = progress.weekCheck;
    const parts = [
      c.kcal.avg === null
        ? "ăn: ghi chưa đủ ngày"
        : `ăn trung bình ${c.kcal.avg} kcal mỗi ngày (chỉ tiêu ${c.kcal.target})`,
      c.protein.avg === null ? null : `đạm ${c.protein.avg} g (chỉ tiêu ${c.protein.target})`,
      `tập ${c.sessions.done}/${c.sessions.planned} buổi`,
      c.sleep.avgMinutes === null ? null : `ngủ trung bình ${hoursVi(c.sleep.avgMinutes)}`,
      c.steps.avg === null ? null : `bước chân ${c.steps.avg} mỗi ngày`,
    ];
    out.push(`7 ngày qua: ${parts.filter(Boolean).join(", ")}.`);
    const b = progress.body;
    out.push(
      `Chỉ số BMI hiện tại ${n1(bmiShown(b.bmi))}: ${BMI_VI[b.bmiBand]} (mốc Bộ Y tế 2022 cho người Việt: dưới 18,5 thiếu cân, 18,5–22,9 bình thường, 23–24,9 thừa cân, từ 25 béo phì).`,
    );
    if (profile) {
      const m2 = (profile.heightCm / 100) ** 2;
      out.push(
        `Với chiều cao ${n1(profile.heightCm)} cm, cân nặng trong mức bình thường là khoảng ${n1(BMI_NORMAL[0] * m2)}–${n1(BMI_NORMAL[1] * m2)} kg.`,
      );
    }
    if (b.waistCm !== null)
      out.push(
        `Vòng eo gần nhất: ${n1(b.waistCm)} cm${b.waistDay ? ` (ngày ${ddmm(b.waistDay)})` : ""}.`,
      );
    if (b.whtr !== null)
      out.push(
        `Vòng eo chia chiều cao: ${formatNumberVi(Math.round(b.whtr * 100) / 100)} (dưới 0,5 là mỡ bụng ở mức ổn, từ 0,5 trở lên nên giảm vòng eo).`,
      );
    const v = progress.verdict;
    if (v.weightChange !== null)
      out.push(
        `4 tuần qua: cân nặng trung bình thay đổi ${n1(v.weightChange)} kg${v.waistChange === null ? "" : `, vòng eo thay đổi ${n1(v.waistChange)} cm`}; Forge đọc là ${VERDICT_VI[v.kind]}.`,
      );
    const a = progress.analysis;
    if (a)
      out.push(
        `Phân tích cơ thể của Forge: ${a.headlineVi}`,
        a.focus.length > 0
          ? `Nhóm cơ ưu tiên tuần này: ${a.focus.map((m) => MUSCLE_VI[m.muscle]).join(", ")}. Forge thêm hiệp cho các nhóm này vào phần thời gian còn trống của buổi, các nhóm khác giữ nguyên số hiệp. Người dùng tự đổi nhóm ưu tiên ở trang Phân tích cơ thể; trợ lý không đổi được.`
          : "Tuần này chưa có nhóm cơ ưu tiên: Forge không thêm hiệp cho nhóm nào.",
        ...a.focus.map((m) => `Vì sao ${MUSCLE_VI[m.muscle]}: ${focusWhy(m)}`),
      );
    const lifts = progress.lifts.flatMap((l) => {
      const last = l.points.at(-1);
      return last ? [`${l.nameVi} ${n1(last.e1rm)} kg (ngày ${ddmm(last.day)})`] : [];
    });
    if (lifts.length > 0)
      out.push(
        `Sức nâng tối đa (ước tính, mức tạ nâng được đúng 1 lần) gần nhất: ${lifts.slice(0, 5).join("; ")}.`,
      );
  }
  if (session) {
    out.push("Buổi đang tập (id | tên | đã xong | hiệp tới):");
    for (const e of session.exercises) {
      const next = e.next
        ? `${e.next.loadKg === null ? "không tạ" : `${n1(e.next.loadKg)} kg`} × ${e.next.reps[0]}–${e.next.reps[1]} lần`
        : "đã xong";
      out.push(`- ${e.exerciseId} | ${e.nameVi} | ${e.done}/${e.sets} hiệp | ${next}`);
    }
  } else {
    out.push("Buổi đang tập: không có.");
    if (engine) {
      const plan = buildSession(engine.input);
      const items = plan.exercises.map((e) => {
        const set = e.sets[0];
        const load = set?.loadKg == null ? "" : ` với ${n1(set.loadKg)} kg`;
        const reps = set ? ` × ${set.targetReps[0]}–${set.targetReps[1]} lần` : "";
        return `${exerciseById(e.exerciseId)?.nameVi ?? e.exerciseId} ${e.sets.length} hiệp${reps}${load}`;
      });
      out.push(
        `Buổi tập tới: ${plan.nameVi}, khoảng ${plan.estimatedMinutes} phút: ${items.join("; ")}.`,
      );
      if (engine.readiness)
        out.push(
          engine.readiness.reason === "sick"
            ? "Hôm nay đánh dấu ốm, nên Forge cho chọn bản tập nhẹ hơn hoặc nghỉ."
            : `Đêm qua ngủ ${hoursVi(engine.readiness.minutes)}, nên Forge cho chọn bản tập nhẹ hơn.`,
        );
    }
  }
  return out.join("\n");
}

// ---------------------------------------------------------------- prompt and schema

const SITE_LIST = SITES.map((s) => `${s} (${SITE_SHORT_VI[s].toLowerCase()})`).join(", ");

// The JSON keys stay English; the words the user reads never use the gym terms (copy-words test).
const RULES = [
  "Bạn là trợ lý trong app tập gym Forge, nói chuyện với chủ app bằng tiếng Việt như một huấn luyện viên hiểu chuyện: thân thiện, câu ngắn, thường 2–4 câu, tối đa 6 câu khi cần giải thích.",
  "Người dùng gõ hoặc đọc một câu để ghi lại món ăn, cân nặng, giấc ngủ, bước chân, số đo, buổi thể thao, ngày ốm hoặc đi xa, hiệp đang tập; hoặc hỏi về ngày của họ.",
  "Bạn không lưu gì cả. Bạn trả về reply (câu trả lời) và actions (các việc đề xuất); người dùng bấm Áp dụng thì app mới lưu.",
  "Quy tắc:",
  "- Chỉ dùng con số người dùng đã nói. Không tự đặt ra số. Thiếu số cần thiết hoặc câu không rõ (ví dụ “40 ký” mà không nói là cân nặng hay tạ của bài nào) thì hỏi lại một câu ngắn trong reply và không tạo action đó.",
  "- Câu hỏi: trả lời thẳng vào điều được hỏi ngay câu đầu, rồi một lý do ngắn. Số về người dùng (hồ sơ, cân nặng, BMI, chỉ tiêu, đã ăn, buổi tập, sức nâng) chỉ lấy từ phần Dữ liệu bên dưới, đọc đúng số. Kiến thức chung về tập, ăn, ngủ, cân nặng thì nói theo khuyến nghị phổ biến (Bộ Y tế, WHO, các hiệp hội dinh dưỡng thể thao) và áp vào số của chính người dùng, theo mục tiêu trong Hồ sơ. Không bịa số. Câu hỏi thì actions rỗng.",
  "- Hỏi cân nặng bao nhiêu là đẹp hay hợp lý: nêu khoảng cân nặng bình thường theo chiều cao có trong Dữ liệu, nói người dùng đang ở đâu so với khoảng đó, rồi gợi ý hướng đi theo mục tiêu (ví dụ tăng chậm và tập đủ để phần lên chủ yếu là cơ). Mỗi chỉ số so với khoảng khỏe của chính nó: số còn trong khoảng thì không gọi là vấn đề, kể cả khi nó tăng.",
  "- Thiếu một số liệu cần cho đúng câu hỏi đó thì nói rõ thiếu gì và cách thêm (đo vòng eo: nhắn “vòng eo 78” hoặc vào Tiến độ). Không nhắc ghi những thứ không liên quan đến câu hỏi, không tự mời ghi món ăn, giấc ngủ hay nhắc buổi tập khi người dùng không hỏi.",
  "- Có action thì reply chỉ nói sẽ ghi gì và nhắc bấm Áp dụng, ví dụ “Cân nặng 55,4 kg, bấm Áp dụng để lưu.”. Không bao giờ nói “đã ghi”, “đã ghi nhận” hay “đã lưu”: chưa có gì được lưu.",
  "- Không khuyên về bệnh hay thuốc; dấu hiệu bất thường về sức khoẻ thì khuyên gặp bác sĩ. Viết số kiểu Việt Nam (55,4 kg).",
  `- Không dùng các từ khó hiểu sau: ${JARGON.join(", ")}. Nói “hiệp” và “còn dư mấy lần”.`,
  "- Khi tạo action, reply nói ngắn gọn các việc đó và nhắc bấm Áp dụng để lưu.",
  "Các loại action (trường type):",
  "- food: món ăn. text là phần câu nói về một bữa, giữ nguyên chữ người dùng; mỗi bữa một action. day là ngày ăn dạng YYYY-MM-DD khi người dùng nói một ngày trước hôm nay (tối qua, hôm qua là ngày hôm qua), tối đa 6 ngày trước; không nói ngày thì null (hôm nay). at là giờ ăn của ngày đó dạng HH:MM (7h là 07:00, 8h tối là 20:00). Không nói giờ thì dùng giờ hiện tại; chỉ nói buổi thì sáng 07:00, trưa 12:00, chiều 16:00, tối 19:00. Không bao giờ là giờ chưa tới.",
  "- weigh_in: cân nặng sáng nay, kg.",
  "- sleep: giấc ngủ đêm qua, bedTime và wakeTime dạng HH:MM 24 giờ (11h45 tối là 23:45).",
  "- steps: số bước trung bình mỗi ngày của tuần qua, số nguyên.",
  `- measure: số đo vòng bằng thước dây, entries là danh sách {site, cm}; site là một trong: ${SITE_LIST}.`,
  "- sport: buổi thể thao. kind là football (đá bóng, đá banh), badminton (cầu lông), run (chạy bộ) hoặc other; durationMin là số phút; effort là mức nặng 1–10 nếu người dùng nói, không nói thì null; day như ở food; endedAt là giờ kết thúc của ngày đó dạng HH:MM nếu người dùng nói; ngày trước hôm nay mà chỉ nói buổi thì sáng 07:00, trưa 12:00, chiều 16:00, tối 19:00; còn lại null.",
  "- day_flag: đánh dấu ngày. kind là sick (ốm), travel (đi xa), other (nghỉ vì việc khác) hoặc null để bỏ đánh dấu; day dạng YYYY-MM-DD, hôm nay hoặc tối đa 6 ngày trước.",
  "- set: một hiệp của buổi đang tập. Chỉ khi có Buổi đang tập; exerciseId lấy đúng id trong danh sách đó. loadKg là số ký của tạ (null nếu bài không mang tạ), reps là số lần, repsLeft là số lần còn làm thêm được nếu người dùng nói (“còn 2”), không nói thì null.",
  "- start_session: khi người dùng muốn ghi hiệp mà không có buổi đang tập; reply bảo họ mở buổi tập. Không có trường nào khác.",
].join("\n");

/** The app in English: the same rules and data, the reply in English. */
const IN_ENGLISH = [
  "LANGUAGE: the user has Forge set to English. Write `reply` in English only, even though the rules above and the data below are in Vietnamese: plain, friendly, short sentences, as a coach would talk.",
  "Translate what you quote from the data; a dish or exercise with no common English name keeps its Vietnamese name. Write numbers the English way (55.4 kg, 7,500 steps).",
  "The save button is called Apply: with actions, say what will be logged and to tap Apply to save; never say anything is saved or logged.",
  `Never use the words ${JARGON.filter((w) => /^[A-Za-z0-9]+$/.test(w)).join(", ")}; say “set” and “reps left”.`,
  "The `text` of a food action stays in the user's own words.",
].join("\n");

const str = { type: "string" };
const num = { type: "number" };
const int = { type: "integer" };
const nullable = (t: string) => ({ type: [t, "null"] });
const variant = (type: string, props: Record<string, unknown> = {}) => ({
  type: "object",
  properties: { type: { type: "string", enum: [type] }, ...props },
  // Strict mode: every property listed.
  required: ["type", ...Object.keys(props)],
  additionalProperties: false,
});

const JSON_SCHEMA = {
  type: "object",
  properties: {
    reply: str,
    actions: {
      type: "array",
      maxItems: ASSISTANT.maxActions,
      items: {
        anyOf: [
          variant("food", { text: str, day: nullable("string"), at: str }),
          variant("weigh_in", { kg: num }),
          variant("sleep", { bedTime: str, wakeTime: str }),
          variant("steps", { steps: int }),
          variant("measure", {
            entries: {
              type: "array",
              items: {
                type: "object",
                properties: { site: { type: "string", enum: [...SITES] }, cm: num },
                required: ["site", "cm"],
                additionalProperties: false,
              },
            },
          }),
          variant("sport", {
            kind: { type: "string", enum: ["football", "badminton", "run", "other"] },
            durationMin: int,
            effort: nullable("integer"),
            day: nullable("string"),
            endedAt: nullable("string"),
          }),
          variant("day_flag", {
            kind: { type: ["string", "null"], enum: ["sick", "travel", "other", null] },
            day: str,
          }),
          variant("set", {
            exerciseId: str,
            loadKg: nullable("number"),
            reps: int,
            repsLeft: nullable("integer"),
          }),
          variant("start_session"),
        ],
      },
    },
  },
  required: ["reply", "actions"],
  additionalProperties: false,
};

// ---------------------------------------------------------------- checking the reply

// Loose on purpose: each action is checked one by one below.
const replyShape = z.object({ reply: z.string(), actions: z.array(z.unknown()).default([]) });

// What the AI sends per type, before the bounds of the endpoint it maps to.
const raw = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("food"),
    text: z.string(),
    day: z.string().nullish(),
    at: z.string(),
  }),
  z.object({ type: z.literal("weigh_in"), kg: z.number() }),
  z.object({ type: z.literal("sleep"), bedTime: z.string(), wakeTime: z.string() }),
  z.object({ type: z.literal("steps"), steps: z.number() }),
  z.object({
    type: z.literal("measure"),
    entries: z.array(z.object({ site: z.string(), cm: z.number() })).min(1),
  }),
  z.object({
    type: z.literal("sport"),
    kind: z.string(),
    durationMin: z.number(),
    effort: z.number().nullish(),
    day: z.string().nullish(),
    endedAt: z.string().nullish(),
  }),
  z.object({
    type: z.literal("day_flag"),
    kind: z.string().nullable(),
    day: z.string().optional(),
  }),
  z.object({
    type: z.literal("set"),
    exerciseId: z.string(),
    loadKg: z.number().nullable(),
    reps: z.number(),
    repsLeft: z.number().nullish(),
  }),
  z.object({ type: z.literal("start_session") }),
]);
type Raw = z.infer<typeof raw>;

type Checked =
  /** also: sites of a measure left out, for the reply. */
  | { ok: Exclude<AssistantAction, { type: "food" }>; also?: string[] }
  | { food: { text: string; day: string; at: string } }
  | { drop: string };

const firstIssue = (r: { error?: z.ZodError }) => r.error?.issues[0]?.message ?? "";
const isSite = (s: string): s is Site => (SITES as readonly string[]).includes(s);

/** One action against the bounds of the endpoint or op it maps to; a reason when it fails. */
function checkAction(
  a: Raw,
  now: Date,
  session: AssistantSession | undefined,
  lang: AssistantLang,
): Checked {
  const today = localDate(now);
  const future = (day: string, hhmm: string) =>
    atTime(day, hhmm).getTime() > now.getTime() + FUTURE_SLACK_MS;
  /** A meal's or a match's day: today unless one was named, at most 6 days back as a day mark. */
  const dayOf = (day: string | null | undefined) =>
    day == null
      ? today
      : flagBody.shape.day.safeParse(day).success && flagDayOk(day, today)
        ? day
        : null;
  const drop = (vi: string, vars?: Vars) => ({ drop: say(lang, vi, vars) });
  /** The endpoint's own message, as its 422 would say it. */
  const issue = (r: { error?: z.ZodError }) => ({ drop: `${say(lang, firstIssue(r))}.` });
  switch (a.type) {
    case "food": {
      const text = foodParseBody.shape.text.safeParse(a.text);
      if (!text.success) return drop("Một bữa ăn không có tên món.");
      const day = dayOf(a.day);
      if (day === null) return drop(DAYS_BACK);
      if (!HHMM.test(a.at) || future(day, a.at))
        return drop("Giờ ăn {at} chưa tới hoặc sai dạng giờ.", { at: a.at });
      return { food: { text: text.data, day, at: a.at } };
    }
    case "weigh_in": {
      const r = weighInBody.safeParse({ kg: a.kg });
      return r.success ? { ok: { type: "weigh_in", kg: r.data.kg } } : issue(r);
    }
    case "sleep": {
      const r = sleepBody.safeParse({ bedTime: a.bedTime, wakeTime: a.wakeTime });
      return r.success ? { ok: { type: "sleep", ...r.data } } : issue(r);
    }
    case "steps": {
      const r = stepsBody.safeParse({ steps: a.steps });
      return r.success ? { ok: { type: "steps", steps: r.data.steps } } : issue(r);
    }
    case "measure": {
      const entries: Array<{ site: Site; cm: number }> = [];
      const drops: string[] = [];
      for (const e of a.entries) {
        if (!isSite(e.site)) {
          drops.push(
            say(lang, "Forge chỉ đo các vòng: {sites}.", {
              sites: SITES.map((x) => siteName(lang, x)).join(", "),
            }),
          );
          continue;
        }
        if (entries.some((x) => x.site === e.site)) continue;
        const r = measureEntry.safeParse({ site: e.site, readings: [e.cm] });
        if (r.success) entries.push({ site: e.site, cm: e.cm });
        else drops.push(rangeLine(lang, e.site));
      }
      // ponytail: a measure card with some sites kept says nothing of the dropped ones but the
      // reply's line; one action per card keeps the cards simple.
      return entries.length > 0
        ? { ok: { type: "measure", entries }, ...(drops.length > 0 && { also: drops }) }
        : { drop: drops.join(" ") };
    }
    case "sport": {
      const r = sportLogShape.pick({ kind: true, durationMin: true }).safeParse(a);
      if (!r.success) return drop("Buổi thể thao cần có môn và số phút từ 1 đến 600.");
      const effort = a.effort ?? null;
      if (effort !== null && !sportLogShape.shape.srpe.safeParse(effort).success)
        return drop("Mức nặng của buổi thể thao phải từ 1 đến 10.");
      const day = dayOf(a.day);
      if (day === null) return drop(DAYS_BACK);
      // "Just ended" only means now on today: a past day's match with no time ends that evening,
      // at 19:00 as "tối" does, and the card shows it. 600 minutes at most, so it starts that day
      // too (a match is dated by its start; this hour, after midnight, would date it a day early).
      const endedAt = a.endedAt ?? (day === today ? null : "19:00");
      if (endedAt !== null && (!HHMM.test(endedAt) || future(day, endedAt)))
        return drop("Giờ kết thúc buổi thể thao không được ở tương lai.");
      return { ok: { type: "sport", ...r.data, srpe: effort, day, endedAt } };
    }
    case "day_flag": {
      const r = flagBody.safeParse({ kind: a.kind, day: a.day ?? today });
      if (!r.success) return issue(r);
      const day = r.data.day ?? today;
      if (!flagDayOk(day, today)) return { drop: `${say(lang, FLAG_DAY_MESSAGE)}.` };
      return { ok: { type: "day_flag", kind: r.data.kind, day } };
    }
    case "set": {
      if (!session) return drop("Chưa có buổi đang tập nên chưa ghi được hiệp.");
      if (!session.exercises.some((e) => e.exerciseId === a.exerciseId))
        return drop("Bài này không có trong buổi đang tập.");
      const load = setLogShape.shape.loadKg.safeParse(a.loadKg);
      const reps = setLogShape.shape.reps.min(1).safeParse(a.reps);
      const rir = setLogShape.shape.rir.safeParse(a.repsLeft ?? null);
      if (!load.success || !reps.success || !rir.success)
        return drop("Số ký hoặc số lần của hiệp chưa đúng.");
      return {
        ok: {
          type: "set",
          exerciseId: a.exerciseId,
          loadKg: load.data,
          reps: reps.data,
          rir: rir.data,
        },
      };
    }
    case "start_session":
      return session ? { drop: "" } : { ok: { type: "start_session" } };
  }
}

/** The food parse's answer as lines to log: store dishes as the store has them, estimates as custom lines. */
function linesOf(parse: FoodParse): RecentFood[] {
  const store = parse.items.flatMap((p): RecentFood[] => {
    const food = foodById(p.foodId);
    return food
      ? [
          {
            foodId: food.id,
            name: food.nameVi,
            size: p.size,
            quantity: p.quantity,
            ...nutrientsFor(food, p.size, p.quantity),
            estimate: !food.verified,
          },
        ]
      : [];
  });
  const guesses = (parse.estimates ?? []).map(
    (e): RecentFood => ({
      foodId: null,
      name: e.name.charAt(0).toLocaleUpperCase("vi") + e.name.slice(1),
      size: null,
      quantity: 1,
      kcal: e.kcal,
      proteinG: e.proteinG,
      fatG: e.fatG,
      carbG: e.carbG,
      estimate: true,
    }),
  );
  return [...store, ...guesses];
}

/** Rejects with AiUnavailableError after `ms`, even if the gateway ignores its own timeout. */
function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AiUnavailableError("assistant: out of time")), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/** The reply as JSON of the right shape whose text uses no word the owner cannot read; else null. */
function parseReply(reply: string): z.infer<typeof replyShape> | null {
  try {
    // Gemini sometimes wraps the object in a code fence despite the instruction.
    const json: unknown = JSON.parse(reply.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
    const parsed = replyShape.safeParse(json);
    return parsed.success && !JARGON_PATTERN.test(parsed.data.reply) ? parsed.data : null;
  } catch {
    return null;
  }
}

const REPAIR = `Câu trả lời trên chưa dùng được. Hãy trả lại đúng một object JSON {"reply": "...", "actions": [...]} theo schema, không thêm chữ nào khác, và reply không dùng các từ: ${JARGON.join(", ")}.`;
/** The repair turn; in English it repeats the language, or the retry may drift back to Vietnamese. */
const repair = (lang: AssistantLang): ChatMessage => ({
  role: "user",
  content: lang === "en" ? `${REPAIR} Write \`reply\` in English.` : REPAIR,
});

/** The number, unless a food unit follows ("cân 200g thịt" weighs out meat), then kg or a break. */
const KG = String.raw`(\d{2,3}(?:[.,]\d{1,2})?)(?!\s*(?:g|gr|gam|grams?|kcal|cal|calo|ml)(?![\p{L}\d]))\s*(?:kg|k[ýy]|k[íi]|$|\s)`;
/**
 * The weight in a sentence: "cân 55,4", "can nang 55.4 kg", "weighed 55.4 kg". Unaccented "can"
 * is Vietnamese typing, so only the Vietnamese chat reads it; in English it is the verb.
 */
const WEIGHT: Record<AssistantLang, RegExp> = {
  vi: new RegExp(
    String.raw`\b(?:c[aâ]n(?:\s*n[aặ]ng)?|weigh(?:t|ed)?)\s*(?:(?:l[aà]|is)\s*)?${KG}`,
    "iu",
  ),
  en: new RegExp(
    String.raw`\b(?:weigh(?:t|s|ed)?|cân(?:\s*nặng)?)\b\s*(?:(?:is|was)\s*)?${KG}`,
    "iu",
  ),
};

/**
 * Without AI (the router down, out of quota, out of time): the plainest reading of the last
 * message — a weight, else the dishes the store search finds — marked for checking. Anything
 * else waits for AI. A ponytail: two patterns cover what is typed most; the AI covers the rest.
 */
async function withoutAi(
  deps: Pick<AppDeps, "db" | "ai" | "now">,
  userId: string,
  text: string,
  now: Date,
  session: AssistantSession | undefined,
  lang: AssistantLang,
): Promise<AssistantReply> {
  const note = say(lang, WITHOUT_AI);
  const kg = WEIGHT[lang].exec(text)?.[1];
  if (kg) {
    const c = checkAction(
      { type: "weigh_in", kg: Number(kg.replace(",", ".")) } as Raw,
      now,
      session,
      lang,
    );
    if ("ok" in c) return { reply: note, actions: [c.ok] };
    // A weight out of range is still a weight: never read it as a dish ("cân" ~ "canh").
    const why = "drop" in c && c.drop ? c.drop : say(lang, AI_FAILED);
    return { reply: say(lang, "Mình chưa ghi được: {why}", { why }), actions: [] };
  }
  const parse = await parseFood(deps, userId, text.slice(0, 200), { budgetMs: 0 });
  const lines = linesOf(parse);
  if (lines.length === 0) return { reply: say(lang, AI_FAILED), actions: [] };
  // Now, or yesterday when it is named ("tối qua"), at its meal's hour as the AI is told. ponytail:
  // a time said ("lúc 20h") or an older day is not read; the card shows the day and time used.
  const said = normalizeVi(text);
  const today = localDate(now);
  const yesterday = /\b(?:hom|sang|trua|chieu|toi|dem) qua\b/.test(said);
  const meal = MEAL_HOURS.find(([word]) => new RegExp(`\\b${word}\\b`).test(said))?.[1];
  return {
    reply: note,
    actions: [
      {
        type: "food",
        text,
        day: yesterday ? addDays(today, -1) : today,
        at: (yesterday && meal) || VN_TIME.format(now),
        lines,
        guessed: true,
      },
    ],
  };
}

/**
 * One chat turn. Never throws for the AI: down, late or still broken after one repair gives the
 * plain failure message and no action. Food actions are resolved through the food parse within
 * the same time budget.
 */
export async function askAssistant(
  deps: Pick<AppDeps, "db" | "ai" | "now">,
  userId: string,
  turns: AssistantTurn[],
  session: AssistantSession | undefined,
  opts: { budgetMs?: number; lang?: AssistantLang } = {},
): Promise<AssistantReply> {
  const lang = opts.lang ?? "vi";
  const started = Date.now();
  const budget = opts.budgetMs ?? ASSISTANT.budgetMs;
  const deadline = started + budget;
  const chatDeadline = started + Math.min(ASSISTANT.chatMs, budget);
  const now = deps.now();
  const context = await contextOf(deps.db, userId, now, session);
  let messages: ChatMessage[] = [
    {
      role: "system",
      content: `${RULES}${lang === "en" ? `\n\n${IN_ENGLISH}` : ""}\n\nDữ liệu:\n${context}`,
    },
    ...turns.map((t): ChatMessage => ({ role: t.role, content: t.text })),
  ];
  let answer: z.infer<typeof replyShape> | null = null;
  for (let round = 0; round <= ASSISTANT.maxRepairs && !answer; round++) {
    const left = chatDeadline - Date.now();
    if (left <= 0) break;
    let reply: string;
    try {
      reply = await withDeadline(
        deps.ai.chat("assistant", messages, {
          jsonSchema: JSON_SCHEMA,
          maxTokens: ASSISTANT.maxTokens,
          timeoutMs: left,
        }),
        left,
      );
    } catch (err) {
      // AI resting (Mac asleep, router down, out of time) is expected; anything else is a bug.
      if (!(err instanceof AiUnavailableError)) console.error("assistant failed", err);
      return withoutAi(deps, userId, turns.at(-1)?.text ?? "", now, session, lang);
    }
    answer = parseReply(reply);
    if (!answer) messages = [...messages, { role: "assistant", content: reply }, repair(lang)];
  }
  if (!answer) return withoutAi(deps, userId, turns.at(-1)?.text ?? "", now, session, lang);

  const drops: string[] = [];
  const checked: Checked[] = [];
  for (const item of answer.actions.slice(0, ASSISTANT.maxActions)) {
    const a = raw.safeParse(item);
    const c: Checked = a.success
      ? checkAction(a.data, now, session, lang)
      : { drop: say(lang, "Có một đề xuất mình không đọc được.") };
    checked.push(c);
    if ("drop" in c && c.drop) drops.push(c.drop);
    if ("ok" in c && c.also) drops.push(...c.also);
  }
  // A set without a session: offer the way to start one, once.
  if (
    !session &&
    answer.actions.some((a) => (a as { type?: unknown } | null)?.type === "set") &&
    !checked.some((c) => "ok" in c && c.ok.type === "start_session")
  )
    checked.push({ ok: { type: "start_session" } });

  // Food in parallel, each with whatever is left of the turn (none left: the on-device search).
  const actions = await Promise.all(
    checked.map(async (c): Promise<AssistantAction | null> => {
      if ("ok" in c) return c.ok;
      if (!("food" in c)) return null;
      const parse = await parseFood(deps, userId, c.food.text, {
        budgetMs: Math.max(0, deadline - Date.now()),
      });
      const lines = linesOf(parse);
      if (lines.length === 0) {
        drops.push(
          say(lang, "Không tìm thấy món nào trong “{text}”, ghi bằng nút + nhé.", {
            text: c.food.text,
          }),
        );
        return null;
      }
      return { type: "food", ...c.food, lines, guessed: parse.source === "search" };
    }),
  );
  const kept = actions.filter((a): a is AssistantAction => a !== null);
  // Proposed but none usable: the model's words ("Đã ghi.") would claim what nothing did.
  const why = [...new Set(drops)].join(" ");
  if (answer.actions.length > 0 && kept.length === 0 && drops.length > 0)
    return { reply: say(lang, "Mình chưa ghi được: {why}", { why }), actions: [] };
  let reply = answer.reply.normalize("NFC").trim().slice(0, ASSISTANT.maxReplyChars);
  if (!reply) reply = say(lang, kept.length > 0 ? "Bấm Áp dụng để lưu." : NOT_UNDERSTOOD);
  if (drops.length > 0) reply += `\n\n${say(lang, "Phần chưa ghi được: {why}", { why })}`;
  return { reply, actions: kept };
}
