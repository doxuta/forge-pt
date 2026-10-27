# 02. Bộ thuật toán dựa trên bằng chứng: dinh dưỡng, tập kháng lực, cardio và phục hồi

> **Phạm vi.** Đây là đặc tả có thể lập trình ngay cho "engine" tính toán của ứng dụng PT cá nhân: RMR/TDEE và TDEE thích nghi, làm mượt xu hướng cân nặng, mục tiêu macro, tốc độ thay đổi cân nặng, ước tính thành phần cơ thể; quy tắc tập kháng lực; HRmax, vùng nhịp tim, tải tập, mức sẵn sàng (readiness) từ HRV/RHR/giấc ngủ, bước chân, VO2max; quy tắc nắng nóng và chất lượng không khí. Mỗi quy tắc ghi công thức, hằng số, giá trị mặc định, phạm vi hợp lệ, mức bằng chứng và nguồn.
>
> **Mốc dữ liệu:** 2026-10-27. Chỉ dùng tư liệu nghiên cứu đã qua kiểm chứng đối kháng. Chỗ nào bản nháp nghiên cứu bị sửa sau kiểm chứng được đánh dấu **[Đã hiệu chỉnh]**; bảng tổng hợp các điểm sửa nằm ở mục 10.

## 0. Cách đọc và nguyên tắc chung

### 0.1 Thang mức bằng chứng

| Nhãn | Nghĩa | Cách engine xử lý |
|---|---|---|
| **Mạnh** | Meta-analysis, position stand hoặc RCT lớn, kết quả nhất quán | Làm mặc định, ít cho chỉnh |
| **Trung bình** | RCT nhỏ, meta-analysis dị biệt cao, hoặc bằng chứng gián tiếp (dân số khác) | Làm mặc định, cho người dùng chỉnh |
| **Yếu** | Preprint, đồng thuận chuyên gia, nghiên cứu quan sát, mẫu rất nhỏ | Tham số mở, hiển thị "chưa chắc chắn" |
| **Nhà cung cấp** | Tài liệu của hãng, chưa peer-review | Chỉ tham khảo hành vi sản phẩm |
| **Heuristic** | Ngưỡng do thiết kế tự đặt hoặc tự suy ra | Gắn cờ trong registry, kiểm thử trên dữ liệu của chính người dùng |

### 0.2 Năm nguyên tắc kiến trúc

1. **Engine tính, LLM giải thích.** Mọi con số (năng lượng, macro, khẩu phần, set/rep/tải, vùng tim, readiness, WBGT, AQI) do hàm thuần (pure function) có unit test tạo ra. LLM chỉ diễn giải bằng tiếng Việt, trả lời câu hỏi và đề xuất thay đổi; mọi đề xuất phải đi qua bộ kiểm tra ràng buộc của engine. Cơ sở: thực đơn do ChatGPT, Gemini, Copilot tự lập thiếu 284–546 kcal/ngày so với mục tiêu [2]; năm mô hình đời 2026 cho 1,378–1,696 kcal khi mục tiêu là 2,002 kcal [3]; GPT-5.4 dùng trực tiếp chỉ đạt 60.4% chất dinh dưỡng nằm trong khoảng khuyến nghị, trong khi hệ lai có bộ đánh giá tất định đạt 78.9% và 100% ràng buộc cứng [4]; chương trình tập do GPT viết hợp lý nhưng chung chung, cần chuyên gia tinh chỉnh [1]. "Không để LLM đặt con số" là suy luận thiết kế rút từ các nguồn này, không phải kết luận của riêng bài báo nào.
2. **Registry bằng chứng có phiên bản.** Mỗi quy tắc có `rule_id → DOI, thiết kế nghiên cứu, mức bằng chứng, last_reviewed`. Ngưỡng lấy từ preprint (Pelland, Remmert) phải đánh dấu để rà lại khi bản chính thức thay đổi.
3. **Khoảng thay cho điểm.** Đầu ra sinh lý (TDEE, %BF, VO2max, HRmax) luôn kèm khoảng bất định và trạng thái độ tin cậy.
4. **Hai chế độ dữ liệu.** iOS Safari/PWA không đọc được HealthKit và không có Web Bluetooth (caniuse ghi "không hỗ trợ" cho iOS Safari đến 27.2; chỉ có giải pháp bên thứ ba) [5][6]. HR, HRV, giấc ngủ, workout cần native shell hoặc cầu xuất dữ liệu; plugin Flutter `health` 13.3.2 (MIT) trên iOS chỉ có `HEART_RATE_VARIABILITY_SDNN`, còn RMSSD chỉ có trên Android [7]. Vì vậy các thuật toán ở mục 6–7 có hai chế độ: "có dữ liệu đồng hồ" và "chỉ nhập tay" (RPE, giấc ngủ tự khai, cân nặng).
5. **Unit test từ nguồn gốc.** Hệ số phải lấy từ bài gốc và có test vector tính tay; nhiều hệ số bị chép sai ở bảng thứ cấp (xem 1.1 và 4.2). Ghi nguồn gốc hệ số trong comment code (tiếng Anh).

## 1. Năng lượng: RMR, TDEE ban đầu, TDEE thích nghi và dự báo

Engine năng lượng có hai lớp. **Lớp 1** là prior: phương trình RMR nhân hệ số hoạt động (PAL). **Lớp 2** là TDEE thích nghi, tính ngược từ năng lượng ăn vào đã ghi và xu hướng cân nặng buổi sáng; lớp 2 thay thế prior sau khoảng 4 tuần dữ liệu đều đặn.

**[Đã hiệu chỉnh] Sai số của phương trình.** Con số "SD ≈500 kcal/ngày" trong Hall & Chow 2011 là độ phân tán của TEE đo bằng DLW giữa những người có cân nặng chênh nhau trong vòng 5 kg (1,399 người, trích từ một nguồn khác), không phải sai số quanh dự đoán "phương trình × PAL". Với phương trình IOM có PAL, khoảng tin cậy 95% của năng lượng ăn vào nền là >450 kcal/ngày, tương ứng SD khoảng 230 kcal trở lên [8]. Phương trình DLW của IAEA (n=6,497; chỉ dùng cân nặng, tuổi, giới) có giới hạn dự đoán 95% từ `0.7466·pTEE − 1.54 MJ` đến `1.3395·pTEE + 2.77 MJ`, tức khoảng −970/+1,470 kcal/ngày ở mức 2,400 kcal [9]. Kết luận không đổi: phương trình không đủ chính xác cho từng người, nên prior đặt SD = 500 kcal/ngày như một lựa chọn thận trọng (heuristic).

### 1.1 Phương trình RMR

| Phương trình | Công thức (kcal/ngày, trừ khi ghi khác; W kg, H cm, A năm) | Dân số và phạm vi | Vai trò trong app | Bằng chứng |
|---|---|---|---|---|
| Mifflin-St Jeor [10][11] | Rút gọn: `10W + 6.25H − 5A + 5` (nam), `… − 161` (nữ). Đầy đủ: `9.99W + 6.25H − 4.92A + 166·sex − 161` (sex = 1 nam), R² 0.71. Dạng FFM: `19.7·FFM + 413` (R² 0.64). Dạng chỉ cân nặng: `15.1W + 371` (R² 0.56) | n=498, 19–78 tuổi, cân nặng bình thường và béo phì | Mặc định cho người chưa tập | Mạnh: dự đoán nằm trong ±10% ở nhiều người hơn HB, Owen, WHO/FAO/UNU; người cao tuổi và dân tộc thiểu số ít đại diện |
| Henry/Oxford [12][13] | MJ/ngày × 239.006 = kcal; H tính bằng **m**. Nam 18–30: `0.0600W + 1.31H + 0.473`; 30–60: `0.0476W + 2.26H − 0.574`; >60: `0.0478W + 2.26H − 1.070`. Nữ 18–30: `0.0433W + 2.57H − 1.180`; 30–60: `0.0342W + 2.10H − 0.0486`; >60: `0.0356W + 1.76H + 0.0448` | 10,552 giá trị BMR (loại người Ý; 4,018 người vùng nhiệt đới) | Đối chiếu, biên của dải cho người Đông Á | Trung bình |
| Ganpule [14] | `(0.0481W + 0.0234H − 0.0138A − c) × 1000/4.186`, c = 0.4235 (nam), 0.9708 (nữ) | Người Nhật, n=137 (71 nam, 66 nữ); hệ số lấy qua nguồn thứ cấp | Đối chiếu Đông Á | Trung bình |
| ten Haaf & Weijs [15][19] | `REE(kJ/ngày) = 49.940W + 2459.053·H_m − 34.014A + 799.257·sex + 122.502`; dạng FFM `95.272·FFM + 2026.161`; chia 4.184 ra kcal | 90 người tập giải trí Hà Lan, 18–35 tuổi (~9 giờ/tuần) | Mặc định cho người đã tập khi chưa có FFM | Mạnh trong vận động viên (chính xác nhất: 80.2% nằm trong ±10%); cao hơn ~16–18% ở người nhỏ con chưa tập (tính suy ra) |
| Cunningham [16][17][19] | 1980: `500 + 22·LBM`; 1991: `370 + 21.6·FFM` (công thức hay bị gọi là "Katch-McArdle") | 223 người (dữ liệu Harris-Benedict) / tổng quan | Người đã tập có FFM: lấy trung bình ten Haaf (FFM) và Cunningham 1980 | Mạnh: không lệch trung bình ở vận động viên |
| Tinsley [18] | `24.8·BW + 10`; `25.9·FFM_DXA + 284` | 27 VĐV thể hình (17 nam, 10 nữ); chỉ cross-validation leave-one-out | Preset tùy chọn "VĐV thể hình" | Yếu |
| Schofield (FAO/WHO/UNU) và Harris-Benedict | — | — | Không bao giờ làm mặc định cho người Việt; HB chỉ để đối chiếu (HB cao hơn đo thực 5% trong mẫu Mifflin, +6% ở người Hoa Singapore) [10][24] | — |

Ở người đã tập, hầu hết phương trình cho kết quả thấp hơn thực tế: trong 50 VĐV đại học cả 5 phương trình đều thấp hơn, Cunningham lệch trung bình nhỏ nhất (−165 kcal) [20]; ở O'Neill 2023 (29 nghiên cứu, 1,430 VĐV, 100 phương trình), Cunningham 1980/1991, HB, De Lorenzo và ten Haaf không lệch trung bình, còn Mifflin, Owen, FAO/WHO/UNU bị lệch. **[Đã hiệu chỉnh]** I² = 0% là của ten Haaf trong phân tích độ chính xác; bốn phương trình không lệch còn lại có I² 80–93% [19].

**Bằng chứng ở người Việt.** Nhung 2005 (Viện Dinh dưỡng, n=188: 98 nam, 90 nữ, BMI bình thường, đo nhiệt lượng gián tiếp) thấy RMR đo được thấp hơn phương trình FAO/WHO/UNU 1985 lần lượt 7.4%, 9.0%, 11.7% và 13.5% ở bốn nhóm giới–tuổi; RMR trung bình 0.1074/0.0965 MJ/kg/ngày (≈25.7/23.1 kcal/kg, nam/nữ 18–29 tuổi) và 0.1018/0.0922 (≈24.3/22.0 kcal/kg, 30–60 tuổi) [21]. Người cao tuổi (n=75, khoảng 65–66 tuổi): thấp hơn 10.9% (nam) và 11.1% (nữ) [22]; vị thành niên (n=110): 7.8% và 11.7% [23]. Ở nam người Hoa tại Singapore, FAO/WHO/UNU cao hơn đo thực 7.5%, HB 6.0%, Mifflin 2.4% (đều có ý nghĩa; 75% dự đoán Mifflin nằm trong ±10%) [24]. Camps 2016 (121 nam, 111 nữ): tỉ lệ nằm trong ±10% là Owen 70%, Henry 67%, Mifflin 67%, HB 45%; phương trình Singapore `BMR(kJ/ngày) = 52.6W + 828·sex + 1960` (R² 0.81) đạt 78% [25]. Wang 2023: Henry, Schofield, HB đều cao hơn thực tế ở người Trung Quốc, và ngay phương trình mới tốt nhất cũng có LoA ±514 kcal/ngày [26].

**[Đã hiệu chỉnh]** (1) Bài Nhung 2005 không nêu thứ tự bốn nhóm; cách gán "nam 18–29, nữ 18–29, nam 30–60, nữ 30–60" là suy luận khớp nhất với số liệu. (2) Chưa có nghiên cứu nào ở người Việt kiểm định trực tiếp Mifflin, Henry hay Ganpule. Nhận định "các phương trình này gần hơn" dựa trên phép kiểm tra suy ra ở mức trung bình nhóm (nam 25 tuổi 165 cm/55 kg; nữ 155 cm/48 kg): Mifflin +3.5%/+5.0%, Henry +0.5%/+5.4%, Ganpule −2.9%/−0.3%, Schofield +7.7%/+8.2%, ten Haaf +16%/+18% so với trung bình/kg của Nhung, cộng thêm dữ liệu người Hoa. Với nữ, Mifflin và Henry (+5%) chỉ tốt hơn Schofield (+8%) một chút; Wang 2023 làm yếu lập luận chọn Henry. (3) Mẫu Nhung đều có BMI bình thường, nên trung bình/kg không chắc áp được cho người thừa cân.

```ts
// RMR selector (kcal/day). Coefficients from primary sources; covered by golden unit tests.
function selectRmr(u: User): { point: number; band: [number, number]; flag: boolean } {
  const trained = (u.rtSessionsPerWeek >= 3 && u.rtMonths >= 6) || u.sportHoursPerWeek >= 5;
  const point = trained
    ? (u.ffmKg !== undefined ? mean(tenHaafFfm(u), cunningham1980(u)) : tenHaafWeight(u))
    : mifflin(u);
  // Display-only plausibility band for East-Asian users
  const eq = [mifflin(u), henry(u), ganpule(u)];
  const band: [number, number] = [Math.min(...eq), Math.max(...eq)];
  // Vietnamese sanity check, valid for normal BMI only (Nhung 2005 reference means)
  const flag = bmi(u) >= 18.5 && bmi(u) < 23 && Math.abs(point / nhungReferenceKcal(u) - 1) > 0.15;
  return { point, band, flag };
}
// Recompute when trend weight moves >= 1 kg, monthly, and on birthday.
// Individual error stays ~±10–15%: the adaptive TDEE (1.4) must override within 2–4 weeks.
```

**Bẫy hệ số cần unit test** [16][17][14][15]: Ganpule nữ dùng 0.9708; ten Haaf ra kJ (chia 4.184); Henry ra MJ (nhân 239.006); Cunningham 1980 (`500 + 22·LBM`) khác 1991 (`370 + 21.6·FFM`). **[Đã hiệu chỉnh]** Bảng thứ cấp Chmielewska 2023 in sai hệ số ten Haaf và HB → lấy từ abstract ten Haaf; Jagim 2018 đăng trên JSCR, không phải IJSNEM; ISSN 2017 cho 2.3–3.1 g protein/kg **cân nặng**, còn Helms 2014 cùng con số nhưng theo **kg FFM**.

### 1.2 TDEE ban đầu (prior) — thuật toán A2

| Mô tả công việc và sinh hoạt | PAL_base |
|---|---|
| Rất ít vận động | 1.4 |
| Văn phòng, ít đi lại | 1.5 |
| Ngồi làm việc nhưng có đi lại, có chút vận động giải trí | 1.65 |
| Đứng/đi lại khi làm, hoặc vận động giải trí hằng ngày | 1.85 |
| Lao động rất nặng hoặc tập thể thao hằng ngày | 2.1 |

```text
PAL   = clamp(PAL_base + 0.025·h_moderate + 0.05·h_strenuous, 1.4, 2.4)   # h = hours per week
TDEE0 = RMR × PAL ;  prior SD = 500 kcal/day
# Apple Watch may fill h with workout MINUTES, never with kcal. Never use the 1.2 "sedentary" multiplier.
```

Cơ sở: FAO/WHO/UNU 2004 (Bảng 5.3) chia 1.40–1.69 ít vận động/nhẹ, 1.70–1.99 năng động, 2.00–2.40 nặng; trên 2.40 khó duy trì lâu [27]. **[Đã hiệu chỉnh]** PAL phổ biến 1.60 (1.55–1.65) đến từ meta-analysis của Black 1996 (411 người khỏe mạnh, chủ yếu ở nước giàu), không phải của "người ít vận động". NNR 2023: PAL 1.4 ≈ bách phân vị 15, 1.6 là điển hình; nằm liệt giường/ngồi xe lăn 1.1–1.2; cộng 0.025 cho mỗi giờ/tuần vận động vừa và 0.05 cho mỗi giờ/tuần vận động nặng; nhu cầu cá nhân có thể bị ước sai ít nhất 2 MJ [13]. Đối chiếu tùy chọn với phương trình DLW của NASEM 2023, ví dụ nam không hoạt động: `TEE = 753.07 − 10.83·tuổi + 6.50·H_cm + 14.10·W` [28]. Mức bằng chứng: trung bình.

### 1.3 Xu hướng cân nặng — A3

- **Quy trình cân:** buổi sáng, sau khi đi vệ sinh, trước khi ăn; nhiều lần cân thì lấy trung bình; nhập tay hoặc đọc `bodyMass` từ HealthKit.
- **Loại ngoại lai:** `|W − trend| > max(2.5 kg, 3%·BW)` trừ khi người dùng xác nhận; ngoài khoảng 30–250 kg.
- **Ngày thiếu:** nội suy tuyến tính giữa hai lần cân; giữ phẳng sau lần cân cuối. Khởi tạo `trend₀` = trung bình 3 lần cân đầu.
- **Làm mượt:** `trend_d = trend_{d−1} + α·(x_d − trend_{d−1})`, α = 0.10 (preset 0.05/0.10/0.20). EMA α = 0.1 (hằng số làm mượt 0.9 của Hacker's Diet) trễ tương đương trung bình trượt khoảng 20 ngày [29][31]. Tốc độ hiển thị = `7 × slope` của trend trong 14 ngày. Bản v2 tùy chọn: Kalman local-linear-trend (level, slope) với RTS smoother, σ đo 0.5 kg, dải ±2σ.
- **Không dùng slope của EMA để tính TDEE:** OpenMacro ghi nhận slope từ EMA đọc thấp thay đổi giai đoạn đầu và làm TDEE người mới thấp đi 100–300 kcal; phải hồi quy trên cân nặng thô (mục 1.4) [31].
- **Nguồn nhiễu cần giảm chấn:** glycogen giữ 3–4 g nước mỗi gam, nên lúc bắt đầu ăn kiêng hoặc refeed carb cân có thể lệch 1–2 kg mà mỡ không đổi [32]; cân cao nhất vào Chủ nhật/thứ Hai và giảm dần trong tuần (80 người, 4,657 lần cân) [33]; tích nước tự đánh giá cao nhất vào ngày 1 kỳ kinh và quanh rụng trứng (765 chu kỳ) [34]; dao động ngày–ngày khoảng 0.5 kg [8].
- **Giấy phép:** mã và tài liệu Hacker's Diet Online theo CC BY-SA 4.0 (**[Đã hiệu chỉnh]**, không phải "không rõ") → chỉ lấy ý tưởng EMA α = 0.1 và cách hiển thị "floats/sinkers", không chép mã hay văn bản [30].

Mức bằng chứng: trung bình.

### 1.4 TDEE thích nghi — A4 (lõi của engine năng lượng)

```ts
// Adaptive TDEE estimator, run daily. Units: kcal/day and kg.
const RHO = 7700;      // kcal/kg, identical for gain and loss (see A5)
const SIGMA_I = 350;   // per-day intake logging noise
const Q = 40;          // process noise per day
const MAX_STEP = 150;  // max |change| of E per update
const OVERLAP_K = 0.5; // correction for overlapping daily windows

function updateTdee(s: { E: number; P: number }, w: Window): void {
  // 1) Usable intake days: unlogged days are EXCLUDED (not zero). A logged day is "partial" and
  //    excluded if kcal < 50% of the median of the previous 14 logged days, unless the user
  //    flagged it "complete" or "fasted" (fasted = 0 kcal).
  // 2) Window: last min(28, available) days, prefer >= 14; restart if any weigh-in or log gap > 7 days.
  // 3) Huber-robust OLS slope b (kg/day) of RAW morning weights on day index.
  const sigmaW = Math.max(0.3, w.residualSd);               // default 0.5 kg; x1.5 on menses-tagged days
  const varB = sigmaW ** 2 / w.sumSqDevT;                   // sum over (t - mean t)^2
  // 4) Measurement and its noise
  const z = w.meanUsableIntake - RHO * w.slopeB;
  let R = (RHO ** 2 * varB + SIGMA_I ** 2 / w.nUsableIntake) * w.lengthDays * OVERLAP_K;
  if (w.inTransition7d) R *= 4; // 7 days after intake change > 300 kcal/d or carbs > 40%: glycogen water
  // 5) Kalman step. Hold (no update, P keeps inflating) when < 4 usable intake days in last 7,
  //    no weigh-in in last 7 days, or < 2 distinct weigh-in days in the window.
  s.P += Q ** 2;
  if (!w.hold) {
    const K = s.P / (s.P + R);
    s.E += clamp(K * (z - s.E), -MAX_STEP, MAX_STEP);
    s.P *= 1 - K;
  }
  // 6) Status: "initial" -> "calibrating" while sqrt(P) > 200 -> "confident"
}
// Init: E = TDEE0 (A2), P = 500^2.
```

**Độ chính xác kỳ vọng (đã hiệu chỉnh theo kiểm chứng):**

| Nguồn | Kết quả | Lưu ý |
|---|---|---|
| Hall & Chow 2011 [8] | 28 lần cân hằng ngày, nhiễu 0.5 kg, ρ = 9,100 kcal/kg, ε = 22 kcal/kg/ngày → SD(ΔEI) = 180 kcal/ngày (CI95 ±350). Muốn CI95 <300 kcal/ngày cần cân hằng ngày **hơn 28 ngày**; fit tuyến tính hợp lệ cho cửa sổ ngắn hơn khoảng 60 ngày | **[Đã hiệu chỉnh]** Đây là ước tính *thay đổi* năng lượng ăn vào chỉ từ cân nặng, không phải TDEE tuyệt đối từ nhật ký ăn; "3–4 tuần" hơi lạc quan |
| Tính suy ra (chỉ nhiễu slope; σ 0.5 kg; ρ 7,700) | ≈728 / 255 / 139 / 90 kcal/ngày cho cửa sổ 7 / 14 / 21 / 28 ngày | Cận dưới lạc quan: giả định nhiễu độc lập trong khi dao động nước có tự tương quan; chỉ bằng khoảng một nửa con số 180 ở trên. Cửa sổ 7 ngày vô dụng |
| Sanghvi 2015, CALERIE [35] | n=140, 2 năm; mô hình chỉ dùng nhân khẩu học và cân nặng lặp lại: trung bình nhóm lệch ≤40 kcal/ngày so với DLW/DXA; RMSD cá nhân 215 kcal/ngày (đa số trong 132) | Kiểm định dài hạn, không chứng minh hội tụ trong 3–4 tuần |
| MacroFactor [36] (nhà cung cấp) | Sau 3–4 tuần dùng đều: trung vị 135 kcal (thường 60–240) so với 335 (155–590) của công thức; bắt đầu cập nhật từ ngày 3; sai số còn lại khoảng 80 kcal/ngày | Người dùng thử thách 100 ngày (tự chọn); là sai số dự đoán thay đổi cân quy đổi theo 3,500 kcal/lb, không kiểm định bằng DLW |
| OpenMacro [31] (mô phỏng) | RMS 115 kcal (Kalman) so với 154 kcal (slope của trend) | Dải bất định chưa hiệu chuẩn: hiển thị khoảng ±220 trong khi sai thực khoảng ±40 |

**Diễn giải và điều kiện dùng.** E là "mức duy trì hiệu dụng theo cách ghi nhật ký của bạn": nó hấp thụ sai lệch ghi thiếu có hệ thống, nên không so sánh giữa các CSDL thực phẩm hay kiểu ghi khác nhau [36]. Điều kiện: cân ≥4 ngày/tuần và ghi ăn ≥4/7 ngày; nếu không đạt, chuyển sang chế độ dự phòng (phương trình + huấn luyện chỉ theo xu hướng cân). Hiển thị trạng thái "đang hiệu chỉnh" kèm dải bất định cho tới khi SD ≤200 kcal (thường từ ngày 21–28 trở đi). Chọn TDEE thích nghi làm nguồn sự thật là quyết định thiết kế được bằng chứng ủng hộ mạnh; các nguồn không "bắt buộc" điều đó.

**[Đã hiệu chỉnh] Về MacroFactor và mã nguồn mở.** Ba quy tắc "tạm dừng khi >3/7 ngày không ghi", "giữ giá trị tin cậy cuối cùng" và "ngày <50% coi như ghi một phần" **không có** trong bài Expenditure V3 (chỉ được satiago dẫn lại) → coi là hành vi nhà cung cấp chưa xác minh; chỉ mô phỏng hành vi, không chép văn bản, mã hay thương hiệu [37][38]. OpenMacro (MIT, tạo 2026-10-14) có đặc tả `docs/ALGORITHMS.md` đủ chi tiết để triển khai lại, giữ ghi công [31]. satiago (GPL-3.0-or-later) chỉ để đọc ý tưởng: WLS trọng số `e^(−tuổi/14)` với Huber, Kalman chung cho mô/nước/TDEE, hiệu chỉnh nước glycogen `1.85·(√(carb gần đây/carb thường) − 1)` giới hạn ±1.85 kg, hệ số thích nghi 0.24. Bản phát hành trước của satiago từng tuyên bố vượt MacroFactor rồi rút lại; trên log 282 ngày, sai số dự báo 28 ngày là 0.562 kg so với 0.542 kg của MacroFactor [38].

### 1.5 Bộ điều khiển mục tiêu hằng tuần — A5

```text
goal_kg_per_day = r_goal × trendW / 100 / 7          # r_goal in %BW per week, negative for loss
balance         = RHO × goal_kg_per_day              # RHO = 7,700 kcal/kg, same as A4
target          = E + balance
# Only when the goal changes: pre-compensate for adaptation
target          = I0 + (E + balance − I0) / (1 − β)  # β = 0.24 (TEF 0.10 + AT 0.14); I0 = mean intake of complete days, last 14 d
# Clamps, applied in this order
(a) |target − previous target| ≤ 200 kcal per week, except at a goal change
(b) deficit ≤ min(0.25·E, 750); ≤ 500 when lean (BF% < 15 men / < 25 women) or goal = keep/gain muscle
(c) surplus ≤ 0.20·E (default 5–10%)
(d) floors from the safety gate (2.2)
# Pause target changes while A4 is in "hold" or "calibrating", or during a scheduled diet break.
```

**Vì sao dùng một ρ đối xứng.** Ước tính (A4) và đặt mục tiêu (A5) dùng cùng ρ, nên sai số của ρ chỉ ảnh hưởng tốc độ hội tụ, không ảnh hưởng mức ăn ở trạng thái ổn định. Mô phỏng suy ra: TDEE thật 2,500 kcal, ρ thật 7,700, bộ điều khiển dùng ρ 5,000 → mục tiêu tuần hội tụ về 1,950 kcal (đúng mức ăn cho −0.5 kg/tuần) sau khoảng 4 tuần; chỉ con số TDEE hiển thị bị lệch. MacroFactor V3 (cập nhật 2024-10-08) chuyển sang 3,500 kcal/lb cho cả tăng lẫn giảm sau khi mô phỏng cho thấy mật độ bất đối xứng gây ước tính cao dai dẳng khoảng 80 kcal/ngày dưới nhiễu ±1 lb [37]. ρ hợp lý trải từ ~5,000 kcal/kg (rất gầy, phân chia Forbes) đến 9,100–9,400 (giá trị hiệu dụng của Hall & Chow, mỡ thuần) [8][40]. Mức bằng chứng: trung bình cho logic điều khiển, heuristic cho các ngưỡng kẹp.

**Không cộng "calo tập" vào ngân sách ăn. [Đã hiệu chỉnh phạm vi]**

- Hai meta-analysis lớn nhất chỉ về **Apple Watch**. Lambe 2026 (living review, 82 nghiên cứu; riêng EE chỉ 8 nghiên cứu, n=270, 63% nam, 5/8 dùng Series 2 hoặc cũ hơn): sai số EE "không nhất quán và thường lớn", MAPE từ 9.71% (chạy) đến 151.66% (đi bộ); cả 6 nghiên cứu có tính MAPE đều ≥20% ở ít nhất một điều kiện; dị biệt quá lớn nên không gộp được [44]. Choe & Kang 2025 (56 nghiên cứu, 71 effect size EE): bias 0.30 kcal/phút (LoA −2.09 đến 2.69), mọi phân nhóm EE có MAPE >10% (tổng hợp mô tả, không gộp), trong khi không phân nhóm HR nào vượt 10% [45].
- Thiết bị khác: không thiết bị nào hợp lệ cho EE khi đạp xe hoặc tập tạ (7 thiết bị, n=50) [46]; tổng quan ô 2024: bias trung bình khoảng −3% nhưng sai số cá nhân từ −21% đến +15% [47].
- Bù trừ năng lượng: dữ liệu DLW n=1,754 cho thấy bù trừ trung bình 28% qua giảm chuyển hóa nền, tức chỉ khoảng 72% calo hoạt động thêm hiện ra ở TEE (cắt ngang, tăng theo mức mỡ) [48]; một RCT 24 tuần thấy bù trừ ở 48% người tham gia nhưng không có thích nghi chuyển hóa, nên cơ chế còn tranh luận [49]. Levine 1999 là nghiên cứu ăn dư (NEAT chiếm 2/3 mức tăng TEE, dự báo khả năng chống tăng mỡ r = 0.77), không đo bù trừ do tập [50].
- **Quy tắc:** ở chế độ thích nghi cộng 0% (E đã chứa mức hoạt động trung bình). Ở chế độ dự phòng, dùng *phút* tập để chọn PAL, không dùng kcal. Nếu hiển thị kcal hoạt động thì chỉ để tham khảo; nếu sau này muốn cộng bù, tối đa khoảng 50% (heuristic; bản kiểm chứng gợi ý 50–70% hoặc không cộng, luôn hiệu chỉnh lại theo xu hướng cân). Không review nào trực tiếp khuyến nghị "không cộng bù"; đây là suy luận thiết kế.

### 1.6 Dự báo động và giải thích thành phần — A7, A8

- **Port** `src/adult_weight.cpp` (~21 KB) của INSP-RH/bw sang TypeScript hoặc Go. Giấy phép MIT: giữ thông báo bản quyền 2018 của Instituto Nacional de Salud Pública; v1.0.0, commit cuối 2026-05-29 (sửa đơn vị dòng năng lượng glycogen); dùng đầu ra của gói R làm fixture kiểm thử [39].
- **Hằng số (đã đối chiếu mã nguồn):** ρF 9,440.727; ρL 1,816.444; ρG 4,206.501 kcal/kg; γF 3.107075 và γL 21.98853 kcal/kg/ngày; ηF 179.2543 và ηL 229.4455 kcal/kg; βTEF 0.10; βAT 0.14; τAT 14 ngày; `C = 10.4·ρL/ρF`; `F = F0·exp(ρL·(L − L0)/(ρF·C))`. Trạng thái: mỡ F, nạc L, glycogen G, dịch ngoại bào ECF, thích nghi AT; tích phân RK4 bước 1 ngày; `BW = F + L + ECF + 3.7·G`.
- **Khởi tạo:** RMR Mifflin; %mỡ (Jackson) nam `0.14A + 37.31·ln(BMI) − 103.94`, nữ `0.14A + 39.96·ln(BMI) − 102.01`, trừ khi có %BF đo; hiệu chỉnh PAL sao cho TEE nền của mô hình bằng E thích nghi.
- **Phạm vi:** người lớn, phân chia Forbes kiểu người không tập; không mô hình hóa tập kháng lực hay protein cao giữ nạc; dự báo quá 6 tháng chỉ mang tính minh họa.
- **Quy tắc nhanh để giải thích:** mỗi 100 kJ/ngày (≈24 kcal) thay đổi năng lượng ăn → khoảng 1 kg thay đổi cân ở trạng thái ổn định; nửa thời gian khoảng 1 năm, đạt 95% sau khoảng 3 năm — **[Đã hiệu chỉnh]** áp cho "một người trưởng thành thừa cân trung bình" [41]. Mật độ năng lượng: mỡ 39.5 MJ/kg (~9,441 kcal), thay đổi mô nạc 7.6 MJ/kg (~1,816 kcal); quy tắc 32.2 MJ/kg (3,500 kcal/lb) chỉ khớp người có >30 kg mỡ ban đầu [40]; quy tắc 3,500 kcal "đánh giá quá cao rất nhiều" mức giảm cân so với 7 thí nghiệm có kiểm soát (tác giả đầu có xung đột lợi ích với Jenny Craig) [42]. Không bao giờ hứa "X kg vào ngày Y" bằng phép tính tĩnh.
- **Oracle kiểm thử:** so tay với NIDDK Body Weight Planner (còn hoạt động 2026-10-27; không có API; không scrape tự động) [43].
- **A8 (chỉ hiển thị):** tỉ lệ nạc của thay đổi cân `f = 10.4/(10.4 + FM_kg)`; `ρ_comp = f·1,816 + (1 − f)·9,440` kcal/kg → câu kiểu "khoảng X% thay đổi này là mỡ". Không đưa ρ_comp vào A4/A5; phân chia này phóng đại mức mất nạc ở người tập tạ ăn nhiều protein [40][80].

## 2. Tốc độ thay đổi cân nặng, cổng an toàn và chiến lược ăn tùy chọn

### 2.1 Tốc độ mặc định — A6

| Mục tiêu | Preset (%BW/tuần) | Mặc định | Giới hạn | Bằng chứng |
|---|---|---|---|---|
| Giảm mỡ | 0.25 / 0.5 / 0.75 / 1.0 | 0.5 | Trần 1.0. Nếu gầy hoặc mục tiêu giữ/tăng cơ: ≤0.7 và thâm hụt ≤500 kcal/ngày. BMI ≥27.5 (ngưỡng châu Á) được chọn 1.0 | Mạnh–trung bình |
| Tăng cơ nạc | 0.1 / 0.25 / 0.5 | 0.25 | Người mới ≤0.5, nâng cao ≤0.25; dư 5–10% TDEE (trần 20%) | Yếu |
| Recomposition | Duy trì ±5% năng lượng | — | Protein theo 3.2; ≥2–3 buổi tập kháng lực/tuần | Yếu |
| Duy trì | ±0.1 | — | — | — |

Cờ tự động: tốc độ quan sát >1.5%/tuần trong 2 tuần liền, hoặc >1%/tuần khi BMI <20.

- Helms 2014 (khuyến nghị cho VĐV thể hình tự nhiên chuẩn bị thi): giảm 0.5–1%/tuần để giữ cơ [51].
- Garthe 2011 (RCT, 24 VĐV ưu tú: 13 nhóm chậm, 11 nhóm nhanh; tất cả tập 4 buổi kháng lực/tuần): nhóm 0.7%/tuần tăng LBM 2.1%; nhóm nhắm 1.4%/tuần — **[Đã hiệu chỉnh]** thực tế chỉ đạt trung bình khoảng 1.0%/tuần — có LBM −0.2% [52].
- Murphy & Koehler 2022: thâm hụt làm giảm mức tăng LBM (ES −0.57, p=0.02) nhưng không làm giảm sức mạnh (ES −0.31, p=0.28); meta-regression cho thấy thâm hụt khoảng 500 kcal/ngày ngăn tăng LBM; tác giả khuyên tránh thâm hụt >500 kcal/ngày khi muốn giữ cơ [53].
- AHA/ACC/TOS 2013: mục tiêu ban đầu giảm 5–10% cân nặng trong 6 tháng bằng thâm hụt ≥500 kcal/ngày [54].
- Tăng cân: Iraki 2019 (tổng quan tường thuật) gợi ý dư khoảng 10–20%, 0.25–0.5%BW/tuần cho người mới/trung cấp, người nâng cao dư ít và chậm hơn [55]. Helms 2023 (21 người ngẫu nhiên, 17 hoàn thành, 8 tuần; duy trì vs +5% vs +15%): tăng cân nhanh chủ yếu làm tăng nếp gấp da (mỡ) chứ không tăng độ dày cơ, dù nhóm +15% có lợi về 1RM bench. **[Đã hiệu chỉnh]** Mặc định 5–10% là ngoại suy vì thử nghiệm chỉ test 5% và 15% [56]. Recomposition đã được ghi nhận ở người có tập khi kết hợp tập tiến triển và protein cao [57].

### 2.2 Cổng an toàn — A9 (chạy trước mọi con số)

**[Đã hiệu chỉnh]** Thứ tự "sàng lọc trước khi hiển thị mục tiêu calo" là lựa chọn thiết kế suy ra từ các nguồn; không nguồn nào riêng lẻ bắt buộc điều này.

| Điều kiện lúc onboarding | Hành động của app |
|---|---|
| Dưới 18 tuổi | Chặn |
| Đang mang thai | Chặn mọi mục tiêu thâm hụt; hiển thị hướng dẫn tăng cân thai kỳ (ACOG CO 548, tái xác nhận 2026, theo IOM); đề nghị gặp bác sĩ [68] |
| Đang cho con bú | Giảm ≤0.5 kg/tuần (≤2 kg/tháng), với điều kiện của nguồn: mẹ không suy dinh dưỡng và cho bú theo nhu cầu [67] |
| Dùng insulin hoặc sulfonylurea | Ẩn mẫu nhịn ăn; thâm hụt chỉ khi bác sĩ xác nhận; giáo dục về hạ đường huyết. ADA 2026 §5 (áp cho người đái tháo đường): người dùng insulin/thuốc kích thích tiết cần theo dõi y tế khi nhịn ăn [66] |
| Bệnh thận mạn hoặc eGFR <60 | Protein 0.8 g/kg (G3–G5 chưa lọc máu; tránh >1.3; lọc máu 1.0–1.2) và giới thiệu bác sĩ [69] |
| Tiền sử rối loạn ăn uống hoặc SCOFF ≥2/5 | Chế độ hạn chế: không hiện số calo, không có mục tiêu giảm cân, mặc định ẩn xu hướng cân, gợi ý đường dây hỗ trợ/bác sĩ [62][63] |
| BMI <18.5 mà muốn giảm cân | Chặn |
| BMI ≥40 hoặc bệnh đi kèm nặng | Khuyên đồng quản lý với bác sĩ |

**Quy tắc khi chạy:**

- **Sàn năng lượng:** ≥1,200 kcal (nữ) / ≥1,500 kcal (nam); không bao giờ <800 kcal. AHA/ACC/TOS: 1,200–1,500 (nữ) và 1,500–1,800 kcal (nam) "thường đạt" thâm hụt ≥500 kcal/ngày; chế độ rất thấp (<800 kcal) chỉ dùng "trong tình huống hạn chế", tại cơ sở y tế có theo dõi [54]. **[Đã hiệu chỉnh]** Các khoảng này là kê đơn cho người lớn thừa cân/béo phì; app dùng chúng làm sàn là lựa chọn thận trọng. ISSN 2026: chế độ rất thấp (<800) và thấp (800–1,200 kcal) giảm cân nhanh hơn ngắn hạn nhưng không hơn về dài hạn và có thể mất nạc nhiều hơn [58].
- **Năng lượng khả dụng (EA)** cho người gầy hoặc tập nhiều (BF% <15 nam / <25 nữ, hoặc ≥5 giờ/tuần): `EA = (năng lượng ăn − năng lượng tập)/FFM`. Cảnh báo nếu trung bình 14 ngày <30 kcal/kg FFM/ngày, hoặc mất kinh ≥3 tháng, hoặc chấn thương xương tái diễn → gợi ý khám lâm sàng. **[Đã hiệu chỉnh]** Ngưỡng 30 là số từ phòng thí nghiệm, "không nên coi là ngưỡng chẩn đoán" [60]; EA không đo chính xác được ngoài đời; REDs CAT2 là công cụ của bác sĩ để phát hiện/chẩn đoán REDs theo mức độ và phân tầng nguy cơ, không phải công cụ đo năng lượng khả dụng thấp [59]; bản thân REDs như một hội chứng đang bị tranh luận [61]. Năng lượng tập lấy từ đồng hồ kém chính xác (1.5), nên đây chỉ là cờ mềm.
- **Sàng lọc lại** SCOFF mỗi 12 tuần và khi có kích hoạt: tốc độ >1.5%/tuần trong 2 tuần, mục tiêu nằm ở sàn >2 tuần, BMI <20 mà vẫn đang cắt.

**Giới hạn của sàng lọc. [Đã hiệu chỉnh]** SCOFF (≥2/5 câu trả lời "có") có độ nhạy gộp 0.86 (0.78–0.91) và độ đặc hiệu 0.83 (0.77–0.88) qua 25 nghiên cứu, nhưng độ nhạy thấp hơn ở nam, ở rối loạn ăn vô độ và ở mẫu cộng đồng; tác giả kết luận chưa đủ bằng chứng để dùng SCOFF sàng lọc toàn bộ rối loạn ăn uống theo DSM-5 ở tuyến cơ sở/cộng đồng, và nó hợp nhất với phụ nữ trẻ có nguy cơ chán ăn hoặc ăn ói. SCOFF âm tính không có nghĩa là an toàn; app vẫn theo dõi các kích hoạt hành vi [62][63]. Theo dõi calo/thể lực có liên quan với triệu chứng rối loạn ăn uống ở sinh viên (n=493, cắt ngang, chỉ là liên quan) [64]; nhưng một RCT (n=250, BMI ≥27, 12 tháng) cho thấy ghi MyFitnessPal hoặc cân hằng ngày không làm tăng điểm EDE-Q — kết quả chỉ áp cho người lớn thừa cân/béo phì [65]. ADA 2026 §5: với người có nguy cơ ăn uống bất thường, theo dõi chặt thức ăn/cân nặng "có thể chống chỉ định" [66].

**Giấy phép:** điều khoản tái sử dụng nguyên văn 5 câu SCOFF (Morgan 1999, BMJ) chưa được kiểm tra → xác minh trước khi đưa nguyên văn vào app thương mại [62]; REDs CAT2 (BMJ) ghi "không tái sử dụng thương mại" → tự viết logic cảnh báo [59]; ADA 2026 chỉ cho dùng giáo dục phi thương mại và cấm text/data mining hay ML khi chưa xin phép → diễn giải lại, không nạp vào RAG [66].

### 2.3 Chiến lược ăn tùy chọn — A14 (không bao giờ là mặc định)

- **IF/TRE:** NMA 99 RCT (n=6,582): mọi biến thể nhịn ăn gián đoạn và hạn chế liên tục (CER) đều hơn ăn tự do; chỉ nhịn cách ngày (ADF) hơn CER (−1.29 kg, 95% CI −1.99 đến −0.59), chủ yếu ở thử nghiệm ngắn; thử nghiệm ≥24 tuần không thấy lợi thế so với CER; tác giả gọi khác biệt là nhỏ [70]. NEJM 2022 (n=139, 12 tháng): ăn trong khung 08:00–16:00 kèm hạn chế calo so với chỉ hạn chế calo: −8.0 vs −6.3 kg (chênh −1.8; 95% CI −4.0 đến 0.4) [71]. → Cửa sổ ăn 8–10 giờ chỉ là sở thích; bị chặn với người dùng insulin/sulfonylurea.
- **Nghỉ ăn kiêng (diet break):** MATADOR — **[Đã hiệu chỉnh]** 51 nam béo phì được phân ngẫu nhiên, nhưng con số 14.1 vs 9.1 kg chỉ tính trên người hoàn thành theo phác đồ (17 vs 19); khẩu phần 67% mức duy trì trong 8 khối 2 tuần, xen 7 khối 2 tuần ăn cân bằng (tổng 30 tuần); REE hiệu chỉnh theo thành phần cơ thể giảm ít hơn (−360 vs −749 kJ/ngày) [72]. ICECAP (n=61 người đã tập, 32 nữ): 4×3 tuần hạn chế xen 3×1 tuần nghỉ so với 12 tuần liên tục: không khác về mỡ, FFM, cân nặng; nhóm có nghỉ ít đói hơn [73]. → Đề xuất 1–2 tuần ăn ở mức E sau 6–12 tuần thâm hụt, hoặc khi tuân thủ giảm (ăn vượt mục tiêu >15% trong 2 tuần). A4 vẫn ước tính; A5 tạm dừng theo dõi tốc độ.
- **Refeed carb 1–2 ngày/tuần:** một RCT nhỏ (n=27) có vẻ giữ được FFM và RMR, nhưng phân tích lại chỉ thấy khác ở FFM khô → bằng chứng yếu [74][75].
- **Số bữa:** 3–6 bữa tùy thích, miễn là ≥3 bữa giàu protein; ISSN 2026 coi IF tương đương CER và cho cá nhân hóa tần suất bữa [58].

## 3. Mục tiêu macro và chuyển thành bữa ăn Việt

### 3.1 Hai bộ chuẩn và cách dung hòa ("hồ sơ VN-2026")

Nhu cầu dinh dưỡng khuyến nghị cho người Việt bản 2026 (Viện Dinh dưỡng tóm tắt ngày 2026-08-03; sách đầy đủ chưa đăng trực tuyến) và tháp dinh dưỡng người trưởng thành 2025 (QĐ 640/QĐ-VDD, 26/05/2025) đặt các biên khác với chuẩn dinh dưỡng thể thao quốc tế [86][87]. Viện Dinh dưỡng lưu ý năng lượng cho VĐV phải dựa trên mức tiêu hao thực tế, và giá trị NRV trên nhãn không được dùng để xây thực đơn [86]. Không tìm thấy hướng dẫn dinh dưỡng thể thao chính thức của Việt Nam, nên các mục tiêu theo tập luyện lấy từ position stand quốc tế, kẹp trong biên của Viện Dinh dưỡng.

| Chất | Viện Dinh dưỡng 2026 / tháp 2025 | Chuẩn thể thao quốc tế | Mặc định của engine |
|---|---|---|---|
| Protein | RNI ≈0.93 g/kg/ngày (PDCAAS khẩu phần 0.89); bỏ tỉ lệ đạm động vật/tổng; khuyên không vượt 2 g/kg/ngày lâu dài; NRV nhãn 50 g [86] | ISSN 2026: 1.2–1.6 (chung), 1.6–2.2 (tập kháng lực), 1.9–3.2 g/kg (người gầy tập kháng lực đang thâm hụt) [58] | Theo 3.2; trần mặc định 2.0 g/kg; vượt 2.0 chỉ trong "giai đoạn cắt" do người dùng bật, có ngày kết thúc |
| Chất béo | 20–25% năng lượng, không quá 25%; trans 0–1%; cholesterol <300 mg; EPA+DHA 250 mg [86] | 20–35% (ACSM/AND/DC 2016) [88][89]; ≥0.5 g/kg [55] | Sàn `max(20%·E, 0.5 g/kg)`; mặc định 25%; cho chọn tới 35% kèm nhãn "ngoài khuyến nghị Viện Dinh dưỡng" |
| Carbohydrate | 50–65% năng lượng [86] | 3–5 g/kg (<1 giờ tập/ngày), 5–7 (~1 giờ), 6–10 (1–3 giờ), 8–12 (>3 giờ) [88][89] | Phần còn lại; cảnh báo mềm nếu <3 g/kg khi tập ≥5 giờ/tuần, hoặc <50% năng lượng |
| Chất xơ | >21 g (nam 18–49), >18 g (nữ); từ 50 tuổi >20/17 g [86] | 14 g/1,000 kcal (DGA/IOM AI) [90] | Sàn = mức của Viện Dinh dưỡng; mức "tốt" = 14 g/1,000 kcal |
| Đường tự do | <10% năng lượng, tốt hơn <5% [86] | — | ≤10% |
| Muối/natri | <5 g muối/ngày; 5 ml nước mắm = 1 đơn vị (1 g muối) [87] | — | Na ≤2,000 mg; dùng natri p90 cho món đường phố |
| Béo bão hòa | — | ≤10% năng lượng (DGA 2025–2030) [81] | Cảnh báo |
| Rượu | — | 7 kcal/g; "không có mức an toàn" [91][92] | Ghi riêng, ngoài phép chia macro |

Biên carbohydrate 50–65% là chuẩn dân số; trong giai đoạn protein cao, carbohydrate có thể xuống dưới 50% → engine coi đây là ràng buộc mềm và giải thích cho người dùng.

### 3.2 Protein — A10 (đã dung hòa với Viện Dinh dưỡng)

```text
ref_kg = BW if BMI < 30 else weight at BMI 25          # engineering heuristic, weak
base g/kg:
  no resistance training (RT)        → 1.4  (range 1.2–1.6)
  RT, maintenance or surplus         → 1.6  (up to 2.2)
  RT, energy deficit                 → 2.0
  lean RT in deficit (opt-in cut)    → 2.4  (range 1.9–3.2), or 2.3–3.1 g/kg FFM when FFM is known
age ≥ 65                             → minimum 1.2
CKD flag                             → 0.8 (overrides everything)
VN-2026 default cap                  → 2.0 g/kg BW; above 2.0 only inside a dated, flagged cut phase
absolute cap                         → 3.2 g/kg BW
plant-heavy (< 40% of protein from animal or soy over 7 d) → +10% (heuristic)
protein_g_per_day = base × ref_kg    # recompute weekly from trend weight
per meal: ≥ 3–4 meals; target 0.4 g/kg (bounds 0.3–0.55, ≈ 20–40 g); leucine ≈ ≥ 2 g (heuristic)
```

- Morton 2018 (49 RCT, n=1,863): lợi ích FFM chững ở 1.62 g/kg/ngày (95% CI 1.03–2.20, nằm trong toàn văn; bài có erratum 2020) [76]. Nunes 2022 (74 RCT): protein cao hơn tăng LBM khi tập (SMD 0.22) ở ≥1.6 g/kg dưới 65 tuổi và 1.2–1.59 g/kg từ 65 tuổi [77].
- ISSN 2017: 1.4–2.0 g/kg; 2.3–3.1 g/kg (theo cân nặng) khi hạ năng lượng; 0.25 g/kg hoặc 20–40 g mỗi liều với 700–3,000 mg leucine, mỗi 3–4 giờ; 30–40 g casein trước khi ngủ [78]. Helms 2014: 2.3–3.1 g/kg **FFM**, tăng theo mức thâm hụt và độ gầy [79].
- Longland 2016 (40 nam trẻ, 4 tuần, −40% năng lượng, tập kháng lực + HIIT 6 ngày/tuần, mô hình 4 ngăn): 2.4 so với 1.2 g/kg → LBM +1.2 vs +0.1 kg, mỡ −4.8 vs −3.5 kg; tác giả gọi đây là thử nghiệm chứng minh nguyên lý [80].
- ISSN 2026 (epub 2026-10-13): ≥3 bữa giàu protein; tổng protein trong ngày quan trọng hơn cách chia bữa [58]. DGA 2025–2030: 1.2–1.6 g/kg/ngày [81].
- Phân bữa: 0.4 g/kg/bữa × ≥4 bữa, tới 0.55 g/kg/bữa khi ăn 2.2 g/kg/ngày [82]; 100 g so với 25 g protein cho đáp ứng đồng hóa lớn hơn và dài hơn 12 giờ, nên không có trần cứng mỗi bữa [83].
- Chất lượng protein trong bữa nhiều cơm: DIAAS 37 (gạo trắng nấu chín) và 42 (gạo lứt), đo trên chuột [84] → gắn cờ ngày có >60% protein từ cơm hoặc lúa mì, gợi ý cá, trứng, đậu phụ/đậu nành, thịt nạc, sữa.
- Thận: meta-analysis 28 thử nghiệm (n=1,358; protein cao = ≥1.5 g/kg, ≥20% năng lượng hoặc ≥100 g/ngày): thay đổi GFR không khác (SMD 0.11, p=0.16) [85]. **[Đã hiệu chỉnh]** Các thử nghiệm không đi tới 3.2 g/kg, nên "an toàn tới 3.2" là ngoại suy. Bệnh thận mạn: 0.8 g/kg [69].
- **Dung hòa:** Viện Dinh dưỡng khuyên không vượt 2 g/kg lâu dài [86], trong khi dữ liệu thể thao ủng hộ 2.0–2.4 g/kg (tới 3.2) trong giai đoạn thâm hụt ngắn. Engine mặc định ≤2.0; "giai đoạn cắt" là tùy chọn có ngày kết thúc, hiển thị rõ "vượt khuyến nghị dài hạn của Viện Dinh dưỡng". Mức bằng chứng: mạnh cho dải 1.6–2.2, trung bình cho mức trong thâm hụt.

### 3.3 Bộ giải chất béo, carbohydrate, xơ, rượu — A11

```text
kcal       = 4·P + 4·C + 9·F + 7·alcohol_g      (+ 2·fibre_g only when fibre is listed separately)
F_floor_g  = max(0.20·target/9, 0.5·BW)
F_g        = max(F_floor_g, fat_share·target/9)  # fat_share default 0.25 (NIN ceiling), user range 0.20–0.35
C_g        = (target − 4·P − 9·F_g − 7·alcohol_g) / 4
if C_g < 3·BW and training ≥ 5 h/week   → soft warning; suggest lowering fat toward its floor
if 4·C_g < 0.50·target                  → soft note: below the NIN carbohydrate band
fibre_floor = 21 g (men 18–49) | 18 g (women) | 20/17 g from age 50 ; fibre_good = 14·target/1000
saturated fat ≤ 10% energy (warning) ; free sugar ≤ 10% energy ; sodium ≤ 2,000 mg
alcohol: separate log at 7 kcal/g, outside the P/F/C split, with a "no safe level" nudge
```

Hệ số Atwater: protein 4, carbohydrate 4, chất béo 9, rượu 7 (6.9), chất xơ 2 kcal/g [91]. Chế độ ketogenic chỉ được chọn sau cổng an toàn và kèm ghi chú mất FFM nhiều hơn [58]. Mức bằng chứng: trung bình.

### 3.4 Từ macro đến bữa ăn Việt — tóm tắt đặc tả "Mâm-MIGP"

1. **LLM không đặt khẩu phần.** Schema đầu ra của LLM không có trường số lượng; nếu lời giải thích chứa con số không khớp JSON của solver thì sinh lại (mục 0.2).
2. **Mô hình:** mixed-integer goal program theo slot món. Biến nhị phân chọn món cho từng bữa; biến nguyên cho đơn vị khẩu phần (nửa bát con cơm, nửa phần món mặn); biến lệch (deviation) với trọng số chuẩn hóa `w = 1/max(T, 1)`. **[Đã hiệu chỉnh]** Bằng chứng so sánh đến từ một preprint một tác giả, mức nguyên liệu, chỉ 4 macro: 270 bài toán cho mỗi phương pháp (810 lượt chạy cho 3 phương pháp); MIGP khả thi 100% so với 48% của IP ràng buộc cứng (dải ±5%, thất bại cả 90 bài "tham vọng"); tốt hơn hẳn GP + làm tròn ở 66% số bài (≈98% bài thường, ≈2% bài tham vọng) và không bao giờ kém hơn; khoảng cách nguyên bằng 0 khi có ≥15 thực phẩm; trung vị 13 ms / 47 ms / 1.1 s với 8 / 15 / 25 thực phẩm (cùng solver HiGHS qua scipy) [95]. Chưa nguồn nào thử MIGP theo slot món; đây là tổng hợp thiết kế.
3. **Cấu trúc slot:** bữa đường phố = 1 món suất cố định + biến thể (cỡ, bỏ nửa nước dùng, thêm trứng). Mâm cơm = cơm 2–8 đơn vị nửa bát con (nửa bát con = 50 g cơm = 20 g carbohydrate), 1–2 món mặn (phần của người dùng theo bước nửa phần), ≥1 món rau, ≤1 canh, natri cố định cho nước chấm chung [87].
4. **Mục tiêu theo thứ tự từ điển:** (L1) lệch năng lượng và protein; (L2) dải chất béo, xơ, natri, đường tự do, protein ≥0.25 g/kg mỗi bữa chính; (L3) chi phí, đa dạng, gần thói quen. Rào cứng: năng lượng trong ±10%, protein ≤2.0 g/kg (trừ khi bật giai đoạn cắt).
5. **Natri thường là ràng buộc chặn:** một tô phở bò húp hết nước chứa khoảng 4–5 g muối; một ngày phở – cơm rang – trà sữa – bữa tối ở nhà chứa khoảng 8–13 g, so với khuyến nghị <5 g [93]. Cùng tên món nhưng số liệu chênh lớn (Phở trâu 466.7 kcal/678 mg Na; Phở Thìn 873 kcal/3,715 mg) [94] → dùng natri p90 trong ràng buộc và biến thể "bỏ nửa nước dùng".
6. **Hiệu năng** (đo trong phiên nghiên cứu, dữ liệu tổng hợp, MacBook M3 Pro): highs-js 1.15.4 (MIT, 2026-10-16) giải mô hình cả ngày 290 biến nhị phân + 122 biến nguyên + 315 ràng buộc trong khoảng 0.49–0.60 s lần đầu và 0.33–0.35 s khi ấm (Node 22.23, Bun 1.3.13; `mip_rel_gap` 0.001; tải module 16–21 ms); `highs.wasm` 3.53 MB (~1.21 MB gzip) [96]. Bài toán chỉ chỉnh khẩu phần 12 món: YALPS 0.6.4 (MIT) khoảng 6.5–8.3 ms [97]. Chưa đo trên Safari iPhone → chạy solver trên VPS trước.
7. **Chất "khó đạt":** canxi và sắt thường không đạt được bằng thực phẩm Việt thực tế (ở thiếu nữ Thái Nguyên, không kịch bản thực tế nào đạt) [99] → báo là "không đạt được" thay vì ép thực đơn phi lý.
8. **Kế hoạch thay đổi tối thiểu** từ 1–2 tuần nhật ký: ở 1,171 người Pháp, một nửa khẩu phần mô hình chỉ thay chưa tới 5 món quen [98].
9. **Dữ liệu món ăn của Viện Dinh dưỡng:** 1,024 món theo khẩu phần (không có gram), ghi "Bản quyền thuộc Viện Dinh Dưỡng Quốc Gia"; chỉ seed cho dùng cá nhân, không bulk-scrape API không tài liệu, xin phép trước khi phát hành cho nhiều người [94].

## 4. Thành phần cơ thể

### 4.1 Chọn phương trình (giải quyết mâu thuẫn giữa các nhánh nghiên cứu)

Các bản nháp mâu thuẫn: một nhánh đề xuất phương trình một-vị-trí của Quân đội Mỹ; nhánh năng lượng đề xuất ensemble nghịch phương sai có cả Navy. Sau kiểm chứng, quyết định như sau:

1. **Loại phương trình Army one-site khỏi engine.** Army Directive 2026-13 (ngày chỉ mục 2026-07-01) đặt WHtR <0.55 làm tiêu chuẩn ABCP duy nhất, bãi bỏ AD 2023-11, 2023-08 và 2025-17, thay thế một phần AD 2025-18, và cấm dùng phép đo thước dây để phản bác kết quả WHtR; HQDA đang đánh giá WHtR trong 180 ngày nên ngưỡng 0.55 còn có thể đổi [100]. **[Đã hiệu chỉnh]** Việc bãi bỏ là chính sách, không chứng minh sai số. Lý do kỹ thuật: hệ số chính sách (nam `−26.97 − 0.12·lb + 1.99·abd_in`; nữ `−9.15 − 0.015·lb + 1.27·abd_in`) thấp hơn mô hình gốc Taylor 2024 khoảng 2.1–2.7 điểm ở kích thước điển hình (tính đại số; bài McClung tự mâu thuẫn khi gán nhãn offset), và so với DXA GE Lunar ở lính Mỹ gốc Á/Thái Bình Dương đọc thấp −3.67 điểm ở nữ (95% CI −4.70 đến −2.64) và −2.96 ở nam (−3.50 đến −2.42); toàn mẫu −2.57 ± 0.09 (SE) [101][102]. Phân tích NHANES (n=26,090) cho thấy phương trình 2024 không cải thiện độ chính xác cho nữ và làm tăng đánh giá thấp ở người vượt chuẩn [103]. Ở dân thường (n=96, vòng bụng từ quét 3D), phương trình gần như không lệch so với DXA nhưng +1.3 ± 4.8 so với mô hình 4 ngăn, LoA 9.5–10.2 điểm, có lệch tỉ lệ [104]. Mã "ALARACT 053/2024" chưa xác minh được.
2. **Navy/Hodgdon chỉ là tùy chọn "nâng cao", không vào bộ mặc định.** Ở lính Mỹ gốc Á/Thái Bình Dương, Hodgdon đọc thấp −2.94 / −3.01 điểm (nữ) và −5.00 / −4.86 (nam), RMSE 4.77 (nữ) và 6.00 (nam) [102][101]. **[Đã hiệu chỉnh]** Bản nháp từng đề xuất cộng +2.5 (nam) và trừ 1.8 (nữ) cho Navy dựa trên Potter 2022, nhưng nghiên cứu đó kiểm định phương trình vòng bụng của Thủy quân lục chiến Mỹ (không phải Hodgdon) trên lính khỏe mạnh 18–57 tuổi [111]; trừ 1.8 cho nữ gốc Á còn làm nặng thêm sai số đánh giá thấp.
3. **Bộ mặc định:** Ho-Pham 2015 (người Việt, theo BMI), RFM (theo vòng bụng), Lee 2021 KNHANES (tuổi, chiều cao, cân nặng, vòng bụng).
4. **Cân BIA thông minh:** chỉ dùng xu hướng trên cùng một thiết bị. Ở 456 người Việt, BIA đa tần đọc %BF thấp hơn DXA Hologic Horizon W 6.19 điểm và FFM cao hơn 4.26 kg [119].
5. **Ảnh cơ thể:** chỉ dùng định tính và cho lời nhận xét của LLM; không đưa số %BF do LLM ước vào engine. Ảnh 2D tốt ở mức nhóm (meta-analysis: r 0.90; MD −0.59, 95% CI −1.24 đến 0.05; dị biệt cao) [110]; nghiên cứu Thái Lan (n=929, có đồng tác giả của hãng): CCC 0.90, RMSE 2.8–2.9 so với DXA, chỉ cắt ngang [114]. **[Đã hiệu chỉnh — cập nhật 2026]** Các app ảnh 2D không thay thế được cho nhau và không app nào tương đương DXA trong ±2% [115]; có lệch theo giới và sắc tộc (nữ +3.9 điểm) [116]; chưa app 2D nào được kiểm định theo dõi thay đổi; trong một nghiên cứu 12 tuần (n=50), quét quang học 3D bằng smartphone và NIRS bắt thay đổi tốt nhất [117]; BIA không tương đương mô hình 4 ngăn ở mức cá nhân (LoA 15–20 điểm) [118].
6. **Thay ensemble nghịch phương sai của bản nháp** (SD giả định: ảnh 2.9, Navy 3.7/4.6, Ho-Pham 3.9, Deurenberg 4.1, RFM 4.5, BIA 4.5) bằng **trung vị các thành viên tương thích**, vì sai số giữa các phương trình tương quan, thang DXA tham chiếu khác nhau, và một số prior đã bị gán sai nguồn.

### 4.2 Công thức và test vector

| Phương trình | Công thức | Phạm vi hợp lệ và sai số | Test vector (dung sai ±0.3) |
|---|---|---|---|
| Ho-Pham 2015, Model I [105] | `PBF = −18.9 − 10.9·male + 0.044·age + 3.473·BMI − 0.051·BMI²` | 1,217 người TP.HCM (355 nam, 862 nữ; tuổi TB khoảng 47), Hologic QDR 4500 (không nêu phiên bản phần mềm hay hiệu chỉnh NHANES); R² 0.71; SD dư khoảng 3.9 điểm; khoảng 95% khoảng ±7.7; đỉnh parabol ở BMI 34.05 và chỉ 15 người có BMI ≥30 → kẹp BMI 16–32, tuổi 20–80; chưa có kiểm định ngoài | (nam, 50 tuổi, BMI 25) → 27.35 (bài: 27.2); (nữ, 50, 25) → 38.25 (38.1); (nam, 50, 18.5) → 19.2 (19.1) |
| RFM [106][107][108] | Nam `64 − 20·(H/W)`; nữ `76 − 20·(H/W)`; H, W cùng đơn vị | NHANES, vòng bụng ở mào chậu; không xây dựng trên người châu Á; ở Hàn Quốc lệch +1.32 (LoA ±8.11) ở nam, +2.63 (±9.47) ở nữ; mỗi cm vòng bụng ≈0.5–0.6 điểm %BF | Nam H 168, W 80 → 22.0; nữ H 155, W 72 → 32.9 |
| Lee 2021 KNHANES [109] | Nam `FM = −0.450 − 0.007·age − 0.131·Ht + 0.311·Wt + 0.201·WC`; nữ `FM = 11.509 − 0.012·age − 0.171·Ht + 0.526·Wt + 0.060·WC`; `%BF = 100·FM/Wt` (cm, kg) | n=17,608, Hologic Discovery W, vòng bụng giữa bờ sườn và mào chậu; SEE 2.75/2.25 kg (khoảng 4 điểm %BF); ICC kiểm định 0.914/0.952 (chỉ chia 70/30 nội bộ); giấy phép CC BY-NC 4.0 | Nam 30 tuổi, 168 cm, 62 kg, WC 80 → 12.69 kg = 20.5%; nữ 30, 155, 50, 72 → 15.26 kg = 30.5% |
| Navy/Hodgdon (tùy chọn) [134][102] | Inch: nam `86.010·log10(abd − neck) − 70.041·log10(Ht) + 36.76`; nữ `163.205·log10(waist + hip − neck) − 97.684·log10(Ht) − 78.387`. Dạng cm chính xác: hằng số +30.295 (nam), −104.912 (nữ) | Nam: vòng bụng ngang rốn; nữ: eo nhỏ nhất và mông chỗ nhô nhất; cổ ngay dưới thanh quản. Người gốc Á đọc thấp 3–5 điểm; không theo dõi được thay đổi | Nam Ht 168, bụng 80, cổ 36 cm → 15.8; nữ Ht 155, eo 72, mông 90, cổ 31 → 26.7 |
| Deurenberg 1991 (dự phòng cho người không phải châu Á) [131] | `1.20·BMI + 0.23·age − 10.8·male − 5.4` | Chỉ người lớn (≤15 tuổi có công thức khác); SEE 4.1; cao hơn thực ở người béo phì | — |

**[Đã hiệu chỉnh]**
- Ho-Pham: abstract ghi "từ 20 tuổi" nhưng phần phương pháp lấy mẫu từ 18 tuổi; mẫu "ngẫu nhiên" được rút từ danh sách các tổ chức cộng đồng; khoảng ghi "95% CI" ở Bảng 5 thực chất là khoảng dự đoán cá nhân; Europe PMC liệt kê 44–45 bài trích dẫn và không bài nào kiểm định ngoài. Đây là phương trình dự đoán %BF từ DXA duy nhất cho người Việt trưởng thành trong tài liệu tiếng Anh trên PubMed/Europe PMC (chưa tra tạp chí tiếng Việt); đường bách phân vị của Vietnam Osteoporosis Study 2021 là tham chiếu, không phải phương trình dự đoán.
- RFM: R² 0.75/0.69 là của tập kiểm định NHANES 2005–06 (tập xây dựng: nữ 0.66). Ở Hàn Quốc (phân tích 18,613 người), R² chỉ 0.442 (nam) và 0.381 (nữ); AUC nhận diện béo phì theo %BF ở nam là RFM 0.79 so với BMI 0.78, nhưng ở nữ BMI tốt hơn có ý nghĩa (0.83 so với 0.80) [108]. Meta-analysis: RFM ở người lớn có MD +0.76 (95% CI −0.25 đến 1.77, cắt qua 0), r 0.74 (5 nghiên cứu, n=19,179, I² 94%) [110].
- Navy: một số bài peer-review in phương trình nữ thiếu số hạng vòng mông, và in hằng số cm là +30.396/−104.902 → triển khai từ dạng inch, tính hằng số cm trong code [111][127].
- Army: chỉ dùng để tham chiếu; mô hình gốc Taylor 2024 không offset là nam `−27.05 + 2.06·abd − 0.12·lb`, nữ `−8.06 + 1.25·abd − 0.004·lb` (inch, pound) [102].
- "Người châu Á nhiều mỡ hơn ở cùng BMI" còn tranh cãi: tổng quan 2002 nói +3–5 điểm [132], nhưng phụ nữ Việt và phụ nữ da trắng Mỹ đo cùng loại máy có PBF 35.1 so với 35.0 ở cùng BMI (P=0.87) [133] → không cộng một "offset châu Á" chung vào phương trình phương Tây.

### 4.3 Bộ ước tính tổng hợp và khoảng bất định (tổng hợp thiết kế, cần kiểm định trên dữ liệu NHANES người gốc Á)

```text
1. Normalise units; reject age < 20 or > 80, BMI < 16 or > 35, WHtR < 0.35 or > 0.75.
2. Members: HP (only if BMI 16–32); RFM and LEE when waist is measured.
3. Muscular guard: if BMI ≥ 25 and WHtR < 0.47 (or trained ≥ 6 months) → drop HP.
4. Point estimate = median(members); HP alone when there is no waist.
5. Band: 68% = ±4, 95% = ±8 points; widen to ±10 if HP only, age > 70 or BMI ≥ 30;
   add 0.5·(max − min) when the member spread exceeds 4 points.
6. Optional DXA calibration: offset = DXA − ensemble at scan date (store brand + software version);
   apply for 12 months and label the result "calibrated".
7. FFM = W·(1 − %BF/100); FFMI = FFM/h²; normalised FFMI = FFMI + 6.3·(1.80 − h).
8. Output a whole-number range + category; recompute at most monthly with 3-point smoothing.
```

**Lý do.** (a) Mỗi phương trình mang theo thang DXA của nó: NHANES chuyển 5% khối nạc sang mỡ (QDR-4500A đọc FFM cao 5 ± 1% ở 1,195 người), riêng hiệu chỉnh này làm %BF của mẫu Việt dịch +3.1 đến +3.5 điểm (tính suy ra) [120][121]; 99 người quét trên ba máy cho 36.4% (Hologic Horizon A), 35.2% (GE iDXA), 34.4% (Hologic Discovery A) [122] → chọn thang Hologic hiệu chỉnh NHANES và không trộn các phương trình fit trên GE Lunar (quân đội Mỹ, Thái Lan). (b) Bất định ít ảnh hưởng mục tiêu dinh dưỡng: SD dư 3.9 → SD của FFM khoảng 2.4 kg ở nam 62 kg → BMR Cunningham ±53 kcal và protein 2.3 g/kg FFM ±5.6 g/ngày (tính suy ra) [16]; nhưng dải ±8 điểm ở mức 95% có thể lật quyết định cắt/tăng/recomp → để WHtR quyết định (4.5). (c) FFMI: 157 VĐV nam, người không dùng steroid đạt tối đa 25.0; kết quả sơ bộ, chỉ ở nam; dùng hằng số 6.3 (nhiều máy tính dùng nhầm 6.1); không coi 25 là trần cứng, không áp cho nữ, không bao giờ ngụ ý dùng steroid; chỉ hiển thị kèm dải %BF [130].

### 4.4 Ngưỡng phân loại

| Chỉ số | Ngưỡng | Nguồn |
|---|---|---|
| BMI (Bộ Y tế, QĐ 2892/QĐ-BYT 2022, trích qua Tran 2026 vì máy chủ của Bộ không truy cập được) | <18.5 thiếu cân; 18.5–22.9 bình thường; 23–24.9 thừa cân; ≥25 béo phì. Cần đối chiếu văn bản gốc cho ranh giới béo phì độ II | [124] |
| BMI — điểm hành động y tế công cộng cho người châu Á (WHO 2004) | 23 / 27.5 / 32.5 / 37.5. **[Đã hiệu chỉnh]** Đây là "điểm hành động", không phải phân loại chính thức cho người châu Á | [123] |
| WHtR (NICE, áp khi BMI <35) | 0.40–0.49 khỏe mạnh; 0.50–0.59 tăng; ≥0.60 cao | [125] |
| WHtR ở người Việt (hội chứng chuyển hóa, n=4,701) | 0.53 (nam) / 0.51 (nữ) | [126] |
| WHtR và thể lực (2,153 lính thủy đánh bộ Mỹ) | Tương quan với %BF DXA: r 0.754 (nam), 0.677 (nữ); thể lực bắt đầu giảm từ khoảng 0.48–0.50 | [127] |
| %BF (thang Hologic hiệu chỉnh NHANES, trừ Ho-Pham) | Nam <18 / 18–25 / 25–30 / ≥30; nữ <30 / 30–36 / 36–40 / ≥40 (40–42 là vùng xám) | [128][105][107] |

NHANES (n=16,918): thừa cân 25% (nam) / 36% (nữ), béo phì 30% / 42%; không có ca hội chứng chuyển hóa dưới 18% (nam) và 30% (nữ) [128]. Lancet Commission 2025: xác nhận thừa mỡ bằng đo trực tiếp hoặc ít nhất một chỉ số nhân trắc (vòng eo, tỉ lệ eo/hông, WHtR) bên cạnh BMI, với ngưỡng phù hợp sắc tộc [129].

### 4.5 Cổng quyết định giảm mỡ / recomp / tăng nạc (tổng hợp, chưa kiểm định)

```text
WHtR = waist / height                          # one fixed measurement site
fat_loss_first if WHtR ≥ 0.50 or BMI ≥ 25 or ensemble_lower_bound ≥ obesity cut (men 30, women 40)
recomposition  if 0.47 ≤ WHtR < 0.50 or %BF point estimate in the elevated band (men 25–30, women 36–40)
lean_gain_ok   if WHtR < 0.47 and BMI < 23 and the %BF band is not elevated
hysteresis: switch phase only after 2 consecutive weekly WHtR readings or 2 monthly %BF estimates agree
metabolic-risk tier: WHtR ≥ 0.53 (men) / ≥ 0.51 (women)
```

### 4.6 Quy trình đo và theo dõi tiến độ

- Một vị trí vòng bụng cố định (gợi ý: giữa xương sườn thấp nhất và mào chậu, buổi sáng, sau khi thở ra, đo hai lần lấy trung bình) và lưu vị trí cùng mỗi lần đo; đổi vị trí làm RFM dịch 0.5–0.6 điểm mỗi cm.
- Nhịp đo: thước dây 2–4 tuần một lần; ảnh hằng tháng, cùng tư thế và ánh sáng; BIA hằng tuần, cùng điều kiện; chỉ so sánh thay đổi trong cùng một phương pháp và qua ít nhất 8–12 tuần.
- Phương trình chu vi không bắt được thay đổi ngắn hạn: ở 1,407 tân binh sau 8 tuần, DXA giảm 4.0 (nữ) và 3.3 (nam) điểm, phương trình chu vi chỉ cho 0.0 và −2.2; lúc đầu đã đọc thấp khoảng 6 điểm [112]. BIA: sai số lặp 0–0.49%, sai số hằng −3.5 đến +11.7%, SEE 3.1–7.5%; khi theo dõi thay đổi SEE 1.7–2.6% (CCC 0.37–0.78), vài máy có thể dùng theo dõi [113].
- Màn hình tiến độ hiển thị vòng eo, xu hướng cân, WHtR và ảnh; không hiển thị "thay đổi %BF ước tính".

## 5. Tập kháng lực

### 5.1 Nền tảng: ACSM 2026

ACSM Position Stand 2026 (Currier … Phillips; MSSE 58(4):851–872; epub 2026-03-05, số tháng 4/2026) **cập nhật** (bài viết dùng chữ "updates", không phải "thay thế") position stand 2009 [135]. Đây là tổng quan của 137 systematic review về RCT (>30,000 người; người lớn khỏe mạnh ≥18 tuổi; can thiệp 6–52 tuần; tìm kiếm tới 10/2024); phần lớn bằng chứng đến từ người chưa có kinh nghiệm. Giấy phép CC BY-NC-ND 4.0 → chỉ trích dẫn và diễn giải, không chép bảng hay văn bản vào app thương mại.

| Mục tiêu | Yếu tố có lợi | Không ảnh hưởng nhất quán |
|---|---|---|
| Sức mạnh | Tải ≥80% 1RM (liều–đáp ứng), ROM đầy đủ, 2–3 set/bài, bài tập đặt đầu buổi, ≥2 buổi/tuần, eccentric flywheel | Tập tới failure, máy so với tạ tự do, cấu trúc set, thời gian căng cơ (TUT), BFR, thời gian nghỉ (<1 vs >1 phút), mô hình chu kỳ hóa |
| Phì đại | ≥10 set/nhóm cơ/tuần (liều–đáp ứng), eccentric/eccentric overload | Tải 30–100% 1RM, tần suất khi đã cân bằng volume, thứ tự bài |
| Công suất | 30–70% 1RM, volume thấp–vừa (≤24 rep×set), cử Olympic, concentric nhanh | — |

Khuyến nghị đi kèm: gắng sức "gần failure", khoảng 2–3 RIR — **[Đã hiệu chỉnh]** chính bài viết nói bằng chứng chưa đủ để đặt mục tiêu RIR chính xác, nên đây là mặc định thực dụng chứ không phải con số có bằng chứng; phủ đẩy/kéo thân trên và thân dưới (ý kiến tác giả); cá nhân hóa để tăng tuân thủ; lợi ích giảm dần khi vượt khoảng 2–3 set/bài (sức mạnh) và 18–20 set/tuần (phì đại), nên dùng ≥2 set/bài [135]. Chi tiết kế thừa từ ACSM 2009: người mới 8–12RM; tăng 2–10% tải khi vượt mục tiêu 1–2 rep; 2–3, 3–4, 4–5 buổi/tuần cho người mới, trung cấp, nâng cao; phì đại 1–12RM nhấn mạnh 6–12RM, nghỉ 1–2 phút [136]. WHO 2020: tập tăng cơ cường độ vừa trở lên cho mọi nhóm cơ lớn ≥2 ngày/tuần; người cao tuổi tập đa thành phần (thăng bằng + sức mạnh) ≥3 ngày/tuần [137].

### 5.2 Volume tuần theo "set phân số"

```text
for each completed working set s of exercise e in the trailing 7 days:
    skip warm-up sets; skip sets logged at RIR ≥ 5 ("junk" sets, heuristic)
    for each muscle m: weeklySets[m] += 1.0 if m ∈ primary(e), 0.5 if m ∈ secondary(e)
strength view: direct sets of the exact lift = 1.0; other sets that train its muscles = 0.5
```

Pelland 2026 (67 nghiên cứu, n=2,058, 79.1% nam, tuổi TB 25.2): đếm phân số (set gián tiếp = 0.5) có bằng chứng tương đối mạnh nhất cho cả phì đại và sức mạnh; volume có lợi ích giảm dần, rõ hơn ở sức mạnh; tần suất gần như không ảnh hưởng phì đại [138]. **[Đã hiệu chỉnh]** Các con số chi tiết dưới đây lấy từ preprint v2, chưa đối chiếu được với bản in:

- 2×logBF ủng hộ cách đếm phân số cho volume tuần: 9.48 (so với đếm tổng) và 10.29 (so với chỉ đếm trực tiếp) ở phì đại; 18.21 và 45.96 ở sức mạnh. Con số 54.84 hay được trích là của mô hình tần suất, không phải volume [139].
- Phì đại theo đường căn bậc hai: độ dốc biên +0.24%/set (CrI 0.15–0.33) tại trung bình 12.25 set phân số/tuần (Schoenfeld 2017 từng ước +0.37%/set). Với hiệu ứng nhỏ nhất phát hiện được (SDES) 2.05%: liều tối thiểu 4 set/tuần; trong khoảng 5–10 set cần thêm ~6 set cho mỗi mức tăng phát hiện được; 11–18 cần ~8.5; 19–29 cần ~10.75; 30–42 cần ~12.5; từ 43 trở lên chưa rõ [139].
- Sức mạnh theo đường nghịch đảo, có "bình nguyên chức năng"; SDES 3.96%: liều tối thiểu 1 set; ở 2 set cần thêm ~0.75; ở 3–4 set cần thêm ~2.25; từ 5 set trở lên không thêm lợi ích lớn hơn SDES một cách nhất quán (lợi ích nhỏ hơn vẫn có thể có) [139].
- Các mốc "không phát hiện thêm ưu thế" ~31 set phân số/tuần (phì đại) và ~3 (sức mạnh) đến từ preprint 2024, được trích lại trong preprint về volume mỗi buổi, không phải từ mô hình đã xuất bản [140].
- Dữ liệu thưa trên khoảng 25–30 set/tuần: các hiệu ứng phì đại có trung bình 13.00 ± 8.87 set/tuần; hiệu ứng sức mạnh 8.14 ± 6.23.

Ở người đã tập: 12–20 so với >20 set/tuần không khác ở đùi trước (p=0.19) và nhị đầu (p=0.59), >20 tốt hơn ở tam đầu (p=0.01) (7 RCT, 6 được gộp, nam trẻ đã tập) [142]; volume cá nhân hóa bằng 1.2× mức quen thuộc thắng mức chuẩn 22 set (CSA +1.08 cm², ES 0.75, CI rộng; n=16, so sánh trong cùng người) [143]; tăng thêm 50% (~60 set/tuần) không thêm phì đại hay sức mạnh (27 nam, mẫu nhỏ) [144]; 1/3/5 set mỗi bài cho phì đại tăng theo volume ở một số vị trí đo nhưng sức mạnh như nhau [145]; tối thiểu 4 set/cơ/tuần [146]; cộng 4–6 set mỗi 2 tuần cải thiện sức mạnh, phì đại có thể chững [147].

| Trình độ / mục đích | Set phân số/cơ/tuần |
|---|---|
| Duy trì | 4–6 |
| Mới tập | 6–10 |
| Trung cấp | 10–16 |
| Nâng cao | 12–20 |
| Cơ ưu tiên | thêm +4 (trần mềm 25) |
| Trần cứng | 30 |
| Sức mạnh (bài chính) | 4–10 set trực tiếp/tuần qua ≥2 buổi; 2–3 set/bài/buổi |
| Sức khỏe tối thiểu (WHO) | mọi nhóm cơ lớn ≥2 ngày/tuần, ≥4 set |

Người có ≥4 tuần nhật ký bắt đầu ở `clamp(1.0–1.2 × volume quen thuộc, dải)`. Mức bằng chứng: chiều hướng và liều tối thiểu là mạnh; cách gán dải theo trình độ là yếu (đánh giá chuyên gia).

**Trần mỗi buổi:** ≤10 set phân số/cơ/buổi cho phì đại; ≤3–5 set trực tiếp cho mỗi bài sức mạnh chính. Preprint về volume mỗi buổi không phát hiện thêm ưu thế khi vượt ~11 set phân số/buổi (phì đại) và ~2 set trực tiếp/buổi (sức mạnh); dữ liệu ở volume rất cao chưa đủ (yếu) [140]. Nếu mục tiêu tuần vượt trần buổi, thêm một buổi cho cơ đó thay vì dồn set.

### 5.3 Tần suất

```text
sessions_per_muscle = max(2, ceil(target_m / 10))
order: strength-priority lifts first → compounds → isolation
avoid ≥ 6 near-failure sets for the same muscle on consecutive days (≥ 48 h apart; heuristic)
split (full-body, upper/lower, push/pull/legs) chosen from available days, for convenience only
```

2×/tuần hơn 1×/tuần cho mỗi cơ (ES 0.49 vs 0.30; 10 nghiên cứu) [148]; khi cân bằng volume, tần suất không tạo khác biệt có ý nghĩa (25 nghiên cứu; có hiệu ứng nhỏ khi không cân bằng volume) [149]; sức mạnh ES 0.74 / 0.82 / 0.93 / 1.08 cho 1 / 2 / 3 / ≥4 buổi/tuần nhưng không còn khác khi cân bằng volume (p=0.421; phần lớn người chưa tập) [150]; Pelland: tần suất với phì đại có β 0.32%/buổi (gần như không đáng kể), với sức mạnh β 3.27%/buổi (ước 12.7% ở 1 buổi/tuần so với 17.3% ở 2 buổi) [139]. Mọi cơ ≥2 lần/tuần; bài chính ≥2 lần/tuần nếu mục tiêu sức mạnh. Mạnh.

### 5.4 Mức gắng sức (RIR)

| Nhóm rủi ro | Ví dụ | Sàn RIR |
|---|---|---|
| A | Tạ tự do chịu tải cột sống hoặc cần người đỡ (squat, deadlift, bench barbell) | ≥2 |
| B | Tạ tự do khác | ≥1 |
| C | Máy, cáp, bài cô lập, bodyweight | 0–2; chỉ cho 0–1 ở set cuối |

Mặc định 1–3 RIR; không bao giờ tới failure ở bài chính cho mục tiêu sức mạnh; không tập tới failure cho người ≥65 tuổi [135].

- Robinson 2024: phì đại tăng khi RIR tiến về 0; sức mạnh không phụ thuộc RIR trong dải rộng. **[Đã hiệu chỉnh]** Bỏ chữ "tuyến tính": đây là phân tích khám phá, RIR được ước từ mô tả nghiên cứu và độ khớp mô hình khiêm tốn [151].
- Refalo 2023 (15 nghiên cứu): failure so với không failure ES 0.19 (95% CI 0.00–0.37, p=0.045; nhỏ nhưng có ý nghĩa); failure tức thời nghiêm ngặt 0.12 (p=0.343) [152]. Grgic 2022: không khác tổng thể; người đã tập có lợi nhỏ về phì đại khi tới failure (ES 0.15); nghiên cứu không cân bằng volume nghiêng về không failure cho sức mạnh (ES −0.32) [153].
- RCT: failure so với 1–2 RIR (18 người đã tập, 8 tuần; nhóm RIR = 2 RIR ở leg press, 1 RIR ở leg extension): độ dày cơ đùi +0.181 vs +0.182 cm, failure gây mệt cấp nhiều hơn [154]; 1–3 RIR tương đương failure (n=19, chỉ leg extension) [155]; failure làm chậm phục hồi thần kinh–cơ và chuyển hóa tới 24–48 giờ (10 nam) [156].
- Tự đánh giá RIR bị lệch: đoán thiếu trung bình 0.95 rep (0.17–1.73; I² 97.9%), sai nhiều hơn ở set >12 rep (β 0.47 so với 0.06), chính xác hơn khi gần failure và ở các set sau [157]; người đã tập bench ở 75% 1RM: sai số thô −0.17 ± 1.00 rep, sai số tuyệt đối 0.65 ± 0.78 [158]; thang RPE theo RIR (RPE 10 = 0 RIR; tương quan với tốc độ thanh r −0.88 ở người có kinh nghiệm, −0.77 ở người mới; chỉ đo squat) [159].

**UI và hiệu chuẩn:** bộ chọn RIR 0/1/2/3/4+ với nhãn tiếng Việt; tự điều chỉnh chỉ dựa trên set ≤12 rep. Mỗi 3–4 tuần, set cuối của 1–2 bài nhóm C làm AMRAP tới failure kỹ thuật; `bias = (reps_AMRAP − reps của set trước cùng tải) − RIR đã báo`, cập nhật bằng EWMA, kẹp ±3; không bao giờ AMRAP bài nhóm A.

### 5.5 Dải rep, chọn tải và e1RM

| Mục tiêu | Rep | RIR | Set |
|---|---|---|---|
| Phì đại — bài đa khớp | 6–10 | 1–3 | Theo dải volume |
| Phì đại — bài cô lập | 10–20 (bắp chân, vai giữa 12–25) | 0–2 | Theo dải volume |
| Sức mạnh — bài chính | 3–6 ở ≥80% e1RM | 1–3, không failure | 2–3/buổi |
| Sức khỏe / tối thiểu | 8–15 | 2–3 | 1–2/bài, ≥2 ngày/tuần |

Dải 5–30 rep đều chấp nhận được cho phì đại nếu set kết thúc gần failure. Phì đại tương đương giữa tải thấp (≤60% 1RM) và tải cao, còn 1RM có lợi với tải cao — **[Đã hiệu chỉnh]** mọi nghiên cứu được gộp đều tập tới failure [160]. NMA 28 nghiên cứu (n=747, cũng tới failure): phì đại không phụ thuộc tải; sức mạnh với tải cao/vừa hơn tải thấp (SMD 0.60–0.63 và 0.34–0.35), tải cao so với vừa không có ý nghĩa [161]. NMA Bayes: tốt nhất cho sức mạnh là tải cao, nhiều set, 3×/tuần (SMD 1.60); cho phì đại là tải cao, nhiều set, 2×/tuần (0.66) [162]. Tải 20% 1RM kém hơn (CSA đùi +8.9% so với khoảng 20% ở 40–80%); ngưỡng "tiến bài khi >30 rep" là suy luận [163].

Bảng rep–%1RM (Nuzzo 2024; 269 nghiên cứu, 7,289 người; CC BY 4.0): chung khoảng 5 rep ở 90% và 15 rep ở 70% 1RM; bench khoảng 4/9/14 rep ở 90/80/70%; leg press khoảng 9/13/19; SD giữa người 2.51 rep ở 80% và 4.36 rep ở 60%; giới, tuổi, trình độ không điều chỉnh rõ [164].

```text
# Load selection
r_fail = target_reps + target_RIR
pct    = NuzzoTable[class](r_fail)        # classes: bench-like upper body, leg press, general
load   = floorToIncrement(e1RM × pct)     # round DOWN to the user's real plates / dumbbells / stack
# No history: ramp-up warm-ups, first working set at an estimated 3 RIR, then autoregulate.

# RIR-adjusted e1RM — a within-exercise trend metric, not a true max
r* = reps + RIR_logged + bias_user
if r* ≤ 10 (accept ≤ 12 at half weight):
    e1RM = w × (1 + r*/30)                # Epley; Brzycki w × 36/(37 − r*) is identical at 10 reps
session_e1RM = median(eligible sets); trend = EWMA(α ≈ 0.3) or median of the last 3 exposures
if r* > 12: use the Nuzzo table or an estimated 10RM
```

Phương trình tuyến tính chỉ nên dùng ≤10 rep; 5RM dự đoán 1RM tốt nhất (n=70; chỉ chest press và leg press; việc cộng RIR vào là mở rộng của app) [171]. Độ chính xác: bench > squat > deadlift; deadlift bị đánh giá thấp có hệ thống → hiệu chỉnh lệch và nới dải bất định [172]. Luôn hiển thị e1RM như xu hướng có dải bất định.

### 5.6 Thời gian nghỉ giữa set

Mặc định: bài đa khớp nặng 2–3 phút; bài cô lập 60–120 giây; tối thiểu 60 giây cho mục tiêu phì đại; cho phép bắt đầu sớm khi nhịp thở đã ổn. Meta-analysis Bayes (9 nghiên cứu): nghỉ >60 giây có lợi nhỏ, quá 90 giây không khác đáng kể (CrI cắt 0) [165]; 3 phút hơn 1 phút cho 1RM squat/bench và độ dày cơ đùi trước (21 nam đã tập; tam đầu chỉ có xu hướng, p=0.06) [166]; ACSM 2026: thời gian nghỉ không ảnh hưởng sức mạnh [135]. Chế độ "ít thời gian": superset hai nhóm cơ đối vận, rest-pause hoặc drop set ở bài nhóm C — cắt khoảng một nửa thời gian buổi tập, hợp phì đại hơn sức mạnh [146]. Mức bằng chứng: trung bình.

### 5.7 Tăng tiến

```text
# Equipment-aware double progression (default)
if all working sets reach ≥ hi reps with RIR ≥ target:
    Δ = smallest available increment (kg plate pair, dumbbell step, machine stack step)
    if Δ / load ≤ 0.10: next_load = load + Δ
    else: extend reps to hi+1 … hi+3 at the same load until predicted reps at (load + Δ) ≥ lo, then jump
if any set < lo with RIR ≤ target − 1: repeat the load
after 2 consecutive repeats: load × 0.90–0.95, then rebuild

# Optional novice linear progression (training age < 6 months, barbell compounds)
+2.5 kg (upper body) or +2.5–5 kg (lower body) per session while all sets end at RIR ≥ 1
2 failed sessions → −10% and switch to double progression

# Intra-session RIR autoregulation (sets ≤ 12 reps only)
Δ = RIR_actual − RIR_target
if Δ ≥ +2: next load × (1 + 0.025·min(Δ, 4)) or +2 reps
if Δ ≤ −2 or technique failure: next load × (1 − 0.025·|Δ|), or drop remaining sets if pain/technique flags fire
if |Δ| ≤ 1: keep
```

- Tăng rep tương đương tăng tải (43 người đã tập, 8 tuần, chỉ thân dưới) [170]; ACSM 2009: +2–10% tải khi vượt 1–2 rep [136]; ngữ nghĩa `lp`/`dp`/`sum` của Liftosaur (AGPL-3.0 → tự viết lại, không chép mã) [173]; RP: thêm rep khi bước tạ quá lớn (nhà cung cấp) [174]. Mức bằng chứng: trung bình; ngưỡng 10% và LP là heuristic/yếu.
- Tự điều chỉnh theo RIR ít nhất ngang tải cố định: RPE so với %1RM (21 nam, 8 tuần) không khác có ý nghĩa; "lợi thế có thể" của RPE dựa trên suy luận độ lớn (MBI, gây tranh cãi) → yếu [167]. RIR tự điều chỉnh (31 nam, 12 tuần): front squat +11.7% vs +8.3%, back squat +10.8% vs +7.1% — **[Đã hiệu chỉnh]** nhóm RIR tập nặng hơn (~83% so với 80% 1RM) và tải được đặt theo mục tiêu RIR chứ không chỉnh từng set [168]. Meta-analysis 15 nghiên cứu (6 về tải, 9 về volume): 1RM chênh 2.07 kg (−0.32 đến 4.46; p=0.09); mất tốc độ ≤25% có lợi cho sức mạnh, >25% có lợi phì đại chỉ khi so với ngưỡng ≤20% [169]. Bước khoảng 2.5% mỗi rep lệch là heuristic suy từ độ dốc rep–%1RM; ACSM 2026 cho rằng chưa đủ dữ liệu về tự điều chỉnh trong buổi [135]. Trình bày cho người dùng là "xử lý dao động ngày–ngày", không phải phương pháp vượt trội.

### 5.8 Điều chỉnh volume, chững tiến bộ, deload, quay lại sau nghỉ

```text
# Weekly volume adjustment per muscle (weak evidence)
perf  = mean change in e1RM or reps-at-load across the muscle's exercises, last 2 exposures
flags = joint pain > 5/10 | pain worse next morning | illness | sleep below baseline | soreness still present at next session
if perf ≥ 0 and no flags and muscle is a priority and below cap: +1–2 fractional sets next week (≤ 20%)
elif perf < 0 in 2 consecutive exposures or any flag: −2 sets, or trigger a deload
else: hold
# Pump and soreness NEVER increase volume.

# Stall detection and response ladder
stall = median(e1RM, last 3) not ≥ 1% above the previous best across ≥ 3 exposures spanning ≥ 14 days, adherence ≥ 80%
1) check readiness, energy-deficit and sleep flags (during a cut, maintenance counts as success)
2) reset load −10% and rebuild with double progression
3) swap to a close variation at the next mesocycle
4) ≥ 2 main lifts stalled + fatigue or joint flags → deload now
```

**[Đã hiệu chỉnh] Về quy tắc kiểu RP.** Trung tâm trợ giúp RP (cập nhật 2026-10-14) mô tả: thêm set khi pump thấp, gần như không đau cơ và buổi tập dễ; giảm set khi pump rất mạnh, đau cơ chưa hồi hoặc volume quá nhiều; tải tăng vài phần trăm mỗi tuần hoặc thêm 1 rep; tuần cuối mỗi block luôn là deload; mesocycle tới 8 tuần cho người mới, 4–7 tuần cho trung cấp, 3–6 tuần cho nâng cao. Không tìm thấy kiểm định peer-review nào (PubMed 2026-10-27) [174]. Thử nghiệm độc lập gần nhất là preprint Remmert 2026 (đăng 2026-10-20, chưa peer-review; 34 nam nữ đã tập; mỗi tay một điều kiện; curl cáp một tay 10 tuần): tự điều chỉnh số set theo **hiệu suất** (dừng khi volume-load giảm khoảng 50.6% so với set 1) so với cố định 8 set → độ dày cơ +0.216 vs +0.222 cm (p=0.907), tổng set 164.6 vs 159.8 (p=0.654); pump, đau cơ, sRPE không liên quan có ý nghĩa với phì đại (p 0.30–0.86; phân tích khám phá, một nhóm cơ) [141]. Thử nghiệm này không kiểm tra thuật toán pump/đau cơ của RP; nó chỉ cho thấy một kiểu tự điều chỉnh theo hiệu suất không thêm phì đại, và gợi ý sớm rằng pump/đau cơ là tín hiệu kém. Tăng dần số set có lợi cho sức mạnh [147]. Ngưỡng chững dựa trên thực hành của VĐV và bằng chứng về biến thể có hệ thống [176][186]. Mức bằng chứng: yếu.

**Deload** (yếu–trung bình):

- Theo kế hoạch: 1 tuần sau N tuần tích lũy (mới tập 6–8, trung cấp 4–6, nâng cao 3–5). Phản ứng: bước 4 của thang chững, hiệu suất giảm ≥5% trong một tuần, đau khớp kéo dài, ốm.
- Đơn deload (5–7 ngày): số set −30–50%, RIR +2 (≥3), tải giữ nguyên hoặc −10%, giữ bài và tần suất, không failure/AMRAP; mesocycle sau bắt đầu ở khoảng 90% volume cuối mesocycle trước.
- Bằng chứng: đồng thuận Delphi (34 → 29 → 21 huấn luyện viên): deload là "giai đoạn giảm áp lực tập để giảm mệt mỏi thể chất và tâm lý, thúc đẩy hồi phục"; giảm volume (rep, set hoặc tần suất); chỉ giữ cường độ khi đã giảm volume; giữ bài đa khớp; có thể lên kế hoạch hoặc tự điều chỉnh [175]. Khảo sát 246 VĐV: deload 6.4 ± 1.7 ngày mỗi 5.6 ± 2.3 tuần, kích hoạt bởi chững, đau cơ, đau khớp; giảm rep/set, tăng RIR, giữ tần suất — **[Đã hiệu chỉnh]** VĐV cũng báo có giảm tải [176]. RCT n=39: nghỉ hẳn 1 tuần giữa kỳ không đổi phì đại nhưng làm giảm mức tăng sức mạnh thân dưới (chỉ thân dưới được giám sát) [177]. 19 nam chưa tập, bài cô lập: giảm còn 2 set 1×/tuần ở tuần 4 và 8 không hại phì đại hay 10RM (CC BY-NC-ND) [178]. Độ dài mesocycle mượn từ RP (nhà cung cấp).

**Quay lại sau nghỉ** (theo từng cơ/bài): ≥14 ngày → tải −10%, RIR +1 trong 1 tuần; ≥28 ngày → tải −20%, volume −30%, RIR +1–2 trong 2 tuần; ≥90 ngày → bắt đầu lại từ dải người mới. Meta-analysis 103 nghiên cứu: ngừng tập làm giảm sức mạnh dưới tối đa (SMD −0.62), lực tối đa (−0.46), công suất (−0.20) theo liều–đáp ứng với thời gian nghỉ, nặng hơn ở người >65 tuổi và người ít vận động [179]; Fitbod tự giảm tải gợi ý sau thời gian nghỉ (nhà cung cấp) [201]. Các tỉ lệ phần trăm là heuristic.

### 5.9 Chọn bài, biến thể và thay thế

- **ROM đầy đủ là mặc định.** Khi hòa điểm, ưu tiên biến thể có độ dài cơ dài: leg curl ngồi (thể tích gân kheo +14% so với +9% khi nằm sấp; n=20, 12 tuần, MRI) [181]; duỗi tam đầu qua đầu (toàn tam đầu +19.9% so với +13.9%, đầu dài +28.5% so với +19.6%, dù tải nhẹ hơn 34–39%; n=21) [182]; nhón bắp chân ở biên độ giãn (bụng chân trong +15.2% so với +6.7% khi ROM đầy đủ; chỉ nữ, n=42; bụng chân ngoài không có ý nghĩa, p=0.06) [183]. Meta-analysis ROM: đầy đủ so với một phần SMD 0.12 nghiêng về đầy đủ; một phần ở độ dài cơ dài −0.28 [−0.81, 0.16] — dấu âm nghiêng về partial ở độ dài dài nhưng không chính xác [184]; so sánh độ dài cơ trung bình dài với ngắn chỉ tạo khác biệt rất nhỏ theo vùng (SMD 0.05–0.09; 12 nghiên cứu; độ dài cơ chỉ chênh khoảng 21.8%) [185]. → Chỉ là tiêu chí phụ; lengthened partial là tùy chọn.
- **Biến thể có hệ thống:** giữ bài chính ít nhất một mesocycle, đổi bài phụ ở ranh giới mesocycle; xoay vòng ngẫu nhiên quá nhiều có thể cản trở (8 nghiên cứu, n=241, nam trẻ) [186].
- **Dụng cụ:** tạ tự do và máy không khác về phì đại (SMD −0.055; chỉ 5 nghiên cứu đo phì đại), sức mạnh đặc hiệu theo kiểu test [187]; tập một bên và hai bên tương đương về phì đại (ES −0.21, CI rất rộng), sức mạnh đặc hiệu (0.56 / −0.65) [188]; dây kháng lực ngang kháng lực thông thường về sức mạnh (có erratum 2020) [189].
- **Chu kỳ hóa:** có chu kỳ hơn không chu kỳ ở 1RM (ES 0.31); undulating hơn linear ở người đã tập (0.61 [0.00, 1.22], sát ngưỡng p=0.05), ở người chưa tập 0.06; không ảnh hưởng phì đại [180]. → Mặc định double progression không chu kỳ, tổ chức theo mesocycle; DUP (ngày nặng/vừa/nhẹ) chỉ cho người đã tập có mục tiêu sức mạnh.

```text
# Exercise substitution scoring (weights are heuristic)
filter: available equipment, pain flags (exclude exercises that provoke flagged joints), allowed risk class
score = 3·[same movement pattern] + 3·Jaccard(primary muscles) + 1·Jaccard(secondary muscles)
      + 1·[long-length bias, if hypertrophy goal] + 1·[same skill level]
      − 2·[axial loading, if back flag] − 1·[novel to the user, during a deload]
after a swap: fresh e1RM, first sets at RIR 3 (strength does not fully transfer between modalities)

# Home-mode effort validator (bodyweight / bands)
if reps > 30 while RIR ≥ 2 → move up the ladder (incline → floor → feet-elevated → weighted push-up;
    split squat → rear-foot-elevated → loaded) or add a pause / slow eccentric
a set counts toward volume only if it ends at ≤ 3 RIR; ladder target 8–20 reps
```

Cơ sở cho bộ kiểm tra ở nhà: 15–40 rep vẫn chấp nhận được nếu tập tới failure [146]; tải 20% 1RM kém hơn [163]. Mức bằng chứng: trung bình–yếu.

### 5.10 Mẫu khởi đầu

| Số ngày/tuần | Cấu trúc |
|---|---|
| 2 | Full-body A/B |
| 3 | Full-body A/B/C |
| 4 | Upper/Lower × 2 |
| 5 | Upper, Lower, Push, Pull, Legs |
| 6 | Push/Pull/Legs × 2 |

Mỗi tuần phải phủ: thân dưới trội gối và trội hông; đẩy ngang, kéo ngang, đẩy dọc, kéo dọc; bài phụ cho bắp chân, vai giữa và tay. Mỗi cơ ≥2 lần/tuần; 4–7 bài/buổi; ≤10 set phân số/cơ/buổi. Mức bằng chứng: trung bình cho tần suất và độ phủ, yếu cho cách sắp xếp cụ thể [135][148][140][162].

| Môi trường | Bài gợi ý |
|---|---|
| Phòng gym | Barbell, máy, cáp |
| Nhà, có tạ đơn | Goblet squat, DB RDL, split squat, đẩy ngực/đẩy sàn bằng tạ đơn, row một tay, đẩy vai tạ đơn, curl và duỗi tay |
| Nhà, bodyweight + dây | Thang hít đất, kéo dây ngang và kéo xuống, pike push-up, Bulgarian split squat, gập hông một chân hoặc hip thrust, slider/Nordic curl, curl và duỗi qua đầu bằng dây, nhón bắp chân giãn sâu |

Cùng quy tắc volume/RIR cùng bộ kiểm tra ≤30 rep [187][189][146].

**Mô hình dữ liệu bài tập:** `id, name_vi, name_en, movement_pattern, primary_muscles[] (1.0), secondary_muscles[] (0.5), equipment[], unilateral, long_length_bias, risk_class (A/B/C), increment_kg, default_rep_range, e1rm_eligible, home_ladder_next`. **Giấy phép:** wger (mã AGPL-3.0; 937 bản ghi bài tập với giấy phép riêng từng bài: CC-BY-SA 4.0 = 779, CC-BY-SA 3.0 = 132, CC0 = 26; có trường `license_author`; không có tiếng Việt) — **[Đã hiệu chỉnh]** không bài nào dùng CC-BY 4.0 hay ODbL; bản dịch mô tả sang tiếng Việt là tác phẩm phái sinh nên phải share-alike → lấy dữ kiện (cơ, dụng cụ) và tự viết mô tả [190]. free-exercise-db (876 bài; Unlicense cho JSON): ảnh và văn bản có nguồn gốc cào từ web, chủ upstream khuyên không dùng ảnh cho mục đích thương mại → chỉ lấy các trường cấu trúc [191].

### 5.11 Cổng an toàn tập luyện

1. **Sàng lọc theo logic ACSM 2015**, viết bằng lời của app: Q1 — trong 3 tháng qua có tập có kế hoạch, có cấu trúc ≥30 phút cường độ vừa, ≥3 ngày/tuần? Q2 — có bệnh tim mạch, chuyển hóa hoặc thận đã biết? Q3 — có dấu hiệu gợi ý (đau ngực, khó thở bất thường, chóng mặt hoặc ngất)? Kết quả: không cần cho phép y tế (người chưa tập bắt đầu nhẹ–vừa và tăng dần); cần cho phép trước khi tập cường độ cao (nhóm hẹp: có bệnh, tập đều, không triệu chứng); cần cho phép trước mọi hoạt động (có triệu chứng, hoặc chưa tập mà có bệnh) [192]. **[Đã hiệu chỉnh]** Định nghĩa "tập đều" nằm trong chính thuật toán ACSM; Whitfield 2017 tái hiện nó và quy đổi thành ≥270 MET-phút/tuần cho dữ liệu NHANES [193]. Sơ đồ của ACSM có bản quyền → chỉ diễn đạt lại logic.
2. **PAR-Q+:** điều khoản (đọc 2026-10-27) cho dùng miễn phí "hiện tại" bản chính thức, nguyên vẹn cho cá nhân, lâm sàng, giáo dục, nghiên cứu phi thương mại; cần văn bản cho phép trước khi sửa đổi (kể cả câu chữ, thứ tự, lộ trình sàng lọc, khuyến nghị) hoặc tích hợp vào khảo sát điện tử, ứng dụng di động, website, phần mềm thương mại, hệ thống sàng lọc tự động — trừ khi giấy phép hoặc luật áp dụng cho phép; có thể thu phí trong tương lai; liên hệ eparmedx@gmail.com. Bản PAR-Q+ tiếng Việt chính thức được công bố ngày 2026-01-18; PDF điền được bản 2025 sửa lần cuối 2025-01-08 → app chỉ dẫn link, không nhúng [194].
3. **Dừng ngay khi có triệu chứng đỏ:** đau ngực, ngất, khó thở bất thường, hồi hộp → kết thúc buổi và đi khám.
4. **Đèn giao thông đau** (ghi điểm 0–10 trong lúc tập và sáng hôm sau): 0–2 xanh → tiếp tục; 3–5 vàng → được phép nếu hết vào sáng hôm sau và không tăng dần qua các tuần, giữ nguyên tải; >5, nặng hơn vào sáng hôm sau, hoặc tăng dần → đỏ: giảm tải/ROM/tempo hoặc thay bài; đỏ lần thứ hai hoặc có triệu chứng đỏ → dừng và khuyên khám chuyên môn. Cơ sở: RCT n=38 (viêm gân Achilles) tiếp tục vận động có theo dõi đau không kém nghỉ ngơi sau 12 tháng [195]; meta-analysis (9 bài từ 7 thử nghiệm, n=385): bài tập gây đau giúp giảm đau ngắn hạn nhẹ (−0.27), không khác ở trung–dài hạn hay chức năng [196]. Chưa được kiểm định như công cụ chung cho phòng gym; app không đưa ra chẩn đoán.
5. **Truyền thông rủi ro:** tỉ lệ chấn thương thấp — thể hình 0.24–1/1,000 giờ, strongman 4.5–6.1, Highland Games 7.5 (phần lớn nghiên cứu hồi cứu) [197].
6. **Không test 1RM tối đa cho người mới;** dùng AMRAP ở bài nhóm C và xu hướng e1RM.

### 5.12 Những thứ không xây trong MVP

- **Đo tốc độ thanh tạ bằng camera để quyết định tải.** Renner 2024 (20 VĐV powerlifting, 589 rep, chuẩn Vicon): Qwik VBT và transducer RepOne hợp lệ (RMSE 0.01–0.04 m/s); Metric VBT và MyLift kém hơn (RMSE 0.04–0.14), bỏ sót 52 và 175 rep, trừ Metric VBT ở bench (RMSE 0.04) [198]. Metric VBT nhận >95% rep nhưng đồng thuận vận tốc chỉ kém–vừa, lệch tỉ lệ; tác giả gợi ý chỉ dùng để đếm rep (tác giả có quan hệ phi tài chính với nhà phát triển) [199]. Tổng quan hệ thống (75 nghiên cứu tới 02/2024): chỉ 5/66 nghiên cứu độ hợp lệ đạt mọi tiêu chí; thiết bị hứa hẹn là GymAware, Perch, Flex, VmaxPro, không có app điện thoại nào [200]. → Camera chỉ để đếm rep/gợi ý kỹ thuật, gắn nhãn thử nghiệm; nếu cần VBT thì nhập dữ liệu từ thiết bị đã kiểm định.
- **Engine "tìm MRV" dựa trên pump/đau cơ** kiểu RP: chưa được kiểm định (5.8) [141][174].
- **"AI periodizer" không minh bạch:** chương trình GPT-3.5/GPT-4 cho hồ sơ giả định 20 tuổi hợp lý nhưng chung chung và giống nhau cho cả hai giới [1]. % hồi phục từng cơ của Fitbod chỉ là tài liệu hãng; nên dùng heat map volume phân số minh bạch, và chỉ học hai ý: AMRAP để hiệu chuẩn sức mạnh ước tính và tự giảm tải sau thời gian nghỉ [201].
- **Tuân thủ (để thiết kế 4 tuần đầu):** dữ liệu Fitbod (n=389,481 người dùng mọi trình độ; tác giả có liên kết với Fitbod; quan sát): 10.1% người mới còn tập đều sau 12 tháng (trung cấp 18.3%, nâng cao 25.8%); trung vị bỏ cuộc ở tuần 19; tính đều đặn trong 28 ngày đầu là yếu tố dự báo mạnh nhất. "Tuân thủ" ở đây là ≥1 buổi được ghi mỗi tuần từ ngày 29 đến 365, cho phép thiếu 6 tuần [202] → buổi ngắn, chuỗi ngày (streak), "ngày liều tối thiểu" vẫn được tính.

## 6. Cardio: HRmax, vùng tim, phân bố cường độ và tải tập

### 6.1 HRmax và nhịp tim nghỉ

| Công thức | Nguồn | Vai trò |
|---|---|---|
| `208 − 0.7·tuổi` (Tanaka) | Meta-analysis 351 nghiên cứu, 18,712 người; kiểm định chéo trong phòng thí nghiệm (n=514) cho `209 − 0.7·tuổi`; r −0.90 [203] | Mặc định |
| `207 − 0.7·tuổi` (Gellish) | 132 người, 908 lần test gắng sức theo dõi dọc [204] | Đối chiếu (lệch Tanaka ≤1 bpm) |
| `211 − 0.64·tuổi` (Nes) | HUNT, n=3,320; SEE 10.8 bpm; không tương tác với giới, mức vận động, VO2max, BMI [205] | Cơ sở cho dải ±11 bpm |
| `220 − tuổi` (Fox) | Shookster 2020 gợi ý cho dân số chung [206] | Đối chiếu |

**[Đã hiệu chỉnh]** Shookster 2020 (99 test gắng sức, RER >1.10): cả 8 phương trình đều có LoA rộng; tất cả trừ Fox có lệch tỉ lệ; Gulati, Astrand, Nes và Fairbarn (nam) khác có ý nghĩa với HRmax đo được; tác giả gợi ý Fox cho dân số chung [206]. Trong khoảng 20–60 tuổi, Tanaka và Fox chênh ≤6 bpm (tính suy ra), nhỏ hơn nhiều sai số cá nhân ±11 bpm → giữ Tanaka làm mặc định nhưng ưu tiên thay bằng HRmax quan sát hoặc đo càng sớm càng tốt.

```text
HRmax_pred = 208 − 0.7·age                                  # display ± 11 bpm
HRmax_obs  = 99.5th percentile of 5-s-smoothed workout HR over the last 180 days, after QA:
             drop jumps > 30 bpm within 5 s, cadence-lock segments, values > HRmax_pred + 25
HRmax      = lab or field-test value if present, else max(HRmax_pred, HRmax_obs)
RHR        = 7-day median of HealthKit restingHeartRate (or lowest 5-min sleeping HR)
recompute monthly    # HRmax_obs underestimates if the user never trains maximally (heuristic)
```

### 6.2 Vùng nhịp tim

```text
target_HR = RHR + p·(HRmax − RHR)                           # heart-rate reserve (HRR)
display zones (%HRR, convention): Z1 < 60 | Z2 60–70 | Z3 70–80 | Z4 80–90 | Z5 > 90
physiology (3 zones, for intensity-distribution accounting): Z1 < VT1 | Z2 VT1–VT2 | Z3 > VT2
before calibration: VT1 ≈ 70% HRR, VT2 ≈ 85% HRR, labelled "estimated"
```

Nhãn ACSM: rất nhẹ <30% HRR (<57% HRmax, RPE <9); nhẹ 30–39% (57–63%, RPE 9–11); vừa 40–59% (64–76%, 12–13); mạnh 60–89% (77–95%, 14–17); gần tối đa ≥90% (≥96%, ≥18) [207] (giá trị bảng chưa được đối chiếu lại toàn văn trong đợt kiểm toán vì bài bị khóa). Lý do phải hiệu chuẩn: ngưỡng lactate rơi ở 60–90% HRmax và MLSS ở 75–97% HRmax (n=100; ở nữ, các ngưỡng nằm ở %HRmax cao hơn nam) [208]; các mốc "zone 2" dao động với CV 6–29%, VT1 khớp FatMax, còn %HRmax dao động lớn (50 cua-rơ) [209].

| Phương pháp hiệu chuẩn | Ước lượng | Cách làm | Bằng chứng |
|---|---|---|---|
| Talk test | VT1 | Đi bộ/chạy chậm theo bậc 3–5 phút; HR ở bậc cuối còn nói chuyện thoải mái | Trung bình; nằm dưới VT/LT và nhất quán giữa các kiểu vận động [210] |
| Time trial 30 phút một mình | VT2 (LTHR) | HR trung bình 20 phút cuối | Ý kiến chuyên gia |
| DFA-α1 = 0.75 | VT1 | Cần RR từng nhịp từ dây đeo ngực → chỉ làm được trong app native | Yếu: n=15, ICC HR 0.96 [211] |

**[Đã hiệu chỉnh]** Bài DFA-α1 xuất bản ngày 15/01/2021 (Front Physiol 2021;11:596567), dùng thiết bị ECG/HRV đeo ngực và không nêu tên Polar H10; dùng talk test hay DFA-α1 làm đại diện VT1 là suy luận của app. Vùng tim của Apple tính theo %HRmax tự động.

### 6.3 Phân bố cường độ và HIIT

```text
default (pyramidal, share of cardio time): Z1 75–80% | Z2 15–20% | Z3 5–10%
if weekly cardio < 150 min: include ≥ 1 high-intensity session per week
polarised option (Z2 ≤ 5%, Z3 15–20%): trained users only, blocks of ≤ 8–12 weeks
WHO dose: 150–300 min moderate or 75–150 min vigorous per week (1 vigorous min = 2 moderate) + strength ≥ 2 days
walking minutes at ≥ 100 steps/min count as moderate, ≥ 130 steps/min as vigorous
progress total cardio time by ≤ 10–15% per week (heuristic)
```

- WHO 2020 [137]; ngưỡng nhịp bước: 100 bước/phút ≈ 3 MET, 130 bước/phút ≈ 6 MET (CADENCE-Adults, phòng thí nghiệm) [247].
- Zone 2 không phải cường độ tối ưu cho ty thể hay khả năng oxy hóa mỡ; cường độ cao hơn quan trọng khi volume thấp (tổng quan tường thuật; một tác giả có cổ phần trong Longevity League) [212].
- **[Đã hiệu chỉnh]** Polarised hơn các phân bố khác về VO2peak trên toàn bộ nghiên cứu (SMD 0.24, 0.01–0.48; 17 nghiên cứu, n=437), và lợi ích **đặc biệt** rõ ở can thiệp <12 tuần (0.40) và VĐV trình độ cao (0.46), chứ không "chỉ" ở các nhóm này; không khác về time trial hay tốc độ ở VT2 [213].
- Phân tích gộp dữ liệu cá nhân (13 nghiên cứu, n=348): tổng thể polarised ≈ pyramidal; phân nhóm gợi ý ("có thể") người tập giải trí hợp pyramidal, VĐV thi đấu hợp polarised (SMD −0.63). Áp cho người tập hỗn hợp tạ + cardio là ngoại suy [214].
- HIIT 4×4: 4 × 4 phút ở 90–95% HRmax, nghỉ chủ động 3 phút ở khoảng 70% HRmax, 3 buổi/tuần trong 8 tuần, cân bằng tổng O2: VO2max +7.2% (55.5 → 60.4 mL/kg/phút); 15/15 +5.5%; chạy chậm dài và chạy ngưỡng kém hơn rõ — chỉ 40 nam tập vừa phải [215]. 53 RCT: interval dài ≥2 phút, ≥15 phút làm việc, khối ≥4–12 tuần cho hiệu quả lớn nhất, và chỉ các giao thức này hơn tập liên tục cường độ vừa; HIIT ngắn, ít vẫn hơn nhóm chứng [216].
- **Mẫu "khối VO2" 8 tuần:** 4×4 hoặc 5×3 phút ở 90–95% HRmax (hoặc RPE 8–9), 1–2 lần/tuần trong kế hoạch hỗn hợp; test lại ở tuần 0 và tuần 8.

### 6.4 Tải tập: sRPE, CTL/ATL, monotony và chặn tăng đột ngột khi chạy

**sRPE là đơn vị tải chung** cho cả tạ và chạy: `load_AU = RPE (thang CR-10, hỏi khoảng 30 phút sau buổi) × số phút` [217]. Nếu người dùng đã chấm `workoutEffortScore` (1–10) trong Apple Health thì dùng làm RPE; chỉ có `estimatedWorkoutEffortScore` thì gắn độ tin cậy thấp. Bằng chứng: 36 nghiên cứu về độ hợp lệ/độ tin cậy [218]; ở buổi functional fitness (n=8), chỉ sRPE tương quan với lactate 30 phút sau buổi (ρ 0.596), eTRIMP không phân biệt được hai buổi, bTRIMP phân biệt yếu hơn (ES 0.76 so với 1.82) [219]. **[Đã hiệu chỉnh]** Foster 2001 chỉ thử đạp xe (đều và interval) và bóng rổ; điểm sRPE tuyệt đối cao hơn phương pháp theo HR nên hai cách không thay thế nhau theo AU tuyệt đối; dùng cho tập tạ là ngoại suy (được dữ liệu functional fitness ủng hộ).

```text
# Optional HR-based internal load (cardio only; poor for resistance training)
HRr_i = clamp((HR_i − RHR) / (HRmax − RHR), 0, 1)
Banister TRIMP = Σ Δt_i(min) × HRr_i × 0.64·e^(1.92·HRr_i)   # men
               = Σ Δt_i(min) × HRr_i × 0.86·e^(1.67·HRr_i)   # women
Edwards TRIMP  = Σ minutes in 50–59 / 60–69 / 70–79 / 80–89 / 90–100% HRmax × weights 1 / 2 / 3 / 4 / 5

# Descriptive load trends (sRPE units; rest days = 0)
λc = 1 − e^(−1/42) ; λa = 1 − e^(−1/7)                      # TrainingPeaks variant uses 1/τ
CTL_d = CTL_{d−1} + λc·(L_d − CTL_{d−1})
ATL_d = ATL_{d−1} + λa·(L_d − ATL_{d−1})
TSB_d = CTL_{d−1} − ATL_{d−1}                               # seed CTL and ATL with the 28-day mean load
monotony = mean(L over 7 d) / SD(L over 7 d) ; strain = Σ L (7 d) × monotony
flag when monotony ≥ 2.0 AND strain > the user's own 90th percentile (practitioner convention)
# Never compute ACWR or any "injury risk %".
```

- CTL/ATL/TSB theo quy ước TrainingPeaks [230]. Monotony và strain từ Foster 1998 (25 VĐV; tải trung bình trượt 6 tuần; bệnh tập trung khi vượt ngưỡng cá nhân, chủ yếu về strain; nghiên cứu quan sát) [220]. Hằng số thời gian chỉ là quy ước: ở 9 VĐV bơi ưu tú, τ thể lực 38 ngày (bootstrap 95% CI 17–59) và τ mệt khoảng 19 ngày (6–32) [228]; không coi hằng số chung là sự thật cá nhân [229]. Chỉ fit mô hình Banister cá nhân khi có ≥8 lần test hiệu suất, và luôn hiển thị khoảng tin cậy.
- **Không dùng ACWR:** không có bằng chứng nhân quả, tỉ số thêm nhiễu và artefact thống kê [221]; ghép nối toán học tạo tương quan giả [222]; chia tải cấp cho tải "mạn" ngẫu nhiên vẫn tái tạo OR 1.16–2.07 (dữ liệu gốc 2.45) và không hơn mô hình chỉ có hệ số chặn [223]; meta-analysis 2026 (16 nghiên cứu, g = 0.35, I² 95.8%) thấy liên quan nhỏ, dị biệt rất cao và khuyên không dùng ACWR đơn độc để dự báo hay suy nhân quả [224]. Training Load của Apple (7 ngày so với 28 ngày) có bản chất giống ACWR [231].

```text
# Running spike guard (distance = external load, kept separate from sRPE)
maxRun30 = longest single run in the previous 30 days
ratio    = planned_distance / maxRun30
green ≤ 1.10 | amber 1.10–1.30 (suggest capping at 1.10 × maxRun30) | red > 1.30 (block unless the user overrides)
returning runner (maxRun30 = 0): cap at the most recent completed run, or 20–30 min easy
novice 2-week check: distance(last 14 d) / distance(previous 14 d) > 1.30 → warn
treat GPS distance as ± 5%
```

- Cohort 5,205 người chạy, 588,071 buổi, 18 tháng (dữ liệu Garmin; 1,820 người chấn thương; chấn thương quá tải tự báo cáo): một lần chạy dài hơn lần dài nhất trong 30 ngày trước >10–30% có HRR 1.64; >30–100% có HRR 1.52; >100% có HRR 2.28; ACWR có liều–đáp ứng âm; tỉ số tuần–tuần không có quan hệ [225]. **[Đã hiệu chỉnh]** Đây là chặn theo quãng đường, tách khỏi sRPE; ngưỡng 110% là suy luận từ một cohort quan sát.
- Người mới chạy (n=874): tăng >30% trong 2 tuần có HR 1.59 (0.96–2.66; p=0.07) cho chấn thương liên quan quãng đường — **[Đã hiệu chỉnh]** không có ý nghĩa thống kê, nghiên cứu khám phá → chỉ là tín hiệu yếu [226]. Quy tắc 10%/tuần không bảo vệ: RCT n=532, tỉ lệ chấn thương 20.8% so với 20.3% [227].

### 6.5 Kết hợp cardio và tập tạ

- Meta-analysis 43 nghiên cứu: tập kết hợp không làm giảm sức mạnh tối đa (SMD −0.06) hay phì đại (−0.01), nhưng làm giảm sức mạnh bùng nổ (−0.28, p=0.007) [232]. **[Đã hiệu chỉnh]** Mức giảm chỉ có ý nghĩa khi tập cùng buổi; khi cách nhau ≥3 giờ, mức giảm không còn ý nghĩa thống kê (không phải "bị loại bỏ").
- 59 nghiên cứu: sức mạnh thân dưới bị giảm ở nam (−0.43), không giảm ở nữ [233]. Tập tạ trước sức bền cho thêm 6.91% sức mạnh động thân dưới; thứ tự không ảnh hưởng phì đại hay sức mạnh tĩnh (10 nghiên cứu) [234].
- **Quy tắc lịch** (dùng workout từ Apple Health: loại, giờ, quãng đường, HR): cùng ngày và ưu tiên sức mạnh thân dưới → tập tạ trước; cách ≥3 giờ giữa HIIT/sprint và bài bùng nổ; tránh buổi chân nặng trong khoảng 24 giờ sau chạy dài hoặc chạy nặng (heuristic); nếu tổng thời lượng sức bền tuần vượt nền 4 tuần >30% thì đóng băng việc tăng volume thân dưới tuần đó (heuristic).

### 6.6 VO2max

- **Ý nghĩa:** mỗi 1 MET thể lực cao hơn đi kèm RR tử vong mọi nguyên nhân 0.87 và bệnh mạch vành/tim mạch 0.85; dưới 7.9 MET có nguy cơ cao hơn (33 nghiên cứu; 1 MET ≈ chạy nhanh hơn khoảng 1 km/h) [235]. Tổng quan ô (26 systematic review, 199 cohort, 20.9 triệu quan sát): mỗi MET đi kèm giảm 11–17% tử vong; GRADE từ rất thấp đến trung bình; giấy phép CC BY-NC [236]. Đây là liên quan quan sát, không phải nhân quả.
- **Apple Watch:** đánh giá thấp 6.07 mL/kg/phút (95% CI 3.77–8.38), MAPE 13.31%, LoA −6.11 đến +18.26 (n=30, đo khí gián tiếp) [237]; Series 10 (n=40): −6.25, MAPE 13.2%, chỉ 14% được xếp đúng bách phân vị FRIEND [238]. White paper của Apple (2021) báo lệch 1.4 ± 4.7 so với chuẩn dưới tối đa (nhà cung cấp); Apple chỉ ước tính từ đi bộ/chạy/leo ngoài trời, độ dốc <5%, có GPS, HR tăng khoảng 30% HRR, trong dải 14–60 mL/kg/phút [239]. → Chỉ dùng như đường xu hướng.

```text
# Field tests (source priority: lab test > field test > non-exercise model > Apple estimate)
Cooper 12-min run:            VO2max = (distance_m − 504.9) / 44.73
Rockport 1-mile walk (30–69 y): VO2max = 132.853 − 0.0769·weight_lb − 0.3877·age + 6.315·sex(1 = male)
                                         − 3.2649·time_min − 0.1565·HR_end
METs = VO2max / 3.5 ; report the FRIEND 2022 percentile for age and sex
optional calibration offset = field test − Apple value ; retest every 8–12 weeks or after a VO2 block
```

Rockport: n=343, r 0.93, SEE 0.325 L/phút; **[Đã hiệu chỉnh]** chỉ được kiểm định cho 30–69 tuổi [240]; Cooper [241]; bách phân vị FRIEND [242].

### 6.7 Dự đoán thành tích và quy đổi trong nhà

- Riegel: `T2 = T1·(D2/D1)^k`, mặc định k = 1.06, hiển thị dải 1.06–1.08; khi dự đoán bán marathon trở lên từ cự ly ngắn, dùng k ≥1.07 và cảnh báo về marathon. Khảo sát 2,303 người chạy: Riegel hiệu chuẩn tốt tới bán marathon, nhưng dự đoán marathon nhanh hơn thực tế ít nhất 10 phút cho một nửa số người [243]. **[Đã hiệu chỉnh]** Giá trị k = 1.07 dùng trong nghiên cứu không có trong abstract → kiểm tra toàn văn trước khi cố định.
- Trời nóng (WBGT ≥22.3 °C): chuyển mục tiêu chạy từ pace sang trần HR/RPE (mục 8).
- Máy chạy độ dốc 1% ≈ chi phí năng lượng chạy ngoài trời ở 2.92–5.0 m/s (9 nam chạy có tập; ở tốc độ thấp nhất, độ dốc 0% cũng không khác) [244].

### 6.8 Bước chân và NEAT

- 15 cohort (n=47,471; 3,013 ca tử vong): nhóm cao nhất (10,901 bước/ngày) so với thấp nhất (3,553) có HR tử vong 0.47 (0.39–0.57); nguy cơ chững ở 6,000–8,000 bước/ngày với người ≥60 tuổi và 8,000–10,000 với người <60 tuổi; tác động của nhịp bước giảm đi sau khi hiệu chỉnh theo tổng số bước [245].
- 57 nghiên cứu từ 35 cohort (31 được gộp): 7,000 so với 2,000 bước/ngày đi kèm tử vong mọi nguyên nhân HR 0.53, **mắc mới** bệnh tim mạch 0.75 (**[Đã hiệu chỉnh]** tử vong tim mạch là 0.53), sa sút trí tuệ 0.62, triệu chứng trầm cảm 0.78, té ngã 0.72 (bằng chứng rất thấp); điểm uốn ở 5,000–7,000 bước [246]. Đây là liên quan quan sát.

```text
step goal ladder: 7-day mean + 1,000 steps per week until ≥ 7,000; then 8,000–10,000 if age < 60
moderate minutes += minutes at cadence ≥ 100 steps/min ; vigorous at ≥ 130 steps/min
NEAT monitor in fat-loss phases: 7-day mean steps > 15% below the pre-diet 14-day baseline
    → walking/NEAT nudge + notify the nutrition module (threshold is heuristic)
never convert steps into calories added to the intake budget
```

### 6.9 Kiểm soát chất lượng dữ liệu đồng hồ

- HR của Apple Watch tốt khi nghỉ và khi vận động đều: bias −0.27 bpm, LoA −7.19 đến 6.64 ("dao động đo lường vừa phải") [44]; bias −0.12 bpm, LoA −11.06 đến 10.81, mọi phân nhóm HR có MAPE <10% (một số phân nhóm bước chân vượt 10%) [45]; sai số tăng theo tốc độ chạy (n=44: 24 cầu thủ bóng bầu dục, 20 người tập giải trí) [248] và đánh giá thấp tăng theo cường độ [46]. Quãng đường GPS: MAPE 3.2–6.1%, đánh giá thấp tới 9%; chỉ Polar có sai số tổng <5%; chạy sai nhiều hơn đi bộ và đạp xe [249].
- Quy tắc: gắn cờ HR nhảy >30 bpm trong 5 giây; gắn cờ khóa nhịp bước (`|HR − cadence|` hoặc `|HR − cadence/2|` <3 bpm trong >2 phút khi chạy); HR khi tập tạ có độ tin cậy thấp; năng lượng tiêu hao luôn có độ tin cậy thấp; quãng đường ±5%, pace trong 2 phút đầu không tin cậy; chỉ nhận VO2max từ mẫu đi bộ/chạy/leo ngoài trời. Khuyên dùng dây đeo ngực cho interval (chỉ app native). Các ngưỡng là heuristic.

## 7. Phục hồi: HRV, nhịp tim nghỉ, giấc ngủ và readiness

### 7.1 Thực tế dữ liệu Apple (tháng 10/2026)

- `heartRateVariabilitySDNN` là SD của khoảng RR, "được ghi tự động trên Apple Watch" [250]; theo O'Grady 2024 (trích Apple), đồng hồ tính SDNN bằng PPG mỗi 2–4 giờ [253]. **[Đã hiệu chỉnh]** Số liệu độ hợp lệ đo trên bài đo 5 phút trong app Breathe/Mindfulness, nằm ngửa buổi sáng, không phải mẫu nền thụ động: Series 9/Ultra 2 so với Polar H10 + Kubios (39 người, 316 lần đo) lệch −8.31 ms, MAPE 28.88%, MAE 20.46 ms, không đạt ngưỡng tương đương ±10 ms; RHR có MAPE 5.91% [253]. Series 6 so với ECG (n=78): khoảng N-N lúc nghỉ MAPE 31.31% trong khi R-R/BPM chỉ 1.15% [254].
- Thay đổi năm 2026: Series 12 và Ultra 4 đo HRV "thường xuyên tới mỗi 5 phút — gấp 24 lần", có Recovery HRV và HRV tổng, so Recovery HRV ban đêm với nền cá nhân, thêm màn Vitals ban ngày và điểm sẵn sàng 0–10 (Recover / Pace Yourself / Ready / Go For It) từ hoạt động, chỉ số sinh tồn và điểm ngủ [255]. Vitals cần 7 đêm đeo khi ngủ để lập khoảng điển hình; trên Series 12/Ultra 4, HRV thay thời lượng ngủ trong Vitals [256].
- **[Đã hiệu chỉnh]** Thông cáo không hề nhắc RMSSD. `HKQuantityTypeIdentifier.heartRateVariabilityRMSSD` có từ iOS/watchOS 27.0 nhưng trang tài liệu trống, chưa rõ thiết bị nào ghi và ý nghĩa cụ thể [251]. Không có định danh HealthKit nào cho điểm sẵn sàng, Recovery HRV hay Sleep Score → app bên thứ ba không đọc được; chỉ dùng làm mốc so sánh. `HKHeartbeatSeriesSample` (iOS 13+) cho mốc thời gian từng nhịp để tự tính RMSSD trong app native, nhưng chỉ có ở những khoảng đồng hồ ghi [252]. Đồng hồ đời cũ trên watchOS 27 vẫn chỉ có SDNN thưa. Plugin Flutter `health` chỉ đọc SDNN trên iOS → RMSSD/heartbeat series cần một kênh Swift [7].
- Sleep Score của Apple: thời lượng 50 điểm, độ đều giờ đi ngủ 30 điểm (13 đêm gần nhất), số lần gián đoạn 20 điểm [257]; Training Load so 7 ngày gần nhất với 28 ngày trước [231].

### 7.2 Nền cá nhân và ngưỡng

```text
daily HRV value per source type (never mix types in one baseline):
  (a) iOS 27+ RMSSD samples inside the main sleep episode → median
  (b) else SDNN samples inside the sleep episode → median (≥ 1 sample, ≥ 2 preferred)
  (c) optional morning spot check (chest strap or validated camera), 1–5 min after waking, same posture → lnRMSSD
x_d = ln(HRV_d)
baseline (60 days): μ = median, σ = 1.4826·MAD ; enable after ≥ 14 valid days, full confidence at ≥ 28
x̄7 = mean of the last 7 days, shown only with ≥ 3 valid values in the window
SWC band = μ ± 0.5σ ; acute-low threshold = μ − 1σ
```

Cơ sở: cần ít nhất 3 giá trị ln-rMSSD hợp lệ mỗi tuần để xấp xỉ trung bình tuần (dữ liệu VĐV ba môn phối hợp trong khối quá tải chức năng; áp cho người tập giải trí là ngoại suy) [258]. Sai số điển hình và thay đổi nhỏ nhất có ý nghĩa (SWC): ln-RMSSD khoảng 12% và +3%; RHR khoảng 10% và −2%; HRR60s khoảng 25% và +7%; HR khi gắng sức khoảng 3% và −1% [259]. **[Đã hiệu chỉnh]** Trong các thử nghiệm: ba nghiên cứu so giá trị HRV một ngày với tham chiếu trượt tối đa 10 giá trị (ngưỡng trung bình − 1 SD); ba nghiên cứu so trung bình trượt 7 ngày với nền cố định (ví dụ 28 giá trị) (ngưỡng trung bình ± 0.5 SD) [260].

### 7.3 Thuật toán readiness minh bạch

```text
flags:
  HRV_trend_low : x̄7 < μ − 0.5σ
  HRV_acute_low : x_d < μ − 1σ
  RHR_high      : RHR_d > μ_RHR + max(1·σ_RHR, 5 bpm)
  Sleep_short   : total sleep < 6 h, or 3-night mean < need − 1 h
  Load_spike    : yesterday's sRPE load > 2 × the 28-day mean daily load
  Symptoms      : user reports illness, or soreness ≥ 4/5
decision:
  no flags                                         → READY: do the planned HIIT/threshold session
  exactly 1 flag (not Symptoms)                     → CAUTION: downgrade HIIT to Z1/Z2 or cut volume 20–30%;
                                                      lifting capped at RPE 7 and −1 set
  ≥ 2 flags, or HRV_acute_low + RHR_high, or Symptoms → RECOVER: rest or Z1 ≤ 30–45 min; no tests or PR attempts
optional 0–100 score (weights are heuristic and shown to the user):
  50 + 15·clip(z(x̄7)) + 10·clip(z(x_d)) − 10·clip(z(RHR)) + 15·(sleep_score/100 − 0.5)·2
     − 10·clip((L_{d−1} − mean28)/sd28) ;  clip to [−2, 2], bound the result to 0–100
```

Ngưỡng lấy từ giao thức các RCT (trung bình); trọng số điểm là heuristic (yếu); vì SDNN của Apple nhiễu (MAPE khoảng 29%), làm mượt 7 ngày là bắt buộc. Readiness dùng để **dời** 1–3 buổi cardio nặng mỗi tuần, không để cấm tập; tập tạ tự điều chỉnh bằng RPE vì bằng chứng HRV gần như toàn từ môn sức bền.

**Bằng chứng về tập theo HRV [Đã hiệu chỉnh]:**
- Kiviniemi 2007 (n=26 chia 3 nhánh 9/8/9; 4 tuần): nhóm theo HRV tăng VO2peak từ 56 lên 60 mL/kg/phút, nhưng khác biệt giữa các nhóm về thay đổi VO2peak **không** có ý nghĩa; chỉ Load_max khác có ý nghĩa (p=0.048). Quy tắc: tập nhẹ hoặc nghỉ khi HRV thấp hơn trung bình 10 ngày trừ SD, hoặc giảm 2 ngày liền [261].
- Vesterinen 2016 (40 người chạy giải trí): nhóm HRV tập ít buổi vừa/nặng hơn (13.2 so với 17.7); 3,000 m cải thiện 2.1% (p=0.004) so với 1.1% (không ý nghĩa); khác biệt giữa nhóm nhỏ (ES 0.42); VO2max tăng ở cả hai nhóm, nhiều hơn chút ở nhóm kế hoạch cố định (5.0% so với 3.7%) [262].
- 17 cua-rơ có tập: time trial 40 phút +7.3%, không khác có ý nghĩa giữa các nhóm [263]; n=28: không có tương tác nhóm × thời gian [264].
- Meta-analysis: HRV phế vị SMD 0.50 (có ý nghĩa); VO2max 0.20, VT2 0.26, thành tích 0.20 (không ý nghĩa) [260]. Meta-analysis 8 nghiên cứu (198 người; mô hình fixed-effects): chỉ số dưới tối đa g = 0.296 (có ý nghĩa); thành tích 0.079 và VO2peak 0.171 (không ý nghĩa); ít người không đáp ứng hơn [265].
- Điểm tổng hợp của các hãng không minh bạch: 14 điểm từ 10 hãng; đầu vào phổ biến là HRV (86%), RHR (79%), hoạt động (71%), thời lượng ngủ (71%); không hãng nào công bố công thức, rất ít kiểm định [266]. HRV ban đêm khác nhau theo thiết bị (13 người, 536 đêm so với ECG): Oura Gen4 CCC 0.99/MAPE 5.96%, Oura Gen3 0.97/7.15%, WHOOP 4.0 0.94/8.17%, Garmin Fenix 6 0.87/10.52%, Polar Grit X Pro 0.82/16.32%; Apple không được thử [267]. → Khác biệt của app: công bố công thức, hiển thị từng thành phần và độ tin cậy, gọi là "gợi ý mức sẵn sàng", ghi kết quả để người dùng tự kiểm.

### 7.4 Giấc ngủ

```text
need = user-set (default 7.5 h, floor 7 h)
duration_pts     = 50 × min(1, TST / need)
regularity_pts   = 30 × max(0, 1 − SD(sleep midpoint, last 7 nights) / 90 min)
interruption_pts = 20 × (1 − min(1, WASO_min / 60))
sleep_score = sum              # 50/30/20 mirrors Apple's published structure; the weights are heuristic
never score deep/REM minutes
rules: TST < 6 h → block maximal tests and PR attempts, downgrade HIIT one level
       3-night sleep debt > 3 h → insert an easy day
       regularity_pts < 15 → suggest a consistent wake time
```

- AASM/SRS: người lớn nên ngủ đều đặn ≥7 giờ/đêm; >9 giờ có thể hợp với người trẻ, người đang trả nợ ngủ hoặc đang ốm [268].
- Một đêm thức trắng (thử nghiệm chéo ngẫu nhiên, 13 người: 7 nam, 6 nữ): tổng hợp protein cơ sau ăn −18%, cortisol +21%, testosterone −24%; dấu hiệu phân giải protein không đổi [269] → nối việc huấn luyện giấc ngủ với mục tiêu tăng cơ.
- Meta-analysis 69 công trình (227 kết cục): thiếu ngủ làm giảm thành tích trung bình 7.56% (95% CI −11.9 đến −3.13); tác động nhất quán chỉ với thức trắng và cắt ngủ cuối đêm (dậy sớm); giảm khoảng 0.4% mỗi giờ thức trước buổi tập; bài buổi chiều bị ảnh hưởng; 89% người tham gia là nam [270].
- UK Biobank (n=60,977): chỉ số đều đặn giấc ngủ dự báo tử vong mạnh hơn thời lượng; bốn ngũ phân vị cao nhất có nguy cơ thấp hơn 20–48% [271].
- Giai đoạn ngủ từ thiết bị đeo không đáng tin: so với PSG (n=35, 20–50 tuổi, một đêm), Apple Watch Series 8 đánh giá thấp ngủ sâu 43 phút, đánh giá cao ngủ nông 45 phút, thấp thời gian thức 7 phút; tổng thời gian ngủ tương đương PSG [272] → dùng tổng thời gian ngủ, giờ ngủ/thức và độ đều; giai đoạn ngủ chỉ để tham khảo.

### 7.5 HRV đo bằng camera điện thoại (thử nghiệm)

- App native dùng PPG đầu ngón tay so với ECG (n=29, khỏe mạnh, nghỉ, thở 5 phút có hướng dẫn/bình thường): sai số ước lượng 6.35% CV, khác biệt không đáng kể [273].
- Safari: lỗi WebKit 243075 (bỏ qua ràng buộc torch trên iOS) đã được xử lý vào 08/2024, sau khi WebKit thêm hỗ trợ torch từ 10/2023 [274].
- ppg-js (MIT; tạo 2025-12-22, v0.3.0 ngày 2026-09-14; 6 sao): tính HR, IBI, RMSSD, SDNN trong trình duyệt, cửa sổ 60 giây, có cổng chất lượng; nền nhiễu RMSSD tự báo cáo 9–13 ms; **[Đã hiệu chỉnh]** đã có bản ghi từ iPhone được phát lại để kiểm thử, nhưng chưa kiểm định với ECG hay dây đeo ngực [275].
- Cổng bật: chỉ đưa vào readiness sau kiểm định n-of-1 với Polar H10 — ít nhất 2 tuần đo cặp, sai số điển hình nhỏ hơn SWC. Mức bằng chứng: yếu.

## 8. Môi trường: nắng nóng (WBGT), không khí (AQI), UV và bù nước

### 8.1 Tính WBGT

```text
hourly inputs (Open-Meteo): temperature_2m, relative_humidity_2m (or dew_point_2m), wind_speed_10m,
    shortwave/direct/diffuse radiation, surface_pressure, + solar zenith from lat, lon, time
primary : Liljegren WBGT (thermofeel.calculate_wbgt_liljegren; scales 10 m wind to 2 m)
fallback (night or shade, lower bound without sun): WBGT_shade = 0.7·Tw + 0.3·Ta   # Tw = wet_bulb_temperature_2m
avoid the BoM simplified formula except as a daytime sanity check:
    WBGT_BoM = 0.567·Ta + 0.393·e + 3.94,  e = RH/100 × 6.105 × exp(17.27·Ta / (237.7 + Ta))
```

- Mô hình Liljegren chỉ cần số liệu khí tượng chuẩn, không có tham số theo địa điểm, sai số <1 °C so với WBGT đo tại các kho quân đội Mỹ [276]. Thư viện thermofeel của ECMWF (Apache-2.0; v2.3.0 ngày 2026-07-31) có sẵn hàm Liljegren; nếu port sang Go/TypeScript thì giữ LICENSE/NOTICE, ghi rõ thay đổi và đối chiếu với kết quả Python [277].
- Công thức rút gọn của BoM ước cao vào ban đêm, khi có mây và có gió → không dùng để xếp lịch rạng sáng/chập tối [278].
- **[Đã hiệu chỉnh]** "Không API nào trả WBGT" là sai: Visual Crossing có `wbgt`, `wbgtmax`, `wbgtmin` [279]; endpoint conditions của Xweather có `wetBulbGlobeTempC/F` [280] (đều trả phí hoặc dùng thử). Open-Meteo không có biến WBGT (từ chối `wet_bulb_globe_temperature`, `globe_temperature`) nhưng có đủ đầu vào để tự tính [296]. PyWBGT dùng CC BY-NC-SA 4.0 (không phải "không rõ") → chỉ đọc tham khảo [281].

### 8.2 Ngưỡng WBGT theo ACSM 2007 (tập luyện, người lớn khỏe mạnh)

| WBGT (°C) | Chưa thích nghi / thể lực kém / nguy cơ cao | Đã thích nghi, khỏe | Hành động của app |
|---|---|---|---|
| ≤18.3 | Bình thường | Bình thường | — |
| 18.4–22.2 | Tăng tỉ lệ nghỉ:tập, theo dõi uống nước | Bình thường | Nhắc uống nước |
| 22.3–25.6 | Như trên + giảm tổng thời lượng | Bình thường | Chạy: chuyển mục tiêu pace sang trần HR/RPE |
| 25.7–27.8 | Như trên + giảm cường độ | Bình thường, theo dõi uống nước | Như trên |
| 27.9–30.0 | Nghỉ:tập 1:1, hạn chế bài cường độ cao | Bài nặng/dài chỉ khi thận trọng | Dời HIIT và chạy dài sang khung mát nhất hoặc vào trong nhà |
| 30.1–32.2 | Hủy hoặc dừng | Hạn chế bài nặng và tổng thời gian phơi nhiễm | Ngoài trời chỉ bài nhẹ ≤30–45 phút có nghỉ |
| ≥32.3 | Hủy | Hủy | Hủy mọi bài ngoài trời |

"Đã thích nghi" theo ACSM = ≥3 tuần tập trong nóng; khí hậu địa phương có thể biện minh cho giới hạn cao hơn [282]. Đồng thuận 2015: thích nghi nhiệt bằng tiếp xúc tập–nóng lặp lại trong 1–2 tuần, bắt đầu buổi tập đủ nước, dùng biện pháp làm mát [283]. Quy tắc reset về "chưa thích nghi" sau ≥2 tuần không tập trong nóng hoặc khi vừa từ vùng mát đến (heuristic). Marathon chậm dần khi WBGT tăng: nhóm nam dẫn đầu chậm hơn kỷ lục đường đua 1.7% ở nhóm WBGT 5–10 °C và 4.5% ở 20–25 °C; người chạy chậm bị ảnh hưởng nhiều hơn [284].

### 8.3 Bối cảnh Đà Nẵng (tính suy ra, bằng chứng yếu)

Từ dữ liệu lưu trữ Open-Meteo (lưới dựa trên ERA5 tại 16.05N, 108.21E; 01/05–31/08/2025, 123 ngày), với WBGT bóng râm ≈ `0.7·Tw + 0.3·Ta` (cận dưới, chưa tính nắng): trung bình 25.3 °C lúc 05:00, 26.0 lúc 07:00, 26.8 lúc 08:00, 28.4 lúc 12:00 và 27.0 lúc 19:00; tỉ lệ giờ ≥27.9 °C là 0% trong 05:00–07:00, 33% lúc 09:00, 70% lúc 12:00 và 19% lúc 19:00; bức xạ sóng ngắn trung bình buổi trưa 784 W/m², nên WBGT ngoài nắng cao hơn vài độ [285]. Một lần đo tức thời 22:00 ngày 2026-10-27: PM2.5 6.1 µg/m³, US AQI 55 (do ozone) [286]. → Từ tháng 5 đến tháng 9, mặc định HIIT ngoài trời và chạy dài vào khoảng 05:00–07:30, hoặc chuyển vào trong nhà/máy chạy; phải tính WBGT Liljegren đầy đủ (có nắng, gió) trước khi coi một khung giờ là an toàn. Ở Đà Nẵng, nóng — không phải bụi — thường là ràng buộc chặn.

### 8.4 Chất lượng không khí (AQI)

```text
sub_index = (I_hi − I_lo) / (BP_hi − BP_lo) × (C − BP_lo) + I_lo ; overall AQI = max over pollutants
US EPA (May 2026) PM2.5 24-h breakpoints: 9.0 / 35.4 / 55.4 / 125.4 / 225.4 µg/m³ → AQI 50 / 100 / 150 / 200 / 300
VN_AQI PM2.5 breakpoints: 25 / 50 / 80 / 150 / 250 / 350 / 500 µg/m³ → 50 / 100 / 150 / 200 / 300 / 400 / 500 (hourly via NowCast)
sources: nearest station ≤ 10 km (WAQI or IQAir, NowCast) for "now"; Open-Meteo CAMS for the forecast, labelled "model"
```

| AQI | Người khỏe | Người nhạy cảm (hen, bệnh tim) |
|---|---|---|
| ≤100 | Bình thường | Bình thường |
| 101–150 | Bình thường; ưu tiên HIIT/chạy dài trong nhà nếu có (heuristic) | Rút ngắn, giảm cường độ |
| 151–200 | Giảm bài dài/nặng ngoài trời → chuyển vào trong nhà hoặc đổi giờ; bài nhẹ ≤30 phút vẫn được | Tránh ngoài trời |
| 201–300 | Chỉ gắng sức trong nhà | Không hoạt động ngoài trời |
| ≥301 | Không hoạt động ngoài trời | Không hoạt động ngoài trời |

Bổ sung: ô nhiễm do ozone → ưu tiên buổi sáng; NO2 cao → tránh đường đông xe. VN_AQI là thang chính (kèm lời khuyên tiếng Việt chính thức), US AQI là thang phụ.

- EPA (Technical Assistance Document, 05/2026): PM2.5 0–9.0 Tốt; 9.1–35.4 Trung bình; 35.5–55.4 Không tốt cho nhóm nhạy cảm; 55.5–125.4 Không tốt; 125.5–225.4 Rất không tốt; ≥225.5 Nguy hại; kèm hướng dẫn rút ngắn/giảm cường độ theo từng mức [287].
- VN_AQI (QĐ 1459/QĐ-TCMT, 12/11/2019): 0–50 Tốt; 51–100 Trung bình; 101–150 Kém; 151–200 Xấu; 201–300 Rất xấu; 301–500 Nguy hại [288].
- WHO AQG 2021 (µg/m³): PM2.5 năm 5, 24 giờ 15; PM10 15/45; O3 mùa cao điểm 60, 8 giờ 100; NO2 10/25 [289].
- Bối cảnh: ở mức PM2.5 trung bình đô thị toàn cầu 22 µg/m³, lợi ích vận động luôn lớn hơn tác hại; ở 100 µg/m³, tác hại vượt lợi ích sau khoảng 1.5 giờ đạp xe hoặc hơn 10 giờ đi bộ mỗi ngày — **[Đã hiệu chỉnh]** đây là trung bình dài hạn mỗi ngày của di chuyển chủ động, không phải giới hạn cho một buổi tập [290]. Không hủy bài nhẹ vì ô nhiễm mức vừa.
- Dữ liệu mô hình: CAMS toàn cầu 0.4° (~45 km), 3 giờ/lần, cập nhật mỗi 12 giờ, dự báo mặc định 5 ngày (tối đa 7); châu Âu 0.1° [296].

### 8.5 Chỉ số UV

Thang EPA (tương thích WHO): 1–2 thấp; 3–7 vừa đến cao (cần che chắn, tìm bóng râm từ cuối buổi sáng tới giữa chiều); ≥8 rất cao đến cực độ (che chắn tăng cường) [291]. Bộ tối ưu khung giờ phạt khung có UV ≥8 và kèm ghi chú chống nắng.

### 8.6 Bộ tối ưu khung giờ ngoài trời

```text
for each hour h within the user's availability over the next 36 h:
    feasible if heat tier allows the session type, AQI tier allows it, daylight or lit route,
             and rain probability < user threshold
    cost(h) = 3·max(0, WBGT_h − 25.6) + 0.05·max(0, AQI_h − 50) + 1·[UV_h ≥ 8] + 0.5·|h − preferred_hour|
choose argmin cost; if nothing is feasible:
    1) indoor equivalent (treadmill at 1% grade, bike or rower at the same HR/RPE)
    2) swap with a strength day
    3) shorten to an easy session
notify the evening before, with the reason, in Vietnamese          # cost weights are heuristic and tunable
```

Ghép từ các ngưỡng đã kiểm định ở trên [282][287][288][291][244]; trọng số là heuristic.

### 8.7 Bù nước theo tỉ lệ đổ mồ hôi

```text
sweat_rate_L_per_h = (BM_pre_kg − BM_post_kg + fluid_in_L − urine_L) / duration_h
    # weigh nude or in dry minimal clothing; repeat in ≥ 2 WBGT bands
before: 5–7 mL/kg ≥ 4 h before (+ 3–5 mL/kg 2 h before if urine is dark or absent)
during: keep body-mass loss < 2%; typical 0.4–0.8 L/h scaled to the measured sweat rate;
        never drink more than the sweat rate (hyponatraemia guard)
sodium: ≈ 20–30 mmol/L for sessions > 60–90 min or heavy, salty sweaters
after : ≈ 1.5 L per kg lost when fast recovery is needed ; alert if a session's loss > 2% of body mass
```

Cơ sở: ACSM về bù dịch và NATA (định lượng tỉ lệ mồ hôi theo môi trường, cảnh báo uống quá nhiều và hạ natri máu) [292][293]. **[Đã hiệu chỉnh]** Các con số cụ thể (5–7 mL/kg, 0.4–0.8 L/giờ, 20–30 meq/L, 1.5 L/kg) không có trong abstract của ACSM và toàn văn bị khóa → kiểm tra toàn văn trước khi cố định trong code. Mức bằng chứng: mạnh cho nguyên tắc (<2% khối lượng cơ thể, cá nhân hóa).

### 8.8 Giấy phép API môi trường (tính đến 2026-10-27)

| Nguồn | Giới hạn miễn phí | Điều khoản chính | Ghi chú |
|---|---|---|---|
| Open-Meteo [294][295][296] | 600/phút, 5,000/giờ, 10,000/ngày, 300,000/tháng (giới hạn tháng chưa áp) | Gói miễn phí chỉ cho mục đích phi thương mại; app riêng tư không thu phí, không quảng cáo được tính là phi thương mại; ghi công CC BY 4.0; mã server AGPL-3.0 (tự host được) | Standard 1M lượt/tháng, Professional 5M (bắt buộc cho Historical, Climate, Ensemble, Satellite Radiation khi dùng thương mại), Enterprise >50M; không có biến WBGT |
| OpenWeather [297][298] | 60/phút, 1,000,000/tháng, gồm Air Pollution API (dự báo 4 ngày theo giờ, lịch sử từ 2020-11-27, thang AQI 1–5 riêng) | **[Đã hiệu chỉnh]** FAQ cho phép dùng thương mại kèm ghi công (Free tới Professional); bảng giá ghi loại giấy phép ODbL | Không phải "chỉ phi thương mại" |
| WAQI/aqicn [299] | 1,000 lượt/phút (burst 60) | Không dùng trong app/dịch vụ trả phí; không phân phối lại dạng cache/lưu trữ; bắt buộc ghi công WAQI và cơ quan môi trường gốc; công ty vì lợi nhuận dùng công khai cần thỏa thuận | Bỏ hoặc mua quyền trước khi thương mại hóa |
| IQAir Community [300] | ~10,000 lượt/tháng, hiệu lực 12 tháng | Theo tài liệu Home Assistant (trang IQAir trả lỗi 429) | Có gói Startup/Enterprise trả phí |
| API có sẵn WBGT [279][280] | — | Trả phí hoặc dùng thử | Visual Crossing, Xweather |

## 9. Kiểm thử, hiệu chuẩn và bảo trì bằng chứng

1. **Golden unit test cho mọi phương trình** từ hệ số gốc: Ganpule nữ 0.9708; Kouri dùng 6.3 (không phải 6.1); Cunningham 1980 khác 1991; ten Haaf ra kJ (÷4.184); Henry ra MJ (×239.006); Hodgdon dạng cm +30.295/−104.912; Ho-Pham theo Bảng 5 (±0.3); test vector của RFM, Lee 2021, Navy (mục 4.2); Epley = Brzycki tại 10 rep. Ghi nguồn gốc hệ số trong comment code bằng tiếng Anh.
2. **Bộ mô phỏng cho A4/A5:** mô hình Hall (port từ bw) cộng nhiễu (nước glycogen, nhịp tuần, kinh nguyệt, ghi thiếu) để chỉnh σ_w, q, R và hiệu chuẩn dải bất định (dải của OpenMacro chưa hiệu chuẩn) [39][31]. So port với đầu ra gói R và đối chiếu tay với Body Weight Planner [43].
3. **Kiểm định %BF trên NHANES 2011–2018 người gốc Á không Hispanic** (`RIDRETH3 = 6`; riêng chu kỳ 2017–2018 có 1,168 người gốc Á ở mọi tuổi): DXA dữ liệu công, ước lệch và LoA của từng thành viên ensemble. Lưu ý vòng bụng đo ở mào chậu, không có vòng cổ (không thử được Navy), DXA chỉ cho 8–59 tuổi, cần trọng số khảo sát [121].
4. **Kiểm định n-of-1 trên chính người dùng:** HR đồng hồ so với dây đeo ngực ở 3 buổi HIIT; 2 tuần đo cặp HRV camera và dây đeo trước khi bật HRV camera; đối chiếu ngưỡng nóng/AQI với cảm nhận thực tế sau 4–6 tuần; một lần DXA (nếu có thể) để hiệu chuẩn %BF.
5. **Bảo trì registry:** rà 6–12 tháng/lần; rà lại ngay khi các preprint Pelland/Remmert được in chính thức; kiểm tra lại tài liệu nhà cung cấp (MacroFactor, RP, Fitbod), điều khoản PAR-Q+, QĐ 2892 của Bộ Y tế, DGA, ISSN 2026, ADA 2026 trước bất kỳ lần phát hành công khai nào.
6. **Sổ giấy phép:** MIT (bw, OpenMacro, highs-js, YALPS, ppg-js, plugin `health`) — giữ thông báo bản quyền; Apache-2.0 (thermofeel) — giữ LICENSE/NOTICE; GPL/AGPL (satiago, Liftosaur, mã wger) — chỉ lấy ý tưởng, tự viết lại; CC BY-SA (bài tập wger, Hacker's Diet) — share-alike nếu dùng nội dung; CC BY-NC (Lee 2021, Lang 2024, Currier 2023, Semnani-Azad 2025) và CC BY-NC-ND (ACSM 2026, Lopez 2021, Pancar 2026) — chỉ trích số liệu, không chép bảng/hình vào app thương mại; ADA 2026 và Choe & Kang (IOP) — cấm text/data mining hay huấn luyện AI khi chưa xin phép; dữ liệu món ăn của Viện Dinh dưỡng — bản quyền, cần xin phép.

## 10. Tổng hợp các điểm đã hiệu chỉnh sau kiểm chứng

| Chủ đề | Bản nháp nói | Sau kiểm chứng |
|---|---|---|
| Sai số phương trình TDEE | SD ≈500 kcal quanh phương trình × PAL | 500 là độ phân tán TEE trong nhóm cân nặng ±5 kg; IOM có CI95 >450 kcal; IAEA −970/+1,470 kcal ở 2,400 kcal (1.0) |
| Hội tụ TDEE thích nghi | 3–4 tuần là đủ | CI95 <300 kcal cần cân hằng ngày >28 ngày; số liệu 3–4 tuần của MacroFactor là sai số dự đoán của nhà cung cấp (1.4) |
| Quy tắc MacroFactor | Tạm dừng khi >3/7 ngày không ghi… | Không có trong bài V3; chưa xác minh (1.4) |
| Phương trình RMR cho người Việt | Mifflin/Henry "gần hơn" | Chưa kiểm định trực tiếp ở người Việt; chỉ là kiểm tra suy ra + dữ liệu người Hoa; thứ tự nhóm của Nhung là suy luận (1.1) |
| Mifflin dạng FFM | R² 0.71 | R² 0.64 (1.1) |
| Garthe 2011 | Nhóm nhanh giảm 1.4%/tuần | Nhắm 1.4% nhưng đạt khoảng 1.0%/tuần (2.1) |
| Cổng an toàn | Các nguồn yêu cầu sàng lọc trước | Là suy luận thiết kế; khoảng calo của AHA dành cho người thừa cân/béo phì; CAT2 không đo LEA; SCOFF âm tính không loại trừ (2.2) |
| Năng lượng tập trên đồng hồ | "Thiết bị đeo" nói chung | Hai meta-analysis chỉ về Apple Watch; EE chỉ 8 nghiên cứu, đa số thiết bị cũ; Levine 1999 là NEAT khi ăn dư (1.5) |
| Navy/Hodgdon | Hiệu chỉnh +2.5 nam / −1.8 nữ | Hiệu chỉnh đó lấy từ phương trình USMC, không phải Hodgdon; người gốc Á bị đọc thấp 3–5 điểm (4.1) |
| Phương trình Army one-site | Dùng làm ước tính %BF | Bãi bỏ 2026-07-01; hệ số chính sách đọc thấp ~2.5 điểm; ALARACT 053/2024 chưa xác minh (4.1) |
| RFM ở châu Á | "Gần như BMI" | Ở nữ Hàn Quốc BMI tốt hơn có ý nghĩa; R² 0.75/0.69 là của tập kiểm định NHANES (4.2) |
| Ảnh cơ thể 2D | Một trong các lựa chọn tốt nhất ngoài phòng lab | Tốt ở mức nhóm; app không thay thế được cho nhau, lệch theo giới/sắc tộc, chưa kiểm định theo dõi thay đổi (4.1) |
| ACSM 2026 | "Thay thế" bản 2009; RIR 2–3 có bằng chứng | "Cập nhật"; RIR cụ thể chưa đủ bằng chứng (5.1) |
| Pelland 2026 | logBF 9.5–54.8; mốc ~31/~3 từ mô hình đã in | Volume: 9.48–45.96 (54.84 là của tần suất); các mốc lấy từ preprint 2024 (5.2) |
| Remmert 2026 | Tự điều chỉnh "theo phản hồi" thua volume cố định | Thử nghiệm điều chỉnh theo hiệu suất; pump/đau cơ chỉ là phân tích khám phá (5.8) |
| HRmax | Tanaka là mặc định có cơ sở nhất | Shookster gợi ý Fox; mọi phương trình có LoA rộng; chênh ≤6 bpm ở 20–60 tuổi (6.1) |
| Phân bố polarised | Chỉ có lợi ở can thiệp <12 tuần và VĐV trình độ cao | Có lợi tổng thể, "đặc biệt" ở hai nhóm đó (6.3) |
| Tập kết hợp | Cách ≥3 giờ thì hết ảnh hưởng | Cách ≥3 giờ thì không còn ý nghĩa thống kê (6.5) |
| Kiviniemi 2007 | HRV giúp tăng VO2peak | Khác biệt giữa nhóm không có ý nghĩa; chỉ Load_max có ý nghĩa (7.3) |
| HRV Apple | SDNN thụ động có MAPE 29% | Số liệu đo trên bài Breathe 5 phút; RMSSD trong HealthKit chưa có tài liệu; readiness của Apple không đọc được (7.1) |
| API môi trường | Không API nào trả WBGT; API miễn phí chỉ phi thương mại | Visual Crossing/Xweather có WBGT (trả phí); gói miễn phí của OpenWeather cho phép thương mại kèm ghi công (8.1, 8.8) |
| Bù nước | Số liệu ACSM cụ thể | Chưa đối chiếu được toàn văn; kiểm tra trước khi cố định (8.7) |
| Bước chân | CVD 0.75 | 0.75 là mắc mới; tử vong tim mạch 0.53 (6.8) |
| Giấy phép | PyWBGT, Hacker's Diet "không rõ" | PyWBGT CC BY-NC-SA 4.0; Hacker's Diet CC BY-SA 4.0 (8.1, 1.3) |

## Khuyến nghị

1. **Xây engine tất định trước, LLM sau.** Mọi con số do hàm thuần có golden unit test tạo ra, mỗi quy tắc gắn `rule_id` → DOI và mức bằng chứng trong registry có phiên bản; LLM (Claude hay nhà cung cấp khác) chỉ giải thích bằng tiếng Việt và đề xuất, mọi đề xuất phải qua bộ kiểm tra ràng buộc. Đây là quyết định có tác động lớn nhất tới độ an toàn và độ tin cậy.
2. **Đặt cổng an toàn trước mọi con số.** Tuổi ≥18; mang thai/cho con bú; thuốc insulin/sulfonylurea; bệnh thận; tiền sử rối loạn ăn uống + SCOFF với chế độ "không hiện số"; sàn 1,200/1,500 kcal; cảnh báo năng lượng khả dụng thấp như cờ mềm; sàng lọc tập luyện theo logic ACSM 2015 bằng lời của app và chỉ dẫn link PAR-Q+ tiếng Việt (không nhúng khi chưa xin phép); đèn giao thông đau và triệu chứng đỏ.
3. **Năng lượng: prior Mifflin + TDEE thích nghi + bộ điều khiển tuần.** Dùng Kalman 1 chiều trên cân nặng thô (ρ đối xứng 7,700 kcal/kg cho cả ước tính và đặt mục tiêu), trạng thái "đang hiệu chỉnh" tới khi SD ≤200 kcal, yêu cầu cân và ghi ăn ≥4/7 ngày; không bao giờ cộng kcal hoạt động của đồng hồ; chỉ dùng mô hình Hall (port bw, MIT) cho dự báo và giải thích.
4. **Áp hồ sơ "VN-2026" cho macro.** Protein mặc định ≤2.0 g/kg với "giai đoạn cắt" opt-in có thời hạn; chất béo mặc định 25% (sàn 20% và 0.5 g/kg); xơ ≥ mức của Viện Dinh dưỡng; natri ≤2,000 mg với p90 cho món đường phố; đường tự do ≤10%. Chuyển macro thành bữa ăn Việt bằng Mâm-MIGP (highs-js trên VPS), báo canxi/sắt "không đạt được" thay vì ép.
5. **%BF luôn là khoảng, WHtR quyết định.** Trung vị Ho-Pham + RFM + Lee 2021 (Ho-Pham đơn lẻ khi chưa có vòng bụng), dải ±4/±8 điểm; loại phương trình Army; Navy chỉ là tùy chọn có cảnh báo; BIA chỉ xem xu hướng cùng máy; ảnh chỉ định tính. Cổng giảm mỡ/recomp/tăng nạc dùng WHtR 0.50 và BMI châu Á 23/25 kèm hysteresis.
6. **Tập kháng lực theo ACSM 2026 + mô hình set phân số.** Dải volume theo trình độ (trần cứng 30), ≥2 lần/cơ/tuần, 1–3 RIR với sàn theo nhóm rủi ro, hiệu chuẩn lệch RIR bằng AMRAP bài máy, double progression theo bước tạ thật (kg), deload chủ động mỗi 4–6 tuần, thang xử lý chững. Không xây engine volume theo pump/đau cơ, không dùng camera VBT để quyết định tải.
7. **Cardio: sRPE làm đơn vị tải chung, không ACWR.** CTL/ATL/TSB, monotony/strain chỉ để mô tả; chặn tăng đột ngột quãng chạy đơn (≤110% lần dài nhất 30 ngày); HRmax Tanaka → HRmax quan sát; hiệu chuẩn vùng bằng talk test; mặc định pyramidal + ≥1 buổi HIIT/tuần khi cardio <150 phút; khối 4×4 8 tuần.
8. **Readiness minh bạch, dời lịch chứ không cấm tập.** ln-HRV 7 ngày so với nền 60 ngày (SWC ±0.5 SD, ≥3 ngày hợp lệ/tuần, khởi động 14–28 ngày), nền riêng cho từng loại HRV, RHR, giấc ngủ (thời lượng + độ đều, bỏ giai đoạn ngủ); hiển thị công thức và từng thành phần.
9. **Engine môi trường cho Đà Nẵng làm điểm khác biệt.** WBGT Liljegren từ Open-Meteo (thermofeel, Apache-2.0), bậc ACSM 2007 có cờ thích nghi, VN_AQI là thang chính và US AQI là thang phụ, bộ tối ưu khung giờ với phương án trong nhà (máy chạy dốc 1%), mặc định bài nặng ngoài trời 05:00–07:30 từ tháng 5 đến tháng 9, và bài test mồ hôi cho kế hoạch bù nước.
10. **Kiểm định và giấy phép trước khi mở rộng người dùng.** Kiểm định %BF trên NHANES người gốc Á, bộ mô phỏng cho A4/A5, kiểm định n-of-1 (HR, HRV camera); giữ app cá nhân, phi thương mại trong MVP; trước khi thương mại hóa: gói Open-Meteo trả phí hoặc tự host (AGPL), bỏ WAQI, xin phép Viện Dinh dưỡng và PAR-Q+, rà các nguồn CC BY-NC/NC-ND, tự viết lại mọi ý tưởng từ mã GPL/AGPL.

## Câu hỏi mở cho chủ dự án

1. Hồ sơ cơ bản của bạn: giới, tuổi, chiều cao, cân nặng hiện tại, vòng bụng (đo ở vị trí nào), số tháng/năm tập kháng lực đều đặn, số buổi/tuần và số set/cơ/tuần hiện tại? Các số này chọn phương trình RMR, dải volume và preset tốc độ.
2. Thứ tự mục tiêu 3–6 tháng tới: giảm mỡ, tăng cơ, recomposition, sức mạnh tối đa, một giải chạy (cự ly, ngày) hay VO2max/sức khỏe lâu dài? Có mốc ngày cụ thể không?
3. Bạn có cân mỗi sáng và ghi ăn ít nhất 4/7 ngày không? Nếu không, app chỉ chạy được chế độ phương trình + xu hướng cân, độ chính xác thấp hơn.
4. Thiết bị: Apple Watch đời nào, watchOS nào? Có (hoặc sẵn sàng mua) dây đeo ngực kiểu Polar H10 không? Có cân thông minh không (hãng, mẫu)?
5. Bạn chấp nhận xây native shell (Flutter hoặc Swift, cài Xcode, cài qua TestFlight/provisioning cá nhân) để đọc HRV, giấc ngủ, workout; hay giữ PWA thuần, chấp nhận đồng bộ ban đêm qua Shortcuts/Health Auto Export và không có HR trực tiếp?
6. Bạn hoặc người dùng tương lai có dùng insulin/sulfonylurea, có bệnh thận, đang mang thai/cho con bú, có tiền sử rối loạn ăn uống, hen, bệnh tim hay dùng thuốc chẹn beta không? App nên hỗ trợ ở chế độ "giới thiệu bác sĩ" hay loại trừ?
7. Protein: chấp nhận trần mặc định 2.0 g/kg theo Viện Dinh dưỡng kèm "giai đoạn cắt" opt-in, hay muốn mức ISSN (tới 2.3–3.1 g/kg) là mặc định khi cắt? Chất béo: giữ 20–25% hay cho phép cao hơn kèm nhãn "ngoài khuyến nghị"?
8. Bữa ăn điển hình: phần lớn ăn ngoài (phở, bún, cơm bình dân, quán nào ở Đà Nẵng) hay mâm cơm gia đình (dùng chung hay nấu riêng)? Bạn có sẵn sàng cân khẩu phần quen thuộc một lần và nhập giá 20–30 món hay mua?
9. Nơi tập: phòng gym nào ở Đà Nẵng (máy gì, bước tạ đĩa và tạ đơn nhỏ nhất bao nhiêu kg), ở nhà (tạ đơn chỉnh được, dây, xà, ghế), hay cả hai? Bao nhiêu ngày/tuần, mỗi buổi bao nhiêu phút, giờ nào trong ngày?
10. Bạn muốn ghi RIR (0–4+) cho từng set, hay chỉ đánh giá "dễ / vừa / khó" cho từng bài? Có chấp nhận set AMRAP định kỳ trên máy để hiệu chuẩn không?
11. Ngoài tạ, bạn chạy bộ/đạp xe/bơi/đá bóng/cầu lông bao nhiêu mỗi tuần, lần chạy dài nhất trong 30 ngày qua, tiền sử chấn thương? Có máy chạy, xe đạp trong nhà hoặc phòng gym máy lạnh làm phương án dự phòng không?
12. Bạn có ngại test tối đa (Cooper 12 phút, time trial 30 phút) không, hay app chỉ dùng test dưới tối đa (đi bộ Rockport, talk test)? Có sẵn sàng đo HRV 1–3 phút mỗi sáng không?
13. Bạn muốn kế hoạch mesocycle cố định rồi tăng tiến (kiểu RP/Liftosaur), hay buổi tập sinh mới mỗi ngày theo trạng thái hồi phục (kiểu Fitbod)?
14. Bạn có muốn làm một lần DXA (ở bệnh viện tại Đà Nẵng hoặc TP.HCM) để hiệu chuẩn %BF và bộ phân tích ảnh không? %BF chỉ hiển thị dạng khoảng + phân loại có được không?
15. App có khả năng mở cho người khác hoặc thương mại hóa không? Câu trả lời quyết định giấy phép dữ liệu (Open-Meteo, WAQI, Viện Dinh dưỡng, PAR-Q+, nguồn CC BY-NC) và mức thận trọng với tuyên bố sức khỏe.
16. Bạn có muốn các kiểu ăn linh hoạt (ăn theo khung giờ, nghỉ ăn kiêng, refeed) như tùy chọn, hay chỉ một kế hoạch liên tục?

## Tài liệu tham khảo

1. Washif JA et al. 2024, Biol Sport — ChatGPT trong kê đơn tập kháng lực. https://doi.org/10.5114/biolsport.2024.132987
2. Dobrowolski H. 2026, Nutrients — 3(LM)Diet study. https://doi.org/10.3390/nu18142363
3. Muslu M et al. 2026, Nutrition and Health — thực đơn của 5 LLM so với giá trị tham chiếu quốc gia. https://doi.org/10.1177/02601060261499542
4. Xie M et al. 2026, arXiv — ShanLiangRen nutrition agent. https://arxiv.org/abs/2610.07886
5. caniuse — Web Bluetooth. https://caniuse.com/web-bluetooth
6. Apple Developer — Configuring HealthKit access. https://developer.apple.com/documentation/xcode/configuring-healthkit-access
7. pub.dev — gói Flutter `health` 13.3.2. https://pub.dev/packages/health
8. Hall KD, Chow CC 2011, Am J Clin Nutr. https://doi.org/10.3945/ajcn.111.014399
9. Bajunaid et al. 2025, Nature Food — phương trình TEE từ 6,497 phép đo DLW (IAEA). https://www.nature.com/articles/s43016-024-01089-5
10. Mifflin MD et al. 1990, Am J Clin Nutr. https://doi.org/10.1093/ajcn/51.2.241
11. Frankenfield D et al. 2005, J Am Diet Assoc. https://doi.org/10.1016/j.jada.2005.02.005
12. Henry CJ 2005, Public Health Nutr. https://doi.org/10.1079/phn2005801
13. Cloetens L, Ellegård L 2023, Food Nutr Res (NNR 2023). https://doi.org/10.29219/fnr.v67.10233
14. Ganpule AA et al. 2007, Eur J Clin Nutr. https://doi.org/10.1038/sj.ejcn.1602645
15. ten Haaf T, Weijs PJM 2014, PLoS One. https://doi.org/10.1371/journal.pone.0108460
16. Cunningham JJ 1980, Am J Clin Nutr. https://doi.org/10.1093/ajcn/33.11.2372
17. Cunningham JJ 1991, Am J Clin Nutr. https://doi.org/10.1093/ajcn/54.6.963
18. Tinsley GM et al. 2019, Appl Physiol Nutr Metab. https://doi.org/10.1139/apnm-2018-0412
19. O'Neill JER et al. 2023, Sports Med. https://doi.org/10.1007/s40279-023-01896-z
20. Jagim AR et al. 2018, J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000002111
21. Nhung BT et al. 2005, Eur J Clin Nutr. https://doi.org/10.1038/sj.ejcn.1602199
22. Nhung BT et al. 2007, Ann Nutr Metab (người cao tuổi). https://doi.org/10.1159/000100815
23. Nhung BT et al. 2007, Eur J Clin Nutr (vị thành niên). https://pubmed.ncbi.nlm.nih.gov/17268415/
24. Song T et al. 2014, Obes Res Clin Pract. https://doi.org/10.1016/j.orcp.2013.05.002
25. Camps SG et al. 2016, Nutr J. https://doi.org/10.1186/s12937-016-0197-2
26. Wang et al. 2023, Nutrients. https://doi.org/10.3390/nu15194185
27. FAO/WHO/UNU 2004, Human energy requirements, chương 5. https://www.fao.org/4/y5686e/y5686e07.htm
28. NASEM 2023, Dietary Reference Intakes for Energy. https://nap.nationalacademies.org/read/26818/chapter/1
29. Walker J, The Hacker's Diet — Signal and noise. https://www.fourmilab.ch/hackdiet/e4/signalnoise.html
30. Fourmilab/hackers_diet_online (CC BY-SA 4.0). https://github.com/Fourmilab/hackers_diet_online
31. SilverCrocus/OpenMacro (MIT). https://github.com/SilverCrocus/OpenMacro
32. Kreitzman SN et al. 1992, Am J Clin Nutr. https://doi.org/10.1093/ajcn/56.1.292S
33. Orsama AL et al. 2014, Obes Facts. https://doi.org/10.1159/000356147
34. White CP et al. 2011 — tích nước theo chu kỳ kinh nguyệt. https://doi.org/10.1155/2011/138451
35. Sanghvi A et al. 2015, Am J Clin Nutr. https://doi.org/10.3945/ajcn.115.111070
36. MacroFactor — Algorithm accuracy (nhà cung cấp). https://macrofactor.com/algorithm-accuracy/
37. MacroFactor — Expenditure V3 (nhà cung cấp). https://macrofactor.com/expenditure-v3/
38. VladDerK1ng/satiago (GPL-3.0-or-later). https://github.com/VladDerK1ng/satiago
39. INSP-RH/bw (MIT). https://github.com/INSP-RH/bw
40. Hall KD 2008, Int J Obes. https://doi.org/10.1038/sj.ijo.0803720
41. Hall KD et al. 2011, Lancet. https://doi.org/10.1016/S0140-6736(11)60812-X
42. Thomas DM et al. 2013, Int J Obes. https://doi.org/10.1038/ijo.2013.51
43. NIDDK — Body Weight Planner. https://www.niddk.nih.gov/bwp
44. Lambe R et al. 2026, npj Digit Med — living review độ chính xác Apple Watch. https://doi.org/10.1038/s41746-025-02238-1
45. Choe JP, Kang M 2025, Physiol Meas. https://doi.org/10.1088/1361-6579/adca82
46. Boudreaux BD et al. 2018, Med Sci Sports Exerc. https://doi.org/10.1249/mss.0000000000001471
47. Doherty C et al. 2024, Sports Med — tổng quan ô thiết bị đeo. https://doi.org/10.1007/s40279-024-02077-2
48. Careau V et al. 2021, Curr Biol. https://doi.org/10.1016/j.cub.2021.08.016
49. Flanagan et al. 2024, iScience — bù trừ năng lượng (RCT 24 tuần). https://doi.org/10.1016/j.isci.2024.109842
50. Levine JA et al. 1999, Science. https://doi.org/10.1126/science.283.5399.212
51. Helms ER et al. 2014, J Int Soc Sports Nutr. https://doi.org/10.1186/1550-2783-11-20
52. Garthe I et al. 2011, Int J Sport Nutr Exerc Metab. https://doi.org/10.1123/ijsnem.21.2.97
53. Murphy C, Koehler K 2022, Scand J Med Sci Sports. https://doi.org/10.1111/sms.14075
54. Jensen MD et al. 2014, Circulation (AHA/ACC/TOS 2013). https://doi.org/10.1161/01.cir.0000437739.71477.ee
55. Iraki J et al. 2019, Sports. https://doi.org/10.3390/sports7070154
56. Helms ER et al. 2023, Sports Med Open. https://doi.org/10.1186/s40798-023-00651-y
57. Barakat C et al. 2020, Strength Cond J. https://doi.org/10.1519/SSC.0000000000000584
58. Aragon AA et al. 2026, J Int Soc Sports Nutr — ISSN position stand: diets for body weight reduction. https://doi.org/10.1080/15502783.2026.2740266
59. Mountjoy M et al. 2023, Br J Sports Med — IOC consensus on REDs. https://doi.org/10.1136/bjsports-2023-106994
60. Espinar et al. 2026, Nutrients. https://doi.org/10.3390/nu18030379
61. Jeukendrup AE et al. 2024, Sports Med. https://doi.org/10.1007/s40279-024-02108-y
62. Morgan JF et al. 1999, BMJ — SCOFF. https://doi.org/10.1136/bmj.319.7223.1467
63. Kutz AM et al. 2020, J Gen Intern Med. https://doi.org/10.1007/s11606-019-05478-6
64. Simpson CC, Mazzeo SE 2017, Eat Behav. https://doi.org/10.1016/j.eatbeh.2017.02.002
65. Jospe MR et al. 2018, Obes Sci Pract. https://doi.org/10.1002/osp4.168
66. ADA Professional Practice Committee 2026, Diabetes Care — Standards of Care §5. https://doi.org/10.2337/dc26-S005
67. Dewey KG 1998, J Nutr. https://doi.org/10.1093/jn/128.2.386S
68. ACOG Committee Opinion 548 (tái xác nhận 2026). https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2013/01/weight-gain-during-pregnancy
69. KDIGO 2024 CKD guideline, Kidney Int. https://doi.org/10.1016/j.kint.2023.10.018
70. Semnani-Azad Z et al. 2025, BMJ. https://doi.org/10.1136/bmj-2024-082007
71. Liu D et al. 2022, N Engl J Med. https://doi.org/10.1056/NEJMoa2114833
72. Byrne NM et al. 2018, Int J Obes — MATADOR. https://doi.org/10.1038/ijo.2017.206
73. Peos JJ et al. 2021, Med Sci Sports Exerc — ICECAP. https://doi.org/10.1249/MSS.0000000000002636
74. Campbell BI et al. 2020, J Funct Morphol Kinesiol. https://doi.org/10.3390/jfmk5010019
75. Peos JJ et al. 2020, J Funct Morphol Kinesiol (bình luận/phân tích lại). https://doi.org/10.3390/jfmk5040085
76. Morton RW et al. 2018, Br J Sports Med. https://doi.org/10.1136/bjsports-2017-097608
77. Nunes EA et al. 2022, J Cachexia Sarcopenia Muscle. https://doi.org/10.1002/jcsm.12922
78. Jäger R et al. 2017, J Int Soc Sports Nutr — ISSN position stand: protein and exercise. https://doi.org/10.1186/s12970-017-0177-8
79. Helms ER et al. 2014, Int J Sport Nutr Exerc Metab. https://doi.org/10.1123/ijsnem.2013-0054
80. Longland TM et al. 2016, Am J Clin Nutr. https://doi.org/10.3945/ajcn.115.119339
81. Dietary Guidelines for Americans 2025–2030. https://cdn.realfood.gov/DGA.pdf
82. Schoenfeld BJ, Aragon AA 2018, J Int Soc Sports Nutr. https://doi.org/10.1186/s12970-018-0215-1
83. Trommelen J et al. 2023, Cell Rep Med. https://doi.org/10.1016/j.xcrm.2023.101324
84. Han F et al. 2019, Br J Nutr. https://doi.org/10.1017/S0007114518003033
85. Devries MC et al. 2018, J Nutr. https://doi.org/10.1093/jn/nxy197
86. Viện Dinh dưỡng 2026 — Những điểm cập nhật về nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam. https://viendinhduong.vn/vi/proper-nutrition-and-health/nguoi-truong-thanh-19-59-tuoi/nhung-diem-cap-nhat-ve-nhu-cau-dinh-duong-khuyen-nghi-cho-nguoi-viet-nam-6a70094d06fb0c475f0ac123
87. Viện Dinh dưỡng 2025 — Tháp dinh dưỡng cho người trưởng thành. https://viendinhduong.vn/storage/app/uploads/public/2025/07/14/2025_vdd_thap_dinh_duong_cho_nguoi_truong_thanh.pdf
88. Thomas DT et al. 2016, Med Sci Sports Exerc — ACSM/AND/DC Nutrition and Athletic Performance. https://doi.org/10.1249/MSS.0000000000000852
89. Amawi A et al. 2023, Front Nutr. https://doi.org/10.3389/fnut.2023.1331854
90. Mullins et al. 2021, Nutrients — mục tiêu chất xơ 14 g/1,000 kcal. https://doi.org/10.3390/nu13020519
91. FAO 2003 — Food energy: methods of analysis and conversion factors. https://www.fao.org/4/y5022e/y5022e04.htm
92. WHO Europe 2023 — No level of alcohol consumption is safe. https://www.who.int/europe/news/item/04-01-2023-no-level-of-alcohol-consumption-is-safe-for-our-health
93. Viện Dinh dưỡng 2026-10-23 — Sáng phở, trưa cơm rang, chiều trà sữa khiến cơ thể quá tải đường, muối. https://viendinhduong.vn/vi/article/tin-tuc/sang-pho-trua-com-rang-chieu-tra-sua-khien-co-the-qua-tai-duong-muoi-6adacce2781b1fb85d062af3
94. Viện Dinh dưỡng — Tra cứu giá trị dinh dưỡng món ăn. https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an
95. Aguilera Moreno F 2026, arXiv — Mixed Integer Goal Programming for Personalized Meal Optimization. https://arxiv.org/abs/2605.13849
96. lovasoa/highs-js (MIT). https://github.com/lovasoa/highs-js
97. IanManske/YALPS (MIT). https://github.com/IanManske/YALPS
98. Maillot M et al. 2010, Am J Clin Nutr. https://doi.org/10.3945/ajcn.2009.28426
99. Gie SM et al. 2023, Ann N Y Acad Sci. https://doi.org/10.1111/nyas.15036
100. Department of the Army 2026 — Army Directive 2026-13 (Army Body Composition Program and Standards). https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN47030-ARMY_DIR_2026-13-000-WEB-1.pdf
101. McClung HL et al. 2025, Int J Obes. https://doi.org/10.1038/s41366-024-01701-5
102. Taylor KM et al. 2024, Obes Sci Pract. https://doi.org/10.1002/osp4.747
103. Potter AW, Friedl KE 2025, Mil Med. https://doi.org/10.1093/milmed/usae554
104. Florez et al. 2024, Br J Nutr. https://doi.org/10.1017/S0007114524002216
105. Ho-Pham LT et al. 2015, PLoS One. https://doi.org/10.1371/journal.pone.0127198
106. Woolcott OO, Bergman RN 2018, Sci Rep — Relative fat mass. https://doi.org/10.1038/s41598-018-29362-1
107. Woolcott OO, Bergman RN 2020, Int J Obes — RFM và tử vong. https://doi.org/10.1038/s41366-019-0516-8
108. Paek JK et al. 2019, Endocr J. https://doi.org/10.1507/endocrj.EJ19-0064
109. Lee G et al. 2021, Nutr Res Pract. https://doi.org/10.4162/nrp.2021.15.1.95
110. Palumbo AM et al. 2025, Obes Rev. https://doi.org/10.1111/obr.13894
111. Potter AW et al. 2022, Front Physiol. https://doi.org/10.3389/fphys.2022.868627
112. Foulis SA et al. 2023, Front Physiol. https://doi.org/10.3389/fphys.2023.1183836
113. Siedler MR et al. 2023, Br J Nutr. https://doi.org/10.1017/S0007114522003749
114. Nana A et al. 2022, Obes Res Clin Pract. https://doi.org/10.1016/j.orcp.2021.12.006
115. Clin Nutr ESPEN 2026 — ba app thành phần cơ thể từ ảnh 2D so với DXA. https://doi.org/10.1016/j.clnesp.2026.103391
116. PLOS Digit Health 2026 — app thị giác máy tính ước %BF. https://doi.org/10.1371/journal.pdig.0000983
117. Mil Med 2026 — theo dõi thay đổi thành phần cơ thể 12 tuần. https://doi.org/10.1093/milmed/usag107
118. J Funct Morphol Kinesiol 2026 — tổng quan hệ thống BIA so với mô hình 4 ngăn. https://doi.org/10.3390/jfmk11010065
119. Tang HK et al. 2026, J Clin Densitom. https://doi.org/10.1016/j.jocd.2026.101713
120. Schoeller DA et al. 2005, Am J Clin Nutr. https://doi.org/10.1093/ajcn/81.5.1018
121. CDC NHANES 2017–2018 — DXX_J documentation. https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXX_J.htm
122. Ramirez et al. 2026, Int J Obes — so sánh ba máy DXA. https://doi.org/10.1038/s41366-026-02148-6
123. WHO Expert Consultation 2004, Lancet. https://doi.org/10.1016/S0140-6736(03)15268-3
124. Tran et al. 2026, J ASEAN Fed Endocr Soc (trích QĐ 2892/QĐ-BYT). https://doi.org/10.15605/jafes.041.02.5583
125. Sattar et al. 2026, J Endocrinol Invest (khung WHtR của NICE). https://doi.org/10.1007/s40618-026-02883-7
126. Dang AK et al. 2022, Nutrients. https://doi.org/10.3390/nu14194024
127. Potter AW et al. 2026, Eur J Clin Nutr. https://doi.org/10.1038/s41430-026-01798-z
128. Potter AW et al. 2025, J Clin Endocrinol Metab. https://doi.org/10.1210/clinem/dgae341
129. Rubino F et al. 2025, Lancet Diabetes Endocrinol. https://doi.org/10.1016/S2213-8587(24)00316-4
130. Kouri EM et al. 1995, Clin J Sport Med. https://doi.org/10.1097/00042752-199510000-00003
131. Deurenberg P et al. 1991, Br J Nutr. https://doi.org/10.1079/bjn19910073
132. Deurenberg P et al. 2002, Obes Rev. https://doi.org/10.1046/j.1467-789x.2002.00065.x
133. Ho-Pham LT et al. 2010, Obesity. https://doi.org/10.1038/oby.2010.19
134. Department of the Army — AR 600-9 (2019). https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN43120-AR_600-9-001-WEB-3.pdf
135. Currier BS et al. 2026, Med Sci Sports Exerc — ACSM Position Stand. https://doi.org/10.1249/MSS.0000000000003897
136. ACSM 2009, Med Sci Sports Exerc — Progression models in resistance training. https://doi.org/10.1249/MSS.0b013e3181915670
137. Bull FC et al. 2020, Br J Sports Med — WHO 2020 guidelines. https://doi.org/10.1136/bjsports-2020-102955
138. Pelland JC et al. 2026, Sports Med. https://doi.org/10.1007/s40279-025-02344-w
139. Pelland JC et al. — preprint SportRxiv 460. https://sportrxiv.org/index.php/server/preprint/view/460
140. Remmert JF et al. 2025, SportRxiv — volume mỗi buổi. https://doi.org/10.51224/srxiv.537
141. Remmert JF et al. 2026, SportRxiv — tự điều chỉnh volume set. https://doi.org/10.51224/sportrxiv.1108
142. Baz-Valle E et al. 2022, J Hum Kinet. https://doi.org/10.2478/hukin-2022-0017
143. Scarpelli MC et al. 2022, J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000003558
144. Räntilä A, Ahtiainen JP 2026, J Sci Sport Exerc. https://doi.org/10.1007/s42978-026-00387-7
145. Schoenfeld BJ et al. 2019, Med Sci Sports Exerc — volume. https://doi.org/10.1249/MSS.0000000000001764
146. Iversen VM et al. 2021, Sports Med. https://doi.org/10.1007/s40279-021-01490-1
147. Enes A et al. 2024, Med Sci Sports Exerc. https://doi.org/10.1249/MSS.0000000000003317
148. Schoenfeld BJ et al. 2016, Sports Med — tần suất. https://doi.org/10.1007/s40279-016-0543-8
149. Schoenfeld BJ et al. 2019, J Sports Sci — tần suất. https://doi.org/10.1080/02640414.2018.1555906
150. Grgic J et al. 2018, Sports Med. https://doi.org/10.1007/s40279-018-0872-x
151. Robinson ZP et al. 2024, Sports Med. https://doi.org/10.1007/s40279-024-02069-2
152. Refalo MC et al. 2023, Sports Med. https://doi.org/10.1007/s40279-022-01784-y
153. Grgic J et al. 2022, J Sport Health Sci. https://doi.org/10.1016/j.jshs.2021.01.007
154. Refalo MC et al. 2024, J Sports Sci. https://doi.org/10.1080/02640414.2024.2321021
155. Vasconcelos T et al. 2026, J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000005494
156. Morán-Navarro R et al. 2017, Eur J Appl Physiol. https://doi.org/10.1007/s00421-017-3725-7
157. Halperin I et al. 2022, Sports Med. https://doi.org/10.1007/s40279-021-01559-x
158. Refalo MC et al. 2024, J Strength Cond Res — độ chính xác RIR khi bench. https://doi.org/10.1519/JSC.0000000000004653
159. Zourdos MC et al. 2016, J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000001049
160. Schoenfeld BJ et al. 2017, J Strength Cond Res — tải thấp và tải cao. https://doi.org/10.1519/JSC.0000000000002200
161. Lopez P et al. 2021, Med Sci Sports Exerc. https://doi.org/10.1249/MSS.0000000000002585
162. Currier BS et al. 2023, Br J Sports Med. https://doi.org/10.1136/bjsports-2023-106807
163. Lasevicius T et al. 2018, Eur J Sport Sci. https://doi.org/10.1080/17461391.2018.1450898
164. Nuzzo JL et al. 2024, Sports Med. https://doi.org/10.1007/s40279-023-01937-7
165. Singer A et al. 2024, Front Sports Act Living. https://doi.org/10.3389/fspor.2024.1429789
166. Schoenfeld BJ et al. 2016, J Strength Cond Res — thời gian nghỉ. https://doi.org/10.1519/JSC.0000000000001272
167. Helms ER et al. 2018, Front Physiol. https://doi.org/10.3389/fphys.2018.00247
168. Graham T, Cleather DJ 2021, J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000003164
169. Hickmott LM et al. 2022, Sports Med Open. https://doi.org/10.1186/s40798-021-00404-9
170. Plotkin D et al. 2022, PeerJ. https://doi.org/10.7717/peerj.14142
171. Reynolds JM et al. 2006, J Strength Cond Res. https://doi.org/10.1519/R-15304.1
172. LeSuer DA et al. 1997, J Strength Cond Res. https://doi.org/10.1519/00124278-199711000-00001
173. astashov/liftosaur (AGPL-3.0). https://github.com/astashov/liftosaur
174. RP Strength Help Center — Hypertrophy App Progressions (nhà cung cấp). https://help.rpstrength.com/hc/en-us/articles/43864744488599-Hypertrophy-App-Progressions
175. Bell L et al. 2023, Sports Med Open — Delphi về deload. https://doi.org/10.1186/s40798-023-00633-0
176. Rogerson D et al. 2024, Sports Med Open. https://doi.org/10.1186/s40798-024-00691-y
177. Coleman M et al. 2024, PeerJ. https://doi.org/10.7717/peerj.16777
178. Pancar Z et al. 2026, Sci Rep. https://doi.org/10.1038/s41598-026-40612-5
179. Bosquet L et al. 2013, Scand J Med Sci Sports. https://doi.org/10.1111/sms.12047
180. Moesgaard L et al. 2022, Sports Med. https://doi.org/10.1007/s40279-021-01636-1
181. Maeo S et al. 2021, Med Sci Sports Exerc. https://doi.org/10.1249/MSS.0000000000002523
182. Maeo S et al. 2023, Eur J Sport Sci. https://doi.org/10.1080/17461391.2022.2100279
183. Kassiano W et al. 2023, J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000004460
184. Wolf M et al. 2023, Int J Strength Cond. https://doi.org/10.47206/ijsc.v3i1.182
185. Varovic D et al. 2025, Int J Sports Med. https://doi.org/10.1055/a-2615-4935
186. Kassiano W et al. 2022, J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000004258
187. Haugen ME et al. 2023, BMC Sports Sci Med Rehabil. https://doi.org/10.1186/s13102-023-00713-4
188. Kassiano W et al. 2025, Sports Med. https://doi.org/10.1007/s40279-024-02169-z
189. Lopes JSS et al. 2019, SAGE Open Med. https://doi.org/10.1177/2050312119831116
190. wger-project/wger. https://github.com/wger-project/wger
191. yuhonas/free-exercise-db. https://github.com/yuhonas/free-exercise-db
192. Riebe D et al. 2015, Med Sci Sports Exerc. https://doi.org/10.1249/MSS.0000000000000664
193. Whitfield GP et al. 2017, Med Sci Sports Exerc. https://pmc.ncbi.nlm.nih.gov/articles/PMC7059860/
194. ePARmed-X+ / PAR-Q+ — Terms and Conditions. https://eparmedx.com/about/terms-and-conditions/
195. Silbernagel KG et al. 2007, Am J Sports Med. https://doi.org/10.1177/0363546506298279
196. Smith BE et al. 2017, Br J Sports Med. https://doi.org/10.1136/bjsports-2016-097383
197. Keogh JW, Winwood PW 2017, Sports Med. https://doi.org/10.1007/s40279-016-0575-0
198. Renner A et al. 2024, PLoS One. https://doi.org/10.1371/journal.pone.0313919
199. Trowell D et al. 2024, PeerJ. https://doi.org/10.7717/peerj.17789
200. Wannouch et al. 2025, PLoS One — tổng quan hệ thống thiết bị đo tốc độ thanh tạ. https://pubmed.ncbi.nlm.nih.gov/40920738/
201. Fitbod Help — How does Fitbod adapt as I get stronger (nhà cung cấp). https://help.fitbod.me/hc/en-us/articles/43492523917207-How-does-Fitbod-adapt-as-I-get-stronger
202. Conti F et al. 2026, Front Sports Act Living. https://doi.org/10.3389/fspor.2026.1855668
203. Tanaka H et al. 2001, J Am Coll Cardiol. https://doi.org/10.1016/s0735-1097(00)01054-8
204. Gellish RL et al. 2007, Med Sci Sports Exerc. https://doi.org/10.1097/mss.0b013e31803349c6
205. Nes BM et al. 2013, Scand J Med Sci Sports. https://doi.org/10.1111/j.1600-0838.2012.01445.x
206. Shookster D et al. 2020, Int J Exerc Sci. https://doi.org/10.70252/XFSJ6815
207. Garber CE et al. 2011, Med Sci Sports Exerc — ACSM Position Stand. https://doi.org/10.1249/MSS.0b013e318213fefb
208. Iannetta D et al. 2020, Med Sci Sports Exerc. https://doi.org/10.1249/MSS.0000000000002147
209. Meixner B et al. 2025, Transl Sports Med. https://doi.org/10.1155/tsm2/2008291
210. Reed JL, Pipe AL 2014, Curr Opin Cardiol — talk test. https://doi.org/10.1097/hco.0000000000000097
211. Rogers B et al. 2021, Front Physiol — DFA-α1. https://doi.org/10.3389/fphys.2020.596567
212. Storoschuk KL et al. 2025, Sports Med. https://doi.org/10.1007/s40279-025-02261-y
213. Silva Oliveira P et al. 2024, Sports Med. https://doi.org/10.1007/s40279-024-02034-z
214. Rosenblat MA et al. 2025, Sports Med. https://doi.org/10.1007/s40279-024-02149-3
215. Helgerud J et al. 2007, Med Sci Sports Exerc. https://doi.org/10.1249/mss.0b013e3180304570
216. Wen D et al. 2019, J Sci Med Sport. https://doi.org/10.1016/j.jsams.2019.01.013
217. Foster C et al. 2001, J Strength Cond Res. https://pubmed.ncbi.nlm.nih.gov/11708692/
218. Haddad M et al. 2017, Front Neurosci. https://doi.org/10.3389/fnins.2017.00612
219. Falk Neto JH et al. 2020, Front Physiol. https://doi.org/10.3389/fphys.2020.00919
220. Foster C 1998, Med Sci Sports Exerc. https://doi.org/10.1097/00005768-199807000-00023
221. Impellizzeri FM et al. 2020, Int J Sports Physiol Perform. https://doi.org/10.1123/ijspp.2019-0864
222. Lolli L et al. 2019, Br J Sports Med. https://doi.org/10.1136/bjsports-2017-098110
223. Impellizzeri FM et al. 2021, Sports Med. https://doi.org/10.1007/s40279-020-01378-6
224. Ding et al. 2026, Front Public Health — meta-analysis ACWR và chấn thương. https://pubmed.ncbi.nlm.nih.gov/42662491/
225. Schuster Brandt Frandsen J et al. 2025, Br J Sports Med. https://doi.org/10.1136/bjsports-2024-109380
226. Nielsen RØ et al. 2014, J Orthop Sports Phys Ther. https://doi.org/10.2519/jospt.2014.5164
227. Buist I et al. 2008, Am J Sports Med. https://doi.org/10.1177/0363546507307505
228. Hellard P et al. 2006, J Sports Sci. https://doi.org/10.1080/02640410500244697
229. Vermeire K et al. 2022, Int J Sports Physiol Perform. https://doi.org/10.1123/ijspp.2021-0494
230. TrainingPeaks Help — Fitness (CTL). https://help.trainingpeaks.com/hc/en-us/articles/204071884-Fitness-CTL
231. Apple Support — Track your Training Load (watchOS). https://support.apple.com/guide/watch/track-your-training-load-apde4c07a6cf/watchos
232. Schumann M et al. 2022, Sports Med. https://doi.org/10.1007/s40279-021-01587-7
233. Huiberts RO et al. 2024, Sports Med. https://doi.org/10.1007/s40279-023-01943-9
234. Eddens L et al. 2018, Sports Med. https://doi.org/10.1007/s40279-017-0784-1
235. Kodama S et al. 2009, JAMA. https://doi.org/10.1001/jama.2009.681
236. Lang JJ et al. 2024, Br J Sports Med. https://doi.org/10.1136/bjsports-2023-107849
237. Lambe R et al. 2025, PLoS One — độ chính xác VO2max của Apple Watch. https://doi.org/10.1371/journal.pone.0323741
238. Lambe R et al. 2026, Mayo Clin Proc Digit Health — Apple Watch Series 10. https://doi.org/10.1016/j.mcpdig.2026.100357
239. Apple 2021 — Using Apple Watch to Estimate Cardio Fitness with VO2 max (white paper, nhà cung cấp). https://www.apple.com/healthcare/docs/site/Using_Apple_Watch_to_Estimate_Cardio_Fitness_with_VO2_max.pdf
240. Kline GM et al. 1987, Med Sci Sports Exerc. https://doi.org/10.1249/00005768-198706000-00012
241. Cooper KH 1968 — test chạy 12 phút (tư liệu nghiên cứu không kèm URL/DOI; công thức lấy từ bảng thuật toán của tư liệu).
242. Kaminsky LA et al. 2022, Mayo Clin Proc — chuẩn FRIEND. https://doi.org/10.1016/j.mayocp.2021.08.020
243. Vickers AJ, Vertosick EA 2016, BMC Sports Sci Med Rehabil. https://doi.org/10.1186/s13102-016-0052-y
244. Jones AM, Doust JH 1996, J Sports Sci. https://doi.org/10.1080/02640419608727717
245. Paluch AE et al. 2022, Lancet Public Health. https://doi.org/10.1016/S2468-2667(21)00302-9
246. Ding D et al. 2025, Lancet Public Health. https://doi.org/10.1016/S2468-2667(25)00164-1
247. Tudor-Locke C et al. 2019, Int J Behav Nutr Phys Act — CADENCE-Adults. https://doi.org/10.1186/s12966-019-0769-6
248. Montalvo S et al. 2023, J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000004482
249. Gilgen-Ammann R et al. 2020, JMIR mHealth uHealth. https://doi.org/10.2196/17118
250. Apple Developer — heartRateVariabilitySDNN. https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/heartratevariabilitysdnn
251. Apple Developer — heartRateVariabilityRMSSD. https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/heartratevariabilityrmssd
252. Apple Developer — HKHeartbeatSeriesSample. https://developer.apple.com/documentation/healthkit/hkheartbeatseriessample
253. O'Grady B et al. 2024, Sensors. https://doi.org/10.3390/s24196220
254. Bonneval et al. 2025, Sensors — Apple Watch Series 6 so với ECG. https://doi.org/10.3390/s25082380
255. Apple Newsroom 2026-09-09 — Apple advances health and fitness capabilities. https://www.apple.com/newsroom/2026/09/apple-advances-health-and-fitness-capabilities-using-apple-intelligence/
256. Apple Support — Vitals app. https://support.apple.com/en-us/120142
257. Apple Support — Sleep Score. https://support.apple.com/en-us/108906
258. Plews DJ et al. 2014, Int J Sports Physiol Perform. https://doi.org/10.1123/ijspp.2013-0455
259. Buchheit M 2014, Front Physiol. https://doi.org/10.3389/fphys.2014.00073
260. Manresa-Rocamora A et al. 2021, Int J Environ Res Public Health. https://doi.org/10.3390/ijerph181910299
261. Kiviniemi AM et al. 2007, Eur J Appl Physiol. https://doi.org/10.1007/s00421-007-0552-2
262. Vesterinen V et al. 2016, Med Sci Sports Exerc. https://doi.org/10.1249/MSS.0000000000000910
263. Javaloyes A et al. 2019, Int J Sports Physiol Perform. https://doi.org/10.1123/ijspp.2018-0122
264. Ranieri et al. 2025, Med Sci Sports Exerc — tập theo HRV so với theo pace thi đấu. https://doi.org/10.1249/MSS.0000000000003671
265. Düking P et al. 2021, J Sci Med Sport. https://doi.org/10.1016/j.jsams.2021.04.012
266. Doherty C et al. 2025, Transl Exerc Biomed. https://doi.org/10.1515/teb-2025-0001
267. Dial MB et al. 2025, Physiol Rep. https://doi.org/10.14814/phy2.70527
268. Watson NF et al. 2015, Sleep — AASM/SRS consensus. https://doi.org/10.5665/sleep.4716
269. Lamon S et al. 2021, Physiol Rep. https://doi.org/10.14814/phy2.14660
270. Craven J et al. 2022, Sports Med. https://doi.org/10.1007/s40279-022-01706-y
271. Windred DP et al. 2024, Sleep. https://doi.org/10.1093/sleep/zsad253
272. Robbins R et al. 2024, Sensors. https://doi.org/10.3390/s24206532
273. Plews DJ et al. 2017, Int J Sports Physiol Perform. https://doi.org/10.1123/ijspp.2016-0668
274. WebKit Bugzilla 243075 — torch constraint trên iOS. https://bugs.webkit.org/show_bug.cgi?id=243075
275. sontakey/ppg-js (MIT). https://github.com/sontakey/ppg-js
276. Liljegren JC et al. 2008, J Occup Environ Hyg. https://doi.org/10.1080/15459620802310770
277. ecmwf/thermofeel (Apache-2.0). https://github.com/ecmwf/thermofeel
278. Bureau of Meteorology (Úc) — Thermal comfort/thermal stress. https://www.bom.gov.au/info/thermal_stress/
279. Visual Crossing — Weather data documentation. https://www.visualcrossing.com/resources/documentation/weather-data/weather-data-documentation/
280. Xweather — Conditions endpoint. https://www.xweather.com/docs/weather-api/endpoints/conditions
281. QINQINKONG/PyWBGT (CC BY-NC-SA 4.0). https://github.com/QINQINKONG/PyWBGT
282. Armstrong LE et al. 2007, Med Sci Sports Exerc — ACSM: Exertional heat illness. https://doi.org/10.1249/mss.0b013e31802fa199
283. Racinais S et al. 2015, Sports Med. https://doi.org/10.1007/s40279-015-0343-6
284. Ely MR et al. 2007, Med Sci Sports Exerc. https://doi.org/10.1249/mss.0b013e31802d3aba
285. Open-Meteo Archive API — truy vấn Đà Nẵng 01/05–31/08/2025. https://archive-api.open-meteo.com/v1/archive?latitude=16.05&longitude=108.21&start_date=2025-05-01&end_date=2025-08-31&hourly=temperature_2m,relative_humidity_2m,wet_bulb_temperature_2m,shortwave_radiation,wind_speed_10m&timezone=Asia%2FBangkok
286. Open-Meteo Air Quality API — truy vấn hiện tại Đà Nẵng. https://air-quality-api.open-meteo.com/v1/air-quality?latitude=16.05&longitude=108.21&current=us_aqi,pm2_5
287. US EPA 2026 — Technical Assistance Document for the Reporting of Daily Air Quality. https://document.airnow.gov/technical-assistance-document-for-the-reporting-of-daily-air-quailty.pdf
288. Tổng cục Môi trường 2019 — QĐ 1459/QĐ-TCMT về chỉ số chất lượng không khí Việt Nam (VN_AQI). https://cem.gov.vn/storage/news_file_attach/QD%201459%20TCMT%20ngay%2012.11.2019%20AQI.pdf
289. WHO 2021 — Global Air Quality Guidelines. https://iris.who.int/bitstreams/b729bbc4-7032-4799-898e-d112faa16f22/download
290. Tainio M et al. 2016, Prev Med. https://doi.org/10.1016/j.ypmed.2016.02.002
291. US EPA — UV Index Scale. https://www.epa.gov/sunsafety/uv-index-scale-0
292. Sawka MN et al. 2007, Med Sci Sports Exerc — ACSM: Exercise and fluid replacement. https://doi.org/10.1249/mss.0b013e31802ca597
293. McDermott BP et al. 2017, J Athl Train — NATA: Fluid replacement. https://doi.org/10.4085/1062-6050-52.9.02
294. Open-Meteo — Terms. https://open-meteo.com/en/terms
295. Open-Meteo — Pricing. https://open-meteo.com/en/pricing
296. Open-Meteo — Air Quality API documentation. https://open-meteo.com/en/docs/air-quality-api
297. OpenWeather — Pricing. https://openweathermap.org/price
298. OpenWeather — FAQ. https://openweathermap.org/faq
299. WAQI/aqicn — API Terms of Service. https://aqicn.org/api/tos/
300. Home Assistant — AirVisual (IQAir) integration. https://www.home-assistant.io/integrations/airvisual/
