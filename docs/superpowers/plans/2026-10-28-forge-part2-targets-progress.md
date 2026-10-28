# Forge Phần 2 — Mục tiêu và tiến độ: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Màn "Hôm nay" cho biết hôm nay nên ăn bao nhiêu calo và đạm (kèm béo, tinh bột, chất xơ) và vì sao, có ô cân buổi sáng. Đầu mỗi tuần app tự chỉnh chỉ tiêu calo theo xu hướng cân (tối đa ±150 kcal, có "Hoàn tác"). Màn "Tuần này" cho biết tuần này tập buổi nào, mỗi buổi bao lâu, mỗi nhóm cơ bao nhiêu set. Màn "Tiến độ" cho xu hướng cân kèm dải dự báo, BMI, tỉ lệ eo/chiều cao, xu hướng vòng eo và xu hướng e1RM kèm kỳ vọng tăng tiến. Bộ chỉnh tuần hỏi một chạm "ăn so với chỉ tiêu" và không trôi khi lượng ăn lệch chỉ tiêu; màn tập bắt buộc chọn RIR cho bài có tạ; khi giảm cân, giữ được sức không bị tính là chững.

**Architecture:** Mọi công thức là hàm thuần trong `packages/engine` (`energy.ts`, `weight.ts`, `checkin.ts`, `week.ts`, `progress.ts`), có test ghim số. Postgres thêm bốn bảng `weigh_ins`, `energy_targets`, `intake_reports` và `waist_logs` (cùng migration `0006`). Bộ chỉnh tuần chạy "lười": request đầu tiên từ thứ Hai 00:00 +07 tính đúng một dòng cho tuần đó. Đổi mục tiêu được phát hiện bằng cách so ảnh chụp mục tiêu lưu trên dòng chỉ tiêu mới nhất với hồ sơ, nên `PUT /api/profile` không đổi. API chỉ là keo dán: `/api/targets/today`, `/api/targets/undo`, `/api/weigh-ins`, `/api/intake`, `/api/waist`, `/api/week`, `/api/progress`. Web thêm thẻ chỉ tiêu trên Hôm nay, hai màn `/tuan-nay` và `/tien-do`, nhật ký vòng eo trên Tiến độ. Tất cả cần mạng. Hai sửa nằm ngoài phần ăn: màn tập bắt buộc chọn RIR cho bài có tạ (Task 15), và luật chững không giảm tạ hay đổi bài khi đang giảm cân mà sức chỉ đi ngang (Task 16).

**Tech Stack:** Như Phần 1. Không thêm thư viện; biểu đồ là SVG inline.

**Spec:** `docs/superpowers/specs/2026-10-28-forge-design.md` (§7.2, §7.3, §7.6–7.8, §8.1, §8.2, §8.5, §8.7, §12, §14, §15), sau khi Task 1 sửa theo quyết định của chủ dự án ngày 2026-10-28 và 2026-10-29. Nghiên cứu: `docs/research/02-thuat-toan-dua-tren-bang-chung.md` §1.1–1.6, §2.1–2.2, §3.2–3.3, §4.4–4.6, §5.4, §5.8 và danh sách tài liệu tham khảo từ dòng 1009. Mọi con số, công thức và ca mẫu các task cần đều chép trong plan này (mục "Định nghĩa và hằng số"). Ngoài Task 1 Step 0 (chép hai ghi chú nghiên cứu của phiên lập plan vào `docs/research/raw/`), không task nào cần file ngoài repo. Các số mẫu W1–W12, V1–V5, E1–E4, T1–T8, P1–P4 đã được tính lại độc lập và khớp; đợt điều chỉnh 2026-10-29 tính lại T5, T7, P4 và W5 bằng script, và thêm D1–D5 (bộ chỉnh tuần khi lượng ăn lệch chỉ tiêu, cân có nhiễu, mép khoảng ±15%); ruling P4 thêm D6–D8 (người khó tăng cân có mức duy trì thật cao hơn công thức); luật hai tuần cùng chiều (Điều chỉnh mục 7) tính lại W1, D3, D4 và D6 bằng script.

**Yêu cầu của chủ dự án (2026-10-28), nguyên văn:** "làm đơn giản thôi, quan trọng là logic mỗi ngày phải ăn target bao nhiêu calo, bài tập gì tập bao lâu cho chuẩn khoa học và tuần này tập gì, kỳ vọng tăng tiến ra sao, check in cân nặng ra sao", rồi "Không ghi món. Làm Phần 2 theo đề xuất: chỉ tiêu calo/đạm, check-in cân nặng, check-in tuần tự chỉnh calo theo xu hướng cân, màn Tuần này, kỳ vọng tăng tiến."

**Thứ tự thẩm quyền khi tài liệu mâu thuẫn:** đề xuất đã được chủ dự án duyệt (gọi tắt "brief") > spec > nghiên cứu.

**Yêu cầu trước:** Phần 1 và media-motivation đã merge (`main` = `a6e50da`). Trước Task 1, đồng bộ nhánh worktree với `main` (merge hoặc rebase lên `a6e50da`), để có `c62f537` (timeout 20 s cho các project test chạy PGlite).

## Điều chỉnh

**2026-10-29: quyết định của chủ dự án và đợt soát độ phủ nghiên cứu.** Plan đã qua review và soát nhất quán (`b324983`). Các mục dưới đây sửa thẳng vào task sở hữu; Task 15 và 16 là task mới ở cuối, số task cũ giữ nguyên. Quyết định của chủ dự án ngày 2026-10-29 có thẩm quyền ngang brief. Các số trước đây "chờ chủ dự án xác nhận" nay theo spec, vì spec là văn bản ràng buộc (ruling P3).

1. **RIR bắt buộc cho bài có tạ.** Chủ dự án: "Bắt buộc chọn RIR (1 chạm 0–5+) cho bài có tạ trước khi bấm Xong hiệp."
   - Thay hành vi của Phần 1: RIR tùy chọn (comment `RIR stays optional` trong `_app.tap.$sessionId.tsx`).
   - Bài tự trọng lượng và bật nhảy giữ nguyên. Engine vẫn xử lý thận trọng các log cũ thiếu RIR.
   - Task 1 (spec §7.3, §21), Task 15 (mới).
2. **Bộ chỉnh tuần không trôi khi lượng ăn lệch chỉ tiêu** (lỗ #2 của đợt soát: ăn đều 2700 kcal khi mức duy trì thật là 2500 thì chỉ tiêu tụt về sàn 1500 sau 8 tuần).
   - Thêm câu hỏi một chạm "Tuần qua bạn ăn so với chỉ tiêu thế nào?".
   - Mức duy trì học được nằm trong ±15% ước tính theo công thức.
   - Trần thâm hụt đo trên mức lớn hơn giữa mức duy trì đang dùng và ước tính theo công thức.
   - Năm mô phỏng ghim số D1–D5; W5 tính lại.
   - Task 1 (spec §7.7, §12, §14), Task 2, 3, 5, 7, 8, 10, 11, 12; Review Focus #5.
3. **Nhật ký vòng eo** (lỗ #3; quyết định số 4 của chủ dự án: theo dõi tiến độ bằng cân, eo và sức tạ). Thay cho "sửa một số eo trong Cài đặt":
   - mỗi ngày địa phương một số đo, có lời dặn cách đo, nhắc đo lại sau 14 ngày;
   - hỏi lại khi lệch quá 3 cm so với lần đo trong 35 ngày trước (chưa có lần đo nào thì so với số lúc đăng ký);
   - xu hướng eo trên Tiến độ; bảng nằm trong cùng migration `0006`.
   - Task 1 (spec §12, §14), Task 2, 4, 6b, 7, 8, 10, 13, 14.
4. **Giảm cân mà giữ được sức là thành công** (lỗ #4; spec §8.2 bước 1, research 02 §5.8).
   - Khi mục tiêu là "lose", e1RM đi ngang không kích hoạt giảm tạ 10% hay đổi bài.
   - Chỉ một lần giảm thật (cả 3 lần tập gần nhất thấp hơn trung vị các lần tập trước đó trong cửa sổ từ 5% trở lên) mới giảm tạ, và không bao giờ đổi bài.
   - Task 1 (spec §8.2), Task 16 (mới).
5. **Các số "chờ chủ dự án" theo spec** (ruling P3):
   - `palMax` 2,4 → 2,1; ăn dư tối đa 20% → 10%; đạm và béo giữ như spec §8.1;
   - T5, T7 và P4 tính lại;
   - vẫn là lựa chọn của Claude: "gầy", "thâm hụt nhẹ" 0,25%/tuần, đạm tối đa 0,8 g/kg khi có bệnh thận.
6. **Người khó tăng cân vượt được mép trên** (ruling P4, 2026-10-29). Chủ dự án muốn tăng cân, tăng cơ và đốt calo nhanh; mức duy trì thật của anh có thể cao hơn ước tính công thức quá 15%. Trước đây, người như vậy dù ăn đúng chỉ tiêu vẫn bị giữ ở mép trên và sụt cân (D7: −0,34%/tuần).
   - Mép dưới giữ nguyên: E không bao giờ dưới 0,85 lần ước tính; trần thâm hụt vẫn đo trên `max(E, ước tính)`.
   - Mép trên: E chỉ vượt 1,15 lần ước tính trong tuần người dùng trả lời "Gần đúng". Tuần không trả lời, hoặc trả lời "Ít hơn"/"Nhiều hơn", vẫn giữ như cũ (dừng ở mép kèm "Kiểm tra lại", hoặc `intake_off`). Mép của tuần không trả lời là mức lớn hơn giữa 1,15 lần ước tính và E của tuần "Gần đúng" gần nhất.
   - Trần ăn dư đo trên `min(E, max(ước tính, E của tuần "Gần đúng" gần nhất))`: mức duy trì đã được xác nhận thì trần là 1,1·E. Bước tối đa vẫn ±150 kcal/tuần.
   - Mô phỏng ghim số D6–D8, cộng D1 khi trả lời "Gần đúng" mỗi tuần (mép dưới vẫn giữ, các dòng y hệt D1); ruling P4 không đổi số ghim cũ nào (test Task 8 trả lời "Gần đúng" cho tuần 11-16 vẫn ra 2240 `adjusted`, vì đó là lần chỉnh đầu tiên, E còn trong khoảng). Mục 7 bên dưới đổi một số số ghim.
   - Task 1 (spec §7.7, §21), Task 2, 3, 5, 8, 12; Review Focus #6.
7. **Vùng chết 50 kcal không giữ mãi một độ lệch cùng chiều** (review `d2a4946`). Vùng chết của `on_track` giữ chỉ tiêu khi `|Tc − prev.T| < 50`; vì vậy D6 dừng ở 3530 và chỉ tăng +0,17–0,18%/tuần thay vì +0,25, và W1 dừng ở 2100 theo cùng cơ chế.
   - Luật mới: khi `Tc` nằm cùng một phía so với `prev.T` (cùng cao hơn hoặc cùng thấp hơn) hai lần đánh giá liền, bỏ qua vùng chết và chỉnh như thường. Bước tối đa ±150, `round10` và mọi giới hạn kẹp giữ nguyên.
   - Mỗi dòng `weekly` đã tính `Tc` lưu `inputs.side` ("up" | "down"), kể cả dòng `adjusted`. Phương án chỉ đếm khi dòng trước là `on_track` đã bị loại: ruling nói "hai lần đánh giá liền", không đòi dòng trước phải giữ chỉ tiêu.
   - Tính lại bằng script: D6 dừng ở 3560 vào 01-11 (+0,20%/tuần), và đạt +0,25%/tuần ở 3580 nếu chạy 20 tuần. W1 dừng ở 2080. D3 và D4 đổi phần đuôi. W5, D1, D2, D5, D7, D8, các test W2/W3 và W6–W11, D6 11-23 và màn đọc lại ngày 12-01 không đổi. Phần đuôi khi D6 ngừng trả lời giữ E ở 3374, thay vì 3375 như trước.
   - Sửa câu chữ: `energy.caps`, câu `recheck` và lời mời trả lời "Gần đúng" của Task 12 (gọi là "mép trên của ước tính", không gọi là mép an toàn); ghi chú rằng `confirmedKcal` không hết hạn.
   - Task 2, 5, 12; quyết định số 10 và 11.

Goal, Architecture và Spec ở đầu plan cập nhật theo các mục trên.

## Global Constraints

- Như Phần 1:
  - Node 22 type stripping: import có đuôi `.ts`, `import type`, không enum, namespace hay parameter property. Dùng pnpm, Biome, Vitest và TDD.
  - Câu chữ trong app bằng tiếng Việt, comment code bằng tiếng Anh.
  - Lọc test theo file bằng `pnpm --filter <pkg> test <tên>`, không chèn `--`.
  - File mới trong `packages/engine/src/` được thêm `export * from "./<file>.ts"` vào `index.ts` ngay trong task tạo ra nó; giữ `ENGINE_VERSION`.
  - Test có thân chỉ là comment `/* … */` là đặc tả. Người làm task phải viết đủ phần chuẩn bị và `expect` theo comment, và Step 2 phải thấy test đó đỏ.
- Engine thuần: không đọc đồng hồ, không dùng số ngẫu nhiên. Hàm nhận `now: Date` hoặc ngày địa phương dạng `"YYYY-MM-DD"`. Ngày và tuần tính theo `Asia/Ho_Chi_Minh` (+07, không có giờ mùa hè); tuần bắt đầu thứ Hai 00:00 +07.
- Ngoài phạm vi (brief):
  - không ghi món, không kho món, không gọi AI, không nhập Apple Health;
  - không check-in sáng (Phần 3), không thông báo đẩy (Phần 4);
  - không TDEE thích nghi theo lượng ăn (A4), không ước % mỡ;
  - không thêm dependency.

  Giữ nguyên spec §8.1: "Không cộng calo hoạt động của Apple vào chỉ tiêu ăn."
- Chỉ chạy khi có mạng (quyết định của chủ dự án). Chỉ tiêu, cân, check-in tuần, Tuần này và Tiến độ đều cần mạng; offline chỉ có màn tập và buổi tiếp theo đã lưu. Không đụng outbox, `syncOpSchema` hay Dexie.
- Câu chữ tích cực, không trách. Spec §8.7: "Không dùng màu đỏ kiểu 'vượt calo'. Màn hình nào nhiều số cũng có nút ẩn số." Không bao giờ hứa "X kg vào ngày Y" (research 02 §1.6).
- Định dạng số:
  - kg hiển thị 1 chữ số thập phân qua `formatNumberVi` (dấu phẩy thập phân);
  - kcal và gam là số nguyên, không có dấu phân cách nghìn ("2360 kcal").
- "Vì sao?" (spec §7.8):
  - con số nào người dùng thấy cũng có nút "Vì sao?" mở `WhySheet`. Ngoại lệ: số phút ước tính trên Tuần này (tính theo `SESSION_TIME` của Phần 1) không cần Vì sao riêng;
  - mỗi thẻ có 1–2 nguồn; nguồn nào cũng có DOI/PMID thật, hoặc là `forge("…")`.
  - `Reason.params` không âm và đã làm tròn trong engine hoặc API. Hướng tăng/giảm đi qua param chữ `direction` ("giảm" | "tăng").
- Giao diện: vùng bấm ≥ 44pt (`min-h-11`); mọi `<button>`/Konsta `Button` nằm trong `<form>` phải có `type`.
- API:
  - mỗi file route export `xRoutes(deps)`;
  - mỗi route mới gắn `requireUser(deps), requireNotBlocked(deps)` theo từng route, không dùng `.use("*")`;
  - đọc body qua `readBody`; giờ hiện tại lấy từ `deps.now()`;
  - mount trong `apps/api/src/app.ts` trước `serveWeb`;
  - thiếu hồ sơ trả 409 "Cần điền hồ sơ trước", như Phần 1.
- DB:
  - module schema mới được ghép vào `schema` trong `client.ts` và export ở `index.ts`;
  - `user_id` có `onDelete: "cascade"`; numeric dùng `mode: "number"`;
  - migration sinh bằng `pnpm --filter @forge/db db:generate --name part2_targets` (ra `0006_part2_targets`); commit file `.sql`, `meta/0006_snapshot.json` và entry trong journal.
- Web:
  - route mới là `_app.<slug>.tsx`, path không có dấu chấm; commit `routeTree.gen.ts` đã sinh lại;
  - tiêu đề màn hình dùng `<Navbar title={<h1>…</h1>} />`;
  - chữ "Tuần này" không được xuất hiện trong thẻ, link hay tờ "Vì sao?" nào mở từ màn Hôm nay, vì `media-motivation.test.tsx` kiểm `/Tuần này/` khi stats lỗi;
  - Hôm nay chỉ có đúng một link tên "Cài đặt".
- Commit dạng `type(scope): mô tả`, kèm trailer `Co-Authored-By: Claude Sonnet <noreply@anthropic.com>`. Trước mỗi commit chạy `pnpm check`, `pnpm typecheck` và test của các package vừa sửa.

## Định nghĩa và hằng số

Nhãn: [Brief] = chủ dự án đã duyệt; [Spec]; [Claude] = lựa chọn đổi được bằng một hằng số.

### Hằng số (`packages/engine/src/constants.ts`, Task 3)

```ts
export const ENERGY = {
  rho: 7700, // kcal per kg for gain and loss [Spec]
  palMin: 1.4,
  palMax: 2.1, // [Spec] §8.1 (ruling P3)
  palBase: { sedentary: 1.5, light: 1.65, moderate: 1.85, heavy: 2.1 },
  palPerTrainingHour: 0.025, // gym hours/week count as moderate activity
  floorKcal: { male: 1500, female: 1200 }, // [Spec]
  deficitShare: 0.25,
  deficitMaxKcal: 750,
  deficitGentleKcal: 500, // lean, or goal is not "lose" [Spec]
  mildRatePct: 0.25, // deficitCapMild => deficit <= 2.75 * W [Claude]
  surplusShare: 0.1, // [Spec] §8.1 "ăn dư 5–10%" (ruling P3)
  loseRateMaxPct: 1.0,
  loseRateLeanPct: 0.7,
  gainRateMaxPct: 0.5,
  gainRateAdvancedPct: 0.25,
  leanBmi: 23, // lean := BMI < 23 && WHtR < 0.47 [Claude]
  leanWhtr: 0.47,
  underweightBmi: 18.5,
} as const;
export const MACROS = {
  proteinGPerKg: { base: 1.6, deficit: 2.0, leanDeficit: 2.4, kidney: 0.8 },
  proteinPerMealGPerKg: 0.4,
  refBmi: 25, // BMI >= 30: protein from the weight at BMI 25
  fatShare: 0.27,
  fatMinGPerKg: 0.5,
  fiberPer1000Kcal: 14,
  fiberMinG: { male: 21, female: 18, maleFrom50: 20, femaleFrom50: 17 },
} as const;
export const WEIGHT = { minKg: 30, maxKg: 250, alpha: 0.1, outlierKg: 2.5, outlierShare: 0.03, rateDays: 14 } as const;
export const CHECKIN = {
  gain: 0.4, stepKcal: 150, deadBandKcal: 50, windowDays: 28, minSpanDays: 14,
  minLast7: 4, minPoints: 8, gapDays: 7, transitionDays: 7, largeChangeKcal: 300,
  maintenanceBand: 0.15, // learned maintenance stays within ±15 % of the formula estimate [Claude]; above it only in a week answered "Gần đúng" (ruling P4)
} as const;
export const WAIST = { minCm: 10, maxCm: 300, confirmCm: 3, confirmDays: 35, remindDays: 14 } as const; // [Claude] confirmDays covers the 2–4-week cadence the guidance asks for
export const WARNING = { fastLossPct: 1.5, fastLossLowBmiPct: 1.0, lowBmi: 20, atFloorEvaluations: 3, fastLossEvaluations: 2 } as const;
export const PROJECTION = { waterKg: 1.0, rateSdKgPerWeek: 0.16, weeks: [4, 8, 12] } as const;
export const E1RM_GAIN_PCT_4W = { novice: [2, 8], intermediate: [1, 4], advanced: [0, 1.5] } as const;
```

### Công thức chỉ tiêu

- **Tuổi:** năm theo giờ Việt Nam của `now` trừ `birthYear`.
- **RMR, Mifflin đầy đủ** (W kg, H cm, A tuổi): `9.99W + 6.25H − 4.92A + (nam ? 166 : 0) − 161`. Chỉ Mifflin đi vào chỉ tiêu.
- **Henry** (kết quả MJ × 239.006, H tính bằng mét), chỉ dùng làm dải:

  | Giới | A < 30 | 30 ≤ A < 60 | A ≥ 60 |
  |---|---|---|---|
  | Nam | `0.0600W + 1.31H + 0.473` | `0.0476W + 2.26H − 0.574` | `0.0478W + 2.26H − 1.070` |
  | Nữ | `0.0433W + 2.57H − 1.180` | `0.0342W + 2.10H − 0.0486` | `0.0356W + 1.76H + 0.0448` |

- **Ganpule**, chỉ dùng làm dải: `(0.0481W + 0.0234H_cm − 0.0138A − c) × 1000/4.186`, với c = 0.4235 (nam), 0.9708 (nữ).
- **PAL** = `clamp(palBase[jobActivity] + 0.025 × daysPerWeek × minutesPerSession / 60, 1.4, 2.1)`.
- **Mức duy trì ban đầu:** `E0 = Math.round(mifflin × PAL)`. Dải = `round10(min(ba phương trình) × PAL)` đến `round10(max × PAL)`, với `round10(x) = Math.round(x / 10) * 10`.
- **Cân W dùng để tính**, chọn theo thứ tự:
  1. xu hướng ở lần cân được nhận gần nhất;
  2. nếu chưa có xu hướng: lần cân được nhận gần nhất;
  3. nếu chưa cân lần nào: `profiles.weight_kg`.
- **Vòng eo dùng để tính** (gầy, WHtR): số đo mới nhất (theo ngày) trong `waist_logs`; chưa đo lần nào thì `profiles.waist_cm` (số lúc đăng ký). Cùng kiểu với cân nặng; Phần 2 không ghi vào `profiles.waist_cm`.
- **BMI và gầy:** `BMI = W / (H/100)²`. "Gầy" (lean) khi BMI < 23, có vòng eo và eo/chiều cao < 0,47.
- **Tốc độ hiệu lực r** (% cân nặng mỗi tuần, có dấu):
  - giảm cân: bằng 0 nếu BMI < 18,5 hoặc có `noCalorieDeficit`; ngược lại `−min(rate, gầy ? 0.7 : 1.0, deficitCapMild ? 0.25 : ∞)`;
  - tăng cân: `+min(rate, level === "advanced" ? 0.25 : 0.5)`;
  - thể trạng đẹp: 0.
- **Chênh mỗi ngày:** `b = 7700 × r × W / 100 / 7` kcal. ρ nhân với kg mỗi **ngày**: giảm 1%/tuần ở 70 kg cho −770, không phải −5390.
- **`maxDeficit(E)`:**
  - bằng 0 khi có `noCalorieDeficit`, hoặc khi giảm cân với BMI < 18,5;
  - ngược lại là `min(0.25E, 750, (gầy || goal !== "lose") ? 500 : ∞, deficitCapMild ? 2.75W : ∞)`.
- **Chuỗi kẹp `clampTarget(raw, { maintenanceKcal: E, prevKcal, exemptStep, ctx, priorKcal?, confirmedKcal? })`**, chạy đúng thứ tự (`confirmedKcal`, mặc định 0: E của dòng `weekly` gần nhất mà người dùng đã trả lời "Gần đúng", xem `confirmedKcal(records)` ở Task 5):
  1. (a) Nếu không được miễn và có `prevKcal`: kẹp vào `[prev − 150, prev + 150]`. Ghi nhãn `step`.
  2. (b) `T ≥ Eref − maxDeficit(Eref)`, với `Eref = max(E, priorKcal ?? maintenancePrior(ctx).kcal)`. Ghi nhãn `deficit`.
     - Trần thâm hụt đo trên mức lớn hơn giữa mức duy trì đang dùng và ước tính theo công thức.
     - Lý do: mức duy trì học được bị kéo xuống khi người dùng ăn nhiều hơn chỉ tiêu mà không báo. Nếu sau đó họ ăn đúng chỉ tiêu, thâm hụt so với ước tính công thức vẫn không vượt min(25%, 750 kcal).
     - Ước tính công thức tính ở cân lưu trên dòng chỉ tiêu (`inputs.weightKg`, như macro ở quyết định số 6), không ở cân của hôm nay. `targetsView` truyền `priorKcal` đó khi kẹp lại lúc đọc. Nếu không, xu hướng cân nhích 0,05 kg giữa tuần cũng đủ đẩy mức neo qua mốc làm tròn 10 kcal: 2100 thành 2110, và thay đổi của tuần cùng nút Hoàn tác biến mất. Gầy và sàng lọc vẫn lấy theo `ctx` hôm nay.
  3. (c) `T ≤ 1.1·Es`, với `Es = min(E, max(priorKcal ?? maintenancePrior(ctx).kcal, confirmedKcal))`. Ghi nhãn `surplus`. Đối xứng với (b): mức duy trì học được bị đẩy lên khi người dùng ăn ít hơn chỉ tiêu mà không báo; nếu sau đó họ ăn đúng chỉ tiêu, phần ăn dư so với ước tính công thức vẫn không vượt 10%. Ngoại lệ (ruling P4): phần E đã được xác nhận bằng câu trả lời "Gần đúng" được tin, nên với `confirmedKcal ≥ E` trần là 1,1·E.
  4. (d) `T ≥ sàn` (nam 1500, nữ 1200). Ghi nhãn `floor`. Sàn luôn thắng, kể cả (a) và (c).

  Trả về `lo = max(Eref − maxDeficit(Eref), sàn)`, `hi = 1.1·Es` và danh sách `bound` các bước đã thật sự đổi giá trị (theo thứ tự trên). `clampTarget` không làm tròn; nơi gọi làm tròn `round10` đúng một lần ở cuối, nên một giới hạn có thể lệch tối đa 5 kcal.
- **Macro** (`T` là chỉ tiêu đã làm tròn):
  - `refKg = BMI < 30 ? W : 25 × (H/100)²`;
  - g đạm mỗi kg: 0.8 nếu `noHighProtein`; ngược lại 2.4 nếu `r < 0` và gầy, 2.0 nếu `r < 0`, còn lại 1.6;
  - `P = round(g/kg × refKg)`;
  - `F = round(max(0.27T/9, 0.5W))`;
  - `C = max(0, round((T − 4P − 9F)/4))`;
  - chất xơ: mức tốt `round(14T/1000)`; mức tối thiểu 21 (nam < 50 tuổi), 18 (nữ < 50), 20 (nam ≥ 50), 17 (nữ ≥ 50);
  - đạm mỗi bữa `round(0.4 × refKg)`.
- **BMI hiển thị:** 1 chữ số thập phân, xếp loại theo chính số đã làm tròn: < 18,5 thiếu cân; < 23 bình thường; < 25 thừa cân; ≥ 25 béo phì (Bộ Y tế 2022). **WHtR** = eo/chiều cao, 2 chữ số thập phân, nên dưới 0,5.

### Xu hướng cân, số lệch và tốc độ hiển thị (Task 4)

```
accepted = weigh-ins with status ≠ "excluded", one per local day, sorted by day
weightTrend: if accepted.length < 3 → []
  trend = mean(first 3 kg); out = [{ day: accepted[2].day, kg: trend }]
  for each consecutive pair (p, q) from accepted[2] on:
    n = daysBetween(p.day, q.day)
    for j = 1..n: x = p.kg + (q.kg − p.kg)·j/n; trend += 0.1·(x − trend); out.push({ day: p.day + j, kg: trend })
  the series ends at the last accepted day ("giữ phẳng sau lần cân cuối")
outlierRef(w, day, fallback): before = accepted days < day
  → last weightTrend(before) point if any, else mean(before.kg) if any, else fallback (profile weight)
isOutlier(kg, ref) = |kg − ref| > max(2.5, 0.03·ref)
trendRate(series): D = last point; P = point at D − 14 days; null if P is missing
  kgPerWeek = (D.kg − P.kg)/2; pctPerWeek = 100·kgPerWeek/D.kg
```

- Số lệch được lưu `excluded`, trừ khi người dùng xác nhận (`confirmed`). Cờ đã lưu không bao giờ được tính lại.
- Mỗi ngày địa phương có đúng một lần cân. Cân lại trong ngày thì thay số cũ.

### Bộ chỉnh tuần chỉ theo xu hướng cân (Task 5)

**Mô hình.** Không có nhật ký ăn, nên lượng ăn được xấp xỉ bằng chỉ tiêu đã áp dụng hằng ngày. `E` là "mức duy trì theo cách bạn bám chỉ tiêu"; đây là chế độ dự phòng mà research 02 §1.4 gọi là "phương trình + huấn luyện chỉ theo xu hướng cân". Giả định "ăn bằng chỉ tiêu" sai khi người dùng ăn lệch mà không báo; ba chốt chặn là câu hỏi tự báo ăn (`intake_off`), khoảng ±15% quanh ước tính công thức (`recheck`) và trần thâm hụt đo trên `max(E, ước tính công thức)` (bước (b) của chuỗi kẹp). Mép trên của khoảng chỉ mở khi người dùng trả lời rõ "Gần đúng" (ruling P4); mép dưới và trần thâm hụt không bao giờ mở. `targetAt(records, d)` = `targetKcal` của dòng chưa hoàn tác mới nhất (theo thứ tự chèn) có `effectiveFrom ≤ d`.

```
evaluateWeek({ monday: m, records, weighIns, ctx, intake = {} })   // m = Monday "YYYY-MM-DD"; intake: answers keyed by the Monday of the week they describe;
                                                      // every inputs object also carries weightKg: ctx.weightKg
prev = last record with undone = false; lcd = prev.largeChangeDay
if ctx.limits.noCalorieDeficit:                   // freeze, research A9; never below the learned maintenance
  E = max(maintenancePrior(ctx).kcal, prev.E) → status "paused_screening", T = max(floor, round10(E)), largeChangeDay = m   // leaving the freeze recalibrates without pregnancy weigh-ins
hold "intake_off"      if intake[m − 7] is "less" or "more"   inputs { intake: intake[m − 7] }   // that week's trend never moves the target
start = max(m − 28, lcd + 7, w + 7 for every week w with intake[w] ∈ {"less", "more"} and w + 7 ≤ m)
                                                  // the 7 days after a large change, and every off-target week, are left out
pts = accepted weigh-ins with start ≤ day ≤ m − 1
for each consecutive pair (p, q) in pts: if q − p > 7 days → start = q.day   // a gap restarts the window
pts = pts with day ≥ start
hold "calibrating"     if start > m − 14                          inputs { readyFrom: mondayOnOrAfter(addDays(start, 14)) }   // start after the gap step; = lcd + 21 when start = lcd + 7
hold "few_weighins"    if accepted weigh-ins in [m − 7, m − 1] < 4 inputs { last7 }
hold "too_little_data" if pts.length < 8 or last − first + 1 < 14 inputs { points, spanDays }
  (a hold keeps T = prev.T and E = prev.E; checked in this order, "intake_off" first)
s    = huberSlope(pts as { t: daysBetween(start, day), y: kg })   // kg/day
Tbar = mean of targetAt(records, d) for d in [first.day, last.day − 1]  // intake on d moves weight d → d+1
Ehat = Tbar − 7700·s
E    = Math.round(prev.E + 0.4·(Ehat − prev.E))
P    = maintenancePrior(ctx).kcal; bandLow = Math.round(0.85·P)
confirmed = intake[m − 7] is "about"              // answered "Gần đúng"; an unanswered week is not confirmed (ruling P4)
Ev   = confirmedKcal(records)                      // E of the newest live weekly row with inputs.intake = "about", else 0
bandHigh = max(Math.round(1.15·P), Ev)             // never below the maintenance earlier answers vouched for
Ec   = min(confirmed ? ∞ : bandHigh, max(bandLow, E))   // the lower edge always holds; the upper one only without a "Gần đúng"
if confirmed: Ev = Ec
b    = balanceKcal(effectiveRate(ctx), ctx.weightKg)  // ctx.weightKg: the caller passes round2(trend at the last weigh-in before m)
{ kcal: Tc, lo, hi, bound } = clampTarget(Ec + b, { maintenanceKcal: Ec, prevKcal: prev.T, exemptStep: false, ctx, confirmedKcal: Ev })
side = Tc > prev.T ? "up" : Tc < prev.T ? "down" : none   // unrounded Tc against the target in force
persistent = side ≠ none and prev.kind = "weekly" and prev.inputs.side = side
                                                  // Tc on the same side of prev.T two evaluations running; holds, start,
                                                  // goal_change and Tc = prev.T carry no side, so they break the streak;
                                                  // prev is still the last live row, so after an Undo the streak comes from the row before it
if Ec ≠ E → "recheck", T = max(prev.T, round10(Tc))   // at the band edge the target never goes down; it may still rise
else if round10(Tc) = prev.T or (not persistent and |Tc − prev.T| < 50 and lo ≤ prev.T ≤ hi) → "on_track", T = prev.T
                                                  // (E still updates; never an "adjusted" row with from = to)
else → "adjusted", T = round10(Tc)                // Tc is already clamped: ±150 step, deficit, surplus, floor
the row stores maintenanceKcal = Ec; largeChangeDay = |T − prev.T| > 300 ? m : lcd
inputs = { windowStart: start, points, spanDays, slopeKgPerWeek: round3(7s), ratePct: round2(700s / ctx.weightKg),
           meanTargetKcal: round1(Tbar), estimateKcal: Math.round(Ehat), weightKg: ctx.weightKg, bound: bound.join(",") }
         + { side } when side ≠ none (on "adjusted", "on_track" and "recheck" rows alike; next week's persistent reads it)
         + { priorKcal: P, bandLow, bandHigh } on a "recheck" row (bandHigh: the edge actually used)
         + { intake: "about" } when confirmed (this is what confirmedKcal looks for)

huberSlope: weights 1 → weighted least squares (a, b); repeat ≤ 50 times:
  r = y − (a + b·t); s = max(0.3, 1.4826·median|r|); c = 1.345·s; w = |r| ≤ c ? 1 : c/|r|; refit
  stop when |Δb| < 1e-9; return b
```

**Dòng đầu tiên, đổi mục tiêu, Hoàn tác, tuần bị bỏ:**

- **`startRecord(ctx, today)`:** dùng khi user chưa có dòng nào. `E = E0`, `T = initialTarget(ctx).kcal` (tức `round10(clampTarget(E0 + b, { maintenanceKcal: E0, prevKcal: null, exemptStep: true, ctx }).kcal)`), `largeChangeDay = today`, `status = "calibrating"`, `inputs = { readyFrom: mondayOnOrAfter(addDays(today, 21)), weightKg }`; có `noCalorieDeficit` thì đóng băng như trên, với `E = E0` vì chưa có `prev`.
- **`goalChangeRecord(records, ctx, today)`:** dùng khi `goal` hoặc `ratePctPerWeek` của hồ sơ khác ảnh chụp trên dòng chưa hoàn tác mới nhất.
  - Giữ `E` của dòng đó; `T = round10(clampTarget(E + b mới, { maintenanceKcal: E, prevKcal: prev.T, exemptStep: true, ctx, confirmedKcal: confirmedKcal(records) }).kcal)`.
  - Có hiệu lực từ hôm nay, `largeChangeDay = today`, `status = "calibrating"`, `inputs = { readyFrom: mondayOnOrAfter(addDays(today, 21)), weightKg }`.
  - Hai lần đổi trong cùng một ngày gộp vào một dòng.
- **Hoàn tác:** chỉ được khi dòng `weekly` của tuần này có `status = "adjusted"`, là dòng mới nhất (tính cả dòng đã hoàn tác), và chỉ tiêu kẹp lại khi đọc vẫn bằng `targetKcal` của dòng đó (xem `targetsView`).
  - Hoàn tác chỉ đánh dấu `undone`; `targetAt` bỏ qua dòng đó, nên T và E của dòng trước tự quay lại.
  - Bấm Hoàn tác lần hai không có tác dụng gì.
  - Tuần sau, cùng dữ liệu đó sẽ đề xuất lại đúng thay đổi ấy (W10).
- **Tự báo lượng ăn** ("Tuần qua bạn ăn so với chỉ tiêu thế nào?": Ít hơn `less` / Gần đúng `about` / Nhiều hơn `more`):
  - Hỏi trong khối check-in của Tuần này, về tuần ngay trước tuần hiện tại (`m − 7`).
  - Chỉ hỏi khi tuần hiện tại đã có dòng `weekly` và trạng thái hiển thị không phải `paused_screening`.
  - Mỗi tuần được hỏi lưu một câu trả lời, đổi lại được. Không trả lời thì coi là `about` cho cửa sổ cân, và màn hình nói rõ như vậy. Riêng mép trên của khoảng ±15% chỉ mở khi có câu trả lời "Gần đúng" thật (ruling P4); khi mức duy trì dừng ở mép trên, màn hình mời người dùng trả lời.
  - Lưu xong, nếu dòng `weekly` của tuần này là dòng mới nhất (theo `id`) và chưa hoàn tác, API tính lại đúng dòng đó bằng `evaluateWeek` với các câu trả lời đã lưu rồi ghi đè tại chỗ (giữ `id`).
  - Ngược lại (đã Hoàn tác, hoặc đã đổi mục tiêu sau dòng đó) thì chỉ lưu câu trả lời. Câu trả lời vẫn loại tuần đó khỏi các cửa sổ sau.
- **Mỗi tuần một lần, không chỉnh bù:** mỗi tuần chỉ đánh giá khi chưa có dòng nào, kể cả dòng đã hoàn tác, mang `weekStart` của tuần đó. Tuần không mở app thì không có dòng, không chỉnh bù, và không bao giờ cộng dồn n × 150 (W11).
- **Kỷ nguyên:** một kỷ nguyên bắt đầu từ dòng `start` hoặc `goal_change` gần nhất. `hasEstimate` = có một dòng `weekly` chưa hoàn tác, nằm sau dòng đó, với status `adjusted` hoặc `on_track`. Dải dự báo chỉ hiện khi `hasEstimate`.
- **Cảnh báo** (thay cho "cảnh báo năng lượng thấp" của spec §8.1; chỉ để hiển thị):
  - `fast_loss`: hai dòng `weekly` có `inputs.ratePct` gần nhất đều < −1,5 (< −1,0 khi BMI < 20);
  - `at_floor`: ba dòng `weekly` gần nhất đều đúng bằng mức sàn;
  - `lean_cut`: đang giảm cân với BMI < 20.

### Dải dự báo (Task 6b)

```
r_plan = 100·7·(T − E)/(7700·W0)                 // %/week; the honest rate when a cap binds
c(t)   = W0·(1 + r_plan/100)^t ; goal "lose": c(t) = max(c(t), 18.5·(H/100)²)
h(t)   = 1.0 + 0.16·t                             // water/glycogen 1 kg + Hall & Chow 180 kcal/day SD ≈ 0.16 kg/week
band at t = 4, 8, 12 weeks only: { weeks, low: goal = lose ? max(c − h, 18.5·(H/100)²) : c − h, mid: c, high: c + h } rounded to 1 decimal
```

### Quyết định của Claude và chỗ lệch so với bảng công thức đã soát

1. **E0 không tính lại khi đổi buổi hoặc phút.**
   - Dòng `start` được tạo ở lần mở Hôm nay đầu tiên sau khi Phần 2 lên; `E0` tính một lần từ cân lúc đó.
   - Cài đặt chỉ sửa được số buổi và số phút. Hai trường này dời PAL tối đa ±0,1125, khoảng ±200 kcal ở RMR 1.750; bộ chỉnh tuần hấp thụ phần lệch sau khi hết hiệu chỉnh.
   - Đường nâng cấp: khi `hasEstimate` còn false mà PAL đổi, chạy lại nhánh đổi mục tiêu.
2. **Giới hạn an toàn (b)–(d) áp lại mỗi lần đọc**, khi có sàng lọc mới hoặc khi gầy đi, nên an toàn có hiệu lực ngay.
   - Dòng đã lưu vẫn giữ số của bộ chỉnh, và `Tbar` dùng số đã lưu.
   - Sai số tối đa là ΔT × số ngày bị ảnh hưởng / số ngày cửa sổ × 0,4, và chỉ xảy ra trong tuần sàng lọc đổi.
3. **"Giảm chấn 7 ngày sau thay đổi lớn"** của brief được làm thành "bỏ hẳn 7 ngày đó khỏi cửa sổ", vì dịch chuyển nước và glycogen là một bậc nhảy chứ không phải nhiễu.
4. **Bỏ bù trước của research A5**, vì không có lượng ăn thật. Không có cảnh báo chững riêng: bộ chỉnh tuần chính là phản ứng với chững.
5. **Cân và vòng eo** (sửa 2026-10-29):
   - Cân và vòng eo chỉ nhập cho hôm nay, không nhập bù ngày cũ; nhập lại trong ngày thì thay số cũ.
   - Vòng eo có nhật ký riêng (`waist_logs`), đo trên Tiến độ; Cài đặt không còn ô vòng eo.
   - Mọi chỗ dùng vòng eo đọc `latestWaist(logs, profiles.waist_cm)`, cùng kiểu `currentWeight(weighIns, profiles.weight_kg)`. Một nguồn duy nhất, không phải đồng bộ hai nơi; `profiles.waist_cm` chỉ còn là số lúc đăng ký.
   - Ngưỡng hỏi lại: lệch quá 3 cm so với lần đo trong 35 ngày trước (chưa có lần đo nào thì so với số lúc đăng ký; 35 ngày phủ nhịp đo 2–4 tuần mà lời dặn yêu cầu); chưa lưu cho tới khi người dùng xác nhận. Đây là heuristic của Claude (`WAIST.confirmCm`), chỉ để bắt lần đo sai chỗ, vì một số eo sai có thể lật cờ "gầy" (trần giảm 0,7 ↔ 1,0%/tuần, đạm 2,4 ↔ 2,0 g/kg).
   - Nhắc đo lại sau 14 ngày, vì research 02 §4.6 khuyên 2–4 tuần một lần.
6. **Macro dùng cân lưu trên dòng chỉ tiêu** (`inputs.weightKg`), để chỉ tiêu không nhảy theo từng lần cân trong tuần.
7. **e1RM trên Tiến độ** dùng `bestOf` (RIR bỏ trống tính như 0, bỏ hiệp 0 lần), không dùng `sessionE1rm` của luật chững (luật đó bỏ hiệp thiếu RIR).
8. **Tuần này:**
   - buổi `in_progress` không hiện;
   - số buổi dự kiến = `min(số buổi của mẫu − số buổi done trong tuần, số ngày còn lại của tuần tính cả hôm nay)`;
   - buổi dự kiến thứ hai trở đi coi như không có thể thao (`hoursSinceLastSport: null`).
9. **Tự báo lượng ăn hỏi sau khi bộ chỉnh đã chạy** (2026-10-29).
   - Bộ chỉnh chạy ở request đầu tiên từ thứ Hai, trước khi người dùng kịp trả lời; vì vậy câu hỏi nói về "tuần qua" và câu trả lời tính lại dòng của tuần này tại chỗ.
   - Tuần ăn lệch bị loại khỏi mọi cửa sổ sau (cửa sổ bắt đầu sau tuần đó), không chỉ khỏi tuần kế tiếp. Lý do: ăn lệch 7 ngày tạo một bậc cân nằm giữa cửa sổ; Huber không gỡ được bậc này, nên nó vẫn kéo độ dốc trong 3 tuần sau.
   - Giá phải trả: mỗi lần trả lời "Ít hơn"/"Nhiều hơn" thêm một tuần `calibrating` (D3).
10. **Khoảng ±15% cho mức duy trì học được.** Research 02 §1.1 ghi sai số cá nhân của phương trình khoảng ±10–15%.
    - Chạm mép thì E dừng ở mép, dòng có status `recheck` và màn hình hỏi "Kiểm tra lại".
    - Ở mép, chỉ tiêu không bao giờ giảm (giữ, theo brief). Chỉ tiêu vẫn có thể tăng nếu chuỗi kẹp đòi; lần tăng đó hiện như thay đổi của tuần nhưng không có Hoàn tác, vì hoàn tác sẽ trả lại thâm hụt lớn hơn (lệch có chủ ý so với spec §7.7 "kèm nút Hoàn tác").
    - Giữ cứng cả hai phía thì sai: người ăn đúng chỉ tiêu mà mức duy trì thật 3400 (công thức 2801) bị giữ ở 2510, thiếu 890 kcal so với mức duy trì thật, vượt trần 750.
    - Không có mép trên cũng sai: người tăng cân ăn 2400 kcal mà không báo bị đẩy chỉ tiêu 2720 → 3700 sau 14 tuần; có mép trên thì E dừng ở 1,15 lần ước tính, và trần ăn dư đo trên min(E, ước tính) giữ chỉ tiêu ≤ 1,1 lần ước tính (2810 với T5).
    - **Mép trên mở theo câu trả lời "Gần đúng"** (ruling P4). Tuần trả lời "Gần đúng" thì E học được không bị kẹp trên; mép dưới vẫn kẹp. Tuần không trả lời giữ mép trên ở `max(1,15·P, E của tuần "Gần đúng" gần nhất)`. Như vậy E không bị kéo về 1,15·P chỉ vì một tuần quên trả lời; nếu kéo về, khoảng sẽ đẩy E xuống, trái với ruling chỉ chặn trôi xuống ở mép dưới.
    - D6: người khó tăng cân (công thức 2900, mức thật 3400, mục tiêu +0,25%/tuần) ăn đúng chỉ tiêu và trả lời "Gần đúng": chỉ tiêu 3080 → 3380 (qua 3335 = 1,15·2900) ở 11-30 rồi 3470, 3510, 3530, 3550, 3560; E qua mép từ 12-14 và tới 3390; xu hướng cân từ −0,46 thành +0,20%/tuần ở 01-11 (3560, E + b ≈ 3564). Chạy tiếp 20 tuần thì dừng ở 3580 với E 3400, và xu hướng đạt +0,25%/tuần từ 03-01, đúng mục tiêu. Trước luật hai tuần cùng chiều (Điều chỉnh mục 7), D6 dừng ở 3530, thấp hơn E + b ≈ 3563 khoảng 33 kcal, nằm trong vùng chết 50 kcal của `on_track`, nên chỉ tăng +0,17–0,18%/tuần. Cùng người đó với luật trước ruling P4, hoặc khi để trống (D7), dừng ở 3170 kèm "Kiểm tra lại" và sụt 0,34%/tuần.
    - Giá phải trả: người ăn ít hơn chỉ tiêu mà vẫn trả lời "Gần đúng" lại bị đẩy lên. Với H ăn 2700 khi mức thật 2900, chỉ tiêu tăng khoảng 90 kcal mỗi tuần, 3080 → 4240 sau 14 tuần (mô phỏng, không ghim). Trả lời "Ít hơn" thì giữ nguyên (D8); để trống thì dừng ở mép trên 3170. Bước ±150 vẫn giới hạn tốc độ trôi; trần ăn dư 1,1·E không chặn được vì E cũng trôi.
11. **Trần thâm hụt đo trên `max(E, ước tính công thức)`** (2026-10-29).
    - Chỉ có khoảng ±15% thì chưa đủ an toàn. Mô phỏng người ăn nhiều hơn chỉ tiêu khi công thức đúng: chỉ tiêu đi xuống 1980 trong khoảng, ăn đúng 1980 là thâm hụt 821 kcal so với 2801, vượt 25%.
    - Có neo thì chỉ tiêu không bao giờ dưới `P − maxDeficit(P)` (với user A: 2801 − 700 = 2101; sai số làm tròn ≤ 5 kcal), dù E học được thấp tới đâu.
    - Giá phải trả: người ăn đúng chỉ tiêu mà mức duy trì thật thấp hơn `P − maxDeficit(P) + |b|` giảm chậm hơn mục tiêu. Với user A ở 0,5%/tuần là thấp hơn công thức trên ~9% (W5: dừng ở 2100–2110 thay vì 1760); ở 1%/tuần thì mọi người có mức duy trì thật dưới công thức đều bị ảnh hưởng (mức thật 0,955P ≈ 2675 chỉ được thâm hụt 574 thay vì 669). Mifflin ước tính cao hơn trung bình nhóm người Việt khoảng 3,5–5% (`docs/research/raw/part2-formulas.md`), nên đây là trường hợp thường gặp, không hiếm. Với W1–W4b (thấp hơn 10,7%), chỉ tiêu đi xuống 2080 rồi giữ (−0,48%/tuần ở 01-11), sát mức neo (khoảng 2074–2093 từ 12-07 tới 01-11, giảm dần theo cân; lệch tối đa 5 kcal do làm tròn). Không dòng nào của W1 mang nhãn `deficit`.
    - Người tăng cân có mức duy trì thật cao hơn công thức sẽ tăng chậm hơn mục tiêu (cùng kiểu W5) khi không trả lời, vì trần ăn dư ở bước (c) đo trên `min(E, ước tính công thức)`. Trả lời "Gần đúng" thì trần đo trên E (ruling P4, D6); kể cả tuần "Gần đúng" mà E còn trong khoảng, trần ăn dư cũng đo trên E (D6 11-23: 3230 thay vì 3180).
12. **Luật chững khi giảm cân** (Task 16): ngưỡng "giảm thật" là cả 3 lần tập gần nhất thấp hơn trung vị các lần tập trước đó trong cửa sổ từ 5% trở lên.
    - 5% lớn hơn sai số đo lại 1RM (Grgic 2020: trung vị 4,2%) và trùng mốc "hiệu suất giảm ≥ 5%" của research 02 §5.8.
    - So với mức cao nhất thì một người đi ngang với nhiễu 4% bị giảm tạ nhầm 11–19% mỗi lần xét (6–9 điểm); so với trung vị thì dưới 2%.
    - Đòi cả 3 lần, nên một buổi kém không đủ.
    - Không bao giờ đổi bài khi đang giảm cân: đổi bài làm mất chuỗi e1RM, mà chuỗi này chính là thước đo thành công của giai đoạn giảm cân.
    - Đếm bài chững cho giảm tải phản ứng giữ như Phần 1.
13. **RIR bắt buộc** (Task 15): chỉ khoá nút với `LoadKind` `external`; có dòng nhắc nối bằng `aria-describedby`, nên trình đọc màn hình nói lý do nút đang khoá.
14. **Final review (2026-10-29, sau khi gộp Task 1–16).** Sửa theo review toàn nhánh; chi tiết từng mục ở `.superpowers/sdd/2026-10-28-forge-part2-targets-progress/final-fix-report.md`.
    - **Người tăng cân bị trần ăn dư giữ mà không ai báo** (NUM-1, RB-1). Không trả lời thì trần ăn dư đo trên ước tính theo công thức (như trước), nhưng khi mục tiêu là tăng cân, E học được cao hơn ước tính và trần đó là thứ chặn Tc, thì dòng tuần được đánh dấu `inputs.capped = "surplus"`, chỉ tiêu không bao giờ bị hạ, và `TargetsView.surplusHeld` cho màn Tuần này mời trả lời "Gần đúng". Câu "Chưa trả lời thì…" nói rõ trần 10%; thẻ `checkin.intake` nói đúng luật này.
    - **Mốc ước tính cho người tăng cân** (NUM-2; **cần chốt**: luật mới của Claude, không thuộc ruling P1–P5, nằm gọn trong `gainAnchorKcal` nên bỏ được ở một chỗ; "không bao giờ hiện thấp hơn" của NUM-1 dựa vào nó): trần ăn dư và mép trên ±15% không thấp hơn ước tính theo công thức ở cân của dòng `start`/`goal_change` gần nhất (`gainAnchorKcal`). D7 đổi: 11-23 lên 3190 (thay vì 3180), không còn dòng 12-07 "adjusted" xuống 3170, mép trên giữ ở 3335 nên "Kiểm tra lại" bắt đầu từ 12-21 (thay vì 12-14). Mọi pin W, V, D khác không đổi.
    - **Sau Hoàn tác** (RC-1, AWC-1): `targetsView` báo status của chính dòng đã hoàn tác (`adjusted`), không mượn status "đang hiệu chỉnh" và `readyFrom` của tuần trước; không thêm lý do check-in nào. `hasEstimate` giữ định nghĩa của plan (chỉ dòng chưa hoàn tác), nên Tiến độ ẩn dự báo; câu "Chưa có dự báo" được viết lại cho đúng cả trường hợp này.
    - **Khoảng ba phương trình** (RB-7): `low` làm tròn xuống, `high` làm tròn lên tới 10 kcal (A: 2710–2810 thay vì 2720–2800, vì 2800 < 2801).
    - **Hồ sơ** (API-1, API-2): cân 30–250 kg như cân buổi sáng, chiều cao 100–250 cm, tuổi 14–130 theo đồng hồ máy chủ.
    - **Chữ trên màn**: tiêu đề màn `/tuan-nay` là "Kế hoạch tuần" cho khớp link trên Hôm nay (Hôm nay không được có chữ "Tuần này", mục test ở trên); "Ít hơn" nói "tăng cơ" khi mục tiêu là tăng cân (UX-4); Tuần này liệt kê bài chính đang chững và mức duy trì học được (spec §7.7, RC-3).

**Đã chốt (ruling P3 và P4, 2026-10-29)** (Task 1 ghi vào spec §21). Các số trước đây chờ chủ dự án nay theo spec, cộng một quyết định của chủ dự án về mép trên:

- `palMax` 2,1 (spec §8.1). Chỉ người "Lao động nặng" bị ảnh hưởng: T7 giảm từ 4220 xuống 3900 kcal.
- (Ruling P4) Khoảng ±15% chỉ chặn trôi xuống: mép dưới 0,85 lần ước tính và trần thâm hụt đo trên `max(E, ước tính)` luôn giữ; mép trên chỉ mở trong tuần trả lời "Gần đúng", và khi đó trần ăn dư đo trên E. Bước tối đa ±150 kcal/tuần giữ nguyên.
- `surplusShare` 0,1 (spec: "ăn dư 5–10%"). Người mới tăng 0,5%/tuần chạm trần 10% (T5: 2810 kcal thay vì 2880).
- Đạm theo spec §8.1: 1,6 / 2,0 / 2,4 g/kg (2,4 khi gầy và đang giảm cân). Thẻ ghi rõ mức này vượt khuyến nghị dài hạn tối đa 2 g/kg của Viện Dinh dưỡng.
- Béo 27% năng lượng (spec). Thẻ ghi rõ trần 25% của Viện Dinh dưỡng.

Vẫn là lựa chọn của Claude, mỗi mục đổi được bằng một hằng số:

- "Thâm hụt nhẹ" = giảm 0,25%/tuần, luôn áp khi dùng insulin hoặc sulfonylurea; nút "Bác sĩ đã đồng ý" của Phần 1 là xác nhận cho tập luyện, không gỡ giới hạn này.
- Bệnh thận: đạm tối đa 0,8 g/kg (KDIGO: giai đoạn 3–5 chưa lọc máu); người lọc máu cần 1,0–1,2 g/kg, và câu hỏi sàng lọc không tách hai nhóm này.
- "Gầy" := BMI < 23 và eo/chiều cao < 0,47, vì Phần 2 không có % mỡ.

## Review Focus

1. **Mốc thứ Hai 00:00 +07** (Chủ nhật 17:00Z), kể cả hai request đến cùng lúc: tạo đúng một dòng `weekly` cho tuần mới. Tuần không mở app thì không chỉnh bù. Test: Task 8 (mốc giờ và hai request song song), Task 5 (W11).
2. **Cân lúc 6:30 sáng giờ Việt Nam** (23:30Z hôm trước), rồi cân lại trong ngày: lưu đúng ngày địa phương, lần sau thay lần trước, xu hướng không đếm trùng. Test: Task 8.
3. **Người mới hoặc cân thưa** (0, 1, 2 lần cân, nghỉ cân 10 ngày):
   - chỉ tiêu tính từ cân trong hồ sơ;
   - xu hướng ghi "Cần 3 lần cân để có xu hướng.";
   - biểu đồ 0–1 điểm không vỡ, không có dải dự báo;
   - bộ chỉnh giữ nguyên kèm lý do rõ.

   Test: Task 4, Task 5 (W7, W8), Task 10, Task 13.
4. **Sàng lọc đổi giữa tuần** (mang thai, cho con bú), hoặc không có hay hỏng hàng sàng lọc: lần GET kế tiếp đã không còn thâm hụt, không đợi tới thứ Hai. Thiếu hàng hoặc `limits: []` thì coi như không giới hạn. Test: Task 8.
5. **Đổi mục tiêu hoặc tốc độ giữa tuần**, kể cả đổi hai lần trong một ngày: chỉ tiêu mới có hiệu lực ngay, không bị trần ±150; Hoàn tác của tuần bị khoá; 3 tuần sau mới chỉnh tiếp. Câu trả lời "Tuần qua bạn ăn so với chỉ tiêu thế nào?" đến sau Hoàn tác hoặc sau khi đổi mục tiêu: chỉ được lưu, không làm lại dòng đã hoàn tác, và đổi câu trả lời qua lại cho cùng một kết quả. Test: Task 8 (đổi mục tiêu, Hoàn tác, câu trả lời sau Hoàn tác, câu trả lời sau khi đổi mục tiêu), Task 5 (W9).
6. **Mép trên chỉ mở bằng "Gần đúng"** (ruling P4): mọi lời gọi `clampTarget` truyền `confirmedKcal(records)`, kể cả lần kẹp lại khi đọc; bỏ sót thì chỉ tiêu đã được xác nhận bị kéo về 1,1 lần ước tính và thay đổi của tuần biến mất. Mép dưới và trần thâm hụt không đổi. Test: Task 3 (kẹp ăn dư), Task 5 (D6–D8, view của D6), Task 12 (lời mời ở mép trên).

---

### Task 1: Docs: sửa spec và lộ trình theo quyết định "không ghi món"

**Files:**
- Modify: `docs/superpowers/specs/2026-10-28-forge-design.md`
- Modify: `docs/superpowers/plans/2026-10-28-forge-roadmap.md`
- Create: `docs/research/raw/part2-evidence.md`, `docs/research/raw/part2-formulas.md` (Step 0)

**Interfaces:** Không có code. Mỗi chỗ sửa trong spec đánh dấu **[Chủ dự án 2026-10-28]** (theo brief), **[Chủ dự án 2026-10-29]** (RIR bắt buộc; mép trên mở bằng "Gần đúng", ruling P4) hoặc **[Claude, Phần 2]**.

- [ ] **Step 0: Chép ghi chú nghiên cứu vào repo.** Chép `/private/tmp/claude-501/-Users-xuantai/e5f968c9-4906-4b7b-968a-2f119c6dcc3d/scratchpad/part2-facts-evidence.md` thành `docs/research/raw/part2-evidence.md`, và `part2-facts-formulas.md` cùng thư mục thành `docs/research/raw/part2-formulas.md`. Đây là thư mục tạm của phiên lập plan: thiếu file thì dừng và báo người điều phối, không viết lại từ trí nhớ. Kiểm tra: `part2-evidence.md` chứa DOI của TURICCHI, BHUTANI, THOMAS_2014, KRAEMER, GRGIC, LATELLA và BENITO trong bảng nguồn của Task 2 (`grep -c` mỗi DOI ≥ 1).
- [ ] **Step 1: Sửa spec**

  | Mục | Sửa thành |
  |---|---|
  | §1 | Đoạn 1: câu "đặt chỉ tiêu ăn và giúp ghi món Việt thật nhanh" → "đặt chỉ tiêu calo và đạm mỗi ngày". Đoạn 2: sau "đọc món ăn từ chữ hoặc ảnh" thêm "(để sau, không làm trong v1)". |
  | §4 G3 | "Không ghi món trong v1: chỉ tiêu calo và đạm mỗi ngày, cân buổi sáng, check-in tuần tự chỉnh calo theo xu hướng cân." |
  | §6 mục 12 | "ghi món Việt thông minh" → "chỉ tiêu calo/đạm và cân buổi sáng (ghi món để sau, [Chủ dự án 2026-10-28])". |
  | §7.2 | "Thẻ ăn" → "Thẻ chỉ tiêu: calo và đạm hôm nay, béo/tinh bột/chất xơ, nút 'Cân hôm nay', 'Vì sao?', nút ẩn số." |
  | §7.3 | Sau "nhập số lần thực tế và 'còn mấy lần nữa' (RIR)" thêm: "Bài có tạ bắt buộc chọn RIR (một chạm 0–5+) trước khi bấm Xong hiệp; bài tự trọng lượng và bật nhảy thì không bắt buộc [Chủ dự án 2026-10-29]." |
  | §7.5, §8.4 | Thêm dòng đầu: "Để sau, không làm trong v1." |
  | §7.6 | Thêm: "Phần 2 làm riêng phần cân nặng: một lần cân cho mỗi ngày theo giờ Việt Nam, cân lại trong ngày thì thay số cũ." |
  | §7.7 | Tiêu đề "(tối Chủ nhật — [Claude])" → "(lần mở app đầu tiên từ thứ Hai — [Claude, Phần 2])". Bỏ "calo trung bình và mức tuân thủ". "TDEE ước tính" → "mức duy trì ước tính theo xu hướng cân". Thời điểm → "tính ở lần mở app đầu tiên từ thứ Hai 00:00 (+07), dùng cân tới hết Chủ nhật; tuần không mở app thì không chỉnh bù". Thêm: "Câu hỏi một chạm 'Tuần qua bạn ăn so với chỉ tiêu thế nào?' (Ít hơn / Gần đúng / Nhiều hơn; không trả lời thì coi là gần đúng). Ít hơn hoặc nhiều hơn thì giữ chỉ tiêu và không dùng cân của tuần đó để chỉnh. Mức duy trì học được nằm trong ±15% ước tính theo công thức; chạm mép thì không hạ chỉ tiêu và nhờ người dùng kiểm tra lại [Claude, Phần 2]. Mép dưới luôn giữ; mép trên chỉ được vượt trong tuần người dùng trả lời 'Gần đúng' (không trả lời thì vẫn dừng ở mép), và khi mức duy trì cao hơn ước tính đã được xác nhận như vậy thì trần ăn dư 10% đo trên chính mức duy trì đó [Chủ dự án 2026-10-29]. Khi mức duy trì học được chạm mép trên, lần nâng chỉ tiêu đó hiện như thay đổi của tuần nhưng không có nút Hoàn tác, vì hoàn tác sẽ trả lại thâm hụt lớn hơn [Claude, Phần 2]." |
  | §8.1 | Thay các gạch đầu dòng TDEE ban đầu, TDEE thích nghi, tốc độ, giới hạn, sàn bằng nội dung mục "Định nghĩa và hằng số" của plan này (giữ dòng "Không cộng calo hoạt động của Apple…"). |
  | §8.2 | Gạch "Chững": sau "→ deload" thêm "Khi mục tiêu là giảm cân, e1RM đi ngang là thành công: không giảm tạ, không đổi bài. Chỉ khi cả 3 lần tập gần nhất thấp hơn trung vị các lần tập trước đó ít nhất 5% thì giảm tạ 10%, và không đổi bài [Claude, Phần 2]." |
  | §8.5 | "Phát hiện chững cân… ghi ăn ≥ 80%…" → "Không có cảnh báo chững riêng: bộ chỉnh tuần là phản ứng với chững. Tuần đặc biệt (Tết, đám cưới): trả lời 'Nhiều hơn' (hoặc 'Ít hơn') ở câu hỏi 'Tuần qua bạn ăn so với chỉ tiêu thế nào?' thì Forge giữ chỉ tiêu và bỏ các lần cân của tuần đó khỏi mọi lần chỉnh sau. Không trả lời thì các lần cân đó vẫn nằm trong cửa sổ 28 ngày (Huber chỉ giảm ảnh hưởng của vài ngày lệch) [Claude, Phần 2]." |
  | §8.7 | "không thâm hụt quá mức nhẹ khi chưa có xác nhận của bác sĩ" → "không thâm hụt quá mức nhẹ (mức nhẹ = giảm tối đa 0,25% cân nặng mỗi tuần); giới hạn này luôn áp khi dùng insulin hoặc sulfonylurea; nút 'Bác sĩ đã đồng ý' của Phần 1 là xác nhận cho tập luyện, không gỡ giới hạn này". "không áp dụng mức đạm cao" → "đạm tối đa 0,8 g/kg (KDIGO 2024: bệnh thận mạn giai đoạn 3–5 chưa lọc máu); mức phù hợp, nhất là khi đang lọc máu, do bác sĩ quyết định". |
  | §9 | "Phần 2 làm bộ đánh giá cho việc tách món từ chữ." → "Bộ đánh giá tách món từ chữ làm cùng ghi món (để sau)." |
  | §11 | "Biểu đồ dùng Recharts" → "Biểu đồ vẽ bằng SVG inline, không thêm thư viện." |
  | §12 | Thêm: "`weigh_ins` (một dòng mỗi ngày địa phương), `energy_targets` (chỉ tiêu, mức duy trì, kết quả check-in tuần, Hoàn tác), `intake_reports` (tự báo ăn so với chỉ tiêu, một dòng mỗi tuần) và `waist_logs` (vòng eo, một số đo mỗi ngày địa phương). `profiles.waist_cm` chỉ còn là số lúc đăng ký; `body_measurements` (vòng cổ), `checkins_*`, `foods`, `food_logs*` để sau." |
  | §14 | Phần 2 → "Mục tiêu và tiến độ: chỉ tiêu calo/đạm (RMR, PAL, macro, sàn, giới hạn sàng lọc), cân buổi sáng và xu hướng, check-in tuần tự chỉnh calo theo xu hướng cân (kèm câu hỏi ăn so với chỉ tiêu), nhật ký vòng eo, màn Tuần này, màn Tiến độ; RIR bắt buộc cho bài có tạ; giảm cân mà giữ sức không tính là chững". Phần 4 bỏ "TDEE thích nghi, chỉnh calo, phát hiện chững" (đã làm ở Phần 2). |
  | §15 | "Ghi món ≥ 4 ngày/tuần, mỗi món dưới 20 giây" → "Cân ≥ 4 ngày/tuần". |
  | §19 | "Bộ đánh giá tách món làm ở phần 2; ghi món bằng ảnh ở chế độ thử nghiệm" → "Bộ đánh giá tách món làm cùng ghi món (để sau); ghi món bằng ảnh ở chế độ thử nghiệm (để sau)". "Kho khoảng 200 món" → "Kho khoảng 200 món (để sau)". Trong gạch "Nhắc check-in lúc 7:00…", chỉ sửa câu thứ hai: "Check-in tuần vào tối Chủ nhật." → "Check-in tuần tính ở lần mở app đầu tiên từ thứ Hai 00:00 (+07)." |
  | §21 (mới) | "## 21. Quyết định Phần 2 (2026-10-28, 2026-10-29)": trích nguyên văn hai câu của chủ dự án ở đầu plan này và câu RIR bắt buộc ngày 2026-10-29 (mục "Điều chỉnh"), thứ tự thẩm quyền, danh sách "Đã chốt (ruling P3 và P4)" và các lựa chọn của Claude còn đổi được bằng một hằng số. |

- [ ] **Step 2: Sửa lộ trình**
  - Hàng 2 thành `| 2 — Mục tiêu và tiến độ | Chỉ tiêu calo/đạm mỗi ngày, cân buổi sáng, check-in tuần tự chỉnh calo theo xu hướng cân, nhật ký vòng eo, màn Tuần này, màn Tiến độ, RIR bắt buộc cho bài có tạ | \`2026-10-28-forge-part2-targets-progress.md\` |`.
  - Hàng 4: "Check-in tuần (TDEE thích nghi, chỉnh calo, phát hiện chững, nhận xét AI)" → "Check-in tuần (nhận xét AI)".
  - Danh sách "Phần 2 — Ăn uống" thay bằng 5 việc của brief, cộng một dòng "Để sau (chưa gán phần): ghi món, kho ~200 món, ảnh và mã vạch, màn đồng ý AI cho ghi món, bộ đánh giá tách món, % mỡ dạng khoảng (Navy + RFM), chạy thử model cho ảnh món".
  - Phần 4 mục 1 thành "Đã làm ở Phần 2 (chỉnh theo xu hướng cân, không cần ghi ăn)".
  - Phần 4 mục 2 thành "Điều chỉnh khối lượng tập hằng tuần."
- [ ] **Step 3: Kiểm tra** — `git status --short` chỉ có 4 file `.md` (2 sửa, 2 mới); đọc lại §8.1, §14 và §21 cho khớp bảng hằng số.
- [ ] **Step 4: Commit** `docs(spec): replace food logging with daily targets and weight-trend check-in`

### Task 2: Content và engine: rule id mới, thẻ "Vì sao?", cách hiện param

**Files:**
- Modify: `packages/engine/src/domain.ts`: thêm 18 id vào cuối `ALL_RULE_IDS`.
- Modify: `packages/content/src/evidence.ts`:
  - thêm nguồn mới và 18 thẻ;
  - sửa comment đầu file: nguồn mới lấy từ danh sách tham khảo research 02 và từ `docs/research/raw/part2-evidence.md` (đối chiếu Crossref/PubMed ngày 2026-10-28).
- Modify: `packages/content/src/explain.ts`: thêm `LEVEL_VI`, và nhánh `show()` cho `level` và `readyFrom`.
- Test: `packages/content/test/evidence.test.ts`

**Interfaces:**
- **Produces, id mới:** `energy.maintenance`, `energy.rate`, `energy.caps`, `protein.target`, `macros.split`, `safety.limits`, `weight.trend`, `checkin.calibrating`, `checkin.weekly_adjust`, `checkin.intake`, `checkin.recheck`, `progress.weight_band`, `progress.strength_range`, `progress.e1rm_trend`, `progress.lean_gain_range`, `progress.cut_expectation`, `body.measures`, `body.waist`.
- **Produces:** `LEVEL_VI: Record<Level, string>`:

  | Level | Nhãn |
  |---|---|
  | `novice` | "mới tập (dưới 1 năm)" |
  | `intermediate` | "đã tập đều 1–3 năm" |
  | `advanced` | "tập trên 3 năm" |

- **Nhánh `show()` mới:**
  - `show("level", v)` trả `LEVEL_VI[v]`; giá trị lạ trả `undefined`, nên câu chứa nó bị bỏ.
  - `show("readyFrom", "2026-11-23")` trả `"23/11"`; giá trị không khớp `^\d{4}-\d{2}-\d{2}$` trả `undefined`.
- **Hợp đồng param:** cột Params dưới đây là hợp đồng. Task 5, 8 và 10 tạo đúng các tên này, đã làm tròn, không âm.

**Nguồn mới** (citation · DOI · PMID · strength):

| Hằng | citation | DOI | PMID | strength |
|---|---|---|---|---|
| MIFFLIN | Mifflin MD et al. 1990, Am J Clin Nutr | 10.1093/ajcn/51.2.241 | — | strong |
| NNR_2023 | Cloetens L, Ellegård L 2023, Food Nutr Res (NNR 2023) | 10.29219/fnr.v67.10233 | — | moderate |
| HELMS_2014 | Helms ER et al. 2014, J Int Soc Sports Nutr | 10.1186/1550-2783-11-20 | — | moderate |
| JENSEN_2014 | Jensen MD et al. 2014, Circulation (AHA/ACC/TOS 2013) | 10.1161/01.cir.0000437739.71477.ee | — | strong |
| MORTON_2018 | Morton RW et al. 2018, Br J Sports Med | 10.1136/bjsports-2017-097608 | — | strong |
| LONGLAND_2016 | Longland TM et al. 2016, Am J Clin Nutr | 10.3945/ajcn.115.119339 | — | moderate |
| THOMAS_2016 | Thomas DT et al. 2016, Med Sci Sports Exerc (ACSM/AND/DC) | 10.1249/MSS.0000000000000852 | — | strong |
| KDIGO_2024 | KDIGO 2024 CKD guideline, Kidney Int | 10.1016/j.kint.2023.10.018 | — | strong |
| TURICCHI | Turicchi J et al. 2020, PLoS One | 10.1371/journal.pone.0232152 | 32353079 | moderate |
| BHUTANI | Bhutani S et al. 2017, Physiol Rep | 10.14814/phy2.13336 | 28676555 | weak |
| HALL_CHOW | Hall KD, Chow CC 2011, Am J Clin Nutr | 10.3945/ajcn.111.014399 | 21562087 | moderate |
| THOMAS_2014 | Thomas DM et al. 2014, Am J Clin Nutr | 10.3945/ajcn.113.079822 | 25080458 | weak |
| HALL_2011 | Hall KD et al. 2011, Lancet | 10.1016/S0140-6736(11)60812-X | 21872751 | moderate |
| KRAEMER | Kraemer WJ, Ratamess NA 2004, Med Sci Sports Exerc | 10.1249/01.MSS.0000121945.36635.61 | 15064596 | weak |
| GRGIC | Grgic J et al. 2020, Sports Med Open | 10.1186/s40798-020-00260-z | 32681399 | moderate |
| LATELLA | Latella C et al. 2020, J Strength Cond Res | 10.1519/JSC.0000000000003657 | 32865942 | weak |
| BENITO | Benito PJ et al. 2020, Int J Environ Res Public Health | 10.3390/ijerph17041285 | 32079265 | moderate |
| HELMS_2023 | Helms ER et al. 2023, Sports Med Open | 10.1186/s40798-023-00651-y | 37914977 | weak |
| MURPHY | Murphy C, Koehler K 2022, Scand J Med Sci Sports | 10.1111/sms.14075 | 34623696 | moderate |
| GARTHE_2011 | Garthe I et al. 2011, Int J Sport Nutr Exerc Metab | 10.1123/ijsnem.21.2.97 | 21558571 | moderate |
| TRAN_2026 | Tran et al. 2026, J ASEAN Fed Endocr Soc (QĐ 2892/QĐ-BYT) | 10.15605/jafes.041.02.5583 | — | moderate |
| SATTAR_2026 | Sattar et al. 2026, J Endocrinol Invest (khung WHtR của NICE) | 10.1007/s40618-026-02883-7 | — | moderate |

**Thẻ mới.** Mỗi thẻ có tối đa 2 nguồn. Câu có số liệu phải truy được về nguồn của chính thẻ đó; nếu không thì viết thành câu không có số, hoặc nằm trong chữ của `forge(…)`. Riêng khuyến nghị của Viện Dinh dưỡng (không có DOI) được nêu trong thân thẻ, ghi rõ "Viện Dinh dưỡng". Câu có `{param}` viết đúng như trong ngoặc kép. Mỗi thẻ có ít nhất một câu không có param, đúng với mọi người. Không câu nào chứa chữ "Tuần này" (thẻ mở được từ Hôm nay).

| ruleId | titleVi | sources | Params | Nội dung bắt buộc |
|---|---|---|---|---|
| `energy.maintenance` | Mức duy trì | MIFFLIN, NNR_2023 | `kcal, prior, rmr, pal, low, high` | RMR theo Mifflin-St Jeor nhân hệ số vận động (PAL). NNR 2023 cộng 0,025 vào PAL cho mỗi giờ vận động vừa mỗi tuần; Forge tính giờ tập tạ là vận động vừa và giữ PAL trong khoảng 1,4–2,1. NNR 2023: nhu cầu của từng người có thể lệch ít nhất 2 MJ, khoảng 480 kcal mỗi ngày. "RMR của bạn khoảng {rmr} kcal, PAL {pal}, nên ước tính ban đầu là {prior} kcal." "Ba phương trình Mifflin, Henry và Ganpule cho khoảng {low}–{high} kcal." "Mức duy trì Forge đang dùng là {kcal} kcal." Công thức chỉ đúng trung bình nên Forge chỉnh lại theo xu hướng cân mỗi tuần. Không cộng calo hoạt động của đồng hồ hay Apple. |
| `energy.rate` | Tốc độ thay đổi cân | HELMS_2014, `forge("giảm tối đa 1% cân nặng/tuần, 0,7% khi gầy; tăng tối đa 0,5%/tuần, 0,25% khi tập trên 3 năm; 7.700 kcal mỗi kg")` | `direction, ratePct, kgPerWeek, balance` | Helms 2014: giảm 0,5–1% cân nặng mỗi tuần giúp người tập tạ giữ cơ. "Mục tiêu của bạn là {direction} khoảng {ratePct}% cân nặng mỗi tuần, tức khoảng {kgPerWeek} kg." "Tốc độ này cần chênh khoảng {balance} kcal mỗi ngày so với mức duy trì." "Với mục tiêu thể trạng đẹp, chỉ tiêu bằng mức duy trì." |
| `energy.caps` | Giới hạn an toàn | JENSEN_2014, `forge("thâm hụt tối đa min(25% mức duy trì; 750 kcal), đo trên mức lớn hơn giữa mức duy trì đang dùng và ước tính theo công thức; 500 kcal khi gầy hoặc không giảm cân; ăn dư tối đa 10%, đo trên mức nhỏ hơn giữa mức duy trì đang dùng và ước tính theo công thức, trừ phần mức duy trì đã được xác nhận bằng câu trả lời 'Gần đúng'; khi tăng cân, ước tính đó không thấp hơn ước tính ở cân lúc bắt đầu mục tiêu; sàn 1.500 kcal (nam), 1.200 kcal (nữ); nhắc khi giảm nhanh hơn 1,5%/tuần (1,0%/tuần khi BMI dưới 20) hai tuần liền, ở mức sàn quá 2 tuần, hoặc BMI dưới 20 mà vẫn giảm cân; BMI dưới 18,5 thì không đặt thâm hụt")` | `floor, gap` | Hướng dẫn AHA/ACC/TOS 2013 kê 1.200–1.500 kcal (nữ) và 1.500–1.800 kcal (nam) cho người thừa cân đang giảm cân; Forge lấy đầu dưới làm sàn. "Sàn của bạn là {floor} kcal." "Sau các giới hạn an toàn, chỉ tiêu hôm nay chênh {gap} kcal so với mức duy trì." Sàn luôn thắng mọi giới hạn khác. Khi mức duy trì Forge học được thấp hơn ước tính theo công thức, trần thâm hụt vẫn tính theo ước tính theo công thức, để khi bạn ăn đúng chỉ tiêu thì thâm hụt không vượt trần. Khi mức duy trì học được cao hơn ước tính, phần ăn dư cũng tính theo ước tính, trừ khi bạn đã xác nhận mức đó bằng câu trả lời "Gần đúng": khi đó phần ăn dư tính theo chính mức duy trì đó. Khi tăng cân, ước tính dùng cho trần ăn dư không thấp hơn ước tính ở cân lúc bắt đầu mục tiêu, nên sụt cân không kéo trần xuống. Forge nhắc bạn khi cân giảm nhanh hơn 1,5% mỗi tuần (1,0% khi BMI dưới 20) hai tuần liền, … (final review, Điều chỉnh mục 14; xem `packages/content/src/evidence.ts`) |
| `protein.target` | Đạm mỗi ngày | MORTON_2018, LONGLAND_2016 | `gPerKg, grams, perMeal` | Morton 2018: lợi ích của đạm với cơ khi tập tạ chững lại ở khoảng 1,6 g/kg. Longland 2016: khi thâm hụt nhiều, 2,4 g/kg giữ và tăng khối nạc tốt hơn 1,2 g/kg. Mức của Forge: 1,6 khi ăn duy trì hoặc dư; 2,0 khi thâm hụt; 2,4 khi gầy và đang giảm cân (mức này vượt khuyến nghị dài hạn tối đa 2 g/kg của Viện Dinh dưỡng). Khi có bệnh thận, mức đạm Forge đưa ra là mức tối đa, không phải mức bắt buộc. "Hôm nay bạn cần khoảng {grams} g đạm ({gPerKg} g/kg)." "Chia ít nhất 3–4 bữa, mỗi bữa khoảng {perMeal} g." |
| `macros.split` | Béo, tinh bột, chất xơ | THOMAS_2016, `forge("béo 27% năng lượng, tối thiểu 0,5 g/kg; tinh bột là phần còn lại; chất xơ 14 g mỗi 1.000 kcal, tối thiểu 21 g (nam), 18 g (nữ), 20/17 g từ 50 tuổi")` | `fat, carb, fiber, fiberMin` | Thomas 2016 (ACSM/AND/DC): tinh bột là nhiên liệu chính cho buổi tập; chất béo theo khuyến nghị sức khỏe chung (câu không có số). Viện Dinh dưỡng khuyên tinh bột chiếm 50–65% năng lượng; khi ăn nhiều đạm để giảm cân thì phần này thường thấp hơn. Mức béo 27% của Forge cao hơn trần 25% năng lượng mà Viện Dinh dưỡng khuyên. "Hôm nay: béo {fat} g, tinh bột {carb} g, chất xơ ít nhất {fiberMin} g, tốt nhất {fiber} g." |
| `safety.limits` | Giới hạn theo sức khỏe | KDIGO_2024, `forge("mang thai hoặc cho con bú: không thâm hụt; insulin/sulfonylurea: giảm tối đa 0,25%/tuần; bệnh thận: đạm tối đa 0,8 g/kg")` | — | KDIGO 2024: người lớn bệnh thận mạn giai đoạn 3–5 chưa lọc máu nên giữ khoảng 0,8 g đạm mỗi kg. Nếu đang lọc máu, hãy theo mức đạm bác sĩ dặn. Liệt kê ba quy tắc sàng lọc. Xác nhận 'Bác sĩ đã đồng ý' lúc sàng lọc chỉ dành cho tập luyện, không gỡ giới hạn khi dùng insulin hoặc sulfonylurea. Mức phù hợp do bác sĩ quyết định. Forge hỗ trợ tập luyện và dinh dưỡng, không thay tư vấn y tế. |
| `weight.trend` | Cân nặng xu hướng | TURICCHI, `forge("làm mượt EMA α = 0,1 từ lần cân thứ 3; tốc độ theo độ dốc 14 ngày; hỏi lại số lệch quá max(2,5 kg; 3%)")` | `trendKg, direction, rateKg` | Turicchi 2020: cân dao động khoảng 0,35% trong tuần, tăng cuối tuần và giảm vào ngày thường. "Cân xu hướng của bạn là {trendKg} kg." "Hai tuần qua bạn {direction} khoảng {rateKg} kg mỗi tuần." Cách cân: buổi sáng, sau khi đi vệ sinh, trước khi ăn, ít nhất 4 ngày mỗi tuần. |
| `checkin.calibrating` | Đang hiệu chỉnh | BHUTANI, `forge("chờ đủ 14 ngày cân, ≥ 4 lần cân trong 7 ngày gần nhất và ≥ 8 lần trong cửa sổ; bỏ 7 ngày sau khi chỉ tiêu đổi lớn; khoảng trống > 7 ngày thì bắt đầu lại")` | `readyFrom, last7, points, spanDays` | Bhutani 2017: khi ăn uống ổn định, thay đổi cân sau 2 tuần có độ lệch chuẩn khoảng 1,2 kg, và phần lớn là nước và khối nạc. "Forge bắt đầu chỉnh sớm nhất từ thứ Hai {readyFrom}." "7 ngày qua có {last7} lần cân; Forge cần ít nhất 4." "Cửa sổ có {points} lần cân; Forge cần ít nhất 8." "Dữ liệu cân mới trải {spanDays} ngày; Forge cần ít nhất 14." Đổi mục tiêu thì Forge hiệu chỉnh lại từ đầu. |
| `checkin.weekly_adjust` | Chỉnh calo hằng tuần | HALL_CHOW, `forge("độ dốc Huber trên cân thô 14–28 ngày; hệ số 0,4; bước tối đa ±150 kcal/ngày mỗi tuần; bỏ qua thay đổi dưới 50 kcal, trừ khi lệch cùng chiều hai tuần liền")` | `from, to, kept, direction, observedKg, points, maintenance` | Hall & Chow 2011: muốn ước chênh lệch năng lượng với khoảng tin cậy 95% dưới 300 kcal/ngày thì phải cân hằng ngày hơn 28 ngày, nên Forge chỉnh từng bước nhỏ. "Từ thứ Hai, chỉ tiêu đổi từ {from} kcal thành {to} kcal." "Chỉ tiêu tính lại lệch dưới 50 kcal so với chỉ tiêu cũ nên Forge giữ {kept} kcal." "Qua {points} lần cân gần nhất, cân của bạn {direction} khoảng {observedKg} kg mỗi tuần; mức duy trì Forge ước tính là {maintenance} kcal." |
| `checkin.intake` | Ăn so với chỉ tiêu | THOMAS_2014, `forge("hỏi một chạm mỗi tuần; ăn ít hơn hoặc nhiều hơn chỉ tiêu thì giữ chỉ tiêu và không dùng các lần cân của tuần đó cho các lần chỉnh sau; không trả lời thì coi là gần đúng, trừ trần ăn dư (10% trên ước tính theo công thức, không theo mức duy trì học được) và mép trên (115% ước tính): vượt hai mức đó cần câu trả lời 'Gần đúng'; khi tăng cân mà chỉ tiêu dừng ở trần đó thì không hạ chỉ tiêu và mời trả lời")` | `intake` ("ít hơn" \| "nhiều hơn") | Forge không có nhật ký ăn, nên khi chỉnh calo Forge coi như bạn ăn gần đúng chỉ tiêu. Thomas 2014 (mô hình): cân thường chững sớm khi lượng ăn thực tế dao động quanh kế hoạch, kể cả khi đã theo khá sát (câu không có số). "Tuần qua bạn báo đã ăn {intake} chỉ tiêu." Khi ăn lệch chỉ tiêu, cân của tuần đó không cho biết mức duy trì thật, nên Forge giữ chỉ tiêu và không dùng các lần cân của tuần đó để chỉnh. Không trả lời thì Forge coi như gần đúng, trừ một việc: khi mức duy trì học được cao hơn ước tính theo công thức, Forge chỉ cho ăn dư tối đa 10% trên ước tính đó và không nâng mức duy trì quá 15% trên ước tính, cho tới khi bạn trả lời "Gần đúng". Khi bạn đang tăng cân mà chỉ tiêu dừng ở trần đó, Forge không hạ chỉ tiêu và mời bạn trả lời. (final review, Điều chỉnh mục 14) Trả lời thật giúp Forge chỉnh đúng hơn; không có câu trả lời nào là sai. |
| `checkin.recheck` | Kiểm tra lại | NNR_2023, `forge("mức duy trì học từ cân không dưới 85% ước tính theo công thức; không vượt 115% ước tính, hoặc mức bạn đã xác nhận bằng 'Gần đúng' nếu cao hơn, trừ tuần bạn trả lời 'Gần đúng'; chạm mép thì dừng ở mép, không hạ chỉ tiêu và nhờ kiểm tra lại")` | `prior, low, high, edge` | NNR 2023: nhu cầu của từng người có thể lệch ít nhất 2 MJ, khoảng 480 kcal mỗi ngày, so với công thức. Mức duy trì Forge học từ xu hướng cân chỉ đúng khi bạn ăn gần đúng chỉ tiêu và cân đều. "Ước tính theo công thức của bạn là {prior} kcal; hiện Forge giữ mức duy trì học được trong khoảng {low}–{high} kcal." "Mức duy trì học được đang dừng ở mép {edge} của khoảng này." Khi mức học được chạm mép khoảng này, Forge dừng ở mép đó, và chỉ tiêu không bị hạ thêm. Mép dưới luôn giữ, để thâm hụt không quá tay. Mép trên thì khác: tuần nào bạn trả lời "Gần đúng", Forge tin cân của bạn và để mức duy trì vượt mép trên. Lệch xa như vậy có thể do lượng ăn khác chỉ tiêu, do cân không đều, hoặc do cơ thể bạn khác công thức. Hãy kiểm tra lại: bạn có ăn gần đúng chỉ tiêu không, và có cân buổi sáng ít nhất 4 ngày mỗi tuần không? |
| `progress.weight_band` | Dự báo là một dải | HALL_2011, `forge("dải ±(1 kg + 0,16 kg mỗi tuần), chỉ tới 12 tuần")` | `weeks, low, high` | Hall 2011: cân phản ứng chậm với thay đổi năng lượng, khoảng 1 năm mới đi được nửa chặng tới mức ổn định mới. Forge không đưa con số vào một ngày cụ thể. "Theo chỉ tiêu hiện tại, sau {weeks} tuần cân xu hướng có thể nằm trong khoảng {low}–{high} kg." Đây là khoảng tham khảo, không phải lời hứa. |
| `progress.strength_range` | Sức mạnh tăng nhanh cỡ nào? | KRAEMER, `forge("dải e1RM mỗi 4 tuần: mới tập 2–8%, đã tập đều 1–3 năm 1–4%, trên 3 năm 0–1,5%")` | `level, range` | Kraemer & Ratamess 2004: sức mạnh tăng khoảng 40% ở người chưa tập, 16–20% ở người đã tập, 10% ở người tập lâu và 2% ở vận động viên ưu tú, trong các nghiên cứu dài từ 4 tuần tới 2 năm; ở các nghiên cứu 11–16 tuần, phần lớn mức tăng nằm trong 4–8 tuần đầu. Mức tăng khác nhau nhiều giữa người với người. "Với trình độ {level}, dải tham khảo của Forge là {range} mỗi 4 tuần nếu tập đều." |
| `progress.e1rm_trend` | Xu hướng e1RM | GRGIC, LATELLA | `exercise, e1rm` | e1RM là mức tạ tối đa ước tính cho 1 lần, tính từ tạ, số lần và RIR (RIR bỏ trống tính như 0). Grgic 2020: 1RM đo lại thường lệch khoảng 4%. Latella 2020: VĐV powerlifting chỉ tăng khoảng 1% mỗi tháng. Vì vậy nên nhìn xu hướng qua nhiều tuần. "e1RM gần nhất của bạn ở bài {exercise} là khoảng {e1rm} kg." |
| `progress.lean_gain_range` | Tăng cơ nhanh cỡ nào? | BENITO, HELMS_2023 | `rate` | App không đo được cơ. Benito 2020: các chương trình tập tạ dài trung bình khoảng 10 tuần làm khối cơ nam giới tăng trung bình khoảng 1,5 kg (1,3–1,8). Helms 2023: ở người đã tập, ăn dư nhiều hơn chủ yếu thêm mỡ. "Tốc độ tăng cân mục tiêu của bạn là {rate}% cân nặng mỗi tuần." Theo dõi cả vòng eo và e1RM. |
| `progress.cut_expectation` | Giảm cân mà vẫn giữ sức | MURPHY, GARTHE_2011 | `rate` | Murphy 2022: thâm hụt khoảng 500 kcal/ngày làm mất mức tăng khối nạc khi tập tạ, nhưng sức mạnh vẫn tăng tương đương. Garthe 2011: nhóm giảm khoảng 0,7%/tuần tăng khối nạc khoảng 2%, nhóm giảm khoảng 1%/tuần thì không. Giữ được mức tạ là kết quả tốt. "Tốc độ giảm mục tiêu của bạn là {rate}% cân nặng mỗi tuần." |
| `body.measures` | BMI và vòng eo | TRAN_2026, SATTAR_2026 | `bmi, whtr` | Ngưỡng BMI của Bộ Y tế 2022: dưới 18,5 thiếu cân, 18,5–22,9 bình thường, 23–24,9 thừa cân, từ 25 béo phì. NICE: tỉ lệ eo/chiều cao nên dưới 0,5. "BMI của bạn là {bmi}." "Tỉ lệ eo/chiều cao của bạn là {whtr}." Chỉ số chỉ để theo dõi, không chấm điểm ngoại hình. |
| `body.waist` | Đo vòng eo | `forge("đo 2–4 tuần một lần, so sánh qua ít nhất 8–12 tuần; hỏi lại khi lệch quá 3 cm so với lần đo trong 35 ngày trước (chưa có lần đo nào thì so với số lúc đăng ký)")` | `cm` | Cách đo: ở giữa xương sườn dưới cùng và mào chậu (xương hông), buổi sáng, sau khi thở ra bình thường; đo 2 lần rồi lấy trung bình. Luôn đo ở cùng một chỗ, vì đổi chỗ đo làm số đo lệch. Vòng eo đổi chậm, nên Forge nhắc đo lại sau vài tuần và chỉ so sánh qua nhiều tuần. Số đo lệch nhiều so với lần đo gần đây thì Forge hỏi lại trước khi lưu. "Vòng eo gần nhất của bạn là {cm} cm." Vòng eo dùng cho tỉ lệ eo/chiều cao, và cùng BMI quyết định Forge có coi bạn là người gầy khi giảm cân hay không. |

- [ ] **Step 1: Viết test lỗi** (thêm vào `evidence.test.ts`; các test sẵn có đã kiểm 1–2 nguồn và thân không param cho mọi id)

```ts
it("renders the Part 2 params in Vietnamese", () => {
  expect(explain({ ruleId: "checkin.calibrating", params: { readyFrom: "2026-11-23" } }).bodyVi).toContain("23/11");
  const s = explain({ ruleId: "progress.strength_range", params: { level: "novice", range: "2–8%" } }).bodyVi;
  expect(s).toContain("mới tập (dưới 1 năm)");
  expect(s).toContain("2–8%");
  expect(explain({ ruleId: "progress.strength_range", params: { level: "nope", range: "2–8%" } }).bodyVi).not.toContain("nope");
  expect(explain({ ruleId: "energy.maintenance", params: { kcal: 2801, pal: 1.6 } }).bodyVi).toContain("2801 kcal");
  expect(explain({ ruleId: "checkin.weekly_adjust", params: { from: 2360, to: 2240 } }).bodyVi).toContain("từ 2360 kcal thành 2240 kcal");
  expect(explain({ ruleId: "checkin.weekly_adjust", params: { kept: 2170 } }).bodyVi).not.toContain("thành");
  expect(explain({ ruleId: "weight.trend", params: { trendKg: 79.8 } }).bodyVi).toContain("79,8 kg");
  expect(explain({ ruleId: "checkin.intake", params: { intake: "nhiều hơn" } }).bodyVi).toContain("đã ăn nhiều hơn chỉ tiêu");
  expect(explain({ ruleId: "checkin.recheck", params: { prior: 2807, low: 2386, high: 3228, edge: "dưới" } }).bodyVi).toContain("2386–3228 kcal");
  expect(explain({ ruleId: "checkin.recheck", params: { prior: 2900, low: 2465, high: 3335, edge: "trên" } }).bodyVi).toContain("ở mép trên");
  expect(explain({ ruleId: "body.waist", params: { cm: 86.5 } }).bodyVi).toContain("86,5 cm");
});
it("cites a resolvable DOI or a Forge heuristic on every Part 2 card and never says 'Tuần này'", () => {
  /* for each of the 18 new ids: 1 ≤ sources.length ≤ 2; each source is heuristic or has doi matching /^10\.\d{4,9}\//;
     titleVi and bodyVi do not match /Tuần này/ */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/content test evidence` (`pnpm typecheck` cũng đỏ cho tới khi đủ 18 thẻ).
- [ ] **Step 3: Thêm id, nguồn, thẻ, `LEVEL_VI` và nhánh `show()`.** Trước khi thêm nguồn: tra 9 DOI của MIFFLIN, NNR_2023, JENSEN_2014, MORTON_2018, LONGLAND_2016, THOMAS_2016, KDIGO_2024, TRAN_2026, SATTAR_2026 qua https://api.crossref.org/works/<DOI> (tiêu đề, tác giả đầu, năm) và điền PMID khi PubMed có; nguồn nào không khớp thì bỏ khỏi thẻ (thẻ nào vì thế hết nguồn thì dừng và báo người điều phối).
- [ ] **Step 4: Chạy test thấy qua** — `pnpm --filter @forge/content test`, `pnpm --filter @forge/engine test`, `pnpm check`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat(content): add evidence cards for targets, weigh-ins and progress`

### Task 3: Engine: giờ địa phương và chỉ tiêu năng lượng

**Files:**
- Modify: `packages/engine/src/time.ts`, `packages/engine/src/constants.ts` (khối hằng số ở trên), `packages/engine/src/index.ts`
- Create: `packages/engine/src/energy.ts`
- Test: `packages/engine/test/time.test.ts`, `packages/engine/test/energy.test.ts`, `packages/engine/test/constants.test.ts`

**Interfaces:**
- **Consumes:** `Goal`, `Level` (domain.ts); `weekStartLocal`.
- **Produces (`time.ts`):**
  - `localDate(at: Date): string` dùng lại formatter `VN_DATE`;
  - `localMidnight(day: string): Date` = `new Date(\`${day}T00:00:00+07:00\`)`;
  - `addDays(day: string, n: number): string`;
  - `daysBetween(from: string, to: string): number`;
  - `mondayOnOrAfter(day: string): string`.
- **Produces (`energy.ts`), kiểu dữ liệu:**

```ts
export type Sex = "male" | "female";
export type JobActivity = "sedentary" | "light" | "moderate" | "heavy";
export interface NutritionLimits { noCalorieDeficit: boolean; deficitCapMild: boolean; noHighProtein: boolean }
export interface EnergyContext {
  sex: Sex; age: number; heightCm: number; weightKg: number; waistCm: number | null;
  jobActivity: JobActivity; daysPerWeek: number; minutesPerSession: number;
  goal: Goal; ratePctPerWeek: number; level: Level; limits: NutritionLimits;
}
export type ClampBound = "step" | "deficit" | "surplus" | "floor";
export type BmiBand = "under" | "normal" | "over" | "obese";
export interface Macros { proteinG: number; proteinGPerKg: number; proteinPerMealG: number; fatG: number; carbG: number; fiberG: number; fiberMinG: number }
```

- **Produces (`energy.ts`), hàm:**
  - `nutritionLimits(row: { limits?: unknown; answers?: unknown } | undefined): NutritionLimits`: `noCalorieDeficit`, `noHighProtein` lấy từ `limits` (`=== true`); `deficitCapMild = limits.deficitCapMild === true || answers.insulinOrSulfonylurea === true`, vì nút "Bác sĩ đã đồng ý" của Phần 1 chỉ xác nhận cho tập luyện; thiếu hàng, `[]` hay giá trị lạ đều cho `false` (chưa có hàng sàng lọc = không giới hạn).
  - `ageFrom(birthYear: number, now: Date): number`
  - `rmr(ctx): { mifflin: number; henry: number; ganpule: number }`
  - `pal(job: JobActivity, daysPerWeek: number, minutesPerSession: number): number`
  - `maintenancePrior(ctx): { kcal: number; low: number; high: number }`
  - `bmi(weightKg: number, heightCm: number): number`
  - `bmiBand(bmi: number): BmiBand`
  - `isLean(ctx): boolean`
  - `effectiveRate(ctx): number`
  - `balanceKcal(ratePct: number, weightKg: number): number` (không làm tròn)
  - `maxDeficit(ctx, maintenanceKcal: number): number`
  - `clampTarget(raw: number, x: { maintenanceKcal: number; prevKcal: number | null; exemptStep: boolean; ctx: EnergyContext; priorKcal?: number; confirmedKcal?: number }): { kcal: number; lo: number; hi: number; bound: ClampBound[] }`. Bước (b) đo trên `Eref = max(maintenanceKcal, priorKcal ?? maintenancePrior(ctx).kcal)`; bước (c) đo trên `Es = min(maintenanceKcal, max(priorKcal ?? maintenancePrior(ctx).kcal, confirmedKcal ?? 0))` (mục "Chuỗi kẹp").
  - `round10(x: number): number`
  - `initialTarget(ctx): { kcal: number; bound: ClampBound[] }`: `const c = clampTarget(E0 + b, { maintenanceKcal: E0, prevKcal: null, exemptStep: true, ctx }); return { kcal: round10(c.kcal), bound: c.bound }`.
  - `macroTargets(kcal: number, ctx: EnergyContext): Macros`

- [ ] **Step 1: Viết test lỗi**

```ts
// time.test.ts
it("converts instants to Vietnam local days and back", () => {
  expect(localDate(new Date("2026-10-25T16:59:59Z"))).toBe("2026-10-25");
  expect(localDate(new Date("2026-10-25T17:00:00Z"))).toBe("2026-10-26");
  expect(localMidnight("2026-10-26").toISOString()).toBe("2026-10-25T17:00:00.000Z");
  expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
  expect(addDays("2026-11-02", -28)).toBe("2026-10-05");
  expect(daysBetween("2026-11-09", "2026-11-22")).toBe(13);
  expect(mondayOnOrAfter("2026-11-23")).toBe("2026-11-23");
  expect(mondayOnOrAfter("2026-11-25")).toBe("2026-11-30");
});

// energy.test.ts
const NONE = { noCalorieDeficit: false, deficitCapMild: false, noHighProtein: false };
const A: EnergyContext = { sex: "male", age: 30, heightCm: 175, weightKg: 80, waistCm: 88, jobActivity: "sedentary",
  daysPerWeek: 4, minutesPerSession: 60, goal: "lose", ratePctPerWeek: 0.5, level: "intermediate", limits: NONE };
const C: EnergyContext = { ...A, sex: "female", age: 60, heightCm: 148, weightKg: 48, waistCm: 75, minutesPerSession: 45, ratePctPerWeek: 1 };
const D: EnergyContext = { ...A, heightCm: 170, weightKg: 70, waistCm: 85, jobActivity: "light", daysPerWeek: 5, ratePctPerWeek: 1 };
const B: EnergyContext = { ...A, sex: "female", age: 25, heightCm: 158, weightKg: 52, waistCm: 66, ratePctPerWeek: 1 };
const G: EnergyContext = { ...A, age: 22, heightCm: 172, weightKg: 60, waistCm: 72, daysPerWeek: 5, goal: "gain", ratePctPerWeek: 0.5, level: "novice" };

it.each([
  [A, 1750.35, 1718.21, 1697.44],
  [{ ...A, sex: "female", age: 25, heightCm: 158, weightKg: 52 }, 1222.98, 1226.63, 1166.41],
  [C, 948.32, 1041.68, 949.16],
  [{ ...A, heightCm: 170, weightKg: 70 }, 1619.2, 1577.44, 1554.59],
  [{ ...A, age: 29, heightCm: 168, weightKg: 62 }, 1531.7, 1528.16, 1454.78], // Henry 18–30 band
] as const)("RMR Mifflin/Henry/Ganpule %#", (ctx, mifflin, henry, ganpule) => {
  const r = rmr(ctx);
  expect(r.mifflin).toBeCloseTo(mifflin, 2); expect(r.henry).toBeCloseTo(henry, 2); expect(r.ganpule).toBeCloseTo(ganpule, 2);
});
it("maps the job and gym hours onto PAL within 1.4–2.1", () => {
  expect(pal("sedentary", 4, 60)).toBeCloseTo(1.6, 10); expect(pal("sedentary", 4, 45)).toBeCloseTo(1.575, 10);
  expect(pal("light", 5, 60)).toBeCloseTo(1.775, 10); expect(pal("moderate", 5, 90)).toBeCloseTo(2.0375, 10);
  expect(pal("heavy", 4, 45)).toBe(2.1); expect(pal("heavy", 5, 90)).toBe(2.1); // 2.175 and 2.2875 before the cap
  expect(maintenancePrior(A)).toEqual({ kcal: 2801, low: 2710, high: 2810 });
});
it.each([
  // id, ctx, E0, kcal, bound, macros [P, F, C, fiber, fiberMin]
  ["T1", A, 2801, 2360, [], [160, 71, 270, 33, 21]],
  ["T2", C, 1494, 1200, ["deficit", "floor"], [96, 36, 123, 17, 17]],
  ["T2b lean", { ...C, waistCm: 68 }, 1494, 1200, ["floor"], [115, 36, 104, 17, 17]],
  ["T3", D, 2874, 2160, ["deficit"], [140, 65, 254, 30, 21]],
  ["T3b mild", { ...D, limits: { ...NONE, deficitCapMild: true } }, 2874, 2680, [], [140, 80, 350, 38, 21]],
  ["T4 lean 1.0→0.7", B, 1957, 1560, [], [125, 47, 159, 22, 18]],
  ["T5 gain novice", G, 2553, 2810, ["surplus"], [96, 84, 418, 39, 21]], // +330 kcal would be 12.9 %; the 10 % cap gives 2808.3
  ["T5b gain advanced", { ...G, level: "advanced" }, 2553, 2720, [], [96, 82, 400, 38, 21]],
  ["T6 recomp", { ...A, goal: "recomp", ratePctPerWeek: 0 }, 2801, 2800, [], [128, 84, 383, 39, 21]],
  ["T7 heavy 5×90", { ...A, jobActivity: "heavy", daysPerWeek: 5, minutesPerSession: 90, goal: "gain", ratePctPerWeek: 0.25 }, 3676, 3900, [], null], // PAL 2.1
  ["T8 kidney", { ...A, limits: { ...NONE, noHighProtein: true } }, 2801, 2360, [], [64, 71, 366, 33, 21]],
] as const)("%s start target", (_, ctx, e0, kcal, bound, m) => {
  expect(maintenancePrior(ctx).kcal).toBe(e0);
  const t = initialTarget(ctx);
  expect(t.kcal).toBe(kcal); expect(t.bound).toEqual(bound);
  if (m) expect(macroTargets(t.kcal, ctx)).toMatchObject({ proteinG: m[0], fatG: m[1], carbG: m[2], fiberG: m[3], fiberMinG: m[4] });
});
it("converts %BW per week with kg per day, never kg per week", () => {
  expect(balanceKcal(-1, 70)).toBeCloseTo(-770, 6); expect(balanceKcal(-0.5, 80)).toBeCloseTo(-440, 6);
});
it("caps rates and deficits by lean, level, screening and BMI", () => {
  expect(effectiveRate(B)).toBe(-0.7);                                   // lean caps 1.0 → 0.7
  expect(effectiveRate({ ...G, level: "advanced" })).toBe(0.25);
  expect(effectiveRate({ ...D, limits: { ...NONE, deficitCapMild: true } })).toBe(-0.25);
  expect(effectiveRate({ ...A, weightKg: 56.5 })).toBe(0);               // BMI 18.4 and lose
  expect(effectiveRate({ ...A, limits: { ...NONE, noCalorieDeficit: true } })).toBe(0);
  expect(maxDeficit(A, 2801)).toBeCloseTo(700.25, 6);
  expect(maxDeficit({ ...A, goal: "recomp", ratePctPerWeek: 0 }, 2801)).toBe(500);
  expect(maxDeficit({ ...D, limits: { ...NONE, deficitCapMild: true } }, 2874)).toBeCloseTo(192.5, 6);
  expect(maxDeficit({ ...A, limits: { ...NONE, noCalorieDeficit: true } }, 2801)).toBe(0);
});
it("clamps the weekly step first and lets the floor win last", () => {
  expect(clampTarget(2000, { maintenanceKcal: 2681, prevKcal: 2360, exemptStep: false, ctx: A })).toMatchObject({ kcal: 2210, bound: ["step"] });
  const f = clampTarget(1000, { maintenanceKcal: 1494, prevKcal: 1000, exemptStep: false, ctx: C });
  expect(f.kcal).toBe(1200); expect(f.bound).toContain("floor");
  // a learned maintenance below the formula: the deficit cap is measured on the formula estimate (2801 at 80 kg)
  const anchored = clampTarget(1900, { maintenanceKcal: 2381, prevKcal: 2050, exemptStep: false, ctx: A });
  expect(anchored.kcal).toBeCloseTo(2100.75, 6); expect(anchored.lo).toBeCloseTo(2100.75, 6); expect(anchored.bound).toEqual(["deficit"]);
  const surplus = clampTarget(3000, { maintenanceKcal: 2553, prevKcal: null, exemptStep: true, ctx: G });
  expect(surplus.kcal).toBeCloseTo(2808.3, 6); expect(surplus.bound).toEqual(["surplus"]); // 10 % of the maintenance in use
  // a learned maintenance above the formula: the surplus cap is measured on the formula estimate (2553 for G)
  expect(clampTarget(3300, { maintenanceKcal: 2900, prevKcal: null, exemptStep: true, ctx: G }).kcal).toBeCloseTo(2808.3, 6);
  // ruling P4: the part of E that "Gần đúng" answers vouched for counts, so the cap is 1.1·min(E, max(prior, confirmed))
  expect(clampTarget(3300, { maintenanceKcal: 2900, prevKcal: null, exemptStep: true, ctx: G, confirmedKcal: 2900 }).kcal).toBeCloseTo(3190, 6);
  expect(clampTarget(3300, { maintenanceKcal: 2900, prevKcal: null, exemptStep: true, ctx: G, confirmedKcal: 2700 }).kcal).toBeCloseTo(2970, 6);
});
it("reads screening limits defensively", () => {
  expect(nutritionLimits(undefined)).toEqual(NONE); expect(nutritionLimits({ limits: [], answers: {} })).toEqual(NONE);
  expect(nutritionLimits({ limits: { noCalorieDeficit: "yes" }, answers: null })).toEqual(NONE);
  expect(nutritionLimits({ limits: { noCalorieDeficit: true, deficitCapMild: true, noHighProtein: true, moderateOnly: true }, answers: {} }))
    .toEqual({ noCalorieDeficit: true, deficitCapMild: true, noHighProtein: true });
  // "Bác sĩ đã đồng ý" cleared exercise only: screen() stored deficitCapMild false, the answer still caps the deficit
  expect(nutritionLimits({ limits: { deficitCapMild: false }, answers: { insulinOrSulfonylurea: true } }))
    .toEqual({ ...NONE, deficitCapMild: true });
});
it("ages by the Vietnam calendar year and bands BMI on the shown value", () => {
  expect(ageFrom(1996, new Date("2026-12-31T16:59:00Z"))).toBe(30);
  expect(ageFrom(1996, new Date("2026-12-31T17:00:00Z"))).toBe(31);
  expect([18.44, 18.49, 22.96, 24.94, 25].map(bmiBand)).toEqual(["under", "normal", "over", "over", "obese"]);
  expect([isLean(B), isLean(C), isLean({ ...C, waistCm: 68 }), isLean({ ...B, waistCm: null })]).toEqual([true, false, true, false]);
});

// constants.test.ts
it("follows the spec for the numbers that waited on the owner (ruling P3)", () => {
  expect(ENERGY.palMax).toBe(2.1); // spec §8.1 "PAL từ 1.4 đến 2.1"
  expect(ENERGY.surplusShare).toBe(0.1); // spec §8.1 "ăn dư 5–10%"
  expect(CHECKIN.maintenanceBand).toBe(0.15);
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/engine test energy` (rồi `time`, `constants`).
- [ ] **Step 3: Viết `time.ts` (thêm hàm), hằng số, `energy.ts`; re-export.**
- [ ] **Step 4: Chạy test thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(engine): compute daily energy and macro targets`

### Task 4: Engine: xu hướng cân và số đo lệch

**Files:**
- Create: `packages/engine/src/weight.ts`
- Modify: `packages/engine/src/index.ts`
- Test: `packages/engine/test/weight.test.ts`

**Interfaces:**
- **Consumes:** `addDays`, `daysBetween` (Task 3); `WEIGHT`, `WAIST`.
- **Produces:**

```ts
export interface WaistLog { day: string; cm: number }
export type WaistResult = { saved: true; waist: WaistLog } | { saved: false; previous: WaistLog | { day: null; cm: number } }; // POST /api/waist (Task 8); day null = the profile waist
export function latestWaist(logs: readonly WaistLog[], fallbackCm: number | null): number | null; // newest day wins; no log → fallback
// The newest log before `day` when it is at most WAIST.confirmDays old, or, with no log, the profile waist (`fallbackCm`),
// when |cm − its cm| > WAIST.confirmCm; otherwise null.
export function waistToConfirm(logs: readonly WaistLog[], day: string, cm: number, fallbackCm: number | null): WaistLog | { day: null; cm: number } | null;
export type WeighInStatus = "ok" | "confirmed" | "excluded";
export interface WeighIn { day: string; kg: number; status: WeighInStatus }
export function accepted(weighIns: readonly WeighIn[]): WeighIn[];
export function weightTrend(weighIns: readonly WeighIn[]): Array<{ day: string; kg: number }>; // unrounded
export function currentWeight(weighIns: readonly WeighIn[], fallbackKg: number): number;   // unrounded
export function outlierRef(weighIns: readonly WeighIn[], day: string, fallbackKg: number): number;
export function isOutlier(kg: number, refKg: number): boolean;
export function trendRate(series: Array<{ day: string; kg: number }>): { kgPerWeek: number; pctPerWeek: number } | null;
export function isPlausibleWeight(kg: number): boolean; // 30 ≤ kg ≤ 250
```

- [ ] **Step 1: Viết test lỗi**

```ts
const w = (day: string, kg: number, status: WeighInStatus = "ok"): WeighIn => ({ day, kg, status });
const E1 = [w("2026-11-02", 80), w("2026-11-03", 79.6), w("2026-11-04", 80.2), w("2026-11-05", 79.5), w("2026-11-07", 79.1)];
it("E1: starts at the mean of three and interpolates a missing day", () => {
  const t = weightTrend(E1);
  expect(t.map((p) => p.day)).toEqual(["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"]);
  [79.9333, 79.89, 79.831, 79.7579].forEach((kg, i) => expect(t[i]!.kg).toBeCloseTo(kg, 4));
});
it("E1: flags 82.9 kg, then excludes or accepts it as the user says", () => {
  const ref = outlierRef(E1, "2026-11-08", 80);
  expect(ref).toBeCloseTo(79.7579, 4); expect(isOutlier(82.9, ref)).toBe(true); expect(isOutlier(79.4, ref)).toBe(false);
  const ex = weightTrend([...E1, w("2026-11-08", 82.9, "excluded"), w("2026-11-09", 79.4)]);
  expect(ex.at(-2)!.kg).toBeCloseTo(79.7071, 4); expect(ex.at(-1)!.kg).toBeCloseTo(79.6764, 4);
  const ok = weightTrend([...E1, w("2026-11-08", 82.9, "confirmed"), w("2026-11-09", 79.4)]);
  expect(ok.at(-2)!.kg).toBeCloseTo(80.0721, 4); expect(ok.at(-1)!.kg).toBeCloseTo(80.0049, 4);
});
it("E2: a confirmed drop after a 3-week gap is followed without asking again", () => {
  const month = Array.from({ length: 30 }, (_, i) => w(addDays("2026-11-01", i), 80));
  const t = weightTrend([...month, w("2026-12-22", 76.8, "confirmed")]);
  expect(t.at(-1)!.kg).toBeCloseTo(77.9802, 4);
  expect(isOutlier(76.7, t.at(-1)!.kg)).toBe(false);
});
it("E3: with no trend the profile weight is the reference, then the mean of earlier weigh-ins", () => {
  expect(isOutlier(70.5, outlierRef([], "2026-11-02", 80))).toBe(true);
  expect(outlierRef([w("2026-11-02", 70.5, "confirmed")], "2026-11-03", 80)).toBe(70.5);
});
it("E4: the displayed 14-day rate lags a steady −0.35 kg/week loss", () => {
  const ramp = Array.from({ length: 45 }, (_, i) => w(addDays("2026-11-02", i), Math.round((80 - 0.05 * i) * 100) / 100));
  const at = (day: string) => trendRate(weightTrend(ramp.filter((x) => x.day <= day)))!.kgPerWeek;
  expect(at("2026-11-18")).toBeCloseTo(-0.196, 3); expect(at("2026-11-25")).toBeCloseTo(-0.276, 3);
  expect(at("2026-12-02")).toBeCloseTo(-0.315, 3); expect(at("2026-12-16")).toBeCloseTo(-0.342, 3);
  expect(trendRate(weightTrend(ramp.slice(0, 16)))).toBeNull(); // D − 14 is before the first trend day
});
it("handles 0, 1 and 2 weigh-ins without a trend", () => {
  expect(weightTrend([])).toEqual([]); expect(weightTrend(E1.slice(0, 2))).toEqual([]);
  expect(currentWeight([], 80)).toBe(80); expect(currentWeight(E1.slice(0, 2), 80)).toBe(79.6);
  expect(currentWeight(E1, 80)).toBeCloseTo(79.7579, 4);
  expect([29.99, 30, 250, 250.01].map(isPlausibleWeight)).toEqual([false, true, true, false]);
});
it("reads the newest waist and asks before a jump of more than 3 cm within 35 days", () => {
  const logs: WaistLog[] = [{ day: "2026-11-20", cm: 86.5 }, { day: "2026-11-02", cm: 88 }]; // any order
  expect(latestWaist(logs, 90)).toBe(86.5); expect(latestWaist([], 90)).toBe(90); expect(latestWaist([], null)).toBeNull();
  expect(waistToConfirm(logs, "2026-12-01", 83.4, 90)).toEqual({ day: "2026-11-20", cm: 86.5 }); // 3.1 cm in 11 days
  expect(waistToConfirm(logs, "2026-12-01", 83.5, 90)).toBeNull(); // exactly 3 cm
  expect(waistToConfirm(logs, "2026-12-05", 80, 90)).toEqual({ day: "2026-11-20", cm: 86.5 }); // 15 days back: still asks
  expect(waistToConfirm(logs, "2026-12-26", 80, 90)).toBeNull(); // 36 days back
  expect(waistToConfirm(logs, "2026-11-20", 83, 90)).toEqual({ day: "2026-11-02", cm: 88 }); // same-day re-measure compares with 11-02, 18 days back
  expect(waistToConfirm([], "2026-11-20", 60, 88)).toEqual({ day: null, cm: 88 }); // no log: the profile waist
  expect(waistToConfirm([], "2026-11-20", 60, null)).toBeNull();
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/engine test weight`.
- [ ] **Step 3: Viết `weight.ts` theo khối giả mã "Xu hướng cân", cộng `latestWaist` và `waistToConfirm`; re-export.**
- [ ] **Step 4: Chạy test thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(engine): add weight trend, outlier check, trend rate and waist helpers`

### Task 5: Engine: bộ chỉnh calo hằng tuần

**Files:**
- Create: `packages/engine/src/checkin.ts`
- Modify: `packages/engine/src/index.ts`
- Test: `packages/engine/test/checkin.test.ts`

**Interfaces:**
- **Consumes:** Task 3 (`EnergyContext`, `clampTarget`, `initialTarget`, `maintenancePrior`, `effectiveRate`, `balanceKcal`, `macroTargets`, `rmr`, `pal`, `bmi`, `round10`, các hàm ngày); Task 4 (`WeighIn`, `accepted`); rule id của Task 2.
- **Produces, kiểu dữ liệu:**

```ts
export type TargetKind = "start" | "goal_change" | "weekly";
export type CheckinStatus = "calibrating" | "few_weighins" | "too_little_data" | "adjusted" | "on_track" | "paused_screening"
  | "intake_off" | "recheck";
export type IntakeAnswer = "less" | "about" | "more"; // "Ít hơn" / "Gần đúng" / "Nhiều hơn"
export type TargetWarning = "fast_loss" | "at_floor" | "lean_cut";
export interface TargetRecord {
  kind: TargetKind; weekStart: string; effectiveFrom: string;
  targetKcal: number; maintenanceKcal: number; prevTargetKcal: number | null;
  status: CheckinStatus; largeChangeDay: string;
  goal: Goal; ratePctPerWeek: number;          // snapshot for goal-change detection
  inputs: Record<string, number | string>;    // numbers the rule used, for "Vì sao?"; always has weightKg;
                                               // intake "about" on a weekly row evaluated after a "Gần đúng" answer (ruling P4);
                                               // side "up" | "down" on a weekly row that computed Tc (the two-week dead-band streak)
  undone: boolean;
}
export interface TargetsView {
  targetKcal: number; maintenanceKcal: number; status: CheckinStatus; macros: Macros;
  weekChange: { fromKcal: number; toKcal: number; undone: boolean } | null;
  undoable: boolean; hasEstimate: boolean; surplusHeld: boolean; /* final review, Điều chỉnh mục 14 */ warnings: TargetWarning[]; reasons: Reason[];
}
export interface TodayTargets extends TargetsView {
  day: string; weighIn: WeighIn | null; trendKg: number | null; rateKgPerWeek: number | null;
  /** Last week's self-report (week = its Monday); null while the question is not asked (Task 8). */
  intake: { week: string; answer: IntakeAnswer | null } | null;
}
```

- **Produces, hàm:**
  - `huberSlope(points: Array<{ t: number; y: number }>): number`
  - `targetAt(records: readonly TargetRecord[], day: string): number | null`
  - `confirmedKcal(records: readonly TargetRecord[]): number`: `maintenanceKcal` của dòng `weekly` chưa hoàn tác mới nhất có `inputs.intake === "about"`, không có thì 0 (ruling P4). Mọi lời gọi `clampTarget` trong `checkin.ts` (bộ chỉnh tuần, `goalChangeRecord`, `targetsView`) truyền giá trị này, nếu không thì lần kẹp lại khi đọc sẽ kéo chỉ tiêu đã được xác nhận về 1,1 lần ước tính. `confirmedKcal` không bao giờ hết hạn, kể cả qua đổi mục tiêu; giữ như vậy (`ponytail:` đường nâng cấp: hết hạn khi đổi mục tiêu hoặc sau N tuần không có câu trả lời "Gần đúng").
  - `startRecord(ctx: EnergyContext, today: string): TargetRecord`
  - `needsGoalChange(records: readonly TargetRecord[], ctx: EnergyContext): boolean`
  - `goalChangeRecord(records: readonly TargetRecord[], ctx: EnergyContext, today: string): TargetRecord`
  - `evaluateWeek(x: { monday: string; records: readonly TargetRecord[]; weighIns: readonly WeighIn[]; ctx: EnergyContext; intake?: Readonly<Record<string, IntakeAnswer>> }): TargetRecord`. `intake` theo thứ Hai của tuần được hỏi; thiếu thì là `{}`.
  - `targetWarnings(records: readonly TargetRecord[], ctx: EnergyContext): TargetWarning[]`
  - `targetsView(x: { records: readonly TargetRecord[]; ctx: EnergyContext; today: string }): TargetsView`
- **Quy ước:**
  - `records` luôn theo thứ tự chèn, cũ trước, gồm cả dòng đã hoàn tác.
  - Dòng `weekly` có `weekStart = effectiveFrom = monday`.
  - Dòng `start`/`goal_change` có `weekStart = weekStartLocal(localMidnight(today))` và `effectiveFrom = today`.
  - Mọi dòng chép `goal` và `ratePctPerWeek` từ `ctx`.
- **`targetsView` (đã chốt):**
  - `latest` = dòng chưa hoàn tác mới nhất.
  - `prior = maintenancePrior({ ...ctx, weightKg: Number(latest.inputs.weightKg) }).kcal` (cân lưu trên dòng, như macro).
  - `targetKcal = round10(clampTarget(latest.targetKcal, { maintenanceKcal: latest.maintenanceKcal, prevKcal: null, exemptStep: true, ctx, priorKcal: prior, confirmedKcal: confirmedKcal(records) }).kcal)`: áp lại an toàn mỗi lần đọc.
  - `status = ctx.limits.noCalorieDeficit ? "paused_screening" : latest.status`.
  - `macros = macroTargets(targetKcal, { ...ctx, weightKg: Number(latest.inputs.weightKg) })`.
  - `weekChange`: dòng `weekly` của tuần chứa `today` nếu nó là dòng cuối của `records` (kể cả đã hoàn tác) và có status `adjusted`, hoặc status `recheck` với `targetKcal ≠ prevTargetKcal` (chỉ tiêu nâng ở mép trên); ngược lại `null`. Giá trị là `{ fromKcal: prevTargetKcal, toKcal: targetKcal, undone }`.
  - `undoable = weekChange !== null && !weekChange.undone && dòng đó có status "adjusted"`. Dòng `recheck` không có Hoàn tác, vì hoàn tác sẽ trả lại thâm hụt lớn hơn.
  - Nếu `targetKcal` sau khi kẹp lại khác `latest.targetKcal` thì `weekChange = null`, `undoable = false`, và `undoThisWeek` trả 409.
  - `reasons` theo đúng thứ tự:
    1. `energy.maintenance` `{ kcal: latest.maintenanceKcal, prior, rmr: Math.round(mifflin), pal: round2, low, high }`;
    2. `energy.rate`, gồm `{ direction, ratePct, kgPerWeek, balance }` khi r ≠ 0, và không có params khi r = 0;
    3. `energy.caps` `{ floor, gap: Math.abs(targetKcal − latest.maintenanceKcal) }`, khi kẹp `latest.maintenanceKcal + b` (miễn bước ±150, cùng `priorKcal: prior` và `confirmedKcal(records)`) có `bound` khác rỗng, hoặc khi có cảnh báo;
    4. `protein.target` `{ gPerKg, grams, perMeal }`; khi `ctx.limits.noHighProtein` thì bỏ `perMeal` (0,4 g/kg × 3–4 bữa = 1,2–1,6 g/kg, vượt mức tối đa 0,8 g/kg), nên câu chia bữa bị bỏ;
    5. `macros.split` `{ fat, carb, fiber, fiberMin }`;
    6. `safety.limits`, khi có cờ nào bật;
    7. `checkin.calibrating`, khi `status` ở trên là `calibrating`, `few_weighins` hoặc `too_little_data`. Params chỉ nêu điều kiện chưa đạt, lấy từ `latest.inputs`: `calibrating` → `{ readyFrom }`; `few_weighins` → `{ last7 }`; `too_little_data` → `{ points }` khi `points` < 8, cộng `{ spanDays }` khi `spanDays` < 14;
       - `checkin.intake` `{ intake: "ít hơn" | "nhiều hơn" }` (từ `latest.inputs.intake` `less`/`more`), khi status là `intake_off`;
       - `checkin.recheck` `{ prior, low, high, edge }` (từ `latest.inputs.priorKcal`, `bandLow`, `bandHigh`; `edge` = "dưới" khi `latest.maintenanceKcal ≤ bandLow`, ngược lại "trên"), khi status là `recheck`;
    8. `checkin.weekly_adjust`: `{ from, to }` khi `weekChange` khác `null` và chưa hoàn tác; `{ kept: targetKcal }` khi `latest` là dòng `weekly` `on_track` của tuần này. Cả hai trường hợp thêm `{ direction, observedKg, points, maintenance }` từ chính dòng `weekly` đó: `direction` = "giảm" khi `inputs.slopeKgPerWeek` < 0, ngược lại "tăng"; `observedKg` = |`inputs.slopeKgPerWeek`| làm tròn 0,01 (bằng 0 thì bỏ `direction` và `observedKg`); `points = inputs.points`; `maintenance = maintenanceKcal`.

- [ ] **Step 1: Viết test lỗi.** Harness dưới đây quyết định số chính xác; giữ đúng như vậy.

```ts
const NONE = { noCalorieDeficit: false, deficitCapMild: false, noHighProtein: false };
const A: EnergyContext = { sex: "male", age: 30, heightCm: 175, weightKg: 80, waistCm: 88, jobActivity: "sedentary",
  daysPerWeek: 4, minutesPerSession: 60, goal: "lose", ratePctPerWeek: 0.5, level: "intermediate", limits: NONE };
const DAY0 = "2026-11-02";
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
/** The user eats o.eat(target) kcal a day (default: exactly the target); true maintenance is eTrue. Weight accumulates
    unrounded; the weigh-in of day i (after DAY0) stores 3 decimals after adding o.noise[i] kg. o.base (default A) is the
    profile the user starts from, at its weightKg. */
function simulate(eTrue: number, mondays: string[], o: {
  skip?: string[]; before?: (m: string, records: TargetRecord[]) => void; ctx?: (m: string) => EnergyContext;
  eat?: (target: number) => number; intake?: Readonly<Record<string, IntakeAnswer>>; noise?: readonly number[];
  base?: EnergyContext;
} = {}): TargetRecord[] {
  const base = o.base ?? A;
  const records: TargetRecord[] = [startRecord(base, DAY0)]; // A: T 2360, E 2801
  const truth = [base.weightKg];
  for (const m of mondays) {
    o.before?.(m, records);
    while (truth.length < daysBetween(DAY0, m)) {
      const i = truth.length - 1;
      const target = targetAt(records, addDays(DAY0, i))!;
      truth.push(truth[i]! + ((o.eat?.(target) ?? target) - eTrue) / 7700);
    }
    const weighIns = truth.map((kg, i): WeighIn => ({ day: addDays(DAY0, i), kg: r3(kg + (o.noise?.[i] ?? 0)), status: "ok" }))
      .filter((x) => !o.skip?.includes(x.day));
    const ctx = { ...(o.ctx?.(m) ?? base), weightKg: r2(currentWeight(weighIns, base.weightKg)) };
    records.push(evaluateWeek({ monday: m, records, weighIns, ctx, intake: o.intake }));
  }
  return records;
}
const M = ["2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11"];
const rows = (rs: TargetRecord[]) => rs.slice(1).map((r) => [r.weekStart, r.status, r.targetKcal, r.maintenanceKcal]);

it.each([
  ["V1", Array.from({ length: 21 }, (_, t) => ({ t, y: 80 - 0.05 * t })), -0.05],
  ["V2 late outlier", Array.from({ length: 21 }, (_, t) => ({ t, y: 80 - 0.05 * t + (t === 20 ? 2 : 0) })), -0.043629],
  ["V3 centre outlier", Array.from({ length: 21 }, (_, t) => ({ t, y: 80 - 0.05 * t + (t === 10 ? 2 : 0) })), -0.05],
  ["V4", [80.3, 79.7, 80.0, 80.3, 79.4, 79.7, 79.9, 79.3, 80.1, 79.4, 79.5, 78.9, 79.5, 79.3].map((y, t) => ({ t, y })), -0.06617],
  ["V5 sparse", [[0, 80.3], [1, 79.7], [3, 80.3], [4, 79.4], [6, 79.9], [7, 79.3], [8, 80.1], [10, 79.5], [12, 81.3], [13, 79.3]].map(([t, y]) => ({ t: t!, y: y! })), -0.025999],
] as const)("Huber slope %s", (_, pts, slope) => expect(Math.abs(huberSlope([...pts]) - slope)).toBeLessThan(1e-6));

it("starts at 2360 kcal and knows when it can first adjust", () => {
  expect(startRecord(A, DAY0)).toMatchObject({ kind: "start", weekStart: DAY0, effectiveFrom: DAY0, targetKcal: 2360,
    maintenanceKcal: 2801, status: "calibrating", largeChangeDay: DAY0, prevTargetKcal: null, inputs: { readyFrom: "2026-11-23", weightKg: 80 } });
  expect(startRecord(A, "2026-11-04")).toMatchObject({ weekStart: DAY0, inputs: { readyFrom: "2026-11-30" } });
});
it("W1–W4b: holds two weeks, then walks toward true maintenance 2500", () => {
  expect(rows(simulate(2500, M))).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801], ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "adjusted", 2240, 2681], ["2026-11-30", "adjusted", 2170, 2605],
    // 12-07: Tc ≈ 2123 is only 47 under 2170, but it was under prev.T at 11-30 too, so the dead band is skipped
    ["2026-12-07", "adjusted", 2120, 2560], ["2026-12-14", "adjusted", 2100, 2538],
    ["2026-12-21", "adjusted", 2090, 2524], ["2026-12-28", "adjusted", 2080, 2516],
    ["2027-01-04", "on_track", 2080, 2510], ["2027-01-11", "on_track", 2080, 2506],
  ]);
});
it("skips the 50 kcal dead band only on the second same-side evaluation", () => {
  const rs = simulate(2500, M);
  expect(rs[4]!.inputs).toMatchObject({ side: "down" }); // 11-30 adjusted 2240 → 2170
  // 12-07: Tc ≈ 2123, 47 under 2170 and inside [lo, hi], so the plain dead band would have kept 2170
  expect(rs[5]).toMatchObject({ status: "adjusted", prevTargetKcal: 2170, targetKcal: 2120, inputs: { side: "down" } });
  expect(rs[9]).toMatchObject({ status: "on_track", targetKcal: 2080, inputs: { side: "up" } }); // round10(Tc) = prev.T still holds
  expect(rs[10]).toMatchObject({ status: "on_track", targetKcal: 2080, inputs: { side: "down" } }); // the side flipped: no streak
  expect(startRecord(A, DAY0).inputs).not.toHaveProperty("side"); // a hold or a start row breaks the streak
});
it("W2/W3: records the numbers the rule used", () => {
  const [, , , w2, w3] = simulate(2500, M.slice(0, 4));
  expect(w2).toMatchObject({ prevTargetKcal: 2360, inputs: { windowStart: "2026-11-09", points: 14, spanDays: 14,
    meanTargetKcal: 2360, estimateKcal: 2500, slopeKgPerWeek: -0.127, weightKg: 79.78 } });
  expect(w3).toMatchObject({ inputs: { points: 21, meanTargetKcal: 2324, estimateKcal: 2491 } });
});
it("W5: a maintenance 600 kcal under the formula walks to the anchored deficit cap, then stops at the band edge", () => {
  const rs = simulate(2200, M);
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801], ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "adjusted", 2210, 2561], ["2026-11-30", "adjusted", 2100, 2412],
    ["2026-12-07", "recheck", 2110, 2386], ["2026-12-14", "recheck", 2110, 2385], ["2026-12-21", "recheck", 2110, 2384],
    ["2026-12-28", "recheck", 2110, 2383], ["2027-01-04", "recheck", 2110, 2383], ["2027-01-11", "recheck", 2110, 2382],
  ]);
  expect(rs[4]!.inputs).toMatchObject({ bound: "step,deficit" }); // the deficit cap measured on the formula, not on 2412
  // E stops at the lower edge; the target never goes down there (2110 is the anchored cap at prior 2807, rounded)
  expect(rs[5]!.inputs).toMatchObject({ priorKcal: 2807, bandLow: 2386, bandHigh: 3228, estimateKcal: 2189 });
});
it("D1: eating 2700 kcal at a 2500 maintenance without answering stops at the band edge, not at the floor", () => {
  const rs = simulate(2500, M, { eat: () => 2700 });
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801], ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "adjusted", 2210, 2545], ["2026-11-30", "recheck", 2210, 2387], ["2026-12-07", "recheck", 2210, 2389],
    ["2026-12-14", "recheck", 2210, 2392], ["2026-12-21", "recheck", 2210, 2394], ["2026-12-28", "recheck", 2210, 2397],
    ["2027-01-04", "recheck", 2210, 2400], ["2027-01-11", "recheck", 2210, 2401],
  ]);
  expect(rs[4]!.inputs).toMatchObject({ priorKcal: 2808, bandLow: 2387, bandHigh: 3229, estimateKcal: 2115 });
  // eating the lowest target at the real 2500 is a 290 kcal deficit, inside min(25 %, 750) = 625 (no band: 1500 by 12-28)
  expect(2500 - Math.min(...rs.map((r) => r.targetKcal))).toBeLessThanOrEqual(625);
  // ruling P4: answering "Gần đúng" every week opens only the upper edge; the lower edge still holds, rows unchanged
  const about = Object.fromEntries([DAY0, ...M.slice(0, -1)].map((w) => [w, "about" as const]));
  const ra = simulate(2500, M, { eat: () => 2700, intake: about });
  expect(rows(ra)).toEqual(rows(rs));
  expect(ra[4]!.inputs).toMatchObject({ intake: "about", priorKcal: 2808, bandLow: 2387, bandHigh: 3229 });
  expect(targetsView({ records: ra.slice(0, 5), ctx: { ...A, weightKg: 80.48 }, today: "2026-12-01" }).reasons)
    .toContainEqual({ ruleId: "checkin.recheck", params: { prior: 2808, low: 2387, high: 3229, edge: "dưới" } });
});
it("D2: answering 'Nhiều hơn' every week holds the target and the learned maintenance", () => {
  const more = Object.fromEntries(["2026-11-02", ...M.slice(0, -1)].map((w) => [w, "more" as const]));
  const rs = simulate(2500, M, { eat: () => 2700, intake: more });
  expect(rs.slice(1).map((r) => [r.status, r.targetKcal, r.maintenanceKcal])).toEqual(Array(10).fill(["intake_off", 2360, 2801]));
  expect(rs[3]!.inputs).toMatchObject({ intake: "more" });
});
it("D3: one off-target week holds its Monday and restarts the window after it", () => {
  const rs = simulate(2500, M, { intake: { "2026-11-16": "more" } });
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801], ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "intake_off", 2360, 2801], ["2026-11-30", "calibrating", 2360, 2801],
    ["2026-12-07", "adjusted", 2240, 2681], ["2026-12-14", "adjusted", 2170, 2605], ["2026-12-21", "adjusted", 2120, 2560],
    ["2026-12-28", "adjusted", 2100, 2538], ["2027-01-04", "adjusted", 2090, 2524], ["2027-01-11", "on_track", 2090, 2516],
  ]);
  expect(rs[4]!.inputs).toMatchObject({ readyFrom: "2026-12-07" });
  expect(rs[5]!.inputs).toMatchObject({ windowStart: "2026-11-23" });
});
it("D4: with seeded daily weigh-in noise (one pinned series) an adherent user ends near 2500 − 440 without a recheck", () => {
  // Gaussian σ 0.5 kg (research 02 §1.3), seed 1 of a mulberry32 generator, rounded to 0.1 kg: generated once, pinned here
  const NOISE = [0.5, 0.6, 0, -0.1, 0.7, -0.6, -0.8, 0.5, 0.5, 0.1, 0.3, -1.1, 0.2, 0.2, -0.4, 0.1, -0.4, 0.4, 0, -0.4,
    0, -0.1, 0.4, 0.8, 0.3, 0.8, -0.3, -0.3, 0.1, 0.4, 0.3, 1, -0.1, -0.3, -0.1, -0.4, 0.1, 0.1, 0.5, -0.3,
    -0.5, 0.5, 0.2, 0.4, 0.6, 0.5, -0.4, 0.5, 0.9, -0.3, 0.3, -0.6, 0.2, 0.8, 0.1, 0.7, 1.3, -0.1, 0.2, 0.6,
    0.1, 0.7, -0.8, -0.1, -0.1, 0.1, -0.2, -0.6, 0.2, 0.7];
  expect(rows(simulate(2500, M, { noise: NOISE }))).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801], ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "on_track", 2360, 2808], // with this series noise hides the first two weeks' loss; other seeds can move up once before settling
    ["2026-11-30", "adjusted", 2260, 2695], ["2026-12-07", "adjusted", 2180, 2617], ["2026-12-14", "adjusted", 2130, 2562],
    ["2026-12-21", "adjusted", 2090, 2526], ["2026-12-28", "on_track", 2090, 2488], ["2027-01-04", "adjusted", 2080, 2457],
    ["2027-01-11", "on_track", 2080, 2516],
  ]);
});
it("D5: a maintenance far above the formula stops at the upper edge while the target still rises", () => {
  const rs = simulate(3400, M.slice(0, 5)); // adherent, real maintenance 3400 against the formula's 2801
  expect(rows(rs).slice(2)).toEqual([
    ["2026-11-23", "adjusted", 2510, 3040], ["2026-11-30", "recheck", 2660, 3175], ["2026-12-07", "recheck", 2740, 3160],
  ]);
  expect(rs[4]!.inputs).toMatchObject({ priorKcal: 2761, bandLow: 2347, bandHigh: 3175, estimateKcal: 3411 });
  // the raise is shown as this week's change, without Hoàn tác (undoing it would bring back the bigger deficit)
  expect(targetsView({ records: rs.slice(0, 5), ctx: A, today: "2026-12-01" }))
    .toMatchObject({ status: "recheck", targetKcal: 2660, weekChange: { fromKcal: 2510, toKcal: 2660, undone: false }, undoable: false });
});
// Ruling P4: hard gainer H, formula 2900 (bandHigh 3335), true maintenance 3400, +0.25 %/week (b ≈ +176), start 3080
const H: EnergyContext = { ...A, age: 25, heightCm: 178, weightKg: 64, waistCm: 74, jobActivity: "light", daysPerWeek: 5,
  goal: "gain", ratePctPerWeek: 0.25, level: "novice" };
it("D6: a hard gainer who eats to target and answers 'Gần đúng' climbs past the upper edge", () => {
  const about = Object.fromEntries([DAY0, ...M.slice(0, -1)].map((w) => [w, "about" as const]));
  const rs = simulate(3400, M, { base: H, intake: about });
  expect(maintenancePrior(H).kcal).toBe(2900);
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 3080, 2900], ["2026-11-16", "calibrating", 3080, 2900],
    ["2026-11-23", "adjusted", 3230, 3100], ["2026-11-30", "adjusted", 3380, 3224], ["2026-12-07", "adjusted", 3470, 3300],
    ["2026-12-14", "adjusted", 3510, 3339], ["2026-12-21", "adjusted", 3530, 3360], ["2026-12-28", "adjusted", 3550, 3374],
    ["2027-01-04", "adjusted", 3560, 3384], ["2027-01-11", "on_track", 3560, 3390],
  ]);
  // the surplus cap is measured on the vouched E: 3230 at 11-23, where the P3 cap 1.1·min(E, prior) gave 3180
  expect(rs[3]!.inputs).toMatchObject({ intake: "about", bound: "step", ratePct: -0.46 });
  // Tc stays above prev.T week after week, so the 50 kcal dead band never holds it (it held 3530, 33 kcal under
  // E + b ≈ 3563, before the same-side rule); by 01-11 3560 sits 4 kcal under E + b ≈ 3564 and the trend gains +0.20 %/week.
  // The same user blank (D7) loses 0.34 %/week
  expect(rs[10]!.inputs).toMatchObject({ intake: "about", ratePct: 0.2, estimateKcal: 3399, side: "up" });
  // run on to 20 weeks: it settles at 3580 / E 3400 and reaches the +0.25 %/week goal from 03-01
  const M20 = Array.from({ length: 20 }, (_, i) => addDays("2026-11-09", 7 * i));
  const long = simulate(3400, M20, { base: H, intake: Object.fromEntries([DAY0, ...M20.slice(0, -1)].map((w) => [w, "about" as const])) });
  expect(long.slice(-4).map((r) => [r.status, r.targetKcal, r.maintenanceKcal, r.inputs.ratePct])).toEqual(Array(4).fill(["on_track", 3580, 3400, 0.25]));
  expect(long[16]!.inputs.ratePct).toBe(0.24); // 02-22, the week before
  // read back on 12-01: the re-clamp keeps 3380 (without confirmedKcal it would cut to 3180 and hide the change)
  expect(targetsView({ records: rs.slice(0, 5), ctx: { ...H, weightKg: 63.26 }, today: "2026-12-01" }))
    .toMatchObject({ status: "adjusted", targetKcal: 3380, weekChange: { fromKcal: 3230, toKcal: 3380, undone: false }, undoable: true });
  // answers stop after the week of 12-21: E holds at the vouched 3374, not back at 1.15·prior, and asks to recheck
  const part = Object.fromEntries([DAY0, ...M.slice(0, 7)].map((w) => [w, "about" as const]));
  const rp = simulate(3400, M, { base: H, intake: part });
  expect(rows(rp).slice(-2)).toEqual([["2027-01-04", "recheck", 3550, 3374], ["2027-01-11", "recheck", 3550, 3374]]);
  expect(rp[9]!.inputs).toMatchObject({ priorKcal: 2886, bandLow: 2453, bandHigh: 3374 });
});
// Superseded by Điều chỉnh mục 14 (final review): D7 now pins 3190 from 11-23, no 12-07 step down, recheck from
// 12-21 at bandHigh 3335; see packages/engine/test/checkin.test.ts for the current pin.
it("D7: the same hard gainer leaving the answers blank stops at the upper edge and is asked to recheck", () => {
  const rs = simulate(3400, M, { base: H });
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 3080, 2900], ["2026-11-16", "calibrating", 3080, 2900],
    ["2026-11-23", "adjusted", 3180, 3100], ["2026-11-30", "on_track", 3180, 3223], ["2026-12-07", "adjusted", 3170, 3294],
    ["2026-12-14", "recheck", 3170, 3311], ["2026-12-21", "recheck", 3170, 3306], ["2026-12-28", "recheck", 3170, 3303],
    ["2027-01-04", "recheck", 3170, 3298], ["2027-01-11", "recheck", 3170, 3294],
  ]);
  expect(rs[6]!.inputs).toMatchObject({ priorKcal: 2879, bandLow: 2447, bandHigh: 3311, estimateKcal: 3391, ratePct: -0.35 });
  expect(rs[10]!.inputs).toMatchObject({ ratePct: -0.34 });
  expect(targetsView({ records: rs.slice(0, 7), ctx: { ...H, weightKg: 62.82 }, today: "2026-12-15" }).reasons)
    .toContainEqual({ ruleId: "checkin.recheck", params: { prior: 2879, low: 2447, high: 3311, edge: "trên" } });
});
it("D8: a gainer who eats less than the target and answers 'Ít hơn' is held, never pushed up", () => {
  const less = Object.fromEntries([DAY0, ...M.slice(0, -1)].map((w) => [w, "less" as const]));
  const rs = simulate(2900, M, { base: H, eat: () => 2700, intake: less });
  expect(rs.slice(1).map((r) => [r.status, r.targetKcal, r.maintenanceKcal])).toEqual(Array(10).fill(["intake_off", 3080, 2900]));
  expect(rs[10]!.inputs).toMatchObject({ intake: "less", weightKg: 62.44 });
});
it("re-clamps with the row's own weight, so a moving trend never hides this week's change", () => {
  const rs = simulate(2200, M.slice(0, 4)); // W5 up to 11-30: 2210 → 2100, the anchored cap at prior 2806 (80.35 kg)
  // read on 12-02 with a trend of 80.4 kg: today's prior 2807 would round the anchored cap up to 2110
  expect(targetsView({ records: rs, ctx: { ...A, weightKg: 80.4 }, today: "2026-12-02" }))
    .toMatchObject({ targetKcal: 2100, weekChange: { fromKcal: 2210, toKcal: 2100, undone: false }, undoable: true });
});
it("W6: holds a week with only 3 weigh-ins, then adjusts", () => {
  const rs = simulate(2500, M.slice(0, 5), { skip: ["2026-11-24", "2026-11-26", "2026-11-27", "2026-11-29"] });
  expect(rs[4]).toMatchObject({ status: "few_weighins", targetKcal: 2240, inputs: { last7: 3 } });
  expect(rs[5]).toMatchObject({ status: "adjusted", targetKcal: 2170, maintenanceKcal: 2609 });
});
it("W7: 13 days of data is not enough", () => {
  const rs = simulate(2500, M.slice(0, 3), { skip: ["2026-11-09"] });
  expect(rs[3]).toMatchObject({ status: "too_little_data", targetKcal: 2360, inputs: { points: 13, spanDays: 13 } });
});
it("W8: a 10-day gap restarts the window", () => {
  const rs = simulate(2500, M.slice(0, 7), { skip: Array.from({ length: 9 }, (_, i) => addDays("2026-11-24", i)) });
  expect(rs.slice(4).map((r) => r.status)).toEqual(["few_weighins", "calibrating", "calibrating", "adjusted"]);
  expect(rs[5]).toMatchObject({ status: "calibrating", inputs: { readyFrom: "2026-12-21" } }); // start 12-03 after the gap, not lcd + 21
  expect(rs[6]).toMatchObject({ status: "calibrating", inputs: { readyFrom: "2026-12-21" } });
  expect(rs[7]).toMatchObject({ targetKcal: 2170, maintenanceKcal: 2609, inputs: { windowStart: "2026-12-03" } });
});
it("W9: a goal change keeps E, jumps past ±150 and recalibrates three weeks", () => {
  const recomp: EnergyContext = { ...A, goal: "recomp", ratePctPerWeek: 0 };
  const rs = simulate(2500, M.slice(0, 9), {
    before: (m, records) => { if (m === "2026-12-07") records.push(goalChangeRecord(records, recomp, "2026-12-02")); },
    ctx: (m) => (m >= "2026-12-07" ? recomp : A),
  });
  expect(rs[5]).toMatchObject({ kind: "goal_change", effectiveFrom: "2026-12-02", targetKcal: 2610, maintenanceKcal: 2605,
    prevTargetKcal: 2170, largeChangeDay: "2026-12-02", status: "calibrating", inputs: { readyFrom: "2026-12-28" } });
  expect(rs.slice(6).map((r) => [r.status, r.targetKcal, r.maintenanceKcal])).toEqual([
    ["calibrating", 2610, 2605], ["calibrating", 2610, 2605], ["calibrating", 2610, 2605],
    ["on_track", 2610, 2563], ["adjusted", 2540, 2538],
  ]);
});
it("W10: undo restores 2360 and the same change comes back next week", () => {
  const rs = simulate(2500, M.slice(0, 4), {
    before: (m, records) => { if (m === "2026-11-30") records[3] = { ...records[3]!, undone: true }; },
  });
  expect(targetAt(rs, "2026-11-24")).toBe(2360);
  expect(rs[4]).toMatchObject({ status: "adjusted", targetKcal: 2240, maintenanceKcal: 2681 });
});
it("W11: one evaluation after a long absence, no catch-up", () => {
  const rs = simulate(2500, [...M.slice(0, 7), "2027-01-18"]);
  expect(rs.at(-1)).toMatchObject({ weekStart: "2027-01-18", inputs: { windowStart: "2026-12-21" } });
  expect(Math.abs(rs.at(-1)!.targetKcal - rs.at(-2)!.targetKcal)).toBeLessThanOrEqual(150);
});
it("W12: pregnancy or breastfeeding freezes the target at maintenance", () => {
  const ctx = { ...A, limits: { ...NONE, noCalorieDeficit: true } };
  const start = startRecord(ctx, DAY0);
  expect(start).toMatchObject({ status: "paused_screening", targetKcal: 2800, maintenanceKcal: 2801 });
  expect(evaluateWeek({ monday: "2026-11-30", records: [start], weighIns: [], ctx })).toMatchObject({ status: "paused_screening", targetKcal: 2800 });
  // a learned maintenance above the prior is kept, so the freeze never cuts below it; leaving it recalibrates
  expect(evaluateWeek({ monday: "2026-11-30", records: [{ ...startRecord(A, DAY0), maintenanceKcal: 3000 }], weighIns: [], ctx }))
    .toMatchObject({ status: "paused_screening", targetKcal: 3000, maintenanceKcal: 3000, largeChangeDay: "2026-11-30" });
});
it("detects a goal or rate change against the latest snapshot", () => {
  const rs = [startRecord(A, DAY0)];
  expect(needsGoalChange(rs, A)).toBe(false);
  expect(needsGoalChange(rs, { ...A, ratePctPerWeek: 0.7 })).toBe(true);
});
it("builds today's view with reasons in order", () => {
  const v = targetsView({ records: [startRecord(A, DAY0)], ctx: A, today: DAY0 });
  expect(v).toMatchObject({ targetKcal: 2360, maintenanceKcal: 2801, status: "calibrating", weekChange: null, undoable: false,
    hasEstimate: false, warnings: [], macros: { proteinG: 160, proteinPerMealG: 32, fatG: 71, carbG: 270 } });
  expect(v.reasons.map((r) => r.ruleId)).toEqual(["energy.maintenance", "energy.rate", "protein.target", "macros.split", "checkin.calibrating"]);
  expect(v.reasons[0]!.params).toEqual({ kcal: 2801, prior: 2801, rmr: 1750, pal: 1.6, low: 2710, high: 2810 });
  expect(v.reasons[1]!.params).toEqual({ direction: "giảm", ratePct: 0.5, kgPerWeek: 0.4, balance: 440 });
  expect(v.reasons[4]!.params).toEqual({ readyFrom: "2026-11-23" });
  expect(v.reasons.find((r) => r.ruleId === "protein.target")!.params).toEqual({ gPerKg: 2, grams: 160, perMeal: 32 });
  // kidney: 0.4 g/kg × 3–4 meals would be 1.2–1.6 g/kg, above the 0.8 g/kg cap, so the per-meal sentence goes
  const kidney: EnergyContext = { ...A, limits: { ...NONE, noHighProtein: true } };
  expect(targetsView({ records: [startRecord(kidney, DAY0)], ctx: kidney, today: DAY0 }).reasons.find((r) => r.ruleId === "protein.target")!.params)
    .toEqual({ gPerKg: 0.8, grams: 64 });
});
it("shows this week's change, its undo and the safety re-clamp on read", () => {
  const rs = simulate(2500, M.slice(0, 3)); // ends with the 11-23 adjustment
  const v = targetsView({ records: rs, ctx: A, today: "2026-11-24" });
  expect(v).toMatchObject({ targetKcal: 2240, weekChange: { fromKcal: 2360, toKcal: 2240, undone: false }, undoable: true, hasEstimate: true });
  expect(v.reasons).toContainEqual({ ruleId: "checkin.weekly_adjust",
    params: { from: 2360, to: 2240, direction: "giảm", observedKg: 0.13, points: 14, maintenance: 2681 } });
  const undone = rs.map((r, i) => (i === 3 ? { ...r, undone: true } : r));
  expect(targetsView({ records: undone, ctx: A, today: "2026-11-24" })).toMatchObject({ targetKcal: 2360, undoable: false, weekChange: { undone: true } });
  const moved = [...rs, goalChangeRecord(rs, { ...A, ratePctPerWeek: 0.25 }, "2026-11-25")];
  const mv = targetsView({ records: moved, ctx: { ...A, ratePctPerWeek: 0.25 }, today: "2026-11-25" });
  expect(mv).toMatchObject({ targetKcal: 2460, undoable: false, weekChange: null });
  expect(mv.reasons.map((r) => r.ruleId)).not.toContain("checkin.weekly_adjust");
  const pregnant = targetsView({ records: [startRecord(A, DAY0)], ctx: { ...A, limits: { ...NONE, noCalorieDeficit: true } }, today: DAY0 });
  expect(pregnant.targetKcal).toBe(2800);
  expect(pregnant.status).toBe("paused_screening");
  expect(pregnant.reasons.map((r) => r.ruleId)).toContain("safety.limits");
  expect(pregnant.reasons.map((r) => r.ruleId)).not.toContain("checkin.calibrating");
  // pregnancy screened the day after the 11-23 adjustment: the re-clamp wins and the stored change is no longer offered;
  // no deficit is measured on max(2681, formula 2801), the same level the weekly freeze uses
  expect(targetsView({ records: rs, ctx: { ...A, limits: { ...NONE, noCalorieDeficit: true } }, today: "2026-11-24" }))
    .toMatchObject({ targetKcal: 2800, status: "paused_screening", weekChange: null, undoable: false });
});
it("explains an intake hold and a band hold", () => {
  const off = simulate(2500, M.slice(0, 3), { intake: { "2026-11-16": "less" } });
  const v = targetsView({ records: off, ctx: A, today: "2026-11-24" });
  expect(v).toMatchObject({ status: "intake_off", targetKcal: 2360, weekChange: null, undoable: false });
  expect(v.reasons).toContainEqual({ ruleId: "checkin.intake", params: { intake: "ít hơn" } });
  const edge = simulate(2200, M.slice(0, 5)); // W5 up to the 12-07 recheck
  expect(targetsView({ records: edge, ctx: A, today: "2026-12-08" }).reasons)
    .toContainEqual({ ruleId: "checkin.recheck", params: { prior: 2807, low: 2386, high: 3228, edge: "dưới" } });
});
it("names only the data rule that is not met yet", () => {
  const weekly: TargetRecord = { ...startRecord(A, DAY0), kind: "weekly", weekStart: "2026-11-23", effectiveFrom: "2026-11-23",
    prevTargetKcal: 2360, status: "too_little_data", inputs: { points: 6, spanDays: 15, weightKg: 80 } };
  const v = targetsView({ records: [startRecord(A, DAY0), weekly], ctx: A, today: "2026-11-24" });
  expect(v.reasons.find((r) => r.ruleId === "checkin.calibrating")!.params).toEqual({ points: 6 });
});
it("warns at the floor, on fast loss and on a lean cut", () => {
  /* three non-undone weekly records with targetKcal 1500 for a male ctx → contains "at_floor"; only two → not;
     two weekly records with inputs.ratePct −1.6 → "fast_loss"; −1.2 at BMI 19.6 (A with weightKg 60) → "fast_loss" too;
     ctx A with weightKg 60 (BMI 19.6) and goal lose → "lean_cut"; goal recomp → no "lean_cut" */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/engine test checkin`.
- [ ] **Step 3: Viết `checkin.ts` theo khối giả mã "Bộ chỉnh tuần"; re-export.**
- [ ] **Step 4: Chạy test thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(engine): add the weight-trend weekly calorie controller`

### Task 6a: Engine: tuần tập (`week.ts`)

**Files:**
- Create: `packages/engine/src/week.ts`
- Modify: `packages/engine/src/index.ts`
- Test: `packages/engine/test/week.test.ts`, `packages/content/test/week.test.ts` (`projectWeek` cần danh mục thật)

**Interfaces:**
- **Consumes:** `nextSlotKey`, `buildSession`, `BuildSessionInput`, `fractionalSetsFromLogs`, `fractionalSetsFromPlans`, `volumeBand`, `MAJOR_MUSCLES`, `MINOR_MUSCLES`, `localDate`, `localMidnight`, `weekStartLocal`.
- **Produces (`week.ts`):**

```ts
export function projectSlots(x: { templateKey: TemplateKey; cycleSlotKey: string | null;
  next: { slotKey: string; reasons: Reason[] }; count: number; now: Date }): string[];
export function slotsLeft(x: { slots: number; done: number; now: Date }): number;
export function projectWeek(input: BuildSessionInput, slotKeys: readonly string[]): PlannedSession[];
export interface WeekVolumeRow { muscle: Muscle; done: number; planned: number; min: number | null; max: number | null }
export function weekVolume(x: { logs: SetLog[]; plans: PlannedSession[]; byId: (id: string) => Exercise | undefined;
  from: Date; to: Date; level: Level }): WeekVolumeRow[];
export interface WeekSession { slotKey: string; nameVi: string; status: "done" | "abandoned" | "planned"; day: string | null; minutes: number }
export interface WeekOverview { weekStart: string; sessions: WeekSession[]; volume: WeekVolumeRow[];
  deload: Reason | null; weekTarget: number; templateSlots: number;
  stalls: WeekStall[] } // final review (spec §7.7): { itemKey, exerciseId, nameVi, action: StallAction, reason }; empty in a deload week
```

- **Quy tắc `week.ts`:**
  - **`projectSlots`:** phần tử đầu là `next.slotKey`. Con trỏ vòng ban đầu là `cycleSlotKey` nếu `next.reasons` có `sport.no_heavy_lower` (buổi đổi vì thể thao không đẩy vòng), ngược lại là `next.slotKey`. Mỗi phần tử sau = `nextSlotKey({ templateKey, cycleSlotKey: con trỏ, lastHeavySportEndedAt: null, now }).slotKey`, rồi con trỏ chuyển sang phần tử đó.
  - **`slotsLeft`:** `min(max(0, slots − done), số ngày từ hôm nay tới Chủ nhật, tính cả hôm nay)`.
  - **`projectWeek`:** buổi đầu dùng nguyên `input` (chính là buổi tiếp theo thật). Mỗi buổi sau dùng `hoursSinceLastSport: null`. `plyoSessionsThisWeek` tăng 1 sau mỗi buổi dự kiến có bài vai trò `plyo`.
  - **`weekVolume`:** `done` lấy từ `fractionalSetsFromLogs(logs, byId, from, to)`; `planned` lấy từ `fractionalSetsFromPlans(plans, byId)`.
    - Luôn có 12 hàng `MAJOR_MUSCLES` rồi `MINOR_MUSCLES` theo thứ tự khai báo, với dải `volumeBand(level, "major" | "minor")`.
    - Nhóm cơ khác có giá trị > 0 nối thêm sau theo mảng `const OTHER_MUSCLES = ["front_delts", "forearms", "adductors", "lower_back"] as const satisfies readonly Muscle[]` khai báo trong `week.ts` (thứ tự như union ở `domain.ts`), với `min`/`max` là `null`.

- [ ] **Step 1: Viết test lỗi**

```ts
// week.test.ts (engine; fixtures bench + lateralRaise)
it("projects the rest of the week from the queue", () => {
  const now = new Date("2026-10-28T05:00:00Z");
  expect(projectSlots({ templateKey: "ul4", cycleSlotKey: "upper_a", next: { slotKey: "lower_a", reasons: [] }, count: 3, now }))
    .toEqual(["lower_a", "upper_b", "lower_b"]);
  expect(projectSlots({ templateKey: "ul4", cycleSlotKey: "upper_a",
    next: { slotKey: "upper_b", reasons: [{ ruleId: "sport.no_heavy_lower" }] }, count: 3, now })).toEqual(["upper_b", "lower_a", "upper_b"]);
  expect(projectSlots({ templateKey: "ulppl5", cycleSlotKey: null, next: { slotKey: "upper", reasons: [] }, count: 5, now }))
    .toEqual(["upper", "lower", "push", "pull", "legs"]);
  expect(projectSlots({ templateKey: "ul4", cycleSlotKey: null, next: { slotKey: "upper_a", reasons: [] }, count: 0, now })).toEqual([]);
});
it("never plans more sessions than days left in the local week", () => {
  expect(slotsLeft({ slots: 4, done: 1, now: new Date("2026-10-28T05:00:00Z") })).toBe(3); // Wed
  expect(slotsLeft({ slots: 4, done: 0, now: new Date("2026-11-01T05:00:00Z") })).toBe(1); // Sun 12:00 +07
  expect(slotsLeft({ slots: 4, done: 0, now: new Date("2026-10-25T17:00:00Z") })).toBe(4); // Mon 00:00 +07
  expect(slotsLeft({ slots: 4, done: 5, now: new Date("2026-10-28T05:00:00Z") })).toBe(0);
});
it("adds done and planned fractional sets against the level band", () => {
  /* logs: 3 working bench sets (RIR 2) completed inside [from, to), 1 warm-up, 1 bench set completed before from;
     plans: one session with bench × 2 sets and dumbbell-lateral-raise × 3 sets; level intermediate →
     chest { done: 3, planned: 2, min: 10, max: 16 }, triceps { done: 1.5, planned: 1 }, side_delts { done: 0, planned: 3 };
     first 12 rows = MAJOR_MUSCLES then MINOR_MUSCLES; front_delts row appended with min null */
});

// packages/content/test/week.test.ts (real catalog; copy the base() input of builder.test.ts: ul4, intermediate, full gym)
it("projects real sessions with plyo capped per week and sport only on the first", () => {
  /* projectWeek({ ...base(), slotKey: "lower_a", hoursSinceLastSport: 5, plyoSessionsThisWeek: 1 }, ["lower_a", "upper_b", "lower_b"]) →
     3 plans with slotKeys in order, every estimatedMinutes > 0; plans[0] has no "plyo" exercise (sport within 24 h);
     plans[2] has a "plyo" exercise (hoursSinceLastSport reset to null, 1 + 1 ≤ PLYO_MAX_PER_WEEK) */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/engine test week`, `pnpm --filter @forge/content test week`.
- [ ] **Step 3: Viết `week.ts`; re-export.**
- [ ] **Step 4: Chạy test thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(engine): project the rest of the training week`

### Task 6b: Engine: kỳ vọng tăng tiến (`progress.ts`)

**Files:**
- Create: `packages/engine/src/progress.ts`
- Modify: `packages/engine/src/index.ts`
- Test: `packages/engine/test/progress.test.ts`

**Interfaces:**
- **Consumes:** `bestOf`, `PROJECTION`; `WeighIn`, `WaistLog` (Task 4); `BmiBand` (Task 3).
- **Produces (`progress.ts`):**

```ts
export function e1rmPoints(ex: Exercise, sessions: Array<{ day: string; sets: SetLog[] }>): Array<{ day: string; e1rm: number }>;
export function projectionBand(x: { trendKg: number; targetKcal: number; maintenanceKcal: number; heightCm: number; goal: Goal })
  : Array<{ weeks: number; low: number; mid: number; high: number }>;
export interface ProgressLift { exerciseId: string; nameVi: string; points: Array<{ day: string; e1rm: number }>;
  next: { loadKg: number | null; reps: [number, number]; reasons: Reason[] } | null; reason: Reason }
export interface ProgressView {
  weighIns: WeighIn[]; trend: Array<{ day: string; kg: number }>; rateKgPerWeek: number | null;
  projection: Array<{ weeks: number; low: number; mid: number; high: number }> | null;
  body: { bmi: number; bmiBand: BmiBand; whtr: number | null; waistCm: number | null; waistDay: string | null };
  waist: WaistLog[]; // every waist log, oldest first
  lifts: ProgressLift[]; level: Level; goal: Goal; ratePctPerWeek: number; reasons: Reason[];
}
```

- **Quy tắc `progress.ts`:**
  - **`e1rmPoints`:** mỗi buổi tối đa một điểm, bằng `bestOf(ex, sets.filter((s) => s.exerciseId === ex.id))` có `kind === "e1rm"`, làm tròn 0,1 (`bestOf` đòi mọi hiệp thuộc `ex`, xem `records.ts`). Buổi không có hiệp hợp lệ thì không có điểm.
  - **`projectionBand`:** theo khối "Dải dự báo".

- [ ] **Step 1: Viết test lỗi**

```ts
// progress.test.ts (engine)
it("takes one e1RM point per session from the best working set of that exercise", () => {
  /* bench sets 60×8 RIR 2 (80), 60×8 RIR null (76), 60×0 RIR 0, warm-up 40×10 on 2026-11-02 → [{ day: "2026-11-02", e1rm: 80 }];
     the 2026-11-02 session also logs { exerciseId: "barbell-back-squat", loadKg: 100, reps: 5, rir: 2 } (e1RM 123,3) → bench point stays 80;
     a session with only warm-ups → no point; lateralRaise → [] (not e1RM-eligible) */
});
it.each([
  ["P1", { trendKg: 79.78, targetKcal: 2240, maintenanceKcal: 2681, heightCm: 175, goal: "lose" }, [[76.5, 78.2, 79.8], [74.3, 76.6, 78.9], [72.2, 75.1, 78.0]]],
  ["P2", { trendKg: 48, targetKcal: 1200, maintenanceKcal: 1494, heightCm: 148, goal: "lose" }, [[45.3, 46.9, 48.6], [43.6, 45.9, 48.2], [42.0, 44.9, 47.8]]],
  ["P3", { trendKg: 80, targetKcal: 2800, maintenanceKcal: 2800, heightCm: 175, goal: "recomp" }, [[78.4, 80, 81.6], [77.7, 80, 82.3], [77.1, 80, 82.9]]],
  ["P4", { trendKg: 60, targetKcal: 2810, maintenanceKcal: 2553, heightCm: 172, goal: "gain" }, [[59.3, 60.9, 62.6], [59.6, 61.9, 64.2], [59.9, 62.9, 65.8]]], // T5 under the 10 % cap
] as const)("projection band %s at 4, 8 and 12 weeks", (_, x, want) => {
  const band = projectionBand({ ...x });
  expect(band.map((b) => b.weeks)).toEqual([4, 8, 12]);
  band.forEach((b, i) => expect([b.low, b.mid, b.high]).toEqual(want[i]));
});
it("never projects a lose path under BMI 18.5", () => {
  const [four] = projectionBand({ trendKg: 48, targetKcal: 1200, maintenanceKcal: 1494, heightCm: 160, goal: "lose" });
  expect(four!.mid).toBe(47.4); // 18.5 × 1.6² = 47.36
  expect(four!.low).toBe(47.4); // the lower edge is floored too
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/engine test progress`.
- [ ] **Step 3: Viết `progress.ts`; re-export.**
- [ ] **Step 4: Chạy test thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(engine): add e1RM points and the weight projection band`

### Task 7: DB: bảng cân nặng, chỉ tiêu, tự báo ăn và vòng eo (`0006_part2_targets`)

**Files:**
- Create: `packages/db/src/schema/nutrition.ts`
- Modify: `packages/db/src/client.ts` (`import * as nutrition`; `schema = { ...auth, ...profile, ...training, ...nutrition }`), `packages/db/src/index.ts` (`export * from "./schema/nutrition.ts"`)
- Generate: `pnpm --filter @forge/db db:generate --name part2_targets`, ra `migrations/0006_part2_targets.sql`, `meta/0006_snapshot.json` và journal idx 6
- Test: `packages/db/test/part2-schema.test.ts`; Modify: `packages/db/test/training-schema.test.ts` (test cascade ở dòng 211: chèn một dòng vào mỗi bảng `weighIns`, `energyTargets`, `intakeReports`, `waistLogs` trước `db.delete(users)`, rồi thêm bốn bảng vào danh sách cascade ở dòng 260)

**Interfaces:**
- **Quy ước:**
  - viết tay union và helper `userId()` (cascade) như `profile.ts`, vì package db không phụ thuộc engine;
  - `Goal` lấy bằng `import type { Goal } from "./profile.ts"`, không khai báo lại (`index.ts` `export *` cả hai file, khai báo trùng sẽ lỗi TS2308);
  - ngày địa phương dùng `date(name, { mode: "string" })`;
  - check đặt tên `<bảng>_<cột>_check`.
- **Produces:**

```ts
export type WeighInStatus = "ok" | "confirmed" | "excluded";
export const weighIns = pgTable("weigh_ins", {
  userId: userId(),
  day: date("day", { mode: "string" }).notNull(),
  kg: numeric("kg", { precision: 5, scale: 2, mode: "number" }).notNull(),     // check 30..250
  status: text("status").$type<WeighInStatus>().notNull(),                     // check ok|confirmed|excluded
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, /* primaryKey(userId, day) */);
export type TargetKind = "start" | "goal_change" | "weekly";
export type CheckinStatus = "calibrating" | "few_weighins" | "too_little_data" | "adjusted" | "on_track" | "paused_screening"
  | "intake_off" | "recheck";
export const energyTargets = pgTable("energy_targets", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),                  // insertion order = engine record order
  userId: userId(),
  kind: text("kind").$type<TargetKind>().notNull(),
  weekStart: date("week_start", { mode: "string" }).notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  targetKcal: integer("target_kcal").notNull(),                                 // check > 0
  maintenanceKcal: integer("maintenance_kcal").notNull(),                       // check > 0
  prevTargetKcal: integer("prev_target_kcal"),
  status: text("status").$type<CheckinStatus>().notNull(),
  largeChangeDay: date("large_change_day", { mode: "string" }).notNull(),
  goal: text("goal").$type<Goal>().notNull(),
  ratePctPerWeek: numeric("rate_pct_per_week", { precision: 4, scale: 2, mode: "number" }).notNull(),
  inputs: jsonb("inputs").$type<Record<string, number | string>>().notNull(),
  undoneAt: timestamp("undone_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, /* index (user_id); unique (user_id, week_start) where kind = 'weekly'; unique (user_id) where kind = 'start';
      unique (user_id, effective_from) where kind = 'goal_change'; checks on kind, status, kcal */);
export type IntakeAnswer = "less" | "about" | "more";
export const intakeReports = pgTable("intake_reports", {
  userId: userId(),
  weekStart: date("week_start", { mode: "string" }).notNull(),                 // Monday of the week the answer describes
  answer: text("answer").$type<IntakeAnswer>().notNull(),                      // check less|about|more
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, /* primaryKey(userId, weekStart) */);
export const waistLogs = pgTable("waist_logs", {
  userId: userId(),
  day: date("day", { mode: "string" }).notNull(),
  cm: numeric("cm", { precision: 5, scale: 1, mode: "number" }).notNull(),     // check 10..300, as profiles.waist_cm
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, /* primaryKey(userId, day) */);
```

- [ ] **Step 1: Viết test lỗi**

```ts
it("keeps one weigh-in per user and local day, within 30–250 kg", async () => {
  /* insert { day: "2026-11-02", kg: 80.4, status: "ok" } → select returns day "2026-11-02" (string) and kg 80.4 (number);
     same (user, day) again rejects; onConflictDoUpdate on [userId, day] replaces kg; kg 29.99 and 250.01 reject; status "maybe" rejects */
});
it("allows one weekly row per week and one start row, and collapses same-day goal changes", async () => {
  /* two weekly rows for week_start "2026-11-09": the second insert with .onConflictDoNothing() leaves 1 row;
     two start rows: same; goal_change rows for "2026-11-25" twice via onConflictDoUpdate({ target: [userId, effectiveFrom],
     targetWhere: sql`kind = 'goal_change'`, set: { targetKcal } }) → 1 row with the second targetKcal; goal_change on another day → 2 rows;
     ids increase in insertion order; inputs jsonb round-trips { readyFrom: "2026-11-23", weightKg: 80 }; undoneAt defaults to null;
     weekly rows with status "recheck" (week_start 2026-11-16) and "intake_off" (2026-11-23) insert; status "held" rejects */
});
it("keeps one intake answer per user and week, and one waist per user and local day", async () => {
  /* intakeReports { weekStart: "2026-11-16", answer: "more" } → select returns weekStart "2026-11-16" (string);
     onConflictDoUpdate on [userId, weekStart] set { answer: "about" } → 1 row, answer "about"; answer "maybe" rejects;
     waistLogs { day: "2026-11-02", cm: 88.5 } → cm 88.5 (number); same (user, day) again rejects; onConflictDoUpdate on
     [userId, day] replaces cm; cm 9.9 and 300.1 reject */
});
// training-schema.test.ts ("stores screening jsonb … cascades everything …"): before db.delete(users) insert
// { userId, day: "2026-11-02", kg: 80, status: "ok" } into weighIns, one energyTargets row (kind "start",
// weekStart/effectiveFrom/largeChangeDay "2026-11-02", targetKcal 2360, maintenanceKcal 2801, status "calibrating",
// goal "lose", ratePctPerWeek 0.5, inputs { weightKg: 80 }), { userId, weekStart: "2026-11-02", answer: "about" } into
// intakeReports and { userId, day: "2026-11-02", cm: 88 } into waistLogs; then add the four tables to the cascade list
// (all empty after the delete, so a missing onDelete: "cascade" fails the test)
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/db test part2-schema`.
- [ ] **Step 3: Viết schema, ghép vào `schema`, chạy `pnpm --filter @forge/db db:generate --name part2_targets`; đọc `0006_part2_targets.sql` để chắc có partial unique index (`WHERE "kind" = 'weekly'` …).**
- [ ] **Step 4: Chạy `pnpm --filter @forge/db test` (gồm `migrations.test.ts`) thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(db): add weigh-ins, energy targets, intake reports and waist logs tables`

### Task 8: API: cân nặng, vòng eo, chỉ tiêu hôm nay, tự báo ăn và Hoàn tác

**Files:**
- Create: `apps/api/src/nutrition/targets.ts`, `apps/api/src/routes/nutrition.ts`
- Modify: `apps/api/src/app.ts` (`app.route("/api", nutritionRoutes(deps))` trước `serveWeb`)
- Create: `apps/api/test/part2-fixtures.ts` (`USER_A`, `kgAt`, `seedDays`, `adjustedOn1123`; Task 10 dùng lại)
- Test: `apps/api/test/nutrition.test.ts`

**Interfaces:**
- **Consumes:** Task 3–5 (`EnergyContext`, `nutritionLimits`, `ageFrom`, `localDate`, `weekStartLocal`, `addDays`, `daysBetween`, `currentWeight`, `weightTrend`, `trendRate`, `outlierRef`, `isOutlier`, `latestWaist`, `waistToConfirm`, `WaistLog`, `WaistResult`, `startRecord`, `needsGoalChange`, `goalChangeRecord`, `evaluateWeek`, `targetsView`, `TodayTargets`, `IntakeAnswer`); Task 7 (bảng); `requireUser`, `requireNotBlocked`, `readBody`.
- **Produces:**
  - `loadTargets(db: Db, userId: string, now: Date): Promise<TodayTargets>`. Task 10 dùng lại hàm này.
  - `undoThisWeek(db: Db, userId: string, now: Date): Promise<TodayTargets>`. Không có gì để hoàn tác thì ném `HTTPException(409, { message: "Không có thay đổi nào để hoàn tác" })`.
  - `answerIntake(db: Db, userId: string, now: Date, answer: IntakeAnswer): Promise<TodayTargets>`. Câu hỏi chưa được hỏi (`intake === null`) thì ném `HTTPException(409, { message: "Chưa có tuần nào để hỏi" })`.
  - Ánh xạ dòng DB sang engine: `undone: row.undoneAt !== null`; thứ tự theo `id` tăng dần; câu trả lời thành `Record<weekStart, answer>`.
- **Route** (mỗi route qua `requireUser`, `requireNotBlocked`):

  | Route | Body | Trả về |
  |---|---|---|
  | `GET /api/targets/today` | — | `TodayTargets` |
  | `POST /api/targets/undo` | `{}` | `TodayTargets`, hoặc 409 |
  | `POST /api/weigh-ins` | `{ kg: number, confirm?: boolean }` | `{ weighIn: WeighIn, refKg: number }` |
  | `PUT /api/intake` | `{ answer: "less" \| "about" \| "more" }` | `TodayTargets`, hoặc 409 |
  | `POST /api/waist` | `{ cm: number, confirm?: boolean }` | `WaistResult` (Task 4) |

  Với `POST /api/weigh-ins`:
  - `kg` ngoài 30–250 trả 422 `{ error: "invalid", message: "Cân nặng phải từ 30 đến 250 kg" }`;
  - `day = localDate(now)`;
  - `refKg = outlierRef(các lần cân của ngày trước, day, profile.weightKg)`, trả về làm tròn 0,1;
  - `status`: `isOutlier` thì `confirm ? "confirmed" : "excluded"`, ngược lại `"ok"`;
  - upsert theo (user, day).

  Với `PUT /api/intake`: `answer` lạ trả 422; ngược lại `answerIntake(db, userId, now, answer)`.

  Với `POST /api/waist` (đọc `profiles.waist_cm` làm mốc khi chưa có số đo nào; chưa có hồ sơ thì mốc là `null`, không trả 409):
  - `cm` ngoài 10–300 trả 422 `{ error: "invalid", message: "Vòng eo phải từ 10 đến 300 cm" }`;
  - `day = localDate(now)`; `previous = waistToConfirm(mọi số đo eo, day, cm, profile.waistCm)`;
  - `previous` khác null và không có `confirm: true` thì không ghi gì, trả `{ saved: false, previous }`;
  - ngược lại upsert theo (user, day) và trả `{ saved: true, waist: { day, cm } }`.
- **`loadTargets`, đúng thứ tự:**
  1. Đọc hồ sơ (thiếu thì 409 "Cần điền hồ sơ trước"), `limits` và `answers` của lượt sàng lọc mới nhất (`nutritionLimits`), mọi lần cân (theo ngày), mọi số đo eo (theo ngày), mọi câu trả lời trong `intake_reports` (thành `intake`) và mọi dòng `energy_targets` (theo `id`).
  2. `today = localDate(now)`, `m = weekStartLocal(now)`.
  3. `ctxNow = { sex, age: ageFrom(birthYear, now), heightCm, weightKg: currentWeight(weighIns, profile.weightKg), waistCm: latestWaist(waistLogs, profile.waistCm), jobActivity, daysPerWeek, minutesPerSession, goal, ratePctPerWeek, level, limits }`.
  4. Chưa có dòng nào: chèn `startRecord(ctxNow, today)` bằng `.onConflictDoNothing()`, rồi đọc lại.
  5. Ngược lại, nếu `needsGoalChange`: upsert `goalChangeRecord(records, ctxNow, today)` bằng `onConflictDoUpdate({ target: [userId, effectiveFrom], targetWhere: kind = 'goal_change', set: { targetKcal, status, goal, ratePctPerWeek, inputs } })`, rồi đọc lại.
  6. Nếu không dòng nào (kể cả dòng đã hoàn tác) có `weekStart === m`: chèn `evaluateWeek({ monday: m, records, weighIns, ctx: weekCtx, intake })` bằng `.onConflictDoNothing()`, rồi đọc lại. `weekCtx = { ...ctxNow, weightKg: round2(currentWeight(lần cân có day < m, profile.weightKg)) }`.
  7. Trả `{ ...targetsView({ records, ctx: ctxNow, today }), day: today, weighIn, trendKg, rateKgPerWeek, intake }`, trong đó:
     - `weighIn` là lần cân của hôm nay, hoặc null;
     - `trendKg` là điểm xu hướng cuối, làm tròn 0,1, hoặc null;
     - `rateKgPerWeek` lấy từ `trendRate`, làm tròn 0,01, hoặc null;
     - `intake = { week: addDays(m, −7), answer: câu trả lời đã lưu cho tuần đó ?? null }` khi `records` có dòng `weekly` với `weekStart === m` (kể cả đã hoàn tác) và `status` của view khác `paused_screening`; ngược lại `null`.

     Khi có xu hướng, nối thêm `weight.trend` `{ trendKg, direction, rateKg }` vào `reasons`; bỏ `direction`/`rateKg` khi tốc độ null hoặc |tốc độ| < 0,01.
- **`undoThisWeek`:** dòng mới nhất (theo `id`) phải là dòng `weekly` của `m` có status `adjusted`.
  - Nếu chưa hoàn tác: `(await loadTargets(db, userId, now)).undoable` phải là true, rồi mới đặt `undoneAt = now`. Chỉ tiêu bị kẹp lại khi đọc (ví dụ vừa sàng lọc mang thai) thì `undoable` là false: trả 409.
  - Nếu đã hoàn tác rồi: không làm gì và vẫn trả 200.
  - Không thoả: trả 409.
  - Cuối cùng trả `loadTargets(...)`.
- **`answerIntake`, đúng thứ tự:**
  1. `before = await loadTargets(db, userId, now)` (bảo đảm dòng của tuần này đã có); `before.intake === null` thì 409.
  2. Upsert `intake_reports` theo (user, `before.intake.week`) với `answer`.
  3. Đọc lại `records`. Nếu dòng mới nhất (theo `id`) là dòng `weekly` có `weekStart === m` và `undoneAt === null`: tính `evaluateWeek({ monday: m, records: records bỏ dòng đó, weighIns, ctx: weekCtx, intake })` (như bước 6), rồi `update` đúng dòng đó các cột `targetKcal, maintenanceKcal, prevTargetKcal, status, largeChangeDay, goal, ratePctPerWeek, inputs`. Ngược lại chỉ lưu câu trả lời. Từ ruling P4, "Gần đúng" cũng có thể đổi dòng (mép trên mở, `inputs.intake = "about"`), không chỉ "Ít hơn"/"Nhiều hơn"; đổi qua lại vẫn cho cùng kết quả vì lần tính lại bỏ chính dòng đó khỏi `records`.
  4. Trả `loadTargets(db, userId, now)`.

- [ ] **Step 1: Viết test lỗi.** Hồ sơ mẫu `USER_A`: nam, `birthYear` 1996, 175 cm, 80 kg, eo 88, `sedentary`, lose 0,5, `intermediate`, 4 × 60. Lần cân chèn thẳng bằng `db.insert(weighIns)` (test PGlite dễ quá thời gian chờ khi chạy cả bộ: chèn thẳng, không nâng `testTimeout`).

```ts
// apps/api/test/part2-fixtures.ts (shared with Task 10)
export const USER_A = { sex: "male", birthYear: 1996, heightCm: 175, weightKg: 80, waistCm: 88, neckCm: null, jobActivity: "sedentary",
  goal: "lose", ratePctPerWeek: 0.5, level: "intermediate", daysPerWeek: 4, minutesPerSession: 60, preferredTime: null, gymHasAc: null };
// kg on day i after 2026-11-02 when eating 2360 at true maintenance 2500 (matches Task 5's W2/W10 data)
export const kgAt = (i: number) => Math.round((80 - (140 * i) / 7700) * 1000) / 1000;
export const seedDays = (db: Db, userId: string, from: string, n: number) =>
  db.insert(weighIns).values(Array.from({ length: n }, (_, k) => {
    const day = addDays(from, k);
    return { userId, day, kg: kgAt(daysBetween("2026-11-02", day)), status: "ok" as const };
  }));
export async function adjustedOn1123() { /* setupApp; authed; PUT USER_A; for Mondays 11-02, 11-09, 11-16, 11-23: seed the 7 days before each
  Monday (none before 11-02, then 11-02..11-08, …), set clock.now = Monday 01:00Z, GET /api/targets/today; return { app, db, clock, u } */ }

// apps/api/test/nutrition.test.ts
it("starts a user at 2360 kcal and 160 g protein", async () => {
  /* clock 2026-11-02T01:00:00Z → targetKcal 2360, maintenanceKcal 2801, macros.proteinG 160, fatG 71, carbG 270,
     status "calibrating", weighIn null, trendKg null, intake null; one energy_targets row kind "start" */
});
it("evaluates the new week once at Monday 00:00 +07, even for parallel requests", async () => {
  /* start at 2026-11-02T01:00Z; clock 2026-11-08T16:59:00Z → GET → no weekly row; clock 2026-11-08T17:00:00Z →
     await Promise.all([u.get(p), u.get(p)]) → exactly one row kind "weekly", week_start "2026-11-09", status "calibrating" */
});
it("adjusts to 2240 after two weeks of weigh-ins and lets the user undo it", async () => {
  /* adjustedOn1123() → body: targetKcal 2240, weekChange { fromKcal: 2360, toKcal: 2240, undone: false }, undoable true;
     POST /api/targets/undo → targetKcal 2360, undoable false; POST again → 200, same; GET → still 2360 (no re-evaluation);
     seed 11-23..11-29, clock 2026-11-30T01:00Z, GET → targetKcal 2240 again */
});
it("applies a goal change the same day, outside the ±150 step, and blocks undo", async () => {
  /* adjustedOn1123(); clock 2026-11-25T03:00Z; PUT { ...USER_A, goal: "recomp", ratePctPerWeek: 0 } → GET → targetKcal 2680,
     status "calibrating", undoable false, weekChange null; POST undo → 409 { message: "Không có thay đổi nào để hoàn tác" };
     PUT USER_A again the same day → GET → targetKcal 2240; exactly one goal_change row, effective_from "2026-11-25" */
});
it("drops the deficit at the next request after a pregnancy screening", async () => {
  /* start at 11-02 (2360); POST /api/screening { answers: { age: 30, exercisesRegularly: true, knownDisease: false, symptoms: false,
     pregnantOrBreastfeeding: true, insulinOrSulfonylurea: false, kidneyDisease: false }, attestedClearance: false } →
     GET → targetKcal 2800, maintenanceKcal 2801, status "paused_screening", reasons contain ruleId "safety.limits" */
});
it("keeps the mild cap after an exercise clearance", async () => {
  /* start at 11-02; POST /api/screening { answers: { age: 30, exercisesRegularly: true, knownDisease: true, symptoms: false,
     pregnantOrBreastfeeding: false, insulinOrSulfonylurea: true, kidneyDisease: false }, attestedClearance: true } →
     GET → targetKcal 2580 (the clearance stored deficitCapMild false; the insulin answer still caps the deficit at 0.25 %/week) */
});
it("treats a missing or malformed screening as no limits", async () => {
  /* insert screenings { answers: {}, status: "clear", limits: [] } → GET → targetKcal 2360 */
});
it("stores a 06:30 weigh-in on the local day and replaces a same-day re-entry", async () => {
  /* clock 2026-11-02T23:30:00Z; POST { kg: 80.4 } → weighIn { day: "2026-11-03", kg: 80.4, status: "ok" };
     POST { kg: 80.2 } → one weigh_ins row, kg 80.2 */
});
it("asks before accepting a weight far from the profile, and keeps the answer", async () => {
  /* POST { kg: 70.5 } → weighIn.status "excluded", refKg 80; POST { kg: 70.5, confirm: true } → "confirmed";
     GET targets → weighIn.status "confirmed" */
});
it("rejects weights outside 30–250 kg", async () => {
  /* 29.9 and 250.5 → 422 { error: "invalid", message: "Cân nặng phải từ 30 đến 250 kg" } */
});
it("holds this week's change after an off-target answer about last week, and a later answer restores it", async () => {
  /* adjustedOn1123() (clock 2026-11-23T01:00Z) → intake { week: "2026-11-16", answer: null };
     PUT /api/intake { answer: "more" } → targetKcal 2360, status "intake_off", weekChange null, undoable false,
     intake { week: "2026-11-16", answer: "more" }, reasons contain { ruleId: "checkin.intake", params: { intake: "nhiều hơn" } };
     PUT { answer: "about" } → targetKcal 2240, status "adjusted", undoable true; exactly one weekly row for 2026-11-23,
     whose inputs now carry intake "about" (ruling P4: this is what lets a later week pass the upper edge) */
});
it("leaves the off-target week out of the next window", async () => {
  /* adjustedOn1123(); PUT /api/intake { answer: "more" }; seed 11-23..11-29; clock 2026-11-30T01:00Z; GET →
     targetKcal 2360, status "calibrating", reasons contain { ruleId: "checkin.calibrating", params: { readyFrom: "2026-12-07" } } */
});
it("asks only once this week has a weekly row, and never redoes an undone change", async () => {
  /* new user, clock 2026-11-02T01:00Z → GET → intake null; PUT /api/intake { answer: "less" } → 409 { message: "Chưa có tuần nào để hỏi" };
     PUT { answer: "nope" } → 422;
     adjustedOn1123(); POST /api/targets/undo; PUT { answer: "more" } → targetKcal 2360, weekChange { undone: true },
     intake.answer "more"; the 11-23 weekly row still has status "adjusted" and undone_at set */
});
it("only stores an answer given after a goal change", async () => {
  /* adjustedOn1123(); clock 2026-11-25T03:00Z; PUT { ...USER_A, goal: "recomp", ratePctPerWeek: 0 }; PUT /api/intake { answer: "more" } →
     targetKcal 2680, status "calibrating", intake { week: "2026-11-16", answer: "more" }; the 2026-11-23 weekly row still has
     status "adjusted" and targetKcal 2240; intake_reports has one row for 2026-11-16 */
});
it("stores one waist per local day and asks before a jump of more than 3 cm within 35 days", async () => {
  /* clock 2026-11-02T01:00Z; POST /api/waist { cm: 88 } → { saved: true, waist: { day: "2026-11-02", cm: 88 } };
     clock 2026-11-10T01:00Z; POST { cm: 84.5 } → { saved: false, previous: { day: "2026-11-02", cm: 88 } } and still one waist_logs row;
     POST { cm: 84.5, confirm: true } → { saved: true, waist: { day: "2026-11-10", cm: 84.5 } };
     POST { cm: 85 } (3 cm from 11-02, not more) → saved; one row for 2026-11-10 with cm 85 */
});
it("rejects a waist outside 10–300 cm", async () => {
  /* 9.9 and 300.5 → 422 { error: "invalid", message: "Vòng eo phải từ 10 đến 300 cm" } */
});
it("uses the newest waist log for the lean check", async () => {
  /* PUT { ...USER_A, weightKg: 68, waistCm: 85 } (BMI 22.2, WHtR 0.486: not lean) → GET → targetKcal 2240,
     macros { proteinG: 136, proteinGPerKg: 2 }; POST /api/waist { cm: 80 } → { saved: false, previous: { day: null, cm: 85 } } (no log yet: compared with the profile);
     POST { cm: 80, confirm: true } → GET → macros { proteinG: 163, proteinGPerKg: 2.4 } (WHtR 0.457: lean); profiles.waist_cm is still 85 */
});
it("guards the routes", async () => {
  /* no cookie → 401 on all five; no profile → 409 on GET targets/today, POST weigh-ins and PUT intake;
     screening age 17 → 403 { error: "blocked" } */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/api test nutrition`.
- [ ] **Step 3: Viết `targets.ts` và `nutrition.ts`; mount.**
- [ ] **Step 4: Chạy test thấy qua; `pnpm --filter @forge/api test`, `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(api): serve daily targets, weigh-ins, waist logs, the intake check and weekly undo`

### Task 9: API: `GET /api/week`

**Files:**
- Create: `apps/api/src/routes/week.ts`
- Modify: `apps/api/src/training/assemble.ts` (mở rộng giá trị trả), `apps/api/src/app.ts` (mount)
- Test: `apps/api/test/week.test.ts`

**Interfaces:**
- **Consumes:** Task 6a (`projectSlots`, `slotsLeft`, `projectWeek`, `weekVolume`, `WeekOverview`); `exerciseById`; `TEMPLATES`; `localDate`, `localMidnight`, `addDays`, `weekStartLocal`.
- **Produces:**
  - `loadEngineInputs` trả thêm, các caller cũ không đổi:

    ```ts
    { next, input, cycleSlotKey: string | null, sessions: AssembledSession[] }
    export interface AssembledSession { id: string; slotKey: string; status: "in_progress" | "done" | "abandoned";
      startedAt: Date; finishedAt: Date | null; plan: PlannedSession; logs: SetLog[] }
    ```

    `sessions` là mảng `all` sẵn có, cũ trước. `cycleSlotKey` là `cycleSession?.slotKey ?? null`.
  - `GET /api/week` trả `WeekOverview`.
- **Cách ghép, đúng thứ tự:**
  1. `weekStart = weekStartLocal(now)`; `from = localMidnight(weekStart)`; `to = localMidnight(addDays(weekStart, 7))`.
  2. `thisWeek` = các buổi có `weekStartLocal(startedAt) === weekStart` và `status !== "in_progress"`.
  3. `done` = số buổi `done` trong `thisWeek`.
  4. `slots = TEMPLATES[input.templateKey].slots`.
  5. `keys = projectSlots({ templateKey, cycleSlotKey, next, count: slotsLeft({ slots: slots.length, done, now }), now })`.
  6. `plans = projectWeek(input, keys)`.
  7. `sessions` = các buổi của `thisWeek`, mỗi buổi là `{ slotKey, nameVi: plan.nameVi || tên slot, status, day: localDate(startedAt), minutes: finishedAt ? Math.round((finishedAt − startedAt) / 60000) : plan.estimatedMinutes }`, rồi nối các buổi dự kiến `{ status: "planned", day: null, minutes: estimatedMinutes }`.
  8. `volume = weekVolume({ logs: thisWeek.flatMap((s) => s.logs), plans, byId: exerciseById, from, to, level: input.level })`.
  9. `deload = input.deloadReason ? { ruleId: input.deloadReason } : null`.
  10. `weekTarget = max(1, slots.length − 1)`, giống `/api/stats`; `templateSlots = slots.length`.

- [ ] **Step 1: Viết test lỗi** (helper `ready()` của file: PUT hồ sơ 4 buổi `intermediate`, PUT mọi id trong `EQUIPMENT`, POST program; buổi tập chèn thẳng như `seed()` ở `next-session.test.ts`)

```ts
it("plans the whole week for a brand-new user", async () => {
  /* clock 2026-10-28T05:00Z (Wed) → sessions = 4 planned, slotKeys ["upper_a","lower_a","upper_b","lower_b"], day null,
     minutes > 0; weekTarget 3; templateSlots 4; deload null; volume chest { done: 0, min: 10, max: 16 } with planned > 0 */
});
it("shows a done session with its real minutes and plans the rest", async () => {
  /* done upper_a 2026-10-26T01:00Z → 01:58Z with 3 working bench sets → sessions[0] { slotKey "upper_a", status "done",
     day "2026-10-26", minutes 58 }, then planned ["lower_a","upper_b","lower_b"]; chest.done 3 */
});
it("lists an abandoned session without counting it and hides one in progress", async () => {
  /* abandoned upper_a on Mon + in_progress lower_a on Tue → sessions[0].status "abandoned"; no in_progress entry;
     4 planned entries follow (min(4 − 0, 5 days left on Wed)) */
});
it("plans only one session on Sunday", async () => {
  /* clock 2026-11-01T05:00Z, nothing done this week → exactly 1 planned */
});
it("guards the route", async () => { /* 401; 409 without a profile; 409 "Chưa có chương trình tập" without a program; 403 blocked */ });
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/api test week`.
- [ ] **Step 3: Mở rộng `loadEngineInputs`, viết `week.ts`, mount.**
- [ ] **Step 4: Chạy `pnpm --filter @forge/api test` (gồm `next-session.test.ts`) thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(api): serve the training week overview`

### Task 10: API: `GET /api/progress`

**Files:**
- Modify: `apps/api/src/routes/progress.ts` (thêm `.get("/progress", requireUser(deps), requireNotBlocked(deps), …)`)
- Test: `apps/api/test/progress.test.ts` (thêm test)

**Interfaces:**
- **Consumes:** `loadTargets` (Task 8); `USER_A`, `seedDays`, `adjustedOn1123` từ `apps/api/test/part2-fixtures.ts` (Task 8); `loadEngineInputs` mở rộng (Task 9); `weightTrend`, `trendRate`, `currentWeight`, `latestWaist`, `WaistLog` (Task 4), `bmi`, `bmiBand`, `e1rmPoints`, `projectionBand` (Task 6b), `buildSession`, `E1RM_GAIN_PCT_4W`, `formatNumberVi`, `TEMPLATES`, `exerciseById`.
- **Produces:** `GET /api/progress` trả `ProgressView` (Task 6b).
- **Cách ghép:**
  1. `targets = await loadTargets(db, userId, now)`; lỗi 409 đi thẳng ra ngoài.
  2. **Cân:** cửa sổ là 84 ngày tới hôm nay (`day ≥ addDays(today, −83)`).
     - `weighIns` = mọi lần cân trong cửa sổ.
     - `trend` = `weightTrend` tính trên mọi lần cân, rồi lọc theo cửa sổ, kg làm tròn 2 chữ số.
     - `rateKgPerWeek` = `trendRate` của toàn chuỗi, làm tròn 0,01.
  3. **Dự báo:** `projection` có khi `targets.hasEstimate`, `status` không phải `paused_screening` hay `recheck` (mức duy trì đang bị kẹp ở mép, không đáng tin để dự báo), và có xu hướng. Khi đó `projectionBand({ trendKg: điểm xu hướng cuối, targetKcal, maintenanceKcal, heightCm, goal })`; ngược lại `null`.
  4. **`body` và `waist`:** `W = currentWeight(..., profile.weightKg)`; `bmi` làm tròn 0,1; `bmiBand(bmi)`.
     - `waist` = mọi số đo trong `waist_logs`, cũ trước (không cắt theo cửa sổ 84 ngày, vì eo đo 2–4 tuần một lần và phải so qua 8–12 tuần).
     - `waistCm = latestWaist(waist, profile.waistCm)`; `waistDay` = ngày của số đo mới nhất, hoặc `null` khi số đến từ hồ sơ.
     - `whtr` = `waistCm` ? eo/chiều cao làm tròn 0,01 : `null`.
  5. **`lifts`:** `loadEngineInputs` lỗi 409 (chưa có chương trình) thì `lifts = []`.
     - Lấy bài của từng mục `main` trong `TEMPLATES[templateKey]` (`itemKey = \`${slot.key}:${i}\``) qua `input.lastExerciseForItem`, bỏ trùng, chỉ giữ bài `e1rmEligible`.
     - `points = e1rmPoints(ex, buổi done trong cửa sổ → { day: localDate(startedAt), sets: logs })`; bỏ bài không có điểm nào.
     - `next`: hiệp đầu của bài đó trong `buildSession(input)` thành `{ loadKg, reps: targetReps, reasons }`, với `reasons` là `reasons` của chính `PlannedExercise` đó (luật đã đặt mức tạ buổi tới); bài không có trong buổi tới thì `null`.
     - `reason = { ruleId: "progress.e1rm_trend", params: { exercise: ex.nameVi, e1rm: điểm cuối } }`.
  6. **`reasons`**, theo thứ tự:
     - `weight.trend`, khi có xu hướng;
     - `progress.weight_band` `{ weeks: 8, low, high }` của phần tử 8 tuần, khi có `projection`;
     - `body.measures` `{ bmi, whtr? }`;
     - `body.waist`, với `{ cm: waistCm }` khi có vòng eo, không params khi không có;
     - `progress.strength_range` `{ level, range: \`${formatNumberVi(lo)}–${formatNumberVi(hi)}%\` }`;
     - goal `gain` thì thêm `progress.lean_gain_range`, goal `lose` thì thêm `progress.cut_expectation`, với `{ rate }` = `ratePct` của lý do `energy.rate` trong `targets.reasons` (tốc độ hiệu lực sau các giới hạn, cùng số với Hôm nay: người gầy 1,0 → 0,7, tăng cân ở trình độ advanced 0,5 → 0,25, `deficitCapMild` → 0,25). Lý do đó không có params (tốc độ hiệu lực bằng 0, ví dụ BMI dưới 18,5) thì bỏ thẻ.

- [ ] **Step 1: Viết test lỗi**

```ts
it("answers a new user with body numbers and no trend or projection", async () => {
  /* USER_A, no weigh-ins, no sessions → weighIns [], trend [], rateKgPerWeek null, projection null,
     body { bmi: 26.1, bmiBand: "obese", whtr: 0.5, waistCm: 88, waistDay: null }, waist [], lifts [],
     reasons contain "progress.cut_expectation" { rate: 0.5 } and { ruleId: "body.waist", params: { cm: 88 } },
     and not "progress.lean_gain_range" */
});
it("reads the newest waist log and lists every log", async () => {
  /* insert waistLogs { day: "2026-11-02", cm: 88 } and { day: "2026-11-20", cm: 86.5 } directly → body { whtr: 0.49,
     waistCm: 86.5, waistDay: "2026-11-20" }, waist [{ day: "2026-11-02", cm: 88 }, { day: "2026-11-20", cm: 86.5 }] */
});
it("projects a band only after the first estimate", async () => {
  /* after the 11-23 adjustment (same seeding as Task 8's adjustedOn1123) → projection weeks [4, 8, 12], projection[1].mid ≈ 76.6 (±0.1),
     reasons contain "progress.weight_band" with weeks 8; at 11-16 (still calibrating) projection null */
});
it("shows a lift's e1RM trend and its next target", async () => {
  /* done upper_a, lower_a, upper_b, lower_b (bench only in upper_a: 60×8 RIR 2; upper_a also logs barbell-row 80×8 RIR 2,
     e1RM 106.7, which must not leak into bench). The seeded upper_a `plan` must be a valid
     PlannedSession (isPlannedSession) holding { itemKey: "upper_a:0", exerciseId: "barbell-bench-press", role: "main" },
     otherwise it is read as an empty plan and no main item maps to bench → next session is upper_a →
     lifts has "barbell-bench-press" with points [{ day, e1rm: 80 }] (still 80 with the row logged), next not null with
     reps of length 2 and a reasons array, reason params { exercise: <bench nameVi>, e1rm: 80 } */
});
it("explains lean gain only for a gain goal", async () => { /* goal gain 0.25 → "progress.lean_gain_range" { rate: 0.25 } */ });
it("uses the capped rate", async () => {
  /* PUT { ...USER_A, goal: "gain", ratePctPerWeek: 0.5, level: "advanced" } → reasons contain "progress.lean_gain_range" { rate: 0.25 } */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/api test progress`.
- [ ] **Step 3: Viết route.**
- [ ] **Step 4: Chạy `pnpm --filter @forge/api test` thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(api): serve weight, waist, body and strength progress`

### Task 11: Web: thẻ chỉ tiêu và cân trên Hôm nay, nút ẩn số

**Files:**
- Create: `apps/web/src/components/TargetCard.tsx`, `apps/web/src/components/WeighInSheet.tsx`, `apps/web/src/lib/hideNumbers.ts`
- Modify: `apps/web/src/routes/_app.index.tsx` (`<TargetCard />` ngay sau `<NextSessionCard />`)
- Modify: `apps/web/test/utils.tsx` (chuyển `pathOf`, `bodiesOf`, `calledPaths` từ `onboarding.test.tsx:34-40` sang đây và export; `onboarding.test.tsx` import lại từ `./utils.tsx`)
- Test: `apps/web/test/targets.test.tsx`

**Interfaces:**
- **Consumes:** `TodayTargets`, `WeighIn`, `parseKg`, `isPlausibleWeight`, `formatNumberVi` (engine); `api`, `postJson`, `failureText`; `ModalSheet`, `WhySheet`, `useOnline`; `profileQueryOptions`, `readProfileFlag`.
- **Produces:**
  - `targetsQueryOptions = queryOptions({ queryKey: ["targets", "today"], queryFn: () => api<TodayTargets>("/api/targets/today"), retry: false })`.
  - `hideNumbers.ts`:
    - `useHiddenNumbers(): [hidden: boolean, toggle: () => void]`;
    - `shown(text: string, hidden: boolean): string` trả `"•••"` khi `hidden`;
    - `whyReasons(reasons: Reason[], hidden: boolean): Reason[]` khi `hidden` bỏ hết `params`, nên `explain` bỏ mọi câu chứa `{param}` (số của riêng người dùng). Câu cố định của thẻ và trích dẫn nguồn vẫn hiện, kể cả số trong đó, ví dụ "khoảng 480 kcal mỗi ngày" (NNR 2023), "1.200–1.500 kcal" (AHA/ACC/TOS) hay "7.700 kcal mỗi kg" (`forge(…)` của `energy.rate`).

    Cờ nằm ở localStorage key `forge.hideNumbers` ("1" = ẩn). Mọi lần đọc/ghi bọc try/catch. Các component đồng bộ với nhau qua `useSyncExternalStore`.
  - `TargetCard()`:
    - chép `waitForProfile` của `NextSessionCard` (người mới chưa có cờ thì chờ hồ sơ);
    - trả `null` khi `!online || isError || !data`.
  - `WeighInSheet({ today: WeighIn | null, onClose })`:
    - ô `type="text" inputMode="decimal" autoComplete="off"`;
    - hợp lệ khi `parseKg` khác null và `isPlausibleWeight`;
    - lưu xong thì `invalidateQueries({ queryKey: ["targets"] })` và `invalidateQueries({ queryKey: ["progress"] })`.
- **Câu chữ (test ghim)** — mọi số đi qua `shown(...)`:

  | Chỗ | Câu chữ |
  |---|---|
  | Card header | "Chỉ tiêu hôm nay" |
  | Dòng chính | `${targetKcal} kcal · ${proteinG} g đạm`; khi `macros.proteinGPerKg === 0.8` (bệnh thận) thì `${targetKcal} kcal · tối đa ${proteinG} g đạm` |
  | Macro | `Béo ${fatG} g · tinh bột ${carbG} g · chất xơ ${fiberG > fiberMinG ? \`${fiberMinG}–${fiberG}\` : fiberMinG} g` |
  | Status `calibrating`/`few_weighins`/`too_little_data` | "Đang hiệu chỉnh theo cân nặng của bạn." |
  | Status `paused_screening` | "Chỉ tiêu giữ ở mức duy trì theo kết quả sàng lọc sức khỏe." |
  | Status `intake_off` | "Chỉ tiêu giữ nguyên theo câu trả lời của bạn về tuần qua." |
  | Status `recheck` | "Forge nhờ bạn kiểm tra lại cách ăn và cách cân trước khi chỉnh tiếp." |
  | `weekChange` chưa hoàn tác | `Chỉ tiêu mới từ thứ Hai: ${toKcal} kcal (trước ${fromKcal} kcal).` |
  | `fast_loss` | "Bạn đang giảm cân nhanh hơn mức nên có. Giảm chậm lại giúp giữ cơ và sức tập." |
  | `at_floor` | "Chỉ tiêu đang ở mức sàn an toàn. Nếu thấy mệt, hãy chọn tốc độ chậm hơn." |
  | `lean_cut` | "Cân nặng của bạn đã khá thấp so với chiều cao. Có thể cân nhắc chuyển sang mục tiêu Thể trạng đẹp." |
  | Đã cân hôm nay | `Cân sáng nay: ${kg} kg`, thêm " (chưa tính, cần xác nhận)" khi `excluded`; nút "Sửa cân hôm nay" |
  | Chưa cân | Nút "Cân hôm nay" |
  | Có xu hướng | `Cân xu hướng: ${trendKg} kg` |
  | Nút | "Vì sao chỉ tiêu này?" (WhySheet với `whyReasons(reasons, hidden)`); "Ẩn số" hoặc "Hiện số" |

  Không có link nào và không có chữ "Tuần này". Mọi nút `type="button"` và có `min-h-11`.
- **WeighInSheet:**

  | Chỗ | Câu chữ |
  |---|---|
  | `ModalSheet` label | "Cân hôm nay" |
  | Hướng dẫn | "Cân buổi sáng, sau khi đi vệ sinh và trước khi ăn. Nên cân ít nhất 4 ngày mỗi tuần." |
  | Nhãn ô | "Cân nặng (kg)" |
  | Lỗi (chỉ hiện khi đã gõ) | "Nhập cân nặng từ 30 đến 250 kg, ví dụ 62,5." |
  | Nút gửi | "Lưu cân nặng" |
  | Khi `weighIn.status === "excluded"` | `Số này lệch nhiều so với cân tham chiếu (${refKg} kg). Cân tham chiếu là xu hướng cân; khi chưa có xu hướng thì là trung bình các lần cân trước, hoặc cân trong hồ sơ. Nếu đúng là số trên cân, hãy xác nhận; nếu không, hãy cân lại.`; nút "Đúng, dùng số này" (POST lại với `confirm: true`) và "Cân lại" (xoá ô) |
  | Nút đóng | "Đóng" |
  | Lỗi gửi | `failureText(err, "Không lưu được cân nặng.")` |

- [ ] **Step 1: Viết test lỗi**

```ts
const TARGETS: TodayTargets = { day: "2026-11-02", targetKcal: 2360, maintenanceKcal: 2801, status: "calibrating",
  macros: { proteinG: 160, proteinGPerKg: 2, proteinPerMealG: 32, fatG: 71, carbG: 270, fiberG: 33, fiberMinG: 21 },
  weekChange: null, undoable: false, hasEstimate: false, warnings: [], weighIn: null, trendKg: null, rateKgPerWeek: null, intake: null,
  reasons: [{ ruleId: "energy.maintenance", params: { kcal: 2801, prior: 2801, rmr: 1750, pal: 1.6, low: 2710, high: 2810 } }] };
it("shows today's calories, protein and the weigh-in button", async () => {
  /* mockFetch targets → "2360 kcal · 160 g đạm", "Béo 71 g · tinh bột 270 g · chất xơ 21–33 g",
     "Đang hiệu chỉnh theo cân nặng của bạn.", button "Cân hôm nay" */
});
it("hides the card on a server error and when offline", async () => { /* 500 → no "Chỉ tiêu hôm nay"; navigator.onLine false → none */ });
it("says why the target is held", async () => {
  /* status "intake_off" → "Chỉ tiêu giữ nguyên theo câu trả lời của bạn về tuần qua.";
     status "recheck" → "Forge nhờ bạn kiểm tra lại cách ăn và cách cân trước khi chỉnh tiếp."; the card has no "Tuần qua bạn ăn" question */
});
it("never says 'Tuần này' on Hôm nay", async () => {
  /* targets with weekChange { fromKcal: 2360, toKcal: 2240, undone: false } → "Chỉ tiêu mới từ thứ Hai: 2240 kcal (trước 2360 kcal).";
     queryByText(/Tuần này/) is null, also after opening "Vì sao chỉ tiêu này?" */
});
it("logs a weigh-in typed with a decimal comma", async () => {
  /* click "Cân hôm nay"; type "79,6" in "Cân nặng (kg)"; click "Lưu cân nặng" → bodiesOf(POST /api/weigh-ins) [{ kg: 79.6 }];
     /api/targets/today fetched again */
});
it("asks to confirm a far-off weight and sends confirm on yes", async () => {
  /* POST answers { weighIn: { day, kg: 70.5, status: "excluded" }, refKg: 80 } → text with "(80 kg)"; click "Đúng, dùng số này" →
     second body { kg: 70.5, confirm: true } */
});
it("refuses 25 kg without calling the server", async () => { /* "25" → error text shown; no POST */ });
it("hides the user's own calorie and kg numbers, also inside Vì sao", async () => {
  /* click "Ẩn số" → the card's textContent has no /\d/; button reads "Hiện số"; open "Vì sao chỉ tiêu này?" →
     dialog textContent contains "Mức duy trì" (the card still renders) and none of the fixture's own numbers
     (not.toMatch(/2801|2710|2810|1750|1,6/)); fixed card text and citations may keep numbers such as "480 kcal";
     re-render keeps it hidden (localStorage "forge.hideNumbers" = "1") */
});
it("waits for the profile check before asking a brand-new user's targets", async () => {
  /* as onboarding.test.tsx:334 → calledPaths does not contain "/api/targets/today" */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test targets`.
- [ ] **Step 3: Viết `hideNumbers.ts`, `TargetCard.tsx`, `WeighInSheet.tsx`; gắn vào Hôm nay.**
- [ ] **Step 4: Chạy `pnpm --filter @forge/web test` (gồm `today`, `media-motivation`, `onboarding`) thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(web): show daily targets and the morning weigh-in on Hôm nay`

### Task 12: Web: màn "Tuần này"

**Files:**
- Create: `apps/web/src/routes/_app.tuan-nay.tsx`, `apps/web/src/components/CheckinBlock.tsx`
- Modify: `apps/web/src/routes/_app.index.tsx` (link "Kế hoạch tuần" tới `/tuan-nay`, đặt trước "Cài đặt", class `mb-4 block min-h-11 py-2 text-center text-accent underline`), `apps/web/src/routeTree.gen.ts` (sinh lại), `apps/web/test/today.test.tsx` (test "keeps the Hôm nay links and buttons" thêm link mới), `apps/web/src/routes/_app.tap.$sessionId.tsx` (`endSession`: cạnh `invalidateQueries` của `statsQueryOptions.queryKey`, thêm `void queryClient.invalidateQueries({ queryKey: ["week"] })` và `void queryClient.invalidateQueries({ queryKey: ["progress"] })`, để buổi vừa xong hiện trên Tuần này và Tiến độ)
- Test: `apps/web/test/week.test.tsx`

**Interfaces:**
- **Consumes:** `targetsQueryOptions`, `useHiddenNumbers`, `shown`, `whyReasons` (Task 11); `WeekOverview`, `TodayTargets`, `IntakeAnswer`, `formatNumberVi` (engine); `MUSCLE_VI` (content); `postJson`, `putJson`, `failureText`, `ApiError`, `WhySheet`, `useOnline`; `flushOutbox` (`data/outbox.ts`).
- **Produces:**
  - `weekQueryOptions = queryOptions({ queryKey: ["week"], queryFn: async () => { await flushOutbox().catch(() => {}); return api<WeekOverview>("/api/week"); }, retry: false })`. Đẩy outbox trước như `StreakCard`, `NextSessionCard` và `data/records.ts`, để buổi vừa xong (còn nằm trong outbox) được tính là done chứ không bị chiếu lại thành "dự kiến".
  - `CheckinBlock()`: "Hoàn tác" gọi `postJson<TodayTargets>("/api/targets/undo", {})` rồi `setQueryData(targetsQueryOptions.queryKey, res)`. Lỗi 409 (`err instanceof ApiError && err.status === 409`, ví dụ app mở qua 00:00 thứ Hai hoặc đã đổi mục tiêu ở máy khác) thì `invalidateQueries({ queryKey: ["targets"] })` thay vì báo lỗi máy chủ.
  - Khi `targets.intake !== null`, `CheckinBlock` hiện câu hỏi tự báo ăn: một `<fieldset>` với `<legend>` là câu hỏi và ba nút `type="button"`, `min-h-11`, `aria-pressed={intake.answer === giá trị}`. Bấm thì `putJson<TodayTargets>("/api/intake", { answer })` rồi `setQueryData(targetsQueryOptions.queryKey, res)`. Lỗi 409 thì invalidate `["targets"]`.
- **Câu chữ (test ghim):**

  | Chỗ | Câu chữ |
  |---|---|
  | `<h1>` | "Kế hoạch tuần" (trùng chữ link trên Hôm nay; final review UX-8) |
  | Vùng check-in (`<section aria-label="Calo tuần này">`), `weekChange` chưa hoàn tác (`adjusted`, hoặc `recheck` nâng chỉ tiêu) | `Chỉ tiêu calo tuần này: ${toKcal} kcal (trước ${fromKcal} kcal).` và nút "Hoàn tác" khi `undoable` |
  | Đã hoàn tác | `Đã giữ chỉ tiêu cũ: ${fromKcal} kcal.` |
  | Hoàn tác lỗi 409 | invalidate `["targets"]` và hiện "Không còn thay đổi nào để hoàn tác." |
  | Hoàn tác lỗi khác | `failureText(err, "Không hoàn tác được.")` |
  | `on_track` | `Chỉ tiêu tính lại gần như không đổi nên Forge giữ ${targetKcal} kcal.` (không hiện khi `surplusHeld`; khi đó là câu mời "Gần đúng" của Điều chỉnh mục 14) |
  | Status hiệu chỉnh | "Đang hiệu chỉnh: Forge cần thêm dữ liệu cân trước khi chỉnh calo." |
  | `paused_screening` | "Chỉ tiêu giữ ở mức duy trì theo kết quả sàng lọc sức khỏe." |
  | Câu hỏi (`<legend>`), khi `intake !== null` | "Tuần qua bạn ăn so với chỉ tiêu thế nào?"; nút "Ít hơn" (`less`), "Gần đúng" (`about`), "Nhiều hơn" (`more`) |
  | Chưa trả lời (`intake.answer === null`) | "Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu." Mục tiêu tăng cân thêm ", nhưng không cho ăn dư quá 10% trên ước tính theo công thức" trước dấu chấm (Điều chỉnh mục 14). |
  | `intake_off`, trả lời `less` | `Cảm ơn bạn đã cho biết. Forge giữ chỉ tiêu ${targetKcal} kcal tuần này. Ăn đủ chỉ tiêu giúp giữ cơ và sức tập.` ("tăng cơ" thay "giữ cơ" khi mục tiêu là tăng cân, Điều chỉnh mục 14) |
  | `intake_off`, trả lời `more` | `Cảm ơn bạn đã cho biết. Forge giữ chỉ tiêu ${targetKcal} kcal tuần này; tuần nào ăn gần đúng chỉ tiêu, Forge sẽ chỉnh tiếp.` |
  | `recheck` | Dòng đậm "Kiểm tra lại", rồi `Mức duy trì Forge tính từ cân nặng đã chạm mép khoảng quanh ước tính theo công thức, nên Forge dừng ở mép đó; chỉ tiêu hiện là ${targetKcal} kcal. Hãy xem lại: tuần qua bạn ăn có gần đúng chỉ tiêu không, và có cân buổi sáng đều không?` (không có chữ số ngoài `targetKcal`, để chế độ ẩn số không lộ số) |
  | `recheck` ở mép trên (lý do `checkin.recheck` có `edge === "trên"`), khi `intake !== null` và `intake.answer !== "about"` | thêm sau câu trên: `Cân cho thấy bạn có thể cần nhiều calo hơn ước tính. Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng": Forge chỉ vượt mép trên của ước tính khi bạn xác nhận như vậy.` (ruling P4; ở mép dưới không có câu này, vì "Gần đúng" không mở mép dưới) |
  | Trả lời lỗi | 409 thì invalidate `["targets"]`; lỗi khác `failureText(err, "Không lưu được câu trả lời.")` |
  | Nút trong vùng check-in | "Vì sao calo tuần này?" (lý do `checkin.*`, `weight.trend`, `safety.limits`); "Ẩn số"/"Hiện số" |
  | Mục "Buổi tập", buổi done | `${nameVi} · đã tập ${thứ} · ${minutes} phút` |
  | Buổi abandoned | `${nameVi} · đã dừng ${thứ}` |
  | Buổi planned | `${nameVi} · dự kiến · khoảng ${minutes} phút` |
  | Dưới danh sách buổi | `Giáo án có ${templateSlots} buổi mỗi tuần; chuỗi tuần tính đạt từ ${weekTarget} buổi.` |
  | Có deload | "Tuần giảm tải" và nút "Vì sao tuần giảm tải?" |
  | Mục "Set mỗi nhóm cơ", mỗi hàng | `${MUSCLE_VI[m]}: ${formatNumberVi(done + planned)} set (đã tập ${formatNumberVi(done)})`, thêm ` · dải ${min}–${max}` khi có dải |
  | Nút của mục set | "Vì sao số set này?" (`[{ ruleId: "volume.band" }]`) |
  | Offline hoặc lỗi | "Cần mạng để xem kế hoạch tuần." |
  | Cuối màn | Link "Về màn Hôm nay" |

  `${thứ}` lấy từ `day`: "thứ Hai" … "thứ Bảy", "Chủ nhật".

- [ ] **Step 1: Viết test lỗi**

```ts
it("lists done and planned sessions with minutes", async () => {
  /* week { sessions: [{ slotKey: "upper_a", nameVi: "Thân trên A", status: "done", day: "2026-10-26", minutes: 58 },
     { slotKey: "lower_a", nameVi: "Thân dưới A", status: "planned", day: null, minutes: 62 }], … } →
     "Thân trên A · đã tập thứ Hai · 58 phút", "Thân dưới A · dự kiến · khoảng 62 phút" */
});
it("shows fractional sets against the band", async () => { /* chest { done: 4.5, planned: 6, min: 10, max: 16 } → "ngực: 10,5 set (đã tập 4,5) · dải 10–16" */ });
it("explains the streak target next to the template count", async () => { /* "Giáo án có 4 buổi mỗi tuần; chuỗi tuần tính đạt từ 3 buổi." */ });
it("shows this week's calorie change and undoes it", async () => {
  /* targets adjusted 2360 → 2240, undoable → click "Hoàn tác" → POST /api/targets/undo → answer with weekChange.undone true →
     "Đã giữ chỉ tiêu cũ: 2360 kcal." and no "Hoàn tác" button */
});
it("refreshes instead of blaming the server when there is nothing to undo", async () => {
  /* targets adjusted 2360 → 2240, undoable; POST /api/targets/undo → 409 { error: "http_error", message: "Không có thay đổi nào để hoàn tác" } →
     text "Không còn thay đổi nào để hoàn tác."; no "Máy chủ đang lỗi"; /api/targets/today fetched again */
});
it("asks how last week's eating compared with the target and sends one tap", async () => {
  /* targets adjusted 2360 → 2240, intake { week: "2026-11-16", answer: null } → group "Tuần qua bạn ăn so với chỉ tiêu thế nào?",
     "Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu."; click "Nhiều hơn" → bodiesOf(fetchMock, "PUT", "/api/intake") [{ answer: "more" }];
     the answer { ...targets, status: "intake_off", targetKcal: 2360, weekChange: null, undoable: false, intake: { week: "2026-11-16", answer: "more" } } →
     "Cảm ơn bạn đã cho biết. Forge giữ chỉ tiêu 2360 kcal tuần này; tuần nào ăn gần đúng chỉ tiêu, Forge sẽ chỉnh tiếp.";
     button "Nhiều hơn" has aria-pressed "true"; no "Hoàn tác" */
});
it("shows Kiểm tra lại at the band edge and no question when it is not asked", async () => {
  /* status "recheck", targetKcal 2110, weekChange null, intake null → "Kiểm tra lại" and the recheck text with "2110 kcal";
     no group "Tuần qua bạn ăn so với chỉ tiêu thế nào?"; status "recheck" with weekChange { fromKcal: 2510, toKcal: 2660, undone: false },
     undoable false → "Chỉ tiêu calo tuần này: 2660 kcal (trước 2510 kcal)." and no "Hoàn tác" */
});
it("invites a 'Gần đúng' answer only at the upper edge", async () => {
  /* status "recheck", targetKcal 3170, reasons contain { ruleId: "checkin.recheck", params: { prior: 2879, low: 2447, high: 3311, edge: "trên" } },
     intake { week: "2026-12-07", answer: null } → text contains 'hãy chọn "Gần đúng"'; same with intake.answer "about" → no such text;
     same with edge "dưới" and intake.answer null → no such text */
});
it("shows the deload week with its reason", async () => { /* deload { ruleId: "deload.scheduled" } → "Tuần giảm tải"; WhySheet title from explain */ });
it("asks for the network when offline or on error", async () => { /* /api/week 500 → "Cần mạng để xem kế hoạch tuần." */ });
it("pushes queued ops before asking for the week", async () => {
  /* one op in db.outbox (as in today.test.tsx "pushes queued ops before asking for the next session"), render /tuan-nay →
     paths.indexOf("/api/sync") >= 0 and paths.indexOf("/api/sync") < paths.indexOf("/api/week") */
});
it("hides calorie numbers in the check-in block", async () => { /* localStorage forge.hideNumbers "1" → within region "Calo tuần này" textContent has no /\d/ */ });
// today.test.tsx: getByRole("link", { name: "Kế hoạch tuần" }) has href "/tuan-nay"
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test week`.
- [ ] **Step 3: Viết route và `CheckinBlock`, thêm hai `invalidateQueries` (`["week"]`, `["progress"]`) vào `endSession`; chạy test web một lần để sinh `routeTree.gen.ts`.**
- [ ] **Step 4: Chạy `pnpm --filter @forge/web test` thấy qua; `pnpm check`, `pnpm typecheck`, `pnpm --filter @forge/web build`.**
- [ ] **Step 5: Commit** `feat(web): add the Tuần này screen with the weekly check-in` (gồm `routeTree.gen.ts`)

### Task 13: Web: màn "Tiến độ" và biểu đồ SVG

**Files:**
- Create: `apps/web/src/routes/_app.tien-do.tsx`, `apps/web/src/components/LineChart.tsx`
- Modify: `apps/web/src/routes/_app.index.tsx` (link "Tiến độ" tới `/tien-do`, ngay sau "Kế hoạch tuần", cùng class), `apps/web/src/routeTree.gen.ts`, `apps/web/test/today.test.tsx`
- Test: `apps/web/test/progress-screen.test.tsx`

**Interfaces:**
- **Consumes:** `ProgressView` (Task 6b), `E1RM_GAIN_PCT_4W`, `formatNumberVi` (engine); `useHiddenNumbers`, `shown`, `whyReasons` (Task 11); `WhySheet`, `useOnline`; `flushOutbox` (`data/outbox.ts`).
- **Produces:**

```ts
export interface ChartPoint { x: number; y: number }
export function chartPoints(points: ChartPoint[], box: { width: number; height: number; pad: number },
  domain: { x: [number, number]; y: [number, number] }): string; // "x,y x,y" with 1-decimal SVG coordinates, y grows down
export function LineChart(props: { label: string; line: ChartPoint[]; dots?: Array<ChartPoint & { muted?: boolean }>;
  band?: Array<{ x: number; low: number; high: number }>; yLabels?: [string, string] }): ReactElement | null;
```

- **`LineChart`:**
  - vẽ `<svg role="img" aria-label={label} viewBox="0 0 320 160">`, với `pad` = 8;
  - `line` vẽ thành `<polyline>`, `band` thành một `<polygon>` gồm 2n điểm, `dots` thành các `<circle>` (`muted` là lần cân bị loại, vẽ nhạt);
  - `yLabels` thành hai `<text>`;
  - miền giá trị bao trọn mọi điểm. `chartPoints` nới trục nào có min = max thành x ± 1, y ± 0,5 trước khi quy đổi, nên một điểm nằm giữa khung thay vì chia cho 0 (xu hướng 1 điểm, bài mới có 1 buổi, chuỗi cân phẳng);
  - trả `null` khi không có điểm nào để vẽ.
- **`queryOptions`:** `["progress"]`, `queryFn: async () => { await flushOutbox().catch(() => {}); return api<ProgressView>("/api/progress"); }`, `retry: false`. Đẩy outbox trước để điểm e1RM mới nhất và "Buổi tới" tính cả buổi vừa xong; `endSession` invalidate `["progress"]` (Task 12).
- **Câu chữ (test ghim).** Mỗi mục là `<section aria-label=…>`. Mục "Cân nặng":

  | Trường hợp | Câu chữ |
  |---|---|
  | Có dưới 3 lần cân được nhận | "Cần 3 lần cân để có xu hướng." (không vẽ biểu đồ) |
  | Có xu hướng | `Cân xu hướng ${trend} kg`, kèm `, ${giảm\|tăng} ${\|rate\|} kg mỗi tuần` (khi \|rate\| < 0,01 thì `, gần như không đổi`) |
  | Biểu đồ | label "Biểu đồ cân nặng 12 tuần"; x là số ngày tính từ điểm đầu |
  | Có `projection` | `Nếu bám chỉ tiêu, sau 8 tuần cân xu hướng có thể ở khoảng ${low}–${high} kg.` |
  | Chưa có `projection` | "Chưa có dự báo: Forge chỉ dự báo khi đang dùng mức duy trì học từ ít nhất 3 tuần cân đều, và chỉ tiêu không bị giữ vì sàng lọc hay vì đang chờ bạn kiểm tra lại." (final review AWC-1: đúng cả sau Hoàn tác) |
  | Nút | "Vì sao cân xu hướng?" |
  | Đang ẩn số | Chỉ có "Đã ẩn số cân nặng." |

  Mục "Chỉ số cơ thể":

  | Trường hợp | Câu chữ |
  |---|---|
  | BMI | `BMI ${bmi} (${thiếu cân\|bình thường\|thừa cân\|béo phì})` |
  | Có eo | `Eo/chiều cao ${whtr} (nên dưới 0,5)` |
  | `whtr` null | "Đo vòng eo để xem tỉ lệ eo/chiều cao." (chữ thường, không phải link; nút "Đo vòng eo" do Task 14 thêm) |
  | Nút | "Vì sao các chỉ số này?" |
  | Đang ẩn số | Chỉ có "Đã ẩn chỉ số cơ thể." |

  Mục "Sức mạnh" (không bị ẩn số):

  | Trường hợp | Câu chữ |
  |---|---|
  | Mỗi bài | `${nameVi}: e1RM gần nhất ${e1rm} kg`; biểu đồ label `Xu hướng e1RM ${nameVi}` |
  | Có buổi tới | `Buổi tới: ${loadKg} kg × ${lo}–${hi} lần`; `loadKg` null thì "Buổi tới: hiệu chỉnh mức tạ" |
  | Nút của mỗi bài | "Vì sao?" với `aria-label` `Vì sao? – ${nameVi}` (như màn tập), mở `[...(lift.next?.reasons ?? []), lift.reason]` |
  | Kỳ vọng | `Dải tham khảo với trình độ của bạn: e1RM tăng ${lo}–${hi}% mỗi 4 tuần nếu tập đều; mỗi người một khác.` (từ `E1RM_GAIN_PCT_4W[level]`); goal `lose` thì nối thêm " Khi đang giảm cân, giữ được mức tạ đã là kết quả tốt." |
  | Chưa có bài nào | "Tập vài buổi có bài chính để thấy xu hướng sức mạnh." |
  | Nút của mục | "Vì sao kỳ vọng này?" |

  Nút Vì sao của từng mục mở các lý do có trong `reasons`: "Vì sao cân xu hướng?" → `weight.trend`, `progress.weight_band`; "Vì sao các chỉ số này?" → `body.measures`, `body.waist`; "Vì sao kỳ vọng này?" → `progress.strength_range`, `progress.lean_gain_range`, `progress.cut_expectation`.

  Chung: `<h1>` "Tiến độ"; nút "Ẩn số"/"Hiện số"; offline hoặc lỗi thì "Cần mạng để xem tiến độ."; cuối màn link "Về màn Hôm nay". Không có câu nào kiểu "đạt … vào ngày …".

- [ ] **Step 1: Viết test lỗi**

```ts
it("maps points into the padded box", () => {
  expect(chartPoints([{ x: 0, y: 80 }, { x: 10, y: 79 }], { width: 320, height: 160, pad: 8 }, { x: [0, 10], y: [79, 80] })).toBe("8,8 312,152");
});
it("centres a single point instead of dividing by zero", () => {
  expect(chartPoints([{ x: 0, y: 80 }], { width: 320, height: 160, pad: 8 }, { x: [0, 0], y: [80, 80] })).toBe("160,80");
});
it("draws the weight trend with a projection band and no date promise", async () => {
  /* progress with 21 weigh-ins, trend, projection [{4,…},{8, low 74.3, mid 76.6, high 78.9},{12,…}] →
     getByRole("img", { name: "Biểu đồ cân nặng 12 tuần" }) holds a polyline and a polygon;
     text "Nếu bám chỉ tiêu, sau 8 tuần cân xu hướng có thể ở khoảng 74,3–78,9 kg."; no /vào ngày/ */
});
it("asks for three weigh-ins before showing a trend", async () => { /* 2 weigh-ins → "Cần 3 lần cân để có xu hướng."; no weight chart */ });
it("renders an empty progress without crashing", async () => {
  /* weighIns [], trend [], lifts [] → "Cần 3 lần cân…", "Tập vài buổi có bài chính để thấy xu hướng sức mạnh." */
});
it("shows BMI with the Vietnamese band and WHtR", async () => { /* bmi 26.1, "obese", whtr 0.5 → "BMI 26,1 (béo phì)", "Eo/chiều cao 0,5 (nên dưới 0,5)" */ });
it("lists a lift's e1RM, next target and the expected range", async () => {
  /* lift bench points [{…, e1rm: 80}] (one point), next { loadKg: 62.5, reps: [6, 10], reasons: [{ ruleId: "progression.double" }] },
     level intermediate → "<nameVi>: e1RM gần nhất 80 kg", "Buổi tới: 62,5 kg × 6–10 lần", "tăng 1–4% mỗi 4 tuần";
     getByRole("img", { name: /^Xu hướng e1RM/ }).innerHTML does not contain "NaN";
     click button "Vì sao? – <nameVi>" → the sheet shows the cards of progression.double and progress.e1rm_trend */
});
it("hides weight and body numbers, including chart labels", async () => {
  /* forge.hideNumbers "1" → regions "Cân nặng" and "Chỉ số cơ thể" have no /\d/ and no svg; "Sức mạnh" still shows "80 kg" */
});
// today.test.tsx: getByRole("link", { name: "Tiến độ" }) has href "/tien-do"; "Cài đặt" still unique
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test progress-screen`.
- [ ] **Step 3: Viết `LineChart.tsx` và route; sinh lại `routeTree.gen.ts`.**
- [ ] **Step 4: Chạy `pnpm --filter @forge/web test` thấy qua; `pnpm check`, `pnpm typecheck`, `pnpm --filter @forge/web build`.**
- [ ] **Step 5: Commit** `feat(web): add the Tiến độ screen with SVG charts` (gồm `routeTree.gen.ts`)

### Task 14: Web: nhật ký vòng eo trên Tiến độ, Cài đặt làm mới chỉ tiêu

Thay bản cũ "ô vòng eo trong Cài đặt" (mục "Điều chỉnh", số 3). Cài đặt không có ô vòng eo; số eo nhập trên Tiến độ và đi vào `waist_logs`.

**Files:**
- Create: `apps/web/src/components/WaistSheet.tsx`
- Modify: `apps/web/src/routes/_app.tien-do.tsx` (mục "Chỉ số cơ thể"), `apps/web/src/routes/_app.cai-dat.tsx` (invalidate sau khi lưu)
- Test: `apps/web/test/waist.test.tsx`; Modify: `apps/web/test/onboarding.test.tsx` (phần Cài đặt)

**Interfaces:**
- **Consumes:** `ProgressView`, `WaistLog`, `WaistResult` (Task 4, 6b); `WAIST`, `localDate`, `daysBetween`, `formatNumberVi` (engine); `parseCm` (`lib/onboarding.ts`); `postJson`, `failureText`; `ModalSheet`; `LineChart`, `chartPoints` (Task 13); `useHiddenNumbers`, `shown` (Task 11).
- **Produces:** `WaistSheet({ onClose }: { onClose: () => void })`:
  - ô `type="text" inputMode="decimal" autoComplete="off"`, hợp lệ khi `parseCm` khác null;
  - gửi `postJson<WaistResult>("/api/waist", { cm })`;
  - nhận `saved: false` thì hiện câu hỏi lại; "Đúng, lưu số này" gửi lại với `confirm: true`, "Đo lại" xoá ô và câu hỏi;
  - nhận `saved: true` thì `invalidateQueries({ queryKey: ["progress"] })` và `invalidateQueries({ queryKey: ["targets"] })` (vòng eo đổi cờ "gầy"), rồi gọi `onClose`.
- **Tiến độ, mục "Chỉ số cơ thể"** (thêm vào màn của Task 13):
  - `${dd/mm}` = `${day.slice(8, 10)}/${day.slice(5, 7)}`; hôm nay = `localDate(new Date())`;
  - nút "Đo vòng eo" (`type="button"`, `min-h-11`) mở `WaistSheet`; nút vẫn hiện khi đang ẩn số;
  - `waist.length ≥ 2` thì vẽ `LineChart` label "Biểu đồ vòng eo", x là số ngày tính từ số đo đầu.
- **Cài đặt:**
  - lưu xong thì `invalidateQueries({ queryKey: ["targets"] })` và `["progress"]`, vì mục tiêu và tốc độ đổi chỉ tiêu;
  - không thêm ô hay nút nào trong form, nên test `:511` vẫn thấy đúng một nút submit "Lưu";
  - đổi mục tiêu không cần code server mới, vì Task 8 so ảnh chụp mục tiêu.
- **Câu chữ (test ghim):**

  | Chỗ | Câu chữ |
  |---|---|
  | `ModalSheet` label | "Đo vòng eo" |
  | Hướng dẫn | "Đo ở giữa xương sườn dưới cùng và mào chậu (xương hông), buổi sáng, sau khi thở ra bình thường. Đo 2 lần rồi lấy trung bình. Nên đo 2–4 tuần một lần." |
  | Nhãn ô | "Vòng eo (cm)" |
  | Lỗi (chỉ hiện khi đã gõ) | "Nhập vòng eo từ 10 đến 300 cm, ví dụ 82,5." |
  | Nút gửi | "Lưu vòng eo" |
  | `saved: false` | `Số này lệch hơn 3 cm so với lần đo ngày ${dd/mm} (${previous.cm} cm). Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.`; `previous.day` null thì thay "lần đo ngày ${dd/mm}" bằng "số lúc đăng ký"; nút "Đúng, lưu số này" và "Đo lại" |
  | Nút đóng | "Đóng" |
  | Lỗi gửi | `failureText(err, "Không lưu được vòng eo.")` |
  | Tiến độ, có số đo | `Vòng eo ${cm} cm (đo ngày ${dd/mm})`; số lấy từ hồ sơ (`waistDay` null) thì `Vòng eo ${cm} cm (số lúc đăng ký)` |
  | Tiến độ, nhắc đo | "Đã đến lúc đo lại vòng eo." khi `waistDay` null hoặc `daysBetween(waistDay, hôm nay) ≥ WAIST.remindDays` |
  | Tiến độ, đang ẩn số | "Đã ẩn chỉ số cơ thể." và nút "Đo vòng eo" |

- [ ] **Step 1: Viết test lỗi**

```ts
// apps/web/test/waist.test.tsx (Date faked to 2026-12-10T05:00:00Z)
it("shows the newest waist with its day, the reminder and the trend", async () => {
  /* progress body { bmi: 26.1, bmiBand: "obese", whtr: 0.49, waistCm: 86.5, waistDay: "2026-11-20" },
     waist [{ day: "2026-11-02", cm: 88 }, { day: "2026-11-20", cm: 86.5 }] → "Vòng eo 86,5 cm (đo ngày 20/11)",
     "Đã đến lúc đo lại vòng eo." (20 days), getByRole("img", { name: "Biểu đồ vòng eo" }) holds a polyline;
     with waistDay "2026-12-01" (9 days) → no reminder; with waistCm 88, waistDay null and waist [] → "Vòng eo 88 cm (số lúc đăng ký)",
     the reminder, no chart */
});
it("logs a waist written with a decimal comma and refreshes progress and targets", async () => {
  /* click "Đo vòng eo"; type "86,5" in "Vòng eo (cm)"; click "Lưu vòng eo" → bodiesOf(fetchMock, "POST", "/api/waist") [{ cm: 86.5 }];
     answer { saved: true, waist: { day: "2026-12-10", cm: 86.5 } } → /api/progress and /api/targets/today fetched again; dialog "Đo vòng eo" gone */
});
it("asks before saving a jump of more than 3 cm and sends confirm on yes", async () => {
  /* POST answers { saved: false, previous: { day: "2026-12-01", cm: 88 } } → text with "01/12" and "(88 cm)";
     click "Đúng, lưu số này" → second body { cm: 84.5, confirm: true }; "Đo lại" instead clears "Vòng eo (cm)" and the question;
     previous { day: null, cm: 88 } → text with "số lúc đăng ký (88 cm)" */
});
it("refuses 5 cm without calling the server", async () => { /* "5" → "Nhập vòng eo từ 10 đến 300 cm, ví dụ 82,5."; no POST */ });
it("hides the waist numbers but keeps the button", async () => {
  /* localStorage forge.hideNumbers "1" → region "Chỉ số cơ thể" has no /\d/ and no svg; button "Đo vòng eo" present */
});

// onboarding.test.tsx (Cài đặt)
it("refreshes today's targets after a goal change", async () => {
  /* renderAt("/cai-dat", queryClient); queryClient.setQueryData(["targets","today"], { targetKcal: 2360 });
     choose "Giảm cân (giảm mỡ)" (PROFILE is recomp, so the radio really changes); click "Lưu" →
     PUT body { goal: "lose", ratePctPerWeek: 0.5 }; queryClient.getQueryState(["targets","today"])?.isInvalidated is true;
     Cài đặt has no "Vòng eo (cm)" field */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test waist`, `pnpm --filter @forge/web test onboarding`.
- [ ] **Step 3: Viết `WaistSheet.tsx`, thêm phần vòng eo vào mục "Chỉ số cơ thể" của Tiến độ, thêm invalidate vào Cài đặt.**
- [ ] **Step 4: Chạy toàn bộ `pnpm test`, `pnpm check`, `pnpm typecheck`, `pnpm --filter @forge/web build` thấy qua.**
- [ ] **Step 5: Commit** `feat(web): log the waist on Tiến độ and refresh targets after Cài đặt`

### Task 15: Web: bắt buộc chọn RIR cho bài có tạ

Quyết định của chủ dự án ngày 2026-10-29, thay hành vi RIR tùy chọn của Phần 1. Không phụ thuộc task nào khác của Phần 2.

**Files:**
- Modify: `apps/web/src/routes/_app.tap.$sessionId.tsx` (`canDone` và comment ở trên), `apps/web/src/components/SetRow.tsx` (`SetInputs`: dòng nhắc và `aria-describedby`), `packages/engine/src/progression.ts` (chỉ sửa comment), `packages/content/src/evidence.ts` (thẻ `rir.target` thêm một câu)
- Test: `apps/web/test/session-player.test.tsx`, `packages/content/test/evidence.test.ts`

**Interfaces:**
- **Consumes:** `LoadKind`, `SetForm` (`SetRow.tsx`). Konsta `Button` chuyển thuộc tính lạ xuống phần tử `<button>`, nên `aria-describedby` dùng được.
- **Quy tắc:**
  - `canDone = !busy && reps !== null && (kind !== "external" || (kg !== null && f.rir !== null))`.
  - Comment "RIR stays optional…" thay bằng: "RIR is required for loaded sets (owner decision 2026-10-29; Part 1 left it optional); bodyweight sets keep it optional and plyo sets have none."
  - `SetInputs`, khi `kind === "external" && value.rir === null`:
    - ngay dưới nhóm "Còn mấy lần nữa?" hiện `<p id={\`rir-hint-${index}\`} className="mt-1 text-sm">` với câu nhắc;
    - nút "Xong hiệp" có `aria-describedby={\`rir-hint-${index}\`}`;
    - chọn RIR rồi thì bỏ cả dòng nhắc lẫn thuộc tính.
  - Bài `bodyweight` vẫn hiện nhóm RIR nhưng không bắt buộc. Bài `plyo` không có nhóm RIR, như cũ.
  - `progression.ts`: comment "RIR is optional in the workout screen." đổi thành "Loaded sets logged before RIR became required (Part 2) may lack it." Logic giữ nguyên: log cũ thiếu RIR vẫn được đọc như RIR 0, và buổi sau không nặng hơn.
  - Thẻ `rir.target` (nguồn ROBINSON giữ nguyên) là thẻ "Vì sao?" của luật mới; thêm câu không có số vào cuối thân thẻ: "Với bài có tạ, Forge cần bạn chọn số lần còn lại ở mỗi hiệp, vì đó là số Forge dùng để chỉnh tạ cho hiệp sau và buổi sau."
- **Câu chữ (test ghim):** dòng nhắc "Chọn “Còn mấy lần nữa?” để lưu hiệp: Forge dùng số này để chỉnh tạ."

- [ ] **Step 1: Viết test lỗi** (helper `open`, `item`, `sets`, `pickRir`, `doneButton`, `waitForSetLogs` có sẵn trong file)

```ts
const RIR_HINT = "Chọn “Còn mấy lần nữa?” để lưu hiệp: Forge dùng số này để chỉnh tạ.";
// replaces "logs a loaded set without RIR and leaves the next load alone"
it("keeps Xong hiệp disabled on a loaded set until RIR is picked, and says why", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  type(repsInput(), "8");
  expect(doneButton()).toBeDisabled();
  expect(doneButton()).toHaveAccessibleDescription(RIR_HINT);
  expect(screen.getByText(RIR_HINT)).toBeInTheDocument();
  pickRir("2");
  expect(doneButton()).toBeEnabled();
  expect(doneButton()).not.toHaveAttribute("aria-describedby");
  expect(screen.queryByText(RIR_HINT)).not.toBeInTheDocument();
  fireEvent.click(doneButton());
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ loadKg: 80, reps: 8, rir: 2 });
});
it("logs a bodyweight set without RIR", async () => {
  const { db } = await open(planOf([item(PUSH_UP, [{ targetReps: [8, 20], targetRir: 2, loadKg: null }])]));
  type(repsInput(), "12");
  expect(doneButton()).toBeEnabled();
  expect(screen.queryByText(RIR_HINT)).not.toBeInTheDocument();
  fireEvent.click(doneButton());
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ exerciseId: PUSH_UP, loadKg: null, reps: 12, rir: null });
});
// "keeps Xong hiệp disabled until reps and kg are valid": change the tail to type(repsInput(), "8"); expect(doneButton()).toBeDisabled(); // RIR still missing
// pickRir("2"); expect(doneButton()).toBeEnabled();

// packages/content/test/evidence.test.ts
it("says why loaded sets need RIR", () => {
  expect(explain({ ruleId: "rir.target", params: { rir: 2 } }).bodyVi).toContain("Với bài có tạ, Forge cần bạn chọn số lần còn lại");
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/web test session-player`, `pnpm --filter @forge/content test evidence`. Test bài có tạ, test "keeps Xong hiệp disabled until reps and kg are valid" đã sửa và test thẻ phải đỏ; test bài tự trọng lượng xanh từ trước, vì nó giữ hành vi cũ.
- [ ] **Step 3: Sửa `canDone`, `SetInputs`, hai comment và thẻ `rir.target`.**
- [ ] **Step 4: Chạy `pnpm --filter @forge/web test` (gồm `records`, `finish-sport-why`), `pnpm --filter @forge/content test` và `pnpm --filter @forge/engine test` thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(web): require RIR before Xong hiệp on loaded sets`

### Task 16: Engine và API: giảm cân mà giữ được sức không tính là chững

Spec §8.2 bước 1 và research 02 §5.8 bước 1: "during a cut, maintenance counts as success". Lý do chọn ngưỡng: mục "Quyết định của Claude", số 12.

**Files:**
- Modify: `packages/engine/src/constants.ts` (`STALL` thêm `cutDrop: 0.05`), `packages/engine/src/fatigue.ts` (`StallAction`, `stallAction`), `packages/engine/src/builder.ts` (kiểu `stallActions`, nhánh `"keep"`), `apps/api/src/training/assemble.ts` (vòng lặp chững dùng `stallAction`), `packages/content/src/evidence.ts` (thẻ `stall.detected` và `progress.cut_expectation`)
- Test: `packages/engine/test/fatigue.test.ts`, `packages/content/test/builder.test.ts`, `packages/content/test/evidence.test.ts`, `apps/api/test/next-session.test.ts`

**Interfaces:**
- **Consumes:** `detectStall`, `STALL` (Phần 1); rule id `progress.cut_expectation` và nguồn `GRGIC` (Task 2); `loadEngineInputs` đã mở rộng (Task 9).
- **Produces:**

```ts
export type StallAction = "reduce" | "swap" | "keep";
export function stallAction(x: { goal: Goal; points: Array<{ date: string; e1rm: number }>; adherence: number;
  lastStep: string | null }): StallAction | null;
// BuildSessionInput.stallActions becomes ReadonlyMap<string, StallAction> (was "reduce" | "swap")
```

- **Quy tắc `stallAction`:**
  - `detectStall(points, adherence)` sai thì `null`.
  - Goal khác `lose`: như Phần 1, `lastStep === "reduce" ? "swap" : "reduce"`.
  - Goal `lose`: xếp điểm theo ngày; `ref` = trung vị e1RM của các điểm trước 3 điểm cuối (số điểm chẵn thì trung bình hai điểm giữa; không dùng mức cao nhất: mức cao nhất của nhiều điểm có nhiễu bị đội lên 1–2 độ lệch chuẩn). Cả 3 điểm cuối `≤ ref × (1 − STALL.cutDrop)` thì `"reduce"`, ngược lại `"keep"`. Không bao giờ trả `"swap"`.
- **`builder.ts`:** `"keep"` không đụng `loadKg`, `repRange` hay `override`. Sau khi tính `kept`, `reasons` của bài thành `[...kept, ...(override ?? []), ...(stall === "keep" ? [{ ruleId: "progress.cut_expectation" }] : [])]`. Tuần giảm tải vẫn bỏ qua mọi `stallActions` (khi đó `stall` là `undefined`).
- **`assemble.ts`:**
  - `stalls.set(itemKey, action)` với `action = stallAction({ goal: profile.goal, points, adherence, lastStep: history?.step ?? null })`, khi `action` khác null.
  - `stalls.size` vẫn đếm mọi bài chính đang chững (cả `"keep"`). Vì vậy giảm tải phản ứng (≥ 2 bài chững kèm đau khớp hoặc mệt) giữ nguyên như Phần 1.
- **Thẻ:**
  - `stall.detected`:
    - nguồn thành `[GRGIC, forge("chững khi e1RM tăng dưới 1% qua 3 lần tập trong 14 ngày; khi giảm cân chỉ giảm tạ 10% khi 3 lần tập liền đều thấp hơn trung vị các lần tập trước đó từ 5%, không đổi bài")]`;
    - sau câu "Nếu bài vẫn chững, Forge đổi sang một biến thể khác của bài." thêm: "Khi bạn đang giảm cân, e1RM đi ngang được tính là giữ sức tốt, nên Forge không giảm tạ hay đổi bài vì lý do đó. Forge chỉ giảm tạ 10% khi cả 3 lần tập gần nhất đều thấp hơn mức thường đạt trước đó (trung vị) ít nhất 5%, và không đổi bài. 1RM đo lại thường lệch khoảng 4%, nên mức giảm nhỏ hơn có thể chỉ là nhiễu."
  - `progress.cut_expectation`: sau câu về giữ mức tạ, thêm câu không có số: "Vì vậy khi bạn đang giảm cân, Forge không giảm tạ hay đổi bài chỉ vì e1RM đi ngang."

- [ ] **Step 1: Viết test lỗi**

```ts
// fatigue.test.ts
const FLAT = [{ date: "2026-10-01", e1rm: 100 }, { date: "2026-10-05", e1rm: 100 }, { date: "2026-10-09", e1rm: 100.5 }, { date: "2026-10-16", e1rm: 100.4 }];
const DROP = [{ date: "2026-10-01", e1rm: 100 }, { date: "2026-10-05", e1rm: 94.9 }, { date: "2026-10-09", e1rm: 94 }, { date: "2026-10-16", e1rm: 94.5 }];
it("treats a flat lift on a cut as success and reduces only a real drop, never swapping", () => {
  expect(stallAction({ goal: "lose", points: FLAT, adherence: 0.9, lastStep: null })).toBe("keep");
  expect(stallAction({ goal: "lose", points: FLAT, adherence: 0.9, lastStep: "reduce" })).toBe("keep");
  expect(stallAction({ goal: "lose", points: DROP, adherence: 0.9, lastStep: null })).toBe("reduce");
  expect(stallAction({ goal: "lose", points: DROP, adherence: 0.9, lastStep: "reduce" })).toBe("reduce");
  const oneHeldDay = DROP.map((p, i) => (i === 1 ? { ...p, e1rm: 95.1 } : p)); // only 2 of the last 3 are 5 % down
  expect(stallAction({ goal: "lose", points: oneHeldDay, adherence: 0.9, lastStep: null })).toBe("keep");
  // one lucky earlier session (106) does not set the bar: the median of 100, 106, 99 is 100, and 96 is only 4 % under it
  const NOISY = [{ date: "2026-10-01", e1rm: 100 }, { date: "2026-10-03", e1rm: 106 }, { date: "2026-10-05", e1rm: 99 },
    { date: "2026-10-09", e1rm: 96 }, { date: "2026-10-12", e1rm: 96 }, { date: "2026-10-16", e1rm: 96 }];
  expect(stallAction({ goal: "lose", points: NOISY, adherence: 0.9, lastStep: null })).toBe("keep");
  expect(stallAction({ goal: "lose", points: DROP, adherence: 0.7, lastStep: null })).toBeNull();
});
it("keeps the Part 1 ladder for gain and recomp", () => {
  for (const goal of ["gain", "recomp"] as const) {
    expect(stallAction({ goal, points: FLAT, adherence: 0.9, lastStep: null })).toBe("reduce");
    expect(stallAction({ goal, points: FLAT, adherence: 0.9, lastStep: "reduce" })).toBe("swap");
    expect(stallAction({ goal, points: DROP, adherence: 0.9, lastStep: null })).toBe("reduce");
  }
  expect(stallAction({ goal: "gain", points: FLAT.slice(0, 3), adherence: 0.9, lastStep: null })).toBeNull();
});

// builder.test.ts (content; base() and holdBench() are in the file)
it("keeps a flat main lift on a cut and says why", () => {
  const bench = buildSession(base({ goal: "lose", lastPerformance: new Map([["barbell-bench-press", holdBench(100)]]),
    stallActions: new Map([["upper_a:0", "keep"]]) })).exercises[0];
  expect(bench.exerciseId).toBe("barbell-bench-press");
  expect(bench.sets[0].loadKg).toBe(100);
  expect(bench.reasons).toContainEqual({ ruleId: "progress.cut_expectation" });
  expect(bench.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
});

// evidence.test.ts
it("explains the cut rule in the stall card", () => {
  expect(explain({ ruleId: "stall.detected", params: { step: "reduce" } }).bodyVi).toContain("Khi bạn đang giảm cân");
  expect(CARDS.find((c) => c.ruleId === "stall.detected")!.sources.map((s) => s.doi)).toContain("10.1186/s40798-020-00260-z");
  expect(explain({ ruleId: "progress.cut_expectation" }).bodyVi).toContain("không giảm tạ hay đổi bài");
});

// next-session.test.ts (beside "cuts a stalled main lift by 10% once", which keeps covering goal recomp)
it("keeps a flat main lift on a cut and cuts only a real drop", async () => {
  /* the seeding of "cuts a stalled main lift by 10% once", after PUT { ...profile, goal: "lose", ratePctPerWeek: 0.5 } →
     upper_a:0 is bench at 80 kg, reasons contain { ruleId: "progress.cut_expectation" } and no "stall.detected"; plan.deload false.
     A fresh ready() with goal lose and bench logged 75 kg × 8 @ RIR 2 on days 4, 9 and 15 (e1RM 100, 6.25 % under day 0's 106.7) →
     upper_a:0 is bench at 67.5 kg (75 × 0.9 on the 2.5 kg step), reasons contain { ruleId: "stall.detected", params: { step: "reduce" } } */
});
```

- [ ] **Step 2: Chạy test, thấy lỗi** — `pnpm --filter @forge/engine test fatigue`, `pnpm --filter @forge/content test`, `pnpm --filter @forge/api test next-session`.
- [ ] **Step 3: Thêm `cutDrop`, `stallAction`, nhánh `"keep"`, sửa vòng lặp chững trong `assemble.ts` và hai thẻ.**
- [ ] **Step 4: Chạy `pnpm --filter @forge/engine test`, `pnpm --filter @forge/content test`, `pnpm --filter @forge/api test` thấy qua; `pnpm check`, `pnpm typecheck`.**
- [ ] **Step 5: Commit** `feat(engine): count a flat lift on a cut as success, not a stall`

---

## Việc mở cho người điều phối (không phải bước của task nào)

- Các số trước đây chờ chủ dự án đã chốt theo spec (ruling P3, mục "Đã chốt"). Nếu chủ dự án muốn đổi lại, mỗi mục là một hằng số; chỉ phải sửa giá trị ghim của chính nó (T5, T7, P4, test hằng số).
- Deploy sau khi merge: làm theo `docs/ops.md`; lệnh deploy luôn chạy từ checkout chính, không chạy từ worktree. Migration `0006` tự chạy khi container khởi động.
