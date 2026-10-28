# Phần 2: Bằng chứng cho "Kỳ vọng tăng tiến" và bộ chỉnh calo hằng tuần

- **Ngày:** 2026-10-28. Đây là bước nghiên cứu chỉ đọc, làm đầu vào cho plan Phần 2 và cho `packages/content/src/evidence.ts`.
- **Cách xác minh:**
  - Mọi DOI được tra qua `https://api.crossref.org/works/<DOI>` ngày 2026-10-28, đối chiếu tiêu đề, tác giả đầu, năm và tạp chí.
  - PMID tra bằng PubMed E-utilities (`esearch …[doi]`).
  - Số liệu chính đọc từ abstract PubMed (`efetch`) hoặc từ toàn văn mở (Europe PMC, PDF công khai).
- **Ký hiệu nguồn của từng con số:**
  - **(abs)**: đọc từ abstract PubMed.
  - **(tv)**: đọc từ toàn văn.
  - **(02)**: chỉ có trong `docs/research/`, chưa đối chiếu lại với toàn văn.
- **Nhãn bằng chứng:** theo thang `docs/research/02 §0.1`. Bốn mức mạnh / trung bình / yếu / heuristic ứng với enum `strong | moderate | weak | heuristic` của `EvidenceCard.sources[].strength`.
- **Đã dùng lại từ `docs/research/`:** Hall & Chow 2011, Sanghvi 2015, Kreitzman 1992, Orsama 2014, White 2011, Hall 2008, Hall 2011, Thomas 2013, Helms 2014, Garthe 2011, Murphy & Koehler 2022, Iraki 2019, Helms 2023, Barakat 2020, Pelland 2026, ACSM 2009. Tất cả đã xác minh lại DOI.
- **Nguồn mới tìm:** Kraemer & Ratamess 2004, Rhea 2003, Ahtiainen 2016, Hubal 2005, Steele 2023, Garthe 2013, Latella 2020, Grgic 2020, Androulakis-Korakakis 2020, Atkinson & Batterham 2015, Benito 2020, Peterson 2011, Schoenfeld 2017, Turicchi 2020, Bhutani 2017, Polidori 2016, Thomas 2014.

## 0. Kết luận chính

1. **Sức mạnh.** Bằng chứng tốt cho *hình dạng* của đường tăng: nhanh lúc đầu, chậm dần theo trình độ, và khác nhau rất nhiều giữa người với người. **Không tìm thấy meta-analysis nào cho con số "% mỗi tuần theo trình độ".** Dải theo trình độ ở §2.5 là heuristic tổng hợp và phải gắn nhãn như vậy.
2. **Cơ/khối nạc.**
   - Nam chủ yếu chưa tập: trung bình khoảng +1,5 kg sau khoảng 10 tuần (Benito 2020).
   - Người đã tập: ăn dư nhiều hơn chủ yếu thêm mỡ (Helms 2023; Garthe 2013).
   - Các mức 1–1,5 / 0,5–1 / 0,25–0,5 % cân nặng mỗi tháng là **quy ước của huấn luyện viên (heuristic)**, không được dùng làm nguồn cho thẻ.
3. **Nhiễu cân.**
   - Ở người đang cân bằng năng lượng, thay đổi cân sau 2 tuần có SD khoảng 1,2 kg, và khoảng 84% là khối nạc/nước (Bhutani 2017).
   - Cân dao động trong tuần khoảng 0,35% (Turicchi 2020).
   - Muốn ước tính thay đổi năng lượng ăn vào với CI95 dưới 300 kcal/ngày, cần cân hằng ngày hơn 28 ngày (Hall & Chow 2011).
   - Tính suy ra: với 14 ngày cân hằng ngày, 1 SE của tốc độ là 0,23 kg/tuần, xấp xỉ chính tốc độ mục tiêu.
4. **±150 kcal/tuần.** **Không có nguồn peer-review nào cho con số 150.** Lập luận suy ra (heuristic):
   - Một bước 150 kcal/ngày nhỏ hơn 1 SE nhiễu của ước tính 14 ngày (255–341 kcal/ngày).
   - Nó vẫn lớn hơn 10 lần mức trôi sinh lý dự kiến mỗi tuần (khoảng 8–12 kcal/ngày).
   - Với bước này, sai lệch prior khoảng 500 kcal được sửa trong khoảng 3–4 tuần.
5. **Mâu thuẫn cần chốt (§3.1).** Research 02 §1.5 (A5, kẹp (a)) và bảng ở 00 ghi **200 kcal/tuần**. Spec §7.7 và §8.1, roadmap và brief ghi **±150**.

## 1. Bảng nguồn đã xác minh

Cột "Tiêu đề" là tiêu đề Crossref trả về. Mọi DOI dưới đây đều resolve; riêng Hubal 2005 không có DOI.

### 1(a). Tốc độ tăng sức mạnh (1RM/e1RM)

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Số liệu chính | Mức |
|---|---|---|---|---|---|---|
| A1 | Kraemer WJ, Ratamess NA. 2004. *Med Sci Sports Exerc* 36(4):674–688 | 10.1249/01.MSS.0000121945.36635.61 · 15064596 | Fundamentals of Resistance Training: Progression and Exercise Prescription | Tổng quan tường thuật (không hệ thống) | (tv) Sức mạnh tăng khoảng 40% ở người "chưa tập", 20% "tập vừa", 16% "đã tập", 10% "nâng cao", 2% "ưu tú", qua các nghiên cứu dài 4 tuần–2 năm. Nguồn gốc là ACSM 2002 (DOI 10.1097/00005768-200202000-00027, đã xác minh). Ở nghiên cứu 11–16 tuần, phần lớn mức tăng nằm trong 4–8 tuần đầu. Dẫn Rhea 2003: ES của người chưa tập lớn hơn (theo cường độ 1,60–2,80 so với 0,65–1,80). Thời lượng không đồng nhất nên **không quy ra %/tuần được** | yếu · `weak` |
| A2 | Rhea MR, Alvar BA, Burkett LN, Ball SD. 2003. *Med Sci Sports Exerc* 35(3):456–464 | 10.1249/01.MSS.0000053727.63505.D4 · 12618576 | A Meta-analysis to Determine the Dose Response for Strength Development | 140 nghiên cứu, 1.433 ES | (abs) Đáp ứng khác nhau theo trình độ. Người chưa tập tối ưu ở khoảng 60% 1RM, 3 buổi/tuần mỗi nhóm cơ; người đã tập khoảng 80% 1RM, 2 buổi/tuần; cả hai nhóm 4 set mỗi nhóm cơ. Chỉ có ES, không quy ra % | trung bình · `moderate` |
| A3 | Ahtiainen JP et al. 2016. *Age (Dordr)* 38(1):10 | 10.1007/s11357-015-9870-1 · 26767377 | Heterogeneity in resistance training-induced muscle strength and mass responses in men and women of different ages | Gộp dữ liệu người chưa tập 19–78 tuổi; n = 287, trong đó 72 đối chứng | (abs) Sức mạnh +21,1 ± 11,5% (từ −8 đến +60%). Cỡ cơ +4,8 ± 6,1% (từ −11 đến +30%). Tuổi và giới không ảnh hưởng. 12% "đáp ứng cao" và 7% "đáp ứng thấp" về sức mạnh. **Thời lượng chương trình không có trong abstract; toàn văn bị CAPTCHA/đăng nhập chặn → chưa xác minh, không quy ra %/tuần** | trung bình · `moderate` |
| A4 | Hubal MJ et al. 2005. *Med Sci Sports Exerc* 37(6):964–972 | **không có DOI** (Crossref và doi.org đều báo không tìm thấy) · 15947721 | Variability in muscle size and strength gain after unilateral resistance training (tiêu đề lấy từ PubMed) | 585 người chưa tập (342 nữ, 243 nam); 12 tuần tập cơ gập khuỷu một tay | (abs) 1RM từ 0 đến +250% (0 đến +10,2 kg). CSA từ −2 đến +59%. Nữ tăng sức mạnh tương đối nhiều hơn nam; CSA của nam tăng hơn nữ 2,5%. Bài đơn khớp, mức nền nhỏ nên % rất lớn; không đại diện cho bài đa khớp | trung bình · `moderate` |
| A5 | Steele J et al. 2023 (online 2022). *Res Q Exerc Sport* 94(4):913–930 | 10.1080/02701367.2022.2070592 · 35591809 | Long-Term Time-Course of Strength Adaptation to Minimal Dose Resistance Training Through Retrospective Longitudinal Growth Modeling | Hồ sơ hồi cứu 14.690 người (60% nữ, 48 ± 11 tuổi). Liều tối giản: 1 buổi/tuần, mỗi bài 1 set tới failure, 6 bài; theo dõi tới 6,8 năm | (abs) Tăng khoảng 30–50% trong năm đầu. Gần như chững sau khoảng 1–2 năm; sau 6 năm đạt khoảng 50–60% so với ban đầu. Đường cong tuyến tính–log, tức tăng dồn về đầu. Giới, cân nặng và tuổi ít ảnh hưởng | yếu · `weak` (quan sát, một công ty; n rất lớn) |
| A6 | Garthe I, Raastad T, Refsnes PE, Sundgot-Borgen J. 2013 (online 2012). *Eur J Sport Sci* 13(3):295–303 | 10.1080/17461391.2011.643923 · 23679146 | Effect of nutritional intervention on body composition and performance in elite athletes | RCT, 39 VĐV ưu tú (khoảng 19 tuổi), 8–12 tuần, thêm 4 buổi tạ/tuần. So sánh ăn dư theo thực đơn với ăn tự do | (abs) 1RM +6–12% ở **cả hai** nhóm. Cân +3,9% so với +1,5%. Mỡ +15% so với +3%. Mức tăng LBM không khác giữa hai nhóm | trung bình · `moderate` |
| A7 | Latella C, Teo WP, Spathis J, van den Hoek D. 2020. *J Strength Cond Res* 34(9):2412–2418 | 10.1519/JSC.0000000000003657 · 32865942 | Long-Term Strength Adaptation: A 15-Year Analysis of Powerlifting Athletes | 1.897 VĐV powerlifting (626 nữ, 1.271 nam); dữ liệu thi đấu trong 15 năm | (abs) Tổng ba bài tăng 0,15 ± 0,44 kg/ngày ở nam và 0,12 ± 0,69 kg/ngày ở nữ. Tổng ban đầu 513 kg (nam), 289 kg (nữ). Nhóm nam mạnh nhất tăng chậm hơn (0,102 so với 0,211 kg/ngày). Suy ra khoảng 0,9%/tháng (nam) và 1,3%/tháng (nữ), xem §2.4. SD lớn hơn trung bình | yếu · `weak` |
| A8 | Grgic J, Lazinica B, Schoenfeld BJ, Pedisic Z. 2020. *Sports Med Open* 6:31 | 10.1186/s40798-020-00260-z · 32681399 | Test–Retest Reliability of the One-Repetition Maximum (1RM) Strength Assessment: a Systematic Review | 32 nghiên cứu, n = 1.595 | (abs) ICC 0,64–0,99 (trung vị 0,97). CV 0,5–12,1% (trung vị 4,2%), đúng cho mọi trình độ, giới và tuổi. Hệ quả: 1RM thay đổi vài % giữa hai buổi có thể chỉ là nhiễu | trung bình · `moderate` |
| A9 | Pelland JC et al. 2026 (online 2025-12-04). *Sports Med* 56(2):481–505 | 10.1007/s40279-025-02344-w · 41343037 | The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains | 67 nghiên cứu, 2.058 người (79% nam, khoảng 25 tuổi) | (abs) Volume càng cao thì cơ và sức càng tăng, nhưng lợi ích giảm dần, rõ hơn ở sức mạnh. Tần suất làm tăng sức mạnh (cũng giảm dần) nhưng gần như không ảnh hưởng phì đại. Mô hình đã hiệu chỉnh theo thời lượng và trình độ. Không cho con số %/tuần | trung bình · `moderate` |
| A10 | Androulakis-Korakakis P, Fisher JP, Steele J. 2020. *Sports Med* 50(4):751–765 | 10.1007/s40279-019-01236-0 · 31797219 | The Minimum Effective Training Dose Required to Increase 1RM Strength in Resistance-Trained Men: A Systematic Review and Meta-Analysis | Nam đã tập; 6 nghiên cứu, 5 vào meta | (abs) 1 set, 1–3 buổi/tuần trong 8–12 tuần: tổng 1RM +12,1 kg (8,2–16,0); squat +17,5 kg (8,5–26,5); bench +8,3 kg (0,7–15,8). Không có mức nền nên không quy ra % | trung bình · `moderate` |
| A11 | Ratamess NA et al. (ACSM) 2009. *Med Sci Sports Exerc* 41(3):687–708 | 10.1249/MSS.0b013e3181915670 · 19204579 | Progression Models in Resistance Training for Healthy Adults | Position stand, đã được ACSM 2026 cập nhật | (tv) Mức cải thiện phụ thuộc trình độ và di truyền. Ở người chưa tập, thích nghi thần kinh chiếm ưu thế giai đoạn đầu; phì đại thấy rõ trong 6 tuần đầu. **Không chứa** dãy 40/20/16/10/2% | trung bình · `moderate` |
| A12 | Atkinson G, Batterham AM. 2015. *Exp Physiol* 100(6):577–588 | 10.1113/EP085070 · 25823596 | True and false interindividual differences in the physiological response to an intervention | Tổng quan phương pháp | (abs) Biến thiên ngẫu nhiên trong cùng một người (kể cả sai số đo) làm "dải đáp ứng" quan sát được rộng hơn khác biệt thật. Muốn biết khác biệt thật phải so SD của thay đổi với nhóm đối chứng. Hệ quả suy ra: các dải −8…+60% (A3) và 0…+250% (A4) là **cận trên** của khác biệt giữa người | trung bình · `moderate` |

### 1(b). Tốc độ tăng cơ / khối nạc

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Số liệu chính | Mức |
|---|---|---|---|---|---|---|
| B1 | Benito PJ et al. 2020. *Int J Environ Res Public Health* 17(4):1285 | 10.3390/ijerph17041285 · 32079265 | A Systematic Review with Meta-Analysis of the Effect of Resistance Training on Whole-Body Muscle Growth in Healthy Adult Males | 111 nghiên cứu, 158 nhóm, 1.927 nam khỏe mạnh; can thiệp 4–24 tuần, trung bình **10,4 ± 5,4 tuần** với FFM (tv) | (abs) Khối cơ (gộp FFM, LMM, SMM) +1,53 kg (CI95 1,30–1,76). Không biến nào về người tham gia (tuổi, cân nặng, thời lượng) giải thích được khác biệt; số set mỗi buổi quá nhiều thì bất lợi. (tv) Phân nhóm đã tập và chưa tập không khác biệt có ý nghĩa, xem §3.6. Suy ra khoảng 0,6 kg/tháng (§2.4) | trung bình · `moderate` |
| B2 | Peterson MD, Sen A, Gordon PM. 2011. *Med Sci Sports Exerc* 43(2):249–258 | 10.1249/MSS.0b013e3181eb6265 · 20543750 | Influence of Resistance Exercise on Lean Body Mass in Aging Adults | 49 nghiên cứu, 1.328 người từ 50 tuổi | (abs) LBM +1,1 kg (0,9–1,2). Volume cao hơn thì tăng nhiều hơn, tuổi càng cao thì tăng càng ít. I² = 84%. Thời lượng trung bình **chưa xác minh** (toàn văn không mở) | trung bình · `moderate` |
| B3 | Schoenfeld BJ, Ogborn D, Krieger JW. 2017 (online 2016). *J Sports Sci* 35(11):1073–1082 | 10.1080/02640414.2016.1210197 · 27433992 | Dose-response relationship between weekly resistance training volume and increases in muscle mass: A systematic review and meta-analysis | 15 nghiên cứu, 34 nhóm | (abs) Mỗi set thêm mỗi tuần làm % tăng cỡ cơ tăng thêm khoảng 0,37%. Volume cao so với thấp chênh 3,9 điểm %. Dùng để biết % tăng cơ phụ thuộc volume | trung bình · `moderate` |
| B4 | Helms ER et al. 2023. *Sports Med Open* 9:102 | 10.1186/s40798-023-00651-y · 37914977 | Effect of Small and Large Energy Surpluses on Strength, Muscle, and Skinfold Thickness in Resistance-Trained Individuals: A Parallel Groups Design | 21 người đã tập được phân ngẫu nhiên, 17 hoàn thành; 8 tuần, 3 buổi/tuần; ăn duy trì, dư 5% hoặc dư 15% | (abs) Tăng cân nhanh hơn chủ yếu làm tăng nếp gấp da, tức mỡ; không làm 1RM hay độ dày cơ tăng thêm. Có ngoại lệ: nhóm dư 15% tăng 1RM bench nhiều hơn, và bắp tay trước có thể nhỉnh hơn chút | yếu · `weak` |
| B5 | Iraki J et al. 2019. *Sports* 7(7):154 | 10.3390/sports7070154 · 31247944 | Nutrition Recommendations for Bodybuilders in the Off-Season: A Narrative Review | Tổng quan tường thuật | (tv) Bảng tóm tắt: tăng khoảng 0,25–0,5% cân nặng mỗi tuần (mới/trung cấp) và khoảng 0,25% (nâng cao); ăn dư +10–20% so với +5–10%. Thân bài ghi "0,25–0,5 **kg**/tuần", lệch đơn vị với bảng, xem §3.4. Tốc độ tăng cơ có thể chậm lại khi đã tập lâu | yếu · `weak` |
| B6 | Barakat C et al. 2020. *Strength Cond J* 42(5):7–21 | 10.1519/SSC.0000000000000584 · (không có trong PubMed) | Body Recomposition: Can Trained Individuals Build Muscle and Lose Fat at the Same Time? | Tổng quan tường thuật | (02) Đã ghi nhận recomposition ở người đã tập khi tập tiến triển và ăn nhiều protein. Chưa đọc abstract hay toàn văn | yếu · `weak` |
| B7 | Murphy C, Koehler K. 2022 (online 2021). *Scand J Med Sci Sports* 32(1):125–137 | 10.1111/sms.14075 · 34623696 | Energy deficiency impairs resistance training gains in lean mass but not strength: A meta-analysis and meta-regression | RCT tập kháng lực khi thâm hụt, từ 3 tuần trở lên | (abs) Thâm hụt làm giảm mức tăng khối nạc (ES −0,57, p = 0,02). Mức tăng sức mạnh tương đương (ES −0,31, p = 0,28). Meta-regression: thâm hụt khoảng 500 kcal/ngày làm mất mức tăng khối nạc | trung bình · `moderate` |
| B8 | Garthe I et al. 2011. *Int J Sport Nutr Exerc Metab* 21(2):97–104 | 10.1123/ijsnem.21.2.97 · 21558571 | Effect of Two Different Weight-Loss Rates on Body Composition and Strength and Power-Related Performance in Elite Athletes | RCT, 24 VĐV, 4 buổi tạ/tuần | (abs) Nhóm giảm 0,7%/tuần: LBM +2,1%, 1RM tăng. Nhóm đặt mục tiêu 1,4%/tuần (thực tế khoảng 1,0%/tuần): LBM −0,2%, tức không tăng | trung bình · `moderate` |
| (A6) | Garthe 2013, xem A6 | | | | Ăn thêm khoảng 600 kcal/ngày không làm LBM tăng hơn, nhưng mỡ tăng +15% so với +3% | |

**Quy ước huấn luyện viên (heuristic, không peer-review, KHÔNG làm nguồn thẻ):**

| ID | Tên | Nội dung | Nguồn gốc | Mức |
|---|---|---|---|---|
| H1 | "Mô hình Aragon" | Tăng cơ khoảng 1–1,5% cân nặng mỗi tháng (mới), 0,5–1% (trung cấp), 0,25–0,5% (nâng cao) | Bản tin hoặc bài viết của A. Aragon, được blog và diễn đàn trích lại. Có trang ghi đơn vị là "mỗi năm" cho mức nâng cao, tức đơn vị không nhất quán | heuristic |
| H2 | "Mô hình McDonald" | Nam: năm 1 khoảng 9–11 kg, năm 2 khoảng 4,5–5,5 kg, năm 3 khoảng 2–3 kg, sau đó khoảng 1–1,5 kg/năm; nữ thường lấy một nửa | Bài viết của L. McDonald, được blog trích lại | heuristic |

Hai mô hình này khớp *hướng* với B1 và B5 (người mới tăng nhanh nhất). Không có thử nghiệm nào kiểm định chúng. Nếu UI hiển thị thì phải ghi "quy ước, không phải số đo".

### 1(c). Nhiễu cân hằng ngày, và vì sao xu hướng cần 2–4 tuần

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Số liệu chính | Mức |
|---|---|---|---|---|---|---|
| C1 | Hall KD, Chow CC. 2011. *Am J Clin Nutr* 94(1):66–74 | 10.3945/ajcn.111.014399 · 21562087 | Estimating changes in free-living energy intake and its confidence interval | Mô hình; kiểm tra trên dữ liệu nuôi ăn nội trú có kiểm soát và trên "người ảo" có dao động nước và lượng ăn thực tế | (abs) Cần cân **hằng ngày trong hơn 28 ngày** để ước tính thay đổi năng lượng ăn vào với CI95 dưới 300 kcal/ngày; kết quả ít phụ thuộc thành phần cơ thể hay mức vận động. (02) Nhiễu 0,5 kg; ρ = 9.100 kcal/kg; ε = 22 kcal/kg/ngày; SD 180 kcal/ngày ở 28 ngày; fit tuyến tính hợp lệ khi cửa sổ ngắn hơn khoảng 60 ngày | trung bình · `moderate` |
| C2 | Bhutani S, Kahn E, Tasali E, Schoeller DA. 2017. *Physiol Rep* 5(13):e13336 | 10.14814/phy2.13336 · 28676555 | Composition of two-week change in body weight under unrestricted free-living conditions | 46 người lớn, 2 nhóm; sống tự do 2 tuần; đo bằng DXA và nước toàn cơ thể | (abs) Thay đổi cân sau 2 tuần là 0,26 ± **1,2 kg**, phù hợp với cân bằng năng lượng. 84% thay đổi là FFM. Mật độ năng lượng của thay đổi ngắn hạn 1–3 kg chỉ khoảng **2.380 kcal/kg** | yếu · `weak` (n nhỏ) |
| C3 | Orsama AL et al. 2014. *Obes Facts* 7(1):36–47 | 10.1159/000356147 · 24504358 | Weight Rhythms: Weight Increases during Weekends and Decreases during Weekdays | 80 người lớn, 4.657 lần cân, theo dõi 15–330 ngày | (abs) Cân cao nhất vào Chủ nhật và thứ Hai rồi giảm dần trong tuần; tăng từ thứ Bảy, giảm từ thứ Ba | yếu · `weak` |
| C4 | Turicchi J et al. 2020. *PLoS One* 15(4):e0232152 | 10.1371/journal.pone.0232152 · 32353079 | Weekly, seasonal and holiday body weight fluctuation patterns among individuals engaged in a European multi-centre behavioural weight loss maintenance intervention | Thử nghiệm NoHoW: 1.421 người (phân tích theo tuần), 1.062 (Giáng sinh), 1.242 (theo mùa) | (abs) Dao động trong tuần **0,35%**: tăng cuối tuần, giảm ngày thường. Mùa Giáng sinh +1,35%, không bù hết trong các tháng sau. Tương tự Tết ở Việt Nam (suy luận) | trung bình · `moderate` (mô tả, n lớn) |
| C5 | Kreitzman SN, Coxon AY, Szaz KF. 1992. *Am J Clin Nutr* 56(1 Suppl):292S–293S | 10.1093/ajcn/56.1.292S · 1615908 | Glycogen storage: illusions of easy weight loss, excessive weight regain, and distortions in estimates of body composition | 11 người ăn VLCD trong 4 ngày | (abs) Glycogen được trữ kèm 3–4 phần nước, làm cân dao động lúc bắt đầu ăn kiêng và khi nạp lại carb. (02) Lệch 1–2 kg | yếu · `weak` |
| C6 | White CP et al. 2011. *Obstet Gynecol Int* 2011:138451 | 10.1155/2011/138451 · 21845193 | Fluid Retention over the Menstrual Cycle: 1-Year Data from the Prospective Ovulation Cohort | 62 phụ nữ, 765 chu kỳ, nhật ký tự ghi | (abs) "Giữ nước" tự đánh giá cao nhất vào ngày đầu hành kinh, thấp nhất giữa pha nang noãn, tăng dần trong 11 ngày quanh rụng trứng | yếu · `weak` |
| C7 | Sanghvi A et al. 2015. *Am J Clin Nutr* 102(2):353–358 | 10.3945/ajcn.115.111070 · 26040640 | Validation of an inexpensive and accurate mathematical method to measure long-term changes in free-living energy intake | CALERIE, n = 140, 2 năm | (abs) Mô hình chỉ dùng nhân khẩu học và cân lặp lại: trung bình nhóm lệch không quá 40 kcal/ngày so với DLW/DXA. RMSD từng người 215 kcal/ngày; phần lớn trong khoảng 132 kcal/ngày | trung bình · `moderate` |

### 1(d). Bước chỉnh ±150 kcal/tuần

Dùng lại C1, C2, C5 và C7. Thêm các nguồn sau:

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Số liệu chính | Mức |
|---|---|---|---|---|---|---|
| D1 | Hall KD et al. 2011. *Lancet* 378(9793):826–837 | 10.1016/S0140-6736(11)60812-X · 21872751 | Quantification of the effect of energy imbalance on bodyweight | Mô hình chuyển hóa người lớn đã kiểm định | (abs) Cân phản ứng **chậm** với thay đổi năng lượng ăn vào: nửa thời gian khoảng 1 năm. Người nhiều mỡ giảm nhiều hơn và lâu ổn định hơn. (02) Mỗi 100 kJ/ngày (≈24 kcal) ứng với khoảng 1 kg ở trạng thái ổn định | trung bình · `moderate` |
| D2 | Polidori D, Sanghvi A, Seeley RJ, Hall KD. 2016. *Obesity* 24(11):2289–2295 | 10.1002/oby.21653 · 27804272 | How Strongly Does Appetite Counter Weight Loss? Quantification of the Feedback Control of Human Energy Intake | 153 bệnh nhân, 52 tuần (canagliflozin so với placebo) | (abs) Mỗi kg giảm làm người ta ăn thêm khoảng 100 kcal/ngày, **gấp hơn 3 lần** mức thích nghi tiêu hao năng lượng. Suy ra thích nghi tiêu hao dưới khoảng 33 kcal/ngày mỗi kg | trung bình · `moderate` |
| D3 | Thomas DM et al. 2014. *Am J Clin Nutr* 100(3):787–795 | 10.3945/ajcn.113.079822 · 25080458 | Effect of dietary adherence on the body weight plateau: a mathematical model incorporating intermittent compliance with energy intake prescription | Hai mô hình, hiệu chỉnh trên NHANES, CALERIE, Bouchard twins và Minnesota | (abs) Cân chững sớm ở khoảng 6 tháng chủ yếu do **tuân thủ ngắt quãng**, không phải thích nghi chuyển hóa; vẫn chững được dù tuân thủ khá cao | yếu · `weak` (mô hình) |
| D4 | Hall KD. 2008 (online 2007). *Int J Obes* 32(3):573–576 | 10.1038/sj.ijo.0803720 · 17848938 | What is the required energy deficit per unit weight loss? | Mô hình Forbes cải tiến, đối chiếu dữ liệu | (abs) 3.500 kcal/lb (32,2 MJ/kg) chỉ khớp với người có trên 30 kg mỡ ban đầu; với người ít mỡ hơn, quy tắc ước quá cao mức thâm hụt cần cho mỗi kg giảm. ρ thật khác nhau theo người | trung bình · `moderate` |
| D5 | Thomas DM et al. 2013. *Int J Obes* 37(12):1611–1613 | 10.1038/ijo.2013.51 · 23628852 | Can a weight loss of one pound a week be achieved with a 3500-kcal deficit? Commentary on a commonly accepted rule | So sánh với 7 thí nghiệm có giám sát | (abs) Quy tắc 3.500 kcal dự đoán giảm cân **cao quá mức** so với thực tế. Tác giả đầu là tư vấn cho Jenny Craig | trung bình · `moderate` |

## 2. Tính suy ra (Forge tự tính; nhãn heuristic trừ khi ghi khác)

### 2.1 Nhiễu của tốc độ cân theo số ngày và số lần cân

Công thức: `SE(b) = σ / √Sxx`, với `Sxx = Σ(t − t̄)²`.

- Cân hằng ngày n ngày: `Sxx = n(n² − 1)/12`.
- Giả định σ = 0,5 kg, nhiễu độc lập (02 §1.3 dùng giá trị này).
- Quy đổi: nhân `ρ = 7.700` ra kcal/ngày; nhân 7 ra kg/tuần.
- Kết quả tái lập đúng các số 728 / 255 / 139 / 90 kcal/ngày của 02 §1.4.

| Lịch cân | Số lần | SE (kcal/ngày) | SE (kg/tuần) | SE (%BW/tuần, 70 kg) |
|---|---|---|---|---|
| Hằng ngày, 7 ngày | 7 | 728 | 0,661 | 0,94 |
| Hằng ngày, 14 ngày | 14 | 255 | 0,232 | 0,33 |
| Hằng ngày, 21 ngày | 21 | 139 | 0,126 | 0,18 |
| Hằng ngày, 28 ngày | 28 | 90 | 0,082 | 0,12 |
| 4 lần/tuần (T2, T3, T5, T7), 14 ngày | 8 | 341 | 0,310 | 0,44 |
| 4 lần/tuần dồn T2–T5, 14 ngày | 8 | 370 | 0,337 | 0,48 |
| 4 lần/tuần (T2, T3, T5, T7), 28 ngày | 16 | 119 | 0,109 | 0,16 |
| 2 lần/tuần, 14 ngày | 4 | 506 | 0,460 | 0,66 |
| 2 lần/tuần, 28 ngày | 8 | 171 | 0,155 | 0,22 |

**Đọc bảng:**

- Tốc độ mục tiêu phổ biến là 0,25–0,5%BW/tuần.
- Ở 14 ngày cân hằng ngày, 1 SE (0,33%) đã **ngang tốc độ mục tiêu**, nên 14 ngày là sàn tối thiểu.
- Ở 28 ngày, 1 SE còn khoảng 0,12–0,16%, đủ để phân biệt "đúng hướng" với "lệch".
- Cân 2 lần/tuần cho sai số ở 28 ngày gần bằng cân hằng ngày ở 14–21 ngày. Đây là lý do giữ ngưỡng ≥4 lần trong 7 ngày gần nhất.
- Đây là **cận dưới lạc quan**, vì nhiễu nước có tự tương quan. Theo (02), mô phỏng thực tế hơn của Hall & Chow cho SD 180 kcal/ngày ở 28 ngày, tức khoảng gấp đôi.
- Kết quả này nhất quán với kết luận (abs) "hơn 28 ngày cho CI95 dưới 300 kcal/ngày".

### 2.2 Vì sao bộ điều khiển không dùng độ dốc của EMA

- Với EMA `α = 0,1` và đầu vào tăng tuyến tính, độ trễ ổn định là `(1 − α)/α = 9 ngày`.
- Khi tốc độ thật đổi, độ dốc của EMA sau k ngày mới đạt `1 − 0,9^k` tốc độ mới: 52% sau 7 ngày, 77% sau 14 ngày, 89% sau 21 ngày, 95% sau 28 ngày.
- Vì vậy EMA chỉ dùng để hiển thị. Bộ điều khiển dùng hồi quy Huber trên cân thô, khớp với 02 §1.3 và brief.

### 2.3 Lập luận cho bước ±150 kcal/ngày mỗi tuần (heuristic, không có nguồn trực tiếp)

1. **Quy đổi.** 150 kcal/ngày × 7 / 7.700 ≈ **0,136 kg/tuần**, tức khoảng 0,19%BW/tuần ở 70 kg, hay khoảng nửa tốc độ mục tiêu 0,5%.
2. **So với nhiễu.** 150 bằng khoảng 0,59 SE (14 ngày hằng ngày), 0,44 SE (14 ngày, 4 lần/tuần), 1,7 SE (28 ngày hằng ngày) và 1,3 SE (28 ngày, 4 lần/tuần).
   - Nếu không giảm chấn (`step = ρ × (r_goal − r_obs)`), riêng nhiễu 1 SE ở 14 ngày đã đẩy chỉ tiêu đi 255–341 kcal/ngày.
   - Có trần 150 thì một tuần nhiễu không đẩy quá 150.
   - Gợi ý: hệ số giảm chấn k = 0,5 (heuristic). Khi đó nhiễu 1 SE ở 14 ngày chỉ tạo bước khoảng 128 kcal, và trần chủ yếu chặn sai lệch thật lớn.
3. **So với trôi sinh lý.**
   - Tiêu hao giảm khoảng 22–24 kcal/ngày cho mỗi kg giảm. Nguồn: ε = 22 kcal/kg/ngày (02, C1); quy tắc 100 kJ/ngày ≈ 1 kg (02, D1). Polidori (D2) cho thấy thích nghi tiêu hao dưới khoảng 33 kcal/ngày mỗi kg.
   - Ở 0,35 kg/tuần, mức trôi chỉ khoảng **8–12 kcal/ngày mỗi tuần**.
   - Vậy trần 150 lớn hơn 12–19 lần mức trôi sinh lý, và gần như chỉ chạm khi prior sai hoặc tuân thủ thay đổi.
4. **So với sai số của prior.** TDEE từ công thức có SD khoảng 500 kcal/ngày (02 §1.4; 00 rủi ro 15). Với bước ≤150/tuần, sai 1 SD được sửa trong khoảng 3–4 tuần sau khi hết "đang hiệu chỉnh", khớp với yêu cầu 2–4 tuần dữ liệu.
5. **Nước trong 2 tuần đầu.** Thay đổi ngắn hạn chỉ chứa khoảng 2.380 kcal/kg (C2), so với ρ = 7.700. Đọc thay đổi do nước bằng ρ sẽ phóng đại mức mất cân bằng năng lượng khoảng **3,2 lần**. Đây là lý do cần sàn 14 ngày và giảm trọng số 7 ngày sau khi đổi chỉ tiêu lớn (C5).
6. **Chững không phải lúc nào cũng do chuyển hóa.** D3 cho thấy chững sớm chủ yếu do tuân thủ ngắt quãng. Cắt mạnh khi chững dễ làm nặng thêm vòng lặp; bước nhỏ an toàn hơn. Đây là suy luận.
7. **Mức chắc chắn.** Bước ±150 là lựa chọn thiết kế (heuristic), có lập luận định lượng ở trên. Không có RCT hay meta-analysis nào so sánh các cỡ bước.

### 2.4 Quy đổi tốc độ từ nguồn

| Nguồn | Phép tính | Kết quả | Ghi chú |
|---|---|---|---|
| A7 Latella, nam | 0,15 kg/ngày × 30,4 / 513 kg | ≈0,9%/tháng (≈0,2%/tuần) | SD 0,44 kg/ngày, lớn hơn trung bình, nên nhiều giai đoạn đi ngang hoặc giảm |
| A7 Latella, nữ | 0,12 × 30,4 / 289 | ≈1,3%/tháng (≈0,3%/tuần) | SD 0,69 kg/ngày |
| B1 Benito | 1,53 kg / 10,4 tuần × 4,35 | ≈0,64 kg/tháng (theo biên CI: 0,54–0,74) | Nam, chủ yếu chưa tập; FFM gồm cả nước và glycogen; phương pháp đo khác nhau |
| A5 Steele | 30–50% / 13 chu kỳ 4 tuần | Trung bình 2,3–3,8% mỗi 4 tuần trong năm đầu | Dồn về đầu, nên các tháng đầu cao hơn trung bình; liều tối giản (1 buổi/tuần), tuổi khoảng 48 |
| A6 Garthe 2013 | 6–12% / 8–12 tuần | ≈2–6% mỗi 4 tuần | VĐV ưu tú các môn, đang ăn dư |
| A1 Kraemer | 40 / 20 / 16 / 10 / 2% trong 4 tuần–2 năm | Không quy ra được | Chỉ dùng cho thứ tự giữa các trình độ |

### 2.5 Đề xuất dải hiển thị cho màn "Tiến độ" (heuristic, phải gắn nhãn `forge(...)`)

**e1RM bài chính mỗi 4 tuần, khi tập đều (≥80% số buổi):**

Trình độ lấy theo enum `Level` của Part 1, đúng nhãn onboarding trong `_onboard.bat-dau.kinh-nghiem.tsx`: `novice` = "Mới tập (dưới 1 năm)", `intermediate` = "Đã tập đều 1–3 năm", `advanced` = "Tập trên 3 năm".

| Trình độ (Part 1) | Dải đề xuất | Căn cứ |
|---|---|---|
| `novice`: mới tập, dưới 1 năm | **+2–8%**. Đầu trên của dải thường rơi vào khoảng 3 tháng đầu, rồi thấp dần về cuối năm. 2–4 tuần đầu có thể còn nhanh hơn do thích nghi thần kinh, học kỹ thuật và hiệu chỉnh mức tạ | A1 (4–8 tuần đầu chiếm phần lớn), A3 (trung bình 21%, từ −8 đến 60%), A5 (2,3–3,8% mỗi 4 tuần tính trung bình cả năm ở liều tối giản, dồn về đầu), A11 |
| `intermediate`: đã tập đều 1–3 năm | **+1–4%** | A6 (2–6% mỗi 4 tuần ở VĐV đang ăn dư), A1 (tập vừa và đã tập 16–20% trên các thời lượng dài), A10 (người đã tập vẫn tăng dù liều thấp) |
| `advanced`: tập trên 3 năm | **0–1,5%**; nhiều tháng đi ngang là bình thường | A7 (≈0,9–1,3%/tháng, SD lớn hơn trung bình), A1 (nâng cao 10%, ưu tú 2%) |
| Đang thâm hụt calo | Giữ mức tạ đã là kết quả tốt; người mới vẫn có thể tăng | B7 (thâm hụt không làm giảm mức tăng sức mạnh có ý nghĩa), B8 |

- **Nhiễu e1RM:** CV trung vị của 1RM là 4,2% (A8), lớn hơn mức tăng mỗi tháng của trình độ trung cấp cao và lâu năm.
- Vì vậy, với các trình độ này, UI nên hiển thị cửa sổ 8–12 tuần, không chấm theo buổi. Điều này khớp với quy tắc chững của Part 1: ≥3 lần tập trong ≥14 ngày.

**Khối nạc (chỉ là chữ, app không đo được cơ):**

- Người mới (nam): trung bình khoảng 0,5–0,7 kg/tháng trong 2–3 tháng đầu (B1).
- Người mới (nữ): thấp hơn tính theo kg. Tính theo % thì cỡ cơ tăng gần tương đương nam (A4: nam chỉ hơn 2,5%).
- Người từ 50 tuổi: khoảng +1,1 kg qua cả chương trình (B2).
- Trung cấp và lâu năm: không có con số peer-review đáng tin. Không hiển thị "kg cơ". Thay vào đó hiển thị tốc độ tăng cân mục tiêu (0,25–0,5%BW/tuần cho mới/trung cấp, khoảng 0,25% cho nâng cao; B5, yếu), kèm vòng eo và e1RM. H1 và H2 chỉ được nhắc kèm nhãn "quy ước".

**Dải dự báo cân:**

- Công thức: nửa độ rộng sau h tuần = `1,96 × SE(tốc độ, kg/tuần) × h + 0,5 kg`, với h ≤ 12 tuần.
- Khi chưa đủ 14 ngày: dùng tốc độ mục tiêu, nửa độ rộng = `0,5 × |r_goal| × h + 0,5 kg`.
- Không hiển thị "đạt X kg vào ngày Y" (spec §1.6/A7; D1, D5). Toàn bộ là heuristic.

**Cửa sổ trọn tuần:**

- Dao động trong tuần khoảng 0,35% (C4), tức khoảng 0,25 kg ở 70 kg.
- Cửa sổ lệch tuần (ví dụ 10 ngày, hay dư một đầu Chủ nhật/thứ Hai) có thể làm độ dốc lệch tới khoảng 0,25 kg / 14 ngày ≈ 135 kcal/ngày. Đây là ước lượng thô của cận trên.
- Đề xuất: cửa sổ 14, 21 hoặc 28 ngày, kết thúc vào Chủ nhật (trùng với tuần địa phương bắt đầu thứ Hai, +07). Heuristic.

## 3. Mâu thuẫn và lưu ý

1. **150 hay 200 kcal/tuần.**
   - `docs/research/02 §1.5` (A5, kẹp (a)) ghi `|target − previous target| ≤ 200 kcal per week`.
   - `00-tong-quan.md` §3.1 ghi "Bước đổi mục tiêu: Tối đa 200 kcal mỗi tuần (Heuristic)".
   - Spec §7.7 và §8.1, roadmap và brief ghi **±150**.
   - `MAX_STEP = 150` trong A4 là bước cập nhật **TDEE ước tính (E)**, không phải bước của chỉ tiêu.
   - Cả hai con số đều là heuristic. §2.3 cho thấy 150 đủ dư địa. Khuyến nghị: giữ 150 theo spec chủ dự án đã duyệt, và ghi chú lại trong 02/00 khi task docs sửa spec.
2. **Dãy 40/20/16/10/2%** nằm trong Kraemer & Ratamess 2004 (A1), trích ACSM 2002. **Không có** trong ACSM 2009 (đã grep toàn văn). Các trang flashcard trên mạng gán sai bậc.
3. **Hall & Chow 2011.** Abstract chỉ xác nhận "hơn 28 ngày, CI95 dưới 300 kcal/ngày". Các chi tiết σ 0,5 kg, ρ 9.100, ε 22, SD 180 lấy từ 02 vì toàn văn không mở.
4. **Iraki 2019** lệch đơn vị ngay trong bài: thân bài ghi "0,25–0,5 kg/tuần", bảng ghi "0,25–0,5% cân nặng/tuần". Spec và 02 dùng %BW. Với người 70 kg, 0,5%/tuần = 0,35 kg/tuần.
5. **Helms 2023** chỉ thử mức dư 5% và 15%. Mức mặc định 5–10% của spec là ngoại suy, như 02 đã ghi.
6. **Benito 2020** không thấy khác biệt giữa người đã tập và chưa tập. Kết quả trái trực giác, có thể do ít nghiên cứu ở người đã tập và do nhiễu. Không dùng để khẳng định người đã tập tăng cơ nhanh như người mới.
7. **Garthe 2013.** Con số LBM +1,7 so với +1,2 kg chỉ có trong toàn văn Iraki (B5) trích lại; abstract gốc chỉ nói "không khác". Không đưa con số kg này vào thẻ.
8. **Kreitzman 1992.** Con số "lệch 1–2 kg" chỉ có ở 02; abstract chỉ cho tỉ lệ 3–4 phần nước. **Hall 2011.** "100 kJ/ngày ≈ 1 kg" chỉ có ở 02; abstract chỉ cho nửa thời gian khoảng 1 năm.
9. **Thời lượng chưa xác minh.** Ahtiainen 2016 (A3) và Peterson 2011 (B2) không có thời lượng chương trình trong abstract, và toàn văn bị chặn. Không quy ra tốc độ.
10. **Spec §8.5** (phát hiện chững cân) đòi "ghi ăn ≥ 80% số ngày". Brief chưa liệt kê mục này trong danh sách phải sửa. Task docs cần sửa thành điều kiện chỉ dựa trên cân, tức chế độ dự phòng ở 02 §1.4.
11. **Dải đáp ứng cá nhân** quan sát được (A3, A4) gồm cả sai số đo và biến thiên ngày–ngày (A12). Đó là cận trên, không phải độ khác biệt thật giữa người.
12. **Mặc định trong code Part 1** (`apps/web/src/components/onboarding/GoalStep.tsx`, đọc ngày 2026-10-28):
    - Tăng cân: 0,25%/tuần ("khuyên dùng"), lựa chọn khác 0,5%. Không có preset 0,1% như 02 §2.1.
    - Giảm cân: 0,5%/tuần, lựa chọn 0,25 / 0,7 / 1,0%.
    - Recomp lưu 0.
    - `GoalStep` đã dùng chung cho Cài đặt, nên đổi mục tiêu và tốc độ có thể đã làm được (mục 6 của brief); cần kiểm tra lại khi lập plan.
    - Thẻ `progress.lean_gain_range` dựa trên mặc định 0,25% này.

## 4. Đã loại hoặc không dùng làm nguồn số liệu

| Nguồn | Lý do |
|---|---|
| Wernbom M et al. 2007, *Sports Med* 37(3):225–264 (DOI 10.2165/00007256-200737030-00004, PMID 17326698, DOI đúng) | Các tốc độ "%CSA mỗi ngày" chỉ có trong toàn văn trả phí; không xác minh được nên không dùng số |
| Ralston GW et al. 2017, *Sports Med* 47(12):2585–2601 (DOI 10.1007/s40279-017-0762-7, đúng) | Chỉ có ES, không quy ra % được |
| Schoenfeld 2017 tải thấp/cao (DOI 10.1519/JSC.0000000000002200) và Grgic 2018 tần suất (DOI 10.1007/s40279-018-0872-x) | Abstract không có %; vai trò của chúng đã có A9 phủ |
| DOI đoán cho Hubal 2005 (10.1249/01.mss.0000170469.90461.5f) | Không đăng ký ở Crossref hay doi.org; dùng PMID 15947721 |
| H1 Aragon, H2 McDonald | Không peer-review; chỉ giữ làm heuristic có nhãn |
| MacroFactor, OpenMacro, Hacker's Diet | Nhà cung cấp hoặc không peer-review; không làm nguồn thẻ (02 đã ghi) |
| Các trang flashcard ghi "40/20/16/10/2" | Nguồn thứ cấp, gán sai bậc; đã thay bằng A1 |
| Kỷ yếu hội nghị JYU 2025 (Robinson và cộng sự, biến thiên đáp ứng cá nhân) | Abstract hội nghị, chưa peer-review; ý tương tự đã có A12 |

## 5. Bản nháp thẻ "Vì sao?" (theo hợp đồng `evidence.ts`)

**Quy ước áp dụng:**

- `bodyVi` là các câu thường, kết thúc bằng `.`, `!` hoặc `?`.
- Câu chứa `{param}` sẽ bị bỏ khi thiếu param. Mọi câu không có param đúng với mọi trường hợp.
- Số dùng dấu phẩy thập phân.
- Mỗi thẻ có 1–2 nguồn thật (spec §7.8) cộng `forge("…")` cho phần heuristic.

**Ghi chú cho người xây:**

- Tất cả `ruleId` dưới đây là **mới**. `RuleId` được suy ra từ `ALL_RULE_IDS` trong `packages/engine/src/domain.ts`, nên phải thêm vào mảng đó. Record trong `evidence.ts` bắt buộc đủ khóa.
- `explain()` tách câu bằng regex `(?<=[.!?])\s+`. Không viết dấu chấm có khoảng trắng phía sau ở giữa câu. Dấu chấm phân cách nghìn ("3.500") thì không sao. Số trong param được `formatNumberVi` định dạng.
- Comment đầu `evidence.ts` ("Citations and DOIs copied from docs/research/02 …; the only PMID…") phải sửa, vì các nguồn mới lấy từ file này và có PMID.
- Thẻ cho chỉ tiêu calo/đạm (mục 1 của brief) **không** nằm trong phạm vi bước này.

```ts
// New sources (verified 2026-10-28 via Crossref + PubMed; see part2-facts-evidence.md).
const HALL_CHOW: Source = { citation: "Hall KD, Chow CC 2011, Am J Clin Nutr", doi: "10.3945/ajcn.111.014399", pmid: "21562087", strength: "moderate" };
const THOMAS_2014: Source = { citation: "Thomas DM et al. 2014, Am J Clin Nutr", doi: "10.3945/ajcn.113.079822", pmid: "25080458", strength: "weak" };
const TURICCHI: Source = { citation: "Turicchi J et al. 2020, PLoS One", doi: "10.1371/journal.pone.0232152", pmid: "32353079", strength: "moderate" };
const BHUTANI: Source = { citation: "Bhutani S et al. 2017, Physiol Rep", doi: "10.14814/phy2.13336", pmid: "28676555", strength: "weak" };
const KREITZMAN: Source = { citation: "Kreitzman SN et al. 1992, Am J Clin Nutr", doi: "10.1093/ajcn/56.1.292S", pmid: "1615908", strength: "weak" };
const HALL_2011: Source = { citation: "Hall KD et al. 2011, Lancet", doi: "10.1016/S0140-6736(11)60812-X", pmid: "21872751", strength: "moderate" };
const THOMAS_2013: Source = { citation: "Thomas DM et al. 2013, Int J Obes", doi: "10.1038/ijo.2013.51", pmid: "23628852", strength: "moderate" };
const KRAEMER: Source = { citation: "Kraemer WJ, Ratamess NA 2004, Med Sci Sports Exerc", doi: "10.1249/01.MSS.0000121945.36635.61", pmid: "15064596", strength: "weak" };
const AHTIAINEN: Source = { citation: "Ahtiainen JP et al. 2016, Age (Dordr)", doi: "10.1007/s11357-015-9870-1", pmid: "26767377", strength: "moderate" };
const GRGIC: Source = { citation: "Grgic J et al. 2020, Sports Med Open", doi: "10.1186/s40798-020-00260-z", pmid: "32681399", strength: "moderate" };
const LATELLA: Source = { citation: "Latella C et al. 2020, J Strength Cond Res", doi: "10.1519/JSC.0000000000003657", pmid: "32865942", strength: "weak" };
const BENITO: Source = { citation: "Benito PJ et al. 2020, Int J Environ Res Public Health", doi: "10.3390/ijerph17041285", pmid: "32079265", strength: "moderate" };
const HELMS_2023: Source = { citation: "Helms ER et al. 2023, Sports Med Open", doi: "10.1186/s40798-023-00651-y", pmid: "37914977", strength: "weak" };
const MURPHY: Source = { citation: "Murphy C, Koehler K 2022, Scand J Med Sci Sports", doi: "10.1111/sms.14075", pmid: "34623696", strength: "moderate" };
const GARTHE_2011: Source = { citation: "Garthe I et al. 2011, Int J Sport Nutr Exerc Metab", doi: "10.1123/ijsnem.21.2.97", pmid: "21558571", strength: "moderate" };

// New BY_RULE entries (rule ids must be added to RuleId first).
"weight.trend": {
  titleVi: "Cân nặng xu hướng",
  bodyVi:
    "Cân buổi sáng lên xuống theo ngày dù lượng mỡ gần như không đổi, nên Forge không đọc từng lần cân riêng lẻ. " +
    "Trong một nghiên cứu ở người lớn ăn uống bình thường, thay đổi cân sau 2 tuần có độ lệch chuẩn khoảng 1,2 kg, và phần lớn thay đổi đó là nước và khối nạc chứ không phải mỡ. " +
    "Cân cũng thường tăng vào cuối tuần rồi giảm dần trong tuần, với mức dao động khoảng 0,35% cân nặng. " +
    "Forge làm mượt các lần cân thành đường xu hướng, và tốc độ hiển thị là độ dốc của đường này trong 14 ngày gần nhất. " +
    "Lần cân lệch khỏi xu hướng quá cả 2,5 kg lẫn 3% cân nặng sẽ được hỏi lại trước khi đưa vào tính. " +
    "Cân nặng xu hướng của bạn hiện là {trendKg} kg. " +
    "Hãy cân buổi sáng, sau khi đi vệ sinh và trước khi ăn, ít nhất 4 ngày mỗi tuần.",
  sources: [BHUTANI, TURICCHI, forge("làm mượt EMA α = 0,1, tốc độ theo độ dốc 14 ngày, hỏi lại số đo lệch quá max(2,5 kg; 3%)")],
},
"checkin.weekly_adjust": {
  titleVi: "Chỉnh calo hằng tuần",
  bodyVi:
    "Đầu mỗi tuần, Forge so tốc độ thay đổi cân thực tế với tốc độ mục tiêu của bạn rồi chỉnh chỉ tiêu calo. " +
    "Tốc độ thực tế tính từ cân buổi sáng trong 14–28 ngày gần nhất, theo cách để một lần cân bất thường không kéo lệch kết quả. " +
    "Mỗi tuần, chỉ tiêu chỉ đổi tối đa 150 kcal mỗi ngày, tăng hoặc giảm. " +
    "Bước nhỏ giúp không chạy theo nhiễu, vì muốn ước tính chênh lệch năng lượng với khoảng tin cậy 95% dưới 300 kcal mỗi ngày cần cân hằng ngày trong hơn 28 ngày. " +
    "Một mô hình cho thấy cân thường chững sớm khi lượng ăn thực tế dao động theo ngày, kể cả khi đã theo kế hoạch khá sát, nên Forge chỉnh từng bước thay vì cắt mạnh. " +
    "Tuần này chỉ tiêu đổi từ {from} kcal thành {to} kcal. " +
    "Nếu muốn giữ chỉ tiêu cũ, bạn bấm Hoàn tác.",
  sources: [HALL_CHOW, THOMAS_2014, forge("bước tối đa ±150 kcal/ngày mỗi tuần; hồi quy Huber trên cân thô 14–28 ngày")],
},
"checkin.calibrating": {
  titleVi: "Đang hiệu chỉnh",
  bodyVi:
    "Tuần này Forge giữ nguyên chỉ tiêu calo vì chưa đủ dữ liệu cân để chỉnh. " +
    "Forge cần dữ liệu cân của ít nhất 14 ngày, và ít nhất 4 lần cân trong 7 ngày gần nhất. " +
    "Với chỉ 7 ngày cân, sai số của tốc độ ước tính có thể tương đương hơn 700 kcal mỗi ngày, nên chưa dùng được. " +
    "Khi ăn uống ổn định, thay đổi cân trong 2 tuần phần lớn là nước và khối nạc chứ không phải mỡ. " +
    "Mỗi gam glycogen được trữ cùng khoảng 3–4 gam nước, nên trong 7 ngày sau khi chỉ tiêu đổi nhiều, Forge tính các lần cân nhẹ tay hơn. " +
    "Bạn cần thêm khoảng {missing} lần cân nữa để Forge bắt đầu chỉnh. " +
    "Khi bạn đổi mục tiêu, Forge hiệu chỉnh lại từ đầu.",
  sources: [BHUTANI, KREITZMAN, forge("tạm dừng khi dưới 14 ngày hoặc dưới 4 lần cân trong 7 ngày; giảm trọng số 7 ngày sau khi đổi chỉ tiêu lớn; sai số 7 ngày tính với nhiễu 0,5 kg")],
},
"progress.weight_band": {
  titleVi: "Dự báo là một dải",
  bodyVi:
    "Forge vẽ dự báo cân nặng thành một dải, không đưa ra một con số vào một ngày cụ thể. " +
    "Cân phản ứng chậm với thay đổi năng lượng: theo mô hình chuyển hóa người trưởng thành, phải mất khoảng 1 năm mới đi được nửa chặng tới mức cân ổn định mới. " +
    "Quy tắc quen thuộc 3.500 kcal cho mỗi pound, tức khoảng 7.700 kcal mỗi kg, dự đoán giảm cân nhiều hơn thực tế khi so với các thí nghiệm có kiểm soát. " +
    "Forge vẫn dùng con số này để đặt mức thâm hụt hoặc dư ban đầu và bước chỉnh, rồi sửa lại mỗi tuần theo cân thật. " +
    "Dải rộng dần theo thời gian vì tốc độ ước tính từ vài tuần cân vẫn còn sai số. " +
    "Theo tốc độ hiện tại, sau {weeks} tuần cân xu hướng của bạn có thể nằm trong khoảng {low}–{high} kg. " +
    "Đây là khoảng tham khảo, không phải lời hứa.",
  sources: [HALL_2011, THOMAS_2013, forge("độ rộng dải dự báo theo sai số độ dốc, tối đa 12 tuần")],
},
"progress.strength_range": {
  titleVi: "Sức mạnh tăng nhanh cỡ nào?",
  bodyVi:
    "Người mới tập thường tăng sức mạnh nhanh nhất trong vài tháng đầu, rồi chậm dần khi đã tập lâu. " +
    "Một tổng quan ghi nhận sức mạnh tăng khoảng 40% ở người chưa tập, 16–20% ở người đã tập, 10% ở người tập lâu năm và 2% ở vận động viên ưu tú, trong các nghiên cứu dài từ 4 tuần đến 2 năm. " +
    "Ở các nghiên cứu dài 11–16 tuần, phần lớn mức tăng xảy ra trong 4–8 tuần đầu. " +
    "Trong một phân tích gộp ở người chưa tập từ 19 đến 78 tuổi, sức mạnh tăng trung bình khoảng 21%, nhưng từng người dao động từ −8% đến 60%. " +
    "Với trình độ {level}, dải tham khảo của Forge là {range} mỗi 4 tuần nếu tập đều. " +
    "Đây là dải tham khảo, không phải lời hứa, vì mức tăng khác nhau rất nhiều giữa người với người, kể cả cùng tuổi và cùng giới.",
  sources: [KRAEMER, AHTIAINEN, forge("dải e1RM mỗi 4 tuần theo trình độ: mới tập 2–8%, đã tập đều 1–3 năm 1–4%, trên 3 năm 0–1,5%")],
},
"progress.e1rm_trend": {
  titleVi: "Xu hướng e1RM",
  bodyVi:
    "e1RM là mức tạ tối đa ước tính bạn nâng được 1 lần, tính từ mức tạ, số lần và RIR bạn ghi. " +
    "Forge vẽ xu hướng e1RM của các bài chính qua nhiều buổi, không chấm điểm từng buổi. " +
    "Ngay cả 1RM đo thật, đo lại sau vài ngày cũng thường lệch khoảng 4%, nên một buổi tăng hay giảm vài phần trăm chưa nói lên điều gì. " +
    "Ở vận động viên powerlifting, tổng ba bài chỉ tăng trung bình khoảng 1% mỗi tháng, nhỏ hơn mức dao động đó. " +
    "Vì vậy với người tập lâu, hãy nhìn xu hướng qua 8–12 tuần. " +
    "e1RM gần nhất của bạn ở bài {exercise} là khoảng {e1rm} kg.",
  sources: [GRGIC, LATELLA, forge("xem xu hướng e1RM qua 8–12 tuần với người tập lâu")],
},
"progress.lean_gain_range": {
  titleVi: "Tăng cơ nhanh cỡ nào?",
  bodyVi:
    "Cân nặng tăng không cho biết phần tăng là cơ hay mỡ, và app không đo được cơ. " +
    "Ở nam giới khỏe mạnh, các chương trình tập tạ dài trung bình khoảng 10 tuần làm khối cơ tăng trung bình khoảng 1,5 kg, khoảng tin cậy 1,3–1,8 kg. " +
    "Ở người đã tập, tăng cân nhanh hơn chủ yếu làm tăng mỡ chứ không làm cơ to hay khỏe nhanh hơn rõ rệt. " +
    "Vì vậy Forge giữ tốc độ tăng cân vừa phải, mặc định 0,25% cân nặng mỗi tuần. " +
    "Tốc độ mục tiêu bạn chọn là {rate}% cân nặng mỗi tuần. " +
    "Hãy theo dõi cả vòng eo và e1RM: eo tăng nhanh trong khi sức mạnh đứng yên là dấu hiệu nên ăn dư ít lại.",
  sources: [BENITO, HELMS_2023, forge("tốc độ tăng cân mặc định 0,25% mỗi tuần; vòng eo và e1RM là tín hiệu phụ")],
},
"progress.cut_expectation": {
  titleVi: "Giảm cân mà vẫn giữ sức",
  bodyVi:
    "Khi ăn thâm hụt, cơ khó tăng hơn, nhưng sức mạnh vẫn có thể tăng. " +
    "Một phân tích gộp cho thấy thâm hụt khoảng 500 kcal mỗi ngày đủ làm mất mức tăng khối nạc khi tập tạ. " +
    "Ở vận động viên tập tạ 4 buổi mỗi tuần, nhóm giảm khoảng 0,7% cân nặng mỗi tuần vẫn tăng khối nạc khoảng 2%, còn nhóm giảm khoảng 1% mỗi tuần thì khối nạc không tăng. " +
    "Trong giai đoạn này, giữ được mức tạ đã là một kết quả tốt. " +
    "Tốc độ giảm mục tiêu của bạn là {rate}% cân nặng mỗi tuần.",
  sources: [MURPHY, GARTHE_2011, forge("giữ mức tạ khi thâm hụt được tính là thành công")],
},
```

**Kiểm tra từng thẻ trước khi dán vào code:**

- Mọi câu số liệu trong thẻ đều truy được về nguồn của chính thẻ đó:
  - `weight.trend`: C2, C4.
  - `checkin.weekly_adjust`: C1, D3.
  - `checkin.calibrating`: C2, C5, cộng §2.1 cho con số 700.
  - `progress.weight_band`: D1, D5.
  - `progress.strength_range`: A1, A3.
  - `progress.e1rm_trend`: A8, A7.
  - `progress.lean_gain_range`: B1, B4.
  - `progress.cut_expectation`: B7, B8.
- Phần còn lại là quy tắc của Forge, đã gắn `forge(...)`.
- Không thẻ nào hứa ngày hay số kg chắc chắn. Không dùng từ chê trách hay màu "vượt".
- Câu "Nếu muốn giữ chỉ tiêu cũ, bạn bấm Hoàn tác." chỉ đúng khi Hoàn tác còn khả dụng. Nếu thẻ còn hiện sau tuần đó, hãy chuyển câu này thành câu có param.
- `{range}` nên là chuỗi đã định dạng kiểu "2–8%" từ dải §2.5. `{level}` là nhãn tiếng Việt của enum `Level` ở Part 1.
- `show()` trả chuỗi nguyên văn, nên với `{exercise}` producer phải truyền tên bài tiếng Việt, không phải slug.
- Chỉ produce `progress.lean_gain_range` khi mục tiêu là `gain`. Nếu không, người recomp sẽ thấy "0% cân nặng mỗi tuần" đặt cạnh câu "mặc định 0,25%".
- Chỉ produce `progress.cut_expectation` khi mục tiêu là `lose`.
- Mức kẹp thâm hụt thật (≤ min(25% E, 750); ≤ 500 khi gầy hoặc khi mục tiêu là recomp/gain) thuộc thẻ chỉ tiêu calo, không nằm trong `progress.cut_expectation`.
