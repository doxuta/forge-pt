# Phần 4: Bằng chứng cho thói quen, nhắc việc, nhận xét AI và hiệu chuẩn RIR

- **Ngày:** 2026-10-29. Bước nghiên cứu chỉ đọc, làm đầu vào cho plan Phần 4 (`docs/superpowers/plans/`) và cho các thẻ mới trong `packages/content/src/evidence.ts`.
- **Phạm vi (quyết định chủ dự án 2026-10-29):** bỏ Phần 3 và Phần 5. Phần 4 gồm: nhận xét AI cho check-in tuần, thư viện 100–150 thẻ, ba loại thông báo đẩy (nhắc cân buổi sáng, nhắc ngày tập, nhắc check-in tuần), kế hoạch "nếu… thì…", và nguyên tắc "không bỏ 2 lần liền". Hiệu chuẩn RIR bằng AMRAP chỉ được làm nếu vừa rẻ vừa vững (§3).
- **Cách xác minh:**
  - Mọi DOI tra qua `https://api.crossref.org/works/<DOI>` ngày 2026-10-29 (script `verify/check.py` trong scratchpad), đối chiếu tiêu đề, tác giả đầu, năm, tạp chí, tập, trang. DOI chưa chắc thì tìm bằng Crossref `query.bibliographic` rồi lấy DOI nó trả về, không gõ DOI theo trí nhớ.
  - PMID lấy bằng PubMed E-utilities `esearch <DOI>[doi]`. Bài không có trong PubMed thì tra thêm theo tiêu đề; vẫn không có thì ghi "không có trong PubMed".
  - Số liệu đọc từ abstract PubMed (`efetch`). Bài không có trong PubMed thì đọc abstract từ Crossref, OpenAlex hoặc Semantic Scholar.
- **Ký hiệu nguồn của từng con số:** **(abs)** đọc từ abstract; **(02)**/**(04)**/**(05)** chỉ có trong `docs/research/`, chưa đối chiếu lại toàn văn. Không có con số nào lấy từ toàn văn trong đợt này.
- **Nhãn bằng chứng:** thang `docs/research/02 §0.1`, ứng với enum `strong | moderate | weak | heuristic` của `EvidenceCard.sources[].strength`.
- **Dùng lại từ `docs/research/` (đã xác minh lại DOI hôm nay):** Lally 2010, Singh 2024, Silva 2018, Anderberg 2025, Halperin 2022, Zourdos 2016, Refalo 2023, Refalo 2024 (JSCR), Helms 2018. Bốn nguồn đầu ở 04/05; năm nguồn sau ở 02 và trong `evidence.ts` hiện có (Halperin 2022, Helms 2018).
- **Nguồn mới tìm:** Gollwitzer & Sheeran 2006, Sheeran 2025, Bélanger-Gravel 2013, Peng 2022, Kompf 2020, Kaushal 2015, Kaushal 2017, Milkman 2021, Silverman & Barasch 2023, Fry & Neff 2009, Head 2013, Smith 2020, Klasnja 2019, Bidargaddi 2018, Alkhaldi 2016, Mönninghoff 2021, Hutchesson 2016, Zheng 2015, Madigan 2015, Steinberg 2013, Steinberg 2015, Vuorinen 2021, Helander 2014, Benn 2016, Michie 2009, Burke 2022 (SMARTER, hai bài), Singh 2023, Fu 2026, Silacci 2026, Mantena 2025, Ong 2024, Helms 2016 (SCJ), Helms 2017a, Helms 2017b, Zourdos 2021, Steele 2017, Armes 2020, Remmert 2023a, Remmert 2023b, Wiedenmann 2026.
- **Loại bỏ:** Hughes 2020 (JSCR, `10.1519/JSC.0000000000003865`) **đã bị rút bài** (Crossref ghi "[RETRACTED]"), không dùng. Carraro & Gaudreau 2013 (`10.1016/j.psychsport.2012.10.004`, DOI đúng) bị bỏ vì không đọc được abstract; Peng 2022 đã phủ cùng câu hỏi.

## 0. Kết luận chính

1. **"Nếu… thì…" có bằng chứng tốt nhất trong nhóm này.** Hiệu ứng chung trên mọi loại mục tiêu là d = 0,65 (Gollwitzer & Sheeran 2006, 94 phép thử). Riêng vận động thì nhỏ hơn nhiều: d = 0,24–0,35 (Bélanger-Gravel 2013; Silva 2018; Peng 2022). Kế hoạch hiệu quả hơn khi có đúng dạng điều kiện "nếu… thì…", người lập kế hoạch thật sự muốn đạt mục tiêu, và kế hoạch được nhắc lại (Sheeran 2025). Kế hoạch đối phó trở ngại cũng giúp thêm (Bélanger-Gravel 2013). Mức: **trung bình**.
2. **"Không bỏ 2 lần liền" không có thử nghiệm trực tiếp, phải gắn nhãn `heuristic`.** Ba nguồn đỡ cho nó:
   - Lally 2010: bỏ lỡ một lần không ảnh hưởng đáng kể tới quá trình hình thành thói quen. Chỉ 39 người có đường cong khớp tốt.
   - Milkman 2021 (61.293 hội viên phòng gym): can thiệp hiệu quả nhất là thưởng nhỏ khi **quay lại sau một buổi bỏ lỡ**.
   - Silverman & Barasch 2023: chuỗi bị đứt làm người ta bỏ cuộc nhiều hơn chuỗi còn nguyên; tác động này yếu đi khi chuỗi đứt có thể "sửa" được.

   Suy ra cho thiết kế: một lần lỡ không làm đứt chuỗi; lần lỡ thứ hai liền nhau thì app nhắc người dùng quay lại, không phạt.
3. **Nhắc việc có tác dụng nhỏ, và tác dụng mờ dần.**
   - Tin nhắn SMS: d = 0,33 cho sức khỏe nói chung (Head 2013); d = 0,38 cho số bước đo khách quan (Smith 2020).
   - Micro-randomized trial: tác dụng lớn nhất lúc đầu rồi giảm dần (Klasnja 2019). Push làm khả năng mở app trong 24 giờ tăng khoảng 4% (Bidargaddi 2018).
   - Lời nhắc làm người dùng gắn bó với can thiệp số nhiều hơn, nhưng chỉ ở mức "ranh giới": RR 1,27 (Alkhaldi 2016).
   - Tin nhắn được cá nhân hóa, và tần suất giảm dần hoặc tùy theo từng người, hiệu quả hơn tần suất cố định (Head 2013).

   **Chưa có thử nghiệm nào về Web Push trên iOS.** Mọi kết luận cho push trong Forge đều là ngoại suy từ SMS và push của app gốc.
4. **Cân thường xuyên: bằng chứng gần như chỉ có ở người giảm cân.**
   - Cân thường xuyên đi kèm giảm cân nhiều hơn, và không đi kèm hại tâm lý (Zheng 2015; Benn 2016).
   - Tự cân một mình, không kèm gì khác, chưa có bằng chứng hiệu quả: −0,5 kg, CI cắt 0 (Madigan 2015).
   - Ngừng cân từ 30 ngày trở lên đi kèm tăng cân (Helander 2014; Vuorinen 2021).

   Chủ dự án muốn **tăng** cân, nên lý do chính để cân mỗi ngày vẫn là giảm nhiễu của xu hướng (Hall & Chow 2011, đã có trong thư viện từ Phần 2). Không được viết rằng "cân mỗi ngày giúp tăng cân".
5. **Nhận xét do AI viết: chưa có bằng chứng trực tiếp về kết quả hành vi.**
   - Phản hồi có giá trị khi đi cùng tự theo dõi: kết hợp tự theo dõi với ít nhất một kỹ thuật kiểu control theory cho hiệu ứng 0,42 so với 0,26 (Michie 2009).
   - Thử nghiệm lớn nhất về phản hồi tự động, cá nhân hóa (SMARTER, n = 502, 12 tháng) **không** thấy khác biệt về cân giảm so với chỉ tự theo dõi (Burke 2022a, 2022b).
   - Meta-analysis chatbot (Singh 2023) có hiệu ứng nhỏ, nhưng gồm chủ yếu chatbot thời trước LLM.
   - Nghiên cứu về LLM chỉ đo mức ưa thích tin nhắn hoặc chất lượng câu trả lời (Mantena 2025; Ong 2024). Hai scoping review 2026 kết luận bằng chứng còn ở mức thăm dò (Silacci 2026; Fu 2026).

   Hệ quả: nhận xét AI là phần trình bày cho dễ đọc; giá trị thật nằm ở con số do engine tính và vòng check-in tuần. Đây đúng là nguyên tắc spec §7.7 và §9.
6. **Hiệu chuẩn RIR bằng AMRAP: nên làm, nhưng chỉ ở dạng tối thiểu và đổi cách đo** (§3).
   - **[Đã hiệu chỉnh]** Công thức ở `docs/research/02` §5.4, `bias = (reps_AMRAP − reps set trước cùng tải) − RIR đã báo`, bị nhiễu bởi mệt tích lũy giữa các set. Mức nhiễu này cùng cỡ với độ lệch cần đo (khoảng 1 rep).
   - Nên dùng giao thức "gọi RIR giữa set" như mọi nghiên cứu đã dùng: ở set cuối của một bài loại C, người dùng nhớ rep mà mình thấy "còn 2", rồi tập tới hết. Độ lệch = (tổng rep − rep lúc gọi) − 2.
   - Rẻ vì `estimateE1rm(…, biasReps)` đã có tham số `biasReps` nhưng chưa nơi nào truyền giá trị khác 0.

## 1. Bảng nguồn đã xác minh

Cột "Tiêu đề" là tiêu đề Crossref trả về (rút gọn khi quá dài). Mọi DOI dưới đây đều resolve. "Không có trong PubMed" nghĩa là cả tra theo DOI lẫn theo tiêu đề đều không ra.

### 1(a). Kế hoạch "nếu… thì…" (implementation intentions)

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Bài này thật sự cho thấy gì | Mức |
|---|---|---|---|---|---|---|
| I1 | Gollwitzer PM, Sheeran P. 2006. *Adv Exp Soc Psychol* 38:69–119 | 10.1016/S0065-2601(06)38002-1 · không có trong PubMed | Implementation Intentions and Goal Achievement: A Meta-analysis of Effects and Processes | 94 phép thử độc lập, mọi loại mục tiêu (không riêng vận động) | (abs) Kế hoạch "nếu gặp tình huống Y thì làm X" có hiệu ứng vừa đến lớn lên việc đạt mục tiêu, d = 0,65. Giúp bắt đầu, giữ việc đang làm khỏi bị xen ngang, và bỏ hướng đang thất bại. Cơ chế: tình huống đã định trở nên dễ nhận ra và phản ứng được tự động hóa. Crossref không ghi số tập; số 38 suy từ DOI | trung bình · `moderate` (meta-analysis, nhiều loại hành vi, nhiều phép thử là thí nghiệm ngắn trong phòng lab) |
| I2 | Sheeran P, Listrom O, Gollwitzer PM. 2025 (online 2024). *Eur Rev Soc Psychol* 36(1):162–194 | 10.1080/10463283.2024.2334563 · không có trong PubMed | The when and how of planning: Meta-analysis of the scope and components of implementation intentions in 642 tests | 642 phép thử | (abs) Hiệu quả với kết quả nhận thức, cảm xúc và hành vi, d = 0,27–0,66. Hiệu ứng lớn hơn khi kế hoạch có **dạng điều kiện "nếu… thì…"**, người lập kế hoạch có động lực cao, và kế hoạch được **nhắc lại (rehearse)**. Có phân loại "dấu hiệu" (giờ và nơi, mốc chuyển việc) | trung bình · `moderate` |
| I3 | Bélanger-Gravel A, Godin G, Amireault S. 2013 (online 2011). *Health Psychol Rev* 7(1):23–54 | 10.1080/17437199.2011.560095 · không có trong PubMed | A meta-analytic review of the effect of implementation intentions on physical activity | 26 nghiên cứu, vận động thể lực | (abs, qua OpenAlex) d = 0,31 (CI95 0,11–0,51) ngay sau can thiệp; d = 0,24 (0,13–0,35) ở lần theo dõi sau. Thời gian theo dõi không làm hiệu ứng nhỏ đi. Hiệu quả hơn ở sinh viên, mẫu lâm sàng, và **khi có phần xử lý trở ngại** | trung bình · `moderate` |
| I4 | Silva MAV da, São-João TM, Brizon VC, Franco DH, Mialhe FL. 2018. *PLoS One* 13(11):e0206294 | 10.1371/journal.pone.0206294 · 30427874 | Impact of implementation intentions on physical activity practice in adults: A systematic review and meta-analysis of randomized clinical trials | 13 RCT, người lớn 18–76 tuổi, nhiều người có bệnh nền | (abs) Nhóm **được củng cố** chiến lược "nếu… thì…" có SMD 0,25 (0,05–0,45). Giấy phép CC BY 4.0 | trung bình · `moderate` |
| I5 | Peng S, Othman AT, Yuan F, Liang J. 2022. *Int J Environ Res Public Health* 19(12):7337 | 10.3390/ijerph19127337 · 35742582 | The Effectiveness of Planning Interventions for Improving Physical Activity in the General Population: A Systematic Review and Meta-Analysis of RCTs | 41 RCT, n = 5.439; 35 RCT vào meta | (abs) Lập kế hoạch (hành động và đối phó) giúp vận động nhiều hơn, SMD 0,35 (0,25–0,44), I² = 61%. Hiệu quả hơn ở **nam**, với lập kế hoạch hành động, và **khi có củng cố trong thời gian theo dõi** | trung bình · `moderate` |
| I6 | Kompf J. 2020. *J Phys Act Health* 17(3):349–359 | 10.1123/jpah.2018-0720 · 31923898 | Implementation Intentions for Exercise and Physical Activity: Who Do They Work For? A Systematic Review | 24 nghiên cứu (12 RCT) | (abs) Hiệu quả nhất với người **đã có ý định** và tự tin vào khả năng của mình (self-efficacy cao). Thói quen sẵn có, mức tự nguyện, cảm nhận kiểm soát cũng điều tiết hiệu ứng | yếu · `weak` (tổng quan định tính) |

### 1(b). Hình thành thói quen và chuyện bỏ lỡ một lần

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Bài này thật sự cho thấy gì | Mức |
|---|---|---|---|---|---|---|
| H1 | Lally P, van Jaarsveld CHM, Potts HWW, Wardle J. 2010 (online 2009). *Eur J Soc Psychol* 40(6):998–1009 | 10.1002/ejsp.674 · không có trong PubMed | How are habits formed: Modelling habit formation in the real world | 96 người tình nguyện, mỗi người tự chọn một hành vi ăn, uống hoặc vận động làm hằng ngày trong cùng bối cảnh, 12 tuần; 82 người đủ dữ liệu, mô hình khớp ở 62 người, khớp tốt ở 39 người | (abs) Thời gian đạt 95% mức tự động tối đa của mỗi người dao động **18–254 ngày**. Làm đều hơn thì mô hình khớp tốt hơn. **Bỏ lỡ một cơ hội không ảnh hưởng đáng kể tới quá trình hình thành thói quen.** (04) Trung vị 66 ngày chỉ là ước lượng thô. Abstract **không** nói gì về việc bỏ lỡ hai lần liền. Giấy phép Wiley: chỉ diễn giải, không chép văn bản hay hình | trung bình · `moderate` cho "lỡ một lần không sao"; quan sát, n nhỏ |
| H2 | Singh B, Murphy A, Maher C, Smith AE. 2024. *Healthcare (Basel)* 12(23):2488 | 10.3390/healthcare12232488 · 39685110 | Time to Form a Habit: A Systematic Review and Meta-Analysis of Health Behaviour Habit Formation and Its Determinants | 20 nghiên cứu, n = 2.601; 11 nghiên cứu nguy cơ sai lệch cao | (abs) Trung vị 59–66 ngày, trung bình 106–154 ngày (từ 4 nghiên cứu), dao động 4–335 ngày. Điểm thói quen tăng SMD 0,69. Thói quen buổi sáng và thói quen tự chọn mạnh hơn. CC BY 4.0 | yếu · `weak` |
| H3 | Kaushal N, Rhodes RE. 2015. *J Behav Med* 38(4):652–663 | 10.1007/s10865-015-9640-7 · 25851609 | Exercise habit formation in new gym members: a longitudinal study | 111 hội viên phòng gym mới, 12 tuần | (abs) Mức tối thiểu để hình thành thói quen tập là **ít nhất 4 buổi/tuần trong 6 tuần**. Sự đều đặn (β = 0,21), độ đơn giản (0,19), môi trường (0,17) và cảm giác thích (0,13) dự báo thói quen | yếu · `weak` (quan sát) |
| H4 | Kaushal N, Rhodes RE, Spence JC, Meldrum JT. 2017. *Ann Behav Med* 51(4):578–586 | 10.1007/s12160-017-9881-5 · 28188586 | Increasing Physical Activity Through Principles of Habit Formation in New Gym Members: a Randomized Controlled Trial | RCT, 94 hội viên mới, 8 tuần | (abs) Một buổi hướng dẫn về dấu hiệu nhắc và tập đều, cộng một cuộc gọi tuần 4, làm MVPA tăng (gia tốc kế d = 0,39; tự báo d = 0,53). Nhóm này dùng dấu hiệu nhắc nhiều hơn (d = 0,56) và tập đều hơn (d = 0,40) | trung bình · `moderate` (RCT nhỏ, ngắn) |
| H5 | Milkman KL et al. (43 tác giả). 2021. *Nature* 600(7889):478–483 | 10.1038/s41586-021-04128-4 · 34880497 | Megastudies improve the impact of applied behavioural science | 61.293 hội viên một chuỗi phòng gym ở Mỹ; 54 chương trình số dài 4 tuần | (abs) 45% chương trình làm số lần đến gym mỗi tuần tăng 9–27%. Hiệu quả nhất là **thưởng nhỏ khi quay lại sau một buổi bỏ lỡ**. Chỉ 8% chương trình còn hiệu ứng đo được sau 4 tuần. Chuyên gia dự đoán sai chương trình nào thắng | mạnh về thiết kế (thử nghiệm thực địa rất lớn) nhưng ngắn; dùng `moderate` cho "khuyến khích quay lại sau lần lỡ" |
| H6 | Silverman J, Barasch A. 2023 (online 2022). *J Consum Res* 49(6):1095–1117 | 10.1093/jcr/ucac029 · không có trong PubMed | On or Off Track: How (Broken) Streaks Affect Consumer Decisions | 7 nghiên cứu (hành vi tiêu dùng; có ví dụ fitness) | (abs) Hiển thị chuỗi còn nguyên làm người dùng tiếp tục nhiều hơn so với hiển thị chuỗi đã đứt, kể cả khi hành vi thật như nhau; chỉ cách hiển thị là khác. Tác động mạnh hơn khi người dùng tự trách mình, và **yếu đi khi chuỗi đứt có thể được "sửa"**. Giấy phép OUP: không chép | yếu · `weak` (ngoài lĩnh vực sức khỏe) |
| H7 | Anderberg I, Kemps E, Prichard I. 2025. *Body Image* 52:101836 | 10.1016/j.bodyim.2024.101836 · 39671845 | The link between the use of diet and fitness monitoring apps, body image and disordered eating symptomology: A systematic review | 38 bài, chủ yếu cắt ngang | (abs) Người dùng app ăn kiêng hoặc tập luyện, và người dùng nhiều, có nhiều triệu chứng rối loạn ăn uống hơn. Nghiên cứu định tính ghi nhận **áp lực đạt mục tiêu và cảm giác tội lỗi**. Không kết luận được nhân quả | yếu · `weak` |

### 1(c). Nhắc việc, tin nhắn, thông báo đẩy

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Bài này thật sự cho thấy gì | Mức |
|---|---|---|---|---|---|---|
| P1 | Fry JP, Neff RA. 2009. *J Med Internet Res* 11(2):e16 | 10.2196/jmir.1138 · 19632970 | Periodic Prompts and Reminders in Health Promotion and Health Behavior Interventions: Systematic Review | 19 bài, n = 15.655; giảm cân, vận động, ăn uống | (abs) 11/19 nghiên cứu có kết quả tốt. Hiệu quả hơn khi lời nhắc **thường xuyên** và có liên hệ với người tư vấn. Không có dữ liệu dài hạn | yếu · `weak` |
| P2 | Head KJ, Noar SM, Iannarino NT, Grant Harrington N. 2013. *Soc Sci Med* 97:41–48 | 10.1016/j.socscimed.2013.08.003 · 24161087 | Efficacy of text messaging-based interventions for health promotion: A meta-analysis | 19 RCT, 13 nước | (abs) d = 0,329 (0,274–0,385), I² = 68%. Can thiệp vận động và cai thuốc hiệu quả hơn. Tin nhắn **cá nhân hóa** hiệu quả hơn. **Tần suất giảm dần hoặc tùy từng người tốt hơn tần suất cố định** | trung bình · `moderate` |
| P3 | Smith DM, Duque L, Huffman JC, Healy BC, Celano CM. 2020. *Am J Prev Med* 58(1):142–151 | 10.1016/j.amepre.2019.08.014 · 31759805 | Text Message Interventions for Physical Activity: A Systematic Review and Meta-Analysis | 59 nghiên cứu; meta 13 RCT (n = 1.346) có đo khách quan | (abs) Số bước/ngày sau can thiệp d = 0,38 (0,19–0,58). MVPA d = 0,31 (CI cắt 0). Nội dung cá nhân hóa có xu hướng tốt hơn nhưng không có ý nghĩa thống kê | trung bình · `moderate` |
| P4 | Klasnja P et al. 2019 (online 2018). *Ann Behav Med* 53(6):573–582 | 10.1093/abm/kay067 · 30192907 | Efficacy of Contextually Tailored Suggestions for Physical Activity: A Micro-randomized Optimization Trial of HeartSteps | Micro-randomized trial (MRT), 44 người, 6 tuần, tối đa 5 gợi ý/ngày | (abs) Trung bình gợi ý làm số bước trong 30 phút sau đó tăng 14% (p = 0,06). Lúc đầu tăng 66% (167 bước) nhưng **giảm dần theo thời gian**. Gợi ý "đứng dậy bớt ngồi" không có tác dụng. Giấy phép OUP: không chép | trung bình · `moderate` (thiết kế tốt, n nhỏ) |
| P5 | Bidargaddi N et al. 2018. *JMIR mHealth uHealth* 6(11):e10123 | 10.2196/10123 · 30497999 | To Prompt or Not to Prompt? A Microrandomized Trial of Time-Varying Push Notifications to Increase Proximal Engagement With a Mobile Health App | MRT, 1.255 người dùng một app sức khỏe nơi làm việc, 89 ngày | (abs) Gửi push làm khả năng tự ghi trong 24 giờ tăng 3,9% (RR 1,039; 1,01–1,08). Cuối tuần 8,7%, ngày thường 2,5% (CI cắt 1). Đây là **push của app gốc**, không phải Web Push | trung bình · `moderate` |
| P6 | Alkhaldi G et al. 2016. *J Med Internet Res* 18(1):e6 | 10.2196/jmir.4790 · 26747176 | The Effectiveness of Prompts to Promote Engagement With Digital Interventions: A Systematic Review | 14 nghiên cứu, n = 8.774; 9 vào meta | (abs) Lời nhắc làm người dùng gắn bó hơn, RR 1,27 (1,01–1,60), I² = 71%; tác giả gọi là "ranh giới", cần thận trọng | yếu · `weak` |
| P7 | Mönninghoff A et al. 2021. *J Med Internet Res* 23(4):e26699 | 10.2196/26699 · 33811021 | Long-term Effectiveness of mHealth Physical Activity Interventions: Systematic Review and Meta-analysis of RCTs | 117 RCT, n = 21.118 | (abs) Cuối can thiệp: đi bộ SMD 0,46, MVPA 0,28. Sau hơn 6 tháng: đi bộ 0,25, MVPA 0,19, tức **hiệu ứng còn nhưng nhỏ dần**. 80% nghiên cứu nguy cơ sai lệch cao; chất lượng bằng chứng thấp đến rất thấp | trung bình · `moderate` cho chiều hướng, `weak` cho độ lớn |
| P8 | Hutchesson MJ et al. 2016. *J Med Internet Res* 18(4):e82 | 10.2196/jmir.4100 · 27072817 | Enhancement of Self-Monitoring in a Web-Based Weight Loss Program by Extra Individualized Feedback and Reminders: Randomized Trial | RCT, 301 người lớn thừa cân, 12 tuần | (abs) Thêm phản hồi cá nhân và lời nhắc (text, email, điện thoại) giúp tự theo dõi đều hơn: số tuần ghi ăn uống 8 so với 3, ghi tập 2,5 so với 1. **Abstract không báo số liệu riêng cho việc cân** (cả hai nhóm đều được nhắc cân) | trung bình · `moderate` |

Dữ kiện nền tảng (không phải nghiên cứu, dùng lại từ `docs/research/01` §5): Web Push trên iOS từ 16.4 và chỉ hoạt động khi app đã thêm ra màn hình chính; Declarative Web Push từ 18.4.

### 1(d). Tự cân

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Bài này thật sự cho thấy gì | Mức |
|---|---|---|---|---|---|---|
| W1 | Zheng Y et al. 2015 (online 2014). *Obesity* 23(2):256–265 | 10.1002/oby.20946 · 25521523 | Self-weighing in weight management: A systematic literature review | 17 nghiên cứu dọc, người lớn **đang điều trị giảm cân** | (abs) Cân đều đi kèm giảm cân nhiều hơn và **không** đi kèm trầm cảm hay lo âu. Độ lớn và tần suất khác nhau nhiều giữa các nghiên cứu | trung bình · `moderate` |
| W2 | Madigan CD, Daley AJ, Lewis AL, Aveyard P, Jolly K. 2015. *Int J Behav Nutr Phys Act* 12:104 | 10.1186/s12966-015-0267-4 · 26293454 | Is self-weighing an effective tool for weight loss: a systematic literature review and meta-analysis | Meta RCT, giảm cân | (abs) Chỉ tự cân, không kèm gì khác: −0,5 kg (−1,3 đến 0,3), **không có bằng chứng hiệu quả** (1 nghiên cứu). Thêm tự cân vào chương trình nhiều thành phần: −1,7 kg. Cân hằng ngày và hằng tuần **không khác** nhau. Có người theo dõi (accountability) thì giảm nhiều hơn | trung bình · `moderate` |
| W3 | Steinberg DM, Bennett GG, Askew S, Tate DF. 2015. *J Acad Nutr Diet* 115(4):511–518 | 10.1016/j.jand.2014.12.011 · 25683820 | Weighing Every Day Matters: Daily Weighing Improves Weight Loss and Adoption of Weight Control Behaviors | Phân tích phụ, 47 người trong nhóm can thiệp của W4 | (abs) Người cân mỗi ngày giảm thêm 6,1 kg so với người cân "hầu hết các ngày" (trung bình 5,4 ngày/tuần), và áp dụng nhiều hành vi kiểm soát cân hơn. Quan sát, không ngẫu nhiên theo tần suất | yếu · `weak` |
| W4 | Steinberg DM et al. 2013. *Obesity* 21(9):1789–1797 | 10.1002/oby.20396 · 23512320 | The efficacy of a daily self-weighing weight loss intervention using smart scales and e-mail | RCT, 91 người thừa cân, 6 tháng | (abs) Cân thông minh, đồ thị và email phản hồi hằng tuần: −6,55% so với −0,35%. Nhóm can thiệp cân 6,1 ngày/tuần (đối chứng 1,1) và đánh giá việc cân hằng ngày là tích cực | trung bình · `moderate` |
| W5 | Vuorinen AL, Helander E, Pietilä J, Korhonen I. 2021. *J Med Internet Res* 23(6):e25529 | 10.2196/25529 · 34075879 | Frequency of Self-Weighing and Weight Change: Cohort Study With 10,000 Smart Scale Users | 9.768 người dùng cân thông minh ngoài đời (67% nam), theo dõi khoảng 3 năm | (abs) Trung bình cân 2,8 lần/tuần. Cân nhiều ngày hơn tương quan yếu với giảm cân (r = −0,11). 72,5% người có ít nhất một đợt ≥30 ngày không cân, và **trong đợt ngừng cân thì cân tăng** (0,58 kg ở người cân nặng bình thường) | yếu · `weak` (quan sát) |
| W6 | Helander EE, Vuorinen AL, Wansink B, Korhonen I. 2014. *PLoS One* 9(11):e113164 | 10.1371/journal.pone.0113164 · 25397613 | Are Breaks in Daily Self-Weighing Associated with Weight Gain? | 40 người, 2.838 lần cân | (abs) Giai đoạn cân hằng ngày thì giảm cân; ngừng cân hơn 1 tháng thì có nguy cơ tăng cân. Dữ liệu cân bị thiếu có thể là dấu hiệu sớm của việc bỏ chương trình | yếu · `weak` |
| W7 | Benn Y, Webb TL, Chang BPI, Harkin B. 2016. *Health Psychol Rev* 10(2):187–203 | 10.1080/17437199.2016.1138871 · 26742706 | What is the psychological impact of self-weighing? A meta-analysis | 29 phép thử | (abs) Tự cân **không** liên quan tới cảm xúc, thái độ về cơ thể hay rối loạn ăn uống. Có liên quan âm nhỏ với "chức năng tâm lý" (ví dụ lòng tự trọng). Một số nhóm có thể bị ảnh hưởng xấu hơn. CC BY-NC-ND | trung bình · `moderate` |

### 1(e). Phản hồi, chatbot và AI viết nhận xét

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Bài này thật sự cho thấy gì | Mức |
|---|---|---|---|---|---|---|
| F1 | Michie S, Abraham C, Whittington C, McAteer J, Gupta S. 2009. *Health Psychol* 28(6):690–701 | 10.1037/a0016136 · 19916637 | Effective techniques in healthy eating and physical activity interventions: A meta-regression | 122 đánh giá, n = 44.747 | (abs) Hiệu ứng gộp 0,31. Tự theo dõi giải thích nhiều nhất phần khác biệt giữa các nghiên cứu (13%). Kết hợp tự theo dõi với ít nhất một kỹ thuật kiểu control theory (mục tiêu, phản hồi, xem lại mục tiêu) cho 0,42 so với 0,26. Ủng hộ **có phản hồi**, không nói gì về việc ai hay cái gì viết phản hồi | trung bình · `moderate` |
| F2 | Burke LE et al. 2022 (online 2021). *Obesity* 30(1):75–84 | 10.1002/oby.23321 · 34898011 | Effect of tailored, daily feedback with lifestyle self-monitoring on weight loss: The SMARTER randomized clinical trial | RCT, n = 502, 6 tháng | (abs) Tự theo dõi kèm tối đa 3 tin phản hồi tự động mỗi ngày, so với chỉ tự theo dõi: −3,16% so với −3,20%, chênh −0,04% (p = 0,94). **Không khác biệt** | trung bình · `moderate` (RCT lớn, nhất quán ở 6 và 12 tháng, nhưng là bằng chứng gián tiếp cho Forge: người béo phì giảm cân, tin phản hồi theo thuật toán chứ không phải nhận xét tuần do AI viết) |
| F3 | Burke LE et al. 2022. *J Med Internet Res* 24(7):e38243 | 10.2196/38243 · 35787516 | The Effect of Tailored, Daily, Smartphone Feedback to Lifestyle Self-Monitoring on Weight Loss at 12 Months: the SMARTER RCT | Cùng thử nghiệm, 12 tháng | (abs) −2,12% so với −2,39% (p = 0,68), không khác biệt. Trong nhóm có phản hồi, ai mở tin nhiều hơn thì giảm cân nhiều hơn, nhưng đó là tương quan | trung bình · `moderate` (như F2) |
| F4 | Singh B et al. 2023. *npj Digit Med* 6:118 | 10.1038/s41746-023-00856-1 · 37353578 | Systematic review and meta-analysis of the effectiveness of chatbots on lifestyle behaviours | 19 thử nghiệm (đến 9/2022); 74% chất lượng thấp | (abs) Chatbot làm tăng tổng vận động SMD 0,28 và số bước 0,28. Chatbot "AI" và chatbot văn bản tốt hơn chatbot giọng nói ở một kết quả. **Phần lớn là chatbot thời trước LLM.** CC BY 4.0 | yếu · `weak` cho LLM |
| F5 | Fu L et al. 2026. *J Med Internet Res* 28:e79677 | 10.2196/79677 · 41604667 | The Development and Use of AI Chatbots for Health Behavior Change: Scoping Review | 43 nghiên cứu (đến 3/2024), 14 RCT | (abs) 82% so sánh có kết quả tốt, nhưng chỉ 36% có hiệu ứng từ vừa trở lên. Bằng chứng "còn thăm dò nhưng hứa hẹn" | yếu · `weak` |
| F6 | Silacci A et al. 2026. *JMIR AI* 5:e80123 | 10.2196/80123 · 41818489 | Large Language Model–Based Agents for Physical Activity and Cognitive Training: Scoping Review | 10 nghiên cứu (7 về vận động), 2018–2024 | (abs) Kết quả báo cáo chủ yếu là cảm nhận hữu ích, mức gắn bó, chất lượng nội dung; **rất ít kết quả hành vi định lượng**. Bằng chứng mang tính thăm dò | yếu · `weak` |
| F7 | Mantena S et al. 2025. *npj Cardiovasc Health* 2:48 | 10.1038/s44325-025-00083-5 · 40994879 | Fine-tuning LLMs in behavioral psychology for scalable health coaching | 632 người so sánh tin nhắn | (abs) 68% người tham gia thích tin nhắn của LLM hơn tin của chuyên gia; 2 chuyên gia chấm cao hơn. **Chỉ đo mức ưa thích, không đo vận động** | yếu · `weak` |
| F8 | Ong QC et al. 2024. *Artif Intell Med* 157:103004 | 10.1016/j.artmed.2024.103004 · 39454500 | Advancing health coaching: A comparative study of large language model and health coaches | 100 cặp hỏi–đáp về giấc ngủ | (abs) LLM có RAG ngang huấn luyện viên về độ chính xác và nguy cơ gây hại; người thường thấy câu trả lời của LLM hữu ích hơn. Chỉ đo chất lượng câu trả lời | yếu · `weak` |

Tìm trên PubMed ngày 2026-10-29 (`(large language model OR ChatGPT OR GPT) AND (physical activity OR exercise OR steps OR weight OR diet) AND Randomized Controlled Trial[pt]`): **không có RCT nào đo kết quả hành vi của nhận xét do LLM viết** trong app tập hoặc dinh dưỡng.

### 1(f). Độ chính xác RIR và hiệu chuẩn

| ID | Nguồn | DOI · PMID | Tiêu đề (Crossref) | Đối tượng | Bài này thật sự cho thấy gì | Mức |
|---|---|---|---|---|---|---|
| R1 | Zourdos MC et al. 2016. *J Strength Cond Res* 30(1):267–275 | 10.1519/JSC.0000000000001049 · 26049792 | Novel Resistance Training–Specific Rating of Perceived Exertion Scale Measuring Repetitions in Reserve | 29 người squat (15 có kinh nghiệm, 14 mới) | (abs) Giới thiệu thang RPE theo RIR (RPE 10 = 0 RIR…). RPE tương quan nghịch mạnh với tốc độ thanh tạ (r = −0,88 ở người có kinh nghiệm, −0,77 ở người mới). **Không** đo trực tiếp độ chính xác dự đoán số rep | trung bình · `moderate` (nền của thang) |
| R2 | Helms ER, Cronin J, Storey A, Zourdos MC. 2016. *Strength Cond J* 38(4):42–49 | 10.1519/SSC.0000000000000218 · 27531969 | Application of the Repetitions in Reserve-Based Rating of Perceived Exertion Scale for Resistance Training | Bài hướng dẫn ứng dụng | (abs) Mô tả cách đưa thang RIR vào giáo án; tải được chỉnh theo từng set. Không có dữ liệu mới | heuristic · `heuristic` (ý kiến chuyên gia) |
| R3 | Helms ER et al. 2017a. *J Strength Cond Res* 31(2):292–297 | 10.1519/JSC.0000000000001517 · 27243918 | RPE and Velocity Relationships for the Back Squat, Bench Press, and Deadlift in Powerlifters | 15 VĐV powerlifting | (abs) RPE tương quan rất mạnh với %1RM (r = 0,88–0,91) ở cả ba bài. Đây là "Helms 2017" thường được nhắc khi nói RPE dùng được trên nhiều bài | trung bình · `moderate` |
| R4 | Helms ER et al. 2017b. *J Strength Cond Res* 31(10):2938–2943 | 10.1519/JSC.0000000000002097 · 28933716 | Self-Rated Accuracy of Rating of Perceived Exertion-Based Load Prescription in Powerlifters | 12 VĐV powerlifting, 3 tuần | (abs) Tự chọn tải để đạt RPE mục tiêu: lệch tuyệt đối trung bình 0,33 RPE. Squat kiểu power phải tới **tuần 3** mới đạt độ chính xác cao nhất. Bench chính xác hơn khi gần failure. Người rất có kinh nghiệm | yếu · `weak` |
| R5 | Halperin I et al. 2022 (online 2021). *Sports Med* 52(2):377–390 | 10.1007/s40279-021-01559-x · 34542869 | Accuracy in Predicting Repetitions to Task Failure in Resistance Exercise: A Scoping Review and Exploratory Meta-analysis | 12 nghiên cứu, 414 người | (abs) Trung bình **đoán thiếu 0,95 rep** (0,17–1,73), I² = 98%. Đoán chính xác hơn khi gần failure, khi set ≤12 rep, và ở set sau. Trình độ tập và bài thân trên hay thân dưới **không** ảnh hưởng. Khác biệt giữa người với người nhỏ (SD 1,45 rep) | trung bình · `moderate` |
| R6 | Zourdos MC et al. 2021. *J Strength Cond Res* 35 (suppl; Crossref ghi số 1, PubMed ghi 2S):S158–S165 | 10.1519/JSC.0000000000002995 · 30747900 | Proximity to Failure and Total Repetitions Performed in a Set Influences Accuracy of Intraset Repetitions in Reserve-Based Rating of Perceived Exertion | 25 nam đã tập; một set squat 70% 1RM tới failure (16 ± 4 rep) | (abs) Lệch khi gọi "còn 1" là 2,05 rep, "còn 3" là 3,65, "còn 5" là 5,15. Set càng nhiều rep thì càng lệch. Tuổi tập không dự báo độ chính xác | trung bình · `moderate` |
| R7 | Steele J, Endres A, Fisher J, Gentil P, Giessing J. 2017. *PeerJ* 5:e4105 | 10.7717/peerj.4105 · 29204323 | Ability to predict repetitions to momentary failure is not perfectly accurate, though improves with resistance training experience | 141 người, dự đoán **trước** set | (abs) Đoán thiếu; SEM 2,64–3,38 rep. Có xu hướng chính xác hơn khi có kinh nghiệm. CC BY 4.0 | yếu · `weak` |
| R8 | Armes C et al. 2020. *Front Psychol* 11:565416 | 10.3389/fpsyg.2020.565416 · 33424678 | "Just One More Rep!" – Ability to Predict Proximity to Task Failure in Resistance Trained Persons | 14 + 24 người đã tập ≥1 năm; duỗi gối trên máy | (abs) Đoán thiếu khoảng **2,0 rep** (0,0–4,0) trên **máy**. CC BY 4.0 | yếu · `weak` |
| R9 | Remmert JF, Laurson KR, Zourdos MC. 2023a. *Percept Mot Skills* 130(3):1239–1254 | 10.1177/00315125231169868 · 37036795 | Accuracy of Predicted Intraset RIR in Single- and Multi-Joint Resistance Exercises Among Trained and Untrained Men and Women | 27 nam, 31 nữ; curl tay trước, đẩy cáp tay sau, kéo ngồi; 4 set tới failure ở 72,5% 1RM | (abs) Chính xác hơn khi gần failure và ở set sau. **Bài tập không ảnh hưởng (p = 0,688)**; giới, kinh nghiệm tập, kinh nghiệm chấm RIR cũng không. Bằng chứng duy nhất tìm được rằng độ lệch giống nhau **giữa các bài máy/cáp** | yếu · `weak` |
| R10 | Remmert JF et al. 2023b. *Percept Mot Skills* 130(5):2139–2160 | 10.1177/00315125231189098 · 37436724 | Changes in Intraset Repetitions in Reserve Prediction Accuracy During Six Weeks of Bench Press Training in Trained Men | 9 nam đã tập; bench 3 buổi/tuần × 6 tuần, set cuối tới failure | (abs) Sai số tuyệt đối **không** giảm qua 6 tuần; xu hướng đoán thiếu tăng nhẹ khi set nhiều rep | yếu · `weak` |
| R11 | Refalo MC et al. 2024 (online 2023). *J Strength Cond Res* 38(3):e78–e85 | 10.1519/JSC.0000000000004653 · 37967832 | Accuracy of Intraset Repetitions-in-Reserve Predictions During the Bench Press Exercise in Resistance-Trained Male and Female Subjects | 24 người đã tập (12 nam, 12 nữ); bench 75% 1RM | (abs) Lệch có dấu −0,17 ± 1,00 rep, lệch tuyệt đối 0,65 ± 0,78 rep, tức **khá chính xác**. Tương đương giữa set 1 và set 2, giữa buổi 1 và buổi 2. Không liên quan giới, số năm tập, sức mạnh | trung bình · `moderate` |
| R12 | Wiedenmann T et al. 2026. *BMC Sports Sci Med Rehabil* 18:375 | 10.1186/s13102-026-01997-y · 42632893 | Trainability of repetitions-in-reserve estimation in younger and older adults: a parallel-group repeated-measures study | 13 người trẻ, 13 người lớn tuổi; bench và đạp đùi, 6 buổi trong 6 tuần, mỗi set tới failure | (abs) Sai số tuyệt đối khi gọi "còn 2" và "còn 4" **giảm tới 2,3 rep** từ buổi 1 tới buổi 6, ở cả hai nhóm tuổi. Ước lượng RIR là kỹ năng luyện được. CC BY 4.0 | yếu · `weak` (n nhỏ, không có nhóm chứng) |
| R13 | Refalo MC et al. 2023 (online 2022). *Sports Med* 53(3):649–665 | 10.1007/s40279-022-01784-y · 36334240 | Influence of Resistance Training Proximity-to-Failure on Skeletal Muscle Hypertrophy: A Systematic Review with Meta-analysis | 15 nghiên cứu | (02) Tập tới failure so với không tới failure: ES 0,19, nhỏ. Dùng làm bối cảnh: lệch RIR khoảng 1 rep chỉ ảnh hưởng nhỏ tới phì đại | trung bình · `moderate` |
| R14 | Helms ER et al. 2018. *Front Physiol* 9:247 | 10.3389/fphys.2018.00247 · 29628895 | RPE vs. Percentage 1RM Loading in Periodized Programs Matched for Sets and Repetitions | Đã có trong `evidence.ts` | (02) Chọn tải theo RPE/RIR không thua chọn tải theo %1RM. Bối cảnh, không phải nguồn cho hiệu chuẩn | trung bình · `moderate` |

**"Helms 2016/2017" là gì:** đề bài nhắc "Helms 2016/2017". Có ba bài khác nhau, nên tách riêng: Helms 2016 *SCJ* (R2, hướng dẫn, không có dữ liệu), Helms 2017a *JSCR* 31(2) (R3, RPE và tốc độ thanh tạ) và Helms 2017b *JSCR* 31(10) (R4, độ chính xác khi tự chọn tải theo RPE). Chỉ R4 nói về độ chính xác và về việc chính xác dần qua các tuần.

## 2. Ý chính cho từng tính năng (dùng được cho câu chữ tiếng Việt)

### 2.1 Kế hoạch "nếu… thì…"
- **Thiết kế tối thiểu dựa trên bằng chứng:** đúng dạng "Nếu [lúc/nơi/mốc việc] thì [hành động cụ thể]" (I2). Thêm 1 kế hoạch đối phó trở ngại, ví dụ "Nếu tối đó phải làm muộn thì sáng hôm sau tập 25 phút" (I3, I5). Hiện lại kế hoạch ở check-in tuần để nhắc lại (I2, I4, I5: có củng cố thì hiệu quả hơn).
- **Câu ngắn tiếng Việt:**
  - "Lập kế hoạch 'nếu… thì…' giúp làm điều mình đã định, nhưng với tập luyện thì mức giúp chỉ nhỏ đến vừa." (I1, I3)
  - "Kế hoạch hiệu quả hơn khi viết đúng dạng 'nếu… thì…' và được nhắc lại đều đặn." (I2)
  - "Thêm một kế hoạch cho ngày bận giúp nhiều hơn chỉ có kế hoạch cho ngày thuận lợi." (I3)
  - "Kế hoạch giúp nhất khi bạn vốn đã muốn tập; nó biến ý định thành việc làm." (I6)
- **Không viết:** "tăng gấp đôi khả năng tập". d = 0,65 là con số chung cho mọi mục tiêu; riêng vận động chỉ khoảng 0,25–0,35.

### 2.2 "Không bỏ 2 lần liền"
- **Câu ngắn tiếng Việt:**
  - "Lỡ một buổi không làm hỏng thói quen đang hình thành." (H1)
  - "Thói quen tập cần khoảng 2 tháng, mỗi người một khác, có người lâu hơn nhiều." (H1, H2)
  - "Với người mới tập gym, khoảng 4 buổi mỗi tuần trong 6 tuần là mức tối thiểu để thành thói quen." (H3)
  - "Điều quan trọng nhất sau một buổi lỡ là quay lại buổi kế tiếp." (H5)
  - "Chuỗi bị đứt dễ làm người ta bỏ cuộc, nên Forge không xóa chuỗi chỉ vì một lần lỡ." (H6)
  - "App tập gây áp lực và cảm giác tội lỗi có thể phản tác dụng, nên Forge không phạt khi lỡ." (H7)
- **Nhãn:** quy tắc "không bỏ 2 lần liền" là `heuristic`, suy ra từ H1, H5, H6. Không có thử nghiệm nào so sánh "1 lần" với "2 lần".
- **Gợi ý engine (heuristic):** "một lần lỡ" = một buổi mà kế hoạch tuần dự kiến nhưng không có buổi `done`. Một lần lỡ: chuỗi giữ nguyên, không có câu chữ tiêu cực. Hai lần lỡ liền: nhắc buổi tối thiểu 20–25 phút (spec §7.9). `streak.ts` hiện đếm theo tuần đạt `max(1, daysPerWeek − 1)` buổi, tức đã tha một buổi mỗi tuần. Cách này hợp với H1, nhưng chưa phải "không bỏ 2 lần **liền**" tính theo buổi.

### 2.3 Ba thông báo đẩy
- **Câu ngắn tiếng Việt:**
  - "Lời nhắc giúp tập đều hơn một chút, và tác dụng giảm dần theo thời gian." (P2, P3, P4, P7)
  - "Nhắc ít mà đúng lúc tốt hơn nhắc nhiều." (P2: tần suất giảm dần hoặc tùy người tốt hơn tần suất cố định; P4)
  - "Lời nhắc làm bạn mở app nhiều hơn, nhưng mức tăng nhỏ." (P5, P6)
- **Hệ quả thiết kế:**
  - Ba lời nhắc chủ dự án đã chọn đều có điều kiện, phù hợp P2 và P4:
    - nhắc cân chỉ khi hôm nay chưa cân;
    - nhắc tập chỉ vào ngày có buổi dự kiến;
    - nhắc check-in chỉ khi nhận xét đã sẵn sàng.
  - Giữ trần 2 lần/ngày và giờ im lặng (spec §7.9).
  - **Không** hứa con số hiệu quả cho Web Push; chưa có nghiên cứu nào về Web Push trên iOS.
- **Nhắc tập và "không bỏ 2 lần liền":** H5 cho thấy khuyến khích quay lại sau buổi lỡ hiệu quả nhất. Vì vậy câu nhắc vào ngày tập kế tiếp sau một buổi lỡ nên là lời mời quay lại (buổi tối thiểu), không phải lời trách.

### 2.4 Nhắc cân buổi sáng
- **Câu ngắn tiếng Việt:**
  - "Cân mỗi sáng giúp Forge thấy xu hướng thật, vì cân dao động nhiều từ ngày này sang ngày khác." (Hall & Chow 2011, đã có trong thư viện)
  - "Ở người giảm cân, cân đều đặn đi kèm kết quả tốt hơn và không làm tâm trạng tệ đi." (W1, W7)
  - "Ngừng cân lâu ngày thường là dấu hiệu sớm của việc chệch kế hoạch." (W5, W6)
  - "Chỉ cân thôi thì chưa đủ; cân có tác dụng khi đi cùng kế hoạch và phản hồi." (W2, W4)
- **Không viết:** "cân mỗi ngày giúp tăng cơ hoặc tăng cân". Mọi nguồn W đều về giảm cân hoặc phòng tăng cân. W7 có nhóm bị ảnh hưởng xấu hơn, nên giữ đường dẫn ẩn số và SCOFF của spec §8.7.

### 2.5 Nhận xét AI cho check-in tuần
- **Câu ngắn tiếng Việt:**
  - "Theo dõi đi kèm mục tiêu và phản hồi hiệu quả hơn chỉ theo dõi." (F1)
  - "Tin nhắn phản hồi tự động gửi nhiều lần mỗi ngày không làm giảm cân thêm so với chỉ tự theo dõi." (F2, F3)
  - "Chưa có thử nghiệm nào cho thấy nhận xét do AI viết giúp tập hay ăn tốt hơn." (F5, F6)
- **Hệ quả thiết kế:**
  - Một nhận xét mỗi tuần, ngắn, chỉ giải thích con số engine đã tính.
  - Không thêm tin phản hồi hằng ngày (F2/F3 cho thấy không thêm lợi ích).
  - AI hỏng thì check-in vẫn đủ, đúng spec §9.
  - Thẻ "Vì sao?" của nhận xét AI gắn nhãn `weak`, với F1 làm nguồn cho "phản hồi" và câu "chưa có bằng chứng trực tiếp cho phần do AI viết".

## 3. Hiệu chuẩn RIR bằng AMRAP: quyết định

**Kết luận: vững và rẻ, nhưng chỉ ở dạng tối thiểu, đo bằng giao thức "gọi RIR giữa set", chỉ trên bài loại C. Lợi ích kỳ vọng nhỏ.** Nếu chủ dự án muốn Phần 4 thật gọn thì đây là mục đầu tiên nên cắt; cắt đi không làm hỏng gì.

**Vì sao vững:**
- Người tập trung bình đoán thiếu khoảng 1 rep (R5), riêng trên máy khoảng 2 rep (R8). Độ lệch lớn hơn khi xa failure và khi set nhiều rep (R5, R6).
- Đoán sẽ chính xác hơn sau vài buổi tập tới failure có phản hồi: sai số giảm tới 2,3 rep (R12), đạt chính xác cao nhất sau khoảng 3 tuần (R4). Cũng có nghiên cứu không thấy cải thiện (R10), nên đây là hiệu ứng "có thể có".
- Trong các bài máy và cáp, bài tập không làm độ lệch khác đi (R9), và thân trên với thân dưới cũng không khác (R5). Vì vậy một độ lệch đo trên một bài loại C có thể dùng cho bài loại C khác.
- Mọi nghiên cứu gọi RIR giữa set đều để người tập nói to và người khác đếm rep. Tự nhớ "rep lúc thấy còn 2" khi đang gần failure sẽ thêm sai số mà chưa nghiên cứu nào đo. Đây là thêm một lý do để làm mượt và kẹp.
- **Không có** bằng chứng rằng độ lệch đo trên máy chuyển được sang tạ tự do chịu tải cột sống (loại A). Thêm nữa, AMRAP trên loại A trái với sàn RIR ≥ 2 của spec §8.2.

**Vì sao rẻ:**
- `packages/engine/src/e1rm.ts` đã có `estimateE1rm(loadKg, reps, rir, biasReps = 0)`.
- Mọi lời gọi (`e1rm.ts:42`, `e1rm.ts:53`, `records.ts:40`) đều đang để `biasReps` = 0. Chưa có nơi nào lưu độ lệch theo người dùng.
- Phần cần làm thêm gồm: một cờ "set hiệu chuẩn" ở builder, một ô nhập số, một trường lưu độ lệch, và một phép EWMA.

**[Đã hiệu chỉnh] Cách đo:**
- Công thức của research 02 §5.4 so AMRAP với set trước cùng tải. Set AMRAP diễn ra sau khi đã mệt hơn, nên số rep tới failure thật của set trước bị đánh giá thấp. Mức nhiễu do mệt cùng cỡ với độ lệch cần đo (khoảng 1 rep).
- Mọi nghiên cứu R6, R9–R12 đều đo **trong cùng một set**: người tập báo lúc mình nghĩ "còn N rep", rồi tập tiếp tới failure.

**Cách làm (5 dòng):**
1. Khoảng 4 tuần một lần, không làm trong tuần deload hay tuần quay lại sau nghỉ: builder đánh dấu set cuối của **một** bài loại C (máy, cáp, đơn khớp), mục tiêu 6–12 rep, là "set hiệu chuẩn". Không bao giờ chọn bài loại A hoặc B.
2. Trong set đó người dùng nhớ rep mà mình thấy "còn 2", rồi tập tới khi không lên được nữa (failure kỹ thuật). App hỏi hai số: rep lúc thấy còn 2, và tổng rep.
3. `lệch = (tổng − rep_lúc_gọi) − 2`. Dương nghĩa là bạn thường đoán thiếu. Bỏ mẫu nếu tổng > 12 hoặc có cờ đau.
4. `bias = EWMA(α = 0,5)` của các lần đo, kẹp trong [−2; +2], chỉ áp sau ít nhất 2 lần đo. Truyền `biasReps = round(bias)` cho `estimateE1rm` **chỉ ở bài loại C**. Bài A/B giữ 0 và sàn RIR không đổi.
5. Sau mỗi lần đo, hiện một câu phản hồi, ví dụ "Bạn nghĩ còn 2, thực tế còn 4". Đây là phần "luyện kỹ năng" của R12, có thẻ "Vì sao?" dẫn R5 và R12 (mức `weak`–`moderate`).

**Lưu ý cổng 12 rep:** trong `estimateE1rm`, `biasReps` được cộng **trước** phép kiểm `reps + rir + bias > 12 → null`. Với bias +2, một set loại C 10 rep @ RIR 2 thành 14 và âm thầm bị loại khỏi e1RM. Khuyến nghị: kiểm cổng 12 trên `reps + rir` (giá trị người dùng báo, đúng ý nghĩa của Halperin 2022 về set ≤12 rep), rồi mới cộng bias khi tính Epley. Plan phải chốt một trong hai cách và có test cho trường hợp này.

Thông số α, kẹp ±2, 4 tuần và "cần 2 lần đo" là `heuristic`. Một lần đo có độ nhiễu khoảng 1 rep (SD của lệch có dấu ở R11 là 1,00), nên cần làm mượt và kẹp.

## 4. Hiệu chỉnh và ghi chú khi đối chiếu

1. **Lally 2010:** Crossref ghi bản online 2009, bản in 2010, 40(6):998–1009. Không có trong PubMed. `docs/research/05` [101] ghi đúng.
2. **Bélanger-Gravel:** thường bị trích là 2011 (năm online). Bản in là **2013**, 7(1):23–54. Không có trong PubMed.
3. **Sheeran, Listrom, Gollwitzer:** online 2024, bản in **2025**, 36(1):162–194. Không có trong PubMed.
4. **Gollwitzer & Sheeran 2006:** Crossref không ghi số tập; tập 38 suy từ DOI (`…(06)38002-1`), trang 69–119. Không có trong PubMed. Abstract đọc qua Semantic Scholar.
5. **Silverman & Barasch:** online 2022, bản in 2023, 49(6):1095–1117. Không có trong PubMed.
6. **Hughes 2020 (JSCR):** đã bị rút bài. Không dùng, kể cả cho câu "free-weight và Smith machine không khác".
7. **Research 02 §5.4, công thức hiệu chuẩn RIR:** nhiễu bởi mệt giữa các set. Đã thay bằng giao thức gọi RIR giữa set (§3).
8. **Steinberg 2015** (W3) là phân tích phụ, không ngẫu nhiên theo tần suất cân. Không dùng làm bằng chứng nhân quả cho "cân mỗi ngày tốt hơn gần mỗi ngày". Madigan 2015 (W2) không thấy khác biệt giữa cân hằng ngày và hằng tuần.
9. **Hutchesson 2016** (P8): abstract chỉ báo độ đều của ghi ăn uống và ghi tập, không có số cho việc cân. Không dùng để nói "nhắc cân làm cân đều hơn".
10. **Milkman 2021** (H5): con số 9–27% là tăng số lần đến gym mỗi tuần **trong 4 tuần can thiệp**. Chỉ 8% chương trình còn hiệu ứng sau đó.
11. **Remmert 2023a** (R9) chỉ gồm bài máy và cáp đơn khớp cộng một bài kéo ngồi. Không suy ra cho squat hay deadlift.
12. **Zourdos 2021** (R6): Crossref ghi tập 35 số 1, PubMed ghi 35(2S); trang S158–S165 khớp. Đây là số phụ bản; ghi "35(Suppl)" khi trích.
13. **Helander 2014** (W6) có đồng tác giả B. Wansink, người có nhiều bài bị rút. Bài này không có thông báo rút hay đính chính trên Crossref (tra `filter=updates:` ngày 2026-10-29). Vẫn dùng được, nhưng chỉ làm nguồn phụ sau Vuorinen 2021 (W5).
14. **Halperin 2022:** `evidence.ts` và 02 ghi năm 2022 (bản in); online 2021. Không cần sửa.

## 5. Gợi ý ID cho thẻ mới (để plan đặt tên)

| Thẻ | Nguồn chính | Mức của thẻ |
|---|---|---|
| `habit.if_then` | I1, I3, I2 (phụ: I4, I5) | moderate |
| `habit.coping_plan` | I3, I5 | moderate |
| `habit.one_miss_ok` | H1, H2 | moderate |
| `habit.never_miss_twice` | H1, H5, H6 + forge heuristic | heuristic |
| `habit.minimum_session` | H3, H5 + forge heuristic (spec §7.9: 20–25 phút) | heuristic |
| `habit.no_guilt` | H7, H6 | weak |
| `push.reminders_small_effect` | P2, P3, P4, P7 | moderate |
| `push.fewer_better` | P2, P4 | weak |
| `weight.daily_weigh_in` | Hall & Chow 2011 (thư viện Phần 2), W1, W5 | moderate |
| `weight.weighing_mood` | W7, W1 | moderate |
| `checkin.feedback` | F1, F2 | moderate |
| `checkin.ai_comment` | F5, F6, F2 + câu "chưa có bằng chứng trực tiếp" | weak |
| `rir.accuracy` | R5, R6, R11 | moderate |
| `rir.calibration` (chỉ khi làm §3) | R5, R9, R12 + forge heuristic | weak |

Tất cả nguồn trên đều phải diễn giải bằng lời của mình. Các bài có giấy phép CC BY (I4, H2, R7, R8, R12, R13, F4, W6) cho phép trích ngắn kèm ghi công. Các bài Wiley, OUP, Elsevier và LWW thì không chép văn bản, bảng hay hình.
