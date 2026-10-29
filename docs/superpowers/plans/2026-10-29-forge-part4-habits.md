# Forge Phần 4 — Thói quen, nhắc nhở và thư viện "Vì sao?": Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Điều chỉnh (review plan 2026-10-29)

Đã áp dụng vào plan dưới đây, trừ các chỗ ghi "bỏ qua" hay "một phần" kèm lý do.

| Finding | Kết quả |
|---|---|
| SPEC-1 | Áp dụng: `expectedOn(D) = doneBefore(D) < min(⌊d·k/7⌋, max(1, d − 1))`. Tính lại H1–H8, thêm H9, H10. Hai chỗ finding tính sai đã sửa: (1) thứ Hai không bao giờ là ngày dự kiến (⌊d/7⌋ = 0), nên H4, H5, H6 cũng đổi `expectedToday` thành false, không chỉ H2, H3; (2) ca thay thế "không buổi nào trong tuần, hôm nay thứ Tư 11-04" thật ra ra `twice_plus` (Chủ nhật 11-01 của tuần trước cũng lỡ). Test Task 11, Task 14 dùng "chỉ tập 11-02, hôm nay thứ Sáu 11-06" để ra `once`. |
| CONS-6 | Bỏ qua, SPEC-1 thay thế: luật ⌈…⌉ có trần vẫn coi thứ Ba và thứ Năm là ngày lỡ khi tập thứ Hai, Tư, Sáu, Bảy (ca 1 của SPEC-1). Ý của CONS-6 (khớp mục tiêu tuần tha một buổi) nằm trong trần `max(1, d − 1)` của SPEC-1. |
| SPEC-2 | Áp dụng: Task 1 Step 0b hỏi chủ dự án. Đã có trả lời (2026-10-29, "Bỏ Phần 5"): Phần 5 ghi "Đã bỏ" [Chủ dự án 2026-10-29]; điều chỉnh khối lượng ghi "để sau" [Claude 2026-10-29] vì chủ dự án chưa trả lời riêng. |
| SPEC-3 | Áp dụng: bỏ `PUT /api/me/ai`, `AiSwitch`, `NOTE_AI_OFF`, hai test, Quyết định 8 và sửa §9 về công tắc. Lý do ghi lại: công tắc AI riêng từng người không thuộc Phần 4 (lộ trình đặt nó ở Phần 5), và "làm đơn giản thôi". Server vẫn đọc `users.ai_enabled` (mặc định true, không có giao diện). |
| SPEC-4, CONS-8, TECH-1 | Gộp thành một luật giãn cách và một câu SQL (mục "Nhận xét tuần"). Bộ số đổi thì viết lại ngay; trùng bộ số mà đã có `text` thì không gọi AI nữa. Ghim test Task 14: tick ở phút 0, 5, 60, 120, 180, 240, 300, 360; AI được gọi ở phút 0, 60, …, 300; PUT ở phút 362, lời gọi thứ 7 ở phút 365 (trong 5 phút sau PUT). |
| SPEC-4(b), CONS-15 | Gộp: câu dự phòng đổi tên thành `NOTE_FALLBACK` với chữ của SPEC-4, đúng trong mọi trường hợp. |
| SPEC-5 | Áp dụng, sửa regex: `\blỡ\b` của finding không bao giờ khớp "lỡ một" (`ỡ` không thuộc `\w`, nên `\b` cuối hỏng). Dùng `/lỡ/` không có `\b`; thêm "mười" (finding chỉ có "mươi"). Có thêm `changeKcal`. |
| SPEC-6, TECH-3 | Gộp: `refreshPush(reg, publicKey)` gỡ đăng ký khi khóa khác. Bỏ phần lưu khóa vào localStorage của TECH-3: Safari và Chrome đều có `options.applicationServerKey`; thiếu thì POST như cũ (`ponytail:`). |
| SPEC-7, SPEC-9, SPEC-10, SPEC-11 | Áp dụng. |
| SPEC-8, CONS-21 | Gộp: bỏ hằng `WEBKIT_2023`; thẻ `edu.reminder.ios_install` dùng `forge(…)` và nêu tên bài WebKit bằng chữ thường; URL ghi trong `part4-evidence-library.md`. `quiet` gắn [Claude]. |
| TECH-2, TECH-4–TECH-9, TECH-11, TECH-12 | Áp dụng. TECH-6 dùng `pushOptions` chung. |
| TECH-10 | (a), (b) áp dụng; (c) không còn áp dụng vì `PUT /api/me/ai` đã bỏ (SPEC-3). |
| TECH-13 | Áp dụng bằng comment `ponytail:` (một chủ dự án, nút thử), không thêm giới hạn 60 giây. |
| CONS-1, CONS-3, CONS-4, CONS-5, CONS-9–CONS-14, CONS-16, CONS-17, CONS-19, CONS-20 | Áp dụng (CONS-4, CONS-5, CONS-13 đã kiểm lại với code: không có `REFALO`, `GRGIC` là Grgic 2020, `SCHUMANN` có sẵn; test builder nằm ở `packages/content/test/`; tiêu đề thật là "Gọn theo thời gian"). |
| CONS-2 | Áp dụng (a), (b); (c) dùng `db.update(users)` trực tiếp như finding đề xuất. |
| CONS-7 | Áp dụng, bỏ vế `NOTE_AI_OFF` (SPEC-3). |
| CONS-18 | Không còn áp dụng: `AiSwitch` đã bỏ (SPEC-3). |
| CONS-22 | Áp dụng: Task 17a (kế hoạch "nếu… thì…" ở Cài đặt), Task 17b (push trên web). Sau SPEC-3, Task 17a chỉ còn `IfThenForm`. |

**Goal:** Chủ dự án có một nhận xét tuần ngắn do AI viết dưới khối check-in (AI chỉ diễn đạt số engine đã tính; AI hỏng thì hiện câu dự phòng cố định, check-in vẫn đủ). Thư viện "Vì sao?" lên 102 thẻ có nguồn đã kiểm, xem được từ mọi tờ "Vì sao?" (mục "Đọc thêm") và từ một màn thư viện. iPhone nhận đúng ba lời nhắc đẩy: cân buổi sáng, ngày tập, check-in tuần; tối đa 2 lời nhắc mỗi ngày, không nhắc bù khi Mac ngủ quá giờ. Hôm nay hiện kế hoạch "nếu… thì…" và một dòng "không bỏ 2 lần liền" khi vừa lỡ một ngày tập, kèm nút buổi ngắn 25 phút.

**Architecture:** Mọi quyết định là hàm thuần trong `packages/engine`: `habit.ts` (ngày tập dự kiến theo nhịp đều, trạng thái lỡ), `reminders.ts` (cửa sổ giờ, trần 2 lần/ngày, giờ im lặng), `note.ts` (bộ số gửi AI, bộ lọc câu AI, câu dự phòng). Thẻ "Vì sao?" kiến thức nằm trong `packages/content/src/topics/*.ts`, mỗi lô một file, gắn vào thẻ quy tắc qua `readFrom`. Postgres thêm bốn bảng trong một migration `0007_part4_habits`: `push_subscriptions`, `push_log`, `weekly_notes`, `if_then_plans`. API có một vòng lặp 5 phút (`runTick`) chạy trong tiến trình: gửi lời nhắc đến hạn sau khi giành chỗ `(user, kind, ngày)` trong `push_log`, rồi viết nhận xét tuần (gọi AI, có giãn cách), để AI chậm không làm trễ lời nhắc. Không request HTTP nào chờ AI. Web Push dùng payload Declarative Web Push (iOS 18.4+ tự hiện, không đánh thức service worker) cộng một `push-sw.js` dự phòng nạp qua `workbox.importScripts`; giữ `generateSW`.

**Tech Stack:** Như Phần 2, thêm đúng một dependency: `web-push@3.6.7` (dependency) và `@types/web-push@3.6.4` (devDependency) trong `apps/api`.

**Spec:** `docs/superpowers/specs/2026-10-28-forge-design.md` (§7.1, §7.7, §7.8, §7.9, §8.5, §8.6, §9, §11, §12, §14, §16, §19), sau khi Task 1 sửa theo quyết định ngày 2026-10-29. Nghiên cứu của phiên lập plan (Task 1 Step 0 chép vào repo): `docs/research/raw/part4-habit-evidence.md` (bằng chứng thói quen, nhắc việc, AI, RIR; bảng nguồn I1–I6, H1–H7, P1–P8, W1–W7, F1–F8, R1–R14), `docs/research/raw/part4-evidence-library.md` (danh sách thẻ, nhóm A/B/C, dự phòng §6), `docs/research/raw/part4-push.md` (Web Push trên iOS, VAPID, Declarative Web Push, mã lỗi Apple), `docs/research/raw/part4-codebase-map.md` (vị trí code, số dòng ngày 2026-10-29).

**Yêu cầu của chủ dự án (2026-10-29), nguyên văn:** "bỏ phần 3, làm phần còn lại của lộ trình, dọn dẹp, sửa lỗi".

**"dọn dẹp, sửa lỗi"** = Task 3 (bỏ readiness của Phần 3, tách thẻ `pain.skip_muscle`, sửa `plyo.skipped`, điền PMID). Lỗi khác phát hiện khi làm thì ghi vào cuối plan, không mở rộng phạm vi.

**Brief cùng ngày (Task 1 ghi nhãn [brief 2026-10-29]):** Phần 3 bỏ (khớp câu nguyên văn). Bỏ Phần 5 (mở cho người quen) là đề xuất của brief, **chủ dự án đã xác nhận ngày 2026-10-29 bằng câu trả lời "Bỏ Phần 5"** (Task 1 Step 0b; ghi nhãn [Chủ dự án 2026-10-29]). "Điều chỉnh khối lượng tập hằng tuần" để sau là [Claude 2026-10-29]: spec §14 Phần 4 chưa từng liệt kê nó, đầu vào của nó thuộc Phần 3 đã bỏ, và chủ dự án chưa trả lời riêng. Plan này chỉ làm Phần 4, gồm (1) nhận xét AI cho check-in tuần, (2) thư viện 100–150 thẻ có nguồn đã kiểm, (3) thông báo đẩy, đúng ba loại do chủ dự án chọn: nhắc cân buổi sáng (~07:00 nếu hôm nay chưa cân), nhắc ngày tập (ngày kế hoạch tuần có buổi, gắn với "không bỏ 2 lần liền"), nhắc check-in tuần (sáng thứ Hai khi câu hỏi tuần đã sẵn sàng), (4) kế hoạch "nếu… thì…", (5) "không bỏ 2 lần liền". Luật trước đó: "làm đơn giản thôi".

**Thứ tự thẩm quyền khi tài liệu mâu thuẫn:** câu nguyên văn của chủ dự án > brief > spec > nghiên cứu.

**Yêu cầu trước:** worktree `part4-habits` tách từ `main` = `3ab5877` (Phần 0, 1, 2 đã merge).

## Lane và phụ thuộc

Task 1 chạy trước tiên, một mình. Task 18 chạy sau cùng. Tổng 19 task (17 tách thành 17a, 17b). Ở giữa có bốn lane (A–D) chạy song song được; trong một lane, chạy theo thứ tự.

| Lane | Task | Phụ thuộc |
|---|---|---|
| — | 1 Docs: spec, lộ trình, chép nghiên cứu | không |
| A — content | 2 → 3 → (4, 5, 6 song song) → 7 | 2 sau 1. 4, 5, 6 mỗi task sửa file topic và file test riêng mà Task 2 đã tạo, chỉ cần 2. 7 cần 2–6 |
| B — engine, DB | 8, 9, 10 (song song với nhau) | 8 cần 2 (rule id `habit.*`). 9 và 10 chỉ cần 1 |
| C — API | 11, 12, 13 (song song) → 14 | 11 cần 8, 10. 12 cần 2, 9, 10. 13 cần 8, 10. 14 cần 8, 11, 12, 13 |
| D — web | 15, 16 (song song) → 17a → 17b | 15 cần 7, 11. 16 cần 7, 12. 17a cần 7, 11. 17b cần 13, 17a (7, 17a, 17b cùng sửa `_app.cai-dat.tsx`) |
| — | 18 Docs: `docs/ops.md` | cần 13, 14, 17b |

File dùng chung và task sở hữu: `packages/engine/src/domain.ts` (2, 3), `packages/content/src/evidence.ts` (2, 3), `packages/content/src/topics/index.ts` (chỉ 2; 4–6 không sửa), `packages/engine/src/index.ts` (8, 9: mỗi task một dòng `export *`), `apps/api/src/app.ts` (11, 12, 13: mỗi task một dòng `app.route`; Task 13 thêm `push?: PushSender` và import vào `AppDeps`), `apps/api/test/utils.ts` (chỉ 13), `apps/web/src/components/WhySheet.tsx` (7), `apps/web/src/routes/_app.cai-dat.tsx` (7, 17a, 17b, theo thứ tự lane). Khi gộp lane, xung đột chỉ được phép ở các dòng import/export/route đó.

## Global Constraints

- Như Phần 1 và Phần 2:
  - Node 22 type stripping: import có đuôi `.ts`, `import type`, không enum, namespace hay parameter property. Dùng pnpm, Biome, Vitest và TDD.
  - Câu chữ trong app bằng tiếng Việt, comment code bằng tiếng Anh.
  - Lọc test theo file bằng `pnpm --filter <pkg> test <tên>`, không chèn `--`.
  - File mới trong `packages/engine/src/` được thêm `export * from "./<file>.ts"` vào `index.ts` ngay trong task tạo ra nó; giữ `ENGINE_VERSION`.
  - Test có thân chỉ là comment `/* … */` là đặc tả. Người làm task phải viết đủ phần chuẩn bị và `expect` theo comment, và Step 2 phải thấy test đó đỏ.
- Engine thuần: không đọc đồng hồ, không số ngẫu nhiên. Ngày và tuần theo `Asia/Ho_Chi_Minh` (+07, không giờ mùa hè), tuần bắt đầu thứ Hai 00:00 +07. Dùng lại `localDate`, `weekStartLocal`, `addDays`, `daysBetween` của `packages/engine/src/time.ts`; không thêm hàm giờ mới ngoài `localMinutes` (Task 8).
- Dependency: chỉ thêm `web-push@3.6.7` và `@types/web-push@3.6.4` vào `apps/api` (Task 13), commit `pnpm-lock.yaml` trong cùng commit, vì Dockerfile chạy `pnpm install --frozen-lockfile`. Không thêm thư viện cron, thư viện UI hay thư viện push phía web.
- Ngoài phạm vi:
  - mọi thứ của Phần 3: check-in sáng, sRPE dùng cho đèn hồi phục (sRPE cuối buổi của Phần 1 cho deload phản ứng giữ nguyên, đã có từ trước), đèn hồi phục, rượu bia, thời tiết/WBGT/AQI, kế hoạch ngoài trời, Phím tắt iOS, nhịp tim, bước chân;
  - mọi thứ của Phần 5 (đã bỏ, [Chủ dự án 2026-10-29]): lời mời thành viên, sổ đồng ý, xuất/xóa dữ liệu, trần chi phí AI, trang "Nguồn & giấy phép", bộ golden 60 ca, mẫu 2/3/6 buổi;
  - hiệu chuẩn RIR bằng AMRAP (lý do ở mục "Quyết định của Claude");
  - "điều chỉnh khối lượng tập hằng tuần theo dữ liệu" (mục 2 Phần 4 trong lộ trình cũ): ngoài plan này, để sau [Claude 2026-10-29] (Task 1 Step 0b, spec §22);
  - AI trả lời câu hỏi "Vì sao?" tự do; tóm tắt tiếng Anh trên thẻ; bảng `recommendations`;
  - cài đặt riêng cho từng lời nhắc, `app_badge`, nút hành động trong thông báo, `mutable: true`, `pushsubscriptionchange`, `injectManifest`.
- AI (spec §9 "engine tính, AI giải thích"):
  - chỉ `runTick` gọi `ai.chat`; không route HTTP nào chờ AI;
  - AI chỉ nhận `NoteFacts` (Task 9): không tên, không `userId`, không chữ của kế hoạch "nếu… thì…";
  - mọi chữ số trong câu AI phải là một số của `NoteFacts`, câu không có số viết bằng chữ và không nói về buổi lỡ (`acceptNote`); câu không qua thì không lưu;
  - chuỗi rỗng từ AI là lỗi (stub test `chat` trả `""`);
  - `maxTokens: 1024` (ops.md: token suy nghĩ của Gemini tính vào giới hạn);
  - tôn trọng `users.ai_enabled` (cột có sẵn, mặc định true, không có giao diện): false thì không gọi AI và hiện `NOTE_FALLBACK`.
- Push:
  - không gửi bù: ngoài cửa sổ thì không gửi gì; mỗi `(user, kind, ngày địa phương)` gửi tối đa một lần, giành chỗ bằng khóa chính của `push_log` trước khi gửi;
  - tối đa 2 lời nhắc mỗi ngày địa phương; không gửi trong giờ im lặng 21:00–06:00 [Claude];
  - `TTL` = số giây còn lại của cửa sổ, tối thiểu 1; `urgency: "high"`; `topic` = kind;
  - endpoint chỉ nhận host trong danh sách cho phép (chống SSRF; API công khai qua Funnel);
  - khóa VAPID chỉ đọc từ biến môi trường; trên máy chủ nằm trong `~/.config/forge/forge.env` do chủ dự án tự thêm. Claude không đọc, không ghi file đó, không đụng Docker project `forge` đang chạy, cổng 5432, 54329, 20128. Postgres dev là 54330.
- Câu chữ tích cực, không trách, không đếm số lần lỡ ("lỡ N lần" bị cấm), không màu đỏ. Chế độ "Ẩn số" áp cho nhận xét AI.
- "Vì sao?": mọi quy tắc mới có thẻ. Thẻ có 1–2 nguồn, nguồn nào cũng có DOI/PMID thật hoặc là `forge("…")` (`strength: "heuristic"`). Con số trong thẻ phải truy được về abstract của nguồn của chính thẻ đó. Ngoại lệ: hằng số cấu hình của Forge (giờ nhắc, trần nhắc, 25 phút) được ghi nếu khớp `REMINDERS` hoặc hằng số engine. Diễn đạt bằng lời của mình; không chép văn bản, bảng hay hình của Lally 2010, Klasnja 2019 và các bài Wiley, OUP, Elsevier, LWW. Không độn thẻ chỉ có `forge()` để đủ số.
- Giao diện: vùng bấm ≥ 44pt (`min-h-11`); `<button>` trong `<form>` có `type`. Thành phần mới của Hôm nay (dòng "không bỏ 2 lần liền", `IfThenCard`, nút buổi ngắn) và mọi thẻ hay topic mới không chứa "Tuần này". `StreakCard` giữ "Tuần này x/y buổi". Khi `/api/stats` lỗi, Hôm nay không có chữ "Tuần này" (`media-motivation.test.tsx:154–160`). Hôm nay chỉ có đúng một link tên "Cài đặt".
- API: mỗi file route export `xRoutes(deps)`; route mới gắn `requireUser(deps), requireNotBlocked(deps)` theo từng route; đọc body qua `readBody`; giờ lấy từ `deps.now()`; mount trước `serveWeb`; thiếu hồ sơ trả 409 "Cần điền hồ sơ trước".
- DB: module schema mới ghép vào `schema` trong `client.ts` và export ở `index.ts`; `user_id` có `onDelete: "cascade"`; union viết tay; migration sinh bằng `pnpm --filter @forge/db db:generate --name part4_habits` (ra `0007_part4_habits`), commit `.sql`, `meta/0007_snapshot.json` và journal.
- Web: route mới `_app.<slug>.tsx`, commit `routeTree.gen.ts` sinh lại; tiêu đề màn `<Navbar title={<h1>…</h1>} />`.
- Commit dạng `type(scope): mô tả`, kèm trailer `Co-Authored-By: Claude Sonnet <noreply@anthropic.com>`. Trước mỗi commit chạy `pnpm check`, `pnpm typecheck` và test của các package vừa sửa. Không push.

## Định nghĩa và hằng số

Nhãn: [Brief] = brief 2026-10-29; [Spec]; [Claude] = lựa chọn đổi được bằng một hằng số.

### Ngày tập dự kiến và "không bỏ 2 lần liền" (Task 8, `habit.ts`)

```
d = daysPerWeek (số slot của template đang dùng: 4 hoặc 5)
k(D) = thứ của D trong tuần, thứ Hai = 1 … Chủ nhật = 7
doneBefore(D) = số ngày tập (trainedDays) trong cùng tuần với D và < D
expectedOn(D) = doneBefore(D) < min(floor(d · k(D) / 7), max(1, d − 1))
                                     // "behind an even pace if D is skipped", capped at the forgiving weekly target
                                     // d = 4 → 0,1,1,2,2,3,3; d = 5 → 0,1,2,2,3,4,4 (Monday is never expected)
missed(D) = expectedOn(D) && D ∉ trainedDays
missState(today): đi lùi D = today − 1 … max(since, today − 14):
  D ∈ trainedDays → dừng; missed(D) → đếm; đếm = 2 → dừng
  0 → "none", 1 → "once", 2 → "twice_plus"                 // chỉ trạng thái, không bao giờ là số đếm
expectedToday = expectedOn(today) && today ∉ trainedDays
reasons: once → [habit.missed_once, habit.minimum_session]; twice_plus → [habit.never_miss_twice, habit.minimum_session]; none → []
```

- Nghĩa: ngày D là ngày tập dự kiến khi bỏ D thì cuối ngày D tụt sau nhịp đều; tuần đã đạt `max(1, d − 1)` buổi (mục tiêu chuỗi tuần tha một buổi, `weekStreak`) thì không còn ngày dự kiến nào. Không gắn thứ cố định: tập thứ Hai, Tư, Sáu, Bảy hay thứ Hai, Ba, Tư đều không có ngày lỡ. Thứ Hai không bao giờ dự kiến, nên thứ Hai không có nhắc tập.
- `trainedDays` (API tính): ngày địa phương của mọi buổi `done`, cộng ngày của buổi `in_progress` bắt đầu hôm nay. Buổi `abandoned` và buổi thể thao không tính. `since` = ngày sau ngày địa phương của `programs.started_at` của chương trình đang dùng (đổi số buổi ở Cài đặt tạo chương trình mới, và ngày đổi không bị tính là lỡ); ngày trước `since` bỏ qua.
- Buổi tập xong offline còn nằm trong outbox chưa đồng bộ: server chưa thấy, nên lời nhắc tập có thể vẫn gửi. Chấp nhận; ghi trong thẻ `edu.reminder.training_day`. Vì vậy câu nhắc không nói tới buổi lỡ.
- Ca ghim (d = 4, tuần thứ Hai 2026-11-02 … Chủ nhật 11-08, `since` = 2026-10-27 (chương trình bắt đầu 10-26) trừ khi ghi khác; tuần trước 10-26 … 11-01 không có buổi nào trừ khi ghi khác):

| Ca | trainedDays | today | missState | expectedToday |
|---|---|---|---|---|
| H1 | 11-02, 11-03, 11-05, 11-07 | mỗi ngày 11-03 … 11-08 | `none` mọi ngày | false mọi ngày (luôn đúng hoặc đi trước nhịp) |
| H2 | 11-02, 11-03 | 11-06 (thứ Sáu) | `none` (11-04: 2 < 1 sai; 11-05: 2 < 2 sai) | false (2 < 2 sai) |
| H3 | 11-02, 11-03 | 11-07 (thứ Bảy) | `none` | true (2 < 3) |
| H4 | 11-02, 11-03, 11-07 | 11-08 | `none` | false (3 < 3 sai: tuần đã đạt 3 buổi) |
| H5 | 11-02, 11-03, 11-05, 11-07 | 11-09 (thứ Hai) | `none` (11-08 không dự kiến, 11-07 tập) | false (thứ Hai: 0 < 0 sai) |
| H6 | 10-12; `since` 10-05 | 11-02 (thứ Hai) | `twice_plus` (11-01, 10-31 lỡ) | false (thứ Hai) |
| H7 | 11-02, 11-03, và buổi `in_progress` bắt đầu 11-05 | 11-05 | `none` | false |
| H8 | không có; `since` 11-04 | 11-05 | `once` (11-04 lỡ: 0 < 1; 11-02, 11-03 trước `since`) | true (0 < 2) |
| H9 | 11-02, 11-04, 11-06, 11-07 | mỗi ngày 11-03 … 11-08 | `none` mọi ngày | false mọi ngày (11-03: 1 < 1 sai; 11-05: 2 < 2 sai) |
| H10 | 11-02, 11-03, 11-04 | 11-09 (thứ Hai) | `none` (11-05 … 11-08: đã 3 buổi, không dưới ngưỡng nào) | false |
| H11 | 11-02 | 11-06 (thứ Sáu) | `once` (11-05 lỡ: 1 < 2; 11-04, 11-03: 1 < 1 sai; 11-02 tập) | true (1 < 2) |

### Lịch nhắc (Task 8, `reminders.ts`)

```ts
export type ReminderKind = "weigh_in" | "training" | "weekly";
export const REMINDERS = {
  tickMinutes: 5,
  weighIn: { from: "07:00", to: "10:00" }, // [Brief] ~07:00; skipped once weighed in today
  weekly: { from: "07:00", to: "11:00" }, // Mondays; when due it replaces that day's weigh-in reminder [Claude]
  trainingLeadMinutes: 60, // to = clamp(preferred ?? "18:00", "06:30", "21:00"); from = max(to − 60 min, "06:00") [Claude]
  trainingDefault: "18:00", // when profiles.preferred_time is null [Claude]
  quiet: { from: "21:00", to: "06:00" }, // [Claude] (§7.9 only says "có giờ im lặng"); nothing in [21:00, 06:00)
  maxPerDay: 2, // [Spec] §7.9
} as const;
```

- Cửa sổ là nửa mở `[from, to)` theo phút địa phương. Ngoài cửa sổ không gửi, kể cả khi chưa gửi (không nhắc bù).
- `dueReminders` chọn theo thứ tự `weekly`, `weigh_in`, `training`:
  - `weekly`: thứ Hai, trong cửa sổ, `weeklyReady`, chưa gửi hôm nay. `variant` = `"weigh_first"` khi chưa cân hôm nay, ngược lại `"plain"`.
  - `weigh_in`: trong cửa sổ, chưa cân hôm nay, chưa gửi, và `weekly` không được chọn hay đã gửi hôm nay (thứ Hai hai lời nhắc buổi sáng gộp làm một).
  - `training`: trong cửa sổ tập, `habit.expectedToday`, chưa gửi. `variant` = `habit.missState`.
  - Dừng khi `sentToday.length + số đã chọn = 2`.
  - `ttlSeconds = max(1, floor((cuối cửa sổ − now) / 1000))`.
- `weeklyReady` (API tính, chỉ thứ Hai trong cửa sổ weekly): sau `loadTargets`, `intake !== null && intake.answer === null`. Đã trả lời hoặc đang `paused_screening` thì false, và nhắc cân quay lại.
- Ca ghim (giờ +07; 2026-11-02 là thứ Hai, 11-03 thứ Ba):

| Ca | now (+07) | Đầu vào khác | Kết quả |
|---|---|---|---|
| R1 | 11-03 07:00:00 | chưa cân | `[{ weigh_in, ttl 10800 }]` |
| R2 | 11-03 09:59:30 / 10:00:00 | chưa cân | ttl 30 / `[]` |
| R3 | 11-03 08:10 / 11:00 | chưa cân (Mac vừa thức) | ttl 6600 / `[]` |
| R4 | 11-02 07:05 | chưa cân, `weeklyReady` | `[{ weekly, weigh_first, ttl 14100 }]`, không có `weigh_in` |
| R4b | 11-02 07:05 | chưa cân, `weeklyReady` false | `[{ weigh_in, ttl 10500 }]` |
| R5 | 11-03 17:30 | `preferredTime` "18:00", `expectedToday`, `sentToday` ["weigh_in"] | `[{ training, none, ttl 1800 }]` |
| R6 | 11-03 17:30 | như R5 nhưng `sentToday` ["weigh_in", "weekly"] | `[]` (trần 2; ca tổng hợp, không xảy ra với lịch hiện tại vì thứ Hai không có nhắc tập; ghim trần trong `dueReminders`) |
| R7 | 11-03 06:00 / 05:59 | `preferredTime` "06:30", `expectedToday` | ttl 1800 / `[]` (giờ im lặng) |
| R8 | 11-03 20:30 | `preferredTime` "23:00", `expectedToday` | `[{ training, ttl 1800 }]` (to kẹp về 21:00) |
| R9 | 11-03 17:30 | `preferredTime` null, `expectedToday`, `missState` "once" | `[{ training, once, ttl 1800 }]` |

### Lời nhắc gửi đi (Task 13, `push/messages.ts`)

Payload Declarative Web Push, không `mutable`:
`{ "web_push": 8030, "notification": { "title": "Forge", "body": …, "navigate": ORIGIN + path, "lang": "vi", "tag": "<kind>-<YYYY-MM-DD>" } }`

| kind / variant | body | path |
|---|---|---|
| `weigh_in` | "Cân sáng nay nhé: sau khi đi vệ sinh, trước khi ăn." | `/` |
| `weekly` / `plain` | "Check-in tuần đã sẵn sàng: xem calo tuần mới và trả lời một câu hỏi." | `/tuan-nay` |
| `weekly` / `weigh_first` | "Cân sáng nay rồi xem check-in tuần nhé." | `/` |
| `training` / `none` | "Hôm nay là ngày tập. Buổi tiếp theo đã sẵn sàng." | `/` |
| `training` / `once` | "Hôm nay là ngày tập. Quay lại nhịp thôi, buổi ngắn 25 phút cũng được tính." | `/` |
| `training` / `twice_plus` | "Quay lại thôi, không cần bù. Buổi ngắn 25 phút hôm nay cũng được tính." | `/` |
| thông báo thử | "Thông báo thử của Forge đã tới." (tag `test`) | `/cai-dat` |

### Nhận xét tuần (Task 9, `note.ts`; Task 12, 14)

```ts
export interface NoteFacts {
  goal: Goal; status: CheckinStatus; targetKcal: number; maintenanceKcal: number;
  fromKcal: number | null; toKcal: number | null; changeKcal: number | null; // |toKcal − fromKcal|, null when no change
  undone: boolean;
  weekKg: number; slopeKgPerWeek: number | null; // frozen on this week's check-in row: inputs.weightKg, inputs.slopeKgPerWeek
  intake: IntakeAnswer | null;
  sessionsDone: number; sessionsTarget: number; // last week (m − 7 … m − 1), done gym sessions vs max(1, slots − 1)
}
export const NOTE = { maxChars: 600, maxTokens: 1024, retryMinutes: 60, maxAttempts: 6 } as const; // [Claude]
export const NOTE_FALLBACK = "Chưa có nhận xét tuần. Thay đổi của tuần vẫn được áp dụng; bấm “Vì sao calo tuần này?” để xem lý do.";
export const NOTE_HIDDEN = "Nhận xét có số liệu nên đang ẩn.";
```

- `acceptNote(text, facts)`: trim; trả `null` khi rỗng, dài hơn 600 ký tự, chứa `http`, hoặc khớp `/trăm|nghìn|ngàn|triệu|chục|mươi|mười|rưỡi|gấp đôi|gấp ba|lỡ|bỏ buổi/i` (số viết bằng chữ, nói về buổi lỡ; không dùng `\b` vì `ỡ` không thuộc `\w`; chặn nhầm thì câu dự phòng hiện, an toàn). `ponytail:` số nhỏ viết bằng chữ ("hai buổi") vẫn lọt; prompt bắt viết số bằng chữ số. Mọi token `/\d+(?:[.,]\d+)*/g` được đọc thành số: dạng `^\d{1,3}(\.\d{3})+$` là số có dấu chấm nghìn ("3.230" = 3230), còn lại dấu phẩy là thập phân ("0,18"). Token nào không bằng (sai số ≤ 0,05) giá trị tuyệt đối của một số khác null trong `facts` thì trả `null`. Qua hết thì trả chuỗi đã trim.
- Cân trong `NoteFacts` lấy từ dòng check-in của tuần (đóng băng từ thứ Hai), không lấy `trendKg`/`rateKgPerWeek` của hôm nay: cân buổi sáng giữa tuần không được làm đổi bộ số, nếu không nhận xét bị viết lại mỗi ngày. Ngoại lệ chấp nhận được: khi kẹp an toàn theo cân hiện tại hoặc đổi mục tiêu làm `targetKcal` đổi giữa tuần, hash đổi, nhận xét cũ ẩn và được viết lại ngay (attempts về 1).
- Lưu: `weekly_notes (user_id, week_start)` giữ `facts_hash` = sha256 hex của `JSON.stringify(facts)` (thứ tự khóa cố định như interface). Nhận xét chỉ được hiện khi `facts_hash` khớp bộ số hiện tại, nên trả lời câu hỏi ăn hay bấm Hoàn tác làm nhận xét cũ biến mất cho tới khi viết lại.
- Giãn cách ("viết bù khi AI có lại", spec §9), giành lượt **trước** khi gọi AI:
  - Chưa có dòng, hoặc `factsHash` khác dòng đã lưu: đặt hash mới, `text = null`, `attempts = 1`, `last_attempt_at = now`, rồi gọi AI ngay (bỏ qua giãn cách: lượt tick kế tiếp, ≤ 5 phút, viết lại sau khi trả lời câu hỏi ăn hay Hoàn tác).
  - Hash trùng: không gọi khi `text` khác null. Chỉ gọi khi `text` null, `attempts < 6` và `now − last_attempt_at ≥ 60 phút`; khi đó `attempts + 1`, `last_attempt_at = now`.
  - Cả hai nhánh là một câu `insert … onConflictDoUpdate({ target: [weeklyNotes.userId, weeklyNotes.weekStart], set, setWhere }).returning()` (drizzle 0.45); không có dòng trả về thì `"skipped"`. `now` lấy từ `deps.now()`, không dùng `now()` của SQL (test điều khiển đồng hồ). Dạng SQL: `insert … values ($u, $m, $h, null, 1, $now) on conflict (user_id, week_start) do update set facts_hash = excluded.facts_hash, text = case when weekly_notes.facts_hash = excluded.facts_hash then weekly_notes.text end, attempts = case when weekly_notes.facts_hash = excluded.facts_hash then weekly_notes.attempts + 1 else 1 end, last_attempt_at = $now, updated_at = $now where weekly_notes.facts_hash <> excluded.facts_hash or (weekly_notes.text is null and weekly_notes.attempts < 6 and weekly_notes.last_attempt_at <= $now - interval '60 minutes') returning attempts`.
  - AI trả câu qua `acceptNote` thì ghi `text` với điều kiện `facts_hash` vẫn là hash vừa giành.
  - Tối đa 6 lời gọi cho một bộ số, dù AI hỏng, trả 429, trả rỗng hay trả số lạ; đã có nhận xét thì không gọi lại.
- Prompt (Task 12, `noteMessages`): một tin `system` cố định và một tin `user` là `JSON.stringify(facts)`:
  > Bạn viết nhận xét tuần cho app tập gym Forge. Viết 2–3 câu tiếng Việt, giọng tích cực, giải thích các con số trong dữ liệu. Chỉ dùng đúng các con số có trong dữ liệu, không thêm số mới, không đổi đơn vị. Viết mọi con số bằng chữ số, đúng như trong dữ liệu. Không trách, không nói về buổi lỡ hay số buổi còn thiếu. Không đề xuất thay đổi chỉ tiêu hay bài tập, không khuyên y tế, không nhắc thuốc hay chất cấm. Không chào, không dùng tên người dùng. `status` nghĩa là: calibrating = đang hiệu chỉnh, few_weighins = ít lần cân, too_little_data = chưa đủ dữ liệu, adjusted = đã chỉnh chỉ tiêu, on_track = giữ chỉ tiêu, paused_screening = tạm dừng vì sàng lọc sức khỏe, intake_off = tuần ăn lệch chỉ tiêu, recheck = cần kiểm tra lại. `intake`: less = ăn ít hơn, about = gần đúng, more = nhiều hơn. `goal`: gain = tăng cân, lose = giảm cân, recomp = giữ cân, đổi vóc dáng.

### Thư viện "Vì sao?" (Task 2–7)

- **Thẻ quy tắc** (`EvidenceCard`, `ruleId ∈ ALL_RULE_IDS`), như cũ: 38 − 1 (`readiness.adjusted`, Task 3) + 1 (`pain.skip_muscle`, Task 3) + 5 (Task 2) = **43**.
- **Thẻ kiến thức** (`TopicCard`, id `edu.<nhóm>.<tên>`): Task 2 (11) + Task 4 (10) + Task 5 (17) + Task 6 (21) = **59**.
- **Tổng 102**, ghim bằng test ở Task 7, kèm `100 ≤ n ≤ 150`.
- Một thẻ mất nguồn khi đối chiếu abstract (nguồn nào chưa có chữ "(abs)" trong `part4-habit-evidence.md`/`part4-evidence-library.md` thì phải đọc abstract trên PubMed trước khi viết) thì thay bằng thẻ dự phòng ghi trong task đó; hết dự phòng thì dừng và báo người điều phối, không độn thẻ `forge()`.

### Quyết định của Claude (ghi vào spec §22 ở Task 1)

1. **Ngày tập dự kiến** = ngày mà nếu không tập thì tụt sau nhịp đều; không gắn thứ cố định (giáo án xoay vòng, spec §7.2), không thêm cột "thứ tập"; tuần đạt `max(1, d − 1)` buổi thì không còn ngày lỡ. Thứ Hai không bao giờ là ngày dự kiến, nên thứ Hai không có nhắc tập. Đổi bằng một hàm.
2. **Thứ Hai gộp nhắc cân vào nhắc check-in** để nhắc ít (một lời nhắc buổi sáng thay vì hai) mà vẫn đủ ba loại chủ dự án chọn. Thứ Hai không có nhắc tập (Quyết định 1), nên mỗi ngày thực tế có tối đa 2 lời nhắc; trần 2 lần/ngày (spec §7.9) vẫn ghim trong `dueReminders`.
3. **Giờ nhắc tập** = 60 phút trước "Giờ hay tập" của hồ sơ (đổi ở Cài đặt), mặc định 18:00. Giờ nhắc cân và check-in cố định. Câu §7.9 "Nhắc check-in lúc 7:00, mỗi người tự đổi được" (check-in sáng của Phần 3) được viết lại.
4. **Vòng lặp 5 phút trong tiến trình API**, không cron, không launchd: không thêm dependency, chống trùng bằng khóa trong DB, không gửi bù sau khi Mac ngủ.
5. **Vòng lặp tính dòng check-in của tuần từ 07:00 thứ Hai** (để biết câu hỏi tuần đã sẵn sàng). Kết quả giống lần mở app đầu tiên vì bộ chỉnh chỉ dùng cân trước thứ Hai (`targets.ts` `weekCtx`). Hệ quả: tuần Mac thức lúc 07:00–11:00 thứ Hai luôn được tính, kể cả khi không mở app.
6. **AMRAP để hiệu chuẩn RIR: không làm.** Nghiên cứu thấy cách đo gọi RIR giữa set vững và tương đối rẻ, nhưng chính nghiên cứu khuyên cắt nó đầu tiên khi cần gọn; nó vẫn phải đi qua `PlannedSet`, `set_logs`, `sync.ts` và Dexie; câu hỏi số 10 cho chủ dự án ở `docs/research/02-thuat-toan-dua-tren-bang-chung.md` (có chấp nhận set AMRAP định kỳ trên máy không) chưa được trả lời; kết luận "vững và rẻ" nằm ở `part4-habit-evidence.md` §3; theo "làm đơn giản thôi" nên không làm, thay bằng thẻ `edu.rir.accuracy`. Lợi ích cũng nhỏ (lệch trung bình khoảng 1 rep, Halperin 2022; tập sát failure chỉ thêm ES 0,19, Refalo 2023).
7. **Thẻ chỉ tiếng Việt.** §8.6 "tóm tắt tiếng Anh" bỏ: app một người dùng, §4 đã loại giao diện tiếng Anh. `rule_id` của mỗi khuyến nghị đã lưu trong `Reason` của buổi tập và chỉ tiêu; nguồn (`evidence_ids`) là nguồn của thẻ ứng với `rule_id` đó, nên không thêm bảng `recommendations`.

## Review Focus

1. **Mac ngủ qua giờ nhắc, hoặc container khởi động lại giữa cửa sổ**: thức 08:10 thì gửi đúng một lần với TTL tới 10:00; thức 11:00 thì không gửi gì, không dồn; hai lượt chạy trùng hoặc tiến trình mới cùng DB không gửi lại. Test: Task 8 (R2, R3), Task 14 (`claims once across ticks and restarts`, `sends nothing after the window`).
2. **Sáng thứ Hai**: nhắc check-in thay nhắc cân (một lời nhắc buổi sáng); trả lời câu hỏi tuần trước 07:00 thì nhắc cân quay lại; thứ Hai không có nhắc tập. Trần 2 lời nhắc mỗi ngày vẫn ghim bằng ca tổng hợp. Test: Task 8 (R4, R4b, R5, R6), Task 14 (`monday sends the check-in reminder, not the weigh-in one`).
3. **AI hỏng, trả 429, trả rỗng, bịa số (kể cả số viết bằng chữ), hoặc bộ số đổi sau khi AI đã viết** (trả lời câu hỏi ăn, Hoàn tác): check-in không chờ AI; câu dự phòng không có chữ số và đúng trong mọi trường hợp; nhận xét cũ không hiện khi bộ số đã đổi và được viết lại ở lượt tick kế tiếp; không quá 6 lời gọi mỗi bộ số, cách nhau ≥ 60 phút; đã có nhận xét thì không gọi lại. Test: Task 9 (N1–N9), Task 12 (`serves a stored note only for the facts it was written for`, `writes notes with spacing and a cap…`), Task 14 (`spaces AI retries and caps them`).
4. **Nghỉ dài, buổi đang tập, lịch tùy hứng**: không bao giờ hiện số lần lỡ; buổi đang tập hôm nay tính là đã tập; tuần đạt `max(1, d − 1)` buổi thì không có ngày lỡ, dù tập vào thứ nào. Test: Task 8 (H4, H5, H6, H7, H9, H10), Task 15 (`invites a return after a miss and never counts misses on Hôm nay`).
5. **Cài lại app trên iPhone hoặc đổi khóa VAPID; endpoint lạ**: 404/410/403 `VapidPkHashMismatch` xóa đăng ký ở server; đổi khóa thì mở app là Forge gỡ đăng ký cũ trên máy, Cài đặt hiện lại "Bật nhắc nhở" và chủ dự án bấm một lần (iOS đòi cử chỉ); endpoint ngoài danh sách host bị từ chối 422; `expirationTime: null` của iPhone được nhận. Test: Task 13 (`maps gone subscriptions`, `rejects endpoints outside the push services`, `subscribes, re-subscribes and unsubscribes`), Task 14 (`drops a gone subscription and keeps the claim`), Task 17b (`refreshes the subscription on app open`).

---

### Task 1: Docs: spec và lộ trình theo quyết định 2026-10-29; chép nghiên cứu

**Files:**
- Create (Step 0): `docs/research/raw/part4-habit-evidence.md`, `docs/research/raw/part4-evidence-library.md`, `docs/research/raw/part4-push.md`, `docs/research/raw/part4-codebase-map.md`, `docs/research/raw/part4-verify/results.json`, `results2.json` … `results5.json`
- Modify: `docs/superpowers/specs/2026-10-28-forge-design.md`, `docs/superpowers/plans/2026-10-28-forge-roadmap.md`

**Interfaces:** Không có code. Mỗi chỗ sửa đánh dấu **[Chủ dự án 2026-10-29]** (chỉ câu nguyên văn ở đầu plan), **[brief 2026-10-29]** hoặc **[Claude, Phần 4]**. Không đặt "bỏ Phần 5" trong ngoặc kép nguyên văn.

- [ ] **Step 0: Chép nghiên cứu vào repo.** Từ `/private/tmp/claude-501/-Users-xuantai/e5f968c9-4906-4b7b-968a-2f119c6dcc3d/scratchpad/part4/`: `habit-evidence.md` → `part4-habit-evidence.md`, `evidence-library.md` → `part4-evidence-library.md`, `push-research.md` → `part4-push.md`, `codebase-map.md` → `part4-codebase-map.md`, và `verify/results*.json` → `docs/research/raw/part4-verify/`. Thiếu file thì dừng và báo người điều phối, không viết lại từ trí nhớ. Kiểm tra: `grep -c "10.1371/journal.pone.0206294" docs/research/raw/part4-habit-evidence.md` ≥ 1 và `grep -c "VapidPkHashMismatch" docs/research/raw/part4-push.md` ≥ 1.
- [x] **Step 0b: Hỏi chủ dự án hai câu** (ĐÃ TRẢ LỜI 2026-10-29). (1) Bỏ Phần 5 (mở cho người quen)? Chủ dự án trả lời nguyên văn "Bỏ Phần 5". (2) Hoãn "điều chỉnh khối lượng tập hằng tuần theo dữ liệu"? Chưa trả lời riêng; ghi "để sau" với nhãn **[Claude 2026-10-29]** và lý do (spec §14 Phần 4 chưa từng liệt kê; đầu vào thuộc Phần 3 đã bỏ). Câu trả lời chép nguyên văn vào §22. Step 1 áp dụng nhánh "bỏ Phần 5": §1 "và vài người quen" (bỏ) và việc AI "trả lời câu hỏi ngắn" (ghi "để sau"); §3 câu lời mời và "Chỉ người từ 18 tuổi" (chỉ còn chủ dự án); §6 mục 19 thêm "thay mục 5 và 17"; §7.1 mục 1–2 (lời mời, màn đồng ý: "chỉ khi mời người khác"); §8.7 "ghi vào sổ đồng ý" (bỏ); §14 Phần 5 → "**Đã bỏ**"; §17 rủi ro Luật 91 → "chỉ khi mời người khác"; lộ trình hàng 5 và mục "Phần 5" → "Đã bỏ", gắn nhãn **[Chủ dự án 2026-10-29]**.
- [ ] **Step 1: Sửa spec**

  | Mục | Sửa thành |
  |---|---|
  | §1 | Đoạn 1: bỏ "theo dõi hồi phục bằng check-in buổi sáng, ". |
  | §3 | "Từ phần 0 đến phần 4 chỉ chủ dự án dùng. Trước khi mời bạn bè sẽ chốt cách đáp ứng Luật 91/2025." → "Từ phần 0 đến phần 4 chỉ chủ dự án dùng. Phần 5 (mở cho người quen): đã bỏ [Chủ dự án 2026-10-29]; nếu sau này mời ai thì phải chốt cách đáp ứng Luật 91/2025 trước." |
  | §4 G4 | → "Hồi phục: điểm độ nặng sau mỗi buổi (sRPE) cho deload phản ứng. Check-in sáng bỏ cùng Phần 3 [brief 2026-10-29]." |
  | §5 | Gạch Phím tắt iOS: thêm "(bỏ cùng Phần 3 [brief 2026-10-29])". |
  | §6 | Thêm mục 19: "Bỏ Phần 3 [Chủ dự án 2026-10-29]. Bỏ Phần 5 (mở cho người quen) [Chủ dự án 2026-10-29]. Điều chỉnh khối lượng tập hằng tuần: để sau [Claude 2026-10-29], lý do ở §22. Phần 4 gồm: nhận xét AI cho check-in tuần, thư viện 100–150 thẻ, ba thông báo đẩy (nhắc cân buổi sáng, nhắc ngày tập, nhắc check-in tuần), kế hoạch 'nếu… thì…', 'không bỏ 2 lần liền' [brief 2026-10-29]. Mục này thay các phần liên quan của mục 3 (check-in buổi sáng) và 13 (Phím tắt iOS); không sửa chữ của các mục đó." |
  | §7.1 | Mục 9 → "Đặt kế hoạch 'nếu… thì…' (ví dụ: nếu 6:30 gửi xe xong thì vào tập). Phần 4 đặt ở Cài đặt vì chủ dự án đã qua onboarding [Claude, Phần 4]." Mục 10 → "Hướng dẫn cài app ra màn hình chính và bật thông báo, ở Cài đặt [Claude, Phần 4]. Phím tắt Health bỏ cùng Phần 3." |
  | §7.2 | Thẻ bối cảnh, kế hoạch ngoài trời, "Lời nhắc check-in sáng": thêm đầu dòng "(bỏ cùng Phần 3)". Thêm: "Dòng 'không bỏ 2 lần liền' (chỉ hiện khi hôm nay là ngày tập và vừa lỡ ngày tập dự kiến) và thẻ kế hoạch 'nếu… thì…' [Claude, Phần 4]." |
  | §7.3 | Gạch "Hướng dẫn: muốn có nhịp tim từ AirPods…" → thêm "(bỏ cùng Phần 3)". |
  | §7.6 | Thêm dòng đầu: "Bỏ cùng Phần 3 [brief 2026-10-29], trừ phần cân nặng của Phần 2." |
  | §7.7 | Tiêu đề → "Check-in tuần (lần mở app đầu tiên từ thứ Hai, hoặc vòng lặp nền 07:00–11:00 thứ Hai — [Claude, Phần 2, Phần 4])". Gạch "Thời điểm": "tuần không mở app thì không chỉnh bù" → "tuần không mở app và Mac không thức sáng thứ Hai (07:00–11:00) thì không chỉnh bù"; thêm "Từ Phần 4, vòng lặp nền cũng tính dòng của tuần lúc 07:00–11:00 thứ Hai để gửi lời nhắc check-in; kết quả giống lần mở app đầu tiên vì chỉ dùng cân trước thứ Hai [Claude, Phần 4]." Gạch "Phần 2 đặt các mục này…": bỏ "; phần nhận xét AI để sau". Gạch cuối thêm: "Nhận xét hiện dưới khối calo ở Tuần này. Chưa có nhận xét (AI chưa viết, đang hỏng, `users.ai_enabled` false, hay bộ số vừa đổi) thì hiện câu dự phòng cố định không có số; Ẩn số thì nhận xét bị ẩn [Claude, Phần 4]." |
  | §7.9 | Thay cả mục bằng: "Kế hoạch 'nếu… thì…': một kế hoạch hành động và một kế hoạch dự phòng, mỗi vế tối đa 120 ký tự, hiện mỗi ngày trên Hôm nay. 'Không bỏ 2 lần liền': ngày tập dự kiến là ngày mà nếu không tập thì tụt sau nhịp đều (tới hết ngày đó cần min(⌊số buổi × thứ trong tuần / 7⌋, số buổi − 1) buổi); không gắn thứ cố định; tuần đạt số buổi − 1 thì không còn ngày lỡ; thứ Hai không bao giờ là ngày dự kiến; lỡ một ngày dự kiến thì không phạt, chuỗi tuần giữ nguyên, Hôm nay mời tập lại; không bao giờ đếm số lần lỡ. Ngày tối thiểu: nút 'Buổi ngắn 25 phút', buổi đó vẫn tính. Nhắc nhở: đúng ba loại do chủ dự án chọn [brief 2026-10-29]: cân 07:00–10:00 khi hôm nay chưa cân; check-in tuần thứ Hai 07:00–11:00 khi câu hỏi tuần chưa trả lời (thay nhắc cân của hôm đó); ngày tập trong 60 phút trước 'Giờ hay tập' (đổi ở Cài đặt, mặc định 18:00). Tối đa 2 lời nhắc mỗi ngày, giờ im lặng 21:00–06:00 [Claude, Phần 4], không nhắc bù khi Mac ngủ qua giờ [Claude, Phần 4]." |
  | §8.2 | Gạch Plyometrics: bỏ "Bỏ khi đèn hồi phục đỏ hoặc" → "Bỏ vào ngày sau trận đá bóng." |
  | §8.3 | Thêm dòng đầu: "Bỏ cùng Phần 3 [brief 2026-10-29]. Từ Phần 1 chỉ còn sRPE cuối buổi cho deload phản ứng; Forge không có đèn hồi phục." |
  | §8.6 | Gạch 1 → "Thư viện 102 thẻ: 43 thẻ quy tắc (mỗi `rule_id` một thẻ) và 59 thẻ kiến thức (`edu.*`) mở từ mục 'Đọc thêm' và màn 'Thư viện Vì sao?'. Mỗi thẻ: tóm tắt tiếng Việt tự viết, các con số chính, DOI hoặc PMID, nhãn độ mạnh. Không có tóm tắt tiếng Anh [Claude, Phần 4]." Gạch 2 → "Mỗi khuyến nghị lưu `rule_id` trong `Reason`; nguồn của nó là nguồn của thẻ ứng với `rule_id` đó; không có bảng `recommendations` [Claude, Phần 4]." Gạch 3 thêm "(AI trả lời câu hỏi tự do: để sau)". |
  | §9 | Gạch bộ golden thêm "(để sau; Phần 4 kiểm câu AI bằng `acceptNote`)". Gạch công tắc AI giữ nguyên chữ, thêm chú thích (thuộc Phần 5, đã bỏ). Gạch "Nhận xét tuần được viết bù" thêm "mỗi lần thử cách nhau ít nhất 60 phút, tối đa 6 lần cho một bộ số; bộ số đổi thì viết lại ngay [Claude, Phần 4]". |
  | §10 | Thêm dòng đầu: "Bỏ cùng Phần 3 [brief 2026-10-29]." |
  | §11 | "Cron cho thời tiết và AQI, check-in tuần, nhắc nhở." → "Vòng lặp 5 phút trong tiến trình API cho nhắc nhở và nhận xét tuần; không cron [Claude, Phần 4]." Gạch Web Push → "Web Push: payload Declarative Web Push (iOS 18.4+), `push-sw.js` dự phòng nạp qua `workbox.importScripts`; khóa VAPID trong `~/.config/forge/forge.env`." |
  | §12 | Thêm: "**[Claude, Phần 4]** `push_subscriptions` (một dòng mỗi endpoint), `push_log` (một dòng mỗi người, loại nhắc, ngày địa phương), `weekly_notes` (nhận xét tuần, khóa theo bộ số), `if_then_plans` (kế hoạch hành động và dự phòng). `consents`, `checkins_daily`, `health_samples`, `context_snapshots`, `recommendations`, `ai_calls` để sau hoặc bỏ cùng Phần 3/5." |
  | §13 | Thêm dòng đầu: "Xuất/xóa dữ liệu, sổ đồng ý và trang 'Nguồn & giấy phép' để sau cùng Phần 5 [brief 2026-10-29]." |
  | §14 | Phần 3 → "**Đã bỏ** [Chủ dự án 2026-10-29]; các mục chuyển vào §16." Phần 4 → "Nhận xét AI cho check-in tuần; thư viện 102 thẻ bằng chứng và màn thư viện; ba thông báo đẩy; kế hoạch 'nếu… thì…'; 'không bỏ 2 lần liền' và buổi ngắn 25 phút. Điều chỉnh khối lượng tập hằng tuần theo dữ liệu: để sau [Claude 2026-10-29], xem §16." Phần 5 → "**Đã bỏ** [Chủ dự án 2026-10-29]; các mục chuyển vào §16." |
  | §15 | Bỏ "Check-in sáng ≥ 5/7 ngày." |
  | §16 | Thêm các gạch: "Phần 3 (bỏ 2026-10-29): check-in sáng, sRPE dùng cho đèn hồi phục (sRPE cuối buổi của Phần 1 cho deload phản ứng giữ nguyên, đã có từ trước), đèn hồi phục, rượu bia, thời tiết/WBGT/AQI, kế hoạch ngoài trời, Phím tắt iOS và `/ingest/health`, nhịp tim, bước chân."; "Phần 5 (bỏ 2026-10-29): lời mời thành viên, sổ đồng ý, xuất/xóa dữ liệu, trần chi phí AI, trang 'Nguồn & giấy phép', bộ golden 60 ca, mẫu 2/3/6 buổi."; "Điều chỉnh khối lượng tập hằng tuần theo dữ liệu (lộ trình cũ Phần 4 mục 2): engine hiện dùng dải set cố định theo trình độ cộng deload; để sau [Claude 2026-10-29]."; "Hiệu chuẩn RIR bằng AMRAP: xem §22."; "AI trả lời câu hỏi tự do từ thư viện bằng chứng." |
  | §19 | Dòng "Nhắc check-in lúc 7:00. Check-in tuần tính ở lần mở app đầu tiên từ thứ Hai 00:00 (+07)." → "Nhắc cân 07:00–10:00, check-in tuần thứ Hai 07:00–11:00, nhắc tập 60 phút trước giờ hay tập; tối đa 2 lần/ngày. Check-in tuần tính ở lần mở app đầu tiên từ thứ Hai 00:00 (+07), hoặc ở vòng lặp nền 07:00–11:00 thứ Hai, tùy cái nào đến trước." |
  | §22 (mới) | "## 22. Quyết định Phần 4 (2026-10-29)": câu nguyên văn của chủ dự án ở đầu plan; câu trả lời nguyên văn của Step 0b (nếu đã có); brief cùng ngày (không đặt trong ngoặc kép); thứ tự thẩm quyền; bảy mục "Quyết định của Claude" của plan này (mỗi mục một gạch, giữ hằng số). |

- [ ] **Step 2: Sửa lộ trình**
  - Hàng 3 của bảng: cột kết quả thêm "**Đã bỏ (2026-10-29)**", cột plan "—". Hàng 5: cột kết quả thêm "**Đã bỏ (2026-10-29)**", cột plan "—".
  - Hàng 4: "Nhận xét AI cho check-in tuần, thư viện 102 thẻ và màn thư viện, ba thông báo đẩy, kế hoạch 'nếu… thì…', 'không bỏ 2 lần liền'" | `2026-10-29-forge-part4-habits.md`.
  - Mục "Phần 3": thay danh sách bằng "Đã bỏ theo quyết định ngày 2026-10-29; các mục nằm trong spec §16." Mục "Phần 5": thêm dòng đầu "Đã bỏ [Chủ dự án 2026-10-29]; xem spec §22."
  - Mục "Phần 4": 1 "Đã làm ở Phần 2"; 2 "Điều chỉnh khối lượng tập hằng tuần: để sau [Claude 2026-10-29] (engine đang dùng dải cố định theo trình độ và deload)"; 3 "Nhận xét tuần do AI viết qua 9router, viết bù khi AI có lại"; 4 "Thư viện 102 thẻ; Web Push (cân 07:00, check-in thứ Hai, ngày tập; tối đa 2 lần/ngày, giờ im lặng 21:00–06:00); kế hoạch 'nếu… thì…'; 'không bỏ 2 lần liền'"; 5 "Dọn phần còn sót của Phần 3 (`readiness.adjusted`)".
  - "Việc chủ dự án tự làm": thêm "Tạo khóa VAPID và thêm vào `~/.config/forge/forge.env` (`docs/ops.md`, mục Thông báo đẩy)" và "Bật thông báo trên iPhone (`docs/ops.md`, mục Bật nhắc nhở trên iPhone)".
- [ ] **Step 3: Kiểm tra** — `git status --short` chỉ có hai file `.md` sửa và các file mới dưới `docs/research/raw/`; `grep -n "Đã bỏ" docs/superpowers/specs/2026-10-28-forge-design.md` thấy §14 Phần 3 và Phần 5 (Step 0b đã có câu xác nhận); `grep -c '"bỏ Phần 5' docs/superpowers/specs/2026-10-28-forge-design.md` = 0; `grep -c "chờ chủ dự án xác nhận" docs/superpowers/specs/2026-10-28-forge-design.md` = 0 (đã có câu trả lời).
- [ ] **Step 4: Commit** `docs(spec): drop Part 3 and scope Part 4 to habits, reminders and the evidence library`

### Task 2: Content: thẻ kiến thức, rule id Phần 4, thẻ thói quen và nhắc nhở

**Files:**
- Modify: `packages/engine/src/domain.ts` (thêm 5 id vào cuối `ALL_RULE_IDS`)
- Modify: `packages/content/src/evidence.ts` (export mọi hằng nguồn, `type Source`, `forge`; thêm nguồn và 5 thẻ)
- Create: `packages/content/src/topics/types.ts`, `packages/content/src/topics/habits.ts`, `packages/content/src/topics/index.ts`, và ba file rỗng cho Task 4–6: `packages/content/src/topics/technique.ts` (`export const TECHNIQUE_TOPICS: TopicCard[] = [];`), `topics/training.ts` (`TRAINING_TOPICS`), `topics/nutrition.ts` (`NUTRITION_TOPICS`)
- Modify: `packages/content/src/index.ts` (`export * from "./topics/index.ts"`)
- Test: `packages/content/test/evidence.test.ts`, Create `packages/content/test/topics.test.ts`

**Interfaces:**
- **Produces, rule id:** `checkin.ai_comment`, `habit.if_then`, `habit.missed_once`, `habit.never_miss_twice`, `habit.minimum_session`. Không có param.
- **Produces** (`topics/types.ts`):

```ts
export interface TopicCard {
  topicId: string; // "edu.<group>.<name>", snake_case
  titleVi: string;
  bodyVi: string; // no {param}: a topic card is the same for everyone
  sources: Source[]; // 1–2
  readFrom?: RuleId[]; // rule cards whose "Vì sao?" sheet lists this card under "Đọc thêm"
}
```

- **Produces** (`topics/index.ts`): `export const TOPIC_CARDS: TopicCard[] = [...HABIT_TOPICS, ...TECHNIQUE_TOPICS, ...TRAINING_TOPICS, ...NUTRITION_TOPICS];` (viết đủ ngay ở Task 2; Task 4–6 không sửa file này), `explainTopic(id: string): TopicCard | undefined`, `READ_MORE: ReadonlyMap<RuleId, string[]>` (dựng từ `readFrom`, thứ tự theo `TOPIC_CARDS`).
- **Produces** (`topics/habits.ts`): `HABIT_TOPICS: TopicCard[]`, 11 thẻ ở bảng dưới.
- `BULL_2020` chưa có thẻ nào của Task 2 dùng; khai ở đây để Task 4 và Task 5 (chạy song song) cùng import.
- Task 4–6 điền mảng của `topics/technique.ts`, `topics/training.ts`, `topics/nutrition.ts` mà Task 2 đã tạo rỗng; nguồn mới của mỗi lô khai trong file của lô đó, nguồn có sẵn thì import từ `evidence.ts`. Test riêng của lô: `packages/content/test/topics-technique.test.ts`, `topics-training.test.ts`, `topics-nutrition.test.ts`.

**Nguồn mới** (citation · DOI · PMID · strength; đã kiểm Crossref/PubMed ngày 2026-10-29, chi tiết trong `part4-habit-evidence.md` §1 và `part4-evidence-library.md`):

| Hằng | citation | DOI | PMID | strength |
|---|---|---|---|---|
| MICHIE_2009 | Michie S et al. 2009, Health Psychol | 10.1037/a0016136 | 19916637 | moderate |
| BURKE_2022 | Burke LE et al. 2022, Obesity (SMARTER) | 10.1002/oby.23321 | 34898011 | moderate |
| SILVA_2018 | Silva MAV da et al. 2018, PLoS One | 10.1371/journal.pone.0206294 | 30427874 | moderate |
| BELANGER_GRAVEL_2013 | Bélanger-Gravel A et al. 2013, Health Psychol Rev | 10.1080/17437199.2011.560095 | — | moderate |
| LALLY_2010 | Lally P et al. 2010, Eur J Soc Psychol | 10.1002/ejsp.674 | — | moderate |
| ANDERBERG_2025 | Anderberg I et al. 2025, Body Image | 10.1016/j.bodyim.2024.101836 | 39671845 | weak |
| MILKMAN_2021 | Milkman KL et al. 2021, Nature | 10.1038/s41586-021-04128-4 | 34880497 | moderate |
| IVERSEN_2021 | Iversen VM et al. 2021, Sports Med | 10.1007/s40279-021-01490-1 | 34125411 | moderate |
| SINGH_2024 | Singh B et al. 2024, Healthcare (Basel) | 10.3390/healthcare12232488 | 39685110 | weak |
| KAUSHAL_2015 | Kaushal N, Rhodes RE 2015, J Behav Med | 10.1007/s10865-015-9640-7 | 25851609 | weak |
| SILVERMAN_2023 | Silverman J, Barasch A 2023, J Consum Res | 10.1093/jcr/ucac029 | — | weak |
| SNIEHOTTA_2005 | Sniehotta FF et al. 2005, Eur J Soc Psychol | 10.1002/ejsp.258 | — | weak |
| PENG_2022 | Peng S et al. 2022, Int J Environ Res Public Health | 10.3390/ijerph19127337 | 35742582 | moderate |
| PATEL_2021 | Patel ML et al. 2021, Obesity | 10.1002/oby.23088 | 33624440 | moderate |
| KLASNJA_2019 | Klasnja P et al. 2019, Ann Behav Med (HeartSteps) | 10.1093/abm/kay067 | 30192907 | moderate |
| HEAD_2013 | Head KJ et al. 2013, Soc Sci Med | 10.1016/j.socscimed.2013.08.003 | 24161087 | moderate |
| SMITH_2020 | Smith DM et al. 2020, Am J Prev Med | 10.1016/j.amepre.2019.08.014 | 31759805 | moderate |
| BIDARGADDI_2018 | Bidargaddi N et al. 2018, JMIR mHealth uHealth | 10.2196/10123 | 30497999 | moderate |
| ZHENG_2015 | Zheng Y et al. 2015, Obesity | 10.1002/oby.20946 | 25521523 | moderate |
| VUORINEN_2021 | Vuorinen AL et al. 2021, J Med Internet Res | 10.2196/25529 | 34075879 | weak |
| MERRILL_2026 | Merrill et al. 2026, Nat Commun | 10.1038/s41467-025-67922-y | 41526380 | moderate |
| HAVERS_2025 | Havers et al. 2025, Biol Sport | 10.5114/biolsport.2025.145911 | 40182716 | weak |
| BULL_2020 | Bull FC et al. 2020, Br J Sports Med (WHO 2020) | 10.1136/bjsports-2020-102955 | 33239350 | strong |

**Thẻ quy tắc mới** (`evidence.ts`; không param; mỗi thẻ ít nhất một câu không số; không "Tuần này"):

| ruleId | titleVi | sources | Nội dung bắt buộc |
|---|---|---|---|
| `checkin.ai_comment` | Nhận xét tuần do AI viết | MICHIE_2009, BURKE_2022 | Mọi con số do engine của Forge tính và có test; AI chỉ diễn đạt lại bằng lời, câu nào có số lạ bị bỏ. Michie 2009: kết hợp tự theo dõi với mục tiêu và phản hồi cho hiệu quả 0,42, so với 0,26 khi không kết hợp. Burke 2022: tin phản hồi tự động gửi hằng ngày không làm giảm cân thêm so với chỉ tự theo dõi, nên Forge chỉ viết một nhận xét mỗi tuần. Chưa có thử nghiệm nào cho thấy nhận xét do AI viết giúp tập hay ăn tốt hơn. AI hỏng thì thay đổi của tuần vẫn áp dụng, chỉ thiếu phần nhận xét. |
| `habit.if_then` | Kế hoạch "nếu… thì…" | SILVA_2018, BELANGER_GRAVEL_2013 | Gắn một việc cụ thể với một tình huống cụ thể. Với vận động, hiệu quả nhỏ đến vừa: d khoảng 0,24–0,31 (Bélanger-Gravel 2013), SMD 0,25 ở nhóm được củng cố kế hoạch (Silva 2018). Có thêm kế hoạch cho trở ngại thì giúp hơn, và kế hoạch được nhắc lại thì giúp hơn, nên Forge hiện kế hoạch mỗi ngày trên Hôm nay. Không viết "tăng gấp đôi". |
| `habit.missed_once` | Lỡ một buổi: không sao | LALLY_2010, ANDERBERG_2025 | Lally 2010: bỏ lỡ một lần không ảnh hưởng đáng kể tới việc hình thành thói quen. Anderberg 2025: áp lực đạt mục tiêu và cảm giác tội lỗi từ app tập gắn với triệu chứng rối loạn ăn uống. Vì vậy Forge không phạt, không có ngày đỏ, chuỗi tuần giữ nguyên; chỉ mời bạn tập lại ở ngày tập kế tiếp. |
| `habit.never_miss_twice` | Đừng bỏ hai lần liền | MILKMAN_2021, `forge("ngày tập dự kiến: ngày mà nếu không tập thì tụt sau nhịp đều, tức tới hết ngày đó cần min(⌊số buổi mỗi tuần × thứ trong tuần / 7⌋, số buổi − 1) buổi; tuần đạt số buổi − 1 thì không còn ngày lỡ; lỡ hai ngày dự kiến liền thì mời quay lại bằng buổi ngắn, không bù buổi, không phạt")` | Milkman 2021 (61.293 hội viên phòng gym, chương trình 4 tuần): cách hiệu quả nhất là khuyến khích quay lại ngay sau một buổi lỡ. Quy tắc "không bỏ hai lần liền" là quy ước của Forge, chưa có thử nghiệm so sánh trực tiếp. Không cần tập bù; tập lại là đủ. |
| `habit.minimum_session` | Buổi ngắn vẫn được tính | IVERSEN_2021, `forge("buổi ngắn 25 phút tính như một buổi tập trong chuỗi tuần và nhịp tập")` | Iversen 2021: liều tập tạ nhỏ vẫn giữ và tăng được sức mạnh. Hôm bận, một buổi 25 phút tốt hơn bỏ hẳn, và vẫn giữ được nhịp. Forge rút gọn buổi theo thứ tự ưu tiên bài (xem thẻ "Gọn theo thời gian"). |

**Thẻ kiến thức `topics/habits.ts`** (11; `readFrom` là `RuleId[]`):

| topicId | titleVi | sources | readFrom | Ý chính |
|---|---|---|---|---|
| `edu.habit.time_to_form` | Bao lâu thì thành thói quen | LALLY_2010, SINGH_2024 | `habit.never_miss_twice` | Mỗi người 18–254 ngày (Lally 2010); tổng quan 2024: trung vị 59–66 ngày (Singh 2024). Không có "21 ngày". Không gán "trung vị 66 ngày" cho Lally (không có trong abstract). |
| `edu.habit.weekly_streak` | Chuỗi tuần đạt mục tiêu | KAUSHAL_2015, SILVERMAN_2023 | `habit.missed_once` | Người mới vào gym tập ít nhất 4 buổi/tuần trong 6 tuần thì hình thành thói quen; chuỗi bị đứt làm người ta dễ bỏ hơn, nên chuỗi của Forge đếm theo tuần, tha một buổi mỗi tuần và không bao giờ nhắc chuỗi đứt. |
| `edu.habit.coping_plan` | Kế hoạch dự phòng khi bận | SNIEHOTTA_2005, PENG_2022 | `habit.if_then` | Ngoài kế hoạch hành động, nên có kế hoạch cho trở ngại, ví dụ "nếu tan làm muộn thì tập buổi ngắn 25 phút". Peng 2022: lập kế hoạch giúp vận động nhiều hơn, SMD 0,35, rõ hơn ở nam và khi có củng cố. |
| `edu.habit.tracking_feedback` | Vì sao cân, ghi buổi tập và check-in | MICHIE_2009, PATEL_2021 | `checkin.ai_comment` | Tự theo dõi đi cùng mục tiêu và phản hồi hiệu quả hơn tự theo dõi một mình; đó là vòng cân, tập rồi check-in tuần. |
| `edu.reminder.budget` | Vì sao Forge nhắc ít | KLASNJA_2019, HEAD_2013 | — | Tác dụng của lời nhắc giảm dần theo thời gian; tần suất giảm dần hoặc theo từng người tốt hơn tần suất cố định. Forge chỉ có 3 loại nhắc, tối đa 2 lần mỗi ngày, không nhắc 21:00–06:00. |
| `edu.reminder.ios_install` | Muốn nhận thông báo phải thêm vào Màn hình chính | `forge("thông báo đẩy trên iPhone chỉ chạy khi web app đã thêm ra Màn hình chính, iOS 16.4 trở lên (theo WebKit blog 2023)")` | — | Từ iOS 16.4, chỉ web app đã thêm ra Màn hình chính mới nhận thông báo, và chỉ sau khi bạn bấm cho phép (theo bài "Web Push for Web Apps on iOS and iPadOS" của WebKit, 2023; URL ghi trong `part4-evidence-library.md`, không trong thẻ). Mở Forge từ biểu tượng trên Màn hình chính rồi bật trong Cài đặt. |
| `edu.ai.why_engine` | Vì sao AI không tự tính số | MERRILL_2026, HAVERS_2025 | `checkin.ai_comment` | LLM tự tính số trong câu chữ hay sai (PHIA: khoảng 22% đúng khi tự tính, 74–84% khi chạy code); giáo án do AI viết thường chung chung. Vì vậy engine tính, AI chỉ viết lời. Kiểm lại số với abstract trước khi viết. |
| `edu.ai.data_sent` | AI nhận dữ liệu gì | `forge("chỉ gửi bộ số của check-in tuần: mục tiêu, trạng thái, chỉ tiêu, mức duy trì, thay đổi calo, cân và độ dốc cân dùng cho lần check-in, câu trả lời ăn so với chỉ tiêu, số buổi tập tuần trước; không gửi tên, mã người dùng, kế hoạch nếu… thì… hay ảnh")` | `checkin.ai_comment` | Đây là chính sách của Forge, không phải bằng chứng khoa học. Dữ liệu đi qua 9router tới nhà cung cấp model. AI hỏng hay tắt thì check-in tuần vẫn đủ, chỉ thiếu phần nhận xét. |
| `edu.reminder.weigh_in` | Nhắc cân buổi sáng | ZHENG_2015, VUORINEN_2021 | `weight.trend` | Chỉ nhắc 07:00–10:00 khi hôm đó chưa cân. Ở người giảm cân, cân đều đi kèm kết quả tốt hơn và không đi kèm lo âu; trong các đợt ngừng cân từ 30 ngày, cân thường tăng. Bằng chứng đều ở người giảm cân: không viết rằng cân mỗi ngày giúp tăng cân. |
| `edu.reminder.training_day` | Nhắc ngày tập | SMITH_2020, `forge("nhắc trong 60 phút trước giờ hay tập, chỉ vào ngày tập dự kiến chưa có buổi; buổi tập offline chưa đồng bộ thì có thể vẫn được nhắc")` | `habit.never_miss_twice` | Tin nhắn nhắc vận động làm số bước tăng (d = 0,38, Smith 2020). Forge chỉ nhắc vào ngày tập dự kiến; sau một buổi lỡ, lời nhắc là lời mời quay lại, không trách. |
| `edu.reminder.weekly_checkin` | Nhắc check-in tuần | BIDARGADDI_2018, `forge("thứ Hai 07:00–11:00 khi câu hỏi ăn so với chỉ tiêu chưa trả lời; thay nhắc cân của hôm đó")` | `checkin.intake` | Bidargaddi 2018: push làm khả năng tự ghi trong 24 giờ tăng khoảng 4%, mức tăng nhỏ. Đây là push của app gốc, chưa có nghiên cứu về Web Push trên iOS. |

Dự phòng của lô này: `edu.reminder.prompts_work` (Laranjo 2021, Br J Sports Med · 10.1136/bjsports-2020-102892 · 33355160), `edu.habit.if_then_meta` (Gollwitzer & Sheeran 2006 · 10.1016/S0065-2601(06)38002-1 · không có PMID).

- [ ] **Step 1: Viết test lỗi**

```ts
// evidence.test.ts
it("has param-free cards for the Part 4 habit rules", () => {
  for (const ruleId of ["checkin.ai_comment", "habit.if_then", "habit.missed_once", "habit.never_miss_twice",
    "habit.minimum_session"] as const) {
    const { bodyVi, titleVi, sources } = explain({ ruleId });
    expect(titleVi).not.toBe("Quy tắc của Forge");
    expect(bodyVi).not.toMatch(/Tuần này|\{/);
    expect(sources.length).toBeGreaterThanOrEqual(1);
  }
  expect(explain({ ruleId: "habit.if_then" }).bodyVi).not.toMatch(/gấp đôi/);
});
// topics.test.ts
it("keeps every topic card well-formed and linked from real rules", () => {
  /* ids unique across TOPIC_CARDS and match /^edu\.[a-z_]+\.[a-z_]+$/; titleVi non-empty; bodyVi non-empty, no "{" and
     no /Tuần này/; 1 ≤ sources.length ≤ 2; each source is heuristic or has doi /^10\.\d{4,9}\// or a pmid;
     every readFrom entry is in ALL_RULE_IDS; explainTopic("edu.habit.time_to_form")!.titleVi === "Bao lâu thì thành thói quen";
     explainTopic("edu.nope") === undefined; READ_MORE.get("checkin.ai_comment") contains "edu.ai.why_engine",
     "edu.ai.data_sent" and "edu.habit.tracking_feedback" */
});
it("ships the 11 habit, reminder and AI topics", () => {
  expect(HABIT_TOPICS).toHaveLength(11);
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/content test topics`, `pnpm --filter @forge/content test evidence`.
- [ ] **Step 3: Thêm id, nguồn, thẻ, `topics/*`.** Đổi mọi `const X: Source` có sẵn trong `evidence.ts` thành `export const`. Trước khi viết thân thẻ: đọc abstract PubMed của KAUSHAL_2015, MERRILL_2026 và HAVERS_2025 (các số "Ý chính" của ba nguồn này chưa đối chiếu abstract); số không khớp thì sửa câu theo abstract, nguồn không đỡ được ý chính thì thay thẻ bằng thẻ dự phòng.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/content test`, `pnpm --filter @forge/engine test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(content): add topic cards and evidence for habits, reminders and the weekly note`

### Task 3: Dọn phần còn sót của Phần 3 và sửa thẻ cũ

**Files:**
- Modify: `packages/engine/src/domain.ts` (bỏ `"readiness.adjusted"`; thêm `"pain.skip_muscle"` vào cuối `ALL_RULE_IDS`), `packages/engine/src/builder.ts` (bỏ trường `readiness` của input và các nhánh amber/red ở dòng ~157–167, ~284–286; dòng ~122 phát `pain.skip_muscle` thay vì `pain.light`), `apps/api/src/training/assemble.ts:362` (bỏ `readiness: "green"`), `apps/api/src/routes/sync.ts:53` (sửa comment), `apps/api/test/sync.test.ts:264`
- Modify: `packages/content/src/evidence.ts` (bỏ thẻ `readiness.adjusted`; thêm thẻ `pain.skip_muscle`; tách câu bỏ bài khỏi thẻ `pain.light`; bỏ vế "đèn hồi phục đỏ" khỏi `plyo.skipped`; điền PMID)
- Modify: `packages/content/test/builder.test.ts` (fixture `base` dòng 33, test amber dòng 139–142, các ca red/amber dòng 312–313), `packages/content/test/week.test.ts:19`
- Test: `packages/content/test/builder.test.ts`, `packages/content/test/evidence.test.ts`

**Interfaces:**
- **Consumes:** Task 2 (`ALL_RULE_IDS` đã có 5 id mới).
- **Produces:** `ALL_RULE_IDS` có 43 id. Bỏ type `Readiness` (`domain.ts:5`; chỉ `builder.ts` dùng).
- `pain.skip_muscle`: params `muscle`; sources SILBERNAGEL (có sẵn), `forge("nhóm cơ được đánh dấu 7 ngày khi báo đau trên 5; không còn bài thay không đụng nhóm đó thì bỏ phần đó của buổi")`. Nội dung: "Nhóm cơ {muscle} đang được đánh dấu đau, và không còn bài thay thế không dùng tới nhóm này, nên Forge bỏ phần đó của buổi." Đây không phải lệnh nghỉ hẳn; hết 7 ngày kể từ lần báo đau thì bài quay lại (ruling P4-1: engine không xoá cờ khi báo hết đau). Kiểm lại "7 ngày" và "trên 5" với `constants.ts` trước khi viết; lệch thì viết theo hằng số.
- PMID điền vào nguồn có sẵn: PELLAND 41343037, ROBINSON 38970765, HALPERIN 34542869, HELMS 29628895, PLOTKIN 36199287, REYNOLDS 16937972, BELL 37730925, BOSQUET 23347054, HAUGEN 37582807, RIEBE 26473759, SILBERNAGEL 17307888 (`part4-evidence-library.md` §2).
- Thẻ đã lưu trong buổi cũ hoặc Dexie mang `readiness.adjusted` vẫn mở được: `explain()` trả "Quy tắc của Forge" (nhánh có sẵn).

- [ ] **Step 1: Viết test lỗi**

```ts
// evidence.test.ts
it("drops the Part 3 readiness rule and splits the skipped-muscle card", () => {
  expect(ALL_RULE_IDS).not.toContain("readiness.adjusted");
  expect(ALL_RULE_IDS).toHaveLength(43);
  expect(explain({ ruleId: "readiness.adjusted" as RuleId }).titleVi).toBe("Quy tắc của Forge");
  expect(explain({ ruleId: "pain.skip_muscle", params: { muscle: "chest" } }).bodyVi).toContain("ngực");
  expect(explain({ ruleId: "plyo.skipped" }).bodyVi).not.toMatch(/đèn|hồi phục/);
  /* the 11 constants of "PMID điền vào nguồn có sẵn" carry exactly the listed pmid (PELLAND.pmid === "41343037", …) */
});
// builder test
it("drops an item whose muscle is flagged with pain.skip_muscle", () => {
  /* the existing pain-flag fixture (chest flagged, no chest-free substitute): the plan's reasons contain
     { ruleId: "pain.skip_muscle", params: { muscle: "chest" } } and no "pain.light" reason with a muscle param;
     a pain >= 3 hold from progression still reports "pain.light" with { pain } */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/content test evidence`, `pnpm --filter @forge/content test builder`.
- [ ] **Step 3: Sửa engine, API, thẻ.** `sync.test.ts:264` đổi `readiness.adjusted` thành `time.boxed` và giữ `deload: true`: test vẫn kiểm "chỉ deload thật mới tính". Sau khi sửa, `grep -rn "readiness\|Readiness" packages apps --include='*.ts' --include='*.tsx' --exclude-dir=node_modules` chỉ còn các dòng `readiness.adjusted` của test mới trong `packages/content/test/evidence.test.ts` (trích dẫn glob để zsh không báo "no matches found").
- [ ] **Step 4: Chạy test thấy qua** — `pnpm test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `refactor(engine): remove the Part 3 readiness rule and split the skipped-muscle card`

### Task 4: Content: lô thẻ kỹ thuật, an toàn và vận động khác (10 thẻ)

**Files:**
- Modify: `packages/content/src/topics/technique.ts` (`TECHNIQUE_TOPICS`, Task 2 đã tạo rỗng). Không sửa `topics/index.ts`.
- Test: Create `packages/content/test/topics-technique.test.ts`

**Interfaces:** Consumes Task 2 (`TopicCard`, `Source`, `forge`, hằng nguồn có sẵn như `RIEBE`). Produces `TECHNIQUE_TOPICS: TopicCard[]`, 10 thẻ. Nội dung theo `part4-evidence-library.md` §5.1 và §5.3; dòng nào ghi "kiểm số liệu với abstract" thì phải đọc abstract trước.

| topicId | titleVi | sources (DOI · PMID · strength) | readFrom |
|---|---|---|---|
| `edu.technique.full_rom` | Tập hết biên độ | Wolf 2023, Int J Strength Cond · 10.47206/ijsc.v3i1.182 · — · moderate; Varovic 2025, Int J Sports Med · 10.1055/a-2615-4935 · 40570881 · weak | — |
| `edu.technique.long_length` | Bài nhấn đoạn cơ dài | Maeo 2021, MSSE · 10.1249/MSS.0000000000002523 · 33009197 · weak; Maeo 2023, Eur J Sport Sci · 10.1080/17461391.2022.2100279 · 35819335 · weak | — |
| `edu.technique.squat_depth` | Squat sâu tới đâu | Kubo 2019, Eur J Appl Physiol · 10.1007/s00421-019-04181-y · 31230110 · weak | — |
| `edu.technique.tempo` | Tốc độ lên xuống | Schoenfeld 2015, Sports Med · 10.1007/s40279-015-0304-0 · 25601394 · moderate | — |
| `edu.technique.warmup` | Khởi động và hiệp làm nóng | Fradkin 2010, JSCR · 10.1519/JSC.0b013e3181c643a0 · 19996770 · moderate; `forge("1–3 hiệp làm nóng nhẹ dần trước bài chính")` | `calibration.first_set` |
| `edu.technique.unilateral` | Bài một bên | Kassiano 2025, Sports Med · 10.1007/s40279-024-02169-z · 39794667 · moderate | — |
| `edu.safety.injury_risk` | Tập tạ có dễ chấn thương? | Keogh & Winwood 2017, Sports Med · 10.1007/s40279-016-0575-0 · 27328853 · moderate (kiểm số liệu với abstract) | `screening.see_doctor` |
| `edu.safety.pain_during` | Hơi đau khi tập có phải dừng? | Smith 2017, Br J Sports Med · 10.1136/bjsports-2016-097383 · 28596288 · moderate | `pain.light` |
| `edu.safety.emergency_stop` | Khi nào bấm dừng khẩn cấp | RIEBE (có sẵn) | — |
| `edu.training.cardio` | Có nên chạy, đá bóng khi đang tăng cơ? | BULL_2020 (Task 2); SCHUMANN (có sẵn trong `evidence.ts`, Schumann 2022) | `sport.no_heavy_lower` |

Đọc abstract của Keogh & Winwood 2017 trước khi viết `edu.safety.injury_risk`: abstract không đỡ được câu "tỉ lệ chấn thương thấp tính theo giờ tập" thì viết thẻ không có số, chỉ nêu vùng hay gặp theo abstract. Lô này không có thẻ dự phòng riêng: thẻ nào mất nguồn thì báo người điều phối, người điều phối lấy một thẻ dự phòng của Task 5 hoặc 6 và đặt vào file của lô đó.

- [ ] **Step 1: Viết test lỗi** (trong `topics-technique.test.ts`) — `it("ships the 10 technique, safety and cardio topics", () => { expect(TECHNIQUE_TOPICS).toHaveLength(10); expect(TECHNIQUE_TOPICS.find((t) => t.topicId === "edu.safety.emergency_stop")!.bodyVi).toContain("115"); })`. Test "well-formed" của Task 2 tự phủ lô này qua `TOPIC_CARDS`.
- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/content test topics-technique`.
- [ ] **Step 3: Viết 10 thẻ**, diễn đạt bằng lời của mình, số liệu theo abstract.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/content test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(content): add technique, safety and cardio topic cards`

### Task 5: Content: lô thẻ chương trình tập, khối lượng và RIR (17 thẻ)

**Files:** Modify `packages/content/src/topics/training.ts` (`TRAINING_TOPICS`, Task 2 đã tạo rỗng; không sửa `topics/index.ts`); Test Create `packages/content/test/topics-training.test.ts`.

**Interfaces:** Như Task 4. Nội dung theo `part4-evidence-library.md` §5.2 và `part4-habit-evidence.md` §1(f).

| topicId | titleVi | sources | readFrom |
|---|---|---|---|
| `edu.training.basics` | Khuyến nghị chung về tập tạ | Currier 2026 (ACSM), MSSE · 10.1249/MSS.0000000000003897 · 41843416 · strong; Currier 2023, Br J Sports Med · 10.1136/bjsports-2023-106807 · 37414459 · moderate | — |
| `edu.training.minimum_days` | Tối thiểu mấy buổi mỗi tuần | BULL_2020 (Task 2) | `habit.minimum_session` |
| `edu.training.frequency` | Mỗi nhóm cơ mấy lần mỗi tuần | Schoenfeld 2016, Sports Med · 10.1007/s40279-016-0543-8 · 27102172 · moderate; Schoenfeld 2019, J Sports Sci · 10.1080/02640414.2018.1555906 · 30558493 · moderate | `volume.band` |
| `edu.training.load_range` | Nặng hay nhẹ đều tăng cơ | Schoenfeld 2017, JSCR · 10.1519/JSC.0000000000002200 · 28834797 · moderate; Lopez 2021, MSSE · 10.1249/MSS.0000000000002585 · 33433148 · moderate | `progression.double` |
| `edu.training.reps_vary` | Cùng % 1RM nhưng số lần khác nhau | Nuzzo 2024, Sports Med · 10.1007/s40279-023-01937-7 · 37792272 · moderate | `calibration.first_set` |
| `edu.training.rest` | Nghỉ giữa hiệp bao lâu | Schoenfeld 2016, JSCR · 10.1519/JSC.0000000000001272 · 26605807 · weak; Singer 2024, Front Sports Act Living · 10.3389/fspor.2024.1429789 · 39205815 · moderate | — |
| `edu.training.failure` | Có cần tập tới kiệt sức? | REFALO_2023 (khai trong `training.ts`): Refalo MC et al. 2023, Sports Med · 10.1007/s40279-022-01784-y · 36334240 · moderate; GRGIC_2022 (khai trong `training.ts`, khác `GRGIC` 2020 có sẵn): Grgic J et al. 2022, J Sport Health Sci · 10.1016/j.jshs.2021.01.007 · 33497853 · moderate | `rir.target` |
| `edu.training.recovery_time` | Cơ cần bao lâu để hồi phục | Morán-Navarro 2017, Eur J Appl Physiol · 10.1007/s00421-017-3725-7 · 28965198 · weak | `deload.reactive` |
| `edu.training.doms` | Đau mỏi cơ hôm sau có phải tập tốt? | Schoenfeld & Contreras 2013, Strength Cond J · 10.1519/SSC.0b013e3182a61820 · — · weak | `pain.light` |
| `edu.rir.how_to_rate` | Cách chọn RIR | Zourdos 2016, JSCR · 10.1519/JSC.0000000000001049 · 26049792 · weak; Refalo 2024, JSCR · 10.1519/JSC.0000000000004653 · 37967832 · moderate | `rir.target` |
| `edu.rir.accuracy` | Người tập đoán RIR lệch bao nhiêu | HALPERIN (có sẵn); Zourdos 2021, JSCR · 10.1519/JSC.0000000000002995 · 30747900 · moderate | `rir.target`, `autoreg.adjust` |
| `edu.training.periodization` | Có cần chu kỳ phức tạp? | Moesgaard 2022, Sports Med · 10.1007/s40279-021-01636-1 · 35044672 · moderate | `deload.scheduled` |
| `edu.training.variation` | Có cần đổi bài thường xuyên? | Kassiano 2022, JSCR · 10.1519/JSC.0000000000004258 · 35438660 · moderate | `swap.ranked` |
| `edu.volume.upper_limit` | Thêm set mãi có tốt hơn? | Baz-Valle 2022, J Hum Kinet · 10.2478/hukin-2022-0017 · 35291645 · moderate; Räntilä 2026, J Sci Sport Exerc · 10.1007/s42978-026-00387-7 · — · weak | `volume.band` |
| `edu.volume.size_vs_strength` | Thêm set giúp cơ to hơn là khỏe hơn | Schoenfeld 2019, MSSE · 10.1249/MSS.0000000000001764 · 30153194 · weak | `progress.strength_range` |
| `edu.volume.individual` | Mỗi người hợp một mức set khác nhau | Scarpelli 2020, JSCR · 10.1519/JSC.0000000000003558 · 32108724 · weak | `volume.band` |
| `edu.deload.not_rest` | Giảm tải chứ không nghỉ hẳn | Coleman 2024, PeerJ · 10.7717/peerj.16777 · 38274324 · weak (kiểm số liệu với abstract); Rogerson 2024, Sports Med Open · 10.1186/s40798-024-00691-y · 38499934 · weak | `deload.scheduled` |

`edu.rir.accuracy` bắt buộc có: trung bình đoán thiếu khoảng 1 lần (0,95; Halperin 2022), đoán chính xác hơn khi gần failure và khi set ≤ 12 lần; gọi "còn 1" lệch khoảng 2 lần trong set dài (Zourdos 2021); vì vậy Forge chỉnh tạ theo RIR bạn ghi qua nhiều buổi chứ không theo một lần. Không nhắc AMRAP.

Dự phòng: `edu.rir.autoreg_evidence` (Hickmott 2022 · 10.1186/s40798-021-00404-9 · 35038063; Graham & Cleather 2021 · 10.1519/JSC.0000000000003164 · 31009432), readFrom `autoreg.adjust`.

- [ ] **Step 1: Viết test lỗi** (trong `topics-training.test.ts`) — `it("ships the 17 training, volume and RIR topics", …)`: `TRAINING_TOPICS` dài 17; `READ_MORE.get("rir.target")` chứa `edu.training.failure`, `edu.rir.how_to_rate`, `edu.rir.accuracy`; thân `edu.rir.accuracy` không khớp `/AMRAP/`.
- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/content test topics-training`.
- [ ] **Step 3: Viết 17 thẻ.** Đọc abstract của Coleman 2024 trước khi viết `edu.deload.not_rest`.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/content test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(content): add training, volume and RIR topic cards`

### Task 6: Content: lô thẻ dinh dưỡng, cân, cơ thể và giấc ngủ (21 thẻ)

**Files:** Modify `packages/content/src/topics/nutrition.ts` (`NUTRITION_TOPICS`, Task 2 đã tạo rỗng; không sửa `topics/index.ts`); Test Create `packages/content/test/topics-nutrition.test.ts`.

**Interfaces:** Như Task 4. Nội dung theo `part4-evidence-library.md` §5.4–5.6 và `part4-habit-evidence.md` §1(d), §2.4. Không thẻ nào nói cân mỗi ngày giúp tăng cân hay tăng cơ. Ba thẻ giấc ngủ là lời khuyên chung: không được ngầm nói Forge đo giấc ngủ.

| topicId | titleVi | sources | readFrom |
|---|---|---|---|
| `edu.gain.surplus_size` | Ăn dư bao nhiêu là vừa | Iraki 2019, Sports · 10.3390/sports7070154 · 31247944 · weak; Slater 2019, Front Nutr · 10.3389/fnut.2019.00131 · 31482093 · weak | `energy.rate` |
| `edu.gain.fast_gain_fat` | Tăng nhanh thì thêm mỡ | Garthe 2013, Eur J Sport Sci · 10.1080/17461391.2011.643923 · 23679146 · weak | `energy.caps` |
| `edu.gain.hard_gainer` | Ăn nhiều mà không lên cân | Levine 1999, Science · 10.1126/science.283.5399.212 · 9880251 · weak (kiểm số liệu với abstract); Careau 2021, Curr Biol · 10.1016/j.cub.2021.08.016 · 34453886 · moderate | `checkin.recheck` |
| `edu.gain.first_week_jump` | Tuần đầu cân tăng vọt | Kreitzman 1992, Am J Clin Nutr · 10.1093/ajcn/56.1.292S · 1615908 · moderate | `weight.trend` |
| `edu.gain.recomp` | Vừa giảm mỡ vừa tăng cơ được không? | Barakat 2020, Strength Cond J · 10.1519/SSC.0000000000000584 · — · weak | `progress.lean_gain_range` |
| `edu.energy.rmr_muscular` | Công thức tính sai với người nhiều cơ | Jagim 2018, JSCR · 10.1519/JSC.0000000000002111 · 28682934 · moderate; O'Neill 2023, Sports Med · 10.1007/s40279-023-01896-z · 37632665 · moderate | `energy.maintenance` |
| `edu.energy.no_watch_kcal` | Vì sao không cộng calo của đồng hồ | Choe 2025, Physiol Meas · 10.1088/1361-6579/adca82 · 40199339 · moderate; Careau 2021 (như trên) | `energy.maintenance` |
| `edu.protein.per_meal` | Mỗi bữa hấp thu được bao nhiêu đạm? | Trommelen 2023, Cell Rep Med · 10.1016/j.xcrm.2023.101324 · 38118410 · weak; Schoenfeld & Aragon 2018, JISSN · 10.1186/s12970-018-0215-1 · 29497353 · weak | `protein.target` |
| `edu.protein.timing` | Ăn đạm ngay sau tập? | Schoenfeld 2013, JISSN · 10.1186/1550-2783-10-53 · 24299050 · moderate | `protein.target` |
| `edu.protein.rice_quality` | Đạm trong cơm có tính không? | Han 2018, Br J Nutr · 10.1017/S0007114518003033 · 30396372 · weak (kiểm gạo có trong 9 loại ngũ cốc của bài) | `protein.target` |
| `edu.protein.kidney_healthy` | Ăn nhiều đạm có hại thận? | Devries 2018, J Nutr · 10.1093/jn/nxy197 · 30383278 · moderate | `protein.target` |
| `edu.supplement.creatine` | Creatine | Kreider 2017, JISSN · 10.1186/s12970-017-0173-z · 28615996 · strong | `macros.split` |
| `edu.supplement.whey` | Whey có cần không? | Jäger 2017, JISSN · 10.1186/s12970-017-0177-8 · 28642676 · strong | `protein.target` |
| `edu.supplement.caffeine` | Cà phê trước buổi tập | Guest 2021, JISSN · 10.1186/s12970-020-00383-4 · 33388079 · strong | `macros.split` |
| `edu.nutrition.hide_numbers` | Chế độ ẩn số | Simpson & Mazzeo 2017, Eat Behav · 10.1016/j.eatbeh.2017.02.002 · 28214452 · weak; Roth 2024, Appetite · 10.1016/j.appet.2024.107610 · 39069082 · moderate | — |
| `edu.weigh.daily_ok` | Cân mỗi ngày để làm gì | ZHENG_2015 (Task 2); VUORINEN_2021 (Task 2) | `weight.trend` |
| `edu.weigh.mood` | Cân mỗi ngày có làm mình lo? | Benn 2016, Health Psychol Rev · 10.1080/17437199.2016.1138871 · 26742706 · moderate; Roth 2024 (như trên) | `weight.trend` |
| `edu.body.bmi_muscle` | BMI không phân biệt cơ và mỡ | WHO Expert Consultation 2004, Lancet · 10.1016/S0140-6736(03)15268-3 · 14726171 · strong; TRAN_2026 (có sẵn) | `body.measures` |
| `edu.sleep.hours` | Ngủ bao nhiêu là đủ | Watson 2015, Sleep · 10.5665/sleep.4716 · 26039963 · strong | `stall.detected` |
| `edu.sleep.muscle` | Thiếu ngủ và cơ bắp | Lamon 2021, Physiol Rep · 10.14814/phy2.14660 · 33400856 · weak; Craven 2022, Sports Med · 10.1007/s40279-022-01706-y · 35708888 · moderate | `stall.detected` |
| `edu.sleep.regular` | Giờ ngủ đều | Windred 2024, Sleep · 10.1093/sleep/zsad253 · 37738616 · weak | `stall.detected` |

`edu.weigh.daily_ok` bắt buộc có: lý do chính của Forge là giảm nhiễu để thấy xu hướng; bằng chứng về cân đều đến từ người giảm cân. `edu.weigh.mood`: tự cân không liên quan tới cảm xúc hay rối loạn ăn uống ở mức nhóm, nhưng một số người bị ảnh hưởng xấu; thấy nặng nề thì bật Ẩn số.

Dự phòng: `edu.weigh.weekend` (Orsama 2014, Obes Facts · 10.1159/000356147 · 24504358; readFrom `weight.trend`), `edu.energy.how_learned` (Sanghvi 2015, AJCN · 10.3945/ajcn.115.111070 · 26040640; readFrom `checkin.weekly_adjust`).

- [ ] **Step 1: Viết test lỗi** (trong `topics-nutrition.test.ts`) — `it("ships the 21 nutrition, weigh-in, body and sleep topics", …)`: `NUTRITION_TOPICS` dài 21; không thẻ nào khớp `/cân mỗi ngày giúp (tăng cân|tăng cơ)/i`; ba thẻ `edu.sleep.*` không khớp `/Forge (đo|theo dõi) giấc ngủ/`; `READ_MORE.get("protein.target")` có 5 id.
- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/content test topics-nutrition`.
- [ ] **Step 3: Viết 21 thẻ.** Đọc abstract của Levine 1999 và Han 2018 trước khi viết hai thẻ đó.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/content test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(content): add nutrition, weigh-in, body and sleep topic cards`

### Task 7: Web: "Đọc thêm" trong tờ "Vì sao?" và màn "Thư viện Vì sao?"

**Files:**
- Modify: `apps/web/src/components/WhySheet.tsx`
- Create: `apps/web/src/routes/_app.thu-vien.tsx`; regenerate `apps/web/src/routeTree.gen.ts`
- Modify: `apps/web/src/routes/_app.cai-dat.tsx` (một link "Thư viện “Vì sao?”" tới `/thu-vien`)
- Test: Create `apps/web/test/library.test.tsx`; Modify `packages/content/test/topics.test.ts`

**Interfaces:**
- **Consumes:** Task 2–6 (`CARDS`, `TOPIC_CARDS`, `explainTopic`, `READ_MORE`, `explain`).
- **Produces:** `WhySheet({ reasons, labelled?, topics?, onClose })` — `topics?: string[]`. Sau các thẻ quy tắc, mục "Đọc thêm" liệt kê `topics` cộng `READ_MORE.get(ruleId)` của mọi thẻ quy tắc đang hiện, bỏ trùng, theo thứ tự xuất hiện; mỗi thẻ là `<details>` với `<summary className="min-h-11">` là tiêu đề, mở ra thân và nguồn (cùng cách hiện nguồn và nhãn độ mạnh như thẻ quy tắc). Không có quy tắc nào và không có topic thì giữ câu "Không có điều chỉnh đặc biệt nào…".
- Màn `/thu-vien`: tiêu đề "Thư viện “Vì sao?”"; hai nhóm: "Quy tắc Forge đang dùng" (mọi `CARDS`, theo thứ tự `ALL_RULE_IDS`) và "Đọc thêm" (mọi `TOPIC_CARDS`, nhóm theo đoạn giữa của id với nhãn `GROUP_VI`); mỗi dòng là một nút `min-h-11` mở `WhySheet` của đúng thẻ đó (`reasons: [{ ruleId }]` hoặc `topics: [topicId]`). Không cần mạng.
- `GROUP_VI: Record<string, string>` (trong file route): technique "Kỹ thuật", safety "An toàn", training "Chương trình tập", volume "Khối lượng", rir "RIR", deload "Giảm tải", gain "Tăng cân", energy "Năng lượng", protein "Đạm", supplement "Thực phẩm bổ sung", nutrition "Ăn uống", weigh "Cân", body "Cơ thể", sleep "Giấc ngủ", habit "Thói quen", reminder "Nhắc nhở", ai "AI".

- [ ] **Step 1: Viết test lỗi**

```ts
// packages/content/test/topics.test.ts
it("has 102 cards in the library", () => {
  const n = CARDS.length + TOPIC_CARDS.length;
  expect(n).toBe(102);
  expect(n).toBeGreaterThanOrEqual(100);
  expect(n).toBeLessThanOrEqual(150);
  /* every topic group (middle id segment) is a key of the web GROUP_VI list copied here as a literal array */
});
// apps/web/test/library.test.tsx
it("lists every card and opens one", async () => {
  /* render /thu-vien: 102 buttons inside the two lists; click "Đạm mỗi ngày" → dialog shows its title and a doi.org link;
     close; click "Bao lâu thì thành thói quen" → dialog shows that title and its sources */
});
it("shows read-more topics under a rule card", async () => {
  /* render <WhySheet reasons={[{ ruleId: "checkin.ai_comment" }]} onClose={…} /> → a "Đọc thêm" heading and a summary
     "Vì sao AI không tự tính số"; render with reasons [] and topics ["edu.reminder.budget"] → "Vì sao Forge nhắc ít";
     render with reasons [] and no topics → "Không có điều chỉnh đặc biệt nào" */
});
it("links the library from Cài đặt", async () => { /* Cài đặt has a link named "Thư viện “Vì sao?”" to /thu-vien */ });
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/content test topics`, `pnpm --filter @forge/web test library`.
- [ ] **Step 3: Sửa `WhySheet`, thêm route, link.** Chạy toàn bộ test web: test cũ nào đếm chữ trong tờ "Vì sao?" mà vỡ vì mục "Đọc thêm" thì sửa truy vấn của test cho cụ thể hơn (theo `role`/`name`), không bỏ "Đọc thêm".
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/web test`, `pnpm --filter @forge/content test`, `pnpm check`, `pnpm typecheck`, `pnpm --filter @forge/web build`.
- [ ] **Step 5: Commit** `feat(web): add read-more topics to Vì sao and a library screen`

### Task 8: Engine: ngày tập dự kiến, "không bỏ 2 lần liền" và lịch nhắc

**Files:**
- Create: `packages/engine/src/habit.ts`, `packages/engine/src/reminders.ts`; Modify `packages/engine/src/index.ts`
- Test: Create `packages/engine/test/habit.test.ts`, `packages/engine/test/reminders.test.ts`

**Interfaces:**
- **Consumes:** Task 2 (rule id `habit.*`); `time.ts`.
- **Produces** (`habit.ts`):

```ts
export type MissState = "none" | "once" | "twice_plus";
export interface HabitStatus { expectedToday: boolean; trainedToday: boolean; missState: MissState; reasons: Reason[] }
export function expectedOn(day: string, trainedDays: readonly string[], daysPerWeek: number): boolean;
export function habitStatus(x: { trainedDays: readonly string[]; daysPerWeek: number; today: string; since: string }): HabitStatus;
```

- **Produces** (`reminders.ts`): `ReminderKind`, `REMINDERS` (mục "Lịch nhắc"), và

```ts
export type ReminderVariant = "plain" | "weigh_first" | MissState;
export interface DueReminder { kind: ReminderKind; variant: ReminderVariant; ttlSeconds: number }
export function localMinutes(now: Date): number; // minutes since local midnight, +07
export function inWindow(now: Date, w: { from: string; to: string }): boolean;
export function trainingWindow(preferredTime: string | null): { from: string; to: string };
  // to = clamp(preferredTime ?? "18:00", "06:30", "21:00"); from = max(to − 60 min, "06:00")
export function dueReminders(x: {
  now: Date; preferredTime: string | null; weighedToday: boolean; habit: HabitStatus;
  weeklyReady: boolean; sentToday: readonly ReminderKind[];
}): DueReminder[];
```

- `variant` của `weigh_in` là `"plain"`. `trainingWindow("18:00")` = `{ from: "17:00", to: "18:00" }`, `("06:30")` = 06:00–06:30, `("05:00")` = 06:00–06:30, `("23:00")` = 20:00–21:00, `(null)` = 17:00–18:00.

- [ ] **Step 1: Viết test lỗi**

```ts
// habit.test.ts — the H1–H8 table of "Ngày tập dự kiến", d = 4 unless noted
it("spaces 4 and 5 sessions evenly across the week", () => {
  /* expectedOn for each day 2026-11-02..11-08 (thresholds d=4 → 0,1,1,2,2,3,3; d=5 → 0,1,2,2,3,4,4):
     no sessions, d=4 → 11-02 F, the rest T (Monday is never expected);
     H1's trainedDays, d=4 → all F; H9's trainedDays, d=4 → all F;
     only 11-02, d=4 → 11-02 F, 11-03 F, 11-04 F, 11-05 T, 11-06 T, 11-07 T, 11-08 T;
     11-02 and 11-04, d=5 → 11-02 F, 11-03 F, 11-04 T, 11-05 F, 11-06 T, 11-07 T, 11-08 T */
});
it("reports one miss as once and never counts further", () => {
  /* H11 → { missState: "once", expectedToday: true, reasons: [habit.missed_once, habit.minimum_session] };
     H6 → { missState: "twice_plus", expectedToday: false, reasons: [habit.never_miss_twice, habit.minimum_session] };
     H2 → { missState: "none", expectedToday: false, reasons: [] }; H3 → { "none", expectedToday: true } */
});
it("treats a session in progress today as trained and ignores days before the program", () => {
  /* H7 → { trainedToday: true, expectedToday: false, missState: "none", reasons: [] }; H8 → { "once", expectedToday: true };
     H4, H5 → { "none", expectedToday: false } */
});
it("never marks a miss in a week that meets the forgiving target, whatever the weekdays", () => {
  /* H1 and H9 for every today 11-03..11-08 → "none", expectedToday false; H10 → "none", expectedToday false */
});
// reminders.test.ts — the R1–R9 table of "Lịch nhắc"
it("sends the weigh-in reminder only inside 07:00–10:00", () => { /* R1, R2, R3; R1 inputs with weighedToday true → [] */ });
it("merges Monday's weigh-in into the check-in reminder", () => { /* R4, R4b */ });
it("never sends more than two a day or inside quiet hours", () => { /* R5, R6, R7 */ });
it("times the training reminder from the preferred time", () => { /* R8, R9; trainingWindow cases listed above */ });
it("never resends a kind already sent today", () => {
  /* R1 inputs with sentToday ["weigh_in"] → [] */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/engine test habit`, `pnpm --filter @forge/engine test reminders`.
- [ ] **Step 3: Viết `habit.ts`, `reminders.ts`** theo mã giả ở mục "Định nghĩa và hằng số"; export trong `index.ts`.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/engine test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(engine): add expected training days, the never-miss-twice state and reminder windows`

### Task 9: Engine: bộ số cho nhận xét tuần và bộ lọc câu AI

**Files:** Create `packages/engine/src/note.ts`; Modify `packages/engine/src/index.ts`; Test Create `packages/engine/test/note.test.ts`.

**Interfaces:**
- **Consumes:** `TodayTargets`, `CheckinStatus`, `IntakeAnswer` (`checkin.ts`), `Goal` (`domain.ts`).
- **Produces:** `NoteFacts`, `NOTE`, `NOTE_FALLBACK`, `NOTE_HIDDEN` (mục "Nhận xét tuần"), và

```ts
export function noteFacts(t: TodayTargets, x: { goal: Goal; weekKg: number; slopeKgPerWeek: number | null;
  sessionsDone: number; sessionsTarget: number }): NoteFacts;
export function acceptNote(text: string, facts: NoteFacts): string | null;
```

- `noteFacts`: `fromKcal`/`toKcal`/`undone` từ `t.weekChange` (null/null/false khi không có), `changeKcal = |toKcal − fromKcal|` (null khi không có `weekChange`), `intake` = `t.intake?.answer ?? null`, `goal`/`weekKg`/`slopeKgPerWeek`/`sessions*` từ `x`, còn lại lấy thẳng từ `t`. Thứ tự khóa của object trả về đúng như interface (hash ở Task 12 dựa vào nó).

- [ ] **Step 1: Viết test lỗi**

```ts
const F: NoteFacts = { goal: "gain", status: "adjusted", targetKcal: 3230, maintenanceKcal: 2950, fromKcal: 3080,
  toKcal: 3230, changeKcal: 150, undone: false, weekKg: 70.4, slopeKgPerWeek: 0.18, intake: "about", sessionsDone: 4,
  sessionsTarget: 3 };
it("accepts a note that only uses the engine's numbers", () => {
  const s = "Chỉ tiêu tăng từ 3080 lên 3230 kcal vì cân tăng chậm, khoảng 0,18 kg mỗi tuần.";
  expect(acceptNote(`  ${s} `, F)).toBe(s);                                     // N1
  expect(acceptNote("Mức mới là 3.230 kcal.", F)).toBe("Mức mới là 3.230 kcal."); // N5
  expect(acceptNote("Bạn tập 4 buổi, cân xu hướng 70,4 kg.", F)).not.toBeNull();
  expect(acceptNote("Chỉ tiêu tăng 150 kcal.", F)).toBe("Chỉ tiêu tăng 150 kcal.");     // changeKcal
});
it("rejects invented numbers, empty, long and linked notes", () => {
  expect(acceptNote("Chỉ tiêu lên 3500 kcal.", F)).toBeNull();                  // N2
  expect(acceptNote("", F)).toBeNull(); expect(acceptNote("   ", F)).toBeNull(); // N3
  expect(acceptNote("a".repeat(601), F)).toBeNull();                            // N4
  expect(acceptNote("Xem https://x.y", F)).toBeNull();                          // N6
  expect(acceptNote("Giảm 2 kg mỗi tuần.", { ...F, slopeKgPerWeek: -0.3 })).toBeNull();
  expect(acceptNote("Chỉ tiêu thêm một trăm năm mươi kcal.", F)).toBeNull();     // N8: number in words
  expect(acceptNote("Bạn đã lỡ một buổi.", F)).toBeNull();                      // N9: talks about a miss
});
it("builds facts from today's targets and keeps the fallbacks free of digits", () => {
  /* noteFacts(view with weekChange { fromKcal: 2360, toKcal: 2240, undone: false } and intake { week, answer: null },
     { goal: "lose", weekKg: 79.4, slopeKgPerWeek: -0.25, sessionsDone: 3, sessionsTarget: 3 }) → fromKcal 2360, toKcal 2240,
     changeKcal 120, weekKg 79.4, intake null, keys in interface order (Object.keys equals the list);
     weekChange null → fromKcal null, toKcal null, changeKcal null, undone false;
     NOTE_FALLBACK, NOTE_HIDDEN do not match /\d/ (N7) */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/engine test note`.
- [ ] **Step 3: Viết `note.ts`.**
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/engine test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(engine): add weekly note facts and the AI note number guard`

### Task 10: DB: đăng ký push, nhật ký push, nhận xét tuần, kế hoạch nếu… thì… (`0007_part4_habits`)

**Files:**
- Create: `packages/db/src/schema/habits.ts`; Modify `packages/db/src/client.ts` (`import * as habits`; thêm `...habits` vào `schema`), `packages/db/src/index.ts`
- Generate: `pnpm --filter @forge/db db:generate --name part4_habits` → `migrations/0007_part4_habits.sql`, `meta/0007_snapshot.json`, journal idx 7
- Test: Create `packages/db/test/part4-schema.test.ts`; Modify `packages/db/test/training-schema.test.ts` (test cascade: chèn một dòng vào mỗi bảng mới trước `db.delete(users)`, thêm bốn bảng vào danh sách cascade)

**Interfaces:**

```ts
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: userId(),
  endpoint: text("endpoint").notNull().unique(),        // check char_length <= 1024
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
}, /* index (user_id) */);
export type PushKind = "weigh_in" | "training" | "weekly";
export const pushLog = pgTable("push_log", {
  userId: userId(),
  kind: text("kind").$type<PushKind>().notNull(),       // check weigh_in|training|weekly
  localDate: date("local_date", { mode: "string" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, /* primaryKey(userId, kind, localDate) */);
export const weeklyNotes = pgTable("weekly_notes", {
  userId: userId(),
  weekStart: date("week_start", { mode: "string" }).notNull(),
  factsHash: text("facts_hash").notNull(),
  text: text("text"),                                    // null until an accepted note; check char_length <= 600
  attempts: integer("attempts").notNull().default(0),    // check >= 0
  lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, /* primaryKey(userId, weekStart) */);
export type PlanKind = "action" | "coping";
export const ifThenPlans = pgTable("if_then_plans", {
  userId: userId(),
  kind: text("kind").$type<PlanKind>().notNull(),        // check action|coping
  ifText: text("if_text").notNull(),                     // check char_length between 1 and 120
  thenText: text("then_text").notNull(),                 // check char_length between 1 and 120
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, /* primaryKey(userId, kind) */);
```

- [ ] **Step 1: Viết test lỗi**

```ts
it("keeps one subscription per endpoint and moves it to the latest user", async () => {
  /* insert { userId: a, endpoint: "https://web.push.apple.com/x", p256dh, auth } → ok; same endpoint again rejects;
     onConflictDoUpdate({ target: endpoint, set: { userId: b, lastSeenAt } }) → 1 row owned by b; endpoint of 1025 chars rejects */
});
it("claims a reminder once per user, kind and local day", async () => {
  /* insert { kind: "weigh_in", localDate: "2026-11-03" } with .onConflictDoNothing().returning() → 1 row; again → [];
     kind "training" same day → 1 row; kind "nudge" rejects; localDate reads back as the string "2026-11-03" */
});
it("stores one weekly note per week and one plan per kind", async () => {
  /* weeklyNotes { weekStart: "2026-11-02", factsHash: "h" } → text null, attempts 0; text of 601 chars rejects;
     attempts -1 rejects; ifThenPlans action + coping → 2 rows; same kind again rejects; ifText "" and 121 chars reject */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/db test part4-schema`.
- [ ] **Step 3: Viết schema, ghép vào `schema`, sinh migration**; đọc `0007_part4_habits.sql` để chắc có bốn bảng, các check và khóa chính ghép.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/db test` (gồm `migrations.test.ts`), `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(db): add push subscriptions, push log, weekly notes and if-then plans`

### Task 11: API: trạng thái thói quen, kế hoạch nếu… thì…

**Files:**
- Create: `apps/api/src/training/habit.ts`, `apps/api/src/routes/habits.ts`
- Modify: `apps/api/src/routes/progress.ts` (`/stats` thêm `habit`), `apps/api/src/app.ts` (`app.route("/api", habitRoutes(deps))`)
- Test: Create `apps/api/test/habits.test.ts`

**Interfaces:**
- **Consumes:** Task 8 (`habitStatus`, `HabitStatus`), Task 10 (`ifThenPlans`), `TEMPLATES`, `localDate`.
- **Produces:**
  - `loadHabit(db: Db, userId: string, now: Date): Promise<HabitStatus | null>` — null khi chưa có chương trình đang dùng. `daysPerWeek` = số slot của template (như `/stats`); `since = addDays(localDate(program.startedAt), 1)`; `trainedDays` = ngày địa phương của buổi `done` cộng buổi `in_progress` có `localDate(startedAt) === today`. Task 14 dùng lại.
  - `GET /api/stats` trả `WeekStreak & { habit: HabitStatus | null }`.
  - `type IfThen = { ifText: string; thenText: string }`; `GET /api/plans` → `{ action: IfThen | null; coping: IfThen | null }`; `PUT /api/plans` body cùng dạng; mỗi vế trim, rồi bỏ `/^nếu\s+/i` ở đầu `ifText`, `/^thì\s+/i` ở đầu `thenText` và `[.。!]+$` ở cuối mỗi vế, rồi mới kiểm 1–120 ký tự; sai trả 422 `{ error: "invalid", message: "Mỗi vế dài 1–120 ký tự" }`; `null` xóa kế hoạch đó; trả trạng thái mới.

- [ ] **Step 1: Viết test lỗi**

```ts
it("adds the never-miss-twice state to /api/stats", async () => {
  /* H11: USER_A profile + program started 2026-10-26; one done session started 2026-11-02 (via sync or direct insert);
     clock 2026-11-06T02:00Z (Fri 09:00) → habit { missState: "once", expectedToday: true, trainedToday: false };
     an abandoned session on 11-05 does not count (missState stays "once");
     add an in_progress session started 2026-11-06T01:00Z → trainedToday true, expectedToday false; no program → habit null */
});
it("saves, trims and clears if-then plans", async () => {
  /* PUT { action: { ifText: " 6:30 gửi xe xong ", thenText: "vào tập ngay" }, coping: null } → 200 with ifText "6:30 gửi xe xong";
     GET returns the same; PUT { ifText: "Nếu tan làm muộn", thenText: "thì tập 25 phút." } → stored "tan làm muộn" / "tập 25 phút";
     PUT with thenText "" → 422; thenText "thì ." → 422 (empty after stripping); 121 chars → 422;
     PUT { action: null, coping: {…} } → action null; another user's GET → both null */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/api test habits`.
- [ ] **Step 3: Viết `loadHabit`, routes.** `/stats` đọc thêm `programs.startedAt` và các buổi `in_progress`; `weekStreak` vẫn chỉ nhận buổi `done`.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/api test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(api): add the habit state to stats and if-then plans`

### Task 12: API: nhận xét tuần (viết và đọc)

**Files:**
- Create: `apps/api/src/ai/weekly-note.ts`, `apps/api/src/routes/checkin.ts`
- Modify: `apps/api/src/app.ts` (`app.route("/api", checkinRoutes(deps))`), `apps/api/test/part2-fixtures.ts` (`adjustedOn1123` trả thêm `deps`)
- Test: Create `apps/api/test/checkin-note.test.ts`

**Interfaces:**
- **Consumes:** Task 2 (rule id `checkin.ai_comment`), Task 9 (`noteFacts`, `acceptNote`, `NOTE`, `NOTE_FALLBACK`), Task 10 (`weeklyNotes`), `loadTargets` (`nutrition/targets.ts`), `AiGateway`.
- **Produces:**
  - `currentFacts(db: Db, userId: string, now: Date): Promise<NoteFacts | null>` — trả `null` khi không có dòng `weekly` nào có `week_start = m` (tuần đầu: `startRecord` đặt dòng `start`, `loadTargets` chưa chèn dòng `weekly`). Ngược lại gọi `loadTargets` (như một lần mở app), `goal` từ hồ sơ, `weekKg = inputs.weightKg` và `slopeKgPerWeek = inputs.slopeKgPerWeek ?? null` của dòng `weekly` mới nhất có `week_start = m` (kể cả đã hoàn tác), `sessionsDone` = buổi `done` bắt đầu trong `[m − 7, m)` theo giờ địa phương, `sessionsTarget = max(1, số slot − 1)`.
  - `factsHash(f: NoteFacts): string` — sha256 hex (`node:crypto`) của `JSON.stringify(f)`.
  - `noteMessages(f: NoteFacts): ChatMessage[]` — đúng prompt ở mục "Nhận xét tuần".
  - `generateNote(deps: Pick<AppDeps, "db" | "ai" | "now">, userId: string): Promise<"stored" | "skipped" | "failed">` — `users.ai_enabled` false hoặc `currentFacts` null thì `"skipped"`, không gọi AI; còn lại theo luật giãn cách ở mục "Nhận xét tuần"; `ai.chat("weekly_note", noteMessages(f), { maxTokens: 1024 })`; lỗi (kể cả `AiUnavailableError`) bắt lại, `console.error`, trả `"failed"`. Chỉ Task 14 gọi.
  - `GET /api/checkin/note` → `{ text: string; by: "ai" | "forge"; reasons: Reason[] }` với `reasons = [{ ruleId: "checkin.ai_comment" }]`: `ai_enabled` true, `currentFacts` khác null, và dòng của tuần có `text` với `factsHash` khớp thì `by: "ai"`; mọi trường hợp khác `{ text: NOTE_FALLBACK, by: "forge" }`. Route không bao giờ gọi `ai`.

- [ ] **Step 1: Viết test lỗi**

```ts
it("serves the fallback without calling AI", async () => {
  /* adjustedOn1123 with deps.ai.chat spied → GET /api/checkin/note → { by: "forge", text: NOTE_FALLBACK,
     reasons: [{ ruleId: "checkin.ai_comment" }] }; chat called 0 times */
});
it("serves the fallback in the first week, before any weekly row", async () => {
  /* setupApp at 2026-11-04, PUT /api/profile USER_A, GET /api/targets/today → GET /api/checkin/note 200 { by: "forge",
     text: NOTE_FALLBACK }; generateNote → "skipped", chat called 0 times */
});
it("serves a stored note only for the facts it was written for", async () => {
  /* deps.ai.chat resolves "Chỉ tiêu đổi từ 2360 thành 2240 kcal." → generateNote → "stored"; GET → by "ai" with that text;
     PUT /api/intake { answer: "more" } → GET → by "forge" (hides a note written for other facts);
     generateNote one minute later → "stored" (new facts skip the spacing), GET → by "ai" again */
});
it("writes notes with spacing and a cap, and never sends identifiers", async () => {
  /* chat rejects AiUnavailableError → "failed", attempts 1; generateNote again at +5 min → "skipped", chat called once;
     at +60 min → called twice (boundary is ≥ 60); … after 6 attempts → "skipped".
     Separately, each on a fresh adjustedOn1123(): chat resolves "" → "failed", attempts 1, text null;
     chat resolves "Chỉ tiêu lên 3500 kcal." → "failed", attempts 1, text null;
     chat resolves a valid note → "stored", then generateNote at +61 min → "skipped", chat called once in total.
     The messages passed to chat contain neither the display name "Tài" nor the userId; maxTokens is 1024 */
});
it("keeps the note across a mid-week weigh-in", async () => {
  /* stored note as above; clock 2026-11-24T00:30Z, POST /api/weigh-ins { kg: 79 } → factsHash(currentFacts) unchanged and
     GET /api/checkin/note still by "ai" */
});
it("serves the fallback and skips AI when ai_enabled is false", async () => {
  /* await db.update(users).set({ aiEnabled: false }).where(eq(users.id, u.userId)) → GET /api/checkin/note → text
     NOTE_FALLBACK, by "forge"; generateNote → "skipped", chat not called */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/api test checkin-note`.
- [ ] **Step 3: Viết `weekly-note.ts` và route.** Giành lượt bằng đúng một câu `insert … onConflictDoUpdate({ target, set, setWhere }).returning()` ở mục "Nhận xét tuần" trước khi gọi AI (không đọc rồi ghi); `now` từ `deps.now()`; không có dòng trả về thì `"skipped"`.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/api test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(api): write the weekly note with AI and serve it with a fixed fallback`

### Task 13: API: Web Push (khóa VAPID, đăng ký, gửi, thông báo thử)

**Files:**
- Modify: `apps/api/package.json` (`web-push` 3.6.7, `@types/web-push` 3.6.4 devDependency), `pnpm-lock.yaml`
- Modify: `apps/api/src/env.ts` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`), `apps/api/src/app.ts` (`push?: PushSender` trong `AppDeps`; `app.route("/api", pushRoutes(deps))`), `apps/api/src/index.ts` (tạo sender khi có khóa), `apps/api/src/static.ts` (`Cache-Control: no-cache` cho `/sw.js` và `/push-sw.js`)
- Modify: `docker-compose.yml` (`VAPID_PUBLIC_KEY: ${VAPID_PUBLIC_KEY:-}`, `VAPID_PRIVATE_KEY: ${VAPID_PRIVATE_KEY:-}` trong `api.environment`), `.env.example` (hai biến, để trống, kèm chú thích "không có thì tắt thông báo đẩy"; dòng "the env file holds only these four (…)" đổi thành "…only these four, plus VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (optional; empty = push off)")
- Modify: `apps/api/test/utils.ts` (`setupApp(at, env = testEnv)`; `authed` thêm `del: send("DELETE")`)
- Create: `apps/api/src/push/send.ts`, `apps/api/src/push/messages.ts`, `apps/api/src/routes/push.ts`
- Test: Create `apps/api/test/push.test.ts`; Modify `apps/api/test/env.test.ts`, `apps/api/test/static.test.ts`

**Interfaces:**
- **Consumes:** Task 8 (`ReminderKind`, `ReminderVariant`), Task 10 (`pushSubscriptions`).
- **Produces:**

```ts
// env.ts: Env gains VAPID?: { publicKey: string; privateKey: string }
// push/send.ts
export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushSender = (to: PushTarget, payload: string, opts: { ttl: number; topic: string }) => Promise<"sent" | "gone">;
export function pushOptions(v: { publicKey: string; privateKey: string; subject: string },
  opts: { ttl: number; topic: string }): webpush.RequestOptions; // shared by createPushSender and the offline test
export function createPushSender(v: { publicKey: string; privateKey: string; subject: string },
  send?: typeof webpush.sendNotification): PushSender;
export function sendToUser(db: Db, push: PushSender, userId: string, payload: string,
  opts: { ttl: number; topic: string }): Promise<number>; // count sent; deletes "gone" rows; logs and skips other errors
export function isPushEndpoint(url: string): boolean;
// push/messages.ts
export function reminderPayload(kind: ReminderKind, variant: ReminderVariant, origin: string, day: string): string;
export function testPayload(origin: string): string;
```

- `env.ts`: hai biến dùng helper `optional`; refine "có cả hai hoặc không có cái nào" (message "VAPID_PUBLIC_KEY và VAPID_PRIVATE_KEY phải đi cùng nhau"); refine định dạng: `VAPID_PUBLIC_KEY` khớp `/^[A-Za-z0-9_-]{87}$/` và `VAPID_PRIVATE_KEY` khớp `/^[A-Za-z0-9_-]{43}$/`, message "Khóa VAPID sai định dạng (chạy lại npx web-push generate-vapid-keys)"; có khóa mà `ORIGIN` không phải `https:` thì lỗi "Thông báo đẩy cần ORIGIN https" (Apple từ chối subject localhost).
- `createPushSender`: gọi `send(sub, payload, pushOptions(v, opts))`, với `pushOptions` = `{ vapidDetails: { subject, publicKey, privateKey }, TTL: opts.ttl, urgency: "high", topic: opts.topic, timeout: 10_000 }`; resolve → `"sent"`; reject có `statusCode` 404 hoặc 410, hoặc 403 kèm `body` chứa `VapidPkHashMismatch` → `"gone"`; lỗi khác ném lại. Subject = `env.ORIGIN`.
- `isPushEndpoint`: `https:`, không có port, host là `web.push.apple.com`, kết thúc bằng `.push.apple.com`, `fcm.googleapis.com`, hoặc `updates.push.services.mozilla.com`; dài ≤ 1024.
- Route (mỗi route `requireUser`, `requireNotBlocked`; push tắt — `!deps.push || !deps.env.VAPID` — thì mọi route trả 404 `{ error: "push_off", message: "Thông báo đẩy chưa bật trên máy chủ" }`):

  | Route | Body | Trả về |
  |---|---|---|
  | `GET /api/push/key` | — | `{ publicKey }` |
  | `POST /api/push/subscriptions` | `{ endpoint, expirationTime?: number \| null, keys: { p256dh, auth } }` (zod `expirationTime: z.number().nullable().optional()`; `toJSON()` của iPhone luôn có `expirationTime: null`) | 204; upsert theo `endpoint` (đặt `userId`, khóa, `lastSeenAt = now`) |
  | `DELETE /api/push/subscriptions` | `{ endpoint }` | 204; chỉ xóa dòng của chính user |
  | `POST /api/push/test` | `{}` | `{ sent: number }`; `sendToUser(…, testPayload, { ttl: 60, topic: "test" })`; không ghi `push_log`. Comment `ponytail:` trong `routes/push.ts`: mỗi lần bấm ký JWT mới, Apple muốn làm mới JWT không quá một lần mỗi giờ; chấp nhận vì một chủ dự án và đây là nút thử; upgrade path: giới hạn 60 giây mỗi user |

  Body sai, endpoint ngoài danh sách, `p256dh` không khớp `/^[A-Za-z0-9_-]{80,100}={0,2}$/` hoặc `auth` không khớp `/^[A-Za-z0-9_-]{16,32}={0,2}$/` → 422 `{ error: "invalid", message: "Đăng ký thông báo không hợp lệ" }`.

- [ ] **Step 1: Viết test lỗi**

```ts
it("keeps push off without VAPID keys and requires both", () => {
  /* keys from webpush.generateVAPIDKeys() inside the test (no committed keys):
     parseEnv(base) → VAPID undefined; base + VAPID_PUBLIC_KEY only → throws "đi cùng nhau";
     both keys with ORIGIN http://localhost:5173 → throws "ORIGIN https"; both with https ORIGIN → VAPID set;
     the two values swapped → throws "sai định dạng" */
});
it("maps gone subscriptions", async () => {
  /* createPushSender(keys, fake): fake resolves → "sent" and was called with TTL 300, urgency "high", topic "weigh_in",
     timeout 10000, vapidDetails.subject = the https origin; fake rejects { statusCode: 410 } → "gone"; 404 → "gone";
     403 body '{"reason":"VapidPkHashMismatch"}' → "gone"; 403 body '{"reason":"BadJwtToken"}' → throws; 500 → throws */
});
it("builds a request Apple accepts, without the network", () => {
  /* VAPID keys from webpush.generateVAPIDKeys(); subscription keys: p256dh = crypto.createECDH("prime256v1").generateKeys()
     as base64url, auth = randomBytes(16) as base64url; webpush.generateRequestDetails({ endpoint: "https://web.push.apple.com/x",
     keys }, reminderPayload("weigh_in", "plain", ORIGIN, "2026-11-03"), pushOptions({ ...keys, subject: ORIGIN },
     { ttl: 300, topic: "weigh_in" })) → headers.TTL === 300, headers.Urgency === "high", headers.Topic === "weigh_in",
     headers.Authorization starts with "vapid t="; the decoded JWT payload has aud "https://web.push.apple.com", sub ORIGIN,
     exp − now/1000 ≤ 86400; body ≤ 4096 bytes */
});
it("rejects endpoints outside the push services", async () => {
  /* isPushEndpoint: "https://web.push.apple.com/abc" true; "https://api.push.apple.com/x" true; "https://fcm.googleapis.com/fcm/send/x" true;
     "http://web.push.apple.com/x" false; "https://web.push.apple.com:8443/x" false; "https://evil.example/x" false;
     "https://push.apple.com.evil.example/x" false; "https://169.254.169.254/" false;
     POST /api/push/subscriptions with "https://evil.example/x" → 422 and no row */
});
it("subscribes, re-subscribes and unsubscribes", async () => {
  /* setupApp(at, { ...testEnv, ORIGIN: "https://forge.example", RP_ID: "forge.example", VAPID: {…generated keys} }) built
     directly without parseEnv, deps.push = fake: GET /api/push/key → { publicKey }; POST a valid Apple subscription → 204, 1 row;
     POST { endpoint, expirationTime: null, keys } → 204;
     same endpoint from a second user → still 1 row, owned by the second user; DELETE by the first user → row stays;
     DELETE by the owner → 0 rows; without deps.push → GET /api/push/key 404 "push_off" */
});
it("sends a test notification and drops gone subscriptions", async () => {
  /* two subscriptions; fake returns "sent" then "gone" → { sent: 1 }, 1 row left, push_log empty */
});
it("builds small declarative payloads", () => {
  /* for every kind/variant of the "Lời nhắc gửi đi" table: JSON.parse(reminderPayload(...)) has web_push 8030, title "Forge",
     the exact body, navigate = "https://forge.example" + path, lang "vi", tag "<kind>-2026-11-03", no "mutable";
     Buffer.byteLength(payload) < 1024 */
});
// static.test.ts
it("serves the service worker files without caching", async () => {
  /* write sw.js and push-sw.js into fixtureDir first; /sw.js and /push-sw.js → Cache-Control: no-cache */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/api test push`, `pnpm --filter @forge/api test env`, `pnpm --filter @forge/api test static`.
- [ ] **Step 3: Cài dependency và viết code.** `pnpm --filter @forge/api add web-push@3.6.7` và `pnpm --filter @forge/api add -D @types/web-push@3.6.4`; `import webpush from "web-push"` (CJS, chạy được dưới ESM Node 22). `index.ts`: `push: env.VAPID ? createPushSender({ ...env.VAPID, subject: env.ORIGIN }) : undefined`.
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/api test`, `pnpm check`, `pnpm typecheck`; `POSTGRES_PASSWORD=x TS_AUTHKEY=x AI_MODEL_DEFAULT=x docker compose --env-file /dev/null -f docker-compose.yml config --quiet` (chỉ kiểm cú pháp, không khởi động gì, không đọc `forge.env`).
- [ ] **Step 5: Commit** `feat(api): add Web Push subscriptions and sending with VAPID from the environment` (gồm `pnpm-lock.yaml`)

### Task 14: API: vòng lặp 5 phút (`runTick`)

**Files:**
- Create: `apps/api/src/jobs/tick.ts`
- Modify: `apps/api/src/index.ts`
- Test: Create `apps/api/test/tick.test.ts`

**Interfaces:**
- **Consumes:** Task 8 (`dueReminders`, `inWindow`, `REMINDERS`), Task 11 (`loadHabit`), Task 12 (`generateNote`), Task 13 (`sendToUser`, `reminderPayload`), Task 10 (`pushLog`, `pushSubscriptions`, `weeklyNotes`), `loadTargets`.
- **Produces:** `runTick(deps: Pick<AppDeps, "db" | "ai" | "now" | "env" | "push">): Promise<void>`.
- **Thứ tự trong một lượt**, mỗi user bọc `try/catch` riêng (lỗi một user, kể cả 409 thiếu hồ sơ, không chặn user khác). Lời nhắc chạy trước AI: AI chậm (tới `CHAT_TIMEOUT_MS` = 60 s) không làm trễ hay làm quá TTL lời nhắc.
  1. `now = deps.now()`, `today = localDate(now)`, `m = weekStartLocal(now)`.
  2. Users xét = có hồ sơ và (có ≥ 1 đăng ký push hoặc `ai_enabled`), bỏ user có `screenings.status` mới nhất là `'blocked'` (cùng truy vấn với `auth/screening-guard.ts`).
  3. Thứ Hai và `inWindow(now, REMINDERS.weekly)`: `view = await loadTargets(db, userId, now)`; `weeklyReady = view.intake !== null && view.intake.answer === null`. Bước này có `try/catch` riêng: lỗi thì `console.error("forge tick", e)`, `weeklyReady = false` và đi tiếp (nhắc cân vẫn gửi). Ngoài lúc đó `weeklyReady = false`.
  4. Có `deps.push` và user có đăng ký: `habit = await loadHabit(...)` (null thì coi như `{ expectedToday: false, … }`), `weighedToday`, `sentToday` (các `kind` trong `push_log` của `today`), `preferredTime` từ hồ sơ → `dueReminders`. Với từng lời nhắc: `insert pushLog … onConflictDoNothing().returning()`; có dòng mới thì `sendToUser(db, push, userId, reminderPayload(kind, variant, env.ORIGIN, today), { ttl: ttlSeconds, topic: kind })`. Không xóa dòng `push_log` khi gửi lỗi.
  5. `ai_enabled` và đã có dòng `energy_targets` `kind = 'weekly'`, `week_start = m`: `await generateNote(deps, userId)`.
- **`index.ts`** (thứ tự viết rõ vì không có test nào phủ file này):
  - Đưa `const deps: AppDeps = { db, env, ai: createAiGateway(…), now: () => new Date(), push: env.VAPID ? createPushSender({ ...env.VAPID, subject: env.ORIGIN }) : undefined }` lên trước, rồi `const app = createApp(deps)`.
  - Khối vòng lặp đặt **sau** `let stopping = false` (tốt nhất sau `serve(...)`), nếu không `tick()` chạm TDZ của `stopping` và API sập lúc khởi động, lặp lại dưới `restart: unless-stopped`: `let ticking = false; let inFlight: Promise<void> = Promise.resolve(); const tick = () => { if (ticking || stopping) return; ticking = true; inFlight = runTick(deps).catch((e) => console.error("forge tick", e)).finally(() => { ticking = false; }); }; const timer = setInterval(tick, REMINDERS.tickMinutes * 60_000); tick();`
  - `shutdown()`: `clearInterval(timer)` đầu tiên; `server.close(() => inFlight.finally(() => closeDb(db)…))` để lượt tick đang chạy không dùng DB đã đóng. `process.exit(1)` sau 8 s giữ nguyên làm trần.
  - Không khởi động vòng lặp trong `createApp` (test không có timer).

- [ ] **Step 1: Viết test lỗi** (fake `push` ghi lại mọi lời gọi; fake `ai`; USER_A với `preferredTime: "18:00"`, chương trình bắt đầu 2026-10-26, một đăng ký Apple)

```ts
it("claims once across ticks and restarts", async () => {
  /* clock 2026-11-03T00:00Z (Tue 07:00), no weigh-in today → runTick → 1 send, payload body = weigh_in text, ttl 10800;
     runTick again at 00:05Z → still 1; a fresh deps object on the same db at 00:10Z → still 1; push_log has 1 row */
});
it("sends nothing after the window", async () => { /* clock 2026-11-03T04:00Z (11:00) → 0 sends, push_log empty */ });
it("monday sends the check-in reminder, not the weigh-in one", async () => {
  /* adjustedOn1123 setup (the app was opened every Monday through 11-23), then seedDays 11-23 … 11-29 and a subscription;
     no weekly row for 11-30 yet; clock 2026-11-30T00:05Z (Mon 07:05) → runTick: loadTargets created the 11-30 weekly row;
     exactly 1 send with the weekly weigh_first body and navigate ".../"; the send is recorded before ai.chat resolves
     (fake ai.chat that rejects, or resolves only after the push call is recorded); ai.chat is still called in the same tick;
     same setup on a fresh db, but at 2026-11-29T23:50Z (06:50) GET /api/targets/today and PUT /api/intake { answer: "about" },
     then runTick at 00:05Z → the weigh_in reminder is sent instead */
});
it("drops a gone subscription and keeps the claim", async () => {
  /* fake push returns "gone" → subscription row deleted, push_log row kept; next tick sends nothing */
});
it("keeps the claim when sending fails", async () => {
  /* fake push throws Error("500") → no throw from runTick, push_log row kept, next tick in the window sends nothing */
});
it("spaces AI retries and caps them", async () => {
  /* weekly row exists, ai.chat rejects; runTick at fixed minutes from t0: 0, 5, 60, 120, 180, 240, 300, 360 →
     chat called 6 times, at minutes 0, 60, 120, 180, 240, 300 (none at 5 and 360);
     then PUT /api/intake at minute 362 changes the facts → runTick at minute 365 calls chat the 7th time
     (within 5 minutes of the PUT). About 10 runTick calls in total (testTimeout 20 s) */
});
it("works without push and without AI", async () => {
  /* deps.push undefined → runTick resolves, notes still written; ai_enabled false → chat not called;
     a user without a profile → skipped, other users still handled; a user whose latest screening is "blocked" → no send,
     no chat; loadTargets throwing on a Monday at 07:05 (stubbed) → the weigh-in reminder is still sent */
});
it("sends the training reminder as an invitation after a miss", async () => {
  /* H11: one done session 2026-11-02, clock 2026-11-06T10:30Z (Fri 17:30) → 1 send with the training "once" body, ttl 1800;
     done sessions 11-02, 11-03 instead (H2, on pace) → no training send */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/api test tick`.
- [ ] **Step 3: Viết `runTick` và vòng lặp trong `index.ts`.**
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/api test`, `pnpm check`, `pnpm typecheck`. Kiểm khởi động (`node --check` không đủ): chạy `apps/api/src/index.ts` với `DATABASE_URL` trỏ Postgres dev cổng 54330 và các biến bắt buộc khác giả, vài giây thấy "forge api listening" và không có `ReferenceError`, rồi Ctrl-C thấy tắt sạch; không được thì reviewer đọc lại thứ tự khai báo.
- [ ] **Step 5: Commit** `feat(api): run reminders and weekly notes on a five-minute tick`

### Task 15: Web: Hôm nay — dòng "không bỏ 2 lần liền", kế hoạch nếu… thì…, buổi ngắn 25 phút

**Files:**
- Modify: `apps/web/src/components/StreakCard.tsx`, `apps/web/src/components/NextSessionCard.tsx`, `apps/web/src/routes/_app.index.tsx`
- Create: `apps/web/src/components/IfThenCard.tsx`
- Test: `apps/web/test/today.test.tsx`, `apps/web/test/media-motivation.test.tsx`

**Interfaces:**
- **Consumes:** Task 11 (`/api/stats` có `habit`, `/api/plans`), Task 7 (`WhySheet` `topics`).
- **StreakCard:** khi `data.habit?.expectedToday` và `missState !== "none"`, thêm một dòng và nút "Vì sao?" mở `WhySheet` với `habit.reasons`:
  - `once`: "Hôm nay tập lại là giữ được nhịp. Buổi ngắn 25 phút cũng được tính."
  - `twice_plus`: "Quay lại thôi, không cần bù. Buổi ngắn 25 phút hôm nay cũng được tính."
  - Không hiện gì cho `none`; dòng không bao giờ đếm số lần lỡ và không chứa "Tuần này".
- **IfThenCard** (đặt ngay sau `StreakCard`): query `["plans"]` → `/api/plans`. Có `action` thì "Nếu {ifText} thì {thenText}."; có `coping` thì thêm "Dự phòng: Nếu {ifText} thì {thenText}."; nút "Vì sao?" mở `WhySheet` `reasons [{ ruleId: "habit.if_then" }]`. Cả hai null thì một link "Đặt kế hoạch “nếu… thì…”" tới `/cai-dat#ke-hoach` (mục `id="ke-hoach"` của Task 17a). Offline hoặc lỗi thì không hiện gì.
- **NextSessionCard:** nút phụ "Bận? Buổi ngắn 25 phút", chỉ hiện khi `navigator.onLine` (`ponytail:` plan 25 phút không cache; upgrade path: cache plan 25 phút cạnh `cachedPlan`). Bấm thì card chuyển sang query `["sessions", "next", 25]` gọi `/api/sessions/next?minutes=25` (không ghi Dexie `cachedPlan`; lỗi mạng thì hiện `failureText`) và hiện nút "Buổi bình thường" để quay lại. Bắt đầu buổi dùng đúng plan đang hiện. "Vì sao?" của buổi ngắn thêm `{ ruleId: "habit.minimum_session" }` vào reasons.

- [ ] **Step 1: Viết test lỗi**

```ts
it("invites a return after a miss and never counts misses on Hôm nay", async () => {
  /* stats mock habit { expectedToday: true, missState: "once" } → the "once" line is shown; "twice_plus" → its line;
     "none" or expectedToday false → neither; no text on Hôm nay matches /lỡ \d|\d+ lần lỡ/ */
});
it("shows the if-then plan and links to set one", async () => {
  /* plans { action: { ifText: "6:30 gửi xe xong", thenText: "vào tập ngay" }, coping: null } → "Nếu 6:30 gửi xe xong thì vào tập ngay.";
     both null → link "Đặt kế hoạch “nếu… thì…”" with href "/cai-dat#ke-hoach"; exactly one link named "Cài đặt" remains */
});
it("loads a 25-minute session on request", async () => {
  /* click "Bận? Buổi ngắn 25 phút" → fetch called with "/api/sessions/next?minutes=25"; the Vì sao sheet lists
     "Buổi ngắn vẫn được tính"; click "Buổi bình thường" → back to the cached normal plan;
     navigator.onLine false → no "Bận? Buổi ngắn 25 phút" button, the cached normal plan can still be started */
});
// media-motivation.test.tsx: keep the "stats fail → nothing matches /Tuần này/" test and add habit to its stats fixtures;
// StreakCard keeps "Tuần này x/y buổi"; the new line, IfThenCard and the short-session button never contain "Tuần này"
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test today`.
- [ ] **Step 3: Viết code.**
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/web test`, `pnpm check`, `pnpm typecheck`, `pnpm --filter @forge/web build`.
- [ ] **Step 5: Commit** `feat(web): show the if-then plan, a gentle return line and a short session on Hôm nay`

### Task 16: Web: nhận xét tuần trên Tuần này

**Files:** Modify `apps/web/src/components/CheckinBlock.tsx`; Create `apps/web/src/components/WeeklyNote.tsx`; Test `apps/web/test/week.test.tsx`.

**Interfaces:**
- **Consumes:** Task 12 (`GET /api/checkin/note`), Task 9 (`NOTE_HIDDEN`), `useHiddenNumbers`.
- `WeeklyNote` đặt ngay sau `<section aria-label="Calo tuần này">`: query `["checkin", "note"]`; tiêu đề "Nhận xét tuần"; chữ là `text`, hoặc `NOTE_HIDDEN` khi Ẩn số bật và `by === "ai"`; nút "Vì sao?" mở `WhySheet` với `reasons` trả về. Đang tải hoặc lỗi thì không hiện gì; phần còn lại của check-in không chờ query này.
- Sau khi trả lời câu hỏi ăn hoặc Hoàn tác thành công, `invalidateQueries({ queryKey: ["checkin", "note"] })`.

- [ ] **Step 1: Viết test lỗi**

```ts
it("shows the weekly note under the calorie block and hides it with Ẩn số", async () => {
  /* note mock { text: "Chỉ tiêu đổi từ 2360 thành 2240 kcal.", by: "ai", reasons: [{ ruleId: "checkin.ai_comment" }] } →
     heading "Nhận xét tuần" and the text; toggle Ẩn số → NOTE_HIDDEN and no "2240" anywhere in the note;
     by "forge" with NOTE_FALLBACK → shown as is in both modes */
});
it("never blocks the check-in on the note", async () => {
  /* note request never resolves → the intake buttons and "Vì sao calo tuần này?" are present; note request 500 → same, no note */
});
it("refreshes the note after an intake answer", async () => { /* PUT /api/intake ok → note fetched a second time */ });
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test week`.
- [ ] **Step 3: Viết `WeeklyNote`.**
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/web test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(web): show the weekly note on Tuần này`

### Task 17a: Web: Cài đặt — kế hoạch "nếu… thì…"

**Files:**
- Modify: `apps/web/src/routes/_app.cai-dat.tsx`
- Create: `apps/web/src/components/settings/IfThenForm.tsx`
- Test: Create `apps/web/test/settings-habits.test.tsx`

**Interfaces:**
- **Consumes:** Task 11 (`/api/plans`), Task 7 (`WhySheet`).
- **IfThenForm** (mục "Kế hoạch nếu… thì…", `id="ke-hoach"`, đích của link trên Hôm nay ở Task 15): hai cặp ô "Nếu" / "thì" (hành động; dự phòng), `maxLength={120}`, placeholder "6:30 gửi xe xong" / "vào tập ngay" và "tối đó phải làm muộn" / "sáng hôm sau tập buổi ngắn 25 phút"; nút "Lưu kế hoạch" (`type="submit"`) gửi `PUT /api/plans` (cặp trống cả hai vế thì gửi `null`; trống một vế thì báo "Điền cả hai vế"); thành công thì `invalidateQueries({ queryKey: ["plans"] })`. "Vì sao?": `reasons [{ ruleId: "habit.if_then" }]`.

- [ ] **Step 1: Viết test lỗi**

```ts
it("saves the if-then plan", async () => {
  /* Cài đặt has a section with id "ke-hoach"; fill action "6:30 gửi xe xong" / "vào tập ngay", leave coping empty →
     PUT /api/plans { action: {…}, coping: null }; only "Nếu" filled → "Điền cả hai vế", no request */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test settings-habits`.
- [ ] **Step 3: Viết `IfThenForm`, gắn vào Cài đặt.**
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/web test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(web): set if-then plans in Cài đặt`

### Task 17b: Web: bật nhắc nhở ở Cài đặt; service worker push

**Files:**
- Modify: `apps/web/src/routes/_app.cai-dat.tsx`, `apps/web/vite.config.ts` (`workbox.importScripts: ["push-sw.js"]`), `apps/web/src/components/PwaUpdater.tsx` (làm mới đăng ký khi mở app)
- Create: `apps/web/public/push-sw.js`, `apps/web/src/lib/push.ts`, `apps/web/src/components/settings/ReminderSettings.tsx`
- Test: Create `apps/web/test/settings-push.test.tsx`; Modify `apps/web/test/pwa.test.tsx`

**Interfaces:**
- **Consumes:** Task 13 (`/api/push/*`), Task 7 (`WhySheet` `topics`), Task 17a (cùng file `_app.cai-dat.tsx`).
- **Produces** (`lib/push.ts`):

```ts
export function keyBytes(base64url: string): Uint8Array; // pads "=" and maps -_ to +/
export function canPush(w: Window): boolean; // "PushManager" in w && "Notification" in w (a Safari tab on iOS has neither)
export async function enablePush(reg: ServiceWorkerRegistration, key: Uint8Array): Promise<void>;
  // first await is reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); then POST /api/push/subscriptions
export async function disablePush(reg: ServiceWorkerRegistration): Promise<void>; // unsubscribe + DELETE
export async function refreshPush(reg: ServiceWorkerRegistration, publicKey: string): Promise<void>;
  // permission "granted" and getSubscription() not null:
  //   sub.options.applicationServerKey present and its bytes differ from keyBytes(publicKey) → await sub.unsubscribe(), no POST
  //   (the server key changed; Cài đặt shows "Bật nhắc nhở" again and one tap re-subscribes, iOS needs the tap);
  //   otherwise POST it again. ponytail: no applicationServerKey on the subscription → POST as before;
  //   upgrade path: save the key in localStorage at subscribe time. Never throws.
```

- **ReminderSettings** (mục "Nhắc nhở"): khi màn mở, lấy `/api/push/key` (404 thì ẩn cả mục) và `await navigator.serviceWorker.ready` (chỉ resolve khi đã có worker active; `getRegistration()` có thể trả undefined hay registration chưa active ở lần mở đầu sau khi thêm ra Màn hình chính), đổi key ra bytes trước; chỉ hiện nút sau khi cả hai đã xong, để trong handler bấm, `subscribe` là lệnh `await` đầu tiên (iOS đòi gọi từ cử chỉ người dùng).
  - `!canPush(window)`: "Thêm Forge vào Màn hình chính (iOS 16.4 trở lên) rồi mở từ biểu tượng để bật nhắc nhở."
  - Đã có đăng ký: "Đang bật: nhắc cân buổi sáng, nhắc ngày tập, nhắc check-in thứ Hai." + nút "Gửi thử" (`POST /api/push/test`) + nút "Tắt nhắc nhở".
  - Chưa có: nút "Bật nhắc nhở". Quyền bị từ chối: "Bạn đã chặn thông báo. Bật lại trong Cài đặt iPhone › Forge › Thông báo."
  - Nút "Vì sao?" mở `WhySheet` `reasons []`, `topics ["edu.reminder.weigh_in", "edu.reminder.training_day", "edu.reminder.weekly_checkin", "edu.reminder.budget", "edu.reminder.ios_install"]`.
  - Giờ nhắc tập đổi bằng ô "Giờ hay tập" có sẵn của form hồ sơ; thêm dòng gợi ý dưới mục: "Nhắc tập đến trong 60 phút trước giờ hay tập."
- **`push-sw.js`:** chép logic của đoạn mã dự phòng ở `docs/research/raw/part4-push.md` §5 (`push` luôn gọi `showNotification` trong `waitUntil`, tiêu đề mặc định "Forge", icon `/pwa-192x192.png`; `notificationclick` focus rồi `navigate`, không được thì `openWindow`). iOS 18.4+ tự hiện payload declarative và không chạy đoạn này.
- **PwaUpdater:** trong `onRegisteredSW`, có `r` thì lấy `/api/push/key` trước; 404 hay lỗi thì không làm gì; có khóa thì gọi `refreshPush(r, publicKey)` (không chờ, không ném).

- [ ] **Step 1: Viết test lỗi**

```ts
// settings-push.test.tsx
it("decodes the VAPID key", () => { /* keyBytes of an 87-char base64url key → Uint8Array of length 65, first byte 4 */ });
it("subscribes from the tap with subscribe as the first await", async () => {
  /* PushManager stub, navigator.serviceWorker.ready stub, key 200 → click "Bật nhắc nhở": pushManager.subscribe called with
     userVisibleOnly true and the key bytes before any fetch issued inside the handler; the stubbed subscription's toJSON()
     has expirationTime null → POST /api/push/subscriptions body includes expirationTime: null; status line "Đang bật…" */
});
it("explains how to enable reminders where push is unavailable", async () => {
  /* no PushManager → the "Thêm Forge vào Màn hình chính…" text, no button; PushManager present but not standalone
     → the "Bật nhắc nhở" button shows; /api/push/key 404 → no "Nhắc nhở" section */
});
it("refreshes the subscription on app open", async () => {
  /* Notification.permission "granted", getSubscription resolves a sub with the same applicationServerKey → refreshPush POSTs it
     once; a sub with a different applicationServerKey → sub.unsubscribe called, no POST; permission "default" → no POST;
     POST rejecting → refreshPush resolves */
});
// pwa.test.tsx: read the config as text, not by import (jsdom would load the tanstack, tailwind and PWA plugins):
// readFileSync("apps/web/vite.config.ts", "utf8") contains `importScripts: ["push-sw.js"]` and
// existsSync("apps/web/public/push-sw.js"); the real check is the dist/sw.js grep of Step 4
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test settings-push`, `pnpm --filter @forge/web test pwa`.
- [ ] **Step 3: Viết code.** Chép logic `push-sw.js` từ `part4-push.md` §5, rồi `pnpm exec biome check --write apps/web/public/push-sw.js` (đoạn mã gốc có try/catch một dòng, `pnpm check` lint cả `apps/web/public`).
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/web test`, `pnpm check`, `pnpm typecheck`, `pnpm --filter @forge/web build`; `grep -c "push-sw.js" apps/web/dist/sw.js` ≥ 1.
- [ ] **Step 5: Commit** `feat(web): add push reminders to Cài đặt`

### Task 18: Docs: `docs/ops.md` — khóa VAPID và bật nhắc nhở trên iPhone

**Files:** Modify `docs/ops.md`.

**Interfaces:** Không có code. Mục mới viết bằng tiếng Việt, theo giọng của các mục sẵn có; mọi bước chủ dự án tự làm ghi rõ "Chủ dự án làm". Không chép giá trị khóa nào vào file.

- [ ] **Step 1: Thêm mục "## Thông báo đẩy (VAPID)"** sau mục "9router":
  - Tạo khóa một lần: `npx web-push generate-vapid-keys --json` (chạy ở thư mục bất kỳ, không trong repo); thêm `VAPID_PUBLIC_KEY=…` và `VAPID_PRIVATE_KEY=…` vào `~/.config/forge/forge.env` (Chủ dự án làm; Claude không đọc file này). Sao lưu file đó cùng khóa giải mã backup.
  - Khởi động lại API theo mục "Khởi động, dừng, xem log". Kiểm tra: trong app, Cài đặt hiện mục "Nhắc nhở" (không có khóa thì mục này ẩn và mọi thứ khác chạy bình thường).
  - Container ra được dịch vụ push của Apple: `docker run --rm node:22-slim node -e "fetch('https://web.push.apple.com/',{method:'POST'}).then(r=>console.log(r.status))"` in `403`.
  - Không đổi khóa tùy tiện: đổi khóa thì mọi đăng ký cũ hỏng (`403 VapidPkHashMismatch`, Forge xóa ở máy chủ và gỡ trên máy khi mở app); mở Forge › Cài đặt › Nhắc nhở › bấm “Bật nhắc nhở” lại.
  - Mac ngủ hay tắt thì không có nhắc; thức lại trong cửa sổ (cân 07:00–10:00, check-in thứ Hai 07:00–11:00, tập 60 phút trước giờ hay tập) thì gửi một lần, quá cửa sổ thì bỏ qua, không gửi dồn. Tối đa 2 nhắc mỗi ngày, không nhắc 21:00–06:00.
  - Kiểm tra nhanh: `docker compose --env-file ~/.config/forge/forge.env -p forge logs api | grep "forge tick"` không có lỗi lặp lại.
- [ ] **Step 2: Thêm mục "## Bật nhắc nhở trên iPhone"** (Chủ dự án làm, một lần):
  1. iPhone chạy iOS 16.4 trở lên (thông báo dạng declarative cần iOS 18.4+; máy cũ hơn dùng `push-sw.js`).
  2. Mở https://forge.tail165c5b.ts.net trong Safari › Chia sẻ › Thêm vào Màn hình chính.
  3. Mở Forge **từ biểu tượng** › Cài đặt › Nhắc nhở › "Bật nhắc nhở" › Cho phép.
  4. Bấm "Gửi thử", khóa máy: thông báo tiếng Việt hiện ra; bấm vào thì mở đúng Forge, không mở Safari. (Tùy chọn, trước bước 2: thử "Bật nhắc nhở" và "Gửi thử" từ Safari trên Mac ở địa chỉ Funnel, để loại lỗi máy chủ trước khi thử trên iPhone.)
  5. Đặt "Giờ hay tập" trong Cài đặt để nhắc tập đến đúng lúc.
  6. Tắt: nút "Tắt nhắc nhở" trong Forge, hoặc Cài đặt iPhone › Forge › Thông báo.
  7. Xóa app khỏi Màn hình chính rồi cài lại: lần gửi sau nhận 410, Forge xóa đăng ký cũ; mở app mới và bật lại.
  8. Không thấy thông báo: kiểm tra Tập trung (Focus) và Tóm tắt theo lịch của iOS; xem log `forge tick`; kiểm tra Mac đang thức.
- [ ] **Step 3: Kiểm tra** — `grep -n "^## Thông báo đẩy\|^## Bật nhắc nhở trên iPhone" docs/ops.md` thấy hai mục; `grep -cE "VAPID_PRIVATE_KEY=[A-Za-z0-9_-]{20,}" docs/ops.md` = 0.
- [ ] **Step 4: Commit** `docs(ops): explain VAPID keys and enabling reminders on the iPhone`

## Lỗi phát hiện khi làm (ghi thêm, không mở rộng phạm vi)

- Final review (AW-1): trần của `expectedOn` đếm số ngày tập trong khi `weekStreak` đếm số buổi xong, nên hai buổi một ngày cho ra "Tuần này đã đạt mục tiêu" cùng lúc với lời mời tập lại và push ngày tập. Sửa: trần đếm buổi (như spec §22 "tuần đạt `max(1, d − 1)` buổi"), nhịp đều vẫn đếm ngày (thay chữ "số ngày tập" ở mã giả mục "Không bỏ 2 lần liền" cho phần trần).
- Final review (ENG-2): giáo án bắt đầu giữa tuần bị đòi nhịp cả tuần tính từ thứ Hai (ngày đầu đã là ngày dự kiến). Sửa: tuần đó tính "thứ" từ ngày bắt đầu; đổi giáo án giữa tuần vì vậy hạ ngưỡng phần còn lại của tuần. Ghi ở spec §7.9 và §22.
- Final review (COV-1): 6 trong 102 thẻ chỉ có nguồn `forge()`, nên số thẻ có nguồn đã kiểm dưới mốc 100. Sửa: thêm 4 thẻ đã đối chiếu abstract PubMed (`edu.weigh.weekend` Orsama 2014, `edu.energy.how_learned` Sanghvi 2015, `edu.rir.autoreg_evidence` Hickmott 2022, `edu.reminder.prompts_work` Laranjo 2021); thư viện 106 thẻ, 100 thẻ có DOI/PMID; test đếm chỉ tính thẻ có nguồn không phải `forge()`. Graham & Cleather 2021 bỏ vì PubMed không có abstract.
- Final review (P4E2E-1): nút "Buổi ngắn 25 phút" cho buổi 40 phút ở Thân trên vì bước cắt dừng ở bài chính 3 hiệp. Sửa: thêm bước cắt bài phụ còn 1 hiệp rồi bỏ dần bài phụ từ cuối; test mọi slot và trình độ ở 25 phút.

## Việc mở cho người điều phối (không phải bước của task nào)

- Task 1 Step 0b đã xong (2026-10-29): chủ dự án trả lời "Bỏ Phần 5" (chép nguyên văn vào spec §22). "Điều chỉnh khối lượng tập hằng tuần theo dữ liệu" hoãn là [Claude 2026-10-29]; chủ dự án chưa trả lời riêng, nếu muốn làm thì thêm vào một phần sau.
- Nghiệm thu trên iPhone thật theo `docs/ops.md` sau khi chủ dự án thêm khóa VAPID; chưa có khóa thì Phần 4 vẫn chạy đủ, chỉ chưa có thông báo.
