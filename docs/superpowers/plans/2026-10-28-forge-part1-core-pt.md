# Forge Phần 1 — PT cốt lõi: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chủ dự án làm onboarding, nhận giáo án 4 hoặc 5 buổi mỗi tuần, mở "Buổi tiếp theo" và tập trên iPhone kể cả khi mất mạng. App tự chỉnh tạ theo RIR và tự tăng tải buổi sau. Người dùng đổi bài được khi máy bận, báo đau, dừng khẩn cấp, ghi đá bóng hoặc cầu lông, và xem "Vì sao?" kèm nguồn.

**Architecture:** Mọi quy tắc tập nằm trong `packages/engine`: hàm thuần, có unit test, chạy được cả trên server (dựng buổi) lẫn trên iPhone (chỉnh tạ giữa các hiệp khi offline). Danh mục bài tập và thẻ bằng chứng nằm trong `packages/content`, là dữ liệu có version trong repo, không để trong DB. Postgres chỉ lưu dữ liệu của người dùng. Web ghi mọi thao tác vào một outbox trong IndexedDB (Dexie), rồi đẩy lên `POST /api/sync`; endpoint này idempotent theo UUID do client sinh.

**Tech Stack:** Như Phần 0, thêm Dexie, fake-indexeddb (cho test), `@testing-library/react`.

**Spec:** `docs/superpowers/specs/2026-10-28-forge-design.md` (các mục 4, 7.1–7.4, 7.8, 8.2, 8.7, 14). Nghiên cứu: `docs/research/02-thuat-toan-dua-tren-bang-chung.md` và `docs/research/raw/training-science.md`.

**Yêu cầu trước:** Phần 0 đã xong: auth, Docker, Funnel, `remainingSec` ở Task 13 của Phần 0, và kết quả bài thử gym trong `docs/ops/gym-test.md`.

## Global Constraints

- Ràng buộc chung giống Phần 0 (Node, pnpm, import có đuôi `.ts`, câu chữ tiếng Việt, màu, quy ước commit).
- Engine không đọc đồng hồ hệ thống và không dùng số ngẫu nhiên: mọi hàm nhận `now: Date` qua tham số. Ngày, tuần và cửa sổ 24 giờ đều tính theo giờ `Asia/Ho_Chi_Minh`. Tuần bắt đầu từ thứ Hai.
- Phần 1 chỉ hỗ trợ 4 hoặc 5 buổi mỗi tuần (mẫu `ul4`, `ulppl5`). Mẫu 2, 3 và 6 buổi để sang Phần 5.
- Khối lượng mỗi tuần tính bằng set phân số: cơ chính 1.0, cơ phụ 0.5. Không tính set khởi động, không tính set có RIR ≥ 5.
- Dải khối lượng (set phân số trên mỗi nhóm cơ mỗi tuần):
  - Người mới 6–10, trung cấp 10–16, nâng cao 12–20.
  - Nhóm cơ ưu tiên +4. Trần mềm 25, trần cứng 30.
  - Tối đa 10 set mỗi nhóm cơ trong một buổi.
- Số lần và RIR:
  - Bài đa khớp: 6–10 lần, RIR mục tiêu 2.
  - Bài đơn khớp: 10–20 lần, RIR mục tiêu 1. Riêng bắp chân và vai giữa: 12–25 lần.
  - RIR tối thiểu theo loại bài: A ≥ 2, B ≥ 1, C ≥ 0.
- Nghỉ: bài đa khớp 150 giây, bài đơn khớp 90 giây, plyometrics 90 giây.
- AI không chọn bài tập và không tính số nào trong phần này.
- Đầu vào số kg phải nhận cả dấu thập phân "," lẫn ".".

## Review Focus

1. **Mất mạng giữa buổi tập, rồi app bị tắt hẳn hoặc iPhone khởi động lại:** kỳ vọng không mất hiệp nào, và khi có mạng mỗi hiệp chỉ lên server đúng một lần. Test nằm ở Task 14 (server idempotent) và Task 15 (outbox bền, không gửi trùng).
2. **Bàn phím iPhone tiếng Việt gõ "62,5":** kỳ vọng hiểu là 62.5 kg, rồi làm tròn theo bước tạ của từng máy. Test nằm ở Task 1 và Task 18.
3. **Người mới tinh, chưa có lịch sử và không khai mức tạ:** kỳ vọng app không tự bịa ra mức tạ, mà hiện lời nhắc hiệu chỉnh. Test nằm ở Task 4, Task 8 và Task 13.
4. **Giờ Việt Nam và các mốc tính thời gian:** "24 giờ sau trận đá bóng" và "tuần này đã có mấy buổi plyometrics" phải tính đúng giờ +07, kể cả lúc qua nửa đêm UTC. Test nằm ở Task 1 và Task 9.
5. **Đổi bài:** bài thay thế chưa có lịch sử, đổi hai lần liên tiếp, hoặc không có bài nào thay được vì thiếu dụng cụ. Kỳ vọng: bài mới bắt đầu ở RIR 3 với lời nhắc hiệu chỉnh; khi không có bài thay thì báo rõ. Test nằm ở Task 6 và Task 18.

---

### Task 1: Engine: kiểu miền, hằng số, giờ Việt Nam, đơn vị kg

**Files:**
- Create: `packages/engine/src/domain.ts`, `packages/engine/src/constants.ts`, `packages/engine/src/time.ts`, `packages/engine/src/units.ts`
- Modify: `packages/engine/src/index.ts` (re-export)
- Test: `packages/engine/test/time.test.ts`, `packages/engine/test/units.test.ts`

**Interfaces:**
- Produces (`domain.ts`):
  - `type Goal = "gain" | "lose" | "recomp"`; `type Level = "novice" | "intermediate" | "advanced"`; `type RiskClass = "A" | "B" | "C"`
  - `type MovementPattern = "squat" | "hinge" | "lunge" | "horizontal_push" | "vertical_push" | "horizontal_pull" | "vertical_pull" | "isolation" | "core" | "plyometric"`
  - `type Muscle = "chest" | "lats" | "upper_back" | "front_delts" | "side_delts" | "rear_delts" | "biceps" | "triceps" | "forearms" | "quads" | "hamstrings" | "glutes" | "adductors" | "calves" | "abs" | "lower_back"`
  - `MAJOR_MUSCLES = ["chest","lats","upper_back","quads","hamstrings","glutes","side_delts"] as const`; `MINOR_MUSCLES = ["biceps","triceps","rear_delts","calves","abs"] as const`
  - `interface Exercise { id: string; nameVi: string; nameEn: string; pattern: MovementPattern; primary: Muscle[]; secondary: Muscle[]; equipment: string[]; riskClass: RiskClass; repRange: [number, number]; incrementKg: number; e1rmEligible: boolean; unilateral: boolean; longLengthBias: boolean; skill: 1 | 2 | 3; defaultRank: number; cuesVi: string[]; reviewed: boolean }`
  - `interface SetLog { id: string; sessionId: string; exerciseId: string; setIndex: number; loadKg: number | null; reps: number; rir: number | null; pain: number | null; isWarmup: boolean; completedAt: string }`
  - `interface PlannedSet { targetReps: [number, number]; targetRir: number | null; loadKg: number | null }`
  - `interface PlannedExercise { exerciseId: string; role: "plyo" | "main" | "secondary" | "accessory"; sets: PlannedSet[]; restSec: number; substitutes: string[]; reasons: Reason[] }`
  - `interface PlannedSession { templateKey: TemplateKey; slotKey: string; nameVi: string; exercises: PlannedExercise[]; estimatedMinutes: number; deload: boolean; reasons: Reason[] }`
  - `type TemplateKey = "ul4" | "ulppl5"`; `type Readiness = "green" | "amber" | "red"`
  - `ALL_RULE_IDS = ["calibration.first_set", "progression.double", "progression.reps_first", "progression.decrease", "autoreg.adjust", "volume.band", "time.boxed", "plyo.block", "plyo.skipped", "sport.no_heavy_lower", "deload.scheduled", "deload.reactive", "stall.detected", "break.return", "pain.light", "swap.ranked", "readiness.adjusted", "equipment.missing", "screening.see_doctor", "rir.target"] as const`; `type RuleId = (typeof ALL_RULE_IDS)[number]`
  - `interface Reason { ruleId: RuleId; params?: Record<string, string | number> }`
- Produces (`time.ts`, `units.ts`):
  - `weekStartLocal(at: Date): string`: trả về `YYYY-MM-DD` của thứ Hai theo giờ +07.
  - `hoursBetween(a: Date, b: Date): number`
  - `parseKg(input: string): number | null`
  - `roundToIncrement(kg: number, incrementKg: number, mode: "down" | "nearest"): number`
- Produces (`constants.ts`): đúng các con số trong Global Constraints, cùng với:
  - `DELOAD_EVERY_WEEKS = { novice: 8, intermediate: 6, advanced: 5 }`
  - `DELOAD = { setFactor: 0.6, rirDelta: 2, minRir: 3 }`
  - `AUTOREG = { step: 0.025, maxDelta: 4, maxReps: 12 }`
  - `STALL = { minGain: 0.01, minExposures: 3, minDays: 14, minAdherence: 0.8 }`
  - `SESSION_TIME = { warmupMin: 5, workSec: 40, transitionMin: 1 }`
  - `AFTER_SPORT_NO_HEAVY_LOWER_HOURS = 24`
  - `PLYO_MAX_PER_WEEK = 2`

- [ ] **Step 1: Viết test lỗi**
```ts
// packages/engine/test/time.test.ts
it("starts the week on Monday in Vietnam time", () => {
  expect(weekStartLocal(new Date("2026-10-25T17:30:00Z"))).toBe("2026-10-26"); // Mon 00:30 +07
  expect(weekStartLocal(new Date("2026-10-25T16:30:00Z"))).toBe("2026-10-19"); // Sun 23:30 +07
});
// packages/engine/test/units.test.ts
it("parses Vietnamese decimal commas and rejects junk", () => {
  expect(parseKg("62,5")).toBe(62.5);
  expect(parseKg(" 80 ")).toBe(80);
  expect(parseKg("62.5")).toBe(62.5);
  expect([parseKg("abc"), parseKg("-5"), parseKg("0"), parseKg("600")]).toEqual([null, null, null, null]);
});
it("rounds to the machine increment", () => {
  expect(roundToIncrement(92.6, 2.5, "down")).toBe(92.5);
  expect(roundToIncrement(84, 2.5, "nearest")).toBe(85);
  expect(roundToIncrement(31, 2, "down")).toBe(30);
});
```
- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/engine test` → Expected: FAIL.
- [ ] **Step 3: Viết code.** Tính giờ địa phương bằng `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" })`, không thêm thư viện ngày tháng. `parseKg` chỉ nhận `^\d{1,3}([.,]\d{1,2})?$` và giá trị nằm trong khoảng (0, 500].
- [ ] **Step 4: Chạy để thấy test qua.** Run: `pnpm --filter @forge/engine test` → Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): add training domain types, constants, vn time and kg parsing`

### Task 2: Content: dụng cụ, danh mục bài tập tiếng Việt, plyometrics

**Files:**
- Create: `packages/content/package.json`, `packages/content/src/index.ts`, `packages/content/src/equipment.ts`, `packages/content/src/schema.ts`, `packages/content/src/exercises.json`, `packages/content/src/exercises.ts`, `packages/content/scripts/import-free-exercise-db.ts`, `packages/content/LICENSES.md`
- Test: `packages/content/test/catalog.test.ts`

**Interfaces:**
- Consumes: `Exercise`, `MovementPattern`, `Muscle` (Task 1).
- Produces:
  - `EQUIPMENT: Array<{ id: string; nameVi: string }>`, gồm: `barbell` "Thanh đòn", `squat_rack` "Khung squat", `bench` "Ghế phẳng", `incline_bench` "Ghế dốc", `dumbbells` "Tạ đơn", `cable` "Máy cáp", `lat_pulldown` "Máy kéo xô", `seated_row` "Máy kéo cáp ngồi", `leg_press` "Máy đạp đùi", `leg_extension` "Máy đá đùi", `leg_curl` "Máy móc đùi", `smith` "Máy Smith", `pullup_bar` "Xà đơn", `dip_bars` "Xà kép", `chest_press` "Máy đẩy ngực", `shoulder_press` "Máy đẩy vai", `pec_deck` "Máy ép ngực", `hack_squat` "Máy hack squat", `calf_machine` "Máy bắp chân", `ez_bar` "Thanh EZ", `kettlebell` "Tạ ấm", `plyo_box` "Bục nhảy", `bodyweight` "Không cần dụng cụ".
  - `FULL_GYM: ReadonlySet<string>` gồm mọi id ở trên.
  - `EXERCISES: readonly Exercise[]`; `exerciseById(id: string): Exercise | undefined`; `exerciseSchema` (zod).
  - Các id bắt buộc phải có: `barbell-back-squat`, `barbell-bench-press`, `barbell-row`, `overhead-press`, `romanian-deadlift`, `lat-pulldown`, `dumbbell-bench-press`, `chest-press-machine`, `leg-press`, `seated-leg-curl`, `standing-calf-raise`, `dumbbell-lateral-raise`, `box-jump`, `broad-jump`, `pogo-hops`, `lateral-bound`, `squat-jump`.
- Nguồn dữ liệu:
  - Chỉ lấy các trường dạng sự kiện (cơ, dụng cụ, mức độ, cơ học) từ free-exercise-db (Unlicense), ghim theo commit. **Không lấy ảnh.**
  - Tên, `cuesVi` (2–5 gợi ý ngắn) và `nameVi` do người làm task tự viết bằng tiếng Việt. Mọi bài để `reviewed: false`.
  - Lõi khoảng 120 bài. Ghi nguồn và giấy phép vào `LICENSES.md`.

- [ ] **Step 1: Viết test lỗi**
```ts
// packages/content/test/catalog.test.ts
it("validates every exercise and keeps ids unique", () => {
  for (const e of EXERCISES) expect(exerciseSchema.safeParse(e).success).toBe(true);
  expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
});
it("only uses known equipment ids", () => {
  const known = new Set(EQUIPMENT.map((q) => q.id));
  for (const e of EXERCISES) for (const q of e.equipment) expect(known.has(q)).toBe(true);
});
it("offers at least 3 full-gym options for every pattern the templates use and 5 plyometrics", () => {
  for (const p of ["squat", "hinge", "lunge", "horizontal_push", "vertical_push", "horizontal_pull", "vertical_pull"] as const)
    expect(EXERCISES.filter((e) => e.pattern === p).length).toBeGreaterThanOrEqual(3);
  expect(EXERCISES.filter((e) => e.pattern === "plyometric").length).toBeGreaterThanOrEqual(5);
});
it("contains the required ids with Vietnamese names", () => {
  for (const id of REQUIRED_IDS) expect(exerciseById(id)?.nameVi).toBeTruthy();
});
```
- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/content test` → Expected: FAIL.
- [ ] **Step 3: Viết script import và dữ liệu.** Script tải `dist/exercises.json` của free-exercise-db ở một commit cố định, map tên cơ sang bảng cơ của Forge, gán `pattern`, `riskClass`, `repRange`, `incrementKg` và `defaultRank` theo bảng map đặt ngay trong script, rồi ghi ra `exercises.json`. Viết thêm các bài plyometrics bằng tay. Riêng bắp chân và vai giữa: `repRange` [12, 25].
- [ ] **Step 4: Chạy để thấy test qua.** Run: `pnpm --filter @forge/content test` → Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): add vietnamese exercise catalog and equipment list`

### Task 3: Engine: e1RM và chọn mức tạ

**Files:**
- Create: `packages/engine/src/e1rm.ts`
- Test: `packages/engine/test/e1rm.test.ts`

**Interfaces:**
- Consumes: `SetLog`, `roundToIncrement` (Task 1).
- Produces:
  - `estimateE1rm(loadKg: number, reps: number, rir: number, biasReps?: number): number | null`
    - Đặt r* = reps + rir + bias.
    - Nếu r* > 12: trả `null`.
    - Nếu r* ≤ 1: trả `loadKg`.
    - Còn lại: `loadKg × (1 + r*/30)`.
  - `sessionE1rm(sets: SetLog[]): number | null`
    - Lấy trung vị của các set không phải set khởi động, có RIR, và có r* ≤ 10.
    - Nếu không có set nào như vậy, lấy trung vị của các set có 10 < r* ≤ 12.
    - Vẫn không có thì trả `null`.
  - `declaredToE1rm(loadKg: number, reps: number): number | null`: giả định RIR 2.
  - `loadForTarget(e1rm: number, targetReps: number, targetRir: number, incrementKg: number): number`: tính `e1rm / (1 + (targetReps + targetRir)/30)`, làm tròn xuống theo `incrementKg`.

- [ ] **Step 1: Viết test lỗi**
```ts
it("estimates e1RM with Epley adjusted for RIR", () => {
  expect(estimateE1rm(100, 5, 2)).toBeCloseTo(123.33, 2);
  expect(estimateE1rm(100, 1, 0)).toBe(100);
  expect(estimateE1rm(60, 10, 3)).toBeNull();
});
it("picks working loads from e1RM, rounded down to the machine step", () => {
  expect(loadForTarget(106.67, 8, 2, 2.5)).toBe(80);
  expect(loadForTarget(123.33, 6, 2, 2.5)).toBe(95);
});
it("ignores warm-ups and high-rep sets for the session e1RM", () => {
  const s = (reps: number, rir: number | null, warm = false) => ({ id: "x", sessionId: "s", exerciseId: "b", setIndex: 0, loadKg: 80, reps, rir, pain: null, isWarmup: warm, completedAt: "2026-10-28T00:00:00Z" });
  expect(sessionE1rm([s(8, 2), s(8, 2), s(5, 0, true), s(15, 3)])).toBeCloseTo(106.67, 2);
});
```
- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/engine test -- e1rm` → Expected: FAIL.
- [ ] **Step 3: Viết code.** Trên dòng công thức, thêm comment `// ponytail: Epley inverse; upgrade to Nuzzo REPS~%1RM tables if loads feel off`.
- [ ] **Step 4: Chạy để thấy test qua.** Run như trên → Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): add rir-adjusted e1rm and load selection`

### Task 4: Engine: chỉnh tạ giữa các hiệp và double progression

**Files:**
- Create: `packages/engine/src/autoreg.ts`, `packages/engine/src/progression.ts`
- Test: `packages/engine/test/autoreg.test.ts`, `packages/engine/test/progression.test.ts`

**Interfaces:**
- Consumes: `estimateE1rm`, `declaredToE1rm`, `loadForTarget` (Task 3); `Exercise`, `Reason` (Task 1).
- Produces:
  - `targetRirFor(ex: Exercise): number`: bài đa khớp (pattern khác `isolation`, `core`, `plyometric`) là 2, còn lại là 1. Sau đó nâng lên mức sàn của loại bài nếu thấp hơn.
  - `adjustNextSetLoad(loadKg: number, targetRir: number, actualRir: number, reps: number, incrementKg: number): number`
    - Đặt Δ = actual − target.
    - reps > 12: giữ nguyên tạ.
    - |Δ| ≤ 1: giữ nguyên tạ.
    - Δ ≥ 2: nhân tạ với (1 + 0.025 × min(Δ, 4)).
    - Δ ≤ −2: nhân tạ với (1 − 0.025 × min(|Δ|, 4)).
    - Làm tròn theo kiểu `nearest`.
  - `interface LastPerformance { loadKg: number | null; repRange: [number, number]; targetRir: number; sets: SetLog[] }`
  - `nextPrescription(last: LastPerformance | null, ex: Exercise, declared: { loadKg: number; reps: number } | null): { loadKg: number | null; repRange: [number, number]; reason: Reason }`
    - Không có buổi trước, cũng không khai mức tạ: `loadKg = null`, reason `calibration.first_set`.
    - Không có buổi trước, có khai mức tạ: `loadForTarget(declaredToE1rm(...), ex.repRange[0], targetRirFor(ex), ex.incrementKg)`.
    - Mọi set làm việc đạt ≥ đầu trên của dải lần, với RIR ≥ mục tiêu:
      - Nếu `incrementKg / loadKg ≤ 0.10`: cộng thêm `incrementKg` (reason `progression.double`, params `{ from, to }`).
      - Nếu không: giữ nguyên tạ và tăng đầu trên của dải lần thêm 1, tối đa `ex.repRange[1] + 3` (reason `progression.reps_first`).
      - Khi đầu trên đã chạm `ex.repRange[1] + 3` mà vẫn đạt: cộng `incrementKg` và đưa dải lần về `ex.repRange`.
    - Quá nửa số set làm việc thấp hơn đầu dưới của dải lần: nhân tạ với 0.95, làm tròn xuống (reason `progression.decrease`).
    - Ưu tiên cao nhất: buổi trước có set nào đau từ 3 trở lên thì giữ nguyên tạ, không tăng (reason `pain.light`, params `{ pain }`). Mức đau từ 6 trở lên còn đi vào `painFlags` ở Task 13, nên bài đó sẽ bị đổi.
    - Các trường hợp còn lại: giữ nguyên.

- [ ] **Step 1: Viết test lỗi**
```ts
it("adjusts the next set by 2.5% per RIR of deviation", () => {
  expect(adjustNextSetLoad(80, 2, 4, 8, 2.5)).toBe(85);
  expect(adjustNextSetLoad(80, 2, 0, 8, 2.5)).toBe(75);
  expect(adjustNextSetLoad(80, 2, 3, 8, 2.5)).toBe(80);
  expect(adjustNextSetLoad(40, 2, 6, 15, 1)).toBe(40);
  expect(adjustNextSetLoad(100, 1, 7, 6, 2.5)).toBe(110);
});
it("adds the smallest step when every set hits the top of the range", () => {
  const r = nextPrescription(last(80, [10, 10, 10], 2), bench, null);
  expect(r).toMatchObject({ loadKg: 82.5, repRange: [6, 10], reason: { ruleId: "progression.double" } });
});
it("keeps the load when the range was not completed", () => {
  expect(nextPrescription(last(80, [10, 9, 8], 2), bench, null).loadKg).toBe(80);
});
it("progresses reps first when the next step is over 10%", () => {
  const r = nextPrescription(last(8, [25, 25, 25], 1, [12, 25]), lateralRaise /* incrementKg 2 */, null);
  expect(r).toMatchObject({ loadKg: 8, repRange: [12, 26], reason: { ruleId: "progression.reps_first" } });
});
it("backs off 5% when most sets fall below the range", () => {
  expect(nextPrescription(last(80, [5, 5, 4], 2), bench, null)).toMatchObject({ loadKg: 75, reason: { ruleId: "progression.decrease" } });
});
it("holds the load when the last session hurt (pain 3-5)", () => {
  expect(nextPrescription(last(80, [10, 10, 10], 2, [6, 10], 4), bench, null)).toMatchObject({ loadKg: 80, reason: { ruleId: "pain.light" } });
});
it("never invents a load for a brand-new lifter", () => {
  expect(nextPrescription(null, bench, null)).toMatchObject({ loadKg: null, reason: { ruleId: "calibration.first_set" } });
  expect(nextPrescription(null, bench, { loadKg: 80, reps: 8 }).loadKg).toBe(82.5); // e1RM 106.67 → 6 reps @2 → 84.2 → down to 82.5
});
```
Helper `last(load, repsPerSet, rir, range = [6, 10], pain = null)` sinh `LastPerformance` từ các set làm việc. `bench` và `lateralRaise` lấy từ `@forge/content`.
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua (`pnpm --filter @forge/engine test`).
- [ ] **Step 5: Commit** `feat(engine): add intra-session autoregulation and double progression`

### Task 5: Engine: khối lượng tuần theo set phân số

**Files:**
- Create: `packages/engine/src/volume.ts`
- Test: `packages/engine/test/volume.test.ts`

**Interfaces:**
- Consumes: `SetLog`, `PlannedSession`, `Exercise`, `Muscle`, hằng số dải khối lượng (Task 1).
- Produces:
  - `fractionalSetsFromLogs(sets: SetLog[], byId: (id: string) => Exercise | undefined, from: Date, to: Date): Partial<Record<Muscle, number>>`
  - `fractionalSetsFromPlans(plans: PlannedSession[], byId: (id: string) => Exercise | undefined): Partial<Record<Muscle, number>>`: không tính bài plyometrics.
  - `volumeBand(level: Level, kind: "major" | "minor"): { min: number; max: number }`: nhóm cơ lớn lấy đúng dải của level; nhóm cơ nhỏ lấy `{ min: 6, max: <max của level> }`.

- [ ] **Step 1: Viết test lỗi**
```ts
it("counts primary as 1 and secondary as 0.5, skipping warm-ups, junk and out-of-window sets", () => {
  const sets = [log("barbell-bench-press", 2), log("barbell-bench-press", 2), log("barbell-bench-press", 2), log("barbell-bench-press", 2, true), log("barbell-bench-press", 5), log("barbell-bench-press", 2, false, "2026-10-01T00:00:00Z")];
  const v = fractionalSetsFromLogs(sets, exerciseById, new Date("2026-10-26T00:00:00Z"), new Date("2026-11-02T00:00:00Z"));
  expect(v.chest).toBe(3);
  expect(v.triceps).toBe(1.5);
});
it("gives minor muscles a floor of 6", () => {
  expect(volumeBand("intermediate", "major")).toEqual({ min: 10, max: 16 });
  expect(volumeBand("intermediate", "minor")).toEqual({ min: 6, max: 16 });
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add fractional weekly volume and bands`

### Task 6: Engine: xếp hạng bài thay thế

**Files:**
- Create: `packages/engine/src/substitution.ts`
- Test: `packages/engine/test/substitution.test.ts`

**Interfaces:**
- Produces: `rankSubstitutes(target: Exercise, catalog: readonly Exercise[], ctx: { equipment: ReadonlySet<string>; painFlags: ReadonlySet<Muscle>; goal: Goal }, limit = 3): Array<{ exerciseId: string; score: number; reasonVi: string }>`
- Lọc trước:
  - Bỏ chính bài đang thay.
  - Chỉ giữ bài có đủ dụng cụ.
  - Bỏ bài mà cơ chính dính `painFlags`.
- Chấm điểm:
  - +3 nếu cùng kiểu chuyển động.
  - +3 × Jaccard(cơ chính).
  - +1 × Jaccard(cơ phụ).
  - +1 nếu `longLengthBias`.
  - +1 nếu cùng `skill`.
  - −2 nếu bài thay là loại A mà bài gốc không phải loại A.
- Hòa điểm thì ưu tiên `defaultRank` nhỏ hơn.
- `reasonVi`:
  - "Cùng kiểu chuyển động, cùng nhóm cơ chính": cùng kiểu chuyển động và Jaccard(cơ chính) ≥ 0.5.
  - "Cùng nhóm cơ chính": chỉ có Jaccard(cơ chính) ≥ 0.5.
  - "Bài thay thế gần nhất": các trường hợp còn lại.

- [ ] **Step 1: Viết test lỗi**
```ts
it("prefers the dumbbell press for a barbell bench when dumbbells exist", () => {
  const r = rankSubstitutes(exerciseById("barbell-bench-press")!, EXERCISES, { equipment: FULL_GYM, painFlags: new Set(), goal: "recomp" });
  expect(r[0].reasonVi).toBe("Cùng kiểu chuyển động, cùng nhóm cơ chính");
  expect(r.map((x) => x.exerciseId)).toContain("dumbbell-bench-press");
});
it("falls back to the chest press machine in a machine-only gym", () => {
  const r = rankSubstitutes(exerciseById("barbell-bench-press")!, EXERCISES, { equipment: new Set(["chest_press", "pec_deck", "bodyweight"]), painFlags: new Set(), goal: "recomp" });
  expect(r[0].exerciseId).toBe("chest-press-machine");
});
it("never suggests the same exercise or a pain-flagged muscle and respects the limit", () => {
  const r = rankSubstitutes(exerciseById("barbell-bench-press")!, EXERCISES, { equipment: FULL_GYM, painFlags: new Set(["chest"]), goal: "recomp" }, 3);
  expect(r.length).toBeLessThanOrEqual(3);
  for (const x of r) { expect(x.exerciseId).not.toBe("barbell-bench-press"); expect(exerciseById(x.exerciseId)!.primary).not.toContain("chest"); }
});
it("returns an empty list when nothing fits the equipment", () => {
  expect(rankSubstitutes(exerciseById("leg-press")!, EXERCISES, { equipment: new Set(["pec_deck"]), painFlags: new Set(), goal: "recomp" })).toEqual([]);
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add exercise substitution ranking`

### Task 7: Engine: chững, deload, quay lại sau nghỉ dài, đèn đau

**Files:**
- Create: `packages/engine/src/fatigue.ts`
- Test: `packages/engine/test/fatigue.test.ts`

**Interfaces:**
- Produces:
  - `detectStall(points: Array<{ date: string; e1rm: number }>, adherence: number): boolean`
    - Sắp các điểm theo ngày. Cần ít nhất 4 điểm: 3 điểm gần nhất cộng ít nhất 1 điểm trước đó.
    - `best` = giá trị lớn nhất trong các điểm trước 3 điểm cuối. `recent` = trung vị của 3 điểm cuối.
    - Là chững khi đủ cả ba điều kiện: `recent < best × 1.01`; khoảng từ điểm đầu tiên tới điểm cuối ≥ 14 ngày; `adherence ≥ 0.8`.
  - `deloadDue(x: { weeksSinceDeload: number; level: Level; stalledMainLifts: number; jointPain: boolean; fatigue: boolean }): { due: boolean; reason: RuleId | null }`
    - Theo lịch: `weeksSinceDeload ≥ DELOAD_EVERY_WEEKS[level]` → reason `deload.scheduled`.
    - Phản ứng: `stalledMainLifts ≥ 2` và đang có (`jointPain` hoặc `fatigue`) → reason `deload.reactive`.
  - `applyDeload(s: PlannedSession): PlannedSession`
    - Số set nhân 0.6, làm tròn, tối thiểu 1.
    - RIR mục tiêu cộng 2, tối thiểu 3. Bài plyometrics giữ RIR `null`.
    - Giữ nguyên tạ. Đặt `deload: true`.
  - `breakAdjustment(daysSinceLast: number): { loadFactor: number; volumeFactor: number; rirDelta: number; weeks: number; restartNovice: boolean }`
    - < 14 ngày: không đổi.
    - ≥ 14 ngày: `{ 0.9, 1, +1, 1 tuần }`.
    - ≥ 28 ngày: `{ 0.8, 0.7, +1, 2 tuần }`.
    - ≥ 90 ngày: `restartNovice: true`.
  - `painLight(during: number, nextMorning: number | null, risingWeekly: boolean): "green" | "amber" | "red"`
    - 0–2: xanh.
    - 3–5: vàng, trừ khi sáng hôm sau đau hơn hoặc mức đau tăng dần qua các tuần, khi đó là đỏ.
    - Trên 5: đỏ.

- [ ] **Step 1: Viết test lỗi**
```ts
it("detects a stall only with enough exposures, days and adherence", () => {
  const flat = [{ date: "2026-10-01", e1rm: 100 }, { date: "2026-10-05", e1rm: 100 }, { date: "2026-10-09", e1rm: 100.5 }, { date: "2026-10-16", e1rm: 100.4 }];
  expect(detectStall(flat, 0.9)).toBe(true);
  expect(detectStall(flat, 0.7)).toBe(false);
  expect(detectStall([{ date: "2026-10-01", e1rm: 100 }, { date: "2026-10-05", e1rm: 101.5 }, { date: "2026-10-09", e1rm: 102 }, { date: "2026-10-16", e1rm: 103 }], 0.9)).toBe(false);
  expect(detectStall(flat.slice(0, 2), 0.9)).toBe(false);
});
it("schedules deloads by level and reacts to stalls with fatigue", () => {
  expect(deloadDue({ weeksSinceDeload: 6, level: "intermediate", stalledMainLifts: 0, jointPain: false, fatigue: false })).toEqual({ due: true, reason: "deload.scheduled" });
  expect(deloadDue({ weeksSinceDeload: 2, level: "intermediate", stalledMainLifts: 2, jointPain: true, fatigue: false })).toEqual({ due: true, reason: "deload.reactive" });
  expect(deloadDue({ weeksSinceDeload: 2, level: "intermediate", stalledMainLifts: 2, jointPain: false, fatigue: false }).due).toBe(false);
});
it("cuts sets by 40% and raises RIR by 2 during a deload", () => {
  const d = applyDeload(session([{ sets: 4, rir: 2 }, { sets: 3, rir: 1 }]));
  expect(d.exercises.map((e) => [e.sets.length, e.sets[0].targetRir])).toEqual([[2, 4], [2, 3]]);
});
it("eases back in after a break", () => {
  expect(breakAdjustment(13)).toMatchObject({ loadFactor: 1, volumeFactor: 1 });
  expect(breakAdjustment(14)).toMatchObject({ loadFactor: 0.9, volumeFactor: 1, rirDelta: 1, weeks: 1 });
  expect(breakAdjustment(28)).toMatchObject({ loadFactor: 0.8, volumeFactor: 0.7, weeks: 2 });
  expect(breakAdjustment(90).restartNovice).toBe(true);
});
it("applies the pain traffic light", () => {
  expect([painLight(1, null, false), painLight(4, 2, false), painLight(4, 5, false), painLight(6, null, false), painLight(3, 3, true)]).toEqual(["green", "amber", "red", "red", "red"]);
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add stall, deload, return-from-break and pain rules`

### Task 8: Engine: mẫu giáo án và dựng buổi tập

**Files:**
- Create: `packages/engine/src/templates.ts`, `packages/engine/src/builder.ts`
- Test: `packages/engine/test/builder.test.ts`

**Interfaces:**
- Consumes: Task 1 → 5; `rankSubstitutes` (Task 6); `applyDeload` và `breakAdjustment` (Task 7).
- Produces:
  - `TEMPLATES: Record<TemplateKey, { slots: SessionSlot[] }>` với `SessionSlot = { key: string; nameVi: string; lowerBody: boolean; items: Array<{ role: "main" | "secondary" | "accessory"; pattern?: MovementPattern; muscle?: Muscle; sets: Record<Level, number> }> }`
    - `ul4`: `upper_a` "Thân trên A", `lower_a` "Thân dưới A", `upper_b` "Thân trên B", `lower_b` "Thân dưới B".
    - `ulppl5`: `upper` "Thân trên", `lower` "Thân dưới", `push` "Đẩy", `pull` "Kéo", `legs` "Chân".
  - `templateForDays(days: 4 | 5): TemplateKey`
  - `interface BuildSessionInput { templateKey: TemplateKey; slotKey: string; level: Level; goal: Goal; minutesAvailable: number; equipment: ReadonlySet<string>; catalog: readonly Exercise[]; lastPerformance: ReadonlyMap<string, LastPerformance>; lastExerciseForItem: ReadonlyMap<string, string>; declaredLoads: ReadonlyMap<string, { loadKg: number; reps: number }>; painFlags: ReadonlySet<Muscle>; plyoSessionsThisWeek: number; hoursSinceLastSport: number | null; readiness: Readiness; deload: boolean; breakDays: number | null }`
    - Key của `lastExerciseForItem` có dạng `${slotKey}:${itemIndex}`.
  - `buildSession(input: BuildSessionInput): PlannedSession`
- Thuật toán (test không bắt buộc hết được, nên ghi ra đây):
  1. **Chọn bài cho từng mục.** Ưu tiên bài lần trước đã dùng ở đúng mục đó, nếu bài vẫn còn dụng cụ và không dính cờ đau. Nếu không, lấy bài có `defaultRank` nhỏ nhất trong số bài khớp `pattern` (hoặc `muscle` với mục isolation), có dụng cụ và không dính cờ đau. Không tìm được bài nào thì bỏ mục đó và gắn reason `equipment.missing`.
  2. **Số set** lấy theo `item.sets[level]`.
     - `readiness = "amber"`: nhân với 0.8, làm tròn; bài chính tối thiểu 2 set, bài khác tối thiểu 1 set. Gắn reason `readiness.adjusted`.
     - `readiness = "red"` hoặc `deload = true`: áp `applyDeload`.
  3. **Khối plyometrics.** Thêm 2 bài plyometrics ở đầu buổi (vai trò `plyo`, 3 set × [3, 5] lần, không tạ, không RIR, nghỉ 90 giây), khi thỏa đủ các điều kiện:
     - buổi thân dưới (`lowerBody`);
     - `plyoSessionsThisWeek < 2`;
     - `readiness ≠ "red"`;
     - `hoursSinceLastSport` là `null` hoặc ≥ 24.

     Nếu buổi thân dưới mà không thêm được thì gắn reason `plyo.skipped`.
  4. **Mức tạ** lấy từ `nextPrescription`. Nếu có `breakDays`, nhân thêm `loadFactor` của `breakAdjustment`. RIR mục tiêu lấy từ `targetRirFor`.
  5. **Thời gian nghỉ:** bài chính và bài phụ dạng đa khớp 150 giây; bài đơn khớp 90 giây.
  6. **Ước tính thời gian buổi:** `5 + Σbài 1 + Σset (40 + nghỉ)/60` phút. Khi vượt `minutesAvailable`, cắt dần theo thứ tự đến khi vừa:
     1. bỏ các bài accessory, bắt đầu từ cuối;
     2. đưa bài phụ về 2 set;
     3. đưa bài chính về 3 set;
     4. bỏ khối plyometrics.

     Có cắt thì gắn reason `time.boxed`.
  7. **Bài thay thế:** `substitutes` = 3 id đầu tiên từ `rankSubstitutes`.
- Số set trong mẫu do người làm task chỉnh sao cho các test về khối lượng dưới đây đều qua.

- [ ] **Step 1: Viết test lỗi**
```ts
const base = (over: Partial<BuildSessionInput> = {}): BuildSessionInput => ({ templateKey: "ul4", slotKey: "upper_a", level: "intermediate", goal: "recomp", minutesAvailable: 90, equipment: FULL_GYM, catalog: EXERCISES, lastPerformance: new Map(), lastExerciseForItem: new Map(), declaredLoads: new Map(), painFlags: new Set(), plyoSessionsThisWeek: 0, hoursSinceLastSport: null, readiness: "green", deload: false, breakDays: null, ...over });

it("fits the available minutes and starts upper days with a main lift", () => {
  const s = buildSession(base({ minutesAvailable: 45 }));
  expect(s.estimatedMinutes).toBeLessThanOrEqual(45);
  expect(s.exercises[0].role).toBe("main");
});
it.each(["ul4", "ulppl5"] as const)("keeps an intermediate week of %s inside the volume bands", (t) => {
  const week = TEMPLATES[t].slots.map((slot) => buildSession(base({ templateKey: t, slotKey: slot.key, plyoSessionsThisWeek: 2 })));
  const v = fractionalSetsFromPlans(week, exerciseById);
  for (const m of MAJOR_MUSCLES) { expect(v[m]).toBeGreaterThanOrEqual(10); expect(v[m]).toBeLessThanOrEqual(16); }
  for (const m of MINOR_MUSCLES) { expect(v[m]).toBeGreaterThanOrEqual(6); expect(v[m]).toBeLessThanOrEqual(16); }
  for (const s of week) for (const [, n] of Object.entries(fractionalSetsFromPlans([s], exerciseById))) expect(n).toBeLessThanOrEqual(10);
});
it("adds a plyometric block to lower days only when allowed", () => {
  const roles = (o: Partial<BuildSessionInput>) => buildSession(base({ slotKey: "lower_a", ...o })).exercises.map((e) => e.role);
  expect(roles({}).slice(0, 2)).toEqual(["plyo", "plyo"]);
  expect(roles({ plyoSessionsThisWeek: 2 })).not.toContain("plyo");
  expect(roles({ hoursSinceLastSport: 10 })).not.toContain("plyo");
});
it("asks for calibration instead of inventing loads for a new lifter", () => {
  const main = buildSession(base()).exercises.find((e) => e.role === "main")!;
  expect(main.sets[0].loadKg).toBeNull();
  expect(main.reasons.map((r) => r.ruleId)).toContain("calibration.first_set");
});
it("keeps last time's exercise for the same slot item", () => {
  const s = buildSession(base({ lastExerciseForItem: new Map([["upper_a:0", "dumbbell-bench-press"]]) }));
  expect(s.exercises[0].exerciseId).toBe("dumbbell-bench-press");
});
it("still builds a session from dumbbells, a bench and bodyweight only", () => {
  const s = buildSession(base({ equipment: new Set(["dumbbells", "bench", "bodyweight"]) }));
  expect(s.exercises.length).toBeGreaterThanOrEqual(4);
  for (const e of s.exercises) expect(exerciseById(e.exerciseId)!.equipment.every((q) => ["dumbbells", "bench", "bodyweight"].includes(q))).toBe(true);
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add ul4/ulppl5 templates and time-boxed session builder`

### Task 9: Engine: thứ tự buổi và luật sau trận thể thao

**Files:**
- Create: `packages/engine/src/queue.ts`
- Test: `packages/engine/test/queue.test.ts`

**Interfaces:**
- Consumes: `TEMPLATES` (Task 8), `hoursBetween` (Task 1).
- Produces: `nextSlotKey(x: { templateKey: TemplateKey; lastCompletedSlotKey: string | null; lastSportEndedAt: Date | null; now: Date }): { slotKey: string; reasons: Reason[] }`
  - Lấy buổi kế tiếp theo vòng.
  - Nếu buổi đó là thân dưới và trận thể thao gần nhất kết thúc chưa đến 24 giờ: lấy buổi không phải thân dưới gần nhất trong vòng, gắn reason `sport.no_heavy_lower`.

- [ ] **Step 1: Viết test lỗi**
```ts
const football = new Date("2026-10-27T13:00:00Z"); // 20:00 +07
it("rotates through ul4 and starts at upper_a", () => {
  expect(nextSlotKey({ templateKey: "ul4", lastCompletedSlotKey: null, lastSportEndedAt: null, now: football }).slotKey).toBe("upper_a");
  expect(nextSlotKey({ templateKey: "ul4", lastCompletedSlotKey: "upper_a", lastSportEndedAt: null, now: football }).slotKey).toBe("lower_a");
});
it("skips lower days within 24h after a match, in Vietnam time", () => {
  const morning = new Date("2026-10-27T23:00:00Z"); // 06:00 +07 next day, 10h later
  const r = nextSlotKey({ templateKey: "ul4", lastCompletedSlotKey: "upper_a", lastSportEndedAt: football, now: morning });
  expect(r.slotKey).toBe("upper_b");
  expect(r.reasons[0].ruleId).toBe("sport.no_heavy_lower");
  expect(nextSlotKey({ templateKey: "ul4", lastCompletedSlotKey: "upper_a", lastSportEndedAt: football, now: new Date("2026-10-28T14:00:00Z") }).slotKey).toBe("lower_a");
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add session rotation with post-sport lower-body guard`

### Task 10: Engine sàng lọc an toàn và thẻ bằng chứng "Vì sao?"

**Files:**
- Create: `packages/engine/src/screening.ts`, `packages/content/src/evidence.ts`, `packages/content/src/explain.ts`
- Test: `packages/engine/test/screening.test.ts`, `packages/content/test/evidence.test.ts`

**Interfaces:**
- Produces:
  - `interface ScreeningAnswers { age: number; exercisesRegularly: boolean; knownDisease: boolean; symptoms: boolean; pregnantOrBreastfeeding: boolean; insulinOrSulfonylurea: boolean; kidneyDisease: boolean }`
  - `screen(a: ScreeningAnswers, attestedClearance: boolean): { status: "clear" | "see_doctor" | "blocked"; limits: { noCalorieDeficit: boolean; deficitCapMild: boolean; noHighProtein: boolean } }`
    - Tuổi < 18: `blocked`.
    - Có triệu chứng: `see_doctor`.
    - Có bệnh đã biết và không tập đều: `see_doctor`.
    - `see_doctor` kèm `attestedClearance`: chuyển thành `clear`.
    - Cờ giới hạn: thai kỳ hoặc cho con bú → `noCalorieDeficit`; insulin hoặc sulfonylurea mà chưa xác nhận → `deficitCapMild`; bệnh thận → `noHighProtein`.
  - `interface EvidenceCard { ruleId: RuleId; titleVi: string; bodyVi: string; sources: Array<{ citation: string; doi?: string; pmid?: string; strength: "strong" | "moderate" | "weak" | "heuristic" }> }`
  - `CARDS: readonly EvidenceCard[]`
  - `explain(r: Reason): { titleVi: string; bodyVi: string; sources: EvidenceCard["sources"] }`: thay các chỗ `{tham_so}` trong `bodyVi` bằng giá trị trong `r.params`.
- Nội dung thẻ:
  - Mỗi `RuleId` có đúng một thẻ.
  - Trích dẫn và DOI/PMID lấy từ `docs/research/02-thuat-toan-dua-tren-bang-chung.md` và `docs/research/raw/training-science.md`, chọn những nguồn đã qua kiểm chứng: Pelland 2026, Robinson 2024, Schoenfeld 2017, Singer 2024, Plotkin 2022, Helms 2018, Halperin 2022, Bell 2023, Haugen 2023, Silbernagel 2007, Riebe 2015, Schumann 2022, Bosquet 2013, Reynolds 2006.
  - Thẻ cho các ngưỡng tự đặt thì ghi `strength: "heuristic"`.

- [ ] **Step 1: Viết test lỗi**
```ts
it("applies the ACSM-style screening rules", () => {
  const ok: ScreeningAnswers = { age: 23, exercisesRegularly: true, knownDisease: false, symptoms: false, pregnantOrBreastfeeding: false, insulinOrSulfonylurea: false, kidneyDisease: false };
  expect(screen({ ...ok, age: 17 }, false).status).toBe("blocked");
  expect(screen({ ...ok, symptoms: true }, false).status).toBe("see_doctor");
  expect(screen({ ...ok, knownDisease: true, exercisesRegularly: false }, false).status).toBe("see_doctor");
  expect(screen({ ...ok, symptoms: true }, true).status).toBe("clear");
  expect(screen({ ...ok, pregnantOrBreastfeeding: true }, false).limits.noCalorieDeficit).toBe(true);
  expect(screen({ ...ok, kidneyDisease: true }, false).limits.noHighProtein).toBe(true);
});
it("has exactly one sourced card per rule id and fills params", () => {
  expect(new Set(CARDS.map((c) => c.ruleId)).size).toBe(ALL_RULE_IDS.length);
  for (const c of CARDS) for (const s of c.sources) expect(Boolean(s.doi || s.pmid) || s.strength === "heuristic").toBe(true);
  expect(explain({ ruleId: "progression.double", params: { from: 80, to: 82.5 } }).bodyVi).toContain("82.5");
  expect(explain({ ruleId: "progression.double", params: { from: 80, to: 82.5 } }).bodyVi).not.toMatch(/\{\w+\}/);
});
```
`ALL_RULE_IDS` là mảng `as const` export từ `domain.ts`, dùng làm nguồn cho kiểu `RuleId`.
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code và nội dung thẻ → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add safety screening and sourced explanation cards`

### Task 11: DB: schema dữ liệu tập luyện

**Files:**
- Create: `packages/db/src/schema/profile.ts`, `packages/db/src/schema/training.ts`
- Modify: `packages/db/src/index.ts`; sinh migration mới.
- Test: `packages/db/test/training-schema.test.ts`

**Interfaces:**
- Produces các bảng sau. Mọi bảng đều có `userId uuid not null references users on delete cascade`.
  - `profiles`
    - `userId` pk; `sex` (`'male' | 'female'`); `birthYear int`; `heightCm numeric`; `weightKg numeric`; `waistCm numeric null`; `jobActivity` (`'sedentary' | 'light' | 'moderate' | 'heavy'`).
    - `goal` (`'gain' | 'lose' | 'recomp'`); `ratePctPerWeek numeric`; `level`; `daysPerWeek int check in (4,5)`; `minutesPerSession int check in (45,60,75,90)`; `preferredTime text null`; `gymHasAc boolean null`; `updatedAt`.
  - `screenings`: `id`, `answers jsonb`, `status`, `limits jsonb`, `attestedAt timestamptz null`, `createdAt`.
  - `userEquipment`: khóa chính (`userId`, `equipmentId`).
  - `declaredLoads`: khóa chính (`userId`, `exerciseId`); `loadKg numeric`; `reps int`; `declaredAt`.
  - `programs`: `id`, `templateKey`, `startedAt`, `active boolean`, `lastDeloadAt date null`.
  - `sessions`
    - `id uuid pk` do client sinh; `programId`; `templateKey`; `slotKey`; `status` (`'in_progress' | 'done' | 'abandoned'`); `plan jsonb`.
    - `startedAt`; `finishedAt null`; `srpe int null check 1–10`; `feeling text null` (`'light' | 'ok' | 'hard'`); `jointPain boolean null`; `deload boolean`.
  - `setLogs`
    - `id uuid pk` do client sinh; `sessionId references sessions on delete cascade`; `exerciseId text`; `setIndex int`.
    - `loadKg numeric(6,2) null`; `reps int check 0–100`; `rir int null check 0–10`; `pain int null check 0–10`; `isWarmup boolean`; `completedAt timestamptz`; `swappedFrom text null`.
  - `sportSessions`
    - `id uuid pk` do client sinh; `kind` (`'football' | 'badminton' | 'run' | 'other'`); `startedAt`.
    - `durationMin int check 1–600`; `srpe int check 1–10`; `outdoor boolean`; `createdAt`.

- [ ] **Step 1: Viết test lỗi**
```ts
it("ignores a duplicate set log id (idempotent insert)", async () => {
  const { db, sessionId, userId } = await seedSession();
  const row = { id: "7d1c…", sessionId, userId, exerciseId: "barbell-bench-press", setIndex: 0, loadKg: "80", reps: 8, rir: 2, isWarmup: false, completedAt: new Date("2026-10-28T00:00:00Z") };
  await db.insert(setLogs).values(row).onConflictDoNothing();
  await db.insert(setLogs).values(row).onConflictDoNothing();
  expect(await db.select().from(setLogs)).toHaveLength(1);
});
it("rejects an sRPE outside 1..10 and only allows 4 or 5 days", async () => { /* expect inserts to reject */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết schema, `drizzle-kit generate` → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(db): add profile, program, session, set and sport tables`

### Task 12: API: hồ sơ, sàng lọc, dụng cụ, mức tạ khai báo

**Files:**
- Create: `apps/api/src/routes/profile.ts`, `apps/api/src/routes/screening.ts`, `apps/api/src/routes/equipment.ts`, `apps/api/src/routes/declared-loads.ts`
- Test: `apps/api/test/onboarding.test.ts`

**Interfaces:**
- Consumes: `requireUser` (Phần 0, Task 6); `screen` (Task 10); `EQUIPMENT`, `exerciseById` (Task 2); các bảng ở Task 11.
- Produces (mọi route đều cần `requireUser`):
  - `GET /api/profile` → `{ profile | null }`. `PUT /api/profile` (zod) → `{ profile }`. Số buổi không phải 4 hoặc 5 → 422 `{ error: "invalid", message: "Phần 1 chỉ hỗ trợ 4 hoặc 5 buổi/tuần" }`.
  - `POST /api/screening` `{ answers, attestedClearance }` → `{ status, limits }`, lưu vào `screenings`.
  - Khi lượt sàng lọc mới nhất có `status: "blocked"`: mọi route tập luyện trả 403 `{ error: "blocked" }`.
  - `PUT /api/equipment` `{ equipmentIds: string[] }` → id lạ trả 422. `GET /api/equipment` → `{ equipmentIds }`.
  - `PUT /api/declared-loads` `{ items: Array<{ exerciseId; loadKg; reps }> }` → `exerciseId` lạ trả 422.

- [ ] **Step 1: Viết test lỗi**
```ts
it("rejects 3 training days with the Vietnamese message", async () => {
  const res = await authed(app).put("/api/profile", { ...profile, daysPerWeek: 3 });
  expect(res.status).toBe(422);
  expect(await res.json()).toMatchObject({ message: "Phần 1 chỉ hỗ trợ 4 hoặc 5 buổi/tuần" });
});
it("blocks training routes after a blocked screening", async () => {
  await authed(app).post("/api/screening", { answers: { ...answers, age: 17 }, attestedClearance: false });
  expect((await authed(app).get("/api/sessions/next")).status).toBe(403);
});
it("rejects unknown equipment ids", async () => {
  expect((await authed(app).put("/api/equipment", { equipmentIds: ["rocket"] })).status).toBe(422);
});
```
Helper `authed(app)` (để trong `apps/api/test/utils.ts`) tạo user và phiên trong DB test rồi gắn cookie vào request.
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(api): add profile, screening, equipment and declared-load routes`

### Task 13: API: tạo chương trình và "Buổi tiếp theo"

**Files:**
- Create: `apps/api/src/training/assemble.ts`, `apps/api/src/routes/program.ts`, `apps/api/src/routes/sessions.ts`
- Test: `apps/api/test/next-session.test.ts`

**Interfaces:**
- Consumes: `buildSession`, `nextSlotKey`, `detectStall`, `deloadDue`, `breakAdjustment`, `sessionE1rm`, `templateForDays` (engine); các bảng ở Task 11.
- Produces:
  - `POST /api/program` → `{ programId, templateKey }`. Tạo chương trình từ hồ sơ, tắt chương trình cũ nếu có.
  - `loadEngineInputs(db: Db, userId: string, now: Date): Promise<{ next: { slotKey: string; reasons: Reason[] }; input: BuildSessionInput }>`. Các trường được lấy như sau:
    - `lastPerformance`: theo từng bài, lấy từ buổi `done` gần nhất có bài đó.
    - `lastExerciseForItem`: lấy từ `plan` của buổi gần nhất có cùng `slotKey`.
    - `painFlags`: cơ chính của các bài có set đau ≥ 6 trong 7 ngày qua.
    - `plyoSessionsThisWeek`: đếm các buổi trong tuần địa phương hiện tại có bài vai trò `plyo`.
    - `hoursSinceLastSport`: từ `startedAt + durationMin` của trận gần nhất.
    - `deload`: lấy từ `deloadDue` (số tuần tính từ `lastDeloadAt` hoặc `startedAt`; số bài chính bị chững tính bằng `detectStall` trên chuỗi e1RM).
    - `breakDays`: số ngày từ buổi `done` gần nhất.
    - `readiness`: luôn là `"green"` ở Phần 1. Phần 3 thay bằng đèn hồi phục thật.
  - `GET /api/sessions/next?minutes=N` → `{ slotKey, plan: PlannedSession }`. `N` mặc định lấy từ `profile.minutesPerSession`.

- [ ] **Step 1: Viết test lỗi**
```ts
it("gives a brand-new user upper_a with calibration prompts", async () => {
  const res = await authed(app).get("/api/sessions/next");
  const body = await res.json();
  expect(body.slotKey).toBe("upper_a");
  expect(body.plan.exercises.find((e: PlannedExercise) => e.role === "main").sets[0].loadKg).toBeNull();
});
it("moves to lower_a after a finished upper_a", async () => { /* insert done session upper_a + sets → next is lower_a */ });
it("prefers an upper day 10h after football", async () => { /* insert sport session ending now-10h → slotKey upper_b */ });
it("uses declared loads for the first prescription", async () => { /* PUT declared-loads bench 80x8 → main bench first set 82.5 */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(api): add program creation and next-session planning`

### Task 14: API: `POST /api/sync` idempotent

**Files:**
- Create: `apps/api/src/routes/sync.ts`, `packages/engine/src/sync.ts` (chỉ chứa schema zod `syncOpSchema` dùng chung cho web và API)
- Test: `apps/api/test/sync.test.ts`

**Interfaces:**
- Produces:
  - `type SyncOp` là một trong bốn dạng:
    - `{ op: "session.start"; id; slotKey; templateKey; plan; startedAt }`
    - `{ op: "set.log"; id; sessionId; exerciseId; setIndex; loadKg; reps; rir; pain; isWarmup; completedAt; swappedFrom? }`
    - `{ op: "session.finish"; id; finishedAt; srpe; feeling; jointPain }`
    - `{ op: "sport.log"; id; kind; startedAt; durationMin; srpe; outdoor }`
  - `syncOpSchema`: schema zod cho `SyncOp`.
  - `POST /api/sync { ops: SyncOp[] }` (tối đa 200 op) → `{ applied: number; duplicates: number; rejected: Array<{ id: string; error: "invalid" | "forbidden" | "unknown_session" }> }`.
- Quy tắc xử lý:
  - Xử lý theo đúng thứ tự gửi lên. Mỗi op chạy trong một transaction riêng.
  - Ghi theo kiểu `ON CONFLICT (id) DO NOTHING`. Op nào bị bỏ qua vì trùng id thì tính vào `duplicates`.
  - `set.log` hoặc `session.finish` trỏ tới buổi của người khác → `forbidden`.
  - `session.finish` cho một buổi đã `done` → tính vào `duplicates`.

- [ ] **Step 1: Viết test lỗi**
```ts
it("applies a full offline session exactly once even if sent twice", async () => {
  const ops = [start(S), setLog(S, 0), setLog(S, 1), finish(S)];
  expect(await post("/api/sync", { ops })).toEqual({ applied: 4, duplicates: 0, rejected: [] });
  expect(await post("/api/sync", { ops })).toEqual({ applied: 0, duplicates: 4, rejected: [] });
  expect(await count(setLogs)).toBe(2);
});
it("handles a set that arrives in the same batch right after its session start", async () => { /* ordering */ });
it("refuses to log sets into another user's session", async () => { /* rejected: [{ id, error: "forbidden" }] */ });
it("rejects malformed ops without blocking the rest", async () => { /* one invalid op + one valid → applied 1, rejected 1 */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(api): add idempotent offline sync endpoint`

### Task 15: Web: lớp dữ liệu offline (Dexie, outbox, đồng bộ)

**Files:**
- Create: `apps/web/src/data/db.ts`, `apps/web/src/data/outbox.ts`, `apps/web/src/data/activeSession.ts`
- Test: `apps/web/test/outbox.test.ts`

**Interfaces:**
- Consumes: `SyncOp`, `syncOpSchema` (Task 14), `PlannedSession` (engine).
- Produces:
  - Dexie DB `forge` version 1, gồm các bảng:
    - `cachedPlan`: khóa `"next"` → `{ slotKey, plan, fetchedAt }`.
    - `activeSession`: khóa `"current"` → `{ sessionId, slotKey, templateKey, plan, startedAt, logs: SetLog[], restStartedAt: number | null }`.
    - `outbox`: khóa `++seq` → `{ seq, op: SyncOp, createdAt }`.
    - `deadLetter`: khóa `++seq` → `{ seq, op, error, at }`.
  - `enqueue(op: SyncOp): Promise<void>`: ghi vào outbox, rồi gọi `flushOutbox` không chờ.
  - `flushOutbox(post: (ops: SyncOp[]) => Promise<SyncResult>): Promise<{ sent: number }>`
    - Gửi theo `seq`, mỗi lô tối đa 50 op.
    - Op được trả về là `applied` hoặc `duplicate` thì xóa khỏi outbox; op bị `rejected` thì chuyển sang `deadLetter`.
    - Lỗi mạng thì giữ nguyên outbox.
    - Có khóa ở cấp module, nên hai lần gọi chồng nhau chỉ gửi một lần.
  - `startSyncTriggers(): () => void`: flush khi có sự kiện `online`, khi `visibilitychange` sang hiện, và mỗi 30 giây.

- [ ] **Step 1: Viết test lỗi (`fake-indexeddb/auto`)**
```ts
it("sends queued ops in order and clears them", async () => {
  await enqueue(a); await enqueue(b); await enqueue(c);
  const post = vi.fn(async (ops: SyncOp[]) => ({ applied: ops.length, duplicates: 0, rejected: [] }));
  await flushOutbox(post);
  expect(post.mock.calls[0][0].map((o) => o.id)).toEqual([a.id, b.id, c.id]);
  expect(await db.outbox.count()).toBe(0);
});
it("keeps ops when the network fails", async () => { /* post throws → count stays 3 */ });
it("never sends twice when flushes overlap", async () => { /* Promise.all([flush, flush]) → post called once */ });
it("moves rejected ops to the dead letter table", async () => { /* … */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(web): add dexie outbox with exactly-once flushing`

### Task 16: Web: onboarding

**Files:**
- Create: `apps/web/src/routes/bat-dau.an-toan.tsx`, `bat-dau.ho-so.tsx`, `bat-dau.muc-tieu.tsx`, `bat-dau.lich.tsx`, `bat-dau.phong-gym.tsx`, `bat-dau.kinh-nghiem.tsx` (đều nằm trong `apps/web/src/routes/`); `apps/web/src/lib/onboarding.ts` (giữ dữ liệu nháp trong `sessionStorage`)
- Modify: `apps/web/src/routes/__root.tsx`: đã đăng nhập mà chưa có hồ sơ thì chuyển tới `/bat-dau/an-toan`.
- Test: `apps/web/test/onboarding.test.tsx`

**Interfaces:**
- Consumes: các route ở Task 12 và Task 13; `parseKg` (Task 1).
- Câu chữ chính xác:
  - **Câu hỏi sàng lọc:**
    1. "Bạn bao nhiêu tuổi?"
    2. "3 tháng qua, bạn có tập đều ít nhất 3 buổi/tuần, mỗi buổi từ 30 phút ở mức vừa trở lên không?"
    3. "Bạn có được bác sĩ chẩn đoán bệnh tim mạch, chuyển hóa (như tiểu đường) hoặc bệnh thận không?"
    4. "Gần đây bạn có bị đau tức ngực, khó thở bất thường, chóng mặt hoặc ngất khi gắng sức không?"
    5. "Bạn đang mang thai hoặc cho con bú?"
    6. "Bạn đang dùng insulin hoặc thuốc tiểu đường nhóm sulfonylurea?"
  - **Kết quả sàng lọc:**
    - `blocked`: "Forge hiện chỉ dành cho người từ 18 tuổi."
    - `see_doctor`: "Bạn nên hỏi ý kiến bác sĩ trước khi bắt đầu tập. Khi bác sĩ đồng ý, bấm “Bác sĩ đã đồng ý” để tiếp tục.", kèm nút "Bác sĩ đã đồng ý" và link "Xem phiếu PAR-Q+ tiếng Việt" (URL chính thức lấy từ `docs/research/06-an-toan-phap-ly-va-rui-ro.md`).
  - **Mục tiêu:** "Tăng cân (lên cơ)" / "Giảm cân (giảm mỡ)" / "Thể trạng đẹp (giảm mỡ + lên cơ)".
  - **Lịch:**
    - Số buổi mỗi tuần: chỉ có 4 và 5.
    - Thời lượng mỗi buổi: 45, 60, 75, 90 phút.
    - Giờ hay tập: ô `type="time"`.
  - **Phòng gym:**
    - Nút "Chọn tất cả (phòng gym đủ máy)".
    - Công tắc "Phòng tập có máy lạnh".
  - **Kinh nghiệm:**
    - Mức: "Mới tập (dưới 1 năm)" / "Đã tập đều 1–3 năm" / "Tập trên 3 năm".
    - Tùy chọn khai mức tạ hiện tại cho squat, bench press, row, overhead press, RDL. Mỗi bài có hai ô "Mức tạ (kg)" và "Số lần".
  - **Bước cuối:** lưu hồ sơ, dụng cụ và mức tạ khai báo, rồi gọi `POST /api/program`, xong chuyển về `/`.

- [ ] **Step 1: Viết test lỗi**
```tsx
it("stops minors with the exact message and no way forward", async () => { /* age 17 → text shown, no "Tiếp tục" */ });
it("lets the user continue after tapping Bác sĩ đã đồng ý", async () => { /* symptoms yes → see_doctor → tap → next step */ });
it("offers only 4 or 5 training days", async () => { /* radio labels exactly ["4", "5"] */ });
it("accepts 62,5 kg for a declared load", async () => { /* type 62,5 → PUT body has loadKg 62.5 */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(web): add onboarding wizard`

### Task 17: Web: màn "Hôm nay" và "Buổi tiếp theo"

**Files:**
- Modify: `apps/web/src/routes/index.tsx`
- Create: `apps/web/src/components/NextSessionCard.tsx`
- Test: `apps/web/test/today.test.tsx`

**Interfaces:**
- Consumes: `GET /api/sessions/next`; `cachedPlan`, `activeSession`, `enqueue` (Task 15).
- Hành vi:
  - Có mạng: lấy kế hoạch mới rồi lưu vào `cachedPlan`. Mất mạng: dùng bản trong `cachedPlan`, hiện "Đang offline".
  - Thẻ hiện "Buổi tiếp theo: {nameVi}", "Khoảng {estimatedMinutes} phút · {số bài} bài", nút "Bắt đầu".
  - Bấm "Bắt đầu": tạo `crypto.randomUUID()`, lưu `activeSession`, `enqueue` op `session.start`, rồi chuyển tới `/tap/$sessionId`.
  - Nếu đang có `activeSession`, thẻ đổi thành "Tiếp tục buổi đang tập".
  - Có link "Vì sao buổi này?" và nút "Ghi buổi thể thao".

- [ ] **Step 1: Viết test lỗi**
```tsx
it("shows the cached plan with an offline badge when the network is down", async () => { /* fetch rejects, cachedPlan set → "Buổi tiếp theo: Thân trên A" + "Đang offline" */ });
it("offers to resume an active session", async () => { /* activeSession present → "Tiếp tục buổi đang tập" */ });
it("enqueues session.start with a client UUID when starting", async () => { /* click Bắt đầu → outbox has op "session.start" with the same id as the URL */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(web): add today screen with offline next-session card`

### Task 18: Web: màn tập

**Files:**
- Create: `apps/web/src/routes/tap.$sessionId.tsx`, `apps/web/src/components/SetRow.tsx`, `apps/web/src/components/RestTimer.tsx`, `apps/web/src/components/SwapSheet.tsx`, `apps/web/src/components/PainSheet.tsx`, `apps/web/src/components/EmergencyStop.tsx`, `apps/web/src/lib/wakeLock.ts`, `apps/web/src/lib/beep.ts`
- Test: `apps/web/test/session-player.test.tsx`

**Interfaces:**
- Consumes: `adjustNextSetLoad`, `targetRirFor`, `parseKg`, `painLight` (engine); `remainingSec` (Phần 0, Task 13); `activeSession`, `enqueue` (Task 15); `exerciseById` (content).
- Produces: `requestWakeLock(): Promise<() => void>`. Hàm này xin lại khóa khi `visibilitychange` sang hiện, và trả về hàm nhả khóa.
- Hành vi và câu chữ:
  - **Dòng mục tiêu của hiệp:** "{lo}–{hi} lần · còn {rir}". Mức tạ hiện "{kg} kg". Nếu `loadKg = null` thì hiện: "Chưa có mức tạ cho bài này. Chọn mức tạ mà bạn làm được {lo}–{hi} lần và còn khoảng 3 lần nữa là hết sức."
  - **Ô nhập:**
    - "Tạ (kg)": `inputMode="decimal"`, đọc bằng `parseKg`.
    - "Số lần".
    - "Còn mấy lần nữa?": các lựa chọn 0, 1, 2, 3, 4, 5+ (5+ lưu là 5).
  - **Bấm "Xong hiệp":**
    - Ghi thêm một log, rồi `enqueue` op `set.log`.
    - Tính tạ cho hiệp sau bằng `adjustNextSetLoad`. Nếu người dùng đã tự sửa mức tạ hiệp sau thì không ghi đè.
    - Bắt đầu đếm nghỉ.
  - **Đồng hồ nghỉ:**
    - Hiện "Nghỉ mm:ss", tính bằng `remainingSec(restStartedAt, restSec, Date.now())`.
    - Có nút "Bỏ qua nghỉ".
    - Kêu bíp khi về 0.
  - **Đổi bài:**
    - Tiêu đề "Đổi bài". Danh sách lấy từ `substitutes` có sẵn trong kế hoạch, nên dùng được khi offline.
    - Chọn bài nào thì các hiệp còn lại chuyển sang bài đó, `loadKg = null`, RIR mục tiêu 3. Các log sau đó ghi `swappedFrom`.
    - Danh sách rỗng thì hiện "Không có bài thay phù hợp với dụng cụ của bạn."
  - **Báo đau:**
    - Hỏi "Đau ở mức nào? (0–10)". Giá trị được gắn vào hiệp đang làm.
    - Mức ≥ 6 thì hiện "Nên đổi bài hoặc giảm tạ" kèm hai nút "Đổi bài" và "Giảm 10%".
  - **Dừng khẩn cấp:**
    - Nút "Dừng khẩn cấp" mở thông báo: "Dừng tập ngay. Nếu đau ngực, khó thở hoặc chóng mặt, gọi 115."
    - Kèm link "Gọi 115" (`href="tel:115"`) và nút "Kết thúc buổi".
  - Wake Lock được giữ suốt thời gian ở route này.

- [ ] **Step 1: Viết test lỗi**
```tsx
it("logs 62,5 kg as 62.5", async () => { /* type "62,5", reps 8, RIR 2, Xong hiệp → outbox set.log loadKg 62.5 */ });
it("raises the next set to 85 kg after an easy set at 80 kg", async () => { /* target RIR 2, actual 4, reps 8, step 2.5 → next row shows "85 kg" */ });
it("resets the load and asks for calibration after a swap", async () => { /* choose substitute → calibration text shown, target "còn 3" */ });
it("keeps swappedFrom pointing at the originally planned exercise after two swaps", async () => { /* swap A→B then B→C → next set.log has exerciseId C, swappedFrom A */ });
it("offers tel:115 in the emergency sheet", async () => { /* link has href tel:115 */ });
it("holds a wake lock while the session screen is open", async () => { /* navigator.wakeLock.request called on mount, release on unmount */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(web): add offline session player with autoregulation, swaps and safety stop`

### Task 19: Web: kết thúc buổi, ghi thể thao, tờ "Vì sao?"

**Files:**
- Create: `apps/web/src/components/FinishSheet.tsx`, `apps/web/src/components/SportLogSheet.tsx`, `apps/web/src/components/WhySheet.tsx`
- Test: `apps/web/test/finish-sport-why.test.tsx`

**Interfaces:**
- Consumes: `enqueue` (Task 15); `explain` (Task 10).
- Câu chữ và hành vi:
  - **FinishSheet:**
    - Câu hỏi "Buổi tập nặng cỡ nào? (1–10)" là bắt buộc.
    - "Cảm giác": "Nhẹ" / "Vừa" / "Nặng".
    - "Có đau khớp không?"
    - Nút "Lưu buổi tập" chỉ bấm được sau khi đã chọn mức nặng. Bấm thì `enqueue` op `session.finish`, xóa `activeSession`, rồi về `/`.
  - **SportLogSheet:**
    - Tiêu đề "Ghi buổi thể thao".
    - Loại: "Đá bóng" / "Cầu lông" / "Chạy bộ" / "Khác".
    - Các ô: "Thời lượng (phút)", "Nặng cỡ nào? (1–10)", "Ngoài trời".
    - Công tắc "Ngoài trời" mặc định bật với đá bóng và chạy bộ.
    - `startedAt` mặc định là lúc này trừ đi thời lượng.
  - **WhySheet:**
    - Tiêu đề "Vì sao?".
    - Với mỗi reason: hiện `titleVi` và `bodyVi`.
    - Nguồn có link `https://doi.org/{doi}` hoặc `https://pubmed.ncbi.nlm.nih.gov/{pmid}`.

- [ ] **Step 1: Viết test lỗi**
```tsx
it("requires an effort score before saving the session", async () => { /* button disabled until a number is picked */ });
it("logs football as outdoor by default", async () => { /* enqueue sport.log with outdoor true */ });
it("renders the evidence card and a DOI link", async () => { /* reasons [{ruleId:"progression.double", params}] → link starts with https://doi.org/ */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(web): add finish sheet, sport logging and why sheet`

### Task 20: Nghiệm thu bằng một buổi tập thật

**Files:**
- Create: `docs/ops/part1-acceptance.md`

- [ ] **Step 1: Deploy.** Run: `pnpm test && pnpm typecheck && pnpm check && docker compose up -d --build` → Expected: tất cả PASS, các dịch vụ đều `running`.
- [ ] **Step 2: Làm trên iPhone, đánh dấu từng mục, ghi kết quả vào `docs/ops/part1-acceptance.md`:**
  1. Làm hết onboarding: khai bench 80 × 8, chọn 4 buổi, 60 phút → thấy "Buổi tiếp theo: Thân trên A". Mức tạ bench là 82.5 kg: e1RM tính ra 106.67 kg, nhắm 6 lần ở RIR 2 được 84.2 kg, làm tròn xuống thành 82.5 kg.
  2. Bấm "Bắt đầu", rồi bật chế độ máy bay.
  3. Tập 3 hiệp, một hiệp nhập "62,5". Đổi một bài. Khóa máy giữa lúc nghỉ, mở lại thấy đồng hồ vẫn đúng.
  4. Tắt hẳn app, mở lại → buổi tập vẫn còn, đủ các hiệp đã ghi.
  5. Kết thúc buổi khi vẫn đang offline. Tắt chế độ máy bay → trong 30 giây, `select count(*) from set_logs` trên server bằng đúng số hiệp đã tập, không nhiều hơn.
  6. Ghi một trận đá bóng vừa xong → "Buổi tiếp theo" chuyển sang một buổi thân trên, có reason `sport.no_heavy_lower`.
  7. Mở "Vì sao?" → thấy thẻ có link DOI mở được.
- [ ] **Step 3: Commit** `docs: record part 1 acceptance on a real gym session`
