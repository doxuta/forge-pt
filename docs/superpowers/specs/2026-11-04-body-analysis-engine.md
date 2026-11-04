# Forge — Phụ lục: phân tích cơ thể và nhóm cơ ưu tiên do engine cưỡng chế

- Ngày: 2026-11-04
- Trạng thái: đặc tả để làm, chia 3 đợt (§16).
- Bổ sung cho: `2026-10-28-forge-design.md` ("spec") và `2026-10-29-forge-food-log-and-fitness-ui.md` ("phụ lục 10-29"). Chỗ nào phụ lục này nói khác thì phụ lục này thắng; chỗ nào không nhắc thì giữ nguyên.
- Quy ước như spec:
  - **[Chủ dự án]**: điều chủ dự án đã quyết.
  - **[Claude]**: lựa chọn của Claude, đổi được.
  - **[Cần chủ dự án]**: chỗ chờ chủ dự án quyết (§17.4).
- Mức bằng chứng:
  - **mạnh**: meta-analysis lớn hoặc đồng thuận chuyên môn lớn.
  - **vừa**: RCT nhỏ, nghiên cứu quan sát lớn, hoặc tài liệu của hãng.
  - **yếu**: bài tổng quan tường thuật, mẫu nhỏ.
  - **heuristic**: Forge tự đặt; trong `evidence.ts` là nguồn `forge(...)`.
  - ✔ là mục nghiên cứu ngày 2026-11-04 đã kiểm chứng; ⚠ là mục chưa kiểm chứng, chỉ được dùng như heuristic.
- Nguồn của phụ lục này:
  - nghiên cứu 4 nhánh: khung xương và tiềm năng, thành phần cơ thể, ăn và ngủ, tập luyện;
  - đề xuất kiến trúc cùng ngày;
  - mọi con số của chủ dự án được tính lại bằng script trong phiên này. Chỗ nào số tính lại khác văn bản nghiên cứu thì theo số tính lại (ví dụ cẳng tay tối đa 31,4 cm, không phải 31,5).
- Mã được nhắc theo tên hàm, không theo số dòng: `builder.ts`, `assemble.ts`, `inbody.ts` đang được agent khác sửa.

---

## 0. Lời chủ dự án, thẩm quyền, và "đảm bảo tăng cơ" nghĩa là gì

**Chủ dự án, 2026-11-04, nguyên văn:** "nó cũng phải liên kết luôn với phần nhập số đo 10 vòng có sẵn nữa, ăn uống ngủ hàng ngày đã có hết rồi. việc phân tích phải thật xịn, đầy đủ và chính xác nhé ví dụ ngực tay cổ tay nhỏ blabla rồi như thế bài tập phải tối ưu và đảm bảo tăng cơ. engine chặt chẽ vào."

Hiểu là:
1. Phân tích cơ thể phải dùng chung mọi nguồn đang có:
   - phiếu InBody;
   - 11 vòng đo bằng thước dây (`girth.ts`, `routes/body.ts`);
   - cân nặng, nhật ký ăn, giờ ngủ, số bước;
   - nhật ký tập.
2. Phân tích phải đủ và đúng. Ví dụ "cổ tay nhỏ nên khung xương nhỏ; so với khung đó, ngực và bắp tay còn nhỏ", kèm mức chắc chắn của từng câu.
3. Từ phân tích, giáo án phải đổi theo, và **engine** phải cưỡng chế việc đổi đó. Một dòng khuyên trên màn hình là chưa đủ.

**Thẩm quyền** (spec §22): câu nguyên văn của chủ dự án > brief > spec > nghiên cứu.

**Vấn đề:** chủ dự án nói "đảm bảo tăng cơ", nhưng nghiên cứu không cho phép hứa kết quả. Với cùng 12 tuần tập tay trước, tiết diện cơ của từng người đổi từ −2 % tới +59 % (Hubal 2005, n = 585, vừa ✔).

**Giải pháp [Claude] ([Cần chủ dự án] xác nhận, §17.4):** hiểu "đảm bảo" là đảm bảo **quy trình**. Engine bảo đảm ba việc:
1. **Cưỡng chế mọi đầu vào Forge kiểm soát được:**
   - số hiệp mỗi tuần cho nhóm ưu tiên, tần suất, tăng tạ dần (đã có);
   - giữ phần tập ưu tiên khi cắt buổi cho vừa giờ;
   - điều chỉnh calo theo cân mỗi tuần (check-in đã có).
2. **Kiểm tra kết quả** sau 8–12 tuần, bằng thước dây, sức nâng và InBody.
3. **Chạy thang leo thang** (§8) khi kết quả chưa thấy, theo đúng thứ tự: ăn dư → đạm → ngủ → đi tập đều → thêm hiệp → đổi bài.

Không câu chữ nào trên màn hình hứa số kg cơ.

**Phán quyết đã có [Chủ dự án], 2026-11-04** (ghi trong `inbody.ts`, hàm `trendOf`): mỡ tăng mà vẫn trong khoảng khỏe mạnh thì không phải là vấn đề. Phụ lục này giữ nguyên phán quyết đó: mỡ của chủ dự án tăng 1,5 kg nhưng vẫn thấp, nên chỉ được nhắc như một phần của thay đổi, không bị báo động.

---

## 1. Tóm tắt

### 1.1 Làm gì

- **`packages/engine/src/frame.ts` (mới):** các công thức thuần.
  - Khung xương: Grant 1980, có bảng MedlinePlus kiểm chéo.
  - Mức tối đa của vòng đo và khối nạc theo Casey Butt.
  - Ước tính cổ chân từ số liệu ANSUR II.
  - Độ lệch chuẩn hóa giữa các vòng.
- **`packages/engine/src/analysis.ts` (mới):** hàm `analyzeBody`. Nó gộp InBody, 11 vòng, cân, ăn, ngủ, bước và nhật ký tập, rồi trả về:
  - các "phát hiện" có lời Việt/Anh, mức chắc chắn và dữ liệu gốc;
  - lý do chưa lên cơ, xếp theo tầm quan trọng;
  - danh sách việc cần đo thêm.
- **`packages/engine/src/focus.ts` (mới):**
  - `lagSignals`: tín hiệu "nhóm cơ đang kém" từ thước dây và InBody.
  - `chooseFocus` / `replayFocus`: Forge tự chọn tối đa 3 nhóm, có vùng trễ để không đổi qua đổi lại.
  - `focusDose`: liều tuần đầu +2 hiệp, sau đó đủ.
  - `allocateFocus`: xếp hiệp thêm vào phần thời gian còn trống của từng buổi.
- **`buildSession`:**
  - thêm bài `${slot}:focus:${muscle}` sau bước cắt giờ;
  - không bao giờ bớt hiệp của nhóm khác;
  - buổi ngắn giữ bài tay, chân… của nhóm ưu tiên.
- **Chủ dự án tự chọn nhóm ưu tiên:** cột `profiles.focus_muscles`, `profiles.focus_since` (migration nhỏ, §13).
- **API:** `GET /api/body/analysis` và `PUT /api/body/focus` (file mới `routes/analysis.ts`). `/sessions/next` và `/week` tự có bài ưu tiên. `progressView` có thêm phần tóm tắt cho Tiến độ và cho trợ lý.
- **Web:** trang mới **"Phân tích cơ thể"** (`/phan-tich`). Có lối vào từ Tiến độ, InBody, Số đo và Tuần.
- **9 thẻ "Vì sao?" mới** (§9).

### 1.2 Chỗ nghiên cứu và kiến trúc khác nhau, và quyết định

| # | Chủ đề | Nghiên cứu nói | Kiến trúc nói | Quyết định [Claude] |
|---|---|---|---|---|
| 1 | InBody một mình có thêm hiệp không | Không (training-17 ✔, composition-5d ✔): chỉ được "gắn cờ", cần thước dây xác nhận hoặc chủ dự án chọn | Có: chênh tay–chân ≥ 8 điểm cho 2 điểm, đủ để vào ưu tiên | Theo nghiên cứu. InBody tối đa 1 điểm; vào ưu tiên cần ≥ 2 điểm |
| 2 | Lần đo InBody buổi tối | Chưa chuẩn hóa: nước dồn xuống chân, chân đọc cao, tay đọc thấp (4c ✔) | Không xét | Tín hiệu tay–chân từ lần đo sau 10:00 ghi là "có thể" (độ chắc thấp) |
| 3 | Thước dây so với khung | Có trừ chênh lệch "bình thường" của dân số (ANSUR, 5a); cần ≥ 3 vòng; khi chỉ có tay và ngực thì so riêng hai vòng (5b) | Chỉ so với trung vị vòng của chính người đó, tối đa 1 điểm | Theo nghiên cứu: rõ = 2 điểm, có thể = 1 điểm. Ngực và bắp chân chỉ được xét khi **đã đo** cổ chân (2e ✔) |
| 4 | Lưu trạng thái ưu tiên | — | Không migration, đọc lại từ lý do trong plan đã lưu | Chế độ tự động: tính lại từng thứ Hai từ dữ liệu, không cần lưu (`replayFocus`). Chủ dự án tự chọn: cần lưu, nên thêm 2 cột vào `profiles` |
| 5 | Trần hiệp/tuần cho nhóm ưu tiên | 20 (người mới, trung cấp), 25 (lâu năm) | 25 | 20 / 20 / 25 |
| 6 | Liều | `clamp(B + 4, 14, 20)` | Tuần đầu +2, sau đó +4 | Cả hai: mục tiêu `clamp(B + 4, 14, trần)`; tuần đầu chỉ +2 (mỗi bước ≤ 30 %, research 3) |
| 7 | Thứ tự cắt khi quá giờ | Giữ phần ưu tiên, cắt phần không ưu tiên trước (topic 7) | Cắt bài ưu tiên trước để phần nền không mất hiệp | Buổi đủ giờ: bài ưu tiên chỉ chen vào phút trống, sau bước cắt giờ, nên phần nền không đổi. Buổi ngắn (người dùng xin ít phút hơn hồ sơ): bỏ bài thêm, nhưng bài bổ trợ có sẵn của nhóm ưu tiên chỉ bị rút còn 1 hiệp, không bị bỏ |
| 8 | Chọn buổi để xếp hiệp | Theo lợi ích biên √V (⚠) | Theo phút dư | Buổi có ít hiệp của nhóm đó nhất trước, rồi buổi dư nhiều phút nhất, rồi thứ tự trong mẫu |
| 9 | Cổng cân nặng để nói lý do | 28 ngày, ≥ 16 lần cân, ≥ 4 lần mỗi khối 7 ngày (✔) | 21 ngày, ≥ 8 lần | Nói lý do thì theo nghiên cứu. Thẻ "Lên cơ hay lên mỡ" ở Tiến độ giữ `bodyVerdict` như cũ |
| 10 | Đạm 2,0 g/kg khi tăng cân | Nên đổi `MACROS` | — | Không đổi `MACROS` trong phụ lục này: chỉ tiêu vẫn 1,6. Trang phân tích ghi mức nên nhắm 2,0. Đổi chỉ tiêu là [Cần chủ dự án] |
| 11 | Cẳng tay | Cách đo của Forge khác cách đo của công thức | — | Không tính % tối đa cho cẳng tay; không cần migration |
| 12 | Leo thang +2 hiệp | Chỉ khi đủ ăn dư, đạm, ngủ, đi tập đều ≥ 4 tuần mà vòng và sức nâng vẫn đứng (research 3, 14, 20) | — | Tách rõ hai việc: điểm cộng ưu tiên là **chia lại** phút trống, làm ngay; leo thang là **thêm** hiệp, có cổng (§8). Không bao giờ thêm hiệp để chữa việc cân không tăng |

---

## 2. Sổ bằng chứng

Mỗi hằng số dưới đây phải xuất hiện đúng một lần trong mã, kèm nguồn ở thẻ "Vì sao?" (§9).

### 2.1 Khung xương và tiềm năng

| Hằng số | Giá trị | Nguồn | Mức | ✔/⚠ |
|---|---|---|---|---|
| Tỉ số khung `r = cao/cổ tay` | nam: nhỏ > 10,4; vừa 9,6–10,4; lớn < 9,6. Nữ: > 11,0; 10,1–11,0; < 10,1 | Grant 1980 (Handbook of TPN); bảng in lại trong Vaziri 2015 (PMC4724737), trích Krause 13th ed. | heuristic (lâm sàng) | ✔ |
| Bảng cổ tay theo chiều cao (so chéo) | nam > 165 cm: nhỏ < 16,51 cm (6,5 in), vừa 16,51–19,05, lớn > 19,05. Nữ < 157,5 cm: < 13,97 / 13,97–14,61 / > 14,61; 157,5–165: < 15,24 / 15,24–15,88 / > 15,88; > 165: < 15,88 / 15,88–16,51 / > 16,51 | MedlinePlus image 17182 (NLM, 2024) | heuristic | ✔ |
| Khung chỉ để mô tả, không dùng để đổi calo, đạm hay cân nên có | — | Peters & Eston 1993 (PMID 8450591); Mitchell 1993; Hernández 1998 (PMID 9754399) | yếu (quan sát) | ✔ |
| Vòng tối đa (cm vào, cm ra) | ngực = 1,6817W + 1,3759A + 0,3314H; bắp tay gồng = 1,2033W + 0,1236H; cẳng tay = 0,9626W + 0,0989H; cổ = 1,1424W + 0,1236H; đùi = 1,3868A + 0,1805H; bắp chân = 0,9298A + 0,1210H | Casey Butt, weightrainer.net/potential.html (bản lưu 2019-12-21) | heuristic (hồi quy chưa bình duyệt, ~300 nhà vô địch tự nhiên) | ✔ (tái tạo đúng ví dụ của tác giả) |
| Khối nạc tối đa (lb; H, W, A tính bằng **inch**) | `H^1,5 × (√W/22,6670 + √A/17,0104) × (bf/224 + 1)`; cân ở bf = LBM/(1 − bf/100); "bulk" × 1,04 | Butt, như trên | heuristic | ✔ |
| Mốc đọc % tối đa | ≥ 95 % mục tiêu cả đời; 90–95 % mức người mẫu thể hình; < 90 % còn chỗ lớn | Butt | heuristic | ✔ |
| Chỉ đọc % khi mỡ ≤ 15 % (InBody); hai vòng chênh < 5 điểm coi như bằng nhau | 15; 5 | Forge | heuristic | ✔ (đã ghi là lựa chọn thiết kế) |
| Ước tính cổ chân khi chưa đo | `2,2526 + 1,0764·W + 0,0099·H`, SD 1,07 cm | Hồi quy OLS của Forge trên dữ liệu công khai ANSUR II nam (n = 4.082; Gordon 2014, NATICK/TR-15/007) | heuristic (chưa bình duyệt) | ✔ (tính toán) |
| Chênh "bình thường" giữa các vòng (điểm %) | bắp tay −6,6; cổ +5,3; ngực −1,3; bắp chân +2,3 | Butt áp lên ANSUR II nam, phân tích của Forge | heuristic | ✔ (tính toán) |
| Đọc độ lệch | kém rõ: gap ≤ −6; có thể kém: −6 < gap ≤ −3; vượt: gap ≥ +6; cần ≥ 3 vòng trong {bắp tay, cổ, ngực, bắp chân} | Forge (≈ 2 và 1 SD dân số, SD ≈ 3) | heuristic | ✔ (5a) |
| So riêng hai vòng bắp tay – ngực | `d = %tay − %ngực`; trung vị −5,2, SD 5,2; p95 +3,5; p5 −13,4 | ANSUR II, phân tích của Forge | heuristic | ✔ (5b) |
| So vai với ngực, chỉ nam (`LAG.shoulderMedian`, `LAG.shoulderP10`, `LAG.shoulderP5`) | `vai ÷ ngực`; trung vị 1,186; ≤ 1,138 (P10) → `possible`; ≤ 1,124 (P5) → `clear` | ANSUR II nam, nhóm săn chắc eo/chiều cao < 0,45 (n = 336), phân tích của Forge. P5 lấy theo hạng gần nhất (1,1244); nội suy tuyến tính cho 1,1253. 15/336 người ≤ 1,124; 33/336 người ≤ 1,138. **Lưu ý:** ANSUR đo ngực ở pha thở khác Forge, nên trên thước của Forge tỉ số đọc hơi cao và luật nghiêng về phía không báo | heuristic | ✔ (tính toán) |
| Ngân sách sai số; mức chắc chắn cao/vừa/thấp | §5.5 | Forge | heuristic | ⚠ (5c) |
| FFMI, FFMI chuẩn hóa (chỉ nam) | `FFM/h²`; `+ 6,3 × (1,80 − h)` | Kouri 1995 (PMID 7496846) | vừa | ✔ |
| Kiểm tra công thức Butt: FFMI chuẩn hóa ngầm định > 26 thì hỏi đo lại cổ tay, cổ chân | 26 | Forge | heuristic | ✔ (đã ghi là lựa chọn thiết kế) |
| FFMI chuẩn hóa ≥ 25: "rất cao, kiểm tra điều kiện đo"; ≥ 28: "khó tin với máy InBody, đo lại" | 25; 28 | Kouri 1995; Trexler 2017 (PMID 27930454); BIA đọc FFM cao hơn DXA (Dzator 2023, PMID 36853902) | vừa / heuristic | ✔ |
| Bách phân vị FFMI, FMI (InBody 970, Hàn Quốc) | §5.4 | Kim 2026, Nutrients 18:1170 (PMID 42074983) | vừa | ✔ |

### 2.2 InBody

| Hằng số | Giá trị | Nguồn | Mức | ✔/⚠ |
|---|---|---|---|---|
| SMI của 270 = 4 chi nạc / h² | — | Sách hướng dẫn InBody270; phiếu mẫu 270 | hãng | ✔ |
| Kiểm phiếu (a)–(e) | ±0,2 kg; ±0,2; ±0,3 điểm; ±0,3 kg; BMR ±5 kcal so với 370 + 21,6·FFM | Sách hướng dẫn, phiếu mẫu; (e) suy từ 2 phiếu | hãng / heuristic | ✔ |
| Sàn SMI (người lớn tuổi; với 18–40 tuổi chỉ là sàn, không phải đích) | nam 7,0; nữ 5,7 | AWGS 2019 (Chen 2020, PMID 32033882) | mạnh (đồng thuận) | ✔ |
| Bách phân vị SMI người Việt (DXA) | §5.4; hiển thị ± 0,7 | Do 2025, VOS (PMID 39790036) | vừa | ✔ |
| Khoảng mỡ của máy | nam 10–20 %, nữ 18–28 % | Tài liệu InBody | hãng | ✔ |
| % mỡ thường gặp theo BMI (người châu Á) | nam `51,9 − 740/BMI + 0,029·tuổi`; nữ `64,8 − 752/BMI + 0,016·tuổi` | Gallagher 2000 (PMID 10966886) | vừa | ✔ |
| Mỡ nội tạng cao | mức ≥ 10, hoặc eo ≥ 85 cm (nam) / 90 cm (nữ) | InBody; JASSO 2002 (PMID 12419927) | vừa | ✔ |
| % từng vùng của 270 so với nạc **mong đợi cho cân nặng hiện tại**, không so với mức lý tưởng | — | Trang giải thích kết quả InBody 270 | hãng | ✔ |
| Khoảng bình thường từng vùng khi phiếu không in chữ đánh giá | tay 85–115 %; thân, chân 90–110 % | Suy từ một phiếu mẫu | heuristic | ⚠ (5b) |
| Lệch trái/phải `d = 100 × abs(P − T) / max(P, T)` (theo kg, thiếu kg thì theo %) | tay < 6 cân đối, 6–10 hơi lệch, > 10 lệch nhiều; chân < 3, 3–5, > 5 | Professional's Guide to the InBody Result Sheet | hãng (heuristic) | ✔ |
| Độ tin từng vùng | tay, chân ICC ≥ 0,85; thân 0,70; thay đổi từng vùng giữa hai lần đo không tin được | Ling 2011 (PMID 21555168); Schoenfeld 2020 (PMID 29927888) | vừa | ✔ |
| Tay kém chân trên InBody | `mean(chân) − mean(tay) ≥ 10` điểm → 1 điểm, không hơn | Forge (= một vạch trên thang của máy) | heuristic | ⚠ (5e) |
| Ngưỡng thay đổi thật giữa hai lần đo (MDC95 / MDC80) | cơ xương 1,4 / 0,9 kg; nạc 2,0 / 1,3; mỡ 2,0 / 1,3; % mỡ 2,8 / 1,8 điểm; SMI 0,33 / 0,22 | Boshnjaku 2021 (PMID 33889693); McLester 2020 (PMID 30472111) | vừa | ✔ |
| Lần đo chuẩn hóa | buổi sáng trước 10:00 giờ VN; nhịn ăn; chưa tập; đã đi vệ sinh; đứng ~5 phút. Forge chỉ kiểm được giờ đo | Sách hướng dẫn InBody270; Tinsley 2017 (PMID 27875499); Rodriguez 2023 (PMID 36730583) | vừa (mốc 10:00 là quy ước) | ✔ |
| Thuật toán kết luận thay đổi (chắc / có thể / chưa thấy) | §5.6 | Forge, dựa trên 4b–4d | heuristic | ⚠ (6b) |
| Năng lượng tích trữ giữa hai lần đo | mỡ 9.440 kcal/kg, nạc 1.816 kcal/kg; \|x\| < 100 kcal/ngày là gần cân bằng | Hall 2008 (PMID 17848938); mốc 100 do Forge đặt | vừa / heuristic | ✔ |
| Lịch đo lại | 12 tuần sau lần đo chuẩn hóa gần nhất (10–16); < 6 tuần không kết luận; > 16 tuần ghi "khoảng dài" | Suy từ Benito 2020 (PMID 32079265) + MDC | heuristic | ⚠ (6d) |

### 2.3 Thước dây

| Hằng số | Giá trị | Nguồn | Mức | ✔/⚠ |
|---|---|---|---|---|
| Ngưỡng đổi của từng vòng (giữ nguyên `GIRTH.mdcCm`, không hạ) | ngực 3; vai 3; eo 2,5; mông 2,5; bắp tay 1; cẳng tay 1; cổ tay 0,5; cổ 1; đùi 2; bắp chân 1,5; cổ chân 0,5 | TEM của ANSUR II × 2–3,5 cho tự đo; Barrios 2016 (PMC4855335) | heuristic dựa trên số đo | ✔ (4a, 4b) |
| Bắp tay gồng và thả lỏng là hai vòng khác nhau | — | Ferrari 2022 (PMID 32187154) | vừa | ✔ |
| Không tính tăng vòng trong 3–4 tuần đầu một giáo án/bước liều mới; đo cách buổi tập nhóm đó ≥ 48 giờ | 3 tuần; 48 giờ | Damas 2016 (PMID 26280652) cho phần phù cơ; 48 giờ là heuristic | vừa / heuristic | ⚠ (4d) |
| Cổ tay, cổ chân dùng trung vị mọi lần đo; lần mới lệch > 0,5 cm thì hỏi đo lại | 0,5 cm | Forge | heuristic | ⚠ (4e) |
| Chỉ nói "vòng không lớn" sau ≥ 8–12 tuần | 8 tuần | Hubal 2005 | vừa / heuristic | ✔ |

### 2.4 Ăn, ngủ, cân, bước

| Hằng số | Giá trị | Nguồn | Mức | ✔/⚠ |
|---|---|---|---|---|
| Đạm sàn khi tăng cơ | 1,6 g/kg (giữ `MACROS.proteinGPerKg.base`) | Morton 2018 (PMID 28698222); Nunes 2022 (PMID 35187864) | mạnh | ✔ |
| Mức đạm | đủ ≥ `PROTEIN_OK × chỉ tiêu` (= 1,44 g/kg, khớp ✓ của "Tuần qua"); theo dõi 1,3–1,44; thấp < 1,3 | Tagawa 2021 cho mốc 1,3 | vừa | ✔ |
| Đạm nên nhắm (chỉ hiển thị) | 2,0 g/kg, không quá 2,2 | Morton 2018 (CI tới 2,2); Iraki 2019 | vừa / phán đoán | ✔ |
| Nhịp tăng cân | 0,25–0,5 %/tuần (giữ `ENERGY.gainRateMaxPct`) | Iraki 2019 (PMID 31247944); Helms 2023 (PMID 37914977) | yếu | ✔ |
| Sai số đo độ dốc cân | `SE = 0,16 × (σ/0,5) × (28/D)^1,5 × √(7/k)`; σ = 1,4826·MAD, sàn 0,3 kg; z = 1,28 | Hall & Chow 2011 (PMID 21562087) | vừa (z là lựa chọn) | ✔ |
| Cổng cân để nói lý do | D ≥ 28 ngày; ≥ 16 lần cân được nhận; ≥ 4 lần trong mỗi khối 7 ngày; không có bước nhảy đã xác nhận trong khoảng | Hall & Chow 2011 | heuristic dựa trên mô hình | ✔ |
| Ngày ghi ăn "đủ" | có ít nhất 1 món và kcal ≥ 50 % trung vị các ngày có ghi trong 14 ngày trước; cổng: ≥ 4 ngày đủ trong **mỗi** tuần của 2 tuần gần nhất | Basiotis 1987 (PMID 3655942); Burrows 2019 (PMID 31920966) | heuristic | ✔ |
| Biên ăn thiếu theo nhật ký | thấp: < (1 − m) × mục tiêu, m = 0,15; m = 0,20 khi quá nửa số ngày có món ước tính; đủ: ≥ 0,95 × mục tiêu | Burrows 2019; Lichtman 1992 (PMID 1454084); O'Hara 2025 (PMID 40004936) | heuristic | ✔ |
| Thiếu ăn cản tăng cơ | thiếu ~500 kcal/ngày đủ xóa phần cơ tăng | Murphy & Koehler 2022 (PMID 34623696) | vừa | ✔ |
| Ngủ | đủ ≥ 420 phút; hơi thiếu 360–419; thiếu < 360 (giữ `SLEEP_OK_MINUTES`, `SHORT_SLEEP_MINUTES`); cổng ≥ 8 đêm có ghi trong 14 ngày, ≥ 4 mỗi tuần | Watson 2015 (PMID 26039963); Craven 2022 (PMID 35708888); Aili 2017 (PMID 27707448) | mạnh / vừa | ✔ |
| Giờ trên giường cao hơn giờ ngủ thật | khuyên nằm ~8 tiếng để ngủ thật 7 giờ | Lauderdale 2008 (PMID 18854708) | vừa | ✔ |
| Năng lượng của bước chân | giữ `STEP_KCAL_PER_KG_PER_1000 = 0,38` (ACSM); nghiên cứu tính 0,365 ở 95 bước/phút, chênh 4 % nên giữ hằng có sẵn | ACSM; phương trình theo nhịp bước (PMID 32555022) | vừa | ✔ |
| Bước tăng là lý do khi phần đốt thêm ≥ 0,5 × phần ăn dư | 0,5 | Forge | heuristic | ✔ |
| Tỉ lệ nạc của cân tăng (chỉ để giải thích) | `f = 10,4/(10,4 + mỡ kg)` | Forbes 2000 (PMID 10865771); Hall 2007 (PMID 17367567) | vừa | ✔ |

### 2.5 Tập luyện

| Hằng số | Giá trị | Nguồn | Mức | ✔/⚠ |
|---|---|---|---|---|
| Đếm hiệp phân số (chính 1, phụ 0,5); lợi ích giảm dần theo căn bậc hai | — (đã có) | Pelland 2026 (PMID 41343037) | vừa | ✔ |
| ≥ 10 hiệp/nhóm/tuần | đã có `VOLUME_BAND` | Currier 2026, ACSM (PMID 41843416) | mạnh | ✔ |
| Mục tiêu của nhóm ưu tiên | `clamp(B + 4, sàn + 4, trần)`; sàn = `VOLUME_BAND[level][0]`; trần 20 / 20 / 25 | Suy từ Pelland; `PRIORITY_MUSCLE_BONUS = 4` có sẵn | heuristic | ⚠ (topic 2) |
| Tuần đầu chỉ +2; mỗi bước ≤ 30 % số hiệp trước | +2 | Research 02 §5.8; Barsuhn 2025; Scarpelli 2022 | heuristic | ✔ (topic 3) |
| ≤ 10 hiệp phân số mỗi nhóm mỗi buổi | giữ `MAX_SETS_PER_MUSCLE_PER_SESSION` | Remmert 2025 (preprint) | yếu | ✔ |
| ≤ 22 hiệp làm việc mỗi buổi (không tính bật nhảy) | 22 | Forge | heuristic | ✔ (topic 6) |
| ≥ 2 lần mỗi tuần cho mỗi nhóm (mẫu đã đạt) | — | Schoenfeld 2016, 2019; Pelland 2026 | mạnh | ✔ |
| Bài ưu tiên là bài một khớp, ưu tiên bài kéo giãn cơ (`longLengthBias`) | duỗi tay sau qua đầu (+40 % so với kéo cáp xuống); móc đùi ngồi; nhón bắp chân đứng | Maeo 2023 (Eur J Sport Sci 23:1240); Maeo 2021 (MSSE 53:825); Kinoshita 2023 (Front Physiol 14:1272106) | vừa | ✔ |
| Ngực, tay trước: không cộng điểm cho bài kéo giãn | — | Kobayashi 2026; luận văn UFJF 2026 (chưa đăng) | yếu | ✔ |
| Thứ tự bài không đổi lượng cơ tăng; bài làm trước mạnh hơn | bài ưu tiên đứng trước bài bổ trợ không ưu tiên | Nunes 2021 (Eur J Sport Sci 21:149); Simão 2012 | vừa | ✔ |
| Không thêm hiệp để chữa việc cân không tăng | — | Iraki 2019; Helms 2023; training-14 | yếu | ✔ |
| Cổng leo thang +2 hiệp | §8 | Scarpelli 2022; Enes 2024; Barsuhn 2025; Rantila 2026 | vừa (cổng là heuristic) | ✔ |
| Phán "chạy / không chạy" sau ≥ 8 tuần | §8 | Damas 2016; Hubal 2005 | heuristic | ⚠ (topic 19) |

### 2.6 Đã bỏ (không làm, không hiển thị)

- **Tỉ lệ Steve Reeves:** bắp tay = 2,52 × cổ tay; bắp chân = 1,92 × cổ chân; ngực:eo 1,72. Đây là thẩm mỹ, không có kiểm chứng kết quả, và dễ bị đọc như phán xét ngoại hình.
- **Công thức "Grecian ideal" của McCallum:** hệ số chưa kiểm được.
- **Khung theo bề ngang khuỷu tay:** cần thước kẹp và không nằm trong 11 vòng.
- **% tối đa cho cẳng tay:** khác cách đo (§2.1).
- **% tối đa và tín hiệu thước dây cho nữ:** công thức Butt chỉ có nam.
- **Đổi số InBody sang số DXA:** hai nghiên cứu cho chiều lệch ngược nhau.
- **Bộ chia hiệp theo lợi ích biên √V với trọng số √2** (⚠): thay bằng thứ tự xác định ở §7.2.
- **Một số mẹo tập:**
  - hiệp cuối tới 0–1 lần dư cho bài ưu tiên;
  - AMRAP để chỉnh lại mức "còn dư mấy lần" mà người tập tự ghi;
  - luật "hiệp trên 15 lần chỉ tính khi dư ≤ 3".
  Để sau, ghi ở §17.2.
- **Mẹo chia đạm theo bữa và đạm trước khi ngủ:** bằng chứng cho lượng cơ lâu dài yếu (Hudson 2020). Để sau.
- **Tính mức ăn giữ cân từ nhật ký ăn thay cho cân** (kiểu MacroFactor): không làm. Chỉ dùng như kiểm chéo, §5.7.
- **Bài tập cổ:** vòng cổ chỉ để xem, không bao giờ sinh bài.

---

## 3. Dữ liệu đầu vào và cổng dữ liệu

| Nguồn | Đọc từ | Khoảng | Cổng trước khi kết luận |
|---|---|---|---|
| Hồ sơ | `profiles`: giới, năm sinh, chiều cao, mục tiêu, `ratePctPerWeek`, `level`, `daysPerWeek`, `minutesPerSession`, `focus_muscles`, `focus_since` | — | — |
| InBody | `scansOf` (`routes/inbody.ts`, xin export, §17.3) | mọi lần đo | Tín hiệu từng vùng: lần đo ≤ 120 ngày, đủ 5 vùng. Kết luận thay đổi: §5.6 |
| 11 vòng | `seriesOf` (`routes/body.ts`), rồi `siteWindow` (§5.3) cho giá trị hiện tại của từng vòng; `readGirths` chỉ để đọc tăng/giảm | 14 ngày tính lùi từ lần đo gần nhất **của chính vòng đó**; vòng dùng được khi lần đo đó ≥ hôm nay − 35 | Cổ tay, cổ chân lấy trung vị mọi lần; ngực và bắp chân cần cổ chân **đã đo** |
| Cân | `weighIns`, `accepted`, `weightTrend` | 28 ngày | §2.4 (16 lần / 28 ngày) |
| Ăn | `FoodDay[]` (`foodDaysFor`, `routes/progress.ts`, xin export) | 14 ngày | ≥ 4 ngày đủ trong mỗi tuần |
| Ngủ | `sleepLogs` | 14 đêm | ≥ 8 đêm, ≥ 4 mỗi tuần |
| Bước | `stepLogs` như `weekCheck` (`avg`, `prevAvg`) | 2 × 7 ngày | có cả hai số |
| Chỉ tiêu | `loadTargets` → `TargetsView` (`targetKcal`, `status`, `weekChange`, `macros`) | tuần này | không tính lại kcal lần thứ hai |
| Tập | `loadEngineInputs`: `sessions` (kèm logs), `input.stallActions`, `input.painFlags`; `liftsFor` → `ProgressLift[]`; `projectWeek` (không ưu tiên) → `basePlanned` | 4 tuần trọn | ≥ 2 tuần kể từ khi bắt đầu giáo án |
| Ngày đánh dấu | `dayFlags` (ốm, đi xa) | 7 ngày | — |

**Một sự thật về dữ liệu của chủ dự án:**
- Forge bắt đầu từ 2026-10-28 (commit đầu tiên), nên **không có nhật ký ăn, ngủ, tập nào cho giai đoạn 22/04 → 03/11**.
- Mọi lý do dựa trên nhật ký cho giai đoạn đó phải là "chưa rõ".
- Phân tích chỉ dựa vào hai lần đo InBody và cân nặng in trên phiếu.

---

## 4. `packages/engine/src/frame.ts` (mới, thuần, không I/O)

```ts
import type { Sex } from "./energy.ts";

export type FrameSize = "small" | "medium" | "large";

/** Constants of §2.1; each one cited on the body.frame / body.potential cards. */
export const FRAME = {
  // r = height/wrist. large below lo, medium lo..hi (inclusive), small above hi. Grant 1980.
  grant: { male: [9.6, 10.4], female: [10.1, 11.0] },
  // MedlinePlus 17182, inch edges converted at 2.54: [minHeightCm, maxHeightCm, smallBelowCm, largeAboveCm].
  chart: {
    male: [[165, Infinity, 16.51, 19.05]],
    female: [
      [0, 157.48, 13.97, 14.61],
      [157.48, 165.1, 15.24, 15.88],
      [165.1, Infinity, 15.88, 16.51],
    ],
  },
  // ANSUR II men, Forge's own OLS: ankle = a + w*wrist + h*height, residual SD.
  ankleFromWrist: { a: 2.2526, wrist: 1.0764, height: 0.0099, sdCm: 1.07 },
  remeasureCm: 0.5, // a new wrist/ankle reading this far from the median asks for a re-measure
} as const;

export function frameSize(x: { sex: Sex; heightCm: number; wristCm: number }): {
  ratio: number; // rounded to 2 decimals
  grant: FrameSize;
  chart: FrameSize | null; // null: no MedlinePlus band (men 165 cm and under)
  /** The label shown: only when both agree, else null ("khó xếp"). */
  agreed: FrameSize | null;
};

/** Butt's sites. Forearm is computed for completeness but never shown (protocol mismatch, §2.6). */
export type ButtSite = "arm" | "forearm" | "neck" | "chest" | "thigh" | "calf";

/** Max lean girths in cm. Sites that need the ankle are null without one. */
export function buttMaxGirths(x: {
  heightCm: number;
  wristCm: number;
  ankleCm: number | null;
}): Record<ButtSite, number | null>;

/** Butt's max lean body mass in kg at body fat `pbf` (inch maths inside, lb→kg 0.45359237). */
export function buttMaxLeanKg(x: {
  heightCm: number;
  wristCm: number;
  ankleCm: number;
  pbf: number;
}): number;

/** ANSUR-based ankle estimate with its ±2 SD range, for display only (never ranked). */
export function ankleEstimate(heightCm: number, wristCm: number): {
  cm: number;
  low: number;
  high: number;
};

export const LAG = {
  offsets: { arm: -6.6, neck: 5.3, chest: -1.3, calf: 2.3 }, // ANSUR II men, Forge analysis
  behind: -6,
  possible: -3,
  ahead: 6,
  minSites: 3,
  pairP95: 3.5, // arm% − chest% above this: chest behind
  pairP5: -13.4, // below this: arm behind
  equalPts: 5,
} as const;
export type LagSite = keyof typeof LAG.offsets; // "arm" | "neck" | "chest" | "calf"

/**
 * gap_i = (pct_i − mean of the given sites' pct) − offset_i, for ≥ LAG.minSites sites; with
 * exactly {arm, chest}, the pairwise d = pct_arm − pct_chest instead. Pure numbers, no labels.
 */
export function lagGaps(
  pct: Partial<Record<LagSite, number>>,
): { kind: "sites"; gap: Partial<Record<LagSite, number>> } | { kind: "pair"; d: number } | null;
```

Quy tắc của `frameSize`:
- `r > hi` → nhỏ; `lo ≤ r ≤ hi` → vừa; `r < lo` → lớn.
- Với bảng MedlinePlus: `w < smallBelow` → nhỏ; `w > largeAbove` → lớn; còn lại là vừa.
- Cổ tay nam dưới 5,5 in (13,97 cm) vẫn tính là nhỏ, vì bảng không có dải nào dưới đó.

---

## 5. `packages/engine/src/analysis.ts` (mới, thuần)

### 5.1 Kiểu

```ts
import type { TargetsView } from "./checkin.ts";
import type { Goal, Level, Muscle, Reason } from "./domain.ts";
import type { Sex } from "./energy.ts";
import type { GirthLog, Site } from "./girth.ts";
import type { InBodyScan } from "./inbody.ts";
import type { FoodDay, ProgressLift, SleepLog } from "./progress.ts";
import type { WeighIn } from "./weight.ts";

export type Tone = "good" | "watch" | "act"; // same scale as InBodyAdviceLine
export type Confidence = "high" | "medium" | "low"; // copy: "chắc" / "khá chắc" / "có thể"
type Text = { vi: string; en: string };

export interface BodyAnalysisInput {
  today: string; // local day (Asia/Ho_Chi_Minh)
  profile: {
    sex: Sex;
    age: number;
    heightCm: number;
    goal: Goal;
    level: Level;
    ratePctPerWeek: number;
    daysPerWeek: number;
    minutesPerSession: number;
  };
  scans: readonly InBodyScan[];
  girths: Partial<Record<Site, readonly GirthLog[]>>; // seriesOf: every session, oldest first
  weighIns: readonly WeighIn[];
  foodDays: readonly FoodDay[]; // the last 14 days
  sleep: readonly SleepLog[]; // the last 14 nights
  steps: { avg: number | null; prevAvg: number | null };
  targets: Pick<TargetsView, "targetKcal" | "status" | "weekChange" | "macros">;
  training: {
    programStart: string; // local day
    /** The last 4 complete Mon–Sun weeks, oldest first. */
    weeks: Array<{ weekStart: string; done: number; target: number; flaggedDays: number }>;
    /** Working sets (not warm-ups) of the last 28 days: the logged reps in reserve, null if blank. */
    rir: Array<number | null>;
    /** The template week at the profile's minutes, without focus (projectWeek, neutral input). */
    basePlanned: Partial<Record<Muscle, number>>;
    lifts: readonly ProgressLift[];
  };
}

export type EvidenceRef =
  | { kind: "scan"; id: string; measuredAt: string }
  | { kind: "girth"; site: Site; day: string; cm: number }
  | { kind: "weighIns"; from: string; to: string; n: number }
  | { kind: "food"; from: string; to: string; days: number }
  | { kind: "sleep"; from: string; to: string; nights: number }
  | { kind: "steps"; from: string; to: string }
  | { kind: "week"; weekStart: string }
  | { kind: "lift"; exerciseId: string };

export type BodyAction =
  | { kind: "measure"; sites: Site[] }
  | { kind: "rescan"; from: string } // a morning scan, on or after `from`
  | { kind: "chooseFocus"; muscles: Muscle[] }
  | { kind: "setRate"; ratePctPerWeek: number } // confirmed by the user, never applied by itself
  | { kind: "logFood" }
  | { kind: "logSleep" }
  | { kind: "weighIn" };

export type FindingArea =
  | "gain" | "change" | "balance" | "potential" | "mass" | "frame" | "missing";

export interface BodyFinding {
  id: string; // stable, e.g. "frame.size", "potential.arm", "gain.energy"
  area: FindingArea;
  tone: Tone;
  confidence: Confidence;
  title: Text; // never a digit (Ẩn số)
  body: Text; // sentences; a sentence with a digit can be dropped whole under Ẩn số
  brief?: Text; // a few words for the headline, act/watch only
  evidence: EvidenceRef[];
  reason: Reason; // the "Vì sao?" card (§9)
  action?: BodyAction;
}

export interface LagSignal {
  muscle: Muscle;
  source: "tape" | "inbody";
  level: "clear" | "possible";
  confidence: Confidence;
  site?: Site; // tape only
  value: number; // tape: gap or pairwise d; inbody: legs − arms (or arms − legs), points
  asOf: string; // newest day of the data used
}

export interface BodyAnalysis {
  asOf: string;
  headline: Text; // no digits
  frame: { wristCm: number; ratio: number; size: FrameSize | null; ankleCm: number | null } | null;
  potential: Array<{
    site: "arm" | "neck" | "chest" | "thigh" | "calf";
    nowCm: number | null;
    maxCm: number | [number, number]; // a range when the ankle is estimated
    pct: number | [number, number] | null;
    estimated: boolean; // the ankle was estimated
    fatInflated: boolean; // the lean gate failed (§5.3)
  }>;
  mass: {
    ffmi: number; ffmiNorm: number | null; fmi: number; ffmiPctile: number | "<5" | ">95" | null;
    smi: number | null; smiPctileVn: number | null; pbf: number; pbfExpected: number | null;
  } | null;
  signals: LagSignal[]; // from focus.ts lagSignals (§6.1), for the balance section
  change: ScanChange | null; // §5.6
  gain: GainReading; // §5.7
  findings: BodyFinding[]; // tone act → watch → good, then area order of FindingArea
  missing: Array<{ id: string; action: BodyAction; text: Text; unlocks: Text }>;
}

export function analyzeBody(x: BodyAnalysisInput): BodyAnalysis;
```

`FrameSize` import từ `frame.ts`. `LagSignal` và `Confidence` thật ra khai báo trong `focus.ts`; `analysis.ts` import type từ đó. Nhờ vậy `focus.ts` không phải import `analysis.ts`. Thứ tự import không vòng: `builder.ts` ← `focus.ts` ← `analysis.ts`.

**Headline:**
- ghép `brief` của tối đa 2 phát hiện act/watch đầu tiên, viết hoa chữ đầu, như `evaluateInBody`;
- không có phát hiện nào thì dùng câu `ALL_FINE` của phân tích (§10);
- không bao giờ có chữ số.

### 5.2 Khung xương

- Cổ tay là trung vị mọi lần đo cổ tay; cổ chân cũng vậy.
- Lần đo mới nhất lệch trung vị các lần trước > 0,5 cm → phát hiện `frame.remeasure`:
  - mức theo dõi;
  - hành động: đo lại vòng đó;
  - khung vẫn tính theo trung vị.
- `frame.size`:
  - nhãn chỉ hiện khi hai bảng đồng ý (`agreed`);
  - bảng MedlinePlus không áp dụng (nam ≤ 165 cm) → nhãn theo Grant, độ chắc thấp;
  - hai bảng khác nhau → tiêu đề "Khung xương khó xếp", nêu cả hai.
- Không có cổ tay → không có khối khung, không có khối tiềm năng; thêm mục "đo cổ tay" vào `missing`.

### 5.3 Tiềm năng và % đã đạt (chỉ nam)

- **Cổng "đủ săn chắc":**
  - lần InBody ≤ 120 ngày có PBF ≤ 15;
  - hoặc không có lần đo như vậy, và eo/chiều cao < 0,45.
  - Trượt cổng → % vẫn hiện, gắn nhãn "đang tính cả mỡ" (`fatInflated`), và **không** sinh tín hiệu thước dây.
- **Vòng hiện tại:** không dùng `readGirths().now`.
  - `readGirths` neo cửa sổ 14 ngày vào lần đo gần nhất của **bất kỳ** vòng nào. Ví dụ: chủ dự án đo bắp tay và ngực ngày 03/11, rồi chỉ đo cổ chân ngày 18/11. Khi đó bắp tay và ngực thành `skipped`, và phép so ngực với bắp tay không chạy được.
  - Thay bằng hàm thuần `siteWindow(logs, today)` trong `focus.ts`, dùng chung cho phân tích và chọn ưu tiên:
    ```ts
    /** Per site: the mean of its own sessions in [L − 13, L], L = its newest session day; the
     * earlier window [L − 41, L − 28] for the "two windows" check; null when L < today − 35. */
    export function siteWindow(
      logs: readonly GirthLog[],
      today: string,
    ): { last: string; now: number; before: number | null } | null;
    ```
  - `readGirths` vẫn dùng cho tăng/giảm/giữ nguyên, như ở Tiến độ và Số đo.
- **Theo vòng:**
  - bắp tay (gồng) và cổ chỉ cần cổ tay;
  - ngực, đùi, bắp chân cần cổ chân;
  - chưa đo cổ chân → dùng `ankleEstimate`: hiện một khoảng (`estimated: true`), ghi "ước tính", không xếp hạng;
  - đùi chỉ để xem: độ lệch "bình thường" của đùi chưa biết.
- **Đích dài hạn** hiện kèm: 90 % và 95 % mức tối đa của từng vòng, ví dụ bắp tay 35,4 và 37,3 cm. Chữ "đích dài hạn" được ghi rõ.
- **Khối nạc tối đa:** `buttMaxLeanKg` ở đúng PBF của lần InBody gần nhất. So với `fatFreeKg` (thiếu thì `leanKgOf`), không so với SMM.
- **Kiểm tra công thức:** FFMI chuẩn hóa của `buttMaxLeanKg(pbf = 10)` > 26 → phát hiện `potential.check` ("đo lại cổ tay, cổ chân").

### 5.4 Lượng cơ và mỡ (cần ít nhất một lần InBody)

- FFM = `fatFreeKg`, thiếu thì `weightKg × (1 − pbf/100)`. FMI = mỡ kg / h².
- FFMI chuẩn hóa chỉ cho nam.
- **Bách phân vị** nội suy tuyến tính trong bảng KNHANES (InBody 970), cột P5, P10, P25, P50, P75, P90, P95, theo FFMI và FMI thô:

| Bảng | Nam | Nữ |
|---|---|---|
| FFMI 10–19 | 12,9 13,5 14,7 16,4 18,1 19,7 20,9 | 12,3 12,6 13,4 14,2 15,2 16,5 17,1 |
| FFMI 20–29 | 15,5 16,3 17,4 18,6 20,0 21,5 22,4 | 12,7 13,1 13,8 14,7 15,8 17,1 18,2 |
| FFMI 30–39 | 16,1 16,7 17,8 19,0 20,3 21,5 22,5 | 13,3 13,6 14,3 15,2 16,2 17,5 18,6 |
| FMI 20–29 | 2,5 3,0 4,1 5,4 7,7 10,0 12,0 | 4,0 4,4 5,2 6,5 8,6 11,1 13,0 |
| FMI 30–39 | 3,0 3,6 4,6 6,0 7,7 9,8 11,4 | 4,0 4,4 5,4 6,9 8,9 11,5 13,3 |

- Nhãn FFMI:
  - < P5 "rất thấp so với chiều cao";
  - P5–P25 "dưới trung bình";
  - P25–P75 "trung bình";
  - P75–P95 "trên trung bình";
  - > P95 "nhóm 5 % cao nhất".
- Ngoài 10–39 tuổi: hiện FFMI, không hiện bách phân vị.
- Kèm theo: lượng nạc cần thêm để lên P50 và P75, `= FFMI_P × h² − FFM`.
- **SMI:**
  - so với sàn AWGS (7,0 / 5,7): dưới sàn → mức hành động;
  - so với bảng người Việt (VOS, DXA, P5 P25 P50 P75 P95): nam 18–29 tuổi 6,0 6,7 7,3 7,9 8,8; nam 30–39 tuổi 6,3 6,9 7,4 8,1 8,8; nữ 18–29 tuổi 4,3 4,8 5,1 5,6 6,5; nữ 30–39 tuổi 4,6 5,1 5,4 5,8 6,6;
  - hiện kèm dải ± 0,7 và chữ "gần đúng", vì hai máy khác nhau.
- **SMI trên sàn thì không báo động.** Đây là điểm khác thẻ InBody hiện tại, vì thẻ đó báo "sát mức thấp" với mọi SMI < sàn + 0,5 (§17.3).
- **Mỡ:**
  - % mỡ so với khoảng của máy (10–20 / 18–28);
  - so với % mỡ thường gặp ở người châu Á có cùng BMI (Gallagher), chỉ để mô tả;
  - mức nội tạng ≥ 10 hoặc eo ≥ 85 / 90 cm → mức theo dõi, kèm "không nên tăng cân nhanh".
- **Kiểm phiếu (a)–(e)** (§2.2) trên lần đo đầy đủ. Hỏng một kiểm tra → phát hiện `mass.sheet` (mức theo dõi), nêu trường đáng ngờ. Kiểm tra (e) hỏng chỉ là nhắc nhẹ.

### 5.5 Cân đối: tín hiệu "nhóm cơ đang kém"

Tính trong `focus.ts` (`lagSignals`, §6.1) để phân tích và việc chọn ưu tiên dùng **một** nguồn sự thật. Phân tích sinh các phát hiện sau:

- **`balance.limbs` (InBody):**
  - gap = trung bình % chân − trung bình % tay.
  - Từ +10 trở lên → tay kém chân. Từ −10 trở xuống → chân kém tay.
  - Mức chắc: lần đo sáng (trước 10:00) → vừa; ngược lại → thấp, kèm câu "đo buổi tối thì nước dồn xuống chân".
  - Hai lần đo sáng liên tiếp cùng chiều → vừa (không lên "chắc", vì đây vẫn là một loại máy).
  - Chênh dưới 10 → mức tốt.
  - Khi phiếu có chữ đánh giá Under/Normal/Over: lấy chữ đó; không có thì dùng dải ở §2.2 (⚠).
- **`balance.sides`:** lệch trái/phải theo §2.2.
  - Lệch nhiều → hỏi có chấn thương hay sưng không, trước khi kê gì.
  - Hơi lệch → gợi ý bài một bên, **không** thêm hiệp.
- **`balance.tape`:** một phát hiện cho mỗi vòng có tín hiệu.
  - Phát hiện "chờ đo" khi tín hiệu chỉ bị chặn vì thiếu cổ chân, hoặc vì chưa đủ 3 vòng.
  - Câu chờ đo nêu ngưỡng cổ chân làm kết luận đổi chiều. Ví dụ của chủ dự án, ở §15: cổ chân ≥ 19,4 cm thì ngực kém rõ.

**Ngân sách sai số và mức chắc chắn** (5c, ⚠ heuristic):
- Sai số của % ≈ √(mô hình² + đo² + khung²): mô hình ≈ 3 điểm; tự đo ≈ 1–2 điểm; ± 0,5 cm cổ tay ≈ 1,5 điểm cho tay, cổ, ngực; ± 1 cm cổ chân ≈ 1,2 điểm cho ngực.
- Mức chắc của tín hiệu thước dây:
  - **chắc**: rõ ở cả hai cửa sổ của `siteWindow` (`now` và `before`, cách nhau 28 ngày), **và** InBody cùng chiều cho cùng nhóm;
  - **khá chắc**: rõ ở một cửa sổ, hoặc so riêng hai vòng;
  - **có thể**: mức "có thể kém".

### 5.6 Thay đổi giữa hai lần InBody (`change`)

```ts
export interface ScanChange {
  from: { id: string; measuredAt: string };
  to: { id: string; measuredAt: string };
  days: number;
  metrics: Array<{
    key: "smm" | "ffm" | "fm" | "pbf" | "weight";
    delta: number;
    level: "beyond" | "possible" | "none"; // ≥ MDC95, ≥ MDC80, below (weight: always "none")
  }>;
  standardised: boolean; // both scans before 10:00, same model, clocks < 3 h apart
  verdict: "confirmed" | "suspected" | "none" | "too_soon";
  energyKcalPerDay: number | null; // §2.2, only when days ≥ 56
}
```

- **Cặp được so:** lần mới nhất với lần gần nhất cũ hơn ≥ 42 ngày. Lần đo từ dải lịch sử của phiếu cũng dùng được: chỉ có cân, cơ xương, % mỡ; mỡ kg và nạc kg suy ra bằng `fatKgOf`, `leanKgOf`.
- **Kết luận:**
  - < 42 ngày → `too_soon`, ghi lại và không kết luận.
  - `confirmed` cần đủ cả ba:
    - có ít nhất một chỉ số `beyond`;
    - `standardised`;
    - có xác nhận độc lập cùng chiều, trong cùng khoảng: ≥ 2 vòng cơ (bắp tay, ngực, đùi, bắp chân) đổi quá `GIRTH.mdcCm`, hoặc sức nâng tối đa (ước tính) của bài chính đổi ≥ 5 %. Cân chỉ xác nhận được **tổng** khối lượng, không xác nhận phần nạc/mỡ.
  - Thiếu một trong các điều đó mà vẫn có chỉ số `beyond` hoặc `possible` → `suspected`, lời là "có thể".
  - Còn lại → `none`, lời là "chưa thấy thay đổi", **không bao giờ** là "không tăng cơ".
  - Khoảng > 112 ngày thêm câu "khoảng dài, có thể gồm nhiều giai đoạn".
- **Dấu hiệu do nước:**
  - Khi nạc và mỡ đổi ngược chiều với lượng kg gần bằng nhau mà cân gần như không đổi, câu kết luận nhắc khả năng do nước trong cơ thể.
  - SMM ≈ 0,565 × FFM ở cùng một người, nên SMM giảm chỉ là FFM giảm nói lại; không đếm như hai bằng chứng.
- **Năng lượng tích trữ** (`energyKcalPerDay`, khi ≥ 56 ngày): `(Δmỡ × 9.440 + Δnạc × 1.816) / ngày`.
  - \|x\| < 100 → "gần cân bằng".
  - Gần cân bằng mà mỡ tăng ≥ 0,5 kg và nạc giảm ≥ 0,5 kg → **không** đổ cho ăn thiếu; nêu kích thích tập, đạm, hoặc nước.
- **Hệ quả:** InBody `none` hoặc `suspected` không bao giờ được đổi calo hay đổi số hiệp. Nó chỉ:
  - mở lại câu hỏi về nhật ký;
  - nhắc lần đo chuẩn hóa tiếp theo.
- **Lịch đo lại:** hành động `rescan` vào ngày `lần đo chuẩn hóa gần nhất + 84`. Chưa có lần chuẩn hóa nào thì tính từ lần gần nhất, và câu hướng dẫn nói rõ cách đo.

### 5.7 Vì sao chưa lên cơ (`gain`)

```ts
export type TrendState = "losing" | "below" | "on_target" | "too_fast" | "unknown";
export type LogState = "insufficient" | "low" | "middle" | "ok";
export type Check = "ok" | "no" | "unknown";

export interface GainReading {
  status: "gaining" | "not_gaining" | "losing" | "unclear"; // from TrendState (goal gain)
  slope: { kgPerWeek: number; se: number; days: number; n: number } | null; // weightSlope
  longWindow: { days: number; weightKg: number; expectedKg: number } | null; // two scans ≥ 56 days
  causes: BodyFinding[]; // at most 2, act before watch
  checklist: { weight: Check; protein: Check; sleep: Check; sessions: Check };
}

/** Huber slope (checkin.ts huberSlope) over the last 28 days of accepted weigh-ins, with the SE of §2.4. */
export function weightSlope(weighIns: readonly WeighIn[], today: string): GainReading["slope"];
```

**Trạng thái cân.** Mục tiêu tăng cân, `r_kg = rate/100 × cân` mỗi tuần. Xét theo thứ tự:
1. Không qua cổng (§2.4) → `unknown`.
2. `s ≤ −1,28·SE` → `losing`.
3. `s ≥ max(r_kg, 0,005·cân) + 1,28·SE` ở hai lần đánh giá liền nhau → `too_fast`. "Hai lần" là `weightSlope` của hôm nay và của dữ liệu tới 7 ngày trước. Bỏ `CHECKIN.transitionDays` sau mỗi lần đổi chỉ tiêu lớn, vì nước đi kèm glycogen làm cân nhảy.
4. `s ≤ r_kg − 1,28·SE` → `below`.
5. Còn lại → `on_target`.

- `status` = `gaining` khi trạng thái là `on_target` hoặc `too_fast`. `below` → `not_gaining`; `losing` → `losing`; `unknown` → `unclear`.
- Mục tiêu giảm cân hoặc recomp thì khối này chỉ hiện checklist. Lý do chỉ viết cho mục tiêu tăng cân.
- **`longWindow`:** khi `unknown` mà có hai lần InBody cách nhau ≥ 56 ngày, so cân trên hai phiếu với mức kỳ vọng `rate × cân × tuần`. Cân chênh dưới một nửa mức kỳ vọng → nguyên nhân năng lượng dựa vào khoảng dài này, độ chắc vừa.

**Trạng thái nhật ký ăn** (14 ngày, §2.4):
- `insufficient`: không qua cổng.
- `low`: kcal trung bình của các ngày đủ < (1 − m) × chỉ tiêu trung bình của chính những ngày đó.
- `ok`: ≥ 0,95 × chỉ tiêu.
- `middle`: còn lại.

**Thứ tự nguyên nhân** (mỗi loại tối đa một câu; hiện tối đa 2; act trước watch):

| # | id | Khi nào | Mức |
|---|---|---|---|
| 1 | `gain.energy` | Bảng ở §10.3: trạng thái cân × nhật ký. Hoặc `longWindow` chưa tới nửa mức kỳ vọng | act khi `losing`, hoặc `below` với s ≤ 0; còn lại watch |
| 2 | `gain.sessions` | Đi tập < 0,8 × mục tiêu tuần (`max(1, d − 1)`) trung bình 4 tuần trọn, trừ tuần có ngày đánh dấu ốm/đi xa | act |
| 2 | `gain.plan_low` | Ở phút trong hồ sơ, `basePlanned` của một nhóm lớn dưới sàn `VOLUME_BAND` (ví dụ buổi 45 phút) | watch |
| 3 | `gain.protein` | Qua cổng ăn và g/kg < 1,3 (act); 1,3 ≤ g/kg < 1,44 (watch) | act / watch |
| 4 | `gain.sleep` | Qua cổng ngủ; trung bình < 360 (act), 360–419 (watch) | act / watch |
| 5 | `gain.effort` | > 30 % hiệp làm việc 28 ngày ghi còn dư ≥ 4 (bỏ ô trống khỏi mẫu số) | watch |
| 5 | `gain.lifts` | ≥ 2 bài chính có `liftChange` < cận dưới `E1RM_GAIN_PCT_4W[level]` (có ≥ 6 tuần tập) | watch |
| 6 | `gain.steps` | Cân `below` và `stepsKcal(avg − prevAvg, cân)` ≥ 0,5 × `balanceKcal(rate, cân)` | watch |

- **Không bao giờ nêu nguyên nhân khi dữ liệu chưa qua cổng.** Nguyên nhân đó vào checklist dưới dạng "?". Mục "cần đo/ghi thêm" nói rõ cần gì.
- **Nhật ký thấp mà cân đúng nhịp** → không nêu nguyên nhân: có thể ghi thiếu.
- **Mỗi câu năng lượng kết thúc bằng việc check-in đã làm tuần này**, lấy từ `targets.weekChange` (không tự bịa):
  - "Forge tăng mục tiêu {step} kcal/ngày từ tuần này.";
  - hoặc "Forge giữ nguyên mục tiêu.".
- **Kiểm chéo nhật ký với cân:** khi qua cả hai cổng và ≥ 23/28 ngày ghi đủ, `E_logs = kcal TB − 7700 × s`. \|E_logs − mức ăn giữ cân của check-in\| > 350 kcal → câu theo dõi "Nhật ký ăn và cân chưa khớp nhau: có thể còn món chưa ghi." Forge **không** thay cách tính của `evaluateWeek`.
- **Checklist:**
  - cân: `on_target`/`too_fast` là ok; `below`/`losing`, hoặc `longWindow` kém, là no; `unknown` là unknown;
  - đạm ≥ 1,44 g/kg;
  - ngủ ≥ 420 phút;
  - buổi tập ≥ 0,8 × mục tiêu.
  - Đủ cả 4 → câu "Đủ điều kiện để tăng cơ…" (§10). Con số "8–12 tuần" trong câu đó được **suy ra** từ mức tăng cơ xương kỳ vọng so với sai số máy, không trích từ nghiên cứu nào.

### 5.8 Mục tiêu hiển thị (không tính lại)

| Mục | Lấy từ |
|---|---|
| kcal/ngày | `targets.targetKcal` (check-in) |
| Đạm tối thiểu | `targets.macros.proteinG` (1,6 g/kg) |
| Đạm nên nhắm | `round(2,0 × cân)`, ghi lý do "nhật ký thường ghi thiếu"; [Cần chủ dự án] đổi thành chỉ tiêu |
| Nhịp tăng cân | `ratePctPerWeek`, kèm kg/tuần và kg/tháng |
| Ngủ | ≥ 7 giờ (nằm ~8 tiếng) |
| Hiệp/tuần | `VOLUME_BAND`; nhóm ưu tiên lấy `target` của `FocusView` (§6.4) |

Gợi ý tăng tốc độ:
- **Điều kiện:** mục tiêu tăng cân, `rate = 0,25`, `level ≠ advanced`, PBF ≤ 15 (hoặc BMI < 23 khi không có InBody), và cân `below`/`losing`, hoặc `longWindow` kém.
- **Cách hiện:** hành động `setRate 0.5`, chỉ là một nút. Người dùng xác nhận qua luồng đổi mục tiêu sẵn có. Forge không tự đổi.

### 5.9 Cần đo, ghi thêm (`missing`)

Thứ tự theo những gì nó mở khóa:

| id | Khi | Mở khóa |
|---|---|---|
| `missing.wrist` | chưa có cổ tay | khung xương, mọi % tối đa |
| `missing.ankle` | nam, chưa có cổ chân | ngực, đùi, bắp chân; được xếp ngực có kém hay không |
| `missing.sites` | < 3 vòng trong {bắp tay, cổ, ngực, bắp chân} | so các vòng với nhau |
| `missing.thigh` | chưa có đùi | xem đùi so với khung (chỉ để xem) |
| `missing.scan_morning` | lần InBody gần nhất sau 10:00 và đang có tín hiệu tay–chân | xác nhận tay (hoặc chân) kém thật |
| `missing.weigh` | trượt cổng cân | nói được cân có đúng nhịp không |
| `missing.food` | trượt cổng ăn | nói được do ăn thiếu hay không |
| `missing.sleep` | trượt cổng ngủ | nói được giấc ngủ có đủ không |
| `missing.rescan` | luôn có khi đã có InBody | ngày so cơ, mỡ lần tới |

---

## 6. `packages/engine/src/focus.ts` — chọn nhóm ưu tiên

```ts
export const FOCUSABLE = [...MAJOR_MUSCLES, ...MINOR_MUSCLES] as const;
// chest, lats, upper_back, quads, hamstrings, glutes, side_delts, biceps, triceps, rear_delts, calves, abs
```

Hằng số, đặt trong `constants.ts`:

```ts
export const FOCUS = {
  maxMuscles: 3,
  bonus: PRIORITY_MUSCLE_BONUS, // 4
  rampBonus: 2,
  cap: { novice: 20, intermediate: 20, advanced: 25 }, // ≤ VOLUME_SOFT_CAP
  minSets: 2, // per focus exercise
  maxSets: 4,
  sessionSets: 22, // working sets per session, plyo not counted
  enterPoints: 2,
  exitPoints: 0,
  minBlockWeeks: 4,
  rampLookbackDays: 14,
  scanMaxAgeDays: 120,
  tapeMaxAgeDays: 35,
  // The tape gate of §5.3, not ENERGY.leanWhtr (0.5, the fat-high line of the progress verdict).
  tapeGatePbf: 15,
  tapeGateWhtr: 0.45,
  limbGapPct: 10,
  morningBeforeHour: 10,
} as const;
```

### 6.1 `lagSignals` (thuần)

```ts
export function lagSignals(x: {
  today: string; // only data dated before `today` is used (the caller filters for a replay)
  sex: Sex;
  heightCm: number;
  scans: readonly InBodyScan[];
  girths: Partial<Record<Site, readonly GirthLog[]>>;
  basePlanned: Partial<Record<Muscle, number>>;
}): {
  signals: LagSignal[];
  points: ReadonlyMap<Muscle, number>;
  pending: Array<{ muscle: Muscle; needs: Site[] }>;
  lastMeasured: string | null; // newest scan or comparable-site session day
};
```

**Nguồn 1, thước dây.** Chỉ nam, chỉ khi qua cổng săn chắc (§5.3) và có cổ tay.
- **Vòng xét:** {bắp tay, cổ, ngực, bắp chân} có `siteWindow(...) !== null` (§5.3). Mỗi vòng dùng cửa sổ của chính nó, nên đo thêm một vòng không làm vòng khác rơi ra. Ngực và bắp chân cần cổ chân đã đo.
- **Có ≥ 3 vòng:** `gap ≤ −6` → `clear`; `−6 < gap ≤ −3` → `possible`.
- **Đúng hai vòng {bắp tay, ngực}:** `d > 3,5` → ngực `clear`; `d < −13,4` → bắp tay `clear`.
- **Vòng ra nhóm cơ:**
  - bắp tay → `biceps` và `triceps`;
  - ngực → nhóm có `basePlanned` ít nhất trong {`chest`, `lats`, `upper_back`}, hòa thì `chest`;
  - bắp chân → `calves`;
  - cổ → không nhóm nào.
- **Chờ đo (`pending`):** ngực chỉ bị chặn vì thiếu cổ chân; hoặc chỉ có 1 vòng xét được.
- **Vai so với ngực → `side_delts`.** Chỉ nam, chỉ khi qua cổng săn chắc (§5.3). Không cần cổ tay hay cổ chân, vì tỉ số không dùng khung xương. Cần vai và ngực đều có `siteWindow(...) !== null`, mỗi vòng theo cửa sổ của chính nó.
  - `ratio = vai / ngực`: `ratio ≤ 1,124` → `clear` (độ chắc vừa); `ratio ≤ 1,138` → `possible` (độ chắc thấp); còn lại không có tín hiệu. Điểm như các tín hiệu thước dây khác (2 và 1).
  - Vai không vào `LAG_SITES` nên không đổi gap của vòng nào. `side_delts` vào `read` khi đủ hai vòng, dù có báo hay không.
  - Vai không bao giờ vào `pending`: để trống thì không hỏi gì, và tấm chọn ưu tiên chọn sẵn những nhóm đang chờ đo.
  - Một lần đo vai tính là một lần đo cho `lastMeasured` và `measuredSince`; nếu không, nhóm đã vào vì luật này không thể ra.

**Nguồn 2, InBody.**
- Lần đo mới nhất có đủ 5 vùng, ≤ 120 ngày.
- Chân − tay ≥ 10 → `biceps`, `triceps`.
- Tay − chân ≥ 10 → nhóm có `basePlanned` ít nhất trong {`quads`, `hamstrings`, `glutes`}, hòa thì `quads`.
- Mức: `clear` nếu đo trước 10:00, ngược lại `possible`. **Cả hai mức đều chỉ được 1 điểm.**
- Thân không bao giờ có tín hiệu (training-17 ✔).

**Điểm:** thước dây rõ 2, thước dây có thể 1, InBody 1. Cộng theo nhóm cơ. InBody một mình không bao giờ đạt 2.

**Nữ:** không có nguồn 1. Vì vậy Forge không tự chọn ưu tiên cho nữ; người dùng nữ tự chọn được. Ghi ở §17.

### 6.2 `chooseFocus`, `replayFocus` (chế độ tự động)

```ts
export interface FocusState {
  muscles: Array<{ muscle: Muscle; since: string }>; // since: the Monday it entered
}

export function chooseFocus(
  prev: FocusState,
  x: {
    monday: string;
    points: ReadonlyMap<Muscle, number>;
    basePlanned: Partial<Record<Muscle, number>>;
    /** A scan or a comparable-site tape session dated on/after `day` and before `monday`. */
    measuredSince: (day: string) => boolean;
    /** No focus exercise exists for the user's equipment. */
    excluded: ReadonlySet<Muscle>;
  },
): FocusState;

/** Every Monday from the program start to this week's, oldest first; data before each Monday only. */
export function replayFocus(
  mondays: readonly string[],
  at: (monday: string) => Parameters<typeof chooseFocus>[1],
): FocusState;
```

**Luật, đánh giá theo thứ tự ở mỗi thứ Hai:**
1. **Ra:**
   - Nhóm đang ưu tiên ra khi đủ cả ba: điểm ≤ 0; ≥ 4 tuần kể từ `since`; `measuredSince(since)`.
   - Nhóm trong `excluded` ra ngay.
   - Điểm 1 là vùng trễ: nhóm vẫn ở lại.
2. **Vào:** nhóm ngoài danh sách có điểm ≥ 2, xếp theo:
   1. điểm giảm dần;
   2. `basePlanned` tăng dần;
   3. thứ tự `FOCUSABLE`.

   Thêm cho tới khi đủ 3 nhóm, `since = monday`.
3. **Thay** (tối đa một nhóm mỗi tuần): đã đủ 3 nhóm, ứng viên tốt nhất có điểm ≥ 2 và cao hơn nhóm yếu nhất. Nhóm yếu nhất phải đã ≥ 4 tuần và có số đo mới sau `since` của nó.

- **Đau:** nhóm bị đánh dấu đau tuần này **không ra**. Tuần đó nó chỉ không có bài (`pain.skip_muscle`).
- **Tính lại từ đầu mỗi lần** (replay). Không lưu trạng thái tự động: dữ liệu đổi, ví dụ xóa một lần đo sai, thì lịch sử cũng đổi theo. Đây là hàm thuần nên dễ kiểm thử.

### 6.3 Chế độ và thứ tự xếp chỗ

| `profiles.focus_muscles` | Chế độ | Danh sách tuần này |
|---|---|---|
| `null` (mặc định) | `auto` | `replayFocus` |
| `{}` | `off` | rỗng |
| `{chest, triceps}`… (≤ 3) | `owner` | đúng danh sách đó, `since = focus_since` |

- Ở mọi chế độ, thứ tự xếp chỗ là: điểm hiện tại giảm dần → `basePlanned` tăng dần → thứ tự `FOCUSABLE`. Nhóm có bằng chứng mạnh hơn được chọn buổi trước.
- **Chế độ owner áp dụng từ buổi được dựng tiếp theo** [Claude]: chủ dự án muốn tập ngay. Tuần đang dở có thể nửa có ưu tiên, nửa không; như vậy không hại gì.
- **Khi bằng chứng không còn thấy nhóm do chủ dự án chọn** (điểm ≤ 0 sau khi có số đo mới): trang phân tích hiện "Forge không còn thấy {nhóm} kém" và nút "Bỏ khỏi ưu tiên". Forge **không** tự bỏ, vì lựa chọn của chủ dự án thắng.

### 6.4 `focusDose` và `FocusView`

```ts
/** 2 in the first week of a muscle's focus work or a week with a flag, else FOCUS.bonus. */
export function focusDose(x: {
  muscle: Muscle;
  monday: string;
  /** Done sessions of the FOCUS.rampLookbackDays before `monday`, with their plans and logs. */
  recent: ReadonlyArray<{ plan: PlannedSession; logs: readonly SetLog[] }>;
  sickWithin7: boolean; // a day marked ill in the 7 days before monday
  hardTwoOfThree: boolean; // 2 of the last 3 done sessions felt "hard" or sRPE ≥ 9 (as deloadDue)
  sleepMean7: number | null; // minutes, ≥ 3 nights logged, else null
}): 2 | 4;
```

**Liều 2 khi** có một trong các điều sau, ngược lại liều 4:
- trong 14 ngày trước thứ Hai, không buổi đã tập nào có bài `…:focus:{muscle}` được ghi hiệp làm việc. Gồm cả trường hợp quay lại sau nghỉ;
- `sickWithin7`;
- `hardTwoOfThree`;
- `sleepMean7 < 360` (training-16).

Đau ở nhóm đó không đổi liều: nhóm đó không có bài, như mọi bài.

```ts
export interface FocusPlacement { slotKey: string; muscle: Muscle; sets: number }

export interface FocusView {
  mode: "auto" | "owner" | "off";
  muscles: Array<{
    muscle: Muscle;
    source: "auto" | "owner";
    since: string;
    dose: 2 | 4;
    base: number; // fractional sets/week of the plan without focus
    target: number; // clamp(base + 4, band floor + 4, FOCUS.cap[level])
    planned: number; // this week, focus placed (dose applied)
    unmet: number; // whole sets short of target at full dose, 0 when met
    points: number; // Forge's evidence now
  }>;
  candidates: Array<{ muscle: Muscle; points: number; signals: LagSignal[] }>; // ≥ 1 point, not applied
  pending: Array<{ muscle: Muscle; needs: Site[] }>;
  placements: FocusPlacement[]; // this week, every slot of the template
}
```

---

## 7. Liều, xếp hiệp và `buildSession`

### 7.1 Mục tiêu tuần

- `B` = số hiệp phân số mỗi tuần của nhóm, tính từ `projectWeek` của mọi slot trong mẫu, với **đầu vào trung tính**.
- **Đầu vào trung tính** = `BuildSessionInput` của người dùng, nhưng:
  - `deloadReason: null`, `breakDays: null`, `afterIllness: false`, `easy: false`;
  - `stallActions: new Map()`, `plyoSessionsThisWeek: 0`, `hoursSinceLastSport: null`;
  - `painFlags: new Set()`;
  - `minutesAvailable` = phút trong hồ sơ;
  - không `focus`, không `shortSession`.
  - **Giữ** `equipment`, `lastExerciseForItem`, `catalog`, `level`, `moderateOnly`: bài thật của người dùng quyết định số phút thật.
- **Mục tiêu:** `T = clamp(B + 4, VOLUME_BAND[level][0] + 4, FOCUS.cap[level])`, tức 14–20 hiệp cho người mới và trung cấp, 16–25 cho người lâu năm.
- **Tuần liều 2:** mỗi nhóm chỉ giữ chỗ xếp đầu tiên, tối đa 2 hiệp. Nhờ vậy cặp (buổi, nhóm, bài) không đổi giữa tuần đầu và các tuần sau.

### 7.2 `allocateFocus` (thuần)

```ts
export function allocateFocus(x: {
  input: BuildSessionInput; // neutral (§7.1)
  focus: readonly Muscle[]; // ordered (§6.3), ≤ 3
  dose: ReadonlyMap<Muscle, 2 | 4>;
}): {
  placements: FocusPlacement[];
  rows: Array<{ muscle: Muscle; base: number; target: number; planned: number; unmet: number }>;
};
```

**Thuật toán:**
1. `week = projectWeek(neutral, mọi slot của mẫu theo thứ tự)`, rồi `V = fractionalSetsFromPlans(week)`.
2. Với từng nhóm `m` theo thứ tự:
   - `need = T_m − V_m`, trong đó `V_m` đã gồm phần phụ (0,5) do chỗ xếp của nhóm trước để lại.
   - **Buổi được xếp:**
     - `quads`, `hamstrings`, `glutes`: chỉ buổi chân (`lowerBody`);
     - `biceps`, `triceps`, `calves`, `abs`: mọi buổi;
     - `chest`, `lats`, `upper_back`, `side_delts`, `rear_delts`: chỉ buổi không phải chân.
   - **Thứ tự buổi:**
     1. số hiệp của `m` trong buổi tăng dần (rải ra nhiều buổi);
     2. phút còn trống giảm dần;
     3. thứ tự slot trong mẫu.
   - Với từng buổi, khi `need ≥ 1`:
     - Chọn bài: bài đầu tiên theo `focusMatches` và `focusRank` (§7.3), chưa có trong buổi. Đây đúng là bài `buildSession` sẽ chọn, nên phút tính trước khớp với buổi thật. Không có bài → bỏ qua buổi.
     - Bắt đầu với `k = min(4, max(2, ceil(need)))`. Giảm `k` dần cho tới khi đủ cả bốn điều kiện:
       - `estimateMinutes(buổi + bài × k) ≤ phút trong hồ sơ`;
       - `hiệp của m trong buổi + k ≤ 10`;
       - `V_m + k ≤ trần`;
       - `hiệp làm việc của buổi + k ≤ 22`.
     - `k < 2` → bỏ qua buổi. Ngược lại xếp vào, rồi `need −= k`.
   - Còn `need ≥ 1` → `unmet = ceil(need)`, lý do `focus.no_time`.
3. Áp liều (§7.1): nhóm liều 2 giữ chỗ xếp đầu tiên, `min(k, 2)` hiệp.

**Hệ quả:** `T` có thể vượt nửa hiệp tới một hiệp (vì `k ≥ 2`), nhưng luôn ≤ trần.

### 7.3 `buildSession`

Thêm vào `BuildSessionInput` (mặc định không có, nên test cũ không đổi):

```ts
  /** The week's focus (FocusView): placements of every slot, and the muscles; absent = none. */
  focus?: {
    muscles: readonly Muscle[];
    placements: readonly FocusPlacement[];
    rows: ReadonlyArray<{ muscle: Muscle; target: number; planned: number }>;
  };
  /** Asked for fewer minutes than the profile ("Buổi ngắn 25 phút"). */
  shortSession?: boolean;
```

Export thêm từ `builder.ts`, vì `focus.ts` import `builder.ts` chứ không ngược lại, để tránh vòng import:
- `estimateMinutes` và `restSecFor`: lần chạy thử của `allocateFocus` tính phút y như buổi thật;
- `focusMatches(m)`;
- `focusRank`.

`pick()` nhận thêm một tham số so sánh, mặc định là `byRank` như cũ.

Các bước mới:
- **Bước 6, cắt cho vừa giờ:** không đổi khi buổi đủ giờ. Khi `shortSession`: bài bổ trợ có `primary` thuộc `focus.muscles` được đối xử như bài core: rút còn 1 hiệp, **không bị bỏ**. Nhờ vậy buổi 25 phút không xóa bài tay trực tiếp của nhóm ưu tiên (training-7).
- **Bước 6a (mới, chỉ khi không phải `shortSession`):** với từng chỗ xếp của slot này, theo thứ tự:
  1. `itemKey` có dạng `<slotKey>:focus:<muscle>` (ví dụ `pull:focus:triceps`), `role: "accessory"`. Enum role của `sync.ts` đóng, nên không thêm role mới.
  2. `pick(itemKey, focusMatches(m), focusRank)`.
     - Gặp `pain.skip_muscle` hoặc `equipment.missing` → đưa lý do đó vào lý do của buổi, bỏ qua chỗ xếp.
     - `lastExerciseForItem` giữ bài cũ, nên bài của chỗ xếp không đổi qua các tuần. Bài đổi bằng SwapSheet được `chosen` giữ.
  3. `plan()` như mọi bài bổ trợ: `nextPrescription`, RIR mục tiêu của bài một khớp là 1.
  4. Lý do của bài: `{ ruleId: "focus.extra", params: { muscle, sets: planned, target } }`, trước các lý do kê tạ.
  5. Chèn ngay trước bài bổ trợ đầu tiên của buổi, sau bài chính và bài phụ. Bài ưu tiên đứng trước bài một khớp không ưu tiên.
  6. Khi `estimateMinutes > minutesAvailable`: rút bài ưu tiên vừa thêm dần về 2 hiệp; vẫn quá thì bỏ bài đó và thêm `focus.no_time { muscle, sets }`.
  7. Bài nền **không bao giờ** bị đụng tới ở bước này.
- **Bước 6b, 6c:** tuần tập nhẹ, quay lại sau nghỉ, "Tập nhẹ hơn" và chỉ tập vừa sức áp cho bài ưu tiên y như mọi bài. Ví dụ tuần tập nhẹ: 4 hiệp → `round(2,4) = 2`.
- **`isPlannedSession`** vẫn đúng: `itemKey` là chuỗi, role thuộc enum.

`focusMatches(m)`:
- `pattern === "isolation"`; riêng `abs` dùng `"core"`; riêng `lats` thêm `vertical_pull`, riêng `upper_back` thêm `horizontal_pull`;
- `primary` có `m`;
- `riskClass !== "A"`;
- đủ dụng cụ;
- không phải bài kéo nhảy.

`focusRank`:
1. `longLengthBias` trước;
2. `defaultRank`;
3. `id`.

### 7.4 Bất biến (test ở §14.3)

1. Ở phút trong hồ sơ, bỏ các bài `:focus:` khỏi plan có ưu tiên thì phần còn lại bằng plan không ưu tiên, so như sau:
   - các bài nền so từng trường (`itemKey`, `exerciseId`, `role`, `sets`, `restSec`, `reasons`), **bỏ qua `substitutes`**. Bước 7 loại mọi bài đã có trong buổi, kể cả bài ưu tiên, nên danh sách bài thay có thể khác;
   - lý do của buổi so sau khi bỏ `focus.*` và các `pain.skip_muscle`, `equipment.missing` do chỗ xếp ưu tiên sinh ra;
   - **không** so `estimatedMinutes`.
2. Buổi không vượt phút trong hồ sơ.
3. Mỗi nhóm ≤ 10 hiệp phân số mỗi buổi; mỗi buổi ≤ 22 hiệp làm việc; nhóm ưu tiên ≤ trần; mọi nhóm ≤ `VOLUME_HARD_CAP`.
4. Nhóm không ưu tiên chỉ đổi do phần phụ của bài ưu tiên: bay ngực cộng vai trước, cuốn tay cộng cẳng tay.
5. Không có bài trùng trong buổi. Không bài rủi ro A trong bài ưu tiên.
6. Mọi nhóm ưu tiên đều bị đau → plan bằng plan nền.

---

## 8. Theo dõi kết quả và leo thang (đợt 3)

**Kiểm đầu vào mỗi tuần.** Đọc lại checklist §5.7, cộng thêm hai điều:
- ≥ 80 % hiệp của nhóm ưu tiên ghi còn dư ≤ 3;
- đạm đủ ≥ 5/7 ngày.

**Phán sau ≥ 8 tuần của khối ưu tiên**, tính từ `since`; bỏ 3 tuần đầu của khối và của mỗi bước liều khi đọc vòng (phù cơ):

| Kết luận | Điều kiện |
|---|---|
| `working` | cân đúng nhịp, **và** có một trong hai: vòng của nhóm ưu tiên `up` theo `readGirths`; sức nâng tối đa (ước tính) của bài ưu tiên tăng ≥ cận dưới `E1RM_GAIN_PCT_4W[level]` mỗi 4 tuần |
| `inputs_missing` | một đầu vào chưa đạt. Phát hiện nêu đúng đầu vào đó; **không đổi giáo án** |
| `not_working` | đầu vào đạt ≥ 8 tuần, vòng `same`, bài ưu tiên chững (`detectStall`) |
| `too_early` | < 8 tuần |

**Thang leo thang khi `not_working`** (mỗi khối 4 tuần một bước, tại ranh giới sau tuần tập nhẹ; training-3, -20):
1. **Ăn dư:** cân ≥ +0,25 %/tuần. Check-in vốn đã làm việc này; phát hiện chỉ nhắc lại.
2. **Đạm:** ≥ 1,6 g/kg ≥ 5/7 ngày.
3. **Ngủ:** trung bình 7 ngày ≥ 7 giờ.
4. **Đi tập và gắng sức:** ≥ 80 % buổi; hiệp ưu tiên còn dư ≤ 3.
5. **Chỉ khi 1–4 đều đạt:** +2 hiệp/tuần cho nhóm đó (`target += 2`, ≤ 30 % số hiệp trước, ≤ trần). Cột trạng thái không cần: số bước leo được tính lại bằng replay các ranh giới 4 tuần.
6. **Đã tới trần mà vẫn đứng:** giữ số hiệp, đổi bài ưu tiên sang bài kế tiếp theo `focusRank`. Bài đổi bắt đầu bằng hiệp thử tạ.

**Không bao giờ thêm hiệp khi cân `below` hoặc `losing`** (training-14).

---

## 9. Thẻ "Vì sao?" mới

Thêm vào `ALL_RULE_IDS` (`domain.ts`) và `BY_RULE` (`evidence.ts`). TypeScript bắt buộc mỗi id có thẻ.
- Tham số chỉ là số, hoặc `muscle`, mà `show()` đã dịch sẵn. Không có tham số chữ tự do.
- Nguồn mới thêm vào `evidence.ts` như các `Source` hiện có.
- Mỗi DOI/PMID được kiểm lại trên Crossref và PubMed trước khi thêm, theo lệ của file.
- Câu nào chứa `{param}` sẽ bị `explain` bỏ khi thiếu tham số đó; câu không có tham số phải đúng với mọi chỗ gọi.

```ts
// New sources (strength as in §2). citationEn where citation has Vietnamese words.
export const GRANT_1980: Source = { citation: "Grant JP 1980, Handbook of Total Parenteral Nutrition (bảng in lại trong Vaziri Y et al. 2015, Iran J Public Health)", citationEn: "Grant JP 1980, Handbook of Total Parenteral Nutrition (table reprinted in Vaziri Y et al. 2015, Iran J Public Health)", strength: "heuristic" };
export const MEDLINEPLUS_FRAME: Source = { citation: "MedlinePlus 2024, Calculating body frame size (US National Library of Medicine)", strength: "heuristic" };
export const PETERS_ESTON_1993: Source = { citation: "Peters DM, Eston R 1993, J Sports Sci", pmid: "8450591", strength: "weak" };
export const BUTT: Source = { citation: "Butt C, Your Maximum Muscular Bodyweight and Measurements (weightrainer.net, chưa bình duyệt)", citationEn: "Butt C, Your Maximum Muscular Bodyweight and Measurements (weightrainer.net, not peer reviewed)", strength: "heuristic" };
export const KOURI_1995: Source = { citation: "Kouri EM et al. 1995, Clin J Sport Med", pmid: "7496846", strength: "moderate" };
export const KIM_2026: Source = { citation: "Kim H et al. 2026, Nutrients (KNHANES, InBody 970)", pmid: "42074983", strength: "moderate" };
export const CHEN_2020: Source = { citation: "Chen LK et al. 2020, J Am Med Dir Assoc (AWGS 2019)", pmid: "32033882", strength: "strong" };
export const DO_2025: Source = { citation: "Do KT et al. 2025, J Cachexia Sarcopenia Muscle (Vietnam Osteoporosis Study)", pmid: "39790036", strength: "moderate" };
export const LING_2011: Source = { citation: "Ling CH et al. 2011, Clin Nutr", pmid: "21555168", strength: "moderate" };
export const SCHOENFELD_2020_BIA: Source = { citation: "Schoenfeld BJ et al. 2020, J Strength Cond Res", pmid: "29927888", strength: "moderate" };
export const MCLESTER_2020: Source = { citation: "McLester CN et al. 2020, J Clin Densitom", pmid: "30472111", strength: "moderate" };
export const BOSHNJAKU_2021: Source = { citation: "Boshnjaku A et al. 2021, Data Brief", pmid: "33889693", strength: "moderate" };
export const TINSLEY_2017: Source = { citation: "Tinsley GM et al. 2017, Med Sci Sports Exerc", pmid: "27875499", strength: "moderate" };
export const INBODY_270: Source = { citation: "InBody270 User's Manual và trang giải thích kết quả InBody 270 (tài liệu của hãng)", citationEn: "InBody270 User's Manual and InBody 270 result-sheet page (manufacturer documents)", strength: "heuristic" };
export const WATSON_2015: Source = { citation: "Watson NF et al. 2015, Sleep (AASM/SRS)", pmid: "26039963", strength: "strong" };
export const HUBAL_2005: Source = { citation: "Hubal MJ et al. 2005, Med Sci Sports Exerc", pmid: "15947721", strength: "moderate" };
export const MAEO_2023: Source = { citation: "Maeo S et al. 2023, Eur J Sport Sci", strength: "moderate" };
export const ANSUR_FORGE = forge(
  "chênh lệch bình thường giữa các vòng và cổ chân ước tính, Forge tự tính trên số đo công khai của quân đội Mỹ (ANSUR II, 4.082 nam)",
  "normal gaps between sites and the ankle estimate, Forge's own analysis of public US Army measurements (ANSUR II, 4,082 men)",
);
```

```ts
"focus.extra": {
  titleVi: "Thêm hiệp cho nhóm ưu tiên",
  bodyVi:
    "Bài này được thêm vì {muscle} đang là nhóm ưu tiên của bạn. " +
    "Tuần này {muscle} có {sets} hiệp, mục tiêu là {target} hiệp mỗi tuần. " +
    "Hiệp thêm chỉ nằm trong phần thời gian còn trống của buổi; các nhóm cơ khác giữ nguyên số hiệp. " +
    "Tuần đầu chỉ thêm khoảng 2 hiệp, tuần sau mới thêm đủ, để cơ quen dần. " +
    "Tập nhiều hiệp hơn thường giúp cơ to hơn, nhưng mỗi hiệp thêm giúp ít hơn hiệp trước.",
  detailVi:
    "Mục tiêu của nhóm ưu tiên là số hiệp đang có cộng 4, ít nhất 14 và nhiều nhất 20 hiệp mỗi tuần (người tập lâu năm: 16 đến 25). " +
    "Một buổi không quá 10 hiệp cho một nhóm cơ và không quá 22 hiệp tất cả. " +
    "Bài thêm là bài một khớp, ưu tiên bài kéo giãn cơ khi hạ tạ, như duỗi tay sau qua đầu. " +
    "Khi bạn ốm trong 7 ngày qua, ngủ dưới 6 tiếng hoặc mấy buổi gần đây rất mệt, Forge chỉ thêm 2 hiệp. " +
    "Buổi ngắn bạn tự chọn thì không thêm bài, nhưng bài có sẵn của nhóm ưu tiên vẫn được giữ ít nhất 1 hiệp.",
  titleEn: "Extra sets for a priority muscle",
  bodyEn:
    "This exercise was added because your {muscle} is a priority right now. " +
    "This week your {muscle} gets {sets} sets, against a goal of {target} sets a week. " +
    "Extra sets only go into the spare time in a workout; every other muscle keeps its sets. " +
    "The first week adds only about 2 sets and the next week adds the rest, so the muscle gets used to it. " +
    "More sets usually mean more growth, but each extra set adds less than the one before.",
  detailEn:
    "A priority muscle's goal is its current sets plus 4, at least 14 and at most 20 sets a week (long-time lifters: 16 to 25). " +
    "One workout gives a muscle no more than 10 sets and no more than 22 sets in all. " +
    "The extra exercise works one joint and favors a stretch at the bottom, like an overhead triceps extension. " +
    "If you were ill in the last 7 days, slept under 6 hours or recent workouts felt very hard, Forge adds only 2 sets. " +
    "A short workout you choose adds no exercise, but the priority muscle's usual exercise keeps at least 1 set.",
  sources: [
    PELLAND,
    CURRIER_2026,
    MAEO_2023,
    forge(
      "nhóm ưu tiên: số hiệp đang có cộng 4, trong khoảng 14 đến 20 mỗi tuần (16 đến 25 với người tập lâu năm); tuần đầu cộng 2; tối đa 10 hiệp mỗi nhóm và 22 hiệp mỗi buổi",
      "priority muscle: current sets plus 4, within 14 to 20 a week (16 to 25 for long-time lifters); plus 2 in the first week; at most 10 sets per muscle and 22 sets per workout",
    ),
  ],
},
"focus.no_time": {
  titleVi: "Chưa đủ thời gian cho nhóm ưu tiên",
  bodyVi:
    "Các buổi tuần này đã kín thời gian, nên nhóm ưu tiên chưa được thêm đủ hiệp. " +
    "{muscle} còn thiếu {sets} hiệp so với mục tiêu. " +
    "Forge không bớt hiệp của nhóm cơ khác để lấy chỗ. " +
    "Muốn đủ, chọn buổi dài hơn trong Cài đặt.",
  titleEn: "Not enough time for a priority muscle",
  bodyEn:
    "This week's workouts are full, so the priority muscle didn't get all its extra sets. " +
    "Your {muscle} is {sets} sets short of its goal. " +
    "Forge doesn't take sets from other muscles to make room. " +
    "To get the full amount, pick longer workouts in Settings.",
  sources: [forge("không bớt hiệp của nhóm khác để lấy chỗ cho nhóm ưu tiên", "never take sets from other muscles to make room for a priority muscle")],
},
"focus.choose": {
  titleVi: "Forge chọn nhóm ưu tiên thế nào",
  bodyVi:
    "Nhóm ưu tiên là nhóm cơ đang kém hơn phần còn lại của cơ thể bạn, nên được thêm hiệp. " +
    "Forge xét hai nguồn: số đo thước dây so với khung xương, và phần cơ tay, chân trên máy InBody. " +
    "Máy InBody một mình không đủ để thêm hiệp, vì số của từng vùng lệch nhiều và đổi theo giờ đo. " +
    "Một nhóm được ưu tiên khi thước dây cho thấy rõ nhóm đó kém, hoặc khi cả thước dây và InBody cùng cho thấy. " +
    "Bạn cũng có thể tự chọn tối đa 3 nhóm; khi đó Forge làm theo lựa chọn của bạn. " +
    "Nhóm Forge tự chọn được giữ ít nhất 4 tuần và chỉ thôi ưu tiên khi số đo mới cho thấy đã bắt kịp.",
  titleEn: "How Forge picks priority muscles",
  bodyEn:
    "A priority muscle is one that lags the rest of your body, so it gets extra sets. " +
    "Forge looks at two sources: your tape measurements against your frame, and arm and leg muscle on the InBody scale. " +
    "The InBody scale alone isn't enough to add sets, because its per-part numbers vary a lot and change with the time of day. " +
    "A muscle becomes a priority when the tape clearly shows it lagging, or when the tape and the InBody both point to it. " +
    "You can also pick up to 3 muscles yourself; Forge then follows your choice. " +
    "A muscle Forge picks stays a priority for at least 4 weeks and only stops when new measurements show it has caught up.",
  sources: [SCHOENFELD_2020_BIA, LING_2011, ANSUR_FORGE, forge("cần 2 điểm để vào ưu tiên: thước dây rõ 2, thước dây có thể 1, InBody 1; tối đa 3 nhóm; giữ ít nhất 4 tuần", "2 points to become a priority: clear tape 2, possible tape 1, InBody 1; at most 3 muscles; kept at least 4 weeks")],
},
"body.frame": {
  titleVi: "Khung xương",
  bodyVi:
    "Forge ước tính khung xương từ cổ tay so với chiều cao: cổ tay nhỏ so với chiều cao là khung nhỏ. " +
    "Chiều cao của bạn chia cho cổ tay được {ratio}. " +
    "Với nam, trên 10,4 là khung nhỏ, từ 9,6 đến 10,4 là vừa, dưới 9,6 là lớn; với nữ là trên 11 và dưới 10,1. " +
    "Forge chỉ gọi tên khung khi bảng cổ tay của Thư viện Y khoa Mỹ cũng xếp như vậy. " +
    "Khung xương chỉ để mô tả: Forge không dùng nó để đổi calo, đạm hay cân nặng nên có.",
  detailVi:
    "Cách tính này dựa trên kinh nghiệm lâm sàng, chưa được kiểm chứng bằng kết quả sức khỏe. " +
    "Trong các nghiên cứu, nó xếp nhiều người vào khung nhỏ hơn cách đo bề ngang khuỷu tay. " +
    "Cách đo cổ tay: thước sát dưới cục xương nhô ở cổ tay, phía bàn tay.",
  titleEn: "Body frame",
  bodyEn:
    "Forge estimates your frame from your wrist against your height: a small wrist for your height means a small frame. " +
    "Your height divided by your wrist is {ratio}. " +
    "For men, above 10.4 is a small frame, 9.6 to 10.4 medium and under 9.6 large; for women the marks are 11 and 10.1. " +
    "Forge only names your frame when the US National Library of Medicine wrist chart agrees. " +
    "Frame size only describes you: Forge never uses it to change calories, protein or a weight you should be.",
  detailEn:
    "This method comes from clinical practice and hasn't been checked against health outcomes. " +
    "In studies it rates more people as small-framed than measuring elbow width does. " +
    "How to measure your wrist: tape just below the bony bump on the hand side.",
  sources: [GRANT_1980, MEDLINEPLUS_FRAME, PETERS_ESTON_1993],
},
"body.potential": {
  titleVi: "Mức tối đa theo khung xương",
  bodyVi:
    "Forge ước tính vòng bắp tay, ngực, cổ, đùi và bắp chân lớn nhất mà người tập tự nhiên có khung xương như bạn thường đạt khi đã rất săn chắc. " +
    "Công thức lấy từ số đo của khoảng 300 người tập thể hình không dùng chất cấm, dựa trên chiều cao, cổ tay và cổ chân. " +
    "Đây là mức của những người giỏi nhất, không phải mức ai cũng đạt: đạt 90% đã đẹp như người mẫu thể hình, 95% là mục tiêu cả đời. " +
    "Con số chỉ đúng khi mỡ thấp, dưới khoảng 15%; mỡ cao hơn làm phần trăm cao lên. " +
    "Khung nhỏ không cản việc tăng cơ: nó chỉ làm mức tối đa thấp hơn người khung to cùng chiều cao.",
  detailVi:
    "Công thức chưa được đăng trên tạp chí khoa học và kém chính xác nhất ở người có cổ tay rất nhỏ hay rất lớn so với chiều cao. " +
    "Hai vòng chênh nhau dưới 5 điểm phần trăm coi như ngang nhau. " +
    "Cẳng tay không được so, vì Forge đo cẳng tay khi thả lỏng còn công thức đo khi nắm chặt tay. " +
    "Khi chưa có số đo cổ chân, Forge ước tính cổ chân từ cổ tay và chiều cao theo số đo của quân đội Mỹ và ghi rõ là ước tính. " +
    "Người tập tự nhiên giỏi nhất hiếm khi vượt chỉ số khối nạc khoảng 25 (đã quy về chiều cao 1,8 m), và công thức này cho mức gần như vậy.",
  titleEn: "Your ceiling for your frame",
  bodyEn:
    "Forge estimates the largest arm, chest, neck, thigh and calf that a drug-free lifter with your frame usually reaches when very lean. " +
    "The formula comes from about 300 drug-free bodybuilders and uses your height, wrist and ankle. " +
    "It's the level of the very best, not what everyone reaches: 90% already looks like a fitness model and 95% is a lifetime goal. " +
    "The numbers only hold when body fat is low, under about 15%; more fat pushes the percentages up. " +
    "A small frame doesn't stop you building muscle: it only puts your ceiling below that of a bigger-boned man of the same height.",
  detailEn:
    "The formula hasn't been published in a scientific journal and is least accurate for wrists very small or very large for one's height. " +
    "Two sites less than 5 percentage points apart count as equal. " +
    "The forearm isn't compared, because Forge measures it relaxed while the formula measures it with a clenched fist. " +
    "Until you measure your ankle, Forge estimates it from your wrist and height using US Army measurements and marks it as an estimate. " +
    "The best drug-free lifters rarely go past a lean-mass index of about 25 (adjusted to 1.8 m), and this formula lands close to that.",
  sources: [BUTT, KOURI_1995, ANSUR_FORGE],
},
"body.balance": {
  titleVi: "Nhóm cơ nào đang kém",
  bodyVi:
    "Forge so từng vòng với mức tối đa theo khung xương của chính bạn, rồi trừ đi chênh lệch mà hầu hết đàn ông đều có, ví dụ bắp tay thường thấp hơn cổ. " +
    "Vòng nào thấp hơn trung bình các vòng khác từ 6 điểm trở lên là đang kém rõ, từ 3 đến 6 điểm là có thể đang kém. " +
    "Cần đo ít nhất 3 trong 4 vòng: bắp tay, cổ, ngực, bắp chân; nếu mới có bắp tay và ngực thì Forge so riêng hai vòng này. " +
    "Nếu bạn đo cả vòng vai (không bắt buộc), Forge chia vai cho ngực rồi so với 336 đàn ông săn chắc trong số đo của quân đội Mỹ: đây là phép so với số đông, không phải một chuẩn đẹp. " +
    "Trên máy InBody, cơ tay thấp hơn cơ chân từ 10 điểm trở lên cũng là dấu hiệu tay kém, nhưng chỉ dùng để xác nhận. " +
    "Số từng vùng của InBody so với cân nặng hiện tại chứ không so với mức tốt nhất, và đo buổi tối thì nước dồn xuống chân nên chân đọc cao hơn.",
  titleEn: "Which muscles lag",
  bodyEn:
    "Forge compares each site with the ceiling for your own frame, then removes the gaps almost every man has, such as arms usually reading lower than the neck. " +
    "A site 6 or more points below the average of the others clearly lags; 3 to 6 points means it may lag. " +
    "It needs at least 3 of 4 sites: arm, neck, chest, calf; with only arm and chest, Forge compares those two directly. " +
    "If you also measure your shoulders (optional), Forge divides them by your chest and compares that with 336 lean men in US Army measurements: a comparison with other men, not a beauty target. " +
    "On the InBody scale, arm muscle 10 or more points below leg muscle is also a sign that the arms lag, but it only confirms. " +
    "InBody's per-part numbers compare with your current weight, not with a best level, and in the evening body water settles in the legs, so they read higher.",
  sources: [ANSUR_FORGE, INBODY_270, LING_2011, SCHOENFELD_2020_BIA],
},
"body.muscle_mass": {
  titleVi: "Lượng cơ so với người cùng tuổi",
  bodyVi:
    "Chỉ số khối nạc (FFMI) là phần không phải mỡ chia cho bình phương chiều cao, để so người cao thấp khác nhau. " +
    "Của bạn là {ffmi}, cao hơn khoảng {pct}% nam cùng tuổi đo bằng máy InBody trong một nghiên cứu toàn quốc ở Hàn Quốc. " +
    "Chỉ số cơ tay chân (SMI) của bạn là {smi} kg/m²; các bác sĩ châu Á dùng mức 7,0 ở nam để báo thiếu cơ ở người lớn tuổi, nên với người trẻ đây chỉ là mức sàn. " +
    "Bảng của người Việt đo bằng máy khác, nên Forge chỉ so gần đúng.",
  titleEn: "Muscle compared with people your age",
  bodyEn:
    "The lean-mass index (FFMI) is everything that isn't fat divided by height squared, so people of different heights can be compared. " +
    "Yours is {ffmi}, above about {pct}% of men your age measured on InBody scales in a national Korean study. " +
    "Your limb muscle index (SMI) is {smi} kg/m²; Asian doctors use 7.0 in men to flag low muscle in older adults, so for a young man it's only a floor. " +
    "The Vietnamese table was measured on a different machine, so Forge compares only roughly.",
  sources: [KOURI_1995, KIM_2026, CHEN_2020, DO_2025],
},
"body.scan_change": {
  titleVi: "So hai lần đo InBody",
  bodyVi:
    "Máy InBody đo bằng dòng điện qua nước trong cơ thể, nên một bữa ăn, một buổi tập hay giờ đo cũng làm số cơ và mỡ đổi. " +
    "Forge chỉ coi một thay đổi là thật khi nó lớn hơn sai số của máy: cơ xương từ 1,4 kg, khối nạc và mỡ từ 2 kg, tỉ lệ mỡ từ 2,8 điểm. " +
    "Nhỏ hơn mức đó nhưng từ khoảng hai phần ba trở lên thì là có thể. " +
    "Muốn so cho đúng, đo buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, trên cùng một máy, và cách nhau khoảng 12 tuần. " +
    "Kết quả InBody không bao giờ tự đổi calo hay số hiệp: Forge dùng cân, thước dây và sức nâng cho việc đó.",
  titleEn: "Comparing two InBody scans",
  bodyEn:
    "The InBody scale measures with a current through your body water, so a meal, a workout or the time of day moves the muscle and fat numbers. " +
    "Forge only counts a change as real when it's bigger than the scale's error: skeletal muscle from 1.4 kg, lean mass and fat from 2 kg, body fat from 2.8 points. " +
    "Smaller than that but at least about two thirds of it counts as possible. " +
    "For a fair comparison, scan in the morning before 10, before eating or training, after using the toilet, on the same device, about 12 weeks apart. " +
    "An InBody result never changes calories or sets by itself: Forge uses your weight, tape and strength for that.",
  sources: [BOSHNJAKU_2021, MCLESTER_2020, TINSLEY_2017, INBODY_270],
},
"body.gain_cause": {
  titleVi: "Vì sao chưa lên cơ",
  bodyVi:
    "Để tăng cơ cần đủ bốn thứ: cân tăng đều mỗi tuần, đủ đạm, ngủ đủ, và đi tập đủ buổi với mức tạ tăng dần. " +
    "Forge xét theo đúng thứ tự đó, vì ăn thiếu ảnh hưởng nhiều nhất: ăn ít hơn mức giữ cân khoảng 500 kcal mỗi ngày đủ xóa phần cơ tăng thêm khi tập. " +
    "Nhật ký ăn thường ghi thiếu, nên Forge chỉ nói do ăn thiếu khi cân cũng cho thấy như vậy. " +
    "Trước khi nêu lý do, Forge cần ít nhất 4 ngày ghi ăn và 4 đêm ghi ngủ mỗi tuần trong 2 tuần, và 16 lần cân trong 4 tuần. " +
    "Forge không hứa tăng bao nhiêu kg cơ, vì cùng một cách tập, người này tăng nhiều hơn người kia gấp nhiều lần. " +
    "Forge bảo đảm phần làm được: đủ hiệp, đủ buổi, tạ tăng dần, calo chỉnh theo cân mỗi tuần, và kiểm tra lại sau 8 đến 12 tuần.",
  titleEn: "Why you're not gaining muscle yet",
  bodyEn:
    "Building muscle takes four things: weight going up steadily each week, enough protein, enough sleep, and showing up to every workout with the weights going up. " +
    "Forge checks them in that order, because eating too little matters most: about 500 kcal a day under maintenance is enough to cancel the muscle lifting would add. " +
    "Food logs usually miss things, so Forge only blames eating too little when your weight agrees. " +
    "Before naming a reason, Forge needs at least 4 days of food logs and 4 nights of sleep logs a week for 2 weeks, and 16 weigh-ins in 4 weeks. " +
    "Forge doesn't promise a number of kilograms, because on the same program one person gains many times more than another. " +
    "Forge guarantees what it can control: enough sets, every session, weights going up, calories steered by your weight each week, and a check after 8 to 12 weeks.",
  sources: [MURPHY, MORTON_2018, WATSON_2015, HUBAL_2005, BURROWS_2019, HALL_CHOW],
},
```

`explain.ts`: không phải đổi gì. `show()` đã xử lý `muscle` và số. Thẻ nào không có `titleEn` thì không hiện tiếng Anh, nhưng mọi thẻ trên đều có.

---

## 10. Lời trên màn (các phát hiện)

Quy tắc lời:
- Tiêu đề không có chữ số.
- Câu đầu tiên của thân luôn không có số. Dưới Ẩn số, các câu có số bị bỏ theo kiểu `withoutNumbers`, và câu đầu vẫn tự đứng được.
- Độ chắc thấp thì mở bằng "Có thể".
- Không dùng chữ nào trong `JARGON` (`note.ts`):
  - "mức giữ cân" thay cho cách gọi bị cấm;
  - "tuần tập nhẹ" thay cho chữ tiếng Anh;
  - "còn dư mấy lần" thay cho viết tắt;
  - "cân trung bình" thay cho chữ bị cấm.
- `{dir}` là "tăng" hoặc "giảm" (bản tiếng Anh: "up"/"down").
- **Tên nhóm cơ và tên vòng:** engine tự viết câu, như `inbody.ts`, nhưng không được import `@forge/content`, vì content phụ thuộc engine. Vì vậy:
  - chuyển `MUSCLE_VI` và `MUSCLE_EN` từ `content/explain.ts` vào `engine/domain.ts`; `explain.ts` import lại từ engine;
  - `analysis.ts` có bảng tên riêng cho 5 vòng nó nhắc: bắp tay, cổ, ngực, đùi, bắp chân, cả vi lẫn en. `{Site}` là tên viết hoa chữ đầu.

### 10.1 Khung, tiềm năng, lượng cơ

```ts
const COPY = {
  allFine: { vi: "Các chỉ số đều ổn: cứ tập và ăn như hiện tại.", en: "Everything looks fine: keep training and eating as you are." },
  "frame.size": {
    title: { vi: "Khung xương nhỏ", en: "Small frame" }, // "vừa"/"lớn": "Khung xương vừa"/"Khung xương lớn"
    body: {
      vi: "Cổ tay nhỏ so với chiều cao nên khung xương của bạn thuộc loại nhỏ. Chiều cao {height} cm chia cổ tay {wrist} cm được {ratio}, trên mức 10,4 của khung nhỏ; bảng của Thư viện Y khoa Mỹ cũng xếp cổ tay {wrist} cm là nhỏ. Khung nhỏ không cản việc tăng cơ: nó chỉ làm mức tối đa của bạn thấp hơn người khung to cùng chiều cao.",
      en: "Your wrist is small for your height, so your frame is small. {height} cm divided by a {wrist} cm wrist is {ratio}, above the 10.4 that marks a small frame; the US National Library of Medicine chart also rates a {wrist} cm wrist as small. A small frame doesn't stop you building muscle: it only puts your ceiling below that of a bigger-boned man of the same height.",
    },
  },
  "frame.unclear": {
    title: { vi: "Khung xương khó xếp", en: "Frame hard to classify" },
    body: { vi: "Hai cách tính khung xương cho kết quả khác nhau, nên Forge không gọi tên khung của bạn.", en: "The two frame methods disagree, so Forge doesn't name your frame." },
  },
  "frame.remeasure": {
    title: { vi: "Nên đo lại cổ tay", en: "Measure your wrist again" }, // or "cổ chân"/"ankle"
    body: { vi: "Lần đo mới lệch khá xa các lần trước, nên Forge chưa dùng nó. Lần mới {cm} cm, các lần trước khoảng {median} cm.", en: "The new reading is well off your earlier ones, so Forge isn't using it yet. New {cm} cm, earlier about {median} cm." },
  },
  "potential.site": {
    // site names from SITE_SHORT_VI; band words: "còn nhiều chỗ để lớn" (< 90), "đã gần mức người mẫu thể hình" (90–95), "đã ở mức rất cao" (≥ 95)
    title: { vi: "{Site} còn nhiều chỗ để lớn", en: "Plenty of room for your {site}" },
    body: {
      vi: "So với mức tối đa theo khung xương, {site} còn nhiều chỗ để lớn. {Site} {now} cm, bằng khoảng {pct}% mức tối đa {max} cm của người tập tự nhiên có khung như bạn. Đích dài hạn 90% là khoảng {t90} cm.",
      en: "Against the ceiling for your frame, your {site} has plenty of room to grow. Your {site} is {now} cm, about {pct}% of the {max} cm a drug-free lifter with your frame reaches. A long-term goal of 90% is about {t90} cm.",
    },
    estimated: { vi: " Mức tối đa này là ước tính vì chưa có số đo cổ chân: khoảng {pctLow}–{pctHigh}%.", en: " This ceiling is an estimate because your ankle isn't measured yet: about {pctLow}–{pctHigh}%." },
    fatInflated: { vi: " Mỡ đang cao hơn khoảng 15%, nên phần trăm này tính cả mỡ.", en: " Body fat is above about 15%, so this percentage includes fat." },
  },
  "potential.lbm": {
    title: { vi: "Khối nạc còn xa mức tối đa", en: "Lean mass well below your ceiling" },
    body: { vi: "Khối nạc, tức phần không phải mỡ, của bạn còn xa mức tối đa theo khung xương. Khối nạc {ffm} kg, bằng khoảng {pct}% mức tối đa ước tính {max} kg ở cùng tỉ lệ mỡ.", en: "Your lean mass, everything that isn't fat, is well below the ceiling for your frame. Lean mass {ffm} kg, about {pct}% of an estimated ceiling of {max} kg at the same body fat." },
  },
  "potential.check": {
    title: { vi: "Kiểm tra lại cổ tay và cổ chân", en: "Check your wrist and ankle" },
    body: { vi: "Mức tối đa tính ra cao bất thường, thường do đo nhầm cổ tay hoặc cổ chân. Hãy đo lại hai vòng này theo hướng dẫn.", en: "The ceiling came out unusually high, usually from a wrong wrist or ankle reading. Measure both again following the guide." },
  },
  "mass.ffmi": {
    title: { vi: "Lượng cơ dưới trung bình", en: "Below-average muscle" }, // by band: "rất thấp", "dưới trung bình", "trung bình", "trên trung bình", "rất cao"
    body: { vi: "So với nam cùng tuổi, lượng cơ của bạn dưới trung bình. Chỉ số khối nạc (FFMI) {ffmi}, cao hơn khoảng {pct}% nam {ages} tuổi đo bằng máy InBody. Để lên mức giữa cần thêm khoảng {toP50} kg nạc, lên mức khá cần thêm khoảng {toP75} kg.", en: "Compared with men your age, your muscle is below average. Lean-mass index (FFMI) {ffmi}, above about {pct}% of men aged {ages} measured on InBody. Reaching the middle takes about {toP50} kg more lean mass, the upper quarter about {toP75} kg." },
  },
  "mass.smi": {
    title: { vi: "Cơ tay chân ở mức trung bình", en: "Average limb muscle" },
    body: { vi: "Cơ tay chân của bạn ở khoảng giữa của nam Việt Nam cùng tuổi. Chỉ số cơ tay chân (SMI) {smi} kg/m², gần mức giữa ({p50}) của nam {ages} tuổi trong một nghiên cứu ở Việt Nam, và trên mức sàn {floor} dùng cho người lớn tuổi.", en: "Your limb muscle sits around the middle for Vietnamese men your age. Limb muscle index (SMI) {smi} kg/m², near the middle ({p50}) for men aged {ages} in a Vietnamese study, and above the {floor} floor used for older adults." },
  },
  "mass.fat": {
    title: { vi: "Mỡ thấp", en: "Low body fat" },
    body: { vi: "Bạn đang khá săn chắc, nên tăng thêm một ít mỡ khi tăng cân là bình thường. Mỡ {pbf}%, thấp hơn mức thường gặp (khoảng {expected}%) ở nam châu Á có cùng chỉ số BMI; máy InBody coi {low}–{high}% là bình thường. Mỡ nội tạng mức {vfl}.", en: "You're quite lean, so gaining a little fat as your weight rises is normal. Body fat {pbf}%, below the usual (about {expected}%) for Asian men of your BMI; InBody calls {low}–{high}% normal. Visceral fat level {vfl}." },
  },
} as const;
```

### 10.2 Cân đối và thay đổi

```ts
const COPY_2 = {
  "balance.limbs": {
    title: { vi: "Có thể tay đang kém chân", en: "Your arms may lag your legs" }, // morning scan: "Tay đang kém chân"
    body: {
      vi: "Trên máy InBody, cơ tay thấp hơn cơ chân khá rõ. Cơ tay khoảng {arms}%, chân {legs}% so với mức máy tính cho cân nặng của bạn, chênh {gap} điểm.",
      en: "On the InBody scale, arm muscle reads clearly lower than leg muscle. Arms about {arms}%, legs {legs}% of what the device expects for your weight, a gap of {gap} points.",
    },
    evening: { vi: " Lần đo vào buổi tối nên một phần có thể do nước dồn xuống chân. Lần sau đo buổi sáng trước 10 giờ để Forge xác nhận.", en: " The scan was in the evening, so part of it may be body water settling in the legs. Scan before 10 in the morning next time so Forge can confirm." },
  },
  "balance.sides": {
    title: { vi: "Hai bên trái phải cân đối", en: "Left and right are balanced" },
    body: { vi: "Hai bên trái phải gần như bằng nhau. Tay lệch khoảng {arm}%, chân lệch khoảng {leg}%, đều dưới mức máy coi là lệch.", en: "Your left and right sides are about even. Arms differ by about {arm}% and legs by about {leg}%, both under what the device calls uneven." },
  },
  "balance.tape.chest_pending": {
    title: { vi: "Có thể ngực đang kém nhất", en: "Your chest may lag most" },
    body: {
      vi: "So với khung xương, vòng ngực có vẻ thấp hơn bắp tay nhiều hơn mức thường gặp, nhưng Forge cần số đo cổ chân để chắc. Nếu cổ chân của bạn từ khoảng {ankle} cm trở lên, ngực thấp hơn bắp tay nhiều hơn 95 trên 100 đàn ông, tức ngực và lưng là phần kém nhất. Vòng ngực đo dưới nách gồm cả cơ ngực và cơ lưng hai bên.",
      en: "Against your frame, your chest seems to trail your arms more than usual, but Forge needs your ankle measurement to be sure. If your ankle is about {ankle} cm or more, your chest trails your arms more than in 95 of 100 men, which makes chest and back your weakest area. A chest tape under the armpits takes in both the chest and the muscles of the upper back.",
    },
  },
  "balance.tape.shoulder": {
    title: { vi: "Vai đang kém hơn ngực", en: "Your shoulders lag your chest" }, // possible: "Có thể vai đang kém hơn ngực"
    body: {
      vi: "So với vòng ngực, vòng vai của bạn thấp hơn mức thường gặp ở đàn ông săn chắc. Vai bằng khoảng {ratio} lần ngực; trong nhóm săn chắc ở số đo của quân đội Mỹ, thường gặp là khoảng {median} lần, và cứ 100 người có chưa tới 5 người thấp như vậy. Đây là phép so với số đông, không phải một chuẩn đẹp.", // possible: "chưa tới 10 người"
      en: "Against your chest, your shoulder girth is lower than usual for lean men. Your shoulders are about {ratio} times your chest; among lean men in US Army measurements about {median} times is typical, and fewer than 5 in 100 are this low. This compares you with other men; it isn't a beauty target.",
    },
  },
  "balance.tape.behind": {
    title: { vi: "{Site} đang kém hơn các vòng khác", en: "Your {site} lags the other sites" },
    body: { vi: "So với khung xương và với các vòng khác của bạn, {site} đang thấp hơn mức thường gặp. Thấp hơn {gap} điểm sau khi đã trừ chênh lệch bình thường.", en: "Against your frame and your other sites, your {site} is lower than usual. {gap} points lower after removing the normal gap." },
  },
  "change.scans": {
    title: { vi: "Có thể đã giảm một ít cơ, chưa chắc", en: "Possibly a little muscle lost, not certain" },
    body: {
      vi: "Giữa hai lần đo, cơ và nạc giảm còn mỡ tăng, nhưng mỗi thay đổi đều sát sai số của máy và hai lần đo khác giờ, nên chưa chắc là thật. Từ {from} đến {to}: cơ xương từ {smm0} xuống {smm1} kg, khối nạc giảm khoảng {dffm} kg, mỡ tăng khoảng {dfm} kg, cân giảm {dw} kg. Hai lần đo lúc {clock0} và {clock1}. Mỡ vẫn thấp nên phần mỡ tăng không đáng lo.",
      en: "Between the two scans, muscle and lean mass went down and fat went up, but each change sits close to the scale's error and the scans were at different times of day, so it may not be real. From {from} to {to}: skeletal muscle from {smm0} to {smm1} kg, lean mass down about {dffm} kg, fat up about {dfm} kg, weight down {dw} kg. The scans were at {clock0} and {clock1}. Body fat is still low, so the fat gain is nothing to worry about.",
    },
  },
} as const;
```

### 10.3 Vì sao chưa lên cơ

Câu năng lượng: mỗi tổ hợp một câu. Tiêu đề và câu đầu không có số.

| Cân \ Nhật ký | `low` | `middle` | `ok` | `insufficient` |
|---|---|---|---|---|
| `losing` (act) | "Đang ăn thiếu nên khó tăng cơ. Cân đang giảm khoảng {abs} kg/tuần dù mục tiêu là tăng cơ, và nhật ký chỉ ghi trung bình {avg}/{target} kcal. Việc quan trọng nhất lúc này là ăn đủ {target} kcal mỗi ngày." | "Cơ thể đang thiếu năng lượng nên khó tăng cơ, có thể mất cơ. Cân đang giảm khoảng {abs} kg/tuần dù mục tiêu là tăng cơ." | "Cơ thể tiêu hao nhiều hơn Forge ước tính. Cân đang giảm khoảng {abs} kg/tuần dù bạn đã ăn gần đủ mục tiêu ({avg}/{target} kcal)." | như `middle`, thêm: "Ghi đủ các bữa để Forge biết do ăn thiếu hay do cơ thể cần nhiều hơn." |
| `below` | "Ăn chưa đủ để tăng cân. {n} ngày có ghi, trung bình {avg} kcal/ngày, thấp hơn mục tiêu {target} kcal khoảng {gap} kcal; cân trung bình {dir} {abs} kg/tuần trong {w} tuần qua (mục tiêu +{goal} kg/tuần)." | "Chưa rõ vì ăn thiếu hay vì cơ thể cần nhiều hơn. Nhật ký ghi {avg}/{target} kcal. Ghi đủ các bữa trong 2 tuần tới để Forge phân biệt." | "Cơ thể tiêu hao nhiều hơn Forge ước tính; nhiều người tự đi lại nhiều hơn khi ăn dư. Bạn đã ăn gần đủ mục tiêu ({avg}/{target} kcal) mà cân chỉ {dir} {abs} kg/tuần." | "Cân tăng chậm hơn mục tiêu. Cân {dir} {abs} kg/tuần, mục tiêu +{goal} kg/tuần. Chưa đủ ngày ghi ăn để biết lý do (mới {n}/14 ngày, cần ít nhất 4 ngày mỗi tuần)." |
| `too_fast` (watch) | — | — | — | "Cân tăng nhanh hơn mức cơ kịp xây, phần dư thêm chủ yếu thành mỡ. Cân tăng {s} kg/tuần, nhanh nhất nên là khoảng {cap} kg/tuần." |
| `on_target` | không nêu nguyên nhân | | | |
| `unknown` | "Chưa đủ số cân để kết luận. {points} lần cân trong {D} ngày; cần ít nhất 16 lần trong 28 ngày." | | | |

- **`longWindow` kém, khi `unknown`** (trường hợp của chủ dự án), có hai câu:
  - câu năng lượng: "Cân gần như đứng yên nên không có phần ăn dư để xây cơ: đây là lý do chắc nhất cơ chưa tăng. Từ {from} đến {to} cân {dir} {abs} kg, trong khi tăng {rate}% mỗi tuần thì phải lên khoảng {expected} kg."
  - nếu có `energyKcalPerDay` gần cân bằng, nối thêm: "Năng lượng tính ra gần cân bằng (khoảng {kcal} kcal/ngày), nên phần nạc giảm, mỡ tăng nhẹ không phải do ăn thiếu; có thể do tập chưa đủ nặng hoặc chưa đều, ít đạm, hoặc do hai lần đo khác giờ. Forge chưa có nhật ký ăn, ngủ, tập của giai đoạn này nên chưa nói chắc hơn được."
- **Mọi câu năng lượng kết thúc bằng** "Forge tăng mục tiêu {step} kcal/ngày từ tuần này." hoặc "Forge giữ nguyên mục tiêu.", theo `targets.weekChange`.
- **Bản tiếng Anh** viết song song, cùng tham số. Ví dụ ô `below × low`: "You're not eating enough to gain. {n} days logged, averaging {avg} kcal a day, about {gap} kcal under your {target} kcal target; your average weight went {dir} {abs} kg a week over the last {w} weeks (goal +{goal} kg a week)."

Các nguyên nhân khác:

```ts
const CAUSES = {
  "gain.sessions": { title: { vi: "Tập chưa đủ buổi", en: "Missing workouts" }, body: { vi: "Thêm hiệp không giúp gì khi buổi tập còn bị bỏ: giữ đủ buổi trước. {done}/{planned} buổi trong {w} tuần qua.", en: "Extra sets don't help while workouts get skipped: keep every session first. {done}/{planned} sessions over the last {w} weeks." } },
  "gain.plan_low": { title: { vi: "Buổi tập quá ngắn cho đủ hiệp", en: "Workouts too short for enough sets" }, body: { vi: "Với thời lượng buổi hiện tại, vài nhóm cơ chưa đủ 10 hiệp mỗi tuần. Buổi {minutes} phút, thiếu ở: {muscles}. Chọn buổi dài hơn nếu có thể.", en: "At your current workout length, some muscles get fewer than 10 sets a week. {minutes}-minute workouts, short on: {muscles}. Pick longer workouts if you can." } },
  "gain.protein": { title: { vi: "Đạm còn thấp", en: "Protein is low" }, body: { vi: "Theo nhật ký, đạm còn dưới mức tối thiểu để tăng cơ. {n} ngày có ghi, trung bình {g} g/ngày ({gkg} g/kg), dưới mức 1,6 g/kg ({floor} g). Thêm khoảng {need} g mỗi ngày, nhắm khoảng {aim} g.", en: "Going by your logs, protein is under the minimum for building muscle. {n} days logged, averaging {g} g a day ({gkg} g/kg), under 1.6 g/kg ({floor} g). Add about {need} g a day, aiming for about {aim} g." } },
  "gain.protein_watch": { title: { vi: "Đạm đã gần đủ", en: "Protein nearly there" }, body: { vi: "Đạm đã gần đủ; nhắm cao hơn một chút cho chắc, vì nhật ký thường ghi thiếu. Trung bình {gkg} g/kg mỗi ngày; nên nhắm khoảng {aim} g/ngày (2,0 g/kg).", en: "Protein is nearly enough; aim a little higher to be safe, since logs usually miss things. Averaging {gkg} g/kg a day; aim for about {aim} g a day (2.0 g/kg)." } },
  "gain.sleep": { title: { vi: "Ngủ chưa đủ", en: "Not enough sleep" }, body: { vi: "Thiếu ngủ làm giảm khả năng tổng hợp cơ và sức tập. Ngủ trung bình {h} giờ/đêm ({n} đêm có ghi). Nên lên giường khoảng 8 tiếng để ngủ thật được 7 giờ.", en: "Short sleep lowers muscle building and training strength. Averaging {h} hours a night ({n} nights logged). Aim for about 8 hours in bed to get a real 7 hours of sleep." } },
  "gain.effort": { title: { vi: "Nhiều hiệp còn nhẹ", en: "Many sets too easy" }, body: { vi: "Nhiều hiệp dừng khi còn dư khá nhiều lần, nên giúp cơ ít. {pct}% số hiệp còn dư từ 4 lần trở lên. Dừng khi còn dư 1 đến 3 lần.", en: "Many sets stop with plenty of reps left, so they do less for the muscle. {pct}% of sets had 4 or more reps left. Stop with 1 to 3 reps left." } },
  "gain.lifts": { title: { vi: "Sức nâng chưa tăng", en: "Strength not rising" }, body: { vi: "Vài bài chính chưa mạnh lên trong 4 tuần qua. {n} bài chính dưới mức tăng thường gặp của người tập như bạn.", en: "Some main lifts haven't gotten stronger in 4 weeks. {n} main lifts are below the usual gain for someone at your level." } },
  "gain.steps": { title: { vi: "Đi bộ nhiều hơn trước", en: "Walking more than before" }, body: { vi: "Bạn đi bộ nhiều hơn nên phần ăn dư bị đốt bớt. Thêm khoảng {d} bước/ngày, đốt thêm khoảng {kcal} kcal, bằng {pct}% phần ăn dư. Nếu giữ mức này, Forge sẽ tự nâng mục tiêu trong 2 đến 4 tuần; muốn cân tăng lại ngay thì ăn thêm khoảng {kcal} kcal/ngày.", en: "You're walking more, which burns off part of your surplus. About {d} more steps a day, about {kcal} kcal, {pct}% of your surplus. If you keep it up, Forge raises your target within 2 to 4 weeks; to get your weight moving now, eat about {kcal} kcal more a day." } },
  checklist: { vi: "Điều kiện để tăng cơ: {w} Cân tăng đúng nhịp · {p} Đạm đủ · {s} Ngủ từ 7 giờ · {t} Tập đủ buổi.", en: "What muscle gain needs: {w} Weight on pace · {p} Enough protein · {s} 7+ hours of sleep · {t} Every workout." }, // ✓ / ✗ / ?
  allMet: { vi: "Đủ điều kiện để tăng cơ. Thay đổi trên InBody thường thấy rõ sau 8 đến 12 tuần.", en: "Everything muscle gain needs is in place. InBody changes usually show after 8 to 12 weeks." },
} as const;
```

### 10.4 Ưu tiên, cần đo thêm

```ts
const COPY_FOCUS = {
  autoNone: { title: { vi: "Forge chưa tự chọn nhóm ưu tiên", en: "No priority muscle picked yet" }, body: { vi: "Chưa có nhóm cơ nào được hai nguồn số đo cùng cho thấy là kém, nên Forge chưa tự thêm hiệp. Gợi ý theo số đo hiện có ở bên dưới; bạn có thể tự chọn ngay.", en: "No muscle has two sources of measurements showing it lags, so Forge hasn't added sets on its own. Suggestions from your current measurements are below; you can pick them yourself now." } },
  applied: { title: { vi: "Đang ưu tiên", en: "Current priorities" }, body: { vi: "Các nhóm này được thêm hiệp vào phần thời gian còn trống của buổi; các nhóm khác giữ nguyên.", en: "These muscles get extra sets in the spare time of your workouts; every other muscle stays the same." } },
  noLonger: { title: { vi: "Số đo mới không còn thấy nhóm này kém", en: "New measurements no longer show this lag" }, body: { vi: "Bạn đã chọn ưu tiên {muscle}, nhưng số đo mới cho thấy nhóm này đã bắt kịp. Bạn có muốn bỏ khỏi ưu tiên không?", en: "You chose {muscle} as a priority, but new measurements show it has caught up. Do you want to remove it?" } },
  missing: {
    ankle: { vi: "Đo cổ chân: Forge cần nó để tính mức tối đa của ngực, đùi, bắp chân và để biết ngực có đang kém không.", en: "Measure your ankle: Forge needs it for the chest, thigh and calf ceilings and to tell whether your chest lags." },
    sites: { vi: "Đo cổ và bắp chân: cần ít nhất 3 trong 4 vòng (bắp tay, cổ, ngực, bắp chân) để so các vòng với nhau.", en: "Measure your neck and calf: comparing sites needs at least 3 of 4 (arm, neck, chest, calf)." },
    thigh: { vi: "Đo đùi để xem đùi so với khung xương.", en: "Measure your thigh to see it against your frame." },
    scanMorning: { vi: "Đo lại InBody buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, trên cùng máy: để biết tay có kém chân thật không.", en: "Scan again before 10 in the morning, before eating or training, after the toilet, on the same device: to see whether your arms really lag your legs." },
    weigh: { vi: "Cân ít nhất 4 buổi sáng mỗi tuần; sau 4 tuần Forge mới nói được cân có tăng đúng nhịp không.", en: "Weigh in at least 4 mornings a week; after 4 weeks Forge can tell whether your weight is on pace." },
    food: { vi: "Ghi ăn ít nhất 4 ngày mỗi tuần trong 2 tuần để Forge biết bạn đã ăn đủ chưa.", en: "Log food at least 4 days a week for 2 weeks so Forge can tell whether you're eating enough." },
    sleep: { vi: "Ghi giờ ngủ ít nhất 4 đêm mỗi tuần trong 2 tuần.", en: "Log your sleep at least 4 nights a week for 2 weeks." },
    rescan: { vi: "Lần so cơ, mỡ tiếp theo trên InBody: khoảng {date}.", en: "Next InBody muscle and fat comparison: around {date}." },
    forearm: { vi: "Cẳng tay không được so với mức tối đa, vì Forge đo khi thả lỏng còn công thức đo khi nắm chặt tay.", en: "Your forearm isn't compared with a ceiling, because Forge measures it relaxed and the formula measures it with a clenched fist." },
  },
} as const;
```

---

## 11. API

### 11.1 Dữ liệu

- **`apps/api/src/training/body.ts` (mới):**
  - `loadBodyInputs(db, userId, at): Promise<BodyAnalysisInput>`. Dùng lại `loadTargets`, `seriesOf`, `scansOf`, `foodDaysFor`, `weightTrend`, `liftsFor`, `loadEngineInputs`, và các truy vấn ngủ, bước, cờ ngày như `progressView`.
  - `focusFor(x): FocusView`. Thuần trên dữ liệu đã đọc: `lagSignals` → chế độ → `replayFocus` → thứ tự → `focusDose` → `allocateFocus`.
- **`loadEngineInputs` (`assemble.ts`):**
  - thêm 3 truy vấn: scans, chuỗi vòng đo, ngủ 7 ngày;
  - gọi `focusFor` và đặt `input.focus`, rồi `input.shortSession = minutes !== undefined && minutes < profile.minutesPerSession`;
  - nhờ vậy `/sessions/next`, `/week` và `liftsFor` tự có bài ưu tiên;
  - **không** gọi `analyzeBody`, vì đường này dùng cho mỗi buổi.
- **Không cache:** dữ liệu nhỏ, hàm thuần. Giới hạn đọc lịch sử vẫn như ghi chú `ponytail` trong `loadEngineInputs`.

### 11.2 Endpoint (file mới `apps/api/src/routes/analysis.ts`)

Mount trong `app.ts` như `bodyRoutes`. Không đụng `routes/body.ts`.

```ts
/** GET /api/body/analysis. 409 without a profile (as /api/body). */
export type BodyAnalysisView = { analysis: BodyAnalysis; focus: FocusView };

/** PUT /api/body/focus: null = Forge decides, [] = off, else the owner's muscles. */
export const focusBody = z.object({
  muscles: z
    .array(z.enum(FOCUSABLE))
    .max(FOCUS.maxMuscles)
    .refine((ms) => new Set(ms).size === ms.length, "Mỗi nhóm chỉ chọn một lần")
    .nullable(),
});
// 200 { focus: FocusView } | 422 invalid
```

- `PUT` ghi `focus_muscles`.
- So hai danh sách như hai tập hợp, vì engine tự xếp lại thứ tự: chỉ đổi thứ tự thì không đổi `focus_since`. Tập khác tập cũ → `focus_since = hôm nay`; `null` hoặc `[]` → `focus_since = null`.
- Có `requireUser`, `requireNotBlocked`, giới hạn 64 KB như các route khác.

### 11.3 Chỗ khác

- **`WeekVolumeRow`** (`week.ts`): thêm `focus?: { target: number }`. `routes/week.ts` điền từ `FocusView.muscles`.
- **`ProgressView`:** thêm `analysis: { headlineVi: string; headlineEn: string; focus: Muscle[] } | null`. Cái này cho Tiến độ và cho ngữ cảnh của trợ lý (`ai/assistant.ts` đọc `progressView`). Trợ lý giải thích được "vì sao tuần này tập thêm tay sau", nhưng không đổi được ưu tiên: hành động của trợ lý vẫn là tập đóng.
- **Thứ tự lỗi:** `GET` không có hồ sơ trả 409; chưa có giáo án thì `focus` rỗng, chế độ vẫn đọc được.

---

## 12. Web

**Trang mới `apps/web/src/routes/_app.phan-tich.tsx`**, đường dẫn `/phan-tich`, tiêu đề "Phân tích cơ thể":
- `TabPage back`, có nút Ẩn số như trang InBody.
- Dữ liệu từ `data/analysis.ts` (`queryOptions` của `GET /api/body/analysis`).
- Giao diện tối theo token sẵn có.
- Thứ tự các khối:
  1. **Tóm tắt:** headline, cùng chip các nhóm đang ưu tiên (hoặc "Chưa có nhóm ưu tiên").
  2. **Ưu tiên:** mỗi nhóm một hàng gồm:
     - nguồn (Forge chọn / bạn chọn), từ ngày nào;
     - số hiệp: nền → mục tiêu, tuần này;
     - bằng chứng (thước dây, InBody, độ chắc);
     - dòng "thiếu {n} hiệp vì không đủ thời gian" nếu có.

     Nút "Chọn nhóm ưu tiên" mở `FocusSheet`:
     - chip cho 12 nhóm, tối đa 3;
     - chọn sẵn các nhóm đang áp dụng. Nếu chưa có nhóm nào: chọn sẵn `candidates` rồi `pending`, theo thứ tự xếp chỗ của §6.3 (điểm giảm dần, `basePlanned` tăng dần), lấy tối đa 3. Với chủ dự án: tay sau, tay trước (gợi ý), ngực (chờ đo cổ chân);
     - hai lựa chọn phụ: "Để Forge tự chọn" (`null`) và "Tắt ưu tiên" (`[]`);
     - sau khi lưu ghi "Áp dụng từ buổi tới".
  3. **Khung xương và mức tối đa:**
     - nhãn khung;
     - thanh % cho từng vòng: vạch 90 và 95, khoảng mờ khi là ước tính, nhãn "đang tính cả mỡ" khi cần;
     - khối nạc so với mức tối đa.
  4. **Lượng cơ và mỡ:** FFMI kèm vị trí trên dải P5–P95, SMI, mỡ, mỡ nội tạng.
  5. **Cân đối:** InBody tay/chân, trái/phải, các phát hiện thước dây.
  6. **Thay đổi giữa hai lần InBody:** kết luận, bảng chỉ số theo ba mức, năng lượng tích trữ.
  7. **Vì sao chưa lên cơ:** tối đa 2 nguyên nhân, checklist 4 ô. Mỗi dòng mở "Vì sao?" (thẻ ở §9) và dữ liệu gốc (`EvidenceRef` → link tới InBody, Số đo, Tiến độ, ngày ăn).
  8. **Cần đo, ghi thêm:** mỗi mục là một nút: mở Số đo với đúng vòng, mở sheet InBody, mở ghi ăn, ghi ngủ, cân.

**Lối vào:**
- **Tiến độ:** hàng "Phân tích cơ thể" ngay dưới "Lên cơ hay lên mỡ", có headline.
- **InBody:** dòng "Tập trung" của `AdviceCard` đổi thành ưu tiên của phân tích, kèm link "Xem phân tích đầy đủ" (§17.3, phần của agent InBody).
- **Số đo:** sau khi lưu có vòng mới, hiện link nếu phân tích vừa đổi.
- **Tuần:** hàng số hiệp của nhóm ưu tiên ghi "nên 10–16 · ưu tiên {target}".

**Ẩn số:**
- Tiêu đề luôn hiện.
- Thân dùng hàm bỏ câu có số. Chuyển `withoutNumbers` từ `InBodyCards.tsx` sang `lib/hideNumbers.ts` để dùng chung.
- Thanh % ẩn giá trị, giữ vạch.
- Checklist 4 ô vẽ bằng chip có cấu trúc (✓/✗/? cùng nhãn), **không** đi qua `withoutNumbers`. Câu checklist có "7 giờ", nên nếu đi qua hàm đó thì cả checklist sẽ mất.

**Tiếng Anh:** mọi chuỗi qua `t()`. Câu tiếng Anh nằm trong `apps/web/src/i18n/en/content.ts`; câu của server dùng cặp `vi/en` sẵn có.

**Trợ năng:** chip có `aria-pressed`; thanh % có `aria-valuenow`, `aria-valuetext`; mọi nút cao ≥ 44 px.

---

## 13. Migration

`packages/db/migrations/00NN_focus.sql`. Lấy số kế tiếp còn trống; lúc viết là `0014`, nhưng agent khác có thể lấy trước.

```sql
ALTER TABLE profiles ADD COLUMN focus_muscles text[];
ALTER TABLE profiles ADD COLUMN focus_since date;
ALTER TABLE profiles ADD CONSTRAINT profiles_focus_muscles_check CHECK (
  focus_muscles IS NULL OR (
    cardinality(focus_muscles) <= 3 AND
    focus_muscles <@ ARRAY['chest','lats','upper_back','quads','hamstrings','glutes','side_delts',
                           'biceps','triceps','rear_delts','calves','abs']::text[]
  )
);
```

- **Drizzle** (`schema/profile.ts`, union viết tay như các cột khác):
  - `focusMuscles: text("focus_muscles").array().$type<FocusMuscle[]>()`;
  - `focusSince: date("focus_since", { mode: "string" })`.
- **Dữ liệu cũ:** `NULL`, tức "Forge tự chọn". Không cần backfill.
- **Trạng thái tự động không lưu.** Nó được tính lại (§6.2), nên không có bảng mới.

---

## 14. Kiểm thử

Fixture dùng chung: `NOV`, `APR` của `inbody.test.ts` (chuyển sang `test/fixtures.ts`).
- Chủ dự án: nam, 23 tuổi, 172 cm, mục tiêu tăng, `level` trung cấp, `rate` 0,25, 5 buổi, 60 phút.
- Vòng đo ngày 2026-11-03: ngực 82, eo 73, mông 89, bắp tay 31, cổ tay 15.

Giá trị mong đợi tính từ hằng số trong test, không chép tay. Số dưới đây là kết quả phải ra.

### 14.1 `packages/engine/test/frame.test.ts`

- **Ví dụ của Butt** (inch, H 69, W 7,0, A 8,7):
  - vòng: ngực 46,6; bắp tay 17,0; cẳng tay 13,6; cổ 16,5; đùi 24,5; bắp chân 16,4;
  - khối nạc tối đa ở 10 % là 173,7 lb; cân 193,0 lb; "bulk" 200,7 lb.
- **Chủ dự án:**
  - `frameSize` → `ratio` 11,47; Grant nhỏ; bảng nhỏ; `agreed` nhỏ. Cổ tay cho khung vừa phải ≥ 16,54; khung lớn phải > 17,92.
  - `buttMaxGirths(ankle null)` → bắp tay 39,3; cẳng tay 31,4; cổ 38,4; ngực, đùi, bắp chân `null`.
  - Với cổ chân 21: ngực 111,1; đùi 60,2; bắp chân 40,3. Với cổ chân 22: ngực 112,5; đùi 61,6; bắp chân 41,3.
  - `buttMaxLeanKg`: cổ chân 21 → 72,9 kg ở 9,9 %, 72,9 ở 10 %, FFMI chuẩn hóa 25,16. Cổ chân 20,1 → 72,0 ở 10 %.
  - `ankleEstimate(172, 15)` → 20,1 (khoảng 17,96–22,24).
- **Biên:**
  - `r` đúng 10,4 → vừa;
  - nữ 160 cm cổ tay 15,0 → bảng nhỏ (< 15,24);
  - nam 165 cm → bảng `null`, nhãn theo Grant, độ chắc thấp.
- **`lagGaps`:**
  - 4 vòng (cổ chân 21; bắp tay 31, ngực 82, cổ 34, bắp chân 34): % 78,86 / 73,79 / 88,55 / 84,29; trung bình 81,37; gap bắp tay +4,09, ngực −6,28, cổ +1,88, bắp chân +0,61.
  - 3 vòng (không có cổ): trung bình 78,98; gap ngực −3,89 (có thể), bắp tay +6,48.
  - 2 vòng: `d` = +2,22 / +3,20 / +4,24 / +5,07 / +5,97 với cổ chân 18 / 19 / 20,1 / 21 / 22. Ngưỡng 3,5 vượt ở cổ chân ≥ 19,4.

### 14.2 `packages/engine/test/analysis.test.ts` và `focus.test.ts`

**Lượng cơ:**
- FFMI 17,07; chuẩn hóa 17,57; FMI 1,89; BMI 18,96.
- Bách phân vị FFMI 20,5 (nam 20–29 tuổi), nhãn dưới trung bình. FMI "<5".
- Cần thêm 4,5 kg để lên P50 (55,0 kg), 8,7 kg để lên P75 (59,2 kg).
- SMI 7,4: bách phân vị VOS 54,2, **không** báo động. Tổng nạc 4 chi 21,87 kg ≥ 20.
- Mỡ thường gặp theo Gallagher 13,5 %; mỡ 9,9 → "dưới khoảng của máy", mức tốt.
- Kiểm phiếu: (a) 0,0; (b) 0,0; (c) 0,08; (d) 0,02; (e) 1,2. Tất cả qua.

**Cân đối:**
- Tay 99,95, chân 111,4, gap 11,45 → `biceps` và `triceps` mỗi nhóm 1 điểm. Mức `possible`, độ chắc thấp (20:19).
- Trái/phải: tay 2,95 % (kg), chân 1,32 % → cân đối.

**Tín hiệu và ưu tiên:**
- Tín hiệu thước dây: không có, vì ngực bị chặn do thiếu cổ chân.
- `pending` = `[{ chest, needs: ["ankle"] }]`.
- Điểm: biceps 1, triceps 1, chest 0.
- `replayFocus` → rỗng. `candidates` = `[triceps, biceps]`, theo `basePlanned` 9,5 trước 11.

**Thay đổi APR → NOV:**
- 195 ngày.
- Cơ xương −1,4 → `possible`; nạc −2,4 → `beyond` (50,5 − 52,896); mỡ +1,5 → `possible`; % mỡ +2,7 → `possible`; cân −0,9.
- `standardised` false (16:14, 20:19). Kết luận `suspected`.
- `energyKcalPerDay` 50,1 → gần cân bằng.
- Có câu "khoảng dài".

**Vì sao chưa lên cơ** (không có lần cân nào trong Forge):
- `slope` null, trạng thái cân `unknown`.
- `longWindow` = { 195 ngày, −0,9 kg, kỳ vọng +3,9 kg } → `gain.energy` mức act, độ chắc vừa, dùng câu khoảng dài kèm câu năng lượng gần cân bằng.
- Checklist: cân `no`, đạm `unknown`, ngủ `unknown`, buổi `unknown`.

**Đường cân** (fixture σ 0,4, cân mỗi ngày):
- SE của D 21 / 28 / 42 = 0,197 / 0,128 / 0,070 kg/tuần.
- D = 21 → `unknown` (dưới cổng 28 ngày).

**Ưu tiên với fixture có đủ vòng:**
- Cổ chân 21, cổ 34, bắp chân 34 → ngực `clear` (−6,28), 2 điểm → `replayFocus` cho `chest` từ thứ Hai sau ngày đo.
- Chỉ đo thêm cổ chân 21 (2 vòng) → `d` 5,07 → ngực `clear` → vào.
- **Ca neo cửa sổ:** bắp tay 31 và ngực 82 đo ngày 03/11, cổ chân 21 đo **ngày 18/11** (15 ngày sau), hôm nay 19/11 → `siteWindow` vẫn trả bắp tay và ngực, `d` 5,07, ngực `clear`. Cùng dữ liệu đó, `readGirths` cho bắp tay và ngực `skipped`; test này bắt lỗi dùng nhầm `readGirths().now`.
- Cổ chân 21 và bắp chân 34, không có cổ → ngực −3,89 → 1 điểm → không vào. Thêm InBody → vẫn 1, vì InBody không xét thân.

**Vai so với ngực (ngực 82 của chủ dự án):**
- Vai 92,0 → 1,122, `clear`, 2 điểm. Vai 93,0 → 1,134, `possible`, 1 điểm. Vai 94,0 → 1,146, không có tín hiệu.
- Biên với ngực 100: vai 112,4 `clear`; 112,5 và 113,8 `possible`; 113,9 không có.
- Không có số đo vai → kết quả `lagSignals` đúng như trước, cả `pending` và `read`.
- Nữ, PBF 26, thiếu ngực, ngực hoặc vai quá 35 ngày → không có tín hiệu.

**`chooseFocus`:**
- Điểm theo tuần 2 → 1 → 1 → 0, có số đo mới: ra ở tuần thứ 4 kể từ khi vào, không ra sớm hơn.
- Như trên nhưng không có số đo mới: không ra.
- Điểm 0 ở tuần 2: không ra (khối < 4 tuần).
- Ứng viên 2 điểm khi đã đủ 3 nhóm và nhóm yếu nhất 1 điểm, đủ 4 tuần: thay; chưa đủ 4 tuần thì không.
- Nhóm bị đánh dấu đau: vẫn ở lại.
- Nhóm trong `excluded`: ra ngay.

**`focusDose`:**
- Chưa từng có bài `:focus:` → 2. Có bài đã ghi hiệp 5 ngày trước → 4.
- Ốm 3 ngày trước → 2. Hai trong ba buổi "hard" → 2. Ngủ trung bình 7 đêm 340 phút → 2.

**Lời:**
- Mọi tiêu đề không có chữ số.
- Mọi chuỗi vi/en của phân tích và của 9 thẻ qua `JARGON_PATTERN` không khớp.
- Thẻ vi/en có cùng tập `{param}` theo từng câu. `evidence.test.ts` hiện có đã kiểm điều này cho mọi thẻ.
- **Biên:**
  - không có dữ liệu cơ thể → phân tích chỉ có `missing`, ưu tiên rỗng;
  - lần quét từ dải lịch sử, hoặc lần đầy đủ 130 ngày trước → không có tín hiệu InBody;
  - nữ → không có tín hiệu thước dây;
  - nam PBF 26 → % gắn nhãn `fatInflated`, không có tín hiệu thước dây;
  - hai lần quét cách 7 ngày → `too_soon`;
  - cổ tay mới 16,0 khi trung vị 15,0 → `frame.remeasure`.

### 14.3 `packages/content/test/focus.test.ts` (catalog thật, `FULL_GYM`, không lịch sử, `ulppl5`)

**Nền ở 60 phút** (người mới = trung cấp):
- Phút: Thân trên 57, Thân dưới 54, Đẩy 46, Kéo 43, Chân 59.
- Hiệp: ngực 10; tay sau 9,5; tay trước 11; xô 12; lưng trên 11,5; vai giữa 10,5; vai sau 7,5; đùi trước 11; mông 12; đùi sau 11; bắp chân 6; bụng 6.

| Ca | Chỗ xếp (bài × hiệp) | Hiệp/tuần nền → sau | Phút | Thiếu |
|---|---|---|---|---|
| 60′, [triceps, biceps] | Kéo + `overhead-cable-triceps-extension` ×4; Đẩy + `incline-dumbbell-curl` ×4 | tay sau 9,5 → 13,5; tay trước 11 → 15; cẳng tay 2,5 → 4,5 | Kéo 53, Đẩy 56 | — |
| 60′, [triceps, biceps, chest] (thứ tự khi ngực 0 điểm) | như trên + Kéo + `cable-fly` ×3 | ngực 10 → 13; vai trước 10 → 11,5 | Kéo 60 (21 hiệp), Đẩy 56 | ngực 1 (`focus.no_time`) |
| 60′, [chest, triceps, biceps] (ngực 2 điểm) | Kéo + `cable-fly` ×4 + `overhead-cable-triceps-extension` ×3; Thân dưới + `overhead-cable-triceps-extension` ×2; Đẩy + `incline-dumbbell-curl` ×4 | ngực 14; tay sau 14,5; tay trước 15; vai trước 12; cẳng tay 4,5 | Thân dưới 60, Đẩy 56, Kéo 60 | — |
| 60′, [chest] | Kéo + `cable-fly` ×4 | ngực 14; vai trước 12 | Kéo 53 | — |
| 75′ và 90′, ba nhóm, cả 6 thứ tự (đã chạy đủ 6) | Kéo + `cable-fly` ×4 + `overhead-cable-triceps-extension` ×4; Đẩy + `incline-dumbbell-curl` ×4 | 14 / 13,5 / 15 | Kéo 63 (22 hiệp), Đẩy 56 | — |
| 45′, ba nhóm | không chỗ nào | ngực 10; tay sau 8,5; tay trước 8,5 | như nền | ngực 4; tay sau 6; tay trước 6 |
| Tuần liều 2, 60′, [triceps, biceps, chest] | Kéo + overhead ×2 + `cable-fly` ×2; Đẩy + incline curl ×2 | 11,5 / 13 / 12 | Kéo 54, Đẩy 51 | — |

**Builder:**
- `buildSession` với `focus` cho ra đúng các bài ở bảng.
- `itemKey` dạng `${slot}:focus:${muscle}`, `role` là `accessory`.
- Bài ưu tiên đứng trước bài bổ trợ đầu tiên.
- Lý do của bài ưu tiên có `focus.extra { muscle, sets, target }`.

**Bất biến §7.4** trên mọi tổ hợp:
- mẫu × level × 45/60/75/90 phút × mọi tập 1–2 nhóm trong `FOCUSABLE` (78 tập);
- cộng 220 tập 3 nhóm, chỉ ở 60 phút.

Kiểm cho từng tổ hợp:
- bỏ bài `:focus:` thì plan bằng plan nền, theo đúng cách so ở §7.4 mục 1: bỏ qua `substitutes` và `estimatedMinutes`;
- phút ≤ hồ sơ;
- ≤ 10 hiệp mỗi nhóm mỗi buổi, ≤ 22 hiệp mỗi buổi, ≤ trần mỗi tuần;
- nhóm không ưu tiên chỉ đổi do phần phụ;
- không bài trùng; `isPlannedSession` đúng; không bài rủi ro A.

**Các ca riêng:**
- **Buổi ngắn 25 phút** (`shortSession`) ở Đẩy, ưu tiên `triceps`:
  - không có bài `:focus:`;
  - bài `cable-triceps-pushdown` còn ≥ 1 hiệp;
  - so với không ưu tiên, khác đúng ở chỗ bài này không bị bỏ.
- **Đổi bài do chững làm buổi dài hơn:** bài ưu tiên bị rút trước rồi bỏ (`focus.no_time`); bài nền không mất hiệp.
- **Tuần tập nhẹ:** bài ưu tiên 4 → 2 hiệp, RIR ≥ 3.
- **Đau ở `triceps`:** không có bài tay sau thêm; lý do `pain.skip_muscle`.
- **Không có máy cáp:** chọn `dumbbell-overhead-triceps-extension` (kéo giãn, hạng 53).

### 14.4 Mô phỏng

- **`packages/content/test/focus-sim.test.ts`, 12 tuần, chủ dự án chọn [chest, triceps, biceps] ở tuần 1, tập đủ 5 buổi và chạm đỉnh số lần:**
  - tuần 1 liều 2;
  - tuần 2 trở đi liều 4;
  - tuần 3 bấm "Tập nhẹ hơn" một buổi;
  - tuần 5 có một buổi 25 phút;
  - tuần 6 đo cổ chân 21, cùng bắp tay 31 và ngực 82 như mọi tuần đo (vòng cũ hơn 35 ngày thì không được xét) → ngực lên 2 điểm, nên thứ tự xếp đổi sang [chest, triceps, biceps], kéo theo bảng ở §14.3;
  - tuần 7 là tuần tập nhẹ theo lịch: người trung cấp cứ 6 tuần một lần;
  - tuần 8 ốm → liều 2;
  - tuần 9 đau tay sau.

  Mỗi tuần kiểm bất biến §7.4; mỗi cặp (buổi, nhóm) giữ đúng một bài qua các tuần; tạ của bài ưu tiên tăng theo `nextPrescription`.
- **`apps/api/test/focus-sim.test.ts`** theo khuôn `month-sim.test.ts`, 8 tuần:
  - hồ sơ chủ dự án, hai lần InBody, 5 vòng;
  - `PUT /api/body/focus` 422 với 4 nhóm, với nhóm trùng, và với `forearms`;
  - 200 với `null`;
  - `GET /api/body/analysis` khớp §14.2;
  - `/sessions/next` và `/week` khớp §14.3 từng ngày;
  - `focus_since` được ghi đúng.

### 14.5 Kiểm đột biến

Theo `mutation-test-the-test-suite.md`: commit phần sửa trước, rồi làm hỏng từng chỗ; test phải đỏ, kể cả khi chạy với `-count=1` cho test gọi tiến trình con.

Các chỗ làm hỏng:
- bỏ trần 10 hiệp mỗi buổi;
- bỏ trần 22 hiệp;
- cho InBody 2 điểm;
- bỏ điều kiện "dữ liệu trước thứ Hai" của replay;
- để bài ưu tiên trước bước cắt giờ;
- dùng cổ chân ước tính để xếp hạng;
- đổi `>` thành `≥` ở `d > 3,5`;
- bỏ cổng 16 lần cân.

---

## 15. Ví dụ của chủ dự án: hiện gì ngay bây giờ

Số tính trong phiên này từ phiếu InBody270 ngày 03/11/2026 lúc 20:19, dải lịch sử ngày 22/04/2026 lúc 16:14, và 5 vòng đã đo. Giả định 60 phút mỗi buổi, đủ dụng cụ, bài mặc định. Nếu hồ sơ khác thì xem bảng §14.3.

**Headline:** "Chưa có phần ăn dư để xây cơ; lượng cơ dưới trung bình."

1. **Khung xương: nhỏ (chắc ở mức vừa).**
   - 172 / 15 = 11,47 > 10,4.
   - Bảng MedlinePlus: 15 cm (5,91 in) < 16,51, cũng là nhỏ.
   - Muốn được tính khung vừa thì cổ tay phải ≥ 16,54 cm.
2. **So với mức tối đa theo khung** (người tập tự nhiên, rất săn chắc; mỡ 9,9 % < 15 nên đọc được):
   - Bắp tay gồng 31 / 39,3 cm = **79 %**. Đích 90 % là 35,4 cm, 95 % là 37,3 cm.
   - Ngực 82 cm = **73–77 %** của 106,9–112,8 cm. Đây là ước tính vì chưa đo cổ chân; cổ chân ước tính 20,1 cm, khoảng 18,0–22,2.
   - Cổ: tối đa 38,4 cm, chưa đo.
   - Đùi, bắp chân: chờ cổ chân.
   - Khối nạc 50,5 kg = **68–73 %** của mức tối đa ước tính 69,6–74,2 kg. FFMI chuẩn hóa của mức đó là 24,0–25,6, khớp với trần tự nhiên khoảng 25, nên công thức hợp lý.
3. **Lượng cơ, mỡ:**
   - FFMI 17,1 (chuẩn hóa 17,6) ≈ **P20** của nam 20–29 tuổi (InBody, Hàn Quốc): dưới trung bình.
   - Lên mức giữa cần +4,5 kg nạc; lên mức khá cần +8,7 kg.
   - SMI 7,4 ≈ mức giữa của nam Việt 18–29 tuổi; không báo động.
   - Mỡ 9,9 %, thấp hơn mức thường gặp 13,5 % ở nam châu Á cùng BMI 19. Mỡ nội tạng mức 1. Eo 73 cm (eo/cao 0,42).
4. **Cân đối:**
   - InBody: tay 100 %, chân 111 %, chênh 11,5 điểm → *có thể* tay kém chân. Lần đo lúc 20:19, nước dồn xuống chân nên chân đọc cao; cần một lần đo sáng để xác nhận.
   - Trái/phải: tay lệch 3 %, chân lệch 1 % → cân đối.
   - Thước dây: *có thể* ngực (kèm lưng hai bên) là phần kém nhất. Bắp tay 79 % so với ngực 73–77 %. Nếu cổ chân ≥ 19,4 cm thì chênh này vượt mức của 95/100 đàn ông, khi đó ngực vào ưu tiên tự động. Điều kiện: đo cổ chân trong khoảng 4 tuần kể từ lần đo bắp tay và ngực (03/11). Muộn hơn thì đo lại cả hai cùng lúc, vì vòng cũ hơn 35 ngày không được xét.
5. **28 tuần qua (22/04 → 03/11):**
   - Cân 57,0 → 56,1 (−0,9 kg). Với nhịp 0,25 %/tuần lẽ ra phải +3,9 kg. Đây là lý do chắc nhất cơ chưa tăng: không có phần ăn dư.
   - Cơ xương 29,9 → 28,5 (−1,4, sát sai số 1,4); nạc −2,4 kg (vượt sai số 2,0); mỡ +1,5 kg; % mỡ +2,7 (sai số 2,8).
   - Hai lần đo khác giờ và chưa chuẩn hóa, nên kết luận là *có thể đã giảm một ít cơ, chưa chắc*.
   - Năng lượng tính ra ≈ +50 kcal/ngày, tức gần cân bằng. Vì vậy phần nạc giảm, mỡ tăng **không phải do ăn thiếu**. Khả năng: tập chưa đủ nặng hoặc chưa đều, ít đạm, hoặc nước khác nhau lúc đo.
   - Forge không có nhật ký của giai đoạn này (Forge bắt đầu 28/10) nên không nói chắc hơn được. Mỡ tăng nhưng vẫn thấp: không đáng lo (phán quyết 2026-11-04).
6. **Vì sao chưa lên cơ (bây giờ):**
   - #1 là năng lượng (mức hành động).
   - Checklist: ✗ Cân tăng đúng nhịp · ? Đạm đủ · ? Ngủ từ 7 giờ · ? Tập đủ buổi.
   - Để nói được ba ô "?", cần 2 tuần ghi ăn và ngủ ≥ 4 ngày/tuần, và 16 lần cân trong 4 tuần.
7. **Mục tiêu hiển thị:**
   - kcal theo check-in;
   - đạm tối thiểu 90 g, nên nhắm 112 g (2,0 g/kg);
   - ngủ ≥ 7 giờ (nằm ~8 tiếng);
   - nhịp 0,25 %/tuần ≈ 0,14 kg/tuần (0,61 kg/tháng). Có nút "Đổi sang 0,5 %/tuần" ≈ 0,28 kg/tuần, khi đó cứ mỗi kg cân tăng thì có khoảng 0,37 kg là cơ xương (Forbes, chỉ để giải thích).
8. **Ưu tiên:**
   - Forge **chưa tự chọn**: tay chỉ có 1 điểm (InBody buổi tối), ngực chờ cổ chân.
   - Gợi ý: tay sau, tay trước; ngực ở trạng thái "chờ đo cổ chân".
   - Sheet "Chọn nhóm ưu tiên" mở sẵn với **tay sau, tay trước** (gợi ý) và **ngực** (chờ đo cổ chân), theo luật chọn sẵn ở §12. Ba nhóm này trùng với lời chủ dự án ("ngực tay … nhỏ"). Chủ dự án bấm lưu thì Forge xếp chỗ theo bằng chứng: tay sau → tay trước → ngực.
   - **Tuần đầu:** Kéo + duỗi tay sau qua đầu bằng cáp ×2 + bay ngực bằng cáp ×2 (54 phút); Đẩy + cuốn tạ đơn ghế dốc ×2 (51 phút). Tay sau 9,5 → 11,5; tay trước 11 → 13; ngực 10 → 12.
   - **Từ tuần 2:** Kéo + duỗi tay sau qua đầu ×4 + bay ngực ×3 (60 phút, 21 hiệp); Đẩy + cuốn ghế dốc ×4 (56 phút). Tay sau 13,5; tay trước 15; ngực 13, thiếu 1 hiệp vì hết giờ. Ở 75 phút thì đủ 14 / 13,5 / 15.
   - Các nhóm khác giữ nguyên số hiệp. Chỉ vai trước (10 → 11,5) và cẳng tay (2,5 → 4,5) tăng theo phần phụ.
   - Khi đã đo cổ chân ≥ 19,4 cm, ngực có 2 điểm và được xếp trước: ngực 14, tay sau 14,5, tay trước 15 (Thân dưới thêm 2 hiệp tay sau, 60 phút).
9. **Cần làm thêm**, theo thứ tự:
   1. đo cổ chân;
   2. đo cổ và bắp chân;
   3. đo đùi;
   4. InBody buổi sáng khi tiện, để xác nhận tay kém chân;
   5. cân ≥ 4 sáng mỗi tuần;
   6. ghi ăn và ghi ngủ ≥ 4 ngày mỗi tuần;
   7. lần so cơ, mỡ tiếp theo trên InBody khoảng **26/01/2027**, buổi sáng, chưa ăn, chưa tập, đã đi vệ sinh, cùng máy InBody270.

---

## 16. Đợt làm

| Đợt | Nội dung | Xong khi |
|---|---|---|
| 1. Phân tích, chỉ đọc | `frame.ts`; `analysis.ts` (§5.2–5.6, §5.8–5.9); `lagSignals`; thẻ `body.frame`, `body.potential`, `body.balance`, `body.muscle_mass`, `body.scan_change`; `GET /api/body/analysis` (focus chỉ có `candidates`, `pending`); trang `/phan-tich` các khối 1, 3–6 và 8; lối vào | §14.1, phần §14.2 của đợt này xanh; chủ dự án thấy §15 mục 1–5 và 9 |
| 2. Cưỡng chế | migration; `PUT /api/body/focus`; `chooseFocus`, `replayFocus`, `focusDose`, `allocateFocus`; Bước 6a của `buildSession` và nhánh buổi ngắn; `WeekVolumeRow.focus`; thẻ `focus.*`; khối 2 của trang; `FocusSheet` | §14.3, §14.4 xanh; đột biến §14.5 đỏ đúng chỗ |
| 3. Lý do và theo dõi | §5.7 (`weightSlope`, bảng năng lượng, nguyên nhân, checklist), thẻ `body.gain_cause`, khối 7; §8 (phán sau 8 tuần, thang leo thang); `progressView.analysis` cho trợ lý | phần còn lại của §14.2, mô phỏng API 8 tuần |

Trước khi làm đợt nào: dùng worktree riêng (`using-git-worktrees`), vì agent khác đang sửa `builder.ts`, `assemble.ts`, `inbody.ts`.

---

## 17. Rủi ro, cố ý bỏ qua, việc nhờ agent khác, quyết định cần chủ dự án

### 17.1 Rủi ro

1. **Công thức Butt** chưa bình duyệt và kém chính xác nhất ở cổ tay rất nhỏ so với chiều cao, đúng trường hợp của chủ dự án:
   - Butt tự nói người rất gầy chỉ đạt khoảng 95 % mức dự đoán;
   - cổ tay 15 cm của chủ dự án nhỏ hơn P5 của nam Mỹ gốc Á trong ANSUR (15,4 cm, đo trên mỏm xương).

   Vì vậy mức tối đa chỉ dùng để mô tả và để so **tương đối** giữa các vòng. Không bao giờ dùng làm đích bắt buộc.
2. **Độ lệch "bình thường" lấy từ ANSUR**, mà ANSUR đo khác Forge ở vài vòng:
   - cổ tay trên mỏm xương;
   - ngực lúc hít vào;
   - đùi ở nếp mông.

   Chênh bắp tay − ngực của chủ dự án có thể nhỏ hơn 1–3 điểm nếu tính đúng cách đo, tức sát P90–P95. Vì vậy phép so hai vòng chỉ có độ chắc vừa và cần cổ chân đo thật.
3. **InBody:**
   - % từng vùng so với cân nặng hiện tại, không phải mức lý tưởng;
   - thay đổi từng vùng giữa hai lần đo không tin được;
   - đo buổi tối lệch về phía chân.

   Đã chặn bằng luật "InBody tối đa 1 điểm" và độ chắc thấp cho lần đo sau 10:00.
4. **Tự đo sai:**
   - cổ có thể đọc cao hơn khoảng 2 cm so với người khác đo;
   - không được trộn số tự đo với số người khác đo trong một chuỗi;
   - `GIRTH.mdcCm` giữ nguyên, không hạ.
5. **Không có nhật ký trước 28/10/2026:** lý do của giai đoạn 22/04 → 03/11 chỉ dựa vào hai phiếu InBody; trang nói rõ điều này.
6. **Hai màn hình có thể nói khác nhau** cho tới khi agent InBody áp §17.3:
   - thẻ InBody hiện nói "Cơ giảm, mỡ tăng" (ngưỡng 1 kg);
   - phân tích nói "có thể … chưa chắc" (ngưỡng MDC).

   Hai bên cùng chiều, chỉ khác mức chắc.
7. **Chế độ tự động tính lại từ đầu mỗi lần:** sửa hoặc xóa một lần đo cũ có thể đổi ngày bắt đầu của khối ưu tiên. Chấp nhận được, vì đúng với dữ liệu.
8. **Ngưỡng làm tròn:** chỗ xếp ≥ 2 hiệp làm vài nhóm vượt mục tiêu ≤ 1 hiệp, ví dụ tay sau 14,5 ở 60 phút. Vẫn ≤ trần.
9. **Lợi ích của số hiệp thêm** ở người mới là vừa phải: khoảng +0,24 % cỡ cơ mỗi hiệp quanh 13 hiệp/tuần (Pelland). Đòn bẩy lớn nhất của chủ dự án vẫn là ăn dư. Trang luôn xếp năng lượng trước.
10. **Engine bảo đảm quy trình, không bảo đảm kết quả** (§0). Nếu chủ dự án không đồng ý cách hiểu này thì cần quyết lại câu chữ (§17.4).

### 17.2 Cố ý bỏ qua lần này

- Xem lại §2.6: tỉ lệ Reeves, McCallum, khuỷu tay, % cẳng tay, Butt cho nữ, đổi sang DXA, bộ chia √V.
- **Chuỗi cẳng tay "nắm chặt tay":** cần thêm một vòng mới. Làm sau, nếu chủ dự án muốn so cẳng tay.
- **Lưu câu trả lời trước khi đo InBody** (nhịn ăn, đã tập chưa, đã đi vệ sinh chưa): cần sửa schema của InBody, phần của agent InBody. Hiện chỉ kiểm được giờ đo.
- **Đổi thứ hạng mặc định** để bài tay sau nền là duỗi qua đầu (Maeo 2023): ảnh hưởng mọi người dùng. Chỉ bài ưu tiên dùng điều này.
- **Các mẹo:** hiệp cuối tới gần hết sức cho bài ưu tiên, AMRAP, chia đạm theo bữa, đạm trước khi ngủ.
- **Tự đổi `level`** khi FFMI thấp.
- **Bài tập cổ:** không bao giờ.
- **`profiles.neckCm`** (nhập lúc bắt đầu): không trộn vào chuỗi vòng cổ, vì cách đo không rõ.

### 17.3 Việc nhờ agent khác (không sửa trong phụ lục này)

**Agent InBody** (`inbody.ts`, `routes/inbody.ts`, `components/inbody/*`):
1. Export `fatKgOf`, `leanKgOf`, `clockOf` từ `inbody.ts`, và `scansOf` từ `routes/inbody.ts`.
2. `trendOf`: dùng MDC95/MDC80 của §2.2 thay cho `INBODY.noiseKg = 1`, để hai màn hình nói cùng một mức chắc.
3. Lệch trái/phải: dùng `d = 100 × abs(P − T) / max(P, T)`. Tay: 6 hơi lệch, 10 lệch nhiều; chân: 3 và 5 (Professional's Guide). Thay cho 5 điểm %.
4. Sửa chú thích "% of ideal" thành "lean mass against InBody's expected amount for the current weight" (trang InBody 270).
5. SMI: bỏ mức "sát mức thấp" cho người dưới 40 tuổi, vì AWGS là sàn cho người lớn tuổi. Thay bằng vị trí so với người Việt cùng tuổi (VOS).
6. `AdviceCard`: thay dòng "Tập trung" (7 nhóm của `UPPER_FOCUS`, không được cưỡng chế) bằng ưu tiên của phân tích, kèm link `/phan-tich`. Đánh dấu `InBodyAdvice.focus` là bỏ dần.
7. Bảng % mỡ khỏe mạnh: Gallagher có bảng riêng cho người châu Á (nam 20–39 tuổi: 13 / 23 / 28), trong khi `PBF_BANDS` đang dùng bảng người da trắng (8 / 20 / 25). Đổi bảng sẽ làm mức 9,9 % của chủ dự án thành "thấp". Việc này để chủ dự án quyết (§17.4).
8. `INBODY.limbGapPct` (8) đang quyết câu "Tay đang kém chân" trên thẻ InBody, còn phân tích dùng 10 (research 5e, training-17). Nên đưa về 10 để hai màn hình cùng ngưỡng.

**Agent tiến độ/ăn uống** (`routes/progress.ts`):
1. Export `foodDaysFor` và `liftsFor`.
2. Nếu chủ dự án đồng ý mục 2 của §17.4, đổi `MACROS.proteinGPerKg` thêm `gain: 2.0`.

### 17.4 Quyết định cần chủ dự án

1. **Cách hiểu "đảm bảo tăng cơ":** bảo đảm quy trình (đủ đầu vào, kiểm tra sau 8–12 tuần, leo thang), không hứa số kg. *Đề xuất: đồng ý.*
2. **Chỉ tiêu đạm khi tăng cân 2,0 g/kg thay vì 1,6** (khoảng 112 g thay vì 90 g cho chủ dự án), để bù việc nhật ký ghi thiếu. *Đề xuất: đồng ý.* Đây là việc riêng, đổi `MACROS`, nên tách khỏi phụ lục này.
3. **Nhịp tăng cân 0,5 %/tuần cho chủ dự án** (khoảng 0,28 kg/tuần; nghiên cứu gợi ý 0,35–0,5 % cho người mới, mỡ thấp). Nhịp 0,25 % đúng bằng chứng nhưng chậm tới mức khoảng 6 tuần mới phân biệt được với nhiễu. *Đề xuất: hiện nút, chủ dự án tự bấm.*
4. **Ưu tiên ngay bây giờ: [ngực, tay sau, tay trước] theo lựa chọn của chủ dự án**, hay chờ đo cổ chân để Forge tự chọn. *Đề xuất: chọn ngay*. Chi phí chỉ là phút trống của buổi Đẩy và Kéo; không nhóm nào mất hiệp.
5. **Bảng % mỡ khỏe mạnh cho người châu Á** trên thẻ InBody (§17.3 mục 7). *Đề xuất: giữ như hiện tại cho tới khi có bảng InBody cho người Việt.*
6. **Vòng vai.** Chủ dự án quyết định 2026-11-04: "vẫn phải nên đo thêm vai... cơ vai cũng cần tập trung", rồi nói rõ: vai chỉ thành nhóm ưu tiên "nếu thấy cần, hoặc engine cho phép". Vì vậy có thêm vòng thứ 11, `shoulder`, và đây là dữ liệu cho engine, không phải một ưu tiên ép sẵn:
   - Vòng vai không bắt buộc. Để trống thì không có gì đổi với bất kỳ ai: không có tín hiệu, không có mục `pending`, không có mục `missing`.
   - Luật §6.1 (vai ÷ ngực) là đường duy nhất dẫn tới `side_delts`. `chooseFocus` giữ nguyên logic điểm và giữ chỗ: mức `clear` được 2 điểm nên vào được, mức `possible` được 1 điểm nên không tự vào.
   - Không có gì khác ép vai vào ưu tiên. Không mã cứng ưu tiên nào cho chủ dự án. Số của chủ dự án hiện là ngực 82, vai chưa đo.
   - Đo vai nên có người giúp; đo một mình thì nhìn gương để giữ thước ngang ở sau lưng. `GIRTH.shoulder` cùng lớp với ngực.
   - Vai vẫn không có mức tối đa của Butt, nên không nằm trong `LAG_SITES` và không vào phép tính gap.
   - Chưa làm: vòng mới cho bộ giải thước dây của 3D (bước sau); `focusSite("side_delts")` ở §8 vẫn `null`, vì đổi sang vai sẽ làm người chọn tay nhóm này mà chưa đo vai nhận `inputs_missing`.

**Đã chốt 2026-11-04.** Chủ dự án giao: "tự quyết hết đi". Mục 1–3 và 5 theo đề xuất. Mục 4 là Forge tự chọn, vì cổ chân đã đo (20 cm). Mục 6 theo quyết định của chủ dự án ở trên. Chủ dự án có quyền bác từng mục.
