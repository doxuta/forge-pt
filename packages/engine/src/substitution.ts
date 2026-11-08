import type { Exercise, Goal, Joint, MovementPattern, Muscle } from "./domain.ts";

export interface SubstitutionContext {
  equipment: ReadonlySet<string>;
  painFlags: ReadonlySet<Muscle>;
  /** Keyed by exerciseId: lifts ruled out by a painful joint; absent = none. */
  painJoints?: ReadonlyMap<string, Joint>;
  // Part of the contract for later goal-aware ranking; the current score does not use it.
  goal: Goal;
}

export interface Substitute {
  exerciseId: string;
  score: number;
  reasonVi: string;
}

function jaccard(a: readonly Muscle[], b: readonly Muscle[]): number {
  const sa = new Set(a);
  const sb = new Set(b);
  let both = 0;
  for (const m of sa) if (sb.has(m)) both++;
  const union = sa.size + sb.size - both;
  return union === 0 ? 0 : both / union;
}

/** A drill of the lower-body plyo block (spec §4.10: upper-body drills never go in it). */
export const isLowerPlyo = (e: Exercise | undefined): boolean =>
  e?.blockRole === "jump" || e?.blockRole === "prep";

const CATCH_ALL_PATTERNS: readonly MovementPattern[] = ["isolation", "core"];

// Ranks swap candidates for `target`, best first. Ties go to the lower defaultRank, then id.
export function rankSubstitutes(
  target: Exercise,
  catalog: readonly Exercise[],
  ctx: SubstitutionContext,
  limit = 3,
): Substitute[] {
  const ranked: Array<Substitute & { rank: number }> = [];
  for (const c of catalog) {
    if (c.id === target.id) continue;
    if (!c.equipment.every((q) => ctx.equipment.has(q))) continue;
    if (c.primary.some((m) => ctx.painFlags.has(m)) || ctx.painJoints?.has(c.id)) continue;
    // Plyometrics only swap with plyometrics, never with loaded lifts.
    if ((c.pattern === "plyometric") !== (target.pattern === "plyometric")) continue;
    // ... and a lower-body drill with a lower-body one: no chest pass for a box jump (spec §4.10).
    if (isLowerPlyo(c) !== isLowerPlyo(target)) continue;
    const samePattern = c.pattern === target.pattern;
    const primary = jaccard(c.primary, target.primary);
    // "isolation" and "core" are catch-alls (a leg extension and a chest fly are both isolation),
    // so for them only a shared primary muscle makes a substitute. The plyo block trains jumping,
    // not one muscle, so any jump still swaps for any jump, and any core lift for any core lift
    // (a carry's primary is the grip, spec §4.2).
    const catchAll =
      CATCH_ALL_PATTERNS.includes(target.pattern) && !(samePattern && target.pattern === "core");
    if ((!samePattern || catchAll) && primary === 0) continue;

    const score =
      (samePattern ? 3 : 0) +
      3 * primary +
      jaccard(c.secondary, target.secondary) +
      (c.longLengthBias ? 1 : 0) +
      (c.skill === target.skill ? 1 : 0) -
      (c.riskClass === "A" && target.riskClass !== "A" ? 2 : 0);

    const reasonVi =
      samePattern && primary >= 0.5
        ? "Cùng kiểu chuyển động, cùng nhóm cơ chính"
        : primary >= 0.5
          ? "Cùng nhóm cơ chính"
          : "Bài thay thế gần nhất";
    ranked.push({ exerciseId: c.id, score, reasonVi, rank: c.defaultRank });
  }
  ranked.sort(
    (a, b) => b.score - a.score || a.rank - b.rank || a.exerciseId.localeCompare(b.exerciseId),
  );
  return ranked.slice(0, limit).map(({ exerciseId, score, reasonVi }) => ({
    exerciseId,
    score,
    reasonVi,
  }));
}
