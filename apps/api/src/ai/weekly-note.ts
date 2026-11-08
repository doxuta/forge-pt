import { createHash } from "node:crypto";
import {
  type Db,
  energyTargets,
  profiles,
  programs,
  sessions,
  users,
  weeklyNotes,
} from "@forge/db";
import {
  addDays,
  JARGON,
  judgeNote,
  localMidnight,
  NOTE,
  type NoteFacts,
  noteFacts,
  TEMPLATES,
  weekStartLocal,
} from "@forge/engine";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { AppDeps } from "../app.ts";
import { loadTargets } from "../nutrition/targets.ts";
import type { ChatMessage } from "./gateway.ts";

/**
 * The facts of this week's note; null before the first weekly check-in row (the first week has
 * only the start row). Loads targets first, like opening the app, so a Monday tick writes the row.
 */
export async function currentFacts(db: Db, userId: string, now: Date): Promise<NoteFacts | null> {
  const t = await loadTargets(db, userId, now);
  const m = weekStartLocal(now);
  const [[row], [profile], [program], done] = await Promise.all([
    // The newest weekly row of this week, undone or not: its inputs froze the weight on Monday.
    db
      .select({ inputs: energyTargets.inputs })
      .from(energyTargets)
      .where(
        and(
          eq(energyTargets.userId, userId),
          eq(energyTargets.kind, "weekly"),
          eq(energyTargets.weekStart, m),
        ),
      )
      .orderBy(desc(energyTargets.id))
      .limit(1),
    db
      .select({ goal: profiles.goal, daysPerWeek: profiles.daysPerWeek })
      .from(profiles)
      .where(eq(profiles.userId, userId)),
    db
      .select({ templateKey: programs.templateKey })
      .from(programs)
      .where(and(eq(programs.userId, userId), eq(programs.active, true)))
      .orderBy(desc(programs.startedAt))
      .limit(1),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          eq(sessions.status, "done"),
          gte(sessions.startedAt, localMidnight(addDays(m, -7))),
          lt(sessions.startedAt, localMidnight(m)),
        ),
      ),
  ]);
  if (!row || !profile) return null;
  // Same target as /api/stats: one slot per training day, one rest slot of slack per week.
  const days = program ? TEMPLATES[program.templateKey].slots.length : profile.daysPerWeek;
  const slope = row.inputs.slopeKgPerWeek;
  // noteFacts fixes the key order, which the hash depends on.
  return noteFacts(t, {
    goal: profile.goal,
    weekKg: Number(row.inputs.weightKg),
    slopeKgPerWeek: slope === undefined ? null : Number(slope),
    sessionsDone: done[0]?.n ?? 0,
    sessionsTarget: Math.max(1, days - 1),
  });
}

export const factsHash = (f: NoteFacts): string =>
  createHash("sha256").update(JSON.stringify(f)).digest("hex");

const SYSTEM = [
  "Bạn viết nhận xét tuần cho app tập gym Forge. Viết 2–3 câu tiếng Việt, giọng tích cực, như nói với một người bạn: câu ngắn, mỗi câu một ý, giải thích các con số trong dữ liệu. Chỉ trả về đoạn văn đó: không JSON, không Markdown, không câu dẫn kiểu “Đây là nhận xét”.",
  "Chỉ dùng đúng các con số có trong dữ liệu, không thêm số mới, không đổi đơn vị. Viết mọi con số bằng chữ số, đúng như trong dữ liệu.",
  "Không trách, không nói về buổi lỡ hay số buổi còn thiếu. Không đề xuất thay đổi chỉ tiêu hay bài tập, không khuyên y tế, không nhắc thuốc hay chất cấm. Không chào, không dùng tên người dùng.",
  `Không dùng các từ khó hiểu sau: ${JARGON.join(", ")}. Nói "cân nặng trung bình" thay cho cách gọi chuyên môn, "lượng calo giữ cân" cho maintenanceKcal.`,
  "`status` nghĩa là: calibrating = Forge đang làm quen với cơ thể, chưa chỉnh calo; few_weighins = tuần qua có ít lần cân Forge dùng được (không tính ngày khác thường hay số khác xa chưa xác nhận); too_little_data = chưa đủ số cân để chỉnh; adjusted = đã chỉnh chỉ tiêu; on_track = giữ chỉ tiêu; paused_screening = theo câu trả lời sức khỏe Forge không đặt chỉ tiêu calo (không có số calo nào là chỉ tiêu, không nói ăn ít đi); intake_off = tuần qua ăn lệch chỉ tiêu; recheck = cần xem lại cách ăn và cách cân.",
  "`intake`: less = ăn ít hơn, about = gần đúng, more = nhiều hơn. `goal`: gain = tăng cân, lose = giảm cân, recomp = tập như tăng cân nhưng ăn ở mức giữ cân (cân gần như đứng yên là đúng).",
].join(" ");

/** The AI sees the facts only: no name, no user id, no if-then plan text. */
export const noteMessages = (f: NoteFacts): ChatMessage[] => [
  { role: "system", content: SYSTEM },
  { role: "user", content: JSON.stringify(f) },
];

const sameHash = sql`${weeklyNotes.factsHash} = excluded.facts_hash`;

/**
 * Writes this week's note when it is due. The attempt is claimed in one upsert before the AI call:
 * new facts reset the row and call at once; the same facts retry only while there is no text,
 * fewer than NOTE.maxAttempts calls were made and the last one is NOTE.retryMinutes old.
 */
export async function generateNote(
  deps: Pick<AppDeps, "db" | "ai" | "now">,
  userId: string,
): Promise<"stored" | "skipped" | "failed"> {
  const { db, ai } = deps;
  const now = deps.now();
  try {
    const [user] = await db
      .select({ aiEnabled: users.aiEnabled })
      .from(users)
      .where(eq(users.id, userId));
    if (!user?.aiEnabled) return "skipped";
    const facts = await currentFacts(db, userId, now);
    if (!facts) return "skipped";
    const hash = factsHash(facts);
    const weekStart = weekStartLocal(now);
    const due = new Date(now.getTime() - NOTE.retryMinutes * 60_000).toISOString();
    const claimed = await db
      .insert(weeklyNotes)
      .values({
        userId,
        weekStart,
        factsHash: hash,
        text: null,
        attempts: 1,
        lastAttemptAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [weeklyNotes.userId, weeklyNotes.weekStart],
        set: {
          factsHash: sql`excluded.facts_hash`,
          text: sql`case when ${sameHash} then ${weeklyNotes.text} end`,
          attempts: sql`case when ${sameHash} then ${weeklyNotes.attempts} + 1 else 1 end`,
          lastAttemptAt: now,
          updatedAt: now,
        },
        setWhere: sql`${weeklyNotes.factsHash} <> excluded.facts_hash or (${weeklyNotes.text} is null and ${weeklyNotes.attempts} < ${NOTE.maxAttempts} and ${weeklyNotes.lastAttemptAt} <= ${due}::timestamptz)`,
      })
      .returning({ attempts: weeklyNotes.attempts });
    if (claimed.length === 0) return "skipped";

    const reply = await ai.chat("weekly_note", noteMessages(facts), { maxTokens: NOTE.maxTokens });
    const judged = judgeNote(reply, facts);
    if ("rejectedBy" in judged) {
      console.error(`weekly note: reply rejected by the ${judged.rejectedBy} guard`);
      return "failed";
    }
    const text = judged.note;
    // Stored only while the facts are still the ones this call was claimed for.
    const stored = await db
      .update(weeklyNotes)
      .set({ text, updatedAt: now })
      .where(
        and(
          eq(weeklyNotes.userId, userId),
          eq(weeklyNotes.weekStart, weekStart),
          eq(weeklyNotes.factsHash, hash),
        ),
      )
      .returning({ userId: weeklyNotes.userId });
    return stored.length > 0 ? "stored" : "skipped";
  } catch (err) {
    console.error("weekly note failed", err);
    return "failed";
  }
}
