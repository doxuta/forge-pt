# Forge — Video mẫu, kỷ lục và chuỗi buổi tập: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trong màn tập, mỗi bài có nút "Xem video mẫu" mở một video YouTube đã chọn sẵn và đã kiểm. Khi người dùng phá kỷ lục cá nhân, app hiện thẻ ăn mừng ngay sau hiệp đó và liệt kê lại lúc kết thúc buổi. Màn "Hôm nay" có thẻ chuỗi tuần tập đạt mục tiêu.

**Architecture:** Link video là dữ liệu có version trong `packages/content` (`videos.json`, không tải hay lưu video). Kỷ lục và chuỗi là hàm thuần trong `packages/engine`, chạy trên server (tính từ lịch sử) lẫn trên web (so hiệp vừa tập với kỷ lục đã lưu, kể cả khi offline). API thêm `GET /api/records` và `GET /api/stats`. Web giữ bản kỷ lục gần nhất trong Dexie để ăn mừng được khi mất mạng.

**Tech Stack:** Như Phần 1. Không thêm thư viện.

**Spec:** `docs/superpowers/specs/2026-10-28-forge-design.md`. Yêu cầu của chủ dự án ngày 2026-10-28: "Làm nút 'Xem video mẫu' cho từng bài, mở video YouTube chọn sẵn, kèm thẻ ăn mừng kỷ lục và chuỗi buổi tập"; "video kênh tiếng việt tiếng anh gì cũng đc".

## Global Constraints

- Ràng buộc chung như Phần 1: Node 22 type stripping (import có đuôi `.ts`, `import type`), pnpm, Biome, Vitest, câu chữ tiếng Việt, comment code tiếng Anh, engine không đọc đồng hồ (nhận `now: Date`), ngày và tuần theo giờ `Asia/Ho_Chi_Minh`, tuần bắt đầu thứ Hai.
- Offline chỉ cho màn tập và buổi tiếp theo (quyết định của chủ dự án). Ăn mừng kỷ lục phải chạy khi offline (dùng kỷ lục đã lưu); thẻ chuỗi chỉ cần có mạng, offline thì ẩn hoặc hiện số đã lưu.
- Ảnh minh hoạ: chủ dự án quyết định dùng ảnh của free-exercise-db (ảnh chụp thật, tư thế đầu và cuối) vì app dùng cá nhân, kể cả khi chưa rõ ai giữ bản quyền ảnh; xem lại trước khi mở app cho người quen (Phần 5). Không chép ảnh vào repo: dẫn link jsDelivr ghim commit `f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5` (`https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@<commit>/exercises/<UpstreamId>/0.jpg` và `1.jpg`) và để service worker cache lại (CacheFirst) để xem được khi offline sau lần đầu. Bài không có id upstream thì không có ảnh.
- Video: chỉ lưu link (YouTube id), không nhúng, không tải, không lưu bản sao. Mở bằng `<a href target="_blank" rel="noopener noreferrer">`. Không có id đã kiểm thì dùng link tìm kiếm YouTube `https://www.youtube.com/results?search_query=` + tên tiếng Anh + " form" (mã hoá URL).
- Câu chữ động lực luôn tích cực: không trách khi đứt chuỗi, không đếm ngược, không thông báo "mất chuỗi".
- Số kg hiển thị dùng dấu phẩy kiểu Việt (dùng formatter chung đã có, không viết formatter mới).
- Tôn trọng `prefers-reduced-motion`: thẻ ăn mừng không chạy hiệu ứng chuyển động khi người dùng tắt chuyển động.

## Định nghĩa (quyết định của Claude, ghi lại để review)

- **Kỷ lục cá nhân (`PersonalBest`):**
  - Bài `loadType = "external"` và `e1rmEligible = true`: `kind = "e1rm"`, giá trị là e1RM lớn nhất của một hiệp làm việc (không phải khởi động, `loadKg` khác null). RIR null tính như RIR 0. Dùng `estimateE1rm` có sẵn; hiệp có e1RM null (r* > 12) không tính.
  - Bài `external` còn lại: `kind = "load"`, giá trị là mức tạ nặng nhất của một hiệp làm việc có `reps >= repRange[0]`.
  - Bài `bodyweight`: `kind = "reps"`, giá trị là số lần nhiều nhất trong một hiệp làm việc.
  - Bài `plyometric`: không có kỷ lục.
  - Là kỷ lục mới khi đã có kỷ lục trước (cùng `exerciseId`, cùng `kind`) và giá trị mới lớn hơn: e1rm lớn hơn ít nhất 0,5 kg; load lớn hơn ít nhất 0,01 kg; reps lớn hơn ít nhất 1. Lần đầu tập một bài không ăn mừng.
- **Chuỗi tuần (`WeekStreak`):** một tuần (thứ Hai–Chủ nhật, giờ +07) "đạt" khi số buổi tập gym có trạng thái `done` trong tuần ≥ `max(1, daysPerWeek - 1)`. `streakWeeks` = số tuần đạt liên tiếp tính lùi từ tuần trước; nếu tuần này đã đạt thì cộng thêm 1. Tuần này chưa đạt không làm đứt chuỗi (tuần chưa hết). Buổi thể thao không tính. Trả thêm `thisWeekDone`, `weekTarget`, `totalDone`.

## Review Focus

1. **Offline giữa buổi:** phá kỷ lục khi không có mạng vẫn hiện thẻ ăn mừng, dựa trên kỷ lục đã lưu cộng các hiệp trước trong chính buổi đó; không ăn mừng hai lần cho cùng một kỷ lục trong một buổi.
2. **Người mới chưa có lịch sử:** không ăn mừng ở buổi đầu; thẻ chuỗi hiện "Tuần này 0/3 buổi" chứ không hiện chuỗi 0 với giọng tiêu cực.
3. **Mốc giờ +07:** buổi tập lúc 23:30 Chủ nhật giờ Việt Nam (16:30Z) thuộc tuần đó, không thuộc tuần sau.
4. **Bài đã đổi giữa buổi:** nút video và kỷ lục theo bài đang tập (bài thay thế), không theo bài trong kế hoạch.
5. **Link video hỏng hoặc thiếu:** mọi bài trong danh mục đều có link (đã kiểm hoặc link tìm kiếm); id không hợp lệ bị test chặn.

---

### Task 1: Content: link video mẫu và ảnh minh hoạ cho từng bài

**Files:**
- Create: `packages/content/src/videos.json`, `packages/content/src/videos.ts`, `packages/content/src/images.ts`
- Modify: `packages/content/scripts/import-free-exercise-db.ts` và `packages/content/src/exercises.json` (thêm trường tuỳ chọn `upstreamId` lấy từ map `upstream` đã có trong script; chạy lại script, JSON không đổi gì khác), `packages/content/src/schema.ts` (`upstreamId?: string`), `packages/content/src/index.ts` (re-export), `packages/content/LICENSES.md` (mục "Video mẫu YouTube": chỉ lưu link; mục free-exercise-db: nay dùng ảnh theo quyết định của chủ dự án cho mục đích cá nhân, dẫn link jsDelivr, không phân phối lại, cần xem lại trước Phần 5)
- Produces thêm (`images.ts`): `imagesFor(exerciseId: string): string[]` — `[]` khi bài không có `upstreamId`, ngược lại hai URL jsDelivr ghim commit (`0.jpg`, `1.jpg`) theo Global Constraints.
- Test thêm: mọi bài có `upstreamId` trả đúng 2 URL ghim commit; bài không có trả `[]`; số bài có ảnh > 0.
- Test: `packages/content/test/videos.test.ts`

**Interfaces:**
- Produces: `type ExerciseVideo = { youtubeId: string; title: string; channel: string; lang: "vi" | "en" | "other" }`; `videoFor(exerciseId: string): { url: string; video: ExerciseVideo | null }` — `url` là `https://www.youtube.com/watch?v=<id>` khi có video, ngược lại là link tìm kiếm theo `nameEn` (+ " form").
- Dữ liệu: controller cung cấp file đã chọn và đã kiểm qua oEmbed ở `.superpowers/sdd/2026-10-28-forge-media-motivation/videos-curated.json` (mảng `{ id, youtubeId | null, title, channel, lang, note }`). `videos.json` chỉ chứa các mục có `youtubeId`, dạng `{ [exerciseId]: ExerciseVideo }`, sắp theo id, đã biome format.

- [ ] **Step 1: Viết test lỗi** — `videos.test.ts`: mọi key trong `videos.json` là id có trong danh mục; mọi `youtubeId` khớp `/^[A-Za-z0-9_-]{11}$/`; mọi bài trong danh mục có `videoFor(id).url` bắt đầu bằng `https://www.youtube.com/`; một bài có video trả `watch?v=`; một id giả lập không có video trả link `results?search_query=` có tên tiếng Anh đã mã hoá; `videoFor` với id không có trong danh mục ném lỗi.
- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/content test`.
- [ ] **Step 3: Tạo `videos.json` từ file controller cung cấp, viết `videos.ts`.**
- [ ] **Step 4: Chạy test, thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(content): add verified YouTube demo links for every exercise`.

### Task 2: Engine: kỷ lục cá nhân và chuỗi tuần

**Files:**
- Create: `packages/engine/src/records.ts`, `packages/engine/src/streak.ts`
- Modify: `packages/engine/src/index.ts`
- Test: `packages/engine/test/records.test.ts`, `packages/engine/test/streak.test.ts`

**Interfaces:**
- Produces (`records.ts`): `type RecordKind = "e1rm" | "load" | "reps"`; `interface PersonalBest { exerciseId: string; kind: RecordKind; value: number }`; `bestOf(ex: Exercise, sets: SetLog[]): PersonalBest | null`; `bestsFrom(catalog: (id: string) => Exercise | undefined, sets: SetLog[]): PersonalBest[]` (một kỷ lục cho mỗi bài có kỷ lục); `isNewRecord(prev: PersonalBest | undefined, next: PersonalBest): boolean`.
- Produces (`streak.ts`): `interface WeekStreak { streakWeeks: number; thisWeekDone: number; weekTarget: number; totalDone: number }`; `weekStreak(doneSessionStarts: Date[], daysPerWeek: number, now: Date): WeekStreak` (dùng `weekStartLocal` có sẵn).
- Consumes: `Exercise`, `SetLog` (domain.ts), `estimateE1rm` (e1rm.ts), `weekStartLocal` (time.ts).

- [ ] **Step 1: Test lỗi cho records** — bench 60×8 RIR 2 → e1rm `60*(1+10/30)=80`; RIR null tính như 0 (60×8 → 76); hiệp khởi động bị bỏ; lateral raise [12,25]: 10 kg×11 không tính, 8 kg×12 → load 8; push-up bodyweight → reps lớn nhất; plyo → null; `isNewRecord(undefined, x)` false; e1rm +0,4 false, +0,5 true; reps +1 true; khác kind false.
- [ ] **Step 2: Test lỗi cho streak** — daysPerWeek 4 → weekTarget 3; 3 tuần trước mỗi tuần 3 buổi + tuần này 1 buổi → streakWeeks 3, thisWeekDone 1; tuần này đủ 3 → streakWeeks 4; một tuần ở giữa 2 buổi → chuỗi tính từ sau tuần đó; buổi 2026-10-25T16:30Z (CN 23:30 +07) thuộc tuần bắt đầu 2026-10-19; không có buổi nào → 0/0/3/0; daysPerWeek 1 → weekTarget 1.
- [ ] **Step 3: Chạy test, thấy lỗi.**
- [ ] **Step 4: Viết `records.ts` và `streak.ts`.**
- [ ] **Step 5: Chạy test, `pnpm check`, `pnpm typecheck`; commit** `feat(engine): add personal bests and weekly streak`.

### Task 3: API: `GET /api/records` và `GET /api/stats`

**Files:**
- Create: `apps/api/src/routes/progress.ts`
- Modify: `apps/api/src/app.ts` (mount trước serveWeb, cùng kiểu các route khác)
- Test: `apps/api/test/progress.test.ts`

**Interfaces:**
- `GET /api/records` (requireUser): `{ records: PersonalBest[] }` tính bằng `bestsFrom(exerciseById, sets)` trên mọi `set_logs` của user thuộc các buổi `done` hoặc `abandoned` (hiệp đã tập vẫn là hiệp thật), không lấy hiệp khởi động.
- `GET /api/stats` (requireUser): `WeekStreak` từ `startedAt` của các buổi `done` của user và `daysPerWeek` của chương trình đang chạy (không có chương trình: dùng `profiles.daysPerWeek`; không có hồ sơ: 409 như các route khác).
- Luôn lọc theo `user_id` của phiên đăng nhập; dùng `deps.now()`.

- [ ] **Step 1: Test lỗi** — 401 khi chưa đăng nhập; user A không thấy kỷ lục của user B; kỷ lục khớp `bestOf` sau khi sync một buổi (dùng `POST /api/sync` như test Task 14 Phần 1); stats sau 3 buổi done trong tuần trước + 1 buổi tuần này với daysPerWeek 4 → `{ streakWeeks: 1, thisWeekDone: 1, weekTarget: 3, totalDone: 4 }`; buổi `abandoned` không tính vào stats.
- [ ] **Step 2–4: Chạy test thấy lỗi, viết route, chạy test thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(api): serve personal records and weekly streak`.

### Task 4: Web: ảnh minh hoạ, nút "Xem video mẫu" và thẻ chuỗi trên "Hôm nay"

**Files:**
- Create: `apps/web/src/components/VideoLink.tsx`, `apps/web/src/components/StreakCard.tsx`, `apps/web/src/components/ExerciseImages.tsx`
- Modify: `apps/web/src/routes/_app.tap.$sessionId.tsx` (ảnh và nút video dưới tên bài đang tập), `apps/web/src/components/SwapSheet.tsx` (ảnh nhỏ cạnh mỗi lựa chọn), `apps/web/src/routes/_app.index.tsx` (StreakCard trên NextSessionCard), cấu hình vite-plugin-pwa (`workbox.runtimeCaching`: URL bắt đầu bằng `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@` → CacheFirst, tên cache `exercise-images`, tối đa 300 mục, 180 ngày, chỉ cache status 0/200)
- `ExerciseImages({ exerciseId, size })`: hai ảnh tư thế đầu/cuối cạnh nhau, `alt` "{tên bài} — tư thế đầu/cuối", `loading="lazy"`, ảnh lỗi thì ẩn ảnh đó; bài không có ảnh thì không render gì. Test thêm: màn tập có 2 ảnh với src jsDelivr của bài đang tập; bài không có ảnh không có `img`.
- Test: `apps/web/test/media-motivation.test.tsx`

**Interfaces:**
- `VideoLink({ exerciseId })`: link "Xem video mẫu" dùng `videoFor`; có `aria-label` gồm tên bài; hiện "(cần mạng)" khi `navigator.onLine === false`; vùng bấm ≥ 44pt.
- `StreakCard()`: TanStack Query `["stats"]` gọi `GET /api/stats`; lỗi hoặc offline thì không hiện gì. Câu chữ: `streakWeeks >= 1` → "Chuỗi {n} tuần đạt mục tiêu"; luôn có "Tuần này {thisWeekDone}/{weekTarget} buổi"; khi `thisWeekDone >= weekTarget` thêm "Tuần này đã đạt mục tiêu". Không có câu tiêu cực.
- Kết thúc buổi (`endSession`) và ghi thể thao đã `resetQueries`; thêm `invalidateQueries(["stats"])` ở chỗ kết thúc buổi.

- [ ] **Step 1: Test lỗi** — màn tập hiện "Xem video mẫu" với href YouTube của bài đang tập, đổi bài thì href đổi theo bài thay thế; offline hiện "(cần mạng)"; Hôm nay hiện "Chuỗi 2 tuần đạt mục tiêu" và "Tuần này 1/3 buổi" từ stats giả; stats `{0,0,3,0}` chỉ hiện "Tuần này 0/3 buổi"; fetch lỗi thì không hiện thẻ.
- [ ] **Step 2–4: Chạy test thấy lỗi, viết code, chạy test thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(web): add demo video links and a weekly streak card`.

### Task 5: Web: thẻ ăn mừng kỷ lục

**Files:**
- Create: `apps/web/src/components/RecordCelebration.tsx`, `apps/web/src/data/records.ts`
- Modify: `apps/web/src/data/db.ts` (Dexie `version(2)` thêm bảng `records` key `exerciseId`, giữ nguyên các bảng cũ), `apps/web/src/routes/_app.tap.$sessionId.tsx` (sau "Xong hiệp"), `apps/web/src/components/FinishSheet.tsx` (danh sách kỷ lục của buổi), `apps/web/src/routes/_app.tsx` hoặc nơi phù hợp để tải kỷ lục khi có mạng
- Test: `apps/web/test/records.test.tsx`

**Interfaces:**
- `data/records.ts`: `refreshRecords(): Promise<void>` (GET `/api/records`, ghi đè bảng `records` của user hiện tại); `getRecord(exerciseId): Promise<PersonalBest | undefined>`. Gọi `refreshRecords` khi vào app có mạng và sau khi kết thúc buổi.
- Sau "Xong hiệp" (đã ghi hiệp vào outbox): tính `bestOf(ex, [hiệp vừa tập])`, so với `max(kỷ lục đã lưu, kỷ lục các hiệp trước trong buổi)`; nếu `isNewRecord` thì hiện `RecordCelebration` (vai trò `status`, tự ẩn sau 6 giây, có nút đóng, không che thanh nghỉ và nút "Dừng buổi tập"), và lưu vào `activeSession.newRecords` (mảng `PersonalBest` kèm giá trị cũ) để FinishSheet liệt kê. Một bài chỉ ăn mừng lại trong cùng buổi khi vượt mức vừa ăn mừng.
- Câu chữ: e1rm → "Kỷ lục mới: {tên bài} — sức mạnh ước tính {mới} kg (trước {cũ} kg)"; load → "Kỷ lục mới: {tên bài} — {mới} kg (trước {cũ} kg)"; reps → "Kỷ lục mới: {tên bài} — {mới} lần (trước {cũ} lần)". FinishSheet: "Kỷ lục buổi này" + danh sách.

- [ ] **Step 1: Test lỗi** — có kỷ lục bench e1rm 80 đã lưu, tập 70×8 RIR 2 (e1rm 88,7) → hiện thẻ với "Kỷ lục mới"; tập tiếp 70×8 RIR 2 → không hiện lần hai; chưa có kỷ lục → không hiện; offline vẫn hiện (không gọi mạng); FinishSheet liệt kê kỷ lục của buổi; Dexie nâng cấp từ version 1 giữ nguyên outbox và activeSession.
- [ ] **Step 2–4: Chạy test thấy lỗi, viết code, chạy test thấy qua; `pnpm check`, `pnpm typecheck`, `pnpm --filter @forge/web build`.**
- [ ] **Step 5: Commit** `feat(web): celebrate personal records during and after a session`.
