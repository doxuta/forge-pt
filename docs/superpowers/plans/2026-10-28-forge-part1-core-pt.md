# Forge Phần 1 — PT cốt lõi: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chủ dự án làm onboarding, nhận giáo án 4 hoặc 5 buổi mỗi tuần, mở "Buổi tiếp theo" và tập trên iPhone kể cả khi mất mạng. App tự chỉnh tạ theo RIR và tự tăng tải buổi sau. Người dùng đổi bài được khi máy bận, báo đau, dừng khẩn cấp, ghi đá bóng hoặc cầu lông, và xem "Vì sao?" kèm nguồn.

**Architecture:** Mọi quy tắc tập nằm trong `packages/engine`: hàm thuần, có unit test, chạy được cả trên server (dựng buổi) lẫn trên iPhone (chỉnh tạ giữa các hiệp khi offline). Danh mục bài tập và thẻ bằng chứng nằm trong `packages/content`, là dữ liệu có version trong repo, không để trong DB. Postgres chỉ lưu dữ liệu của người dùng. Web ghi mọi thao tác vào một outbox trong IndexedDB (Dexie), rồi đẩy lên `POST /api/sync`; endpoint này idempotent theo UUID do client sinh.

**Tech Stack:** Như Phần 0, thêm Dexie và fake-indexeddb (cho test). `@testing-library/react` đã có từ Phần 0.

**Spec:** `docs/superpowers/specs/2026-10-28-forge-design.md` (các mục 4, 7.1–7.4, 7.8, 8.2, 8.7, 14). Nghiên cứu: `docs/research/02-thuat-toan-dua-tren-bang-chung.md` và `docs/research/raw/training-science.md`.

**Yêu cầu trước:** Phần 0 đã xong: auth, Docker, Funnel, `remainingSec` (`apps/web/src/lib/restTimer.ts`). Bài thử gym (`docs/ops/gym-test.md`) CHƯA làm vì chủ dự án chưa có iPhone (ruling 2026-10-28). Phần 1 vẫn chạy và giữ cách làm âm thanh/màn hình của Phần 0. Task 20 chuyển sang trạng thái chờ chủ dự án.

## Điều chỉnh trước khi chạy (2026-10-28)

Plan đã qua review và được đối chiếu với code Phần 0 đang chạy. Mọi điều chỉnh đã được viết thẳng vào từng task; danh sách này chỉ để tra lý do.

- TR1: guard đăng nhập và hồ sơ chuyển từ `__root.tsx` sang layout không path `_app.tsx` / `_onboard.tsx`, vì guard ở root lặp vô hạn tại `/bat-dau/an-toan`. Riêng `/thu-nghiem` làm theo P1.
- TR2: outbox có `configureOutbox({ send })` và flush single-flight có cờ `dirty`, để test không chập chờn; setup test nạp `fake-indexeddb/auto`.
- TR3: ô kg luôn là `type="text" inputMode="decimal"`, vì `type="number"` biến "62,5" thành "".
- TR4: `requestWakeLock` tách từ trang thử gym, giữ kiểm tra hỗ trợ, bắt `NotAllowedError`, chỉ xin lại khi trang hiện.
- TR5: thêm câu sàng lọc 7 về bệnh thận và bước chọn tốc độ thay đổi cân nặng (`ratePctPerWeek`).
- TR6: xin `navigator.storage.persist()` khi chạy standalone, để WebKit không xoá outbox.
- TR7: bài thay thế phải cùng kiểu chuyển động hoặc chung cơ chính, để không gợi ý ép ngực thay đạp đùi.
- TR8: bỏ `programs.lastDeloadAt`; tuần deload suy ra từ `sessions.deload` và kéo dài cả tuần địa phương.
- TR9: áp đủ `breakAdjustment` (tạ, khối lượng, RIR, `restartNovice`, reason `break.return`) và giữ suốt `weeks` tuần sau khi quay lại.
- TR10: sau buổi hiệu chỉnh, kê lại tạ từ e1RM của set hiệu chỉnh thay vì chỉ cộng một bước tạ.
- TR11: `LastPerformance` có nguồn dữ liệu rõ (`calibration`, `missStreak`, dải lần lấy từ plan đã lưu), bỏ qua buổi deload, có thứ tự ưu tiên luật.
- TR12: cơ, dụng cụ và thông số bài tập ghi tay theo id, không map từ `shoulders`/`machine` của upstream.
- TR13: Task 2 chốt các giá trị catalog mà Task 4, 5, 6, 8, 13 và 20 dựa vào.
- TR14: nghỉ bài đa khớp 120 giây, thứ tự cắt giờ giữ accessory lâu hơn plyo, thêm test 60 phút có plyo.
- TR15: `screen()` thêm `moderateOnly` và `startNovice`; builder giữ RIR ≥ 3 và bỏ plyo khi `moderateOnly`.
- TR16: `PlannedExercise` có `itemKey`, để nhớ đúng bài (kể cả bài tự đổi) cho từng mục của mẫu.
- TR17: bài chính chững thì giảm 10% một lần, vẫn chững thì đổi biến thể (`stallActions`).
- TR18: `parseKg` gọi `trim()` trước khi so regex.
- TR19: mức tạ khai báo chỉ nhận 1–10 lần; `declaredToE1rm` trả `null` thì coi như không khai.
- TR20: hụt một buổi thì giữ tạ, hụt hai buổi liên tiếp mới giảm 5%.
- TR21: sàn 6 set cho nhóm cơ nhỏ ghi thành quyết định [Claude] trong spec §8.2.
- TR22: "sáng hôm sau đau hơn" và "đau tăng dần" cho đèn đỏ ở mọi mức đau.
- TR23: không lặp bài trong một buổi; bài thay thế không trùng bài đã có trong buổi.
- TR24: thêm `loadType`; bài thân trọng và plyo không có tạ, không hỏi hiệu chỉnh.
- TR25: mục bị bỏ vì cờ đau gắn `pain.light`, không gắn `equipment.missing`.
- TR26: vòng buổi dùng `cycleSlotKey` (buổi đổi vì thể thao không đẩy vòng); chỉ thể thao nặng mới kích hoạt luật 24 giờ.
- TR27: `next.reasons` gộp vào `plan.reasons`; test sau đá bóng có buổi `upper_a` done trước.
- TR28: chặn sau sàng lọc `blocked` bằng middleware `requireNotBlocked`, mount ở Task 13 và 14; test Task 12 dùng app nhỏ.
- TR29: định nghĩa `SyncResult`; op bị từ chối khớp theo cặp (`id`, `op`).
- TR30: `deloadReason` thay `deload: boolean` ở đầu vào builder; thêm reason `rir.target` và hiện `autoreg.adjust` ở hiệp đã chỉnh.
- TR31: WhySheet hiện nhãn độ mạnh bằng chứng; mỗi thẻ có 1–2 nguồn.
- TR32: test khối lượng kiểm mỗi nhóm cơ được tập ít nhất 2 buổi/tuần.
- TR33: định nghĩa cửa sổ chững, `adherence`, `jointPain`, `fatigue` cho `detectStall` và `deloadDue`.
- TR34: test cần catalog thật chuyển sang `packages/content/test/`; engine dùng fixture viết tay, không phụ thuộc content.
- TR35: `roundToIncrement` cộng `1e-9` trước khi làm tròn, để sai số dấu phẩy động không làm hụt một bước tạ.
- TR36: thêm op `session.abandon` cho dừng khẩn cấp, không bắt chấm sRPE.
- TR37: bước Hồ sơ có câu chữ và ô nhập đầy đủ, thêm `neckCm`, thêm màn "Cài đặt".
- P1: chưa có iPhone nên bài thử gym và Task 20 Step 2 chờ chủ dự án; `beep.ts`/`wakeLock.ts` tách từ trang thử gym; `/thu-nghiem` cần đăng nhập.
- P2: Dexie DB riêng theo user (`forge-${userId}`), `queryClient.clear()` khi gặp 401, không xoá outbox.
- P3: test `useMe` không retry khi lượt đăng xuất treo kết thúc bằng 401.
- P5: spec ghi hạ tầng chạy trên Mac của chủ dự án, không còn VPS.
- P6: package mới phải vào `references` của `tsconfig.json` gốc.
- R1: lọc test theo file bằng `pnpm --filter <pkg> test <tên>`, không chèn `--`.
- R2: route mới phải gắn vào `apps/api/src/app.ts`; giờ hiện tại lấy từ `deps.now()`.
- R3: tạo `apps/api/test/utils.ts` với `setupApp` và `authed(app, db, clock)`.
- R4: `/api/sync` tối đa 100 op vì giới hạn body 64 KB; outbox chia đôi lô khi gặp 413.
- R5: schema mới ghép vào `schema` của `client.ts`, migration `0004_training`, quy ước tên cột và check, `numeric` mode number.
- R6: khai báo dependency cho content, engine, API và web (zod 4, Dexie, fake-indexeddb, `@forge/*`).
- R7: guard hồ sơ chỉ chuyển trang khi server trả chắc `{ profile: null }`, có cờ `forge.hasProfile.<userId>` cho lúc offline.
- R8: commit `routeTree.gen.ts` kèm route mới và chạy `pnpm typecheck`.
- R9: thẻ "Hôm nay" khi dùng bản lưu hiện "Kế hoạch đã lưu lúc …", để chữ "Đang offline" cho `OfflineBadge`.
- R10: sửa các test Phần 0 đang kiểm câu chữ cũ của `/`.
- R11: chạy script bằng Node type stripping, format `exercises.json` bằng Biome, import JSON bằng `with { type: "json" }`.
- R12: deploy từ checkout chính với `--env-file` và `-p forge`, không chạy từ worktree.
- R13: outbox phân loại lỗi (mạng, 401, 413, 5xx); chỉ op trong `rejected[]` mới vào deadLetter.
- R14: query buổi tiếp theo dùng `networkMode: "always"`, offline thì trả bản trong `cachedPlan`.
- R15: `sessionStorage.clear()` trong setup test, thêm `putJson`, ô nhập Konsta gắn nhãn truy cập được.
- R16: 400 `invalid_body` khi JSON hỏng, 422 `invalid` khi sai schema; không dùng `.use("*")` trong sub-app.
- R17: `packages/engine/src/index.ts` giữ `ENGINE_VERSION`, chỉ thêm re-export.
- R18: spec §12 ghi tên bảng thật của Phần 1.

Bổ sung sau rà soát lần hai (2026-10-28). Mã trùng danh sách trên có hậu tố "(bổ sung)":

- TR9 (bổ sung): thêm `LastPerformance.afterBreak`; hệ số tạ và `restartNovice` của khoảng nghỉ chỉ áp cho bài chưa tập lại, để tạ không bị nhân 0.8 chồng qua từng buổi.
- TR2 (bổ sung): promise của `flushOutbox` chỉ resolve sau cả lượt bổ sung (`do … while (dirty)`).
- TR8 (bổ sung): lý do deload gắn ở `reasons` cấp buổi; `sessions.deload` chỉ `true` khi có `deload.scheduled`/`deload.reactive`; Task 13 dùng một định nghĩa "buổi deload".
- TR10 (bổ sung): `explain` không để lộ `{e1rm}` khi `calibration.first_set` không có params (gộp với TR25-a, S5).
- TR1 (bổ sung): sửa câu "Giữ nguyên, không có guard" mâu thuẫn với việc sửa `dang-nhap.tsx` ở Task 16 (gộp với G7).
- TR12 (bổ sung): bullet "Nguồn dữ liệu" của Task 2 khớp Step 3: upstream chỉ là danh sách ứng viên (gộp với S4).
- TR17 (bổ sung): cửa sổ chững mở SAU buổi `stall.detected`; chưa có hoặc lần trước là `swap` → `reduce`, lần trước là `reduce` → `swap` (gộp với G6).
- TR13 (bổ sung): ghim thêm `chest-press-machine`, `dumbbell-bench-press`, `defaultRank` nhỏ nhất duy nhất của bench, điểm của bài thân trọng và mục 0 của `upper_a`/`upper` (gộp với S3, TR25-b).
- TR30-a: `deloadDue` trả reason hẹp `"deload.scheduled" | "deload.reactive" | null`; Task 13 lấy reason deload đầu tiên trong `plan.reasons`.
- TR25-a: `explain` bỏ câu còn placeholder thiếu tham số; `muscle` hiện tên tiếng Việt qua `MUSCLE_VI`.
- TR23-a: đổi bài khi chững cũng bỏ qua bài đã có trong buổi.
- TR24-a: màn tập không chạy `adjustNextSetLoad` cho bài thân trọng và bài plyo.
- TR24-b: bài thân trọng lấy `targetReps = ex.repRange` và không bị `restartNovice` đưa về hiệu chỉnh.
- TR29-a: định nghĩa khi nào trả `unknown_session`; op sai schema trả lại nguyên `id`/`op` thô, `rejected[].op` là `string`.
- TR28-a: `setupApp` trả `deps`, `authed` trả `cookie`, test chặn sàng lọc gọi app nhỏ bằng `mini.request` (gộp với R3, S8).
- TR30-b: `rir.target` gắn sau cùng ở bước 4b, theo RIR cuối (gộp với S6).
- TR30-c: Task 18 để sẵn chữ "Vì sao?", Task 19 nối WhySheet (gộp với S19).
- TR21-a: Global Constraints ghi sàn 6 cho nhóm cơ nhỏ.
- TR25-b: mọi bài `horizontal_push` có cơ chính `chest`, nên test bỏ mục vì đau luôn có mục bị bỏ (gộp vào TR13 bổ sung).
- G1-TR34: mỗi file engine mới phải re-export trong `index.ts` ngay trong task tạo ra nó; Files của Task 3–10 và 14 có dòng này (gộp với S1).
- G2-P2a: guard gọi `openUserDb` rồi flush, `_app` gọi `startSyncTriggers`; `currentDb()` ném lỗi khi chưa mở (gộp với S13).
- G3-P2b: `renderAt` nhận và trả `queryClient`; test 401 nạp sẵn `["sessions","next"]` trước khi render (gộp với S16).
- G4-P1b-callers: Task 18 sửa `NextSessionCard` để gọi `unlockAudio()`; route tập giữ wake lock từ lúc mount và gắn rearm.
- G5-P1b-interface: `wakeLock.ts`/`beep.ts` báo trạng thái qua callback và có `closeAudio()`; `beep()` async thử resume một lần (gộp với S20).
- G6-TR33-TR17: gộp vào TR17 (bổ sung).
- G7-P1c-wording: gộp vào TR1 (bổ sung).
- P6 (bổ sung): `packages/content` có `types: ["node"]` và devDependency `@types/node`, để script import qua được `pnpm typecheck` (gộp với R11, S2).
- P6b: con trỏ "luật R5 của Phần 0" (không tồn tại) đổi thành Global Constraints (P6).
- R5 (bổ sung): Task 11 Step 2–4 dùng `db:generate --name training`, không gọi `drizzle-kit generate` trần.
- R3 (bổ sung): gộp vào TR28-a.
- R6 (bổ sung): Files của Task 2, 12, 14, 15 có `pnpm-lock.yaml`.
- R7 (bổ sung): thay bằng cơ chế cờ của S15; hai trường hợp chuyển tới onboarding giờ là cờ "0" (beforeLoad) và server trả `{ profile: null }` (query nền).
- R5b: spec §12 đổi `sets`, `gyms`/`gym_equipment` thành `set_logs`, `user_equipment`, thêm `declared_loads`.
- R10 (bổ sung): test offline của `/` dùng `findByText` cho câu "Chưa có kế hoạch…".
- R11 (bổ sung): gộp vào P6 (bổ sung).
- R13 (bổ sung): `ApiError` 4xx khác (400, 403, 404, 422) giữ outbox và dừng; thêm test 403 `blocked`.
- R15 (bổ sung): `mockFetch` nhận thêm `init`, để lọc `mock.calls` theo method mà vẫn typecheck.
- R12 (bổ sung): Task 20 tách kiểm tra trong worktree với deploy sau merge; lệnh psql chạy ở `/Users/xuantai/forge-pt`.
- S1: gộp vào G1-TR34; thêm re-export `evidence.ts`/`explain.ts` ở `packages/content/src/index.ts`.
- S2: gộp vào P6 (bổ sung).
- S3: gộp vào TR13 (bổ sung); thêm `REQUIRED_IDS` và kiểm `equipment` không rỗng.
- S4: script chỉ lấy `id` và `nameEn` từ upstream; thêm test `nameEn` (gộp với TR12 bổ sung).
- S5: gộp vào TR25-a; thêm test số thẻ đúng bằng số `RuleId` và DOI của `progression.double`.
- S6: Task 8 thêm bước 4b theo thứ tự deload → nghỉ dài → `moderateOnly` → `rir.target`.
- S7: bỏ test thừa ở Task 9, thêm test vòng buổi sau buổi đổi vì thể thao ở Task 13.
- S8: gộp vào TR28-a (không thêm tham số `target`).
- S9: helper `readBody` dùng chung cho mọi route Task 12–14.
- S10: `loadEngineInputs` nhận `minutes` và nói rõ nguồn `equipment`, `catalog`, `declaredLoads`; test chuẩn bị dụng cụ.
- S11: thay bằng TR9 (bổ sung): dùng `afterBreak`, không đóng băng tạ ở mức trước nghỉ.
- S12: `sessions.programId` not null, `session.start` lấy chương trình active; `SyncOp = z.infer<typeof syncOpSchema>`.
- S13: gộp vào G2-P2a; thêm test flush khi có mạng lại.
- S14: `activeSession` lưu `swaps` và `itemKey`/`swappedFrom` theo log; `activeSession.ts` có interface.
- S15: guard hồ sơ chỉ đọc cờ trong `beforeLoad`, query hồ sơ chạy nền trong layout; bước cuối onboarding đặt cờ "1".
- S16: gộp vào G3-P2b.
- S17: `guards.ts` và component bước onboarding dùng chung cho hai layout và màn Cài đặt.
- S18: Task 17 tạo route tập tạm, Task 18 sửa thành màn tập thật.
- S19: Task 19 nối WhySheet, SportLogSheet, FinishSheet vào Hôm nay và màn tập.
- S20: gộp vào G5-P1b-interface.
- S21: queryFn chờ `flushOutbox()`; sau khi kết thúc, dừng khẩn cấp hoặc ghi thể thao thì xoá `cachedPlan` và làm mới query.
- S22: test chỉ có comment là đặc tả, phải viết đủ `expect`.

Rà soát nhất quán lần 1 (2026-10-28):

- C1: `nextPrescription` trả `reason: Reason | null`; nhánh giữ nguyên và hụt lần đầu trả `null`, không thêm `RuleId`; builder chỉ push reason khác `null`. Phần "nhánh khai tạ trả `null`" được thay bằng C8 (khai tạ dùng `calibration.first_set` `{ e1rm }`).
- C2: op `set.log` ghi rõ `loadKg`/`rir`/`pain` là `number | null` và `swappedFrom: string | null` (zod `.nullable()`), `itemKey` thừa bị strip, để log chưa đổi bài không rơi vào deadLetter.
- C3: `plan` của `session.start` là `z.custom<PlannedSession>(…)`, để Task 17 gán được `PlannedSession` và server đọc được `plan.reasons`.
- C4: bước Kinh nghiệm gửi đúng `exerciseId` (`barbell-back-squat`, `barbell-bench-press`, `barbell-row`, `overhead-press`, `romanian-deadlift`), tên hiển thị lấy `nameVi`.
- C5: màn tập lấy `targetRir` cho `adjustNextSetLoad` từ `PlannedSet` trong plan (sau đổi bài là 3), không gọi `targetRirFor`; thêm test hiệp deload RIR 4 giữ tạ.
- C6: bài đang hiệu chỉnh (`loadKg = null` kèm `calibration.first_set`) có `targetRir = max(targetRirFor, 3)` ở mọi set, áp trước bước 4b; test builder kiểm RIR 3 (nay thay bằng vị từ hiệu chỉnh: external + `loadKg = null`, xem Task 8 bước 4; E3).
- C7: kê lại sau hiệu chỉnh khi mọi set có r* > 12 lấy `max(loadForTarget(…), last.loadKg)`, để bài cô lập nhiều lần không bị kê thấp hơn tạ vừa làm; thêm test vai giữa 8 kg.
- C8: gộp với C1; nhánh khai mức tạ trả `calibration.first_set` `{ e1rm }` và `repRange = ex.repRange` (vẫn có tạ thật nên không hỏi hiệu chỉnh); thẻ ở Task 10 viết đúng cho cả ba trường hợp (chưa có tạ, sau hiệu chỉnh, khai báo); thêm test `reason` là `null` khi giữ nguyên.
- C9: bài plyometrics chỉ thay bằng bài plyometrics và ngược lại; đổi bài plyo ở màn tập giữ `targetRir = null`, không hỏi hiệu chỉnh.
- C10: reason cấp bài có chỗ hiện: chữ "Vì sao?" ở đầu mỗi bài trên màn tập, "Vì sao buổi này?" gộp reason của mọi bài (bỏ trùng); Task 20 bước 7 mở "Vì sao?" của bench có `progression.double`.
- C11: `/api/sync` đọc body bằng `z.array(z.unknown())` rồi `safeParse` từng op, để một op hỏng không làm cả lô 422 và chặn outbox.
- C12: thêm `resetUserDbsForTests()`; `afterEach` của `test/setup.ts` thành async và gọi nó sau `cleanup()`, để dữ liệu Dexie không lọt giữa các test.

Rà soát nhất quán lần 2 (2026-10-28):

- D1: `activeSession` thêm `nextLoads` (tạ hiệp sau do autoreg, "Giảm 10%" hoặc tự sửa, có cờ `manual`) và `pendingPain`; `plan` không bao giờ sửa; mục đã đổi bài tự dựng hiệp còn lại từ `ex.repRange`, `loadKg = null`, RIR 3 và xoá `nextLoads` của mục; ghim `startedAt: string` ISO và `fetchedAt: number` ms.
- D2: cột enum của Task 11 dùng `text(...).$type<…>()` theo mẫu `users.role`; `assemble.ts` chuyển `completedAt` sang ISO, ép `plan as PlannedSession`, `targetRir ?? 3`, `moderateOnly` mặc định `false` khi chưa có lượt sàng lọc.
- D3: `applyDeload` và `b.rirDelta` chỉ giữ `null` cho set có `targetRir = null` (bài plyo); bài thân trọng vẫn cộng.
- D4: Task 8 gọi `rankSubstitutes` với `limit = catalog.length` rồi mới lọc bài đã có trong buổi, ở cả bước 1 (đổi vì chững) và bước 7 (`substitutes`).
- D5: thứ tự ghi đè tạ ở bước 4 (hiệu chỉnh → deload → reduce → `nextPrescription`, rồi `b.loadFactor`), bỏ reason `progression.*` khi tạ bị ghi đè; buổi deload bỏ qua `stallActions` (Task 13 trả Map rỗng trong tuần deload).
- D6: bài bodyweight không phải plyo có `targetRir = targetRirFor(ex)`; Task 4 định nghĩa hiệu chỉnh là `loadKg = null` kèm `calibration.first_set` (gộp với D3 ở Task 8 bước 4) (nay thay bằng vị từ hiệu chỉnh: external + `loadKg = null`, xem Task 8 bước 4; E3).
- D7: `db.ts` không import `lib/auth.ts`/`lib/api.ts` (setupFiles nạp trước `vi.mock`); `userId` do guard truyền vào `openUserDb`.
- D8: `enqueue(op, alsoWrite)` ghi op và `activeSession`/`cachedPlan` trong một transaction Dexie; dùng ở Bắt đầu, Xong hiệp, FinishSheet, Dừng khẩn cấp; thêm `export type UserDb`.
- D9: zod của `set.log`, `session.finish`, `sport.log` khớp check DB; lỗi SQLSTATE lớp 22/23 của một op thành `rejected` `invalid` và xử lý tiếp, lỗi hạ tầng vẫn 5xx; thêm test reps 500.
- D10: nút "Bác sĩ đã đồng ý" gửi lại `POST /api/screening` với `attestedClearance: true`; server ghi `attestedAt = deps.now()`; test lọc POST theo method.
- D11: test Task 13 seed đủ vòng `ul4` để buổi kế tiếp là `upper_a` có bench (quay lại sau nghỉ, chững) hoặc là slot có `dumbbell-lateral-raise` (reps-first).

Rà soát nhất quán lần 3 (2026-10-28):

- E1: Task 18 đặt sẵn nút "Kết thúc buổi" ở cuối màn tập (Hành vi "Kết thúc bình thường"); Task 19 chỉ nối nút này với FinishSheet (gộp với E5).
- E2: "Xong hiệp" chỉ bấm được khi số lần là số nguyên 0–100 và bài external có `parseKg` khác `null`; `sessionE1rm` bỏ set có `loadKg = null`; `LastPerformance.loadKg` lấy từ set cuối có tạ, không có thì bài không vào `lastPerformance`; thêm test nút bị khoá.
- E3: vị từ hiệu chỉnh thống nhất là bài `loadType = "external"` có `loadKg = null` sau thứ tự ghi đè (Task 4, Task 8 bước 4, C6, D6); nhánh (1) gắn cả `calibration.first_set` lẫn reason của nhánh, nên bài đổi vì chững vẫn RIR 3.
- E4: Task 11 sửa `packages/db/test/migrations.test.ts` sang `schema` gộp của `client.ts` (TS2345) và Step 2–4 chạy thêm `pnpm typecheck`.
- E5: nút của thông báo khẩn cấp đổi thành "Dừng buổi tập" (gửi `session.abandon`), nút thường giữ "Kết thúc buổi" (mở FinishSheet), khớp Task 20 bước 5; test Task 18 bấm "Dừng buổi tập" (gộp với E1).
- E6: Dừng khẩn cấp, FinishSheet và SportLogSheet gọi `resetQueries` thay `invalidateQueries`, để offline không giữ `data` của buổi vừa tập; thêm test offline ở Task 19.
- E7: `weeksSinceDeload` tính từ mốc muộn nhất trong tuần deload gần nhất, `programs.startedAt` và ngày quay lại của khoảng nghỉ ≥ 14 ngày; test quay lại sau nghỉ ghim `level: "intermediate"`, ngày bắt đầu program và không có `deload.*`.
- E8: route của `mockFetch` nhận cả tuple `[status, body]` lẫn hàm `(init?) => [status, body]`, để test "Bác sĩ đã đồng ý" trả `see_doctor` rồi `clear`.

## Global Constraints

- Ràng buộc chung giống Phần 0 (Node, pnpm, import có đuôi `.ts`, câu chữ tiếng Việt, màu, quy ước commit).
- Engine không đọc đồng hồ hệ thống và không dùng số ngẫu nhiên: mọi hàm nhận `now: Date` qua tham số. Ngày, tuần và cửa sổ 24 giờ đều tính theo giờ `Asia/Ho_Chi_Minh`. Tuần bắt đầu từ thứ Hai.
- Phần 1 chỉ hỗ trợ 4 hoặc 5 buổi mỗi tuần (mẫu `ul4`, `ulppl5`). Mẫu 2, 3 và 6 buổi để sang Phần 5.
- Khối lượng mỗi tuần tính bằng set phân số: cơ chính 1.0, cơ phụ 0.5. Không tính set khởi động, không tính set có RIR ≥ 5.
- Dải khối lượng (set phân số trên mỗi nhóm cơ mỗi tuần):
  - Người mới 6–10, trung cấp 10–16, nâng cao 12–20.
  - Nhóm cơ nhỏ (tay trước, tay sau, vai sau, bắp chân, bụng): sàn 6, trần theo level (quyết định [Claude], spec §8.2).
  - Nhóm cơ ưu tiên +4. Trần mềm 25, trần cứng 30.
  - Tối đa 10 set mỗi nhóm cơ trong một buổi.
- Số lần và RIR:
  - Bài đa khớp: 6–10 lần, RIR mục tiêu 2.
  - Bài đơn khớp: 10–20 lần, RIR mục tiêu 1. Riêng bắp chân và vai giữa: 12–25 lần.
  - RIR tối thiểu theo loại bài: A ≥ 2, B ≥ 1, C ≥ 0.
- Nghỉ: bài đa khớp 120 giây (trong dải 2–3 phút của spec §8.2), bài đơn khớp 90 giây, plyometrics 90 giây.
- AI không chọn bài tập và không tính số nào trong phần này.
- Đầu vào số kg phải nhận cả dấu thập phân "," lẫn ".".
- Task nào tạo package hoặc app mới thì phải thêm đường dẫn của nó vào `references` trong `tsconfig.json` gốc. Không thêm `references` giữa các package với nhau, vì sẽ thành vòng engine ⇄ content (TS6202). Engine không bao giờ phụ thuộc `@forge/content`.
- Muốn lọc test theo file thì dùng `pnpm --filter <pkg> test <tên>`, không chèn `--`.
- Mỗi file mới trong `packages/engine/src/` phải được thêm `export * from "./<file>.ts"` vào `packages/engine/src/index.ts` ngay trong task tạo ra nó (giữ `ENGINE_VERSION`, R17). File mới trong `packages/content/src/` mà package khác dùng thì cũng re-export từ `packages/content/src/index.ts`.
- Test có thân chỉ là comment `/* … */` là đặc tả: người làm task phải viết đủ phần chuẩn bị và `expect` theo comment. Commit một `it` không có `expect` là lỗi. Step 2 phải thấy từng test đó đỏ, trừ test được ghi là test hồi quy (ví dụ test `does not retry /api/me…` ở Task 16).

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
- Modify: `packages/engine/src/index.ts`: giữ `ENGINE_VERSION` và thêm `export * from "./domain.ts"`, `./constants.ts`, `./time.ts`, `./units.ts`. Chỉ dùng cú pháp xoá được khi bỏ kiểu (`as const`, không dùng `enum`/`namespace`), vì `erasableSyntaxOnly` đang bật và API chạy source qua Node type stripping.
- Test: `packages/engine/test/time.test.ts`, `packages/engine/test/units.test.ts`

**Interfaces:**
- Produces (`domain.ts`):
  - `type Goal = "gain" | "lose" | "recomp"`; `type Level = "novice" | "intermediate" | "advanced"`; `type RiskClass = "A" | "B" | "C"`
  - `type MovementPattern = "squat" | "hinge" | "lunge" | "horizontal_push" | "vertical_push" | "horizontal_pull" | "vertical_pull" | "isolation" | "core" | "plyometric"`
  - `type Muscle = "chest" | "lats" | "upper_back" | "front_delts" | "side_delts" | "rear_delts" | "biceps" | "triceps" | "forearms" | "quads" | "hamstrings" | "glutes" | "adductors" | "calves" | "abs" | "lower_back"`
  - `MAJOR_MUSCLES = ["chest","lats","upper_back","quads","hamstrings","glutes","side_delts"] as const`; `MINOR_MUSCLES = ["biceps","triceps","rear_delts","calves","abs"] as const`
  - `interface Exercise { id: string; nameVi: string; nameEn: string; pattern: MovementPattern; primary: Muscle[]; secondary: Muscle[]; equipment: string[]; riskClass: RiskClass; repRange: [number, number]; incrementKg: number; loadType: "external" | "bodyweight"; e1rmEligible: boolean; unilateral: boolean; longLengthBias: boolean; skill: 1 | 2 | 3; defaultRank: number; cuesVi: string[]; reviewed: boolean }`
  - `interface SetLog { id: string; sessionId: string; exerciseId: string; setIndex: number; loadKg: number | null; reps: number; rir: number | null; pain: number | null; isWarmup: boolean; completedAt: string }`
  - `interface PlannedSet { targetReps: [number, number]; targetRir: number | null; loadKg: number | null }`
  - `interface PlannedExercise { itemKey: string; exerciseId: string; role: "plyo" | "main" | "secondary" | "accessory"; sets: PlannedSet[]; restSec: number; substitutes: string[]; reasons: Reason[] }`
    - `itemKey`: `${slotKey}:${itemIndex}` theo chỉ số mục trong mẫu; bài plyo là `${slotKey}:plyo:${i}`.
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
  expect(roundToIncrement(57.49999999999999, 2.5, "down")).toBe(57.5);
});
```
- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/engine test` → Expected: FAIL.
- [ ] **Step 3: Viết code.** Tính giờ địa phương bằng `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" })`, không thêm thư viện ngày tháng. `parseKg` gọi `trim()` trước, rồi mới so với `^\d{1,3}([.,]\d{1,2})?$`, và giá trị phải nằm trong khoảng (0, 500]. `roundToIncrement` tính `Math.floor(kg / inc + 1e-9) * inc` cho `down` và `Math.round(kg / inc + 1e-9) * inc` cho `nearest`, rồi làm tròn kết quả tới 2 chữ số thập phân.
- [ ] **Step 4: Chạy để thấy test qua.** Run: `pnpm --filter @forge/engine test` → Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): add training domain types, constants, vn time and kg parsing`

### Task 2: Content: dụng cụ, danh mục bài tập tiếng Việt, plyometrics

**Files:**
- Create: `packages/content/package.json` (name `@forge/content`, private, type module, `exports: { ".": "./src/index.ts" }`, scripts.test `vitest run`, `dependencies: { "@forge/engine": "workspace:*", "zod": "^4.6.7" }`, `devDependencies: { "@types/node": "^26.6.5" }` giống apps/api và packages/db), rồi chạy `pnpm install`.
- Create: `packages/content/tsconfig.json` (`{ "extends": "../../tsconfig.base.json", "compilerOptions": { "types": ["node"] }, "include": ["src", "test", "scripts"] }`, giống `apps/api/tsconfig.json`; thiếu `types: ["node"]` thì `node:fs`, `fetch`, `URL` trong script báo TS2591/TS2304 và `pnpm typecheck` đỏ).
- Modify: `tsconfig.json` gốc, thêm `{ "path": "packages/content" }` vào `references` (sau `packages/engine`), theo Global Constraints (P6). Engine không bao giờ phụ thuộc `@forge/content`.
- Modify: `pnpm-lock.yaml` (do `pnpm install` cập nhật; commit kèm package.json, vì CI và Dockerfile chạy `pnpm install --frozen-lockfile`).
- Create: `packages/content/src/index.ts`, `packages/content/src/equipment.ts`, `packages/content/src/schema.ts`, `packages/content/src/exercises.json`, `packages/content/src/exercises.ts`, `packages/content/scripts/import-free-exercise-db.ts`, `packages/content/LICENSES.md`
- Test: `packages/content/test/catalog.test.ts`

**Interfaces:**
- Consumes: `Exercise`, `MovementPattern`, `Muscle` (Task 1).
- Produces:
  - `EQUIPMENT: Array<{ id: string; nameVi: string }>`, gồm: `barbell` "Thanh đòn", `squat_rack` "Khung squat", `bench` "Ghế phẳng", `incline_bench` "Ghế dốc", `dumbbells` "Tạ đơn", `cable` "Máy cáp", `lat_pulldown` "Máy kéo xô", `seated_row` "Máy kéo cáp ngồi", `leg_press` "Máy đạp đùi", `leg_extension` "Máy đá đùi", `leg_curl` "Máy móc đùi", `smith` "Máy Smith", `pullup_bar` "Xà đơn", `dip_bars` "Xà kép", `chest_press` "Máy đẩy ngực", `shoulder_press` "Máy đẩy vai", `pec_deck` "Máy ép ngực", `hack_squat` "Máy hack squat", `calf_machine` "Máy bắp chân", `ez_bar` "Thanh EZ", `kettlebell` "Tạ ấm", `plyo_box` "Bục nhảy", `bodyweight` "Không cần dụng cụ".
  - `FULL_GYM: ReadonlySet<string>` gồm mọi id ở trên.
  - `EXERCISES: readonly Exercise[]`; `exerciseById(id: string): Exercise | undefined`; `exerciseSchema` (zod), có cả trường `loadType` (`"external" | "bodyweight"`). Mọi bài plyometrics là `"bodyweight"`.
  - Các id bắt buộc phải có: `barbell-back-squat`, `barbell-bench-press`, `barbell-row`, `overhead-press`, `romanian-deadlift`, `lat-pulldown`, `dumbbell-bench-press`, `chest-press-machine`, `leg-press`, `seated-leg-curl`, `standing-calf-raise`, `dumbbell-lateral-raise`, `box-jump`, `broad-jump`, `pogo-hops`, `lateral-bound`, `squat-jump`.
- Nguồn dữ liệu:
  - free-exercise-db (Unlicense, ghim theo commit) chỉ dùng làm danh sách ứng viên và nguồn `nameEn`. Cơ, dụng cụ và thông số của từng bài ghi tay trong bảng override theo id (Step 3), không map từ trường của upstream. **Không lấy ảnh.**
  - Tên, `cuesVi` (2–5 gợi ý ngắn) và `nameVi` do người làm task tự viết bằng tiếng Việt. Mọi bài để `reviewed: false`.
  - Lõi khoảng 120 bài. Ghi nguồn và giấy phép vào `LICENSES.md`.

- [ ] **Step 1: Viết test lỗi**
```ts
// packages/content/test/catalog.test.ts
const REQUIRED_IDS = ["barbell-back-squat", "barbell-bench-press", "barbell-row", "overhead-press", "romanian-deadlift", "lat-pulldown", "dumbbell-bench-press", "chest-press-machine", "leg-press", "seated-leg-curl", "standing-calf-raise", "dumbbell-lateral-raise", "box-jump", "broad-jump", "pogo-hops", "lateral-bound", "squat-jump"] as const;
it("validates every exercise and keeps ids unique", () => {
  for (const e of EXERCISES) expect(exerciseSchema.safeParse(e).success).toBe(true);
  for (const e of EXERCISES) { expect(e.equipment.length).toBeGreaterThan(0); expect(e.nameEn).toBeTruthy(); }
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
it("curates delt heads and machine ids instead of upstream 'shoulders'/'machine'", () => {
  for (const e of EXERCISES) { expect(e.primary).not.toContain("shoulders"); expect(e.equipment).not.toContain("machine"); }
  expect(exerciseById("dumbbell-lateral-raise")!.primary).toEqual(["side_delts"]);
});
it("pins values later tasks depend on", () => {
  const bench = exerciseById("barbell-bench-press")!;
  expect(bench).toMatchObject({ incrementKg: 2.5, repRange: [6, 10], primary: ["chest"], pattern: "horizontal_push" });
  expect(bench.secondary).toContain("triceps");
  const hp = EXERCISES.filter((e) => e.pattern === "horizontal_push");
  expect(hp.filter((e) => e.defaultRank <= bench.defaultRank).map((e) => e.id)).toEqual(["barbell-bench-press"]);
  for (const e of hp) expect(e.primary).toContain("chest");
  for (const id of ["chest-press-machine", "dumbbell-bench-press"]) expect(exerciseById(id)).toMatchObject({ pattern: "horizontal_push", primary: ["chest"], secondary: bench.secondary });
  expect(exerciseById("chest-press-machine")!.equipment).toEqual(["chest_press"]);
  for (const e of hp.filter((x) => x.equipment.every((q) => q === "bodyweight"))) {
    expect(exerciseById("chest-press-machine")!.defaultRank).toBeLessThan(e.defaultRank);
    expect(e.longLengthBias).toBe(false);
    expect(e.skill).not.toBe(bench.skill);
  }
  expect(exerciseById("dumbbell-lateral-raise")).toMatchObject({ incrementKg: 2, repRange: [12, 25] });
  expect(exerciseById("leg-press")!.equipment).toEqual(["leg_press"]);
});
```
Nếu Task 6 test 2 đỏ vì điểm của bài thân trọng, sửa override trong catalog, không sửa luật chấm điểm. Mọi bài `horizontal_push` có cơ chính `chest`, nên test "explains a dropped item by the pain flag" ở Task 8 luôn có mục bị bỏ.
- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/content test` → Expected: FAIL.
- [ ] **Step 3: Viết script import và dữ liệu.** Script tải `dist/exercises.json` của free-exercise-db ở một commit cố định, chỉ để gợi ý ứng viên. Từ upstream, script chỉ ghi `id` và `nameEn`, rồi trộn với bảng override. Với mỗi id giữ lại, `primary`, `secondary`, mảng `equipment`, `pattern`, `riskClass`, `repRange`, `incrementKg`, `loadType` và `defaultRank` được ghi tay trong bảng override theo id đặt trong script. Không chép cơ phụ của upstream. Script ghi ra `exercises.json`. Viết thêm các bài plyometrics bằng tay (`loadType: "bodyweight"`). Riêng bắp chân và vai giữa: `repRange` [12, 25].
  - Chạy script bằng `node packages/content/scripts/import-free-exercise-db.ts` (Node ≥22.18 tự bỏ kiểu TypeScript, không thêm tsx). Ghi file xong thì chạy `pnpm exec biome format --write packages/content/src/exercises.json`.
  - `exercises.ts` import bằng `import data from "./exercises.json" with { type: "json" }` rồi `exerciseSchema.array().parse(data)`.
  - Test không chạy script và không gọi mạng.
- [ ] **Step 4: Chạy để thấy test qua.** Run: `pnpm --filter @forge/content test` → Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): add vietnamese exercise catalog and equipment list`

### Task 3: Engine: e1RM và chọn mức tạ

**Files:**
- Create: `packages/engine/src/e1rm.ts`
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./e1rm.ts"`.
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
    - Lấy trung vị của các set không phải set khởi động, có `loadKg` khác `null`, có RIR, và có r* ≤ 10.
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
  expect(loadForTarget(estimateE1rm(57.5, 7, 3)!, 7, 3, 2.5)).toBe(57.5);
});
it("ignores warm-ups and high-rep sets for the session e1RM", () => {
  const s = (reps: number, rir: number | null, warm = false) => ({ id: "x", sessionId: "s", exerciseId: "b", setIndex: 0, loadKg: 80, reps, rir, pain: null, isWarmup: warm, completedAt: "2026-10-28T00:00:00Z" });
  expect(sessionE1rm([s(8, 2), s(8, 2), s(5, 0, true), s(15, 3)])).toBeCloseTo(106.67, 2);
});
```
- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/engine test e1rm` → Expected: FAIL.
- [ ] **Step 3: Viết code.** Trên dòng công thức, thêm comment `// ponytail: Epley inverse; upgrade to Nuzzo REPS~%1RM tables if loads feel off`.
- [ ] **Step 4: Chạy để thấy test qua.** Run như trên → Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): add rir-adjusted e1rm and load selection`

### Task 4: Engine: chỉnh tạ giữa các hiệp và double progression

**Files:**
- Create: `packages/engine/src/autoreg.ts`, `packages/engine/src/progression.ts`
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./autoreg.ts"` và `"./progression.ts"`.
- Test: `packages/engine/test/autoreg.test.ts`, `packages/engine/test/progression.test.ts`, `packages/engine/test/fixtures.ts` (fixture `Exercise` viết tay)

**Interfaces:**
- Consumes: `estimateE1rm`, `sessionE1rm`, `declaredToE1rm`, `loadForTarget` (Task 3); `Exercise`, `Reason` (Task 1).
- Produces:
  - `targetRirFor(ex: Exercise): number`: bài đa khớp (pattern khác `isolation`, `core`, `plyometric`) là 2, còn lại là 1. Sau đó nâng lên mức sàn của loại bài nếu thấp hơn.
  - `adjustNextSetLoad(loadKg: number, targetRir: number, actualRir: number, reps: number, incrementKg: number): number`
    - Đặt Δ = actual − target.
    - reps > 12: giữ nguyên tạ.
    - |Δ| ≤ 1: giữ nguyên tạ.
    - Δ ≥ 2: nhân tạ với (1 + 0.025 × min(Δ, 4)).
    - Δ ≤ −2: nhân tạ với (1 − 0.025 × min(|Δ|, 4)).
    - Làm tròn theo kiểu `nearest`.
  - `interface LastPerformance { loadKg: number | null; repRange: [number, number]; targetRir: number; sets: SetLog[]; calibration: boolean; missStreak: number; afterBreak: boolean }`. `calibration` dùng ở nhánh hiệu chỉnh lại, `missStreak` dùng ở nhánh giảm tạ. `afterBreak` chỉ builder dùng (Task 8 bước 4), `nextPrescription` bỏ qua. Nguồn của từng trường: Task 13.
  - `nextPrescription(last: LastPerformance | null, ex: Exercise, declared: { loadKg: number; reps: number } | null): { loadKg: number | null; repRange: [number, number]; reason: Reason | null }`
    - Không có buổi trước, cũng không khai mức tạ: `loadKg = null`, reason `calibration.first_set`.
    - Không có buổi trước, có khai mức tạ: `e = declaredToE1rm(...)`. `e` là `null` thì xử lý như không khai (`calibration.first_set`). Không thì `loadKg = loadForTarget(e, ex.repRange[0], targetRirFor(ex), ex.incrementKg)`, `repRange = ex.repRange`, reason `calibration.first_set` `{ e1rm }` (e làm tròn 0.1). Bài này đã có tạ thật nên không hỏi hiệu chỉnh: Task 8 và Task 18 coi là hiệu chỉnh khi bài `loadType = "external"` có `loadKg = null` (bài bodyweight có `loadKg = null` nhưng không phải hiệu chỉnh).
    - `last.calibration = true` (buổi trước là buổi hiệu chỉnh của bài này): `e = sessionE1rm(last.sets)`. Nếu `e` khác `null` thì `loadKg = loadForTarget(e, ex.repRange[0], targetRirFor(ex), ex.incrementKg)`. Nếu `e` là `null` (mọi set có r* > 12, tức tạ hiệu chỉnh nhẹ) thì `e = last.loadKg × (1 + 12/30)` và `loadKg = Math.max(loadForTarget(e, ex.repRange[0], targetRirFor(ex), ex.incrementKg), last.loadKg)`: không bao giờ kê thấp hơn mức vừa làm được hơn 12 lần. `repRange = ex.repRange`, reason `calibration.first_set` `{ e1rm }` (làm tròn 0.1). Chỉ kích hoạt khi `calibration`, không kích hoạt chỉ vì e1RM lệch.
    - Mọi set làm việc đạt ≥ đầu trên của dải lần, với RIR ≥ mục tiêu:
      - Nếu `incrementKg / loadKg ≤ 0.10`: cộng thêm `incrementKg` (reason `progression.double`, params `{ from, to }`).
      - Nếu không: giữ nguyên tạ và tăng đầu trên của dải lần thêm 1, tối đa `ex.repRange[1] + 3` (reason `progression.reps_first`).
      - Khi đầu trên đã chạm `ex.repRange[1] + 3` mà vẫn đạt: cộng `incrementKg` và đưa dải lần về `ex.repRange`.
    - Quá nửa số set làm việc thấp hơn đầu dưới của dải lần: nếu `last.missStreak ≥ 2` thì nhân tạ với 0.95, làm tròn xuống (reason `progression.decrease`). Hụt lần đầu thì giữ nguyên tạ, `reason: null`.
    - Ưu tiên cao nhất: buổi trước có set nào đau từ 3 trở lên thì giữ nguyên tạ, không tăng (reason `pain.light`, params `{ pain }`). Mức đau từ 6 trở lên còn đi vào `painFlags` ở Task 13, nên bài đó sẽ bị đổi.
    - Các trường hợp còn lại: giữ nguyên, `reason: null`.
    - Thứ tự ưu tiên: đau (`pain.light`) > hiệu chỉnh lại (`calibration.first_set`) > tăng (`progression.double` / `progression.reps_first`) > giảm (`progression.decrease`) > giữ nguyên. Nhánh giữ nguyên và nhánh hụt lần đầu trả `reason: null`. Không thêm `RuleId` mới cho "giữ nguyên".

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
  expect(nextPrescription(last(80, [10, 9, 8], 2), bench, null).reason).toBeNull();
});
it("progresses reps first when the next step is over 10%", () => {
  const r = nextPrescription(last(8, [25, 25, 25], 1, [12, 25]), lateralRaise /* incrementKg 2 */, null);
  expect(r).toMatchObject({ loadKg: 8, repRange: [12, 26], reason: { ruleId: "progression.reps_first" } });
});
it("holds after one missed session and backs off 5% after two", () => {
  expect(nextPrescription(last(80, [5, 5, 4], 2), bench, null).loadKg).toBe(80);
  expect(nextPrescription(last(80, [5, 5, 4], 2, [6, 10], null, { missStreak: 2 }), bench, null)).toMatchObject({ loadKg: 75, reason: { ruleId: "progression.decrease" } });
});
it("re-prescribes from the calibration set instead of adding 2.5 kg", () => {
  expect(nextPrescription(last(60, [15], 3, [6, 10], null, { calibration: true }), bench, null)).toMatchObject({ loadKg: 65, repRange: [6, 10], reason: { ruleId: "calibration.first_set" } });
}); // r* = 18 > 12 → sessionE1rm null → 60 × 1.4 = 84 → 84 / (1 + 8/30) = 66.3 → 65 → max(65, 60) = 65
it("never re-prescribes below a light high-rep calibration load", () => {
  expect(nextPrescription(last(8, [20], 2, [12, 25], null, { calibration: true }), lateralRaise, null)).toMatchObject({ loadKg: 8, repRange: [12, 25], reason: { ruleId: "calibration.first_set" } });
}); // r* 22 → 11.2 → 7.81 → 6 < 8 → giữ 8
it("holds the load when the last session hurt (pain 3-5)", () => {
  expect(nextPrescription(last(80, [10, 10, 10], 2, [6, 10], 4), bench, null)).toMatchObject({ loadKg: 80, reason: { ruleId: "pain.light" } });
});
it("never invents a load for a brand-new lifter", () => {
  expect(nextPrescription(null, bench, null)).toMatchObject({ loadKg: null, reason: { ruleId: "calibration.first_set" } });
  expect(nextPrescription(null, bench, { loadKg: 80, reps: 8 }).loadKg).toBe(82.5); // e1RM 106.67 → 6 reps @2 → 84.2 → down to 82.5
  expect(nextPrescription(null, bench, { loadKg: 80, reps: 12 })).toMatchObject({ loadKg: null, reason: { ruleId: "calibration.first_set" } });
});
```
Helper `last(load, repsPerSet, rir, range = [6, 10], pain = null, over: Partial<LastPerformance> = {})` sinh `LastPerformance` từ các set làm việc; mặc định `calibration: false`, `afterBreak: false`, `missStreak` = 1 khi quá nửa set dưới dải và = 0 khi không. `bench`, `lateralRaise` và `byId` là fixture `Exercise` viết tay trong `packages/engine/test/fixtures.ts`, cùng giá trị đã chốt ở Task 2.
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua (`pnpm --filter @forge/engine test`).
- [ ] **Step 5: Commit** `feat(engine): add intra-session autoregulation and double progression`

### Task 5: Engine: khối lượng tuần theo set phân số

**Files:**
- Create: `packages/engine/src/volume.ts`
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./volume.ts"`.
- Test: `packages/engine/test/volume.test.ts`

**Interfaces:**
- Consumes: `SetLog`, `PlannedSession`, `Exercise`, `Muscle`, hằng số dải khối lượng (Task 1).
- Produces:
  - `fractionalSetsFromLogs(sets: SetLog[], byId: (id: string) => Exercise | undefined, from: Date, to: Date): Partial<Record<Muscle, number>>`
  - `fractionalSetsFromPlans(plans: PlannedSession[], byId: (id: string) => Exercise | undefined): Partial<Record<Muscle, number>>`: không tính bài plyometrics.
  - `volumeBand(level: Level, kind: "major" | "minor"): { min: number; max: number }`: nhóm cơ lớn lấy đúng dải của level; nhóm cơ nhỏ lấy `{ min: 6, max: <max của level> }` (quyết định [Claude] ở spec §8.2).

- [ ] **Step 1: Viết test lỗi**
```ts
it("counts primary as 1 and secondary as 0.5, skipping warm-ups, junk and out-of-window sets", () => {
  const sets = [log("barbell-bench-press", 2), log("barbell-bench-press", 2), log("barbell-bench-press", 2), log("barbell-bench-press", 2, true), log("barbell-bench-press", 5), log("barbell-bench-press", 2, false, "2026-10-01T00:00:00Z")];
  const v = fractionalSetsFromLogs(sets, byId, new Date("2026-10-26T00:00:00Z"), new Date("2026-11-02T00:00:00Z"));
  expect(v.chest).toBe(3);
  expect(v.triceps).toBe(1.5);
});
it("gives minor muscles a floor of 6", () => {
  expect(volumeBand("intermediate", "major")).toEqual({ min: 10, max: 16 });
  expect(volumeBand("intermediate", "minor")).toEqual({ min: 6, max: 16 });
});
```
`byId` lấy từ `packages/engine/test/fixtures.ts` (Task 4); fixture bench có `primary: ["chest"]` và `secondary` có `triceps`.
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add fractional weekly volume and bands`

### Task 6: Engine: xếp hạng bài thay thế

**Files:**
- Create: `packages/engine/src/substitution.ts`
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./substitution.ts"`.
- Test: `packages/content/test/substitution.test.ts` (cần catalog thật; import engine qua `@forge/engine`)

**Interfaces:**
- Produces: `rankSubstitutes(target: Exercise, catalog: readonly Exercise[], ctx: { equipment: ReadonlySet<string>; painFlags: ReadonlySet<Muscle>; goal: Goal }, limit = 3): Array<{ exerciseId: string; score: number; reasonVi: string }>`. Task 8 gọi với `limit = catalog.length` rồi mới lọc bài đã có trong buổi, vì 3 bài đầu thường đã nằm trong buổi.
- Lọc trước:
  - Bỏ chính bài đang thay.
  - Chỉ giữ bài có đủ dụng cụ.
  - Bỏ bài mà cơ chính dính `painFlags`.
  - Chỉ giữ bài liên quan: cùng kiểu chuyển động, hoặc Jaccard(cơ chính) > 0.
  - Bài plyometrics chỉ thay bằng bài plyometrics; bài không phải plyometrics không bao giờ được thay bằng bài plyometrics (`(c.pattern === "plyometric") === (target.pattern === "plyometric")`).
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
  - "Bài thay thế gần nhất": các bài còn lại đã qua bước lọc liên quan.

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
it("keeps plyometrics and loaded lifts apart", () => {
  const ctx = { equipment: FULL_GYM, painFlags: new Set<Muscle>(), goal: "recomp" as const };
  const p = rankSubstitutes(exerciseById("box-jump")!, EXERCISES, ctx, 10);
  expect(p.length).toBeGreaterThan(0);
  for (const x of p) expect(exerciseById(x.exerciseId)!.pattern).toBe("plyometric");
  for (const x of rankSubstitutes(exerciseById("leg-press")!, EXERCISES, ctx, 10)) expect(exerciseById(x.exerciseId)!.pattern).not.toBe("plyometric");
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add exercise substitution ranking`

### Task 7: Engine: chững, deload, quay lại sau nghỉ dài, đèn đau

**Files:**
- Create: `packages/engine/src/fatigue.ts`
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./fatigue.ts"`.
- Test: `packages/engine/test/fatigue.test.ts`

**Interfaces:**
- Produces:
  - `detectStall(points: Array<{ date: string; e1rm: number }>, adherence: number): boolean`
    - Sắp các điểm theo ngày. Cần ít nhất 4 điểm: 3 điểm gần nhất cộng ít nhất 1 điểm trước đó.
    - `best` = giá trị lớn nhất trong các điểm trước 3 điểm cuối. `recent` = trung vị của 3 điểm cuối.
    - Là chững khi đủ cả ba điều kiện: `recent < best × 1.01`; khoảng từ điểm đầu tiên tới điểm cuối ≥ 14 ngày; `adherence ≥ 0.8`.
  - `deloadDue(x: { weeksSinceDeload: number; level: Level; stalledMainLifts: number; jointPain: boolean; fatigue: boolean }): { due: boolean; reason: "deload.scheduled" | "deload.reactive" | null }`
    - Theo lịch: `weeksSinceDeload ≥ DELOAD_EVERY_WEEKS[level]` → reason `deload.scheduled`.
    - Phản ứng: `stalledMainLifts ≥ 2` và đang có (`jointPain` hoặc `fatigue`) → reason `deload.reactive`.
  - `applyDeload(s: PlannedSession): PlannedSession`
    - Số set nhân 0.6, làm tròn, tối thiểu 1.
    - RIR mục tiêu cộng 2, tối thiểu 3. Set có `targetRir = null` (chỉ bài plyo) giữ `null`; mọi set khác, kể cả bài thân trọng, đều cộng.
    - Giữ nguyên tạ. Đặt `deload: true`.
  - `breakAdjustment(daysSinceLast: number): { loadFactor: number; volumeFactor: number; rirDelta: number; weeks: number; restartNovice: boolean }`
    - < 14 ngày: không đổi.
    - ≥ 14 ngày: `{ 0.9, 1, +1, 1 tuần }`.
    - ≥ 28 ngày: `{ 0.8, 0.7, +1, 2 tuần }`.
    - ≥ 90 ngày: `restartNovice: true`.
  - `painLight(during: number, nextMorning: number | null, risingWeekly: boolean): "green" | "amber" | "red"`
    - `nextMorning !== null && nextMorning > during`, hoặc `risingWeekly`: đỏ.
    - Trên 5: đỏ.
    - 3–5: vàng.
    - 0–2: xanh.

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
  expect([painLight(1, null, false), painLight(4, 2, false), painLight(4, 5, false), painLight(6, null, false), painLight(3, 3, true), painLight(2, 4, false)]).toEqual(["green", "amber", "red", "red", "red", "red"]);
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add stall, deload, return-from-break and pain rules`

### Task 8: Engine: mẫu giáo án và dựng buổi tập

**Files:**
- Create: `packages/engine/src/templates.ts`, `packages/engine/src/builder.ts`
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./templates.ts"` và `"./builder.ts"`.
- Test: `packages/content/test/builder.test.ts` (cần catalog thật; import engine qua `@forge/engine`)

**Interfaces:**
- Consumes: Task 1 → 5; `rankSubstitutes` (Task 6); `applyDeload` và `breakAdjustment` (Task 7).
- Produces:
  - `TEMPLATES: Record<TemplateKey, { slots: SessionSlot[] }>` với `SessionSlot = { key: string; nameVi: string; lowerBody: boolean; items: Array<{ role: "main" | "secondary" | "accessory"; pattern?: MovementPattern; muscle?: Muscle; sets: Record<Level, number> }> }`
    - `ul4`: `upper_a` "Thân trên A", `lower_a` "Thân dưới A", `upper_b` "Thân trên B", `lower_b` "Thân dưới B".
    - `ulppl5`: `upper` "Thân trên", `lower` "Thân dưới", `push` "Đẩy", `pull` "Kéo", `legs` "Chân".
    - Mục 0 của `upper_a` (ul4) và `upper` (ulppl5) là `{ role: "main", pattern: "horizontal_push" }` (Task 8, 13 và 20 cần bench ở `upper_a:0`).
  - `templateForDays(days: 4 | 5): TemplateKey`
  - `interface BuildSessionInput { templateKey: TemplateKey; slotKey: string; level: Level; goal: Goal; minutesAvailable: number; equipment: ReadonlySet<string>; catalog: readonly Exercise[]; lastPerformance: ReadonlyMap<string, LastPerformance>; lastExerciseForItem: ReadonlyMap<string, string>; declaredLoads: ReadonlyMap<string, { loadKg: number; reps: number }>; painFlags: ReadonlySet<Muscle>; plyoSessionsThisWeek: number; hoursSinceLastSport: number | null; readiness: Readiness; deloadReason: "deload.scheduled" | "deload.reactive" | null; breakDays: number | null; moderateOnly: boolean; stallActions: ReadonlyMap<string, "reduce" | "swap"> }`
    - Key của `lastExerciseForItem` là `itemKey` (Task 1). Builder ghi `itemKey` vào mọi `PlannedExercise`.
    - Key của `lastPerformance` và `declaredLoads` là `exerciseId`. Key của `stallActions` là `itemKey`.
  - `buildSession(input: BuildSessionInput): PlannedSession`
- Thuật toán (test không bắt buộc hết được, nên ghi ra đây):
  1. **Chọn bài cho từng mục.**
     - Ưu tiên bài lần trước đã dùng ở đúng mục đó, nếu bài vẫn còn dụng cụ và không dính cờ đau. Nếu không, lấy bài có `defaultRank` nhỏ nhất trong số bài khớp `pattern` (hoặc `muscle` với mục isolation), có dụng cụ và không dính cờ đau.
     - Loại các bài đã được chọn cho mục trước trong cùng buổi.
     - `stallActions` là `swap` cho mục đó, chỉ khi `deloadReason = null`: chọn bài đầu tiên của `rankSubstitutes(ex, catalog, ctx, catalog.length)` chưa có trong buổi, thay cho `lastExerciseForItem`, bắt đầu hiệu chỉnh, reason `stall.detected` `{ step: "swap" }`.
     - Không tìm được bài nào thì bỏ mục đó. Nếu có bài khớp dụng cụ nhưng bị loại vì cờ đau, gắn reason `pain.light` `{ muscle }`. Không thì gắn `equipment.missing`.
  2. **Số set** lấy theo `item.sets[level]`.
     - `readiness = "amber"`: nhân với 0.8, làm tròn; bài chính tối thiểu 2 set, bài khác tối thiểu 1 set. Gắn reason `readiness.adjusted`.
     - `readiness = "red"`, `deloadReason ≠ null` và khoảng nghỉ dài KHÔNG xử lý ở đây mà ở bước 4b, sau khi đã có tạ. Riêng `b.restartNovice` (bước 4) thì số set ở bước này lấy theo `novice` cho mọi buổi trong cửa sổ quay lại.
  3. **Khối plyometrics.** Thêm 2 bài plyometrics ở đầu buổi (vai trò `plyo`, 3 set × [3, 5] lần, không tạ, không RIR, nghỉ 90 giây), khi thỏa đủ các điều kiện:
     - buổi thân dưới (`lowerBody`);
     - `plyoSessionsThisWeek < 2`;
     - `readiness ≠ "red"`;
     - `hoursSinceLastSport` là `null` hoặc ≥ 24;
     - `moderateOnly = false`.

     Nếu buổi thân dưới mà không thêm được thì gắn reason `plyo.skipped`.
  4. **Mức tạ và RIR.**
     - Bài `loadType = "bodyweight"`: không gọi `nextPrescription`, `loadKg = null`, `targetReps = ex.repRange`, không gắn `calibration.first_set` (kể cả khi `b.restartNovice`). Bài bodyweight không phải plyo có `targetRir = targetRirFor(ex)` ở mọi set (không áp quy tắc RIR 3 của hiệu chỉnh, vì không hiệu chỉnh). Bài plyo giữ `targetRir = null` và `targetReps = [3, 5]`.
     - Bài còn lại: mức tạ lấy từ `nextPrescription(lastPerformance.get(exerciseId), ex, declaredLoads.get(exerciseId))`; builder chỉ push `reason` vào `PlannedExercise.reasons` khi khác `null`. RIR mục tiêu lấy từ `targetRirFor`, trừ khi bài đang hiệu chỉnh (bài `loadType = "external"` có `loadKg = null` sau thứ tự ghi đè, dù nguyên nhân là chưa có lịch sử, `b.restartNovice` hay `stall.detected` `{ step: "swap" }`): khi đó MỌI set của bài có `targetRir = Math.max(targetRirFor(ex), 3)` (spec §8.2; khớp dòng "RIR mục tiêu 3" ở Task 18). Quy tắc RIR này áp khi các gạch đầu dòng còn lại của bước 4 đã chốt `loadKg`, và trước bước 4b, nên deload, nghỉ dài và `moderateOnly` chồng lên giá trị này.
     - Buổi deload (`deloadReason ≠ null`) mà có `last`: không tăng tạ. Dùng `loadKg = last.loadKg`, `repRange = last.repRange`.
     - `stallActions` là `reduce` cho mục, chỉ khi `deloadReason = null`: tạ = `roundToIncrement(last.loadKg × 0.9, incrementKg, "down")`, reason `stall.detected` `{ step: "reduce" }`.
     - Nếu có `breakDays`, đặt `b = breakAdjustment(breakDays)`. Phần tạ chỉ áp cho bài có `last` mà `last.afterBreak = false` (bài chưa tập lại sau nghỉ):
       - nhân tạ với `b.loadFactor`, làm tròn xuống theo `incrementKg`;
       - nếu `b.restartNovice` thì `loadKg = null` và reason `calibration.first_set` (về hiệu chỉnh).
       - Bài đã tập lại sau nghỉ (`last.afterBreak = true`) thì tạ theo `nextPrescription` bình thường, không nhân `b.loadFactor` lần nữa và không hiệu chỉnh lại.
     - **Thứ tự ghi đè tạ và reason** (áp cho bài không phải bodyweight/plyo). (1) Bài phải hiệu chỉnh (`b.restartNovice` với bài có `last` mà `last.afterBreak = false`, hoặc `stall.detected` `{ step: "swap" }`): `loadKg = null`. (2) Không thì nếu `deloadReason ≠ null` và có `last`: `loadKg = last.loadKg`. (3) Không thì nếu `stallActions` là `reduce`: `last.loadKg × 0.9`, làm tròn xuống. (4) Không thì dùng `loadKg` của `nextPrescription`. Sau đó, nếu có `breakDays`, `loadKg ≠ null` và `last.afterBreak = false`, nhân kết quả với `b.loadFactor`, làm tròn xuống. Khi (1), (2), (3) hoặc `b.loadFactor` đã đổi `loadKg` so với `nextPrescription`, bỏ reason `progression.*` và `calibration.first_set` `{ e1rm }` mà `nextPrescription` trả, giữ `pain.light`, rồi gắn reason của nhánh vừa ghi đè; nhánh (1) gắn cả `calibration.first_set` (không params) lẫn reason của nhánh. Buổi deload bỏ qua `stallActions` và không gắn `stall.detected`.
     - **4b. Sau khi mọi bài đã có tạ** (vẫn trước bước 6), áp đúng thứ tự sau lên `PlannedSession` đã dựng:
       1. `deloadReason ≠ null`: gọi `applyDeload` và gắn `deloadReason` vào `reasons` cấp buổi (`PlannedSession.reasons`). Chỉ do `readiness = "red"`: vẫn gọi `applyDeload` nhưng gắn `readiness.adjusted` cấp buổi, không gắn `deload.*`.
       2. Có `breakDays`: nhân số set với `b.volumeFactor` (làm tròn, tối thiểu 1) và cộng `b.rirDelta` vào RIR mục tiêu (set có `targetRir = null`, chỉ bài plyo, giữ `null`; mọi set khác, kể cả bài thân trọng, đều cộng), cho mọi buổi trong cửa sổ quay lại; gắn reason `break.return` `{ days, loadFactor }` cấp buổi.
       3. `moderateOnly = true`: mọi bài có RIR mục tiêu ≥ 3.
       4. Cuối cùng, mỗi bài có RIR mục tiêu gắn reason `rir.target` `{ rir }` với `targetRir` cuối cùng của hiệp đầu, để "Vì sao?" khớp số trên màn hình.
  5. **Thời gian nghỉ:** bài chính và bài phụ dạng đa khớp 120 giây; bài đơn khớp 90 giây.
  6. **Ước tính thời gian buổi:** `5 + Σbài 1 + Σset (40 + nghỉ)/60` phút. Khi vượt `minutesAvailable`, cắt dần theo thứ tự đến khi vừa:
     1. khối plyometrics còn 1 bài × 2 set;
     2. bài accessory về 2 set, bắt đầu từ cuối;
     3. bài phụ về 2 set;
     4. bỏ bài accessory, bắt đầu từ cuối;
     5. bài chính về 3 set;
     6. bỏ khối plyometrics.

     Có cắt thì gắn reason `time.boxed`. Nhóm cơ nào mất ≥ 1 set phân số vì cắt thì gắn thêm `volume.band` `{ muscle }`.
  7. **Bài thay thế:** `substitutes = rankSubstitutes(ex, catalog, ctx, catalog.length).map((x) => x.exerciseId).filter((id) => !idsTrongBuổi.has(id)).slice(0, 3)`.
- Số set trong mẫu do người làm task chỉnh sao cho các test về khối lượng dưới đây đều qua, ở cả 90 phút không plyo lẫn 60 phút có plyo.

- [ ] **Step 1: Viết test lỗi**
```ts
const base = (over: Partial<BuildSessionInput> = {}): BuildSessionInput => ({ templateKey: "ul4", slotKey: "upper_a", level: "intermediate", goal: "recomp", minutesAvailable: 90, equipment: FULL_GYM, catalog: EXERCISES, lastPerformance: new Map(), lastExerciseForItem: new Map(), declaredLoads: new Map(), painFlags: new Set(), plyoSessionsThisWeek: 0, hoursSinceLastSport: null, readiness: "green", deloadReason: null, breakDays: null, moderateOnly: false, stallActions: new Map(), ...over });
const expectInBands = (week: PlannedSession[]) => {
  const v = fractionalSetsFromPlans(week, exerciseById);
  for (const m of MAJOR_MUSCLES) { expect(v[m]).toBeGreaterThanOrEqual(10); expect(v[m]).toBeLessThanOrEqual(16); }
  for (const m of MINOR_MUSCLES) { expect(v[m]).toBeGreaterThanOrEqual(6); expect(v[m]).toBeLessThanOrEqual(16); }
  for (const s of week) for (const [, n] of Object.entries(fractionalSetsFromPlans([s], exerciseById))) expect(n).toBeLessThanOrEqual(10);
  for (const m of [...MAJOR_MUSCLES, ...MINOR_MUSCLES]) expect(week.filter((s) => (fractionalSetsFromPlans([s], exerciseById)[m] ?? 0) > 0).length).toBeGreaterThanOrEqual(2);
};

it("fits the available minutes and starts upper days with a main lift", () => {
  const s = buildSession(base({ minutesAvailable: 45 }));
  expect(s.estimatedMinutes).toBeLessThanOrEqual(45);
  expect(s.exercises[0].role).toBe("main");
});
it.each(["ul4", "ulppl5"] as const)("keeps an intermediate week of %s inside the volume bands", (t) => {
  expectInBands(TEMPLATES[t].slots.map((slot) => buildSession(base({ templateKey: t, slotKey: slot.key, plyoSessionsThisWeek: 2 }))));
});
it.each(["ul4", "ulppl5"] as const)("keeps an intermediate week of %s inside the bands at 60 minutes with plyometrics", (t) => {
  let plyo = 0;
  const week = TEMPLATES[t].slots.map((slot) => { const s = buildSession(base({ templateKey: t, slotKey: slot.key, minutesAvailable: 60, plyoSessionsThisWeek: plyo })); if (s.exercises.some((e) => e.role === "plyo")) plyo++; return s; });
  expectInBands(week);
});
it("adds a plyometric block to lower days only when allowed", () => {
  const roles = (o: Partial<BuildSessionInput>) => buildSession(base({ slotKey: "lower_a", ...o })).exercises.map((e) => e.role);
  expect(roles({}).slice(0, 2)).toEqual(["plyo", "plyo"]);
  expect(roles({ plyoSessionsThisWeek: 2 })).not.toContain("plyo");
  expect(roles({ hoursSinceLastSport: 10 })).not.toContain("plyo");
  expect(roles({ moderateOnly: true })).not.toContain("plyo");
});
it("gives plyometrics no load, no RIR and no calibration prompt", () => {
  const p = buildSession(base({ slotKey: "lower_a" })).exercises.filter((e) => e.role === "plyo");
  for (const e of p) {
    expect(e.sets.every((s) => s.loadKg === null && s.targetRir === null)).toBe(true);
    expect(e.reasons.map((r) => r.ruleId)).not.toContain("calibration.first_set");
  }
});
it("asks for calibration instead of inventing loads for a new lifter", () => {
  const main = buildSession(base()).exercises.find((e) => e.role === "main")!;
  expect(main.sets[0].loadKg).toBeNull();
  expect(main.reasons.map((r) => r.ruleId)).toContain("calibration.first_set");
  expect(main.sets.every((s) => s.targetRir === 3)).toBe(true);
});
it("keeps last time's exercise for the same slot item", () => {
  const s = buildSession(base({ lastExerciseForItem: new Map([["upper_a:0", "dumbbell-bench-press"]]) }));
  expect(s.exercises[0].exerciseId).toBe("dumbbell-bench-press");
});
it("never repeats an exercise inside one session", () => {
  for (const slot of TEMPLATES.ul4.slots) {
    const s = buildSession(base({ slotKey: slot.key }));
    const ids = s.exercises.map((e) => e.exerciseId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of s.exercises) for (const sub of e.substitutes) expect(ids).not.toContain(sub);
  }
});
it("explains a dropped item by the pain flag, not missing equipment", () => {
  const s = buildSession(base({ painFlags: new Set(["chest"]) }));
  expect(s.reasons.map((r) => r.ruleId)).toContain("pain.light");
});
it("eases a return after 30 days off", () => { /* lastPerformance bench 80 kg, afterBreak false (nextPrescription giữ 80), breakDays 30 → tạ 62.5 (80 × 0.8 = 64, làm tròn xuống), số set = round(sets × 0.7), reasons có break.return */ });
it("keeps RIR at 3 or more for a moderate-only lifter", () => { /* moderateOnly true → mọi set có targetRir ≠ null đều ≥ 3; mọi reason rir.target có params.rir bằng sets[0].targetRir của bài đó */ });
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
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./queue.ts"`.
- Test: `packages/engine/test/queue.test.ts`

**Interfaces:**
- Consumes: `TEMPLATES` (Task 8), `hoursBetween` (Task 1).
- Produces: `nextSlotKey(x: { templateKey: TemplateKey; cycleSlotKey: string | null; lastHeavySportEndedAt: Date | null; now: Date }): { slotKey: string; reasons: Reason[] }`
  - `cycleSlotKey` là slot của buổi `done` gần nhất được làm đúng lượt: buổi thay thế có reason `sport.no_heavy_lower` trong `plan` không đẩy vòng (Task 13 lấy giá trị này và có test cho nó).
  - Lấy buổi kế tiếp theo vòng, tính từ `cycleSlotKey`.
  - Nếu buổi đó là thân dưới và buổi thể thao nặng gần nhất (`lastHeavySportEndedAt`) kết thúc chưa đến 24 giờ: lấy buổi không phải thân dưới gần nhất trong vòng, gắn reason `sport.no_heavy_lower`.

- [ ] **Step 1: Viết test lỗi**
```ts
const football = new Date("2026-10-27T13:00:00Z"); // 20:00 +07
it("rotates through ul4 and starts at upper_a", () => {
  expect(nextSlotKey({ templateKey: "ul4", cycleSlotKey: null, lastHeavySportEndedAt: null, now: football }).slotKey).toBe("upper_a");
  expect(nextSlotKey({ templateKey: "ul4", cycleSlotKey: "upper_a", lastHeavySportEndedAt: null, now: football }).slotKey).toBe("lower_a");
});
it("skips lower days within 24h after a match, in Vietnam time", () => {
  const morning = new Date("2026-10-27T23:00:00Z"); // 06:00 +07 next day, 10h later
  const r = nextSlotKey({ templateKey: "ul4", cycleSlotKey: "upper_a", lastHeavySportEndedAt: football, now: morning });
  expect(r.slotKey).toBe("upper_b");
  expect(r.reasons[0].ruleId).toBe("sport.no_heavy_lower");
  expect(nextSlotKey({ templateKey: "ul4", cycleSlotKey: "upper_a", lastHeavySportEndedAt: football, now: new Date("2026-10-28T14:00:00Z") }).slotKey).toBe("lower_a");
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add session rotation with post-sport lower-body guard`

### Task 10: Engine sàng lọc an toàn và thẻ bằng chứng "Vì sao?"

**Files:**
- Create: `packages/engine/src/screening.ts`, `packages/content/src/evidence.ts`, `packages/content/src/explain.ts`
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./screening.ts"`.
- Modify: `packages/content/src/index.ts`: thêm `export * from "./evidence.ts"` và `"./explain.ts"` (Task 19 cần `explain`).
- Test: `packages/engine/test/screening.test.ts`, `packages/content/test/evidence.test.ts`

**Interfaces:**
- Produces:
  - `interface ScreeningAnswers { age: number; exercisesRegularly: boolean; knownDisease: boolean; symptoms: boolean; pregnantOrBreastfeeding: boolean; insulinOrSulfonylurea: boolean; kidneyDisease: boolean }`
  - `screen(a: ScreeningAnswers, attestedClearance: boolean): { status: "clear" | "see_doctor" | "blocked"; limits: { noCalorieDeficit: boolean; deficitCapMild: boolean; noHighProtein: boolean; moderateOnly: boolean; startNovice: boolean } }`
    - Tuổi < 18: `blocked`.
    - Có triệu chứng: `see_doctor`.
    - Có bệnh đã biết và không tập đều: `see_doctor`.
    - `see_doctor` kèm `attestedClearance`: chuyển thành `clear`.
    - Tập đều, có bệnh đã biết, không triệu chứng và chưa có `attestedClearance`: `status: "clear"`, `moderateOnly: true`. Có `attestedClearance` thì `moderateOnly: false`.
    - Không tập đều: `startNovice: true`.
    - Cờ giới hạn: thai kỳ hoặc cho con bú → `noCalorieDeficit`; insulin hoặc sulfonylurea mà chưa xác nhận → `deficitCapMild`; bệnh thận → `noHighProtein`.
  - `interface EvidenceCard { ruleId: RuleId; titleVi: string; bodyVi: string; sources: Array<{ citation: string; doi?: string; pmid?: string; strength: "strong" | "moderate" | "weak" | "heuristic" }> }`
  - `CARDS: readonly EvidenceCard[]`
  - `explain(r: Reason): { titleVi: string; bodyVi: string; sources: EvidenceCard["sources"] }`: thay các chỗ `{tham_so}` trong `bodyVi` bằng giá trị trong `r.params`. Câu nào còn placeholder không có trong `r.params` thì bỏ cả câu đó; không bao giờ trả về chữ có `{…}`. Tham số `muscle` hiển thị bằng tên tiếng Việt của nhóm cơ (`MUSCLE_VI`).
  - `MUSCLE_VI: Record<Muscle, string>` trong `explain.ts` (ví dụ `chest` "ngực", `side_delts` "vai giữa"), dùng cho `pain.light` `{ muscle }` và `volume.band` `{ muscle }`.
- Nội dung thẻ:
  - Mỗi `RuleId` có đúng một thẻ.
  - Trích dẫn và DOI/PMID lấy từ `docs/research/02-thuat-toan-dua-tren-bang-chung.md` và `docs/research/raw/training-science.md`, chọn những nguồn đã qua kiểm chứng: Pelland 2026, Robinson 2024, Schoenfeld 2017, Singer 2024, Plotkin 2022, Helms 2018, Halperin 2022, Bell 2023, Haugen 2023, Silbernagel 2007, Riebe 2015, Schumann 2022, Bosquet 2013, Reynolds 2006.
  - Thẻ cho các ngưỡng tự đặt thì ghi `strength: "heuristic"`.
  - Cùng một `ruleId` có thể đến với params khác nhau (`pain.light` có `{ pain }` từ Task 4 và `{ muscle }` từ Task 8; `calibration.first_set` có hoặc không có `{ e1rm }`). Mỗi placeholder đặt trong câu riêng, để `explain` bỏ được câu đó; `{e1rm}` của `calibration.first_set` chỉ là thông tin phụ (con số chính hiện ở SetRow). Thẻ `calibration.first_set` dùng cho ba trường hợp: chưa có mức tạ, kê lại từ set hiệu chỉnh, và kê từ mức tạ khai báo. Vì vậy mọi câu không có placeholder phải đúng trong cả ba trường hợp, không câu nào nói "chưa có mức tạ". Lời nhắc hiệu chỉnh nằm ở SetRow (Task 18).
  - Thẻ `progression.double` phải có ít nhất một nguồn có DOI (Task 19 và Task 20 bước 7 cần).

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
  expect(screen({ ...ok, knownDisease: true }, false)).toMatchObject({ status: "clear", limits: { moderateOnly: true } });
  expect(screen({ ...ok, knownDisease: true }, true).limits.moderateOnly).toBe(false);
  expect(screen({ ...ok, exercisesRegularly: false }, false).limits.startNovice).toBe(true);
});
it("has exactly one sourced card per rule id and fills params", () => {
  expect(new Set(CARDS.map((c) => c.ruleId)).size).toBe(ALL_RULE_IDS.length);
  for (const c of CARDS) for (const s of c.sources) expect(Boolean(s.doi || s.pmid) || s.strength === "heuristic").toBe(true);
  for (const c of CARDS) { expect(c.sources.length).toBeGreaterThanOrEqual(1); expect(c.sources.length).toBeLessThanOrEqual(2); }
  expect(explain({ ruleId: "progression.double", params: { from: 80, to: 82.5 } }).bodyVi).toContain("82.5");
  expect(explain({ ruleId: "progression.double", params: { from: 80, to: 82.5 } }).bodyVi).not.toMatch(/\{\w+\}/);
  expect(CARDS).toHaveLength(ALL_RULE_IDS.length);
  expect(CARDS.find((c) => c.ruleId === "progression.double")!.sources.some((s) => s.doi)).toBe(true);
});
it("never leaves a raw placeholder when params are missing or differ", () => {
  for (const r of [{ ruleId: "pain.light", params: { pain: 4 } }, { ruleId: "pain.light", params: { muscle: "chest" } }, { ruleId: "calibration.first_set" }, { ruleId: "calibration.first_set", params: { e1rm: 84 } }] as const) expect(explain(r).bodyVi).not.toMatch(/\{\w+\}/);
  expect(explain({ ruleId: "pain.light", params: { muscle: "chest" } }).bodyVi).toContain(MUSCLE_VI.chest);
});
```
`ALL_RULE_IDS` là mảng `as const` export từ `domain.ts`, dùng làm nguồn cho kiểu `RuleId`.
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code và nội dung thẻ → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(engine): add safety screening and sourced explanation cards`

### Task 11: DB: schema dữ liệu tập luyện

**Files:**
- Create: `packages/db/src/schema/profile.ts`, `packages/db/src/schema/training.ts`
- Modify: `packages/db/src/index.ts` (thêm `export * from "./schema/profile.ts"` và `export * from "./schema/training.ts"`).
- Modify: `packages/db/src/client.ts`: ghép schema `import * as auth …; import * as profile …; import * as training …; export const schema = { ...auth, ...profile, ...training }` và dùng nó cho `Db`/`createDb`.
- Modify: `packages/db/src/testing.ts`: import `schema` từ `client.ts`.
- Modify: `packages/db/test/migrations.test.ts`: đổi `import * as schema from "../src/schema/auth.ts"` thành `import { schema } from "../src/client.ts"`, vì `runMigrations` giờ nhận `Db` có schema gộp (TS2345).
- Sinh migration bằng `pnpm --filter @forge/db db:generate --name training`, ra `migrations/0004_training.sql`, `meta/0004_snapshot.json` và entry idx 4 trong `_journal.json`; commit cả ba.
- Test: `packages/db/test/training-schema.test.ts`

**Interfaces:**
- Quy ước:
  - Tên bảng SQL: `profiles`, `screenings`, `user_equipment`, `declared_loads`, `programs`, `sessions`, `set_logs`, `sport_sessions`.
  - Cột snake_case ghi rõ tên (`user_id`, `load_kg`, …), timestamp đều `withTimezone: true`. Check đặt tên `<bảng>_<cột>_check`.
  - Thêm check cho `profiles.level in ('novice','intermediate','advanced')`, `profiles.sex`, `profiles.goal`, `sessions.status`, `sport_sessions.kind`.
  - Mọi cột kg/cm dùng `numeric(..., { mode: "number" })`.
  - Cột enum dùng `text(...).$type<'novice' | 'intermediate' | 'advanced'>()` (tương tự cho `goal`, `sex`, `jobActivity`, `screenings.status` = `'clear' | 'see_doctor' | 'blocked'`, `sessions.status`, `feeling`, `kind`, `programs.templateKey`/`sessions.templateKey` = `'ul4' | 'ulppl5'`), theo mẫu `users.role` của Phần 0 (`text("role").$type<Role>()` trong `packages/db/src/schema/auth.ts`). Union viết tay ngay trong schema; `packages/db` không phụ thuộc `@forge/engine`. `plan`/`answers`/`limits` là `jsonb` không gắn kiểu. Timestamp ở mode mặc định `date`, nên drizzle trả `Date`.
  - `sessions` là bảng buổi tập; bảng đăng nhập vẫn là `auth_sessions` (`authSessions`) của Phần 0.
- Produces các bảng sau. Mọi bảng đều có `userId uuid not null references users on delete cascade`.
  - `profiles`
    - `userId` pk; `sex` (`'male' | 'female'`); `birthYear int`; `heightCm numeric`; `weightKg numeric`; `waistCm numeric null`; `neckCm numeric null`; `jobActivity` (`'sedentary' | 'light' | 'moderate' | 'heavy'`).
    - `goal` (`'gain' | 'lose' | 'recomp'`); `ratePctPerWeek numeric`; `level`; `daysPerWeek int check in (4,5)`; `minutesPerSession int check in (45,60,75,90)`; `preferredTime text null`; `gymHasAc boolean null`; `updatedAt`.
  - `screenings`: `id`, `answers jsonb`, `status`, `limits jsonb`, `attestedAt timestamptz null`, `createdAt`.
  - `userEquipment`: khóa chính (`userId`, `equipmentId`).
  - `declaredLoads`: khóa chính (`userId`, `exerciseId`); `loadKg numeric`; `reps int`; `declaredAt`.
  - `programs`: `id`, `templateKey`, `startedAt`, `active boolean`.
  - `sessions`
    - `id uuid pk` do client sinh; `programId uuid not null references programs`; `templateKey`; `slotKey`; `status` (`'in_progress' | 'done' | 'abandoned'`); `plan jsonb`.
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
  const { db, sessionId, userId } = await seed(); // seed() viết ngay trong file này: createTestDb(), rồi chèn users, programs, sessions
  const row = { id: crypto.randomUUID(), sessionId, userId, exerciseId: "barbell-bench-press", setIndex: 0, loadKg: 80, reps: 8, rir: 2, isWarmup: false, completedAt: new Date("2026-10-28T00:00:00Z") };
  await db.insert(setLogs).values(row).onConflictDoNothing();
  await db.insert(setLogs).values(row).onConflictDoNothing();
  expect(await db.select().from(setLogs)).toHaveLength(1);
});
it("rejects an sRPE outside 1..10 and only allows 4 or 5 days", async () => { /* expect inserts to reject */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết schema, chạy `pnpm --filter @forge/db db:generate --name training` (ra `0004_training`) → chạy để thấy qua, rồi chạy `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(db): add profile, program, session, set and sport tables`

### Task 12: API: hồ sơ, sàng lọc, dụng cụ, mức tạ khai báo

**Files:**
- Create: `apps/api/src/routes/profile.ts`, `apps/api/src/routes/screening.ts`, `apps/api/src/routes/equipment.ts`, `apps/api/src/routes/declared-loads.ts`, `apps/api/src/auth/screening-guard.ts`
- Create: `apps/api/test/utils.ts` (helper test dùng chung cho Task 12, 13, 14)
- Create: `apps/api/src/http/body.ts`: `readBody(c, schema)` trả `{ ok: true, data }`, hoặc trả sẵn Response 400 `{ error: "invalid_body" }` (JSON hỏng) / 422 `{ error: "invalid", message }` (sai zod).
- Modify: `apps/api/src/app.ts` (gắn `app.route("/api", profileRoutes(deps))`, `screeningRoutes(deps)`, `equipmentRoutes(deps)`, `declaredLoadRoutes(deps)` trước `if (deps.env.WEB_DIST) serveWeb(...)`)
- Modify: `apps/api/package.json` (thêm `@forge/engine` và `@forge/content` dạng `workspace:*`), rồi chạy `pnpm install`.
- Modify: `pnpm-lock.yaml` (do `pnpm install` cập nhật; commit kèm package.json).
- Test: `apps/api/test/onboarding.test.ts`

**Interfaces:**
- Consumes: `requireUser(deps)` và `AuthVars` từ `apps/api/src/auth/middleware.ts` (user đọc từ `c.var.user`); `screen` (Task 10); `EQUIPMENT`, `exerciseById` (Task 2); các bảng ở Task 11.
- Quy ước route (Task 13 và 14 làm theo):
  - Mỗi file route export một factory `xRoutes(deps: AppDeps)` trả về `new Hono<AuthVars>()`, đặt path tương đối (ví dụ `/profile`, `/sessions/next`, `/sync`).
  - Giờ hiện tại luôn lấy từ `deps.now()`, không gọi `new Date()`.
  - Gắn `requireUser(deps)` theo từng route (`.get("/profile", requireUser(deps), …)`) hoặc `.use("/profile", …)`. Không dùng `.use("*", …)` trong sub-app gắn ở "/api", vì khi đó path `/api` lạ trả 401 thay vì 404.
  - Body không parse được JSON thì trả 400 `{ error: "invalid_body" }` như Phần 0. Body sai theo zod hoặc vi phạm quy tắc nghiệp vụ thì trả 422 `{ error: "invalid", message }`.
  - Mọi route Task 12–14 đọc body qua `readBody` (`apps/api/src/http/body.ts`), không chép đoạn parse vào từng file.
- Produces (mọi route đều cần `requireUser`):
  - `GET /api/profile` → `{ profile | null }`. `PUT /api/profile` (zod) → `{ profile }`. Số buổi không phải 4 hoặc 5 → 422 `{ error: "invalid", message: "Phần 1 chỉ hỗ trợ 4 hoặc 5 buổi/tuần" }`.
  - `POST /api/screening` `{ answers, attestedClearance }` → `{ status, limits }`, lưu vào `screenings`. `attestedAt = deps.now()` khi `attestedClearance` là true, không thì `null`.
  - `requireNotBlocked(deps)` (`apps/api/src/auth/screening-guard.ts`, theo mẫu `requireUser`): lượt sàng lọc mới nhất có `status: "blocked"` thì trả 403 `{ error: "blocked" }`. Middleware này được mount trên `/api/program`, `/api/sessions/*` (Task 13) và `/api/sync` (Task 14), theo từng route hoặc path cụ thể.
  - `PUT /api/equipment` `{ equipmentIds: string[] }` → id lạ trả 422. `GET /api/equipment` → `{ equipmentIds }`.
  - `PUT /api/declared-loads` `{ items: Array<{ exerciseId; loadKg; reps }> }` → `exerciseId` lạ trả 422. `reps` nguyên 1–10 và `loadKg` trong (0, 500], sai thì 422.
- `apps/api/test/utils.ts` export:
  - `testEnv = parseEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://x", ORIGIN: "http://localhost:5173", RP_ID: "localhost", AI_MODEL_DEFAULT: "m" })`.
  - `setupApp(at = new Date("2026-10-28T00:00:00Z"))` trả về `{ db, app, clock, deps }`, dùng `createTestDb`, `createApp` với `ai = { ping: async () => "up" as const, chat: async () => "" }` và `now: () => clock.now`. `deps` là chính object `AppDeps` đã truyền cho `createApp`.
  - `authed(app, db, clock)` chèn một dòng `users`, gọi `createSession(db, userId, clock.now, testEnv.SESSION_TTL_DAYS)`, rồi trả về `{ userId, cookie, get(path), post(path, body), put(path, body) }`, với `cookie = "forge_session=<token>"`. Mỗi request gắn header `cookie` đó và content-type JSON.

- [ ] **Step 1: Viết test lỗi**
```ts
it("rejects 3 training days with the Vietnamese message", async () => {
  const { app, db, clock } = await setupApp();
  const u = await authed(app, db, clock);
  const res = await u.put("/api/profile", { ...profile, daysPerWeek: 3 });
  expect(res.status).toBe(422);
  expect(await res.json()).toMatchObject({ message: "Phần 1 chỉ hỗ trợ 4 hoặc 5 buổi/tuần" });
});
it("blocks training routes after a blocked screening", async () => {
  const { app, db, clock, deps } = await setupApp();
  const u = await authed(app, db, clock);
  const mini = new Hono<AuthVars>().get("/x", requireUser(deps), requireNotBlocked(deps), (c) => c.json({ ok: true }));
  expect((await mini.request("/x", { headers: { cookie: u.cookie } })).status).toBe(200);
  await u.post("/api/screening", { answers: { ...answers, age: 17 }, attestedClearance: false }); // answers: ScreeningAnswers hợp lệ khai ở đầu file
  const res = await mini.request("/x", { headers: { cookie: u.cookie } });
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: "blocked" });
});
it("rejects unknown equipment ids", async () => {
  const { app, db, clock } = await setupApp();
  const u = await authed(app, db, clock);
  expect((await u.put("/api/equipment", { equipmentIds: ["rocket"] })).status).toBe(422);
});
it("rejects a declared load over 10 reps", async () => { /* items [{ exerciseId: "barbell-bench-press", loadKg: 80, reps: 12 }] → 422 */ });
it("answers 400 invalid_body for broken JSON and keeps 404 for unknown /api paths", async () => { /* PUT /api/profile body "{" → 400; GET /api/khong-co → 404 not_found */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(api): add profile, screening, equipment and declared-load routes`

### Task 13: API: tạo chương trình và "Buổi tiếp theo"

**Files:**
- Create: `apps/api/src/training/assemble.ts`, `apps/api/src/routes/program.ts`, `apps/api/src/routes/sessions.ts`
- Modify: `apps/api/src/app.ts` (gắn `app.route("/api", programRoutes(deps))` và `app.route("/api", sessionRoutes(deps))` trước `if (deps.env.WEB_DIST) serveWeb(...)`)
- Test: `apps/api/test/next-session.test.ts` (dùng `setupApp` và `authed` của Task 12)

**Interfaces:**
- Consumes: `buildSession`, `nextSlotKey`, `detectStall`, `deloadDue`, `breakAdjustment`, `sessionE1rm`, `templateForDays`, `weekStartLocal` (engine); `requireUser`, `requireNotBlocked` (Task 12); các bảng ở Task 11.
- Produces:
  - `POST /api/program` → `{ programId, templateKey }`. Tạo chương trình từ hồ sơ, tắt chương trình cũ nếu có.
  - `loadEngineInputs(db: Db, userId: string, now: Date, minutes?: number): Promise<{ next: { slotKey: string; reasons: Reason[] }; input: BuildSessionInput }>`. Route gọi `loadEngineInputs(db, userId, deps.now(), minutes)`. Các trường được lấy như sau:
    - Chuyển hàng DB sang kiểu engine trong `assemble.ts`: set log → `SetLog` với `completedAt: r.completedAt.toISOString()`; `plan as PlannedSession`; `targetRir` của `LastPerformance` = `PlannedSet.targetRir ?? 3`; `moderateOnly = (latest?.limits as { moderateOnly?: boolean } | undefined)?.moderateOnly ?? false` (chưa có lượt sàng lọc thì `false`).
    - `equipment`: tập `equipmentId` trong `user_equipment` của user. `catalog` = `EXERCISES`. `declaredLoads` lấy từ `declared_loads`. `minutesAvailable` = `minutes` (từ `?minutes=`), không có thì `profile.minutesPerSession`.
    - `lastPerformance`: theo từng bài, lấy từ buổi `done` gần nhất không phải buổi deload (định nghĩa ở `deloadReason`) có set log của bài đó (theo `exerciseId` thực tế, kể cả bài đổi vào). Các trường:
      - `loadKg`: tạ của set làm việc cuối có `loadKg` khác `null`; không có set nào như vậy thì không đưa bài vào `lastPerformance`.
      - `repRange`, `targetRir`: lấy từ `PlannedSet` đầu tiên của bài đó trong `plan` đã lưu. Bài đổi vào không có trong plan thì dùng `ex.repRange` và RIR 3.
      - `calibration`: `true` khi `loadKg` trong plan là `null` hoặc bài được đổi vào.
      - `missStreak`: số buổi liên tiếp, tính tới buổi này, có quá nửa set làm việc thấp hơn đầu dưới.
      - `afterBreak`: `true` khi buổi nguồn có `startedAt` ≥ ngày quay lại của khoảng nghỉ đang áp (xem `breakDays`). Không có khoảng nghỉ đang áp thì `false`.
    - `lastExerciseForItem`: duyệt từng `PlannedExercise` trong `plan` của buổi `done` gần nhất có cùng `slotKey`, map `itemKey` sang `exerciseId` thực tế lấy từ set log. Set log có `swappedFrom` bằng bài trong plan thì lấy bài đổi vào. Đổi nhiều lần thì lấy bài của set cuối.
    - `painFlags`: cơ chính của các bài có set đau ≥ 6 trong 7 ngày qua.
    - `plyoSessionsThisWeek`: đếm các buổi trong tuần địa phương hiện tại có bài vai trò `plyo`.
    - `hoursSinceLastSport` và `lastHeavySportEndedAt`: tính từ `startedAt + durationMin` của buổi thể thao nặng gần nhất. Buổi nặng là `football` hoặc `badminton` với mọi thời lượng, hoặc `run` với `durationMin ≥ 60`. `other` không tính.
    - `cycleSlotKey` (cho `nextSlotKey`): lấy từ buổi `done` gần nhất không có reason `sport.no_heavy_lower`.
    - `deloadReason`: tuần deload là cả tuần địa phương (`weekStartLocal`). "Buổi deload" là buổi có `sessions.deload = true` và `status` khác `abandoned`. Định nghĩa này dùng chung cho việc dùng lại lý do, cho `weeksSinceDeload` và cho việc loại buổi deload khỏi `lastPerformance`.
      - Nếu tuần hiện tại đã có buổi deload, dùng lại lý do deload ghi trong `plan.reasons` của buổi đó (lấy reason đầu tiên có `ruleId` là `deload.scheduled` hoặc `deload.reactive`) cho mọi buổi còn lại trong tuần.
      - Nếu chưa có, gọi `deloadDue`. Trong đó `weeksSinceDeload` là số tuần trọn giữa `weekStartLocal` của mốc muộn nhất trong: tuần của buổi deload gần nhất, `programs.startedAt`, ngày quay lại của khoảng nghỉ ≥ 14 ngày gần nhất (khoảng nghỉ dài coi như đã deload); và `weekStartLocal(now)`. Các đầu vào còn lại xem bullet về cửa sổ chững.
    - Cửa sổ chững (dùng cho `stallActions` và `deloadDue`):
      - Điểm e1RM của mỗi bài chính lấy từ `sessionE1rm` của từng buổi `done`. Chỉ lấy từ mốc muộn nhất trong các mốc: hết tuần deload gần nhất, ngày quay lại sau nghỉ, `programs.startedAt`, buổi ngay SAU buổi có `stall.detected` gần nhất của mục đó (không tính buổi đó, nên mỗi bước cần đủ 4 điểm e1RM mới). Tối đa 6 tuần.
      - `adherence` = số buổi `done` ÷ (`daysPerWeek` × số tuần của cửa sổ).
      - `jointPain` = có buổi `done` nào trong 7 ngày qua có `jointPain = true`.
      - `fatigue` = ít nhất 2 trong 3 buổi `done` gần nhất có `feeling = "hard"` hoặc `srpe ≥ 9`. Phần 3 sẽ thêm đèn hồi phục.
      - `stalledMainLifts` = số bài chính mà `detectStall` trả `true`.
    - `stallActions`: với mỗi bài `main`, chạy `detectStall` trên chuỗi e1RM trong cửa sổ chững. Tuần deload (`deloadReason ≠ null`) thì `stallActions` là Map rỗng.
      - Chững và lần `stall.detected` gần nhất của mục đó (tìm trong `plan` của mọi buổi, theo `itemKey` và `params.step`) không có hoặc là `swap`: `reduce`.
      - Chững và lần `stall.detected` gần nhất của mục đó là `reduce`: `swap`.
    - `breakDays`: tìm khoảng nghỉ ≥ 14 ngày gần nhất, giữa hai buổi `done` liên tiếp hoặc giữa buổi `done` cuối và `now`.
      - Ngày quay lại là `startedAt` của buổi đầu tiên sau khoảng nghỉ. Chưa có buổi đó thì lấy `now`.
      - Nếu `now` < ngày quay lại + `breakAdjustment(gap).weeks × 7` ngày thì `breakDays = gap`. Không thì `null`.
    - `moderateOnly`: lấy từ `limits` của lượt sàng lọc mới nhất; chưa có lượt nào thì `false` (xem bullet chuyển kiểu ở trên).
    - `readiness`: luôn là `"green"` ở Phần 1. Phần 3 thay bằng đèn hồi phục thật.
  - `GET /api/sessions/next?minutes=N` → `{ slotKey, plan: PlannedSession }`. `N` mặc định lấy từ `profile.minutesPerSession`. `plan.reasons = [...next.reasons, ...plan.reasons]`.
  - `/api/program` và `/api/sessions/*` đều qua `requireUser` rồi `requireNotBlocked`.

- [ ] **Step 1: Viết test lỗi**
```ts
it("gives a brand-new user upper_a with calibration prompts", async () => {
  const { app, db, clock } = await setupApp();
  const u = await authed(app, db, clock); // PUT /api/profile (4 buổi) + PUT /api/equipment (mọi id trong EQUIPMENT) + POST /api/program trước; các test còn lại chuẩn bị giống vậy
  const body = await (await u.get("/api/sessions/next")).json();
  expect(body.slotKey).toBe("upper_a");
  expect(body.plan.exercises.find((e: PlannedExercise) => e.role === "main").sets[0].loadKg).toBeNull();
});
it("moves to lower_a after a finished upper_a", async () => { /* insert done session upper_a + sets → next is lower_a */ });
it("prefers an upper day 10h after football", async () => { /* buổi upper_a done + đá bóng kết thúc lúc now − 10h → slotKey upper_b, plan.reasons có sport.no_heavy_lower */ });
it("uses declared loads for the first prescription", async () => { /* PUT declared-loads bench 80x8 → main bench first set 82.5 */ });
it("returns 403 for /api/sessions/next after a blocked screening", async () => { /* … */ });
it("keeps the whole local week as a deload and returns to normal the week after", async () => { /* program bắt đầu 6 tuần trước (intermediate), mỗi tuần có buổi done → mọi buổi trong tuần 6 có plan.deload true; sang tuần 7 thì false */ });
it("keeps the return-from-break adjustment for the second session back", async () => { /* profile `level: "intermediate"`, program bắt đầu ngay trước buổi upper_a trước nghỉ; gap 30 ngày; sau ngày quay lại có các buổi done upper_a (chỉ có set bench 62.5 kg × 8, 8, 8), rồi lower_a, upper_b, lower_b (không cần set log), tất cả trong 14 ngày kể từ ngày quay lại, để buổi tiếp theo là upper_a → vẫn 70% số set và RIR +1; bench = 62.5 (afterBreak, không nhân 0.8 lần nữa thành 50); các bài khác của upper_a (chưa tập lại) = 0.8× tạ trước nghỉ, làm tròn xuống; buổi tiếp theo không có `deload.*` trong `plan.reasons` */ });
it("returns to lower_a after an upper_b done as a sport swap", async () => { /* done upper_a; done upper_b có plan.reasons chứa sport.no_heavy_lower; không có thể thao trong 24h → slotKey lower_a */ });
it("carries the reps-first range across sessions", async () => { /* 2 buổi done dumbbell-lateral-raise 8 kg: plan [12,25] đạt 25 → plan [12,26] đạt 26 → buổi tiếp có repRange [12,27]; seed sao cho buổi tiếp theo là slot có dumbbell-lateral-raise (lastExerciseForItem của slot đó trỏ tới bài này) */ });
it("keeps a swapped exercise for the same item next time", async () => { /* upper_a done, bench đổi sang dumbbell-bench-press → upper_a tiếp theo có exercises item upper_a:0 = dumbbell-bench-press */ });
it("cuts a stalled main lift by 10% once", async () => { /* bench e1RM phẳng qua 4 buổi trong 16 ngày, tuân thủ đủ, buổi done cuối cùng là lower_b, để buổi tiếp theo là upper_a → bench buổi tới = 0.9× làm tròn xuống, reason stall.detected */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(api): add program creation and next-session planning`

### Task 14: API: `POST /api/sync` idempotent

**Files:**
- Create: `apps/api/src/routes/sync.ts`, `packages/engine/src/sync.ts` (chỉ chứa schema zod `syncOpSchema` và kiểu `SyncResult`, dùng chung cho web và API)
- Modify: `packages/engine/src/index.ts`: thêm `export * from "./sync.ts"`.
- Modify: `packages/engine/package.json`: chạy `pnpm --filter @forge/engine add zod@^4.6.7` (cho `syncOpSchema`). Viết schema theo cú pháp zod 4 (`z.uuid()`, `z.iso.datetime()`).
- Modify: `pnpm-lock.yaml` (do `pnpm add` cập nhật; commit kèm package.json).
- Modify: `apps/api/src/app.ts` (gắn `app.route("/api", syncRoutes(deps))` trước `if (deps.env.WEB_DIST) serveWeb(...)`)
- Test: `apps/api/test/sync.test.ts` (dùng `setupApp` và `authed` của Task 12)

**Interfaces:**
- Produces:
  - `export type SyncOp = z.infer<typeof syncOpSchema>` (schema là nguồn duy nhất, không viết kiểu tay song song), là một trong năm dạng:
    - `{ op: "session.start"; id; slotKey; templateKey; plan; startedAt }`
    - `{ op: "set.log"; id; sessionId; exerciseId; setIndex; loadKg: number | null; reps; rir: number | null; pain: number | null; isWarmup; completedAt; swappedFrom: string | null }` (zod: `setIndex: z.int().min(0)`, `reps: z.int().min(0).max(100)`, `rir: z.int().min(0).max(10).nullable()`, `pain: z.int().min(0).max(10).nullable()`, `loadKg: z.number().gt(0).max(500).nullable()`, `swappedFrom: z.string().nullable()`, khớp check của `set_logs` ở Task 11). Trường thừa như `itemKey` bị zod bỏ qua (strip).
    - `{ op: "session.finish"; id; finishedAt; srpe; feeling; jointPain }` (zod: `srpe: z.int().min(1).max(10)`, `feeling: z.enum(["light", "ok", "hard"]).nullable()`, `jointPain: z.boolean().nullable()`)
    - `{ op: "session.abandon"; id; at; reason: "emergency" | "user" }`
    - `{ op: "sport.log"; id; kind; startedAt; durationMin; srpe; outdoor }` (zod: `kind: z.enum(["football", "badminton", "run", "other"])`, `durationMin: z.int().min(1).max(600)`, `srpe: z.int().min(1).max(10)`)
  - `syncOpSchema`: schema zod cho `SyncOp`.
  - `plan` trong schema là `z.custom<PlannedSession>((v) => typeof v === "object" && v !== null && Array.isArray((v as { exercises?: unknown }).exercises) && Array.isArray((v as { reasons?: unknown }).reasons))`, để `SyncOp["plan"]` đúng là `PlannedSession` và server đọc được `plan.reasons`. Không dùng `z.record`/`z.looseObject`, vì interface `PlannedSession` không gán được vào `Record<string, unknown>`.
  - `export type SyncResult = { applied: number; duplicates: number; rejected: Array<{ id: string; op: string; error: "invalid" | "forbidden" | "unknown_session" }> }`. `op` là chuỗi thô client gửi (op sai schema có thể có `op` lạ), để outbox vẫn khớp theo (`id`, `op`) trong `packages/engine/src/sync.ts`.
  - `POST /api/sync { ops: SyncOp[] }` (tối đa 100 op; body chịu giới hạn 64 KB chung của `/api/*` trong `app.ts`, không nới) → `SyncResult`. Body đọc bằng `readBody(c, z.object({ ops: z.array(z.unknown()).min(1).max(100) }))`, KHÔNG dùng `z.array(syncOpSchema)`. Mỗi phần tử được `syncOpSchema.safeParse` riêng, op lỗi vào `rejected` với `invalid`, nên một op hỏng không bao giờ làm cả lô 422. Route qua `requireUser` rồi `requireNotBlocked`.
- Quy tắc xử lý:
  - Xử lý theo đúng thứ tự gửi lên. Mỗi op chạy trong một transaction riêng.
  - Ghi theo kiểu `ON CONFLICT (id) DO NOTHING`. Op nào bị bỏ qua vì trùng id thì tính vào `duplicates`.
  - Lỗi dữ liệu ném ra trong transaction của một op (Postgres SQLSTATE lớp `22` hoặc `23`: vi phạm check, FK, giá trị sai…; đọc `code` ở lỗi gốc, drizzle có thể bọc trong `cause`) thì op đó vào `rejected` với `invalid`, rồi xử lý tiếp op sau. Route `/api/sync` không bao giờ trả 5xx chỉ vì dữ liệu của một op. Lỗi khác (mất kết nối DB, timeout) vẫn ném ra thành 5xx, để outbox giữ op và gửi lại, không đẩy hiệp hợp lệ vào deadLetter.
  - `session.start` ghi `sessions.deload = true` chỉ khi `plan.reasons` cấp buổi có `deload.scheduled` hoặc `deload.reactive` (buổi giảm tải vì `readiness = "red"` không tính là buổi deload).
  - `session.start` lấy `programId` là chương trình `active` của user. Chưa có chương trình thì `rejected` với `invalid`.
  - `set.log`, `session.finish` hoặc `session.abandon` trỏ tới buổi của người khác → `forbidden`.
  - `set.log`, `session.finish` hoặc `session.abandon` trỏ tới buổi chưa có trên server → `unknown_session`.
  - Op sai schema → `invalid`, trả lại nguyên `id` và `op` thô mà client gửi (thiếu thì chuỗi rỗng).
  - `session.finish` cho một buổi đã `done` → tính vào `duplicates`.
  - `session.abandon` đặt `status = 'abandoned'`, `finishedAt = at`. Buổi đã `done` hoặc đã `abandoned` thì tính vào `duplicates`.

- [ ] **Step 1: Viết test lỗi**
```ts
// const u = await authed(app, db, clock); const post = (path: string, body: unknown) => u.post(path, body).then((r) => r.json());
// Mọi user trong test đều PUT /api/profile + POST /api/program trước (session.start cần chương trình active).
it("applies a full offline session exactly once even if sent twice", async () => {
  const ops = [start(S), setLog(S, 0), setLog(S, 1), finish(S)];
  expect(await post("/api/sync", { ops })).toEqual({ applied: 4, duplicates: 0, rejected: [] });
  expect(await post("/api/sync", { ops })).toEqual({ applied: 0, duplicates: 4, rejected: [] });
  expect(await count(setLogs)).toBe(2);
});
it("handles a set that arrives in the same batch right after its session start", async () => { /* ordering */ });
it("refuses to log sets into another user's session", async () => { /* rejected: [{ id, op: "set.log", error: "forbidden" }] */ });
it("rejects malformed ops without blocking the rest", async () => { /* one invalid op + one valid → applied 1, rejected 1 */ });
it("rejects one op with reps 500 as invalid and still applies the valid op after it", async () => { /* set.log reps 500 + set.log hợp lệ → rejected [{ id, op: "set.log", error: "invalid" }], applied gồm op hợp lệ, status 200 */ });
it("abandons a session once and counts the repeat as a duplicate", async () => { /* start + abandon → status abandoned; gửi lại abandon → duplicates 1 */ });
it("accepts a start with a real plan plus 50 set logs under 64 KB", async () => { /* 1 session.start (plan thật từ buildSession) + 50 set.log → JSON.stringify < 64 KB và được nhận */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(api): add idempotent offline sync endpoint`

### Task 15: Web: lớp dữ liệu offline (Dexie, outbox, đồng bộ)

**Files:**
- Create: `apps/web/src/data/db.ts`, `apps/web/src/data/outbox.ts`, `apps/web/src/data/activeSession.ts`
- Modify: `apps/web/package.json`: chạy `pnpm --filter @forge/web add dexie @forge/engine@workspace:* @forge/content@workspace:* zod@^4.6.7` và `pnpm --filter @forge/web add -D fake-indexeddb`.
- Modify: `pnpm-lock.yaml` (do `pnpm add` cập nhật; commit kèm package.json).
- Modify: `apps/web/test/setup.ts`: thêm `import "fake-indexeddb/auto";` làm dòng đầu tiên, trước mọi import có thể kéo theo `dexie` (jsdom 30.1.3 không có `indexedDB`). Đổi callback `afterEach` hiện có thành `async` và, ngay sau `cleanup()`, gọi `await resetUserDbsForTests()`, để `activeSession`, `cachedPlan` và `outbox` không lọt từ test này sang test sau.
- Modify: `apps/web/src/main.tsx`: gọi `requestPersistentStorage()` một lần lúc mở app.
- `db.ts` chỉ import `dexie` và `../lib/pwa.ts`. Không import `lib/auth.ts` hay `lib/api.ts`, vì `test/setup.ts` nạp `db.ts` trước mọi `vi.mock` của test file (mock `@simplewebauthn/browser` ở `auth-routes.test.tsx` sẽ mất tác dụng).
- Test: `apps/web/test/outbox.test.ts`

**Interfaces:**
- Consumes: `SyncOp`, `SyncResult`, `syncOpSchema` (Task 14); `PlannedSession` (engine); `postJson`, `ApiError` (`apps/web/src/lib/api.ts`, chỉ `outbox.ts` dùng); `isStandalone` (`apps/web/src/lib/pwa.ts`).
- Produces (`db.ts`):
  - Dexie DB tên `forge-${userId}` (userId do guard Task 16 truyền vào `openUserDb(userId)`), version 1. `export type UserDb` là kiểu instance Dexie có các bảng dưới đây (`ReturnType<typeof openUserDb>`). `openUserDb(userId)` trả về instance theo user và đặt nó làm DB hiện hành cho outbox, `cachedPlan` và `activeSession`. Gọi lại với cùng user thì giữ instance cũ; khi user đổi thì đóng instance cũ. `currentDb()` trả DB hiện hành và ném lỗi rõ ràng ("Chưa mở DB của người dùng") nếu chưa gọi `openUserDb`. Task 16 gọi `openUserDb` trong guard.
  - KHÔNG xoá outbox khi gặp 401 hay khi đăng xuất, vì làm vậy mất các hiệp tập offline chưa đồng bộ. Outbox của user A nằm lại trong DB của A và được đẩy khi A đăng nhập lại.
  - Các bảng:
    - `cachedPlan`: khóa `"next"` → `{ slotKey, plan, fetchedAt: number /* ms */ }`.
    - `activeSession`: khóa `"current"` → `{ sessionId, slotKey, templateKey, plan, startedAt: string /* ISO, dùng thẳng cho op session.start */, logs: Array<SetLog & { itemKey: string; swappedFrom: string | null }>, swaps: Record<string /* itemKey */, string /* exerciseId hiện tại */>, nextLoads: Record<string /* `${itemKey}:${setIndex}` */, { loadKg: number; from: number | null /* khác null khi do adjustNextSetLoad hoặc 'Giảm 10%' */; manual: boolean }>, pendingPain: number | null, restStartedAt: number | null }`. `plan` giữ nguyên như lúc gửi `session.start`, không bao giờ sửa. Tắt app giữa buổi vẫn còn bài đã đổi, `swappedFrom`, tạ đã chỉnh cho hiệp sau và mức đau đang chờ.
    - `outbox`: khóa `++seq` → `{ seq, op: SyncOp, createdAt }`.
    - `deadLetter`: khóa `++seq` → `{ seq, op, error, at }`.
  - `requestPersistentStorage(): Promise<boolean | null>`. Khi `isStandalone(window)` và có `navigator.storage?.persist`, gọi `navigator.storage.persist()`. Không có API thì trả `null`, không ném lỗi.
  - `resetUserDbsForTests(): Promise<void>`: đóng DB hiện hành, `Dexie.delete` mọi tên mà `openUserDb` đã mở (module giữ một `Set` các tên), rồi đặt DB hiện hành về `null`. Chỉ `test/setup.ts` gọi hàm này.
- Produces (`activeSession.ts`): `getActiveSession(): Promise<ActiveSession | undefined>`, `saveActiveSession(s: ActiveSession): Promise<void>`, `clearActiveSession(): Promise<void>`, đều đọc ghi qua `currentDb()`.
- Produces (`outbox.ts`):
  - `configureOutbox(o: { send: (ops: SyncOp[]) => Promise<SyncResult> }): void`. Mặc định `send = (ops) => postJson<SyncResult>("/api/sync", { ops })` (`apps/web/src/lib/api.ts`).
  - `enqueue(op: SyncOp, alsoWrite?: (db: UserDb) => Promise<void>): Promise<void>`: ghi op vào outbox và chạy `alsoWrite` trong cùng một `db.transaction("rw", db.outbox, db.activeSession, db.cachedPlan, …)`, sau khi commit mới gọi `void flushOutbox()` (không chờ, dùng `send` đã cấu hình). Mọi chỗ vừa enqueue vừa sửa `activeSession`/`cachedPlan` (Bắt đầu, Xong hiệp, FinishSheet, Dừng khẩn cấp) phải đi qua `alsoWrite`, để tắt app giữa hai lần ghi không làm lệch outbox với `activeSession`.
  - `flushOutbox(): Promise<{ sent: number }>`
    - Gửi theo `seq`, mỗi lô tối đa 50 op. Outbox rỗng thì không gọi `send`.
    - Op `applied` hoặc `duplicate` thì xóa khỏi outbox. Chỉ op nằm trong `rejected[]` của phản hồi 200 mới chuyển sang `deadLetter`, khớp theo cặp (`id`, `op`).
    - Phân loại lỗi:
      - Lỗi không phải `ApiError` (mạng hỏng, timeout 5 giây): giữ outbox và dừng.
      - `ApiError` 401: giữ outbox, dừng, để guard xử lý đăng xuất (Task 16). Không chuyển vào deadLetter.
      - `ApiError` 413: chia đôi lô rồi gửi lại. Lô chỉ còn 1 op mà vẫn 413 thì chuyển op đó vào deadLetter với error `"too_large"`.
      - `ApiError` 5xx: giữ outbox và dừng.
      - `ApiError` 4xx khác (400, 403 `blocked`, 404, 422): giữ outbox và dừng, không chuyển vào deadLetter. Chỉ `rejected[]` của phản hồi 200 và 413 với lô 1 op mới vào deadLetter.
    - Single-flight: khi đang có một lượt flush, lần gọi mới trả về chính promise đang chạy và đánh dấu `dirty`. Promise đó chỉ resolve sau khi đã chạy xong cả lượt bổ sung (vòng lặp `do { dirty = false; await pass(); } while (dirty)`), nên ai `await flushOutbox()` cũng thấy outbox đã gửi hết những op đã ghi trước lúc gọi. Không op nào bị gửi hai lần.
  - `startSyncTriggers(): () => void`: flush khi có sự kiện `online`, khi `visibilitychange` sang hiện, và mỗi 30 giây.

- [ ] **Step 1: Viết test lỗi (`fake-indexeddb/auto` nạp trong `test/setup.ts`)**
```ts
const send = vi.fn(async (ops: SyncOp[]) => ({ applied: ops.length, duplicates: 0, rejected: [] }));
let db: ReturnType<typeof openUserDb>;
beforeEach(async () => { db = openUserDb("u1"); await Promise.all(db.tables.map((t) => t.clear())); send.mockClear(); configureOutbox({ send }); });

it("sends queued ops in order and clears them", async () => {
  await enqueue(a); await enqueue(b); await enqueue(c);
  await flushOutbox();
  expect(send.mock.calls.flatMap(([ops]) => ops.map((o) => o.id))).toEqual([a.id, b.id, c.id]);
  expect(await db.outbox.count()).toBe(0);
});
it("keeps ops when the network fails", async () => { /* send ném TypeError → count stays 3 */ });
it("keeps ops when the server answers 401", async () => { /* send ném ApiError 401 → count stays 3, deadLetter rỗng */ });
it("keeps ops when the server answers 403 blocked", async () => { /* send ném ApiError 403 { error: "blocked" } → count stays 3, deadLetter rỗng */ });
it("splits a batch on 413 and dead-letters a single op that is still too large", async () => { /* … */ });
it("never sends twice when flushes overlap", async () => { /* await Promise.all([flushOutbox(), flushOutbox()]) → mỗi id chỉ xuất hiện một lần trong send.mock.calls */ });
it("moves rejected ops to the dead letter table", async () => { /* rejected [{ id, op, error }] khớp theo (id, op) */ });
it("does not show user A's cached plan or active session to user B", async () => { /* openUserDb("A") ghi cachedPlan và activeSession → openUserDb("B") không thấy */ });
it("returns null from requestPersistentStorage when the API is missing", async () => { /* jsdom: navigator.storage undefined → null, không ném lỗi */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(web): add dexie outbox with exactly-once flushing`

### Task 16: Web: layout có guard và onboarding

**Files:**
- Create: `apps/web/src/lib/guards.ts`, dùng chung cho `_app.tsx` và `_onboard.tsx` (không chép code giữa hai layout):
  - `requireMe(context)`: `beforeLoad` offline-safe của `index.tsx` Phần 0 chuyển sang đây (`cachedMe()` trước, `fetchQuery(meQueryOptions)` sau, lỗi thì `redirect({ to: "/dang-nhap" })`). Có user thì gọi `openUserDb(user.id)` rồi `void flushOutbox()`, và trả về user.
  - `useLogoutOn401()`: hiệu ứng 401 khi revalidate nền của `Home` Phần 0 chuyển sang đây. Khi `useMe` trả lỗi `ApiError` 401 thì gọi `queryClient.clear()` TRƯỚC `navigate({ to: "/dang-nhap" })`. KHÔNG xoá DB của user.
- Create: `apps/web/src/routes/_app.tsx`, layout không path cho các màn tập.
  - `beforeLoad` gọi `requireMe(context)`. Component layout gọi `useLogoutOn401()`, và gọi `startSyncTriggers()` trong `useEffect`, gọi hàm trả về khi unmount.
  - Kiểm tra hồ sơ, không chờ mạng (test Phần 0 "renders Hôm nay from the cached user at once while /api/me hangs" phải vẫn xanh):
    - `beforeLoad`: cờ `forge.hasProfile.<userId>` trong localStorage là `"0"` thì `redirect({ to: "/bat-dau/an-toan" })`. Cờ `"1"` hoặc không có cờ thì cho qua ngay.
    - Component layout chạy query `["profile"]` (`GET /api/profile`, `networkMode: "always"`, `retry: false`): 200 có hồ sơ thì đặt cờ `"1"`; 200 `{ profile: null }` thì đặt cờ `"0"` và `navigate({ to: "/bat-dau/an-toan" })`; lỗi mạng, timeout hay lỗi khác thì không làm gì, để người đang offline không bị đẩy vào onboarding.
- Create: `apps/web/src/routes/_onboard.tsx`, layout không path chỉ kiểm tra đăng nhập (`requireMe`, `useLogoutOn401`), không kiểm tra hồ sơ.
- Create: `apps/web/src/components/onboarding/GoalStep.tsx`, `ScheduleStep.tsx`, `GymStep.tsx`. Route onboarding tương ứng và `_app.cai-dat.tsx` đều render các component này.
- Create: các màn onboarding `_onboard.bat-dau.an-toan.tsx`, `_onboard.bat-dau.ho-so.tsx`, `_onboard.bat-dau.muc-tieu.tsx`, `_onboard.bat-dau.lich.tsx`, `_onboard.bat-dau.phong-gym.tsx`, `_onboard.bat-dau.kinh-nghiem.tsx` (đều nằm trong `apps/web/src/routes/`; URL vẫn là `/bat-dau/...`); `apps/web/src/lib/onboarding.ts` (giữ dữ liệu nháp trong `sessionStorage`).
- Create: `apps/web/src/routes/_app.cai-dat.tsx`: màn "Cài đặt" render `GoalStep`, `ScheduleStep` và `GymStep`. Lưu qua `PUT /api/profile` và `PUT /api/equipment`. Khi số buổi mỗi tuần đổi thì gọi lại `POST /api/program`. Màn "Hôm nay" có link "Cài đặt".
- Rename: `apps/web/src/routes/index.tsx` → `apps/web/src/routes/_app.index.tsx`, bỏ `beforeLoad` riêng.
- Rename: `apps/web/src/routes/thu-nghiem.tsx` → `apps/web/src/routes/_app.thu-nghiem.tsx`, để trang thử gym cần đăng nhập (P1).
- Modify: `apps/web/src/routes/dang-nhap.tsx`: xoá link "Thử đồng hồ nghỉ". Giữ link này trên màn Hôm nay.
- Không gắn guard (nằm ngoài layout `_app`/`_onboard`): `__root.tsx`, `dang-nhap.tsx`, `moi.$code.tsx`.
- Modify: `docs/ops/gym-test.md` bước 2 thành: 'Đăng nhập, rồi bấm "Thử đồng hồ nghỉ" trên màn "Hôm nay".'
- Modify: `apps/web/test/auth-routes.test.tsx`: test "links to the gym test page…" chỉ còn kiểm link ở `/`, `/dang-nhap` không còn link. Test "logs out to the login screen when the background revalidation answers 401": tạo `queryClient` trước, `queryClient.setQueryData(["sessions", "next"], { slotKey: "upper_a" })`, rồi `renderAt("/", queryClient)`; sau khi thấy "Đăng nhập Forge" thì `queryClient.getQueryData(["sessions", "next"])` phải là `undefined`.
- Modify: `apps/web/test/utils.tsx`:
  - `renderAt(path, queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }))` nhận và trả về `{ ...render(...), queryClient }`.
  - `mockFetch` nhận thêm tham số `(input: RequestInfo | URL, init?: RequestInit)`, để `fetchMock.mock.calls` có kiểu `[input, init?]` và test lọc được theo `init?.method` mà không lỗi TS2493. Giá trị của route có thể là `[status, body]` hoặc hàm `(init?: RequestInit) => [status, body]` (kiểu `Routes` là union, nên test Phần 0 dùng tuple không phải sửa), để một path trả kết quả khác nhau theo body hoặc theo lượt gọi (test sàng lọc: `attestedClearance` true → `clear`, không thì `see_doctor`).
- Modify: `apps/web/test/gym-test-page.test.tsx`: đặt `localStorage[ME_STORAGE_KEY]` trước `renderAt("/thu-nghiem")`.
- Modify: `apps/web/test/setup.ts`: thêm `sessionStorage.clear()` vào `afterEach`.
- Modify: `apps/web/src/lib/api.ts`: thêm `export const putJson = <T>(path: string, body: unknown) => api<T>(path, { method: "PUT", body: JSON.stringify(body) })`.
- Modify: `apps/web/src/routeTree.gen.ts` (do plugin sinh khi chạy `pnpm --filter @forge/web test` hoặc build; commit kèm route mới).
- Test: `apps/web/test/onboarding.test.tsx`, `apps/web/test/auth-routes.test.tsx`

**Interfaces:**
- Consumes: các route ở Task 12 và Task 13; `parseKg` (Task 1); `exerciseById` (Task 2); `postJson`, `putJson` (`apps/web/src/lib/api.ts`).
- Mọi ô nhập dùng Konsta `ListInput` theo mẫu `inputId` + `label={<label htmlFor=…>}` như `moi.$code.tsx`. `mockFetch` chỉ so pathname, không phân biệt method, nên khi cần kiểm body của PUT thì lọc `fetchMock.mock.calls` theo `init?.method` (cần sửa `mockFetch` ở Files).
- Câu chữ chính xác:
  - **Câu hỏi sàng lọc:**
    1. "Bạn bao nhiêu tuổi?"
    2. "3 tháng qua, bạn có tập đều ít nhất 3 buổi/tuần, mỗi buổi từ 30 phút ở mức vừa trở lên không?"
    3. "Bạn có được bác sĩ chẩn đoán bệnh tim mạch, chuyển hóa (như tiểu đường) hoặc bệnh thận không?"
    4. "Gần đây bạn có bị đau tức ngực, khó thở bất thường, chóng mặt hoặc ngất khi gắng sức không?"
    5. "Bạn đang mang thai hoặc cho con bú?"
    6. "Bạn đang dùng insulin hoặc thuốc tiểu đường nhóm sulfonylurea?"
    7. "Bạn có bệnh thận mạn hoặc được bác sĩ dặn hạn chế đạm không?"

    Map sang `ScreeningAnswers`: câu 1 → `age`, câu 2 → `exercisesRegularly`, câu 3 → `knownDisease` (vẫn hỏi cả bệnh thận vì ACSM xếp bệnh thận vào nhóm bệnh đã biết), câu 4 → `symptoms`, câu 5 → `pregnantOrBreastfeeding`, câu 6 → `insulinOrSulfonylurea`, câu 7 → `kidneyDisease`.
  - **Kết quả sàng lọc:**
    - `blocked`: "Forge hiện chỉ dành cho người từ 18 tuổi."
    - `see_doctor`: "Bạn nên hỏi ý kiến bác sĩ trước khi bắt đầu tập. Khi bác sĩ đồng ý, bấm “Bác sĩ đã đồng ý” để tiếp tục.", kèm nút "Bác sĩ đã đồng ý" và link "Xem phiếu PAR-Q+ tiếng Việt" (URL chính thức lấy từ `docs/research/06-an-toan-phap-ly-va-rui-ro.md`). Bấm nút thì gửi lại `POST /api/screening` với đúng `answers` cũ và `attestedClearance: true`, rồi chỉ chuyển bước khi phản hồi có `status: "clear"`.
    - `moderateOnly`: "Vì bạn có bệnh đã được chẩn đoán, Forge giữ cường độ ở mức vừa (còn ít nhất 3 lần nữa mới hết sức, không có bài bật nhảy) cho tới khi bác sĩ đồng ý.", kèm nút "Bác sĩ đã đồng ý". Nút này cũng gửi lại `POST /api/screening` với đúng `answers` cũ và `attestedClearance: true`, để lượt sàng lọc mới nhất có `moderateOnly: false`.
    - `startNovice`: bước Kinh nghiệm chọn sẵn "Mới tập (dưới 1 năm)".
  - **Hồ sơ:**
    - "Giới tính": "Nam" / "Nữ".
    - "Chiều cao (cm)", "Cân nặng (kg)" (đọc bằng `parseKg`).
    - "Vòng eo (cm)", "Vòng cổ (cm, không bắt buộc)".
    - "Công việc hằng ngày": "Ngồi nhiều" / "Đi lại nhẹ" / "Vận động vừa" / "Lao động nặng" → `sedentary` / `light` / `moderate` / `heavy`.
    - `birthYear` = năm hiện tại theo giờ +07 trừ tuổi ở câu sàng lọc 1.
  - **Mục tiêu:** "Tăng cân (lên cơ)" / "Giảm cân (giảm mỡ)" / "Thể trạng đẹp (giảm mỡ + lên cơ)".
    - Tốc độ thay đổi (lưu vào `ratePctPerWeek`). Giảm cân: "0,25%/tuần" / "0,5%/tuần (khuyên dùng)" / "0,7%/tuần" / "1,0%/tuần", mặc định 0,5. Tăng cân: "0,25%/tuần (khuyên dùng)" / "0,5%/tuần", mặc định 0,25. Thể trạng đẹp: không hỏi, lưu 0.
  - **Lịch:**
    - Số buổi mỗi tuần: chỉ có 4 và 5.
    - Thời lượng mỗi buổi: 45, 60, 75, 90 phút.
    - Giờ hay tập: ô `type="time"`.
  - **Phòng gym:**
    - Nút "Chọn tất cả (phòng gym đủ máy)".
    - Công tắc "Phòng tập có máy lạnh".
  - **Kinh nghiệm:**
    - Mức: "Mới tập (dưới 1 năm)" / "Đã tập đều 1–3 năm" / "Tập trên 3 năm".
    - Tùy chọn khai mức tạ hiện tại cho 5 bài, gửi đúng `exerciseId`: squat → `barbell-back-squat`, bench press → `barbell-bench-press`, row → `barbell-row`, overhead press → `overhead-press`, RDL → `romanian-deadlift`. Tên hiển thị lấy `exerciseById(id).nameVi`. Mỗi bài có hai ô "Mức tạ (kg)" và "Số lần". Ô "Mức tạ (kg)" cũng là `type="text" inputMode="decimal" autoComplete="off"`, đọc bằng `parseKg`. Ô "Số lần" chỉ nhận 1–10.
  - **Bước cuối:** lưu hồ sơ, dụng cụ và mức tạ khai báo, rồi gọi `POST /api/program`, đặt cờ `forge.hasProfile.<userId>` = `"1"`, xong chuyển về `/`.

- [ ] **Step 1: Viết test lỗi**
```tsx
// apps/web/test/onboarding.test.tsx
it("stops minors with the exact message and no way forward", async () => { /* age 17 → text shown, no "Tiếp tục" */ });
it("lets the user continue after tapping Bác sĩ đã đồng ý", async () => { /* symptoms yes → see_doctor → tap "Bác sĩ đã đồng ý" → POST /api/screening lần hai có attestedClearance true (lọc fetchMock.mock.calls theo init?.method; route `/api/screening` là hàm đọc `init.body`: attestedClearance true → clear, không thì see_doctor) → next step */ });
it("asks about kidney disease separately from known disease", async () => { /* câu 7 "Có", câu 3 "Không" → POST /api/screening có answers.kidneyDisease true, knownDisease false */ });
it("offers only 4 or 5 training days", async () => { /* radio labels exactly ["4", "5"] */ });
it("accepts 62,5 kg for a declared load", async () => { /* ô kg có type="text"; type 62,5 → PUT body has loadKg 62.5 */ });
it("renders /bat-dau/an-toan for a logged-in user without a profile", async () => { /* /api/me 200, /api/profile { profile: null } → hiện câu hỏi 1, không redirect lặp */ });
it("sends a logged-in user without a profile from / to /bat-dau/an-toan", async () => { /* … */ });
it("keeps a cached user on / when /api/profile is unreachable and no profile flag is stored", async () => { /* forge.me trong localStorage, fetch reject → vẫn ở Hôm nay */ });
it("flushes the outbox when the app comes back online", async () => { /* user có cache, outbox có 1 op, /api/sync lỗi mạng → dispatch window "online" với /api/sync trả 200 → outbox rỗng */ });
// apps/web/test/auth-routes.test.tsx
it("does not retry /api/me when a pending logout ends in 401", async () => {
  /* localStorage[LOGOUT_PENDING_KEY] = "1", mock /api/auth/logout trả [500, {}], render "/" qua layout _app
     → thấy màn "Đăng nhập Forge"; /api/auth/logout được gọi đúng 1 lần (helper loggedCalls); /api/me không được gọi lần nào */
});
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua, rồi chạy `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(web): add guarded app layout and onboarding wizard`

### Task 17: Web: màn "Hôm nay" và "Buổi tiếp theo"

**Files:**
- Modify: `apps/web/src/routes/_app.index.tsx`
- Create: `apps/web/src/components/NextSessionCard.tsx`
- Create: `apps/web/src/routes/_app.tap.$sessionId.tsx` (bản tạm: chỉ hiện tên buổi lấy từ `activeSession`; Task 18 thay bằng màn tập thật), để `navigate({ to: "/tap/$sessionId" })` typecheck được và test không rơi vào trang not-found.
- Modify: `apps/web/test/auth-routes.test.tsx`: thay câu "Chưa có buổi tập. Phần 1 sẽ thêm giáo án." bằng câu chữ mới của Hôm nay (khi offline mà không có `cachedPlan`: "Chưa có kế hoạch. Cần mạng để tải buổi đầu tiên."). Các test render `/` thêm mock `/api/profile` và `/api/sessions/next` khi cần. Test "stays on / with the cached user when /api/me is unreachable" đổi dòng `screen.getByText(...)` thành `expect(await screen.findByText("Chưa có kế hoạch. Cần mạng để tải buổi đầu tiên.")).toBeInTheDocument()`, vì câu này chỉ hiện sau khi query rơi về Dexie.
- Modify: `apps/web/src/routeTree.gen.ts` (do plugin sinh khi chạy `pnpm --filter @forge/web test` hoặc build; commit kèm route mới).
- Test: `apps/web/test/today.test.tsx`

**Interfaces:**
- Consumes: `GET /api/sessions/next`; `cachedPlan`, `activeSession`, `enqueue` (Task 15).
- Hành vi:
  - Query `["sessions", "next"]` dùng `networkMode: "always"` và `retry: false`. queryFn gọi `await flushOutbox()` trước (bỏ qua lỗi), để server đã có `session.finish`/`sport.log` vừa ghi, rồi mới tự gọi API và lưu kết quả vào `cachedPlan`; lỗi mạng hoặc timeout thì trả bản trong Dexie `cachedPlan` (giống `fetchMe`), và chỉ ném lỗi khi chưa có bản nào.
  - Không tải được (lỗi mạng hoặc timeout): dùng bản trong `cachedPlan` và hiện "Kế hoạch đã lưu lúc {HH:mm}". Chữ "Đang offline" để cho `OfflineBadge` có sẵn ở root lo.
  - Không tải được và chưa có `cachedPlan`: "Chưa có kế hoạch. Cần mạng để tải buổi đầu tiên."
  - Thẻ hiện "Buổi tiếp theo: {nameVi}", "Khoảng {estimatedMinutes} phút · {số bài} bài", nút "Bắt đầu".
  - Bấm "Bắt đầu": tạo `crypto.randomUUID()`, gọi `enqueue(sessionStartOp, (db) => db.activeSession.put(…))` (một transaction, `activeSession.startedAt` là chính chuỗi ISO của op), rồi chuyển tới `/tap/$sessionId`.
  - Nếu đang có `activeSession`, thẻ đổi thành "Tiếp tục buổi đang tập".
  - Có link "Vì sao buổi này?" và nút "Ghi buổi thể thao". Task 17 chỉ đặt link và nút; Task 19 nối `WhySheet` và `SportLogSheet`.
  - Giữ nút "Đăng xuất" và link "Thử đồng hồ nghỉ" trên Hôm nay; thêm link "Cài đặt" (Task 16).

- [ ] **Step 1: Viết test lỗi**
```tsx
it("shows the cached plan with its saved time when the network is down", async () => { /* fetch rejects, cachedPlan set → "Buổi tiếp theo: Thân trên A" + "Kế hoạch đã lưu lúc" */ });
it("still shows the cached plan while the browser reports offline", async () => { /* onlineManager.setOnline(false), cachedPlan set → "Buổi tiếp theo: Thân trên A" */ });
it("offers to resume an active session", async () => { /* activeSession present → "Tiếp tục buổi đang tập" */ });
it("enqueues session.start with a client UUID when starting", async () => { /* click Bắt đầu → outbox has op "session.start" with the same id as the URL */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua, rồi chạy `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(web): add today screen with offline next-session card`

### Task 18: Web: màn tập

**Files:**
- Modify: `apps/web/src/routes/_app.tap.$sessionId.tsx` (Task 17 tạo bản tạm; thay bằng màn tập thật).
- Modify: `apps/web/src/components/NextSessionCard.tsx` (gọi `unlockAudio()` trong handler, xem Interfaces).
- Create: `apps/web/src/components/SetRow.tsx`, `apps/web/src/components/RestTimer.tsx`, `apps/web/src/components/SwapSheet.tsx`, `apps/web/src/components/PainSheet.tsx`, `apps/web/src/components/EmergencyStop.tsx`
- Create: `apps/web/src/lib/wakeLock.ts`, `apps/web/src/lib/beep.ts`, TÁCH từ trang thử gym của Phần 0 (`thu-nghiem.tsx`, đã đổi thành `_app.thu-nghiem.tsx` ở Task 16), không viết lại.
- Modify: `apps/web/src/routes/_app.thu-nghiem.tsx` (dùng hai lib này); `apps/web/test/gym-test-page.test.tsx` (phải vẫn xanh).
- Modify: `apps/web/test/utils.tsx`: nhận `FakeAudioContext` và `fakeWakeLock` chuyển từ `gym-test-page.test.tsx`, để `session-player.test.tsx` dùng chung.
- Modify: `apps/web/src/routeTree.gen.ts` (do plugin sinh khi chạy `pnpm --filter @forge/web test` hoặc build; commit kèm route mới).
- Test: `apps/web/test/session-player.test.tsx`

**Interfaces:**
- Consumes: `adjustNextSetLoad`, `parseKg`, `painLight` (engine); `remainingSec(startedAtMs, restSec, nowMs)` (`apps/web/src/lib/restTimer.ts`); `getActiveSession`, `saveActiveSession`, `clearActiveSession`, `enqueue` (Task 15); `exerciseById` (content). Task 18 không dùng `explain`/`WhySheet`: chữ "Vì sao?" ở SetRow và ở đầu mỗi bài để sẵn, Task 19 nối.
- Produces:
  - Chữ ký của `wakeLock.ts` và `beep.ts` (tách nguyên logic từ trang thử gym Phần 0, trạng thái báo qua callback thay cho `setWake`/`setAudioState`/`setLastBeep`):
```ts
// apps/web/src/lib/wakeLock.ts
export type WakeState = "held" | "released" | "unsupported" | `refused:${string}`;
export function requestWakeLock(onState?: (s: WakeState) => void): Promise<() => void>;
// apps/web/src/lib/beep.ts (một AudioContext dùng chung cấp module)
export type AudioStatus = AudioContextState | "unsupported" | `error:${string}`;
export function unlockAudio(): Promise<AudioStatus>;
export function onAudioState(cb: (s: AudioStatus) => void): () => void;
export function beep(): Promise<"played" | "played_after_resume" | "no_context" | `not_played:${AudioContextState}` | `resume_error:${string}`>;
export function installAudioRearm(): () => void;
export function closeAudio(): Promise<void>;
```
  - `requestWakeLock` phải:
    - báo `"unsupported"` và trả hàm rỗng nếu không có `'wakeLock' in navigator`;
    - bắt mọi lỗi của `request` (ví dụ `NotAllowedError` khi trang ẩn hoặc pin yếu), báo `refused:<err.name>` và không ném;
    - chỉ gửi một request mỗi lúc; sentinel cũ không xoá lock mới; báo `"held"` khi có khóa và `"released"` khi hệ thống nhả;
    - chỉ xin lại khi `visibilitychange` sang `visible` và khóa cũ đã bị nhả;
    - trả về hàm nhả khóa và gỡ listener; gọi hàm nhả khi request còn treo thì khóa về sau bị nhả ngay (như `unmountedRef` của Phần 0).
    - giữ trạng thái ở cấp module: gọi lại khi đang giữ khóa hoặc request đang treo thì không gửi request mới và không thêm listener `visibilitychange` thứ hai (như `startRest` của Phần 0). Hàm nhả nào được trả về cũng nhả khóa dùng chung và gỡ listener dùng chung, nên rời màn tập không để lại listener xin khóa ở màn Hôm nay.
  - `beep.ts`:
    - `unlockAudio()` tạo hoặc resume context dùng chung, chỉ gọi trong lúc chạm. `onAudioState` báo mỗi lần context đổi trạng thái (`statechange`) và khi tạo context lỗi; trả hàm gỡ.
    - `beep()`: context `running` thì phát ngay (`"played"`); chưa `running` thì thử `resume()` ngoài chạm đúng một lần, rồi trả `"played_after_resume"`, `not_played:<state>` hoặc `resume_error:<name>`; chưa có context thì `"no_context"`.
    - `installAudioRearm()` nghe `pointerup`/`touchend` (không nghe `pointerdown`), resume khi đã có context mà chưa `running`; trả hàm gỡ.
    - `closeAudio()` đóng context dùng chung và đặt lại về `null`, để test sau không dùng lại context và listener cũ.
  - `_app.thu-nghiem.tsx` dùng các hàm trên và vẫn hiện đúng chữ chẩn đoán của Phần 0 ("đang giữ sáng", "đã nhả …", "bị từ chối: NotAllowedError", "không hỗ trợ", trạng thái AudioContext, "đã phát", "resume ngoài chạm: OK", "KHÔNG phát … state = suspended"). Khi unmount gọi hàm nhả wake lock, hàm gỡ rearm và `closeAudio()` như Phần 0. `gym-test-page.test.tsx` không đổi assertion (test suspended vẫn thấy `resume` được gọi đúng 2 lần).
  - Task 18 sửa luôn `NextSessionCard` (Task 17): handler "Bắt đầu" và "Tiếp tục buổi đang tập" gọi `void unlockAudio()` trước khi `navigate`. Route `/tap/$sessionId` gọi `requestWakeLock()` và `installAudioRearm()` khi mount (lỗi thì bỏ qua), gọi lại `void unlockAudio(); void requestWakeLock();` trong handler "Xong hiệp", và khi unmount gọi hàm nhả wake lock, hàm gỡ rearm và `closeAudio()`.
- Hành vi và câu chữ:
  - **Dòng mục tiêu của hiệp:** "{lo}–{hi} lần · còn {rir}". Mức tạ hiện "{kg} kg". Nếu `loadKg = null` thì hiện: "Chưa có mức tạ cho bài này. Chọn mức tạ mà bạn làm được {lo}–{hi} lần và còn khoảng 3 lần nữa là hết sức."
    - Bài `bodyweight` ẩn ô "Tạ (kg)" và câu hiệu chỉnh. Bài plyo ẩn thêm "Còn mấy lần nữa?".
  - **Đầu mỗi bài:** có chữ "Vì sao?" mang `exercise.reasons` của bài đó (Task 19 nối WhySheet).
  - **Ô nhập:**
    - "Tạ (kg)": `type="text" inputMode="decimal" autoComplete="off"`, đọc bằng `parseKg`, là hàm parse duy nhất. Không bao giờ dùng `type="number"` cho ô kg: trình duyệt làm sạch "62,5" thành "". Konsta `ListInput` mặc định đã là `type="text"`.
    - "Số lần".
    - "Còn mấy lần nữa?": các lựa chọn 0, 1, 2, 3, 4, 5+ (5+ lưu là 5).
  - **Bấm "Xong hiệp":**
    - Nút "Xong hiệp" chỉ bấm được khi "Số lần" là số nguyên 0–100 và, với bài `loadType = "external"`, `parseKg(ô kg)` khác `null` (kể cả set hiệu chỉnh và bài vừa đổi). Bài bodyweight và plyo được gửi `loadKg = null`.
    - Ghi log vào `activeSession` và `enqueue` op `set.log` trong cùng một transaction (`enqueue(op, alsoWrite)`). Log mang `pain = activeSession.pendingPain`, rồi `pendingPain` về `null` trong cùng transaction.
    - Tính tạ cho hiệp sau bằng `adjustNextSetLoad(loadKg, plannedSet.targetRir, actualRir, reps, ex.incrementKg)`, trong đó `plannedSet` là `PlannedSet` của hiệp vừa xong trong `activeSession.plan` (sau khi đổi bài thì dùng 3). Không gọi `targetRirFor` ở màn tập, vì `PlannedSet.targetRir` đã gồm deload, nghỉ dài, `moderateOnly` và hiệu chỉnh. Áp cho mọi bài trừ bài `loadType = "bodyweight"` và bài plyo (không có tạ hoặc RIR thì bỏ qua). Nếu người dùng đã tự sửa mức tạ hiệp sau thì không ghi đè. Kết quả `adjustNextSetLoad`, "Giảm 10%" và mức tạ người dùng tự sửa đều ghi vào `activeSession.nextLoads` (tự sửa thì `manual: true`, và autoreg không ghi đè khi `manual`). SetRow ưu tiên `nextLoads` hơn `PlannedSet.loadKg`.
    - Khi `adjustNextSetLoad` đổi tạ, SetRow của hiệp sau hiện "Đã chỉnh {from} → {to} kg" kèm chữ "Vì sao?" mang reason `autoreg.adjust` `{ from, to }` (Task 19 nối WhySheet).
    - Bắt đầu đếm nghỉ.
  - **Đồng hồ nghỉ:**
    - Hiện "Nghỉ mm:ss". Đếm nghỉ chỉ tính từ timestamp: `remainingSec(restStartedAt, restSec, Date.now())`; `setInterval` chỉ dùng để vẽ lại.
    - Có nút "Bỏ qua nghỉ".
    - Kêu bíp khi về 0.
  - **Đổi bài:**
    - Tiêu đề "Đổi bài". Danh sách lấy từ `substitutes` có sẵn trong kế hoạch, nên dùng được khi offline.
    - Chọn bài nào thì các hiệp còn lại chuyển sang bài đó, `loadKg = null`, RIR mục tiêu 3. Riêng bài plyo (chỉ đổi được sang bài plyo khác, Task 6) giữ `targetRir = null` và không hỏi hiệu chỉnh. Đổi bài ghi vào `activeSession.swaps[itemKey]`. Các log sau đó ghi `itemKey` và `swappedFrom` = exerciseId trong plan của mục đó (không phải bài vừa bị thay). Với mục có `swaps[itemKey]`, màn tập tự dựng các hiệp còn lại từ bài mới: `targetReps = ex.repRange` (plyo: `[3, 5]`), `loadKg = null`, `targetRir = 3` (plyo: `null`). Không sửa `activeSession.plan`. Đổi bài thì xoá các khóa `nextLoads` của mục đó, để bài mới không nhận tạ đã chỉnh của bài cũ.
    - Danh sách rỗng thì hiện "Không có bài thay phù hợp với dụng cụ của bạn."
  - **Báo đau:**
    - Hỏi "Đau ở mức nào? (0–10)". Giá trị được gắn vào hiệp đang làm. Mức đau lưu vào `activeSession.pendingPain` tới khi bấm "Xong hiệp".
    - Mức ≥ 6 thì hiện "Nên đổi bài hoặc giảm tạ" kèm hai nút "Đổi bài" và "Giảm 10%".
  - **Dừng khẩn cấp:**
    - Nút "Dừng khẩn cấp" mở thông báo: "Dừng tập ngay. Nếu đau ngực, khó thở hoặc chóng mặt, gọi 115."
    - Kèm link "Gọi 115" (`href="tel:115"`) và nút "Dừng buổi tập": `enqueue` op `session.abandon` với `reason: "emergency"`, cùng transaction (`alsoWrite`) xóa `activeSession` và `cachedPlan["next"]`, rồi gọi `queryClient.resetQueries({ queryKey: ["sessions", "next"] })` (reset xoá `data` cũ trong cache; nếu chỉ invalidate thì khi offline refetch lỗi vẫn giữ buổi vừa tập), về `/`, không mở FinishSheet.
  - **Kết thúc bình thường:** cuối màn có nút "Kết thúc buổi" để sẵn (Task 19 nối FinishSheet). Tên này khác nút "Dừng buổi tập" trong thông báo khẩn cấp.
  - Wake Lock được giữ suốt thời gian ở route này.

- [ ] **Step 1: Viết test lỗi**
```tsx
it("logs 62,5 kg as 62.5", async () => { /* ô kg có type="text"; type "62,5", reps 8, RIR 2, Xong hiệp → outbox set.log loadKg 62.5 */ });
it("keeps Xong hiệp disabled until reps and kg are valid", async () => { /* bài external đang hiệu chỉnh (loadKg null): ô kg trống hoặc "abc" → "Xong hiệp" disabled; kg "40", "Số lần" trống hoặc "8,5" → vẫn disabled; kg "40", reps 8 → bấm được */ });
it("raises the next set to 85 kg after an easy set at 80 kg", async () => { /* target RIR 2, actual 4, reps 8, step 2.5 → next row shows "85 kg" và "Đã chỉnh 80 → 85 kg" */ });
it("keeps the load on a deload set done at its own target", async () => { /* deload set targetRir 4, actual 4 → giữ nguyên tạ, không có "Đã chỉnh" */ });
it("resets the load and asks for calibration after a swap", async () => { /* choose substitute → calibration text shown, target "còn 3" */ });
it("keeps swappedFrom pointing at the originally planned exercise after two swaps", async () => { /* swap A→B then B→C → next set.log has exerciseId C, swappedFrom A */ });
it("offers tel:115 in the emergency sheet", async () => { /* link has href tel:115 */ });
it("ends the session from the emergency sheet without asking for effort", async () => { /* bấm "Dừng buổi tập" → outbox có session.abandon, activeSession rỗng */ });
it("holds a wake lock while the session screen is open", async () => { /* vi.stubGlobal("navigator", { onLine: true, wakeLock: { request } }) theo mẫu fakeWakeLock (test/utils.tsx) → request được gọi khi mount, release khi unmount; request reject NotAllowedError hoặc navigator không có wakeLock → màn tập vẫn hiện bình thường */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua, rồi chạy `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(web): add offline session player with autoregulation, swaps and safety stop`

### Task 19: Web: kết thúc buổi, ghi thể thao, tờ "Vì sao?"

**Files:**
- Create: `apps/web/src/components/FinishSheet.tsx`, `apps/web/src/components/SportLogSheet.tsx`, `apps/web/src/components/WhySheet.tsx`
- Modify: `apps/web/src/routes/_app.index.tsx` (link "Vì sao buổi này?" mở WhySheet với `plan.reasons` cộng `reasons` của mọi bài trong `plan.exercises`, bỏ trùng theo `ruleId` + `params`; nút "Ghi buổi thể thao" mở SportLogSheet).
- Modify: `apps/web/src/routes/_app.tap.$sessionId.tsx` (nút "Kết thúc buổi" do Task 18 đặt sẵn ở cuối màn tập mở FinishSheet; nút này khác nút "Dừng buổi tập" của thông báo khẩn cấp; chữ "Vì sao?" của SetRow và của đầu mỗi bài mở WhySheet với reason tương ứng).
- Test: `apps/web/test/finish-sport-why.test.tsx`

**Interfaces:**
- Consumes: `enqueue`, `cachedPlan`, `clearActiveSession` (Task 15); `explain`, `MUSCLE_VI` (Task 10); `queryClient` (`useQueryClient`).
- Sau khi `enqueue` ở FinishSheet và SportLogSheet: xoá `cachedPlan["next"]` (trong `alsoWrite` của `enqueue`, cùng transaction với op) rồi gọi `queryClient.resetQueries({ queryKey: ["sessions", "next"] })` (reset xoá `data` cũ trong cache; nếu chỉ invalidate thì khi offline refetch lỗi vẫn giữ buổi vừa tập), để Hôm nay không hiện lại buổi vừa tập hoặc buổi thân dưới ngay sau trận đá bóng.
- Câu chữ và hành vi:
  - **FinishSheet:**
    - Câu hỏi "Buổi tập nặng cỡ nào? (1–10)" là bắt buộc.
    - "Cảm giác": "Nhẹ" / "Vừa" / "Nặng".
    - "Có đau khớp không?"
    - Nút "Lưu buổi tập" chỉ bấm được sau khi đã chọn mức nặng. Bấm thì `enqueue` op `session.finish`, cùng transaction (`alsoWrite`) xóa `activeSession` và `cachedPlan["next"]`, rồi về `/`.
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
    - Mỗi nguồn hiện nhãn "Bằng chứng: mạnh" / "vừa" / "yếu" / "quy ước tự đặt" theo `strength` (`strong` / `moderate` / `weak` / `heuristic`).

- [ ] **Step 1: Viết test lỗi**
```tsx
it("requires an effort score before saving the session", async () => { /* button disabled until a number is picked */ });
it("logs football as outdoor by default", async () => { /* enqueue sport.log with outdoor true */ });
it("refreshes the next session after logging football", async () => { /* cachedPlan lower_a; ghi đá bóng → cachedPlan["next"] bị xoá và /api/sessions/next được gọi lại */ });
it("does not show the finished session again when offline", async () => { /* forge.me trong localStorage; queryClient nạp sẵn ["sessions","next"] = buổi upper_a (như test 401 ở Task 16) và cachedPlan upper_a; có activeSession; mọi fetch reject; renderAt("/tap/<id>", queryClient) → bấm "Kết thúc buổi", chọn mức nặng, "Lưu buổi tập" → về / → thấy "Chưa có kế hoạch. Cần mạng để tải buổi đầu tiên.", không thấy "Buổi tiếp theo: Thân trên A" */ });
it("renders the evidence card and a DOI link", async () => { /* reasons [{ruleId:"progression.double", params}] → link starts with https://doi.org/, có chữ "Bằng chứng: " */ });
it("shows exercise-level reasons in Vì sao buổi này?", async () => { /* plan.reasons rỗng, một bài có reasons [{ ruleId: "progression.double", params }] → mở "Vì sao buổi này?" trên Hôm nay → có link bắt đầu bằng https://doi.org/ */ });
```
- [ ] **Step 2–4:** chạy để thấy lỗi → viết code → chạy để thấy qua.
- [ ] **Step 5: Commit** `feat(web): add finish sheet, sport logging and why sheet`

### Task 20: Nghiệm thu bằng một buổi tập thật

**Trạng thái: chờ chủ dự án (chưa có iPhone).** Step 1: test, typecheck và check làm ngay trong worktree; deploy làm sau khi merge vào `main`, ở `/Users/xuantai/forge-pt`. Step 2 và bài thử gym trong `docs/ops/gym-test.md` làm khi có iPhone. Phần 1 coi là xong code khi Step 1 PASS.

**Files:**
- Create: `docs/ops/part1-acceptance.md`

- [ ] **Step 1: Kiểm và deploy.**
  - Run trong worktree: `pnpm test && pnpm typecheck && pnpm check` → Expected: tất cả PASS.
  - Sau khi merge vào `main`, chạy ở checkout chính `/Users/xuantai/forge-pt` (KHÔNG chạy trong worktree, vì bind-mount `/config` của tailscale sẽ bám vào worktree): `docker compose --env-file ~/.config/forge/forge.env -p forge up -d --build`.
  - Rồi `docker compose --env-file ~/.config/forge/forge.env -p forge ps` (ba dịch vụ Up, postgres healthy) và `docker compose --env-file ~/.config/forge/forge.env -p forge logs api`, phải thấy "migrate: up to date" (đã áp migration 0004).
- [ ] **Step 2: Làm trên iPhone, đánh dấu từng mục, ghi kết quả vào `docs/ops/part1-acceptance.md`:**
  1. Làm hết onboarding: khai bench 80 × 8, chọn 4 buổi, 60 phút → thấy "Buổi tiếp theo: Thân trên A". Mức tạ bench là 82.5 kg: e1RM tính ra 106.67 kg, nhắm 6 lần ở RIR 2 được 84.2 kg, làm tròn xuống thành 82.5 kg.
  2. Bấm "Bắt đầu", rồi bật chế độ máy bay.
  3. Tập 3 hiệp, một hiệp nhập "62,5". Đổi một bài. Khóa máy giữa lúc nghỉ, mở lại thấy đồng hồ vẫn đúng.
  4. Tắt hẳn app, mở lại → buổi tập vẫn còn, đủ các hiệp đã ghi.
  5. Kết thúc buổi khi vẫn đang offline. Tắt chế độ máy bay → trong 30 giây, chạy ở `/Users/xuantai/forge-pt`: `docker compose --env-file ~/.config/forge/forge.env -p forge exec -T postgres psql -U forge -d forge -Atc "select count(*) from set_logs"` bằng đúng số hiệp đã tập, không nhiều hơn.
  6. Ghi một trận đá bóng vừa xong → "Buổi tiếp theo" chuyển sang một buổi thân trên, có reason `sport.no_heavy_lower`.
  7. Ở buổi có bench tăng tạ (reason `progression.double`), mở "Vì sao?" của bài bench → thấy thẻ có link DOI mở được. Mục này làm ở buổi `upper_a` kế tiếp sau khi mọi set bench đạt đầu trên của dải lần; nếu chưa tới thì ghi "chưa tới" vào `docs/ops/part1-acceptance.md`.
  8. Trong app đã cài ra màn hình chính, chạy `await navigator.storage.persisted()` qua Safari Web Inspector và ghi kết quả vào `docs/ops/part1-acceptance.md`.
  9. Làm luôn bài thử gym (`docs/ops/gym-test.md`) trong buổi này, rồi chỉnh beep/nghỉ nếu kết quả đòi hỏi.
- [ ] **Step 3: Commit** `docs: record part 1 acceptance on a real gym session`
