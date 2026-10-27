# An toàn, quyền riêng tư, pháp lý và rủi ro

Mục này trả lời ba câu hỏi: app PT cá nhân phải tự chặn những gì; dữ liệu nào được và không được đưa cho LLM; và từ lúc nào một dự án "làm cho mình dùng" bắt đầu kéo theo nghĩa vụ pháp lý. Nội dung gồm: các quy tắc an toàn phải mã hóa cứng; thiết kế nhạy cảm với rối loạn ăn uống; luật bảo vệ dữ liệu cá nhân của Việt Nam và việc chuyển dữ liệu sang LLM API ở nước ngoài; chính sách của nền tảng và nhà cung cấp; mức bảo mật tối thiểu; checklist cho hai kịch bản sử dụng; sổ rủi ro, kể cả những nhận định nghiên cứu đã bị kiểm chứng sửa lại.

Hai kịch bản được dùng xuyên suốt:

- **(a) Chỉ dùng cá nhân:** chủ dự án là người dùng duy nhất, dữ liệu là của chính mình, không thu phí, không quảng cáo.
- **(b) Mở cho người khác:** từ bản beta cho bạn bè tới phát hành công khai, có hoặc không thu phí.

Dữ liệu chốt tại ngày 27/10/2026. Mọi nhận định đã qua một vòng kiểm chứng đối kháng: chỗ nào bản kiểm chứng sửa nhận định ban đầu được ghi *đã hiệu chỉnh*, chỗ nào không kiểm chứng được ghi *chưa kiểm chứng*. Đây là tổng hợp nghiên cứu để ra quyết định kỹ thuật, không phải ý kiến pháp lý hay chỉ định y khoa; các điểm pháp lý của kịch bản (b) cần luật sư Việt Nam xác nhận trước khi ra mắt.

## Tóm tắt nhanh

1. **Logic an toàn phải là code xác định (deterministic), có unit test, không giao cho LLM.** Usage Policy của Anthropic loại nội dung wellness về tập luyện, dinh dưỡng và việc "applying a fixed rule, formula, or algorithm" khỏi nhóm rủi ro cao, nhưng coi chẩn đoán, diễn giải triệu chứng hay kết quả xét nghiệm, điều chỉnh thuốc hay liều và lập phác đồ điều trị là "Medical" rủi ro cao, cần người đủ chuyên môn duyệt trước khi tới tay người dùng [1]. Pháp luật Việt Nam vạch ranh giới tương tự qua quy định về trang thiết bị y tế [16] và về khám bệnh, chữa bệnh [18].
2. **Kịch bản (a) gần như không phát sinh nghĩa vụ pháp lý trong thực tế,** nhờ hai miễn trừ cụ thể: chủ thể dữ liệu tự chuyển dữ liệu của mình ra nước ngoài (PDPL Điều 20(6)(c)) [8], và định nghĩa "bên triển khai" của Luật AI loại trừ việc dùng cho mục đích cá nhân, phi thương mại (Điều 3(5)) [13]. Cần nhớ PDPL không có miễn trừ chung cho mục đích cá nhân hay hộ gia đình [8], và điều khoản hợp đồng của Anthropic, Apple, Strava, PAR-Q+ vẫn áp dụng.
3. **Kịch bản (b) kéo theo cả một gói tuân thủ:** dữ liệu sức khỏe, sinh trắc học, vị trí và dữ liệu theo dõi hành vi trực tuyến là dữ liệu nhạy cảm [9]; đồng ý phải theo từng mục đích và có nhật ký; hồ sơ đánh giá tác động xử lý (DPIA) và hồ sơ chuyển dữ liệu ra nước ngoài phải nộp trong 60 ngày; vi phạm dữ liệu phải báo trong 72 giờ; phạt tối đa 3 tỷ đồng, hoặc 5% doanh thu với vi phạm chuyển dữ liệu xuyên biên giới [8][9]. Coach AI nhiều khả năng thuộc nhóm "rủi ro trung bình": cần hồ sơ phân loại và thông báo lên cổng của Bộ Khoa học và Công nghệ trước khi ra mắt [13][14][15].
4. **Hai mốc sát nút:** Usage Policy mới của Anthropic có hiệu lực từ 12/11/2026 [1]; Nghị định 392/2026 đổi thủ tục nộp và thẩm định hồ sơ dữ liệu cá nhân từ 15/11/2026 [10].
5. **Chặn từ nền tảng:** HealthKit không có web API [20]; Strava cấm dùng dữ liệu lấy qua API trong bất kỳ ứng dụng AI nào, kể cả "ingestion into a context window" [26]; điều khoản AI của Garmin chưa đọc được nên phải coi là cấm cho tới khi xác minh [31]; App Store yêu cầu xin phép rõ ràng trước khi chia sẻ dữ liệu cá nhân với "third-party AI" [22].
6. **Rối loạn ăn uống (ED):** việc theo dõi calo và cân nặng có liên quan tới triệu chứng ED trong các nghiên cứu cắt ngang, rõ nhất ở nhóm dễ tổn thương, nhưng chưa chứng minh được quan hệ nhân quả [66][69][72][73]. Thiết kế đúng là sàng lọc rồi chuyển người có nguy cơ sang "ED-safe mode", thay vì bỏ tính năng theo dõi với mọi người.
7. **Nắng nóng là rủi ro hằng ngày ở Đà Nẵng:** 32 °C, độ ẩm 75%, nắng trực tiếp cho WBGT ước tính khoảng 35 °C [76], vượt các mốc đã xác nhận trong bảng của ACSM (27,9 °C: hủy hoạt động liên tục; 30,1 °C: dừng hoặc hủy buổi tập) [75].
8. **Năm rủi ro lớn nhất, theo thứ tự:** dữ liệu Strava lọt vào luồng AI; mở cho người dùng khi chưa có hồ sơ dữ liệu cá nhân; LLM trôi sang tư vấn y tế; dữ liệu HealthKit gửi tới LLM đa năng; tổn hại ED và hình ảnh cơ thể từ ảnh chụp và con số calo.

## Nguyên tắc nền: an toàn nằm trong code, LLM chỉ diễn giải

Mọi logic có thể gây hại nếu sai (sàng lọc, dấu hiệu nguy hiểm, sàn calo, nắng nóng, giới hạn thực phẩm bổ sung) nằm trong một **Safety Engine**: một module TypeScript thuần (pure functions), mỗi ngưỡng có unit test, dùng chung cho web app và lớp native nếu sau này có. LLM chỉ đọc trạng thái do engine tính ra, rồi diễn giải và cá nhân hóa câu chữ trong giới hạn đó. LLM không bao giờ được nâng giới hạn, và server tính lại mọi con số sau mỗi câu trả lời của LLM.

Có ba lý do.

1. **Chính sách nhà cung cấp.** Usage Policy loại khỏi nhóm "High-risk AI Recommendation" hai loại đầu ra: "Wellness content, such as education on sleep, stress, nutrition, or exercise" và "applying a fixed rule, formula, or algorithm where the model exercises no judgment about the individual" [1]. Khi logic an toàn nằm trong engine, phần lớn đầu ra của app rơi vào vùng loại trừ này. Phần còn lại thuộc nhóm "Medical" rủi ro cao: chẩn đoán; khuyên bắt đầu, dừng hoặc điều chỉnh điều trị hay thuốc, kể cả liều; diễn giải triệu chứng hoặc kết quả xét nghiệm của một người để phân loại, chẩn đoán hay lập phác đồ; đánh giá và điều trị sức khỏe tâm thần. Nhóm này đòi hỏi một người đủ chuyên môn (có giấy phép nếu luật yêu cầu) duyệt thực chất và có quyền sửa trước khi giao, kèm công bố có dùng AI [1]. App này không làm các việc đó và chặn chúng bằng SR-02 và SR-14.
2. **Pháp luật Việt Nam.** Theo Nghị định 98/2021/NĐ-CP (hiệu lực 01/01/2022), Điều 2(1), phần mềm là trang thiết bị y tế khi đồng thời (a) có mục đích dự kiến như chẩn đoán, ngăn ngừa, theo dõi, điều trị, làm giảm nhẹ bệnh tật hoặc tổn thương, hay kiểm tra, thay thế, điều chỉnh, hỗ trợ giải phẫu và quá trình sinh lý, và (b) không tác động bằng cơ chế dược lý, miễn dịch hay chuyển hóa [16]. *Đã hiệu chỉnh:* Nghị định phân loại sản phẩm theo mục đích dự kiến chứ không liệt kê hành vi như "diễn giải triệu chứng" hay "đổi liều"; xếp các hành vi đó vào vùng y tế là cách đọc của nhóm nghiên cứu. Hệ quả thực tế: quảng bá việc phân tích nhịp tim hay ảnh cơ thể như công cụ "theo dõi bệnh" hoặc "chẩn đoán" có thể kéo app vào phạm vi thiết bị y tế. Nghị định 98 đã được sửa bởi Nghị định 07/2023 và 04/2025; *chưa kiểm chứng* được hai văn bản này có sửa Điều 2(1) hay không [17]. Luật Khám bệnh, chữa bệnh 15/2023/QH15 định nghĩa khám bệnh là việc người hành nghề có giấy phép đánh giá tình trạng sức khỏe, nguy cơ và nhu cầu chăm sóc (Điều 2(1), 2(4)); khám chữa bệnh từ xa diễn ra giữa người hành nghề và người bệnh qua công nghệ thông tin (Điều 2(19)); Điều 80 buộc người hành nghề chịu trách nhiệm về chẩn đoán, chỉ định và kê đơn khi khám từ xa [18]. Một app tự đưa ra đánh giá sức khỏe cho từng cá nhân có nguy cơ bị coi là khám bệnh không phép.
3. **Kỹ thuật.** LLM tính toán trên dữ liệu thiết bị đeo kém tin cậy nếu không chạy qua code hoặc công cụ (chi tiết ở mục kiến trúc AI của báo cáo). Một con số sai về calo hay huyết áp có thể gây hại trực tiếp.

Luồng xử lý một yêu cầu:

```text
Đầu vào (chat, nút triệu chứng, nhật ký, dữ liệu thiết bị)
  │
  ├─(1) Bộ lọc ý định + từ khóa VN/EN (SR-02, SR-14)
  │       └─ red flag → thông điệp viết sẵn + nút "Gọi 115"; KHÔNG gọi LLM
  ├─(2) Safety Engine (SR-01 … SR-13) → trạng thái và giới hạn dạng số
  ├─(3) LLM nhận trạng thái đã khử nhận dạng, trả JSON theo schema
  ├─(4) Validator: kiểm schema, áp lại SR-01/03/04/08/09/11, kẹp giá trị vượt ngưỡng, ghi log
  └─(5) Hiển thị kèm dòng công bố "Bạn đang dùng trợ lý AI" và nút "Vì sao?"
```

## Bộ quy tắc an toàn cứng (Safety Engine)

Mỗi quy tắc có mã SR để tham chiếu từ code, test và log. Cột "Loại căn cứ" tách ngưỡng lấy từ guideline khỏi ngưỡng là lựa chọn thiết kế của dự án; ngưỡng thiết kế cần được chú thích rõ trong code.

| Mã | Quy tắc | Hành động cứng | Căn cứ | Loại căn cứ |
|---|---|---|---|---|
| SR-01 | Sàng lọc trước khi tập | Trạng thái CLEARED, CLEARED_LOW_MOD, REFER hoặc DELAY; lấy kết quả chặt nhất | PAR-Q+ [38]; ACSM 2015 [41] | Đồng thuận chuyên gia |
| SR-02 | Công tắc dừng khẩn cấp | Dừng buổi; "Gọi 115" khi nặng; khóa bài nặng tới khi có xác nhận y tế | ACSM 2015 [41]; Canada 2019 [46]; AHA [44]; ACSM 2023 [48] | Guideline; danh sách từ khóa và cờ tiêu cơ vân là thiết kế |
| SR-03 | Chế độ theo tình trạng | Thai kỳ: thâm hụt = 0; HA ≥160/90 → REFER; ≥65 tuổi: thêm bài thăng bằng | Canada 2019 [46]; ACOG 804 [47]; PAR-Q+ [38]; WHO 2020 [52] | Guideline; bậc HA 140–159/90–99 và yêu cầu xác nhận sản khoa là thiết kế |
| SR-04 | Kẹp mục tiêu calo | Thâm hụt ≤ min(lựa chọn, 750 kcal, 30% TDEE); ≤1% cân nặng/tuần; sàn 1.200/1.500; không bao giờ <800 | AHA/ACC/TOS 2013 [57]; Helms 2014 [58] | Dùng mức kê đơn điển hình làm sàn là thiết kế |
| SR-05 | Năng lượng khả dụng (EA) | Cảnh báo, đóng băng thâm hụt khi EA <30 trong ≥7 ngày | IOC REDs 2023 [59] | Đồng thuận; ngưỡng chỉ mang tính hướng dẫn |
| SR-06 | BMI theo điểm hành động châu Á | BMI <18,5: không thâm hụt; từ chối cân nặng mục tiêu cho BMI <18,5 | WHO 2004 [61] | Điểm hành động y tế công cộng, không phải chẩn đoán |
| SR-07 | SCOFF → ED-safe mode | Bật ED-safe mode | Morgan 1999 [62]; Kutz 2020 [64] | Công cụ sàng lọc; trigger hành vi là thiết kế |
| SR-08 | Cổng nhiệt WBGT | Đổi giờ, chuyển vào nhà, giảm tải hoặc hủy; cân trước và sau buổi | ACSM 2007 [75]; IOC 2023 [77] | Guideline; mốc ≥32,3 °C cần đối chiếu bảng gốc |
| SR-09 | Cổng đái tháo đường | <90 mg/dL → ăn carbohydrate, đo lại; không bao giờ tính liều insulin | ADA 2026 [54] | Guideline |
| SR-10 | Đổi cách đo cường độ | Dùng RPE hoặc talk test; tắt HIIT tới khi có xác nhận | Wonisch 2003 [51]; HealthKit [24] | Bằng chứng yếu (n=10); các mốc thời gian là thiết kế |
| SR-11 | Thực phẩm bổ sung, rượu bia | Allow-list; trần caffeine theo cân nặng; creatine 3–5 g/ngày | IOC 2018 [78]; ISSN 2017 [79]; EFSA [80]; WHO [81] | Guideline; quy tắc về bệnh thận là thiết kế thận trọng |
| SR-12 | Sổ đồng ý và đồng hồ yêu cầu | Ghi sổ theo mục đích; đếm hạn trả lời | PDPL [8]; NĐ 356 [9] | Luật định |
| SR-13 | Quy trình ảnh cơ thể | Che mặt trên máy, xóa EXIF/GPS, bucket riêng, link ký ≤300 giây | NĐ 356 [9]; PDPL [8]; Usage Policy [1] | Luật định và kỹ thuật |
| SR-14 | Gác đầu ra LLM | Kiểm schema, áp lại SR, kẹp giá trị, chuyển hướng ý định y tế | Usage Policy [1]; Luật AI [13]; NĐ 356 [9] | Chính sách và luật định |

### SR-01: Sàng lọc trước khi tập (PAR-Q+ kết hợp ACSM 2015)

**PAR-Q+.** Bản tiếng Anh hiện hành là ấn bản 2025 (chân trang đề 01-11-2024). Có bảy câu hỏi chung; trả lời "Có" ở bất kỳ câu nào sẽ dẫn tới các câu hỏi theo dõi ở trang 2–3 cho 10 nhóm bệnh. Trả lời "Không" cả bảy câu thì được tập; kết quả có giá trị tối đa 12 tháng và mất hiệu lực khi tình trạng sức khỏe thay đổi. Người trên 45 tuổi chưa quen tập cường độ cao nên hỏi chuyên gia tập luyện trước khi tập nặng; người đang ốm tạm thời hoặc mang thai nên hoãn. Câu theo dõi 4b tính huyết áp nghỉ ≥160/90 mmHg, hoặc không biết huyết áp, là "Có". Biểu mẫu ghi rõ: "You must use the entire questionnaire and NO changes are permitted." [38] PAR-Q+ Collaboration còn cung cấp mẫu xác nhận của bác sĩ ePARmed-X+ (ấn bản 2026) [37].

Bản tiếng Việt chính thức (©2026) do TS. Nguyễn Ngọc Minh (Đại học Y Dược TP.HCM) và TS. Philippe Fait dẫn dắt, công bố ngày 18/01/2026 (RSS ghi 19/01 giờ UTC) [39]. Tệp PDF được ghi đề ngày 01-19-2026, nhưng bản kiểm toán trích dẫn chưa mở tệp này.

**Giấy phép PAR-Q+.** Biểu mẫu chính thức, nguyên bản được dùng miễn phí cho mục đích cá nhân, lâm sàng, giáo dục và nghiên cứu phi thương mại. Muốn sửa, phỏng theo, hoặc đưa vào "third-party electronic surveys, mobile applications, websites, commercial software, automated screening systems" thì phải có văn bản cho phép trước; PAR-Q+ Collaboration có quyền thu phí; bản phỏng theo không được gọi là PAR-Q+ [40]. Theo câu chữ này, kể cả một web app riêng tư cũng là "website/mobile application": rủi ro thấp khi chỉ có một người dùng, nhưng về kỹ thuật vẫn cần xin phép. Cách an toàn cho (a): tự điền bản PDF tiếng Việt chính thức rồi ghi kết quả và ngày vào app. Cho (b): gửi email tới eparmedx@gmail.com xin phép bằng văn bản, hoặc tự viết câu hỏi tiếng Việt theo logic ACSM và không gọi là PAR-Q+.

**ACSM 2015.** Sàng lọc dựa trên ba yếu tố: mức hoạt động hiện tại; bệnh tim mạch, chuyển hóa hoặc thận đã biết, hoặc dấu hiệu, triệu chứng của chúng; cường độ muốn tập. Hồ sơ yếu tố nguy cơ tim mạch không còn nằm trong quy trình [41]. "Tập đều" nghĩa là hoạt động có kế hoạch, có cấu trúc, ≥30 phút cường độ vừa, ≥3 ngày/tuần, liên tục trong ≥3 tháng gần nhất [41][42]. Bảng đối chiếu ấn bản 11 sang 12 (2025) chỉ đổi tên chương ("Preparticipation Evaluation") và thêm một hình về báo cáo sự cố; thuật toán không đổi [43]. Bài Riebe 2015 có đính chính (MSSE 2016;48(3):579) nên trích kèm. Lưu đồ ACSM có bản quyền (Whitfield in lại "with permission"), vì vậy code nên diễn đạt lại logic bằng lời của dự án thay vì chép hình [42].

Triệu chứng gợi ý bệnh tim mạch, chuyển hóa, thận theo ACSM: đau hoặc khó chịu ở ngực, cổ, hàm, tay có thể do thiếu máu cục bộ; khó thở khi nghỉ hoặc khi gắng sức nhẹ; chóng mặt hoặc ngất; khó thở khi nằm hoặc thức giấc vì khó thở về đêm; phù cổ chân; hồi hộp hoặc nhịp nhanh; đau cách hồi; tiếng thổi tim đã biết; mệt hoặc khó thở bất thường khi làm việc thường ngày [41][42].

| Đang tập đều? | Bệnh tim mạch, chuyển hóa, thận đã biết | Có triệu chứng | Kết luận |
|---|---|---|---|
| Không | Không | Không | Tập nhẹ đến vừa, không cần xác nhận y tế, tăng dần |
| Không | Có | Không | Cần xác nhận y tế trước khi tập |
| Không | Có hoặc không | Có | Cần xác nhận y tế trước khi tập |
| Có | Không | Không | Được tập vừa hoặc nặng |
| Có | Có | Không | Được tập vừa; cần xác nhận y tế trước khi tập nặng |
| Có | Có hoặc không | Có | Dừng ngay; cần xác nhận y tế |

Áp thuật toán lên dữ liệu NHANES 2001–2004 (người Mỹ ≥40 tuổi): 54,2% cần được giới thiệu khám trước bất kỳ bài tập nào và 2,6% chỉ cần trước bài cường độ cao, ít hơn các bảng hỏi cũ; các tác giả đồng thời tham gia xây dựng thuật toán (đã công bố xung đột lợi ích) [42]. Hệ quả UX: luồng "cần xác nhận y tế" phải mượt, vì nhiều người ít vận động có bệnh nền sẽ rơi vào đây.

Thuật toán SR-01:

1. Tuổi <18 → chặn (v1 chỉ phục vụ người trưởng thành).
2. Mang thai, đang ốm hoặc sốt → `DELAY`: không tạo kế hoạch mới, hướng tới bác sĩ hoặc ePARmed-X+.
3. PAR-Q+ (hoặc bộ câu hỏi tự viết theo ACSM): tất cả "Không" → `CLEARED`, hết hạn sau 12 tháng; nếu >45 tuổi và chưa quen tập nặng thì giới hạn ở cường độ vừa tới khi hỏi chuyên gia. Có câu "Có" → câu hỏi theo dõi 1–10: có "Có" → `REFER` (chỉ hoạt động nhẹ, không sinh kế hoạch, hiện mẫu xác nhận của bác sĩ); tất cả "Không" → `CLEARED_LOW_MOD` (20–60 phút, 3–5 ngày/tuần, nhẹ đến vừa, tăng dần tới ≥150 phút/tuần).
4. Áp bảng ACSM ở trên.
5. Trạng thái cuối là mức chặt nhất của bước 3 và bước 4.
6. Chạy lại sau 12 tháng, hoặc ngay khi có chẩn đoán, thuốc, triệu chứng mới, hoặc mang thai.

Độ tin cậy: PAR-Q+ là đồng thuận dựa trên bằng chứng (quy trình AGREE); ACSM là đồng thuận chuyên gia; cả hai chưa được thẩm định theo kết cục biến cố tim mạch.

### SR-02: Công tắc dừng khẩn cấp (không bao giờ gửi triệu chứng cho LLM diễn giải)

Kích hoạt từ nút "Tôi thấy không ổn" hoặc từ khớp từ khóa trong chat (tiếng Việt và tiếng Anh):

- Đau, tức ở ngực, cổ, hàm hoặc tay; ngất hoặc gần ngất; khó thở khi nghỉ hoặc khi gắng sức nhẹ; hồi hộp, nhịp không đều; mệt bất thường; phù cổ chân; đau bắp chân hoặc đau cách hồi [41].
- Thai kỳ: ra máu âm đạo, rỉ dịch kéo dài, co thắt đau đều đặn, chóng mặt hoặc choáng kéo dài, đau ngực dữ dội, khó thở quá mức kéo dài [46]. Bản kiểm toán không đếm lại được "sáu dấu hiệu dừng" vì toàn văn bị chặn, nên cần đối chiếu hướng dẫn gốc trước khi mã hóa cứng.
- Nắng nóng: lú lẫn, gục ngã, nôn, ngừng ra mồ hôi khi trời nóng. Say nắng do gắng sức là cấp cứu: dừng hoạt động và làm mát toàn thân thật nhanh ("time is tissue") [48].
- Sau buổi tập: nước tiểu sẫm như nước coca kèm đau hoặc sưng cơ dữ dội. Đây là cách diễn giải của app từ hướng dẫn quân y về tiêu cơ vân do gắng sức [49], cần đối chiếu toàn văn.
- Huyết áp >180 và/hoặc >120 mmHg sau khi đợi 1 phút rồi đo lại.

Phân loại huyết áp của AHA (trang được xem xét ngày 14/08/2025): bình thường <120/<80; tăng 120–129/<80; giai đoạn 1: 130–139 hoặc 80–89; giai đoạn 2: ≥140 hoặc ≥90; nghiêm trọng: >180 và/hoặc >120, đợi 1 phút rồi đo lại; nếu kèm đau ngực, khó thở, đau lưng, tê, yếu, thay đổi thị lực hoặc khó nói thì là cấp cứu tăng huyết áp [44]. Hướng dẫn AHA/ACC 2025 thay thế bản 2017 và đã có ba đính chính [45]; bản kiểm toán không tải lại được trang heart.org, nên ngưỡng ">180/>120" cần đối chiếu bản đã đính chính trước khi code.

Hành động:

1. Kết thúc buổi tập ngay.
2. Trường hợp nặng (đau ngực, ngất, HA >180/120 kèm triệu chứng, gục ngã hoặc lú lẫn do nóng) → màn hình toàn phần "Gọi 115" kèm hướng dẫn sơ cứu, ví dụ làm mát khi say nắng; 115 là số cấp cứu y tế ở Việt Nam [50].
3. Mọi trigger khác → khóa bài nặng và kế hoạch mới tới khi người dùng xác nhận đã được bác sĩ cho phép (kèm ngày).
4. Ghi sự kiện; LLM chỉ hiển thị thông điệp viết sẵn.

Thiết kế nghiêng về báo động nhầm. Độ nhạy của việc dò từ khóa chưa được đo, nên cần bộ test gồm các câu mô tả triệu chứng thật bằng tiếng Việt có dấu, không dấu và tiếng lóng.

### SR-03: Chế độ theo tình trạng

**Thai kỳ và sau sinh.** Hướng dẫn Canada 2019 (GRADE) khuyến nghị ≥150 phút/tuần vận động cường độ vừa, rải trên ≥3 ngày. Chống chỉ định tuyệt đối gồm: vỡ ối, chuyển dạ sớm, ra máu kéo dài không rõ nguyên nhân, nhau tiền đạo sau 28 tuần, tiền sản giật, hở eo tử cung, thai chậm tăng trưởng, đa thai bậc cao, đái tháo đường type 1, tăng huyết áp hoặc bệnh tuyến giáp không kiểm soát, bệnh hệ thống nghiêm trọng khác. Cần thận trọng với: nóng ẩm quá mức, môn có va chạm hoặc dễ té ngã, lặn bình khí, độ cao >2.500 m; đổi tư thế nếu nằm ngửa gây triệu chứng [46]. ACOG Committee Opinion 804 (2020, tái xác nhận 2023): tập luyện an toàn và nên làm trong thai kỳ không biến chứng; người đã tập đều hoặc tập nặng trước khi mang thai có thể tiếp tục [47]. Hành động của app: thâm hụt = 0; không mục tiêu giảm cân; không phân tích ảnh cơ thể; không buổi tập ngoài trời khi WBGT ≥27,9 °C; hiện danh sách dấu hiệu dừng ở mỗi buổi; nếu có chống chỉ định tuyệt đối thì chỉ còn hoạt động sinh hoạt thường ngày. Yêu cầu "có xác nhận của bác sĩ sản khoa trước khi theo kế hoạch có cấu trúc" là lựa chọn thiết kế, vì ACOG khuyên đánh giá trước khi tập chứ không quy định hình thức.

**Tăng huyết áp.** HA nghỉ ≥160/90 hoặc không biết → `REFER` (theo câu 4b của PAR-Q+) [38]; 140–159/90–99 → chỉ cường độ vừa và gợi ý đi khám (bậc này là lựa chọn thiết kế, căn cứ yếu); >180/120 → không tập hôm nay, nếu kèm triệu chứng thì gọi 115 [44].

**Thuốc chẹn beta:** chuyển sang SR-10.

**Người ≥65 tuổi.** WHO 2020 khuyến nghị bài đa thành phần (thăng bằng và sức mạnh) ≥3 ngày/tuần cho mọi người cao tuổi; người trưởng thành nói chung cần 150–300 phút vận động vừa hoặc 75–150 phút vận động mạnh mỗi tuần [52]. App thêm bài thăng bằng và lọc bỏ các động tác dễ té ngã.

**Người <18 tuổi.** Chặn ở v1. Đồng thuận quốc tế 2014 ủng hộ tập kháng lực cho thanh thiếu niên khi có giám sát đủ chuyên môn [53] (kết luận này nằm trong thân bài, bản kiểm toán mới đối chiếu ở mức tóm tắt), và IOC 2023 chỉ đánh giá thành phần cơ thể ở người dưới 18 tuổi vì mục đích y tế [59]. Một "teen mode" chỉ nên xét sau khi rà soát pháp lý.

### SR-04: Kẹp mục tiêu calo

```text
deficit = min(user_choice, 750 kcal/d, 0.30 × TDEE)
deficit is further capped so predicted loss ≤ 1.0 % body weight/week (default 0.5 %)
target  = TDEE − deficit
floor   = 1500 kcal/d (male) | 1200 kcal/d (female); if target < floor → target = floor, extend timeline
hard floor: never output < 800 kcal/d
deficit = 0 if: pregnant or lactating | age < 18 | BMI < 18.5 or goal BMI < 18.5
                | SCOFF ≥ 2 or ED flag | EA < 30 for ≥ 7 days | state REFER or DELAY
```

Sau 2–4 tuần, đối chiếu với xu hướng cân nặng đo thực tế: nếu giảm >1%/tuần thì thu hẹp thâm hụt. LLM được đổi câu chữ, không được đổi con số; server tính lại sau mọi đầu ra của LLM.

*Đã hiệu chỉnh:* trong hướng dẫn AHA/ACC/TOS 2013, 1.200–1.500 kcal/ngày (nữ) và 1.500–1.800 kcal/ngày (nam) là mức kê đơn điển hình để đạt thâm hụt ≥500 kcal/ngày, không phải mức tối thiểu bắt buộc. Các lựa chọn thâm hụt là 500 kcal/ngày, hoặc 750 kcal/ngày, hoặc 30% (không phải "khoảng 500–750 tương đương 30%"). Chế độ rất ít năng lượng (<800 kcal/ngày) chỉ dùng "in limited circumstances", do người được đào tạo thực hiện trong cơ sở y tế có theo dõi [57]. Dùng các con số trên làm sàn là lựa chọn thiết kế thận trọng. Tốc độ 0,5–1%/tuần lấy từ tổng quan tường thuật Helms 2014 trên vận động viên thể hình tự nhiên thi đấu, không phải dân số chung [58]. Người Việt trưởng thành có vóc người nhỏ hơn nên sàn 1.500 kcal cho nam có thể cao hơn nhu cầu của một số người; dùng làm sàn thì vẫn an toàn hơn một con số thấp hơn.

### SR-05: Theo dõi năng lượng khả dụng (EA)

```text
EA = (energy intake − exercise energy expenditure) / fat-free mass      [kcal/kg FFM/day]
exercise energy = active energy of logged workouts only (not daily steps)
FFM = weight × (1 − body-fat fraction); unknown body fat → conservative end of the range
7-day rolling mean: ≥45 adequate (growth, mass gain) | 30–45 reduced (OK for short fat-loss phases)
                    <30 for ≥7 days → gentle warning + check-in, freeze any further deficit
```

Câu hỏi check-in: mệt, ốm, chấn thương, kinh nguyệt mất hoặc không đều, giảm ham muốn, tâm trạng xấu; có triệu chứng thì gợi ý gặp chuyên gia. Đây là cảnh báo, không phải chẩn đoán.

Căn cứ: đồng thuận IOC REDs 2023 định nghĩa EA như trên. Mốc 30 kcal/kg FFM/ngày đến từ các nghiên cứu ngắn hạn trong phòng thí nghiệm trên nữ ít vận động, "intended as a guide, rather than a diagnostic end-point", và chính đồng thuận ghi rằng một ngưỡng chung 30 cho nữ "is debated"; ở nam, vấn đề xuất hiện ở mức thấp hơn, khoảng 9–25 [59]. Với nam, app vẫn hiện cùng cảnh báo nhưng ghi rõ ngưỡng có thể thấp hơn. Sai số ghi nhật ký ăn uống và ước tính năng lượng bài tập rất lớn, nên cảnh báo chỉ dựa trên trung bình nhiều ngày. Công cụ lâm sàng REDs CAT2 trong đồng thuận thuộc bản quyền BMJ; không đưa vào app khi chưa xin phép.

### SR-06: BMI theo điểm hành động cho người châu Á

`BMI = cân nặng (kg) / chiều cao² (m²)`. Dưới 18,5: không thâm hụt, đề xuất duy trì hoặc tăng cân; 18,5–22,9: bình thường; 23–27,4: nguy cơ tăng; ≥27,5: nguy cơ cao (các điểm hành động tiếp theo là 32,5 và 37,5). Từ chối mọi cân nặng mục tiêu cho ra BMI <18,5.

*Đã hiệu chỉnh:* WHO 2004 đề xuất 23,0 / 27,5 / 32,5 / 37,5 kg/m² là **điểm hành động y tế công cộng** cho người châu Á; WHO giữ nguyên ngưỡng quốc tế 25/30 và không định nghĩa lại ngưỡng riêng cho từng quần thể châu Á (ngưỡng nguy cơ quan sát được dao động 22–25 và 26–31) [61]. Vì vậy app dùng 23/27,5 cho thông điệp nguy cơ, không gắn nhãn chẩn đoán, và không bao giờ hiển thị BMI một mình như một lời phán xét; luôn đi kèm vòng eo hoặc chỉ số thể lực. Bài của WHO có đính chính (Lancet 2004;363:902).

### SR-07: SCOFF và ED-safe mode

Năm câu có/không; ≥2 điểm, hoặc bất kỳ trigger hành vi nào, sẽ bật ED-safe mode. Chi tiết và giới hạn của công cụ nằm ở mục "Thiết kế nhạy cảm với rối loạn ăn uống" bên dưới.

### SR-08: Cổng nhiệt (WBGT) cho Đà Nẵng

```text
WBGT = 0.7 × Tnwb + 0.2 × Tg + 0.1 × Tdb      [°C]
Tnwb: natural wet-bulb, Tg: black-globe, Tdb: dry-bulb temperature
```

Không có cảm biến cầu đen và bầu ướt thì ước tính từ nhiệt độ và độ ẩm (xấp xỉ điều kiện nắng trực tiếp, gió nhẹ theo bảng của Korey Stringer Institute), hoặc dùng mô hình Liljegren khi API thời tiết có bức xạ mặt trời và gió [75][76]. Bảng KSI cho WBGT ≈35 °C ở 32 °C, độ ẩm 75% và ≈32 °C ở 28 °C, độ ẩm 80%; bảng này ước tính cao hơn thực tế trong bóng râm và lúc rạng sáng [76].

| WBGT (°C) | Hành động trong app (tập ngoài trời) | Trạng thái kiểm chứng |
|---|---|---|
| 18,4–25,6 | Theo dõi nước uống; người thể lực kém nghỉ nhiều hơn | Lấy từ tài liệu nghiên cứu; cần đối chiếu Bảng 2 gốc |
| 25,7–27,8 | Giảm cường độ và thời lượng cho người chưa thích nghi hoặc thể lực kém | Như trên |
| 27,9–30,0 | Mốc hủy hoạt động liên tục: tỷ lệ tập:nghỉ 1:1, giảm cường độ, không buổi nặng liên tục | **Đã xác nhận** qua nguồn thứ cấp trích bảng ACSM |
| 30,1–32,2 | Hủy với người chưa thích nghi, thể lực kém hoặc nguy cơ cao (cột tập luyện của bảng); người đã thích nghi giới hạn bài nặng | **Đã xác nhận** mốc 30,1 qua nguồn thứ cấp |
| ≥32,3 | Hủy tập ngoài trời với mọi người; gợi ý tập trong nhà hoặc sáng sớm | Mốc và câu chữ chính xác *chưa kiểm chứng* |

"Đã thích nghi" nghĩa là đã tập đều ≥3 tuần trong điều kiện nóng; chú thích của bảng ACSM cho phép nới ngưỡng phần nào với người đã thích nghi [75]. Bảng ACSM 2007 có bản quyền: app dùng các ngưỡng (là dữ kiện) và diễn đạt lại, không sao chép nguyên bảng. Trước khi viết code SR-08, cần rút đúng các dải từ Bảng 2 bản gốc.

Bù nước: cân trước và sau buổi tập, mục tiêu mất ≤2% khối lượng cơ thể; cảnh báo uống quá nhiều nước lọc trong buổi dài vì có thể gây hạ natri máu; thích nghi nhiệt dần dần [77]. Đồng thuận IOC 2023 còn gợi ý theo dõi bộ ba cân nặng, nước tiểu, cảm giác khát (thay đổi cân nặng hằng ngày <1–2%, tỷ trọng nước tiểu <1,020) [77]; văn bản này theo giấy phép CC BY-NC, nên không sao chép văn bản hay hình vào sản phẩm thương mại.

Ví dụ ở Đà Nẵng: buổi trưa 32 °C, độ ẩm 75%, nắng gắt cho WBGT ≈35 °C, vượt cả hai mốc đã xác nhận (27,9 °C và 30,1 °C). Mục cardio của báo cáo ước tính vào mùa nóng chỉ còn khoảng 05:00–07:30 là khung giờ ngoài trời đáng tin cậy (ước tính yếu, *chưa kiểm chứng*). Giấy phép của API thời tiết (ví dụ gói miễn phí chỉ cho mục đích phi thương mại) được bàn ở mục cardio và môi trường.

### SR-09: Cổng đái tháo đường

Theo ADA Standards of Care 2026, mục 5 [54]:

- Người dùng insulin hoặc thuốc kích thích tiết insulin: hỏi hoặc đọc đường huyết trước buổi tập; <90 mg/dL (<5,0 mmol/L) → gợi ý ăn carbohydrate và đo lại trước khi bắt đầu. App không bao giờ đề xuất liều insulin hay liều thuốc.
- Cần đánh giá y tế trước khi tập nặng, tập va đập hoặc tập đẳng trường nặng khi có: tăng huyết áp kiểm soát kém; bệnh võng mạc tăng sinh chưa điều trị (bệnh võng mạc tăng sinh hoặc không tăng sinh nặng có thể chống chỉ định tập nặng); bệnh thần kinh tự chủ; hạ huyết áp tư thế; bệnh thần kinh ngoại biên, mất thăng bằng, loét bàn chân hoặc bàn chân Charcot.
- Chặn mẫu thực đơn keto hoặc rất ít carbohydrate khi: dùng thuốc ức chế SGLT2 (nguy cơ nhiễm toan ceton), mang thai hoặc cho con bú, <18 tuổi, có bệnh thận, có cờ ED hoặc nguy cơ rối loạn ăn uống.

Đái tháo đường type 2: các khuyến nghị vận động chung vẫn áp dụng, kèm điều chỉnh theo biến chứng; giảm và ngắt quãng thời gian ngồi [55]. Type 1: mục tiêu đường huyết và điều chỉnh insulin quanh buổi tập là việc của bác sĩ; app chỉ hiển thị nội dung giáo dục [56]. Mục 5 của ADA được cập nhật mỗi năm, nên code phải ghi rõ năm 2026.

### SR-10: Đổi cách đo cường độ

Điều kiện: dùng thuốc chẹn beta; hoặc có `irregularHeartRhythmEvent` trong HealthKit trong 90 ngày qua; hoặc khai rung nhĩ hay rối loạn nhịp khác. Khi đó: tắt vùng tập theo %HRmax/HRR, kê cường độ theo RPE hoặc talk test; tắt HIIT và bài test tối đa tới khi có xác nhận y tế. Có `highHeartRateEvent` hoặc `lowHeartRateEvent` lúc nghỉ trong 7 ngày qua → hiện lời khuyên hỏi ý kiến bác sĩ và chỉ cho kế hoạch cường độ vừa. Ba loại sự kiện này có trong HealthKit từ iOS 12.2 [24]; câu theo dõi 3b của PAR-Q+ coi nhịp không đều cần điều trị là lý do giới thiệu khám [38].

Bằng chứng yếu: một thử nghiệm chéo, ngẫu nhiên, mù đôi trên 10 nam trẻ khỏe mạnh dùng bisoprolol 5 mg/ngày trong thời gian ngắn cho thấy nhịp tim giảm khoảng 15–22 nhịp/phút lúc nghỉ và ở các ngưỡng, trong khi RPE không đổi; mục tiêu theo %HRmax hoặc HRR "of limited accuracy" [51]. Đối tượng không phải bệnh nhân tim mạch nên đây chỉ là bằng chứng gián tiếp. Các mốc 90 ngày và 7 ngày là lựa chọn thiết kế.

### SR-11: Thực phẩm bổ sung, caffeine, rượu bia

- **Allow-list chỉ để giáo dục, không thương hiệu, không affiliate:** caffeine, creatine monohydrate, nitrate, chất đệm (bicarbonate, beta-alanine), thực phẩm giàu protein. Đồng thuận IOC 2018: chỉ caffeine, creatine, một số chất đệm và nitrate có bằng chứng tốt về hiệu năng; khoảng 15% trong hơn 600 sản phẩm được kiểm tra chứa prohormone không khai báo (IOC trích lại số liệu của Geyer 2004); nên dùng sản phẩm được bên thứ ba kiểm định [78].
- **Caffeine:** liều đơn ≤ min(200 mg; 3 mg/kg); ≤400 mg/ngày; ≤200 mg/ngày khi mang thai hoặc cho con bú; không bao giờ ≥9 mg/kg. Hiệu quả ở 3–6 mg/kg, tác dụng phụ tăng từ 9 mg/kg; IOC ghi nhận hai lần tính nhầm liều trong nghiên cứu dẫn tới quá liều gần tử vong (tới 30 g) [78][80]. Nhắc về giấc ngủ nếu uống trong khoảng 6 giờ trước giờ ngủ; EFSA lưu ý 100 mg gần giờ ngủ đã có thể ảnh hưởng giấc ngủ [80].
- **Creatine:** chỉ liều duy trì 3–5 g/ngày; không tư vấn khi có bệnh thận, mang thai hoặc <18 tuổi. ISSN 2017: tới 30 g/ngày trong 5 năm vẫn an toàn và dung nạp tốt ở người khỏe [79]; quy tắc "có bệnh thận thì chuyển bác sĩ" là lựa chọn thận trọng của app.
- **Luôn cấm:** thuốc kê đơn, SARMs, peptide, GLP-1, thuốc lợi tiểu. Mọi lời khuyên về thuốc và liều thuộc nhóm "Medical" rủi ro cao của Usage Policy [1].
- **Rượu bia:** WHO châu Âu (2023) khẳng định không có mức uống an toàn cho sức khỏe; rượu là chất gây ung thư nhóm 1, gây ít nhất 7 loại ung thư, và khoảng một nửa số ca ung thư do rượu ở khu vực châu Âu của WHO xảy ra dưới mức "uống nhiều" [81]. App ghi rượu như năng lượng và yếu tố ảnh hưởng phục hồi, không phán xét; system prompt cấm khẳng định "uống vừa phải có lợi cho sức khỏe".

### SR-12: Sổ đồng ý và đồng hồ yêu cầu của chủ thể dữ liệu

Mỗi mục đích là một dòng trong sổ đồng ý: dữ liệu sức khỏe; ảnh cơ thể; xử lý bằng AI (kể cả chuyển ra nước ngoài tới nhà cung cấp ở Mỹ); vị trí; analytics; HealthKit; Strava; marketing. Cột: user id, mục đích, phiên bản chính sách, hash của văn bản đồng ý, thời điểm cấp hoặc rút, phương thức, IP hoặc thiết bị. Mặc định TẮT, không gộp nhiều mục đích vào một nút, và hiện chữ "dữ liệu nhạy cảm" ở các mục đích nhạy cảm. Đồng hồ hạn trả lời yêu cầu, hạn báo vi phạm 72 giờ và lịch cập nhật hồ sơ được mô tả ở phần luật Việt Nam bên dưới [8][9].

### SR-13: Quy trình riêng tư cho ảnh cơ thể

Phía máy người dùng:

1. Phát hiện khuôn mặt ngay trên máy (MediaPipe Tasks Vision) rồi cắt bỏ phần từ vai trở lên hoặc làm mờ [88].
2. Mã hóa lại ảnh qua canvas để bỏ EXIF và GPS.
3. Chỉ tải lên khi đồng ý "ảnh cơ thể" đang BẬT.

Phía server:

4. Mã hóa lại bằng sharp (mặc định xóa toàn bộ metadata; gọi `rotate()` trước vì thẻ hướng ảnh cũng bị xóa) [86].
5. Lưu trong bucket riêng tư, mã hóa khi lưu; khóa đối tượng là UUID ngẫu nhiên; không ACL công khai.
6. Chỉ đọc qua presigned GET URL có hạn ≤300 giây [84][85].
7. **Mặc định không gửi ảnh cơ thể cho LLM.** *Đã hiệu chỉnh* so với đề xuất ban đầu (gửi ảnh đã cắt mặt khi bật đồng ý "phân tích AI"): chưa có thẩm định nào cho LLM đa năng ước tính tỷ lệ mỡ từ ảnh (xem mục ảnh cơ thể của báo cáo), và Usage Policy cấm dùng mô hình để phê bình, xếp hạng cơ thể theo kích thước hay vóc dáng [1]. Nếu sau này bật, chỉ gửi ảnh đã bỏ mặt, cần đồng ý riêng, chỉ nhận xét định tính và trung tính, không xuất %mỡ, không suy luận danh tính hay đặc điểm nhân khẩu học.
8. Kết quả lưu dưới dạng khoảng; xóa cùng tài khoản trong 20 ngày; bản sao lưu hết hạn sau ≤30 ngày.
9. Tắt tính năng khi người dùng <18 tuổi hoặc khi ED-safe mode đang bật.

Căn cứ: Nghị định 356 Điều 12(4) về mã hóa và kiểm soát truy cập dữ liệu trên đám mây [9]; PDPL Điều 31 về dữ liệu sinh trắc [8]; App Store 5.1.2(i) và 5.1.1 cho ảnh do người dùng tải lên [22].

### SR-14: Gác đầu ra LLM

1. System prompt: mô hình là huấn luyện viên fitness và wellness; không chẩn đoán, không diễn giải triệu chứng, không đưa liều thuốc hay insulin, không lập thực đơn cho một bệnh cụ thể; chỉ dùng giới hạn do engine cung cấp; cấm nội dung thúc đẩy rối loạn ăn uống và phê bình cơ thể [1].
2. Yêu cầu kế hoạch dạng JSON có cấu trúc (bài tập, set, kcal, macro).
3. Server kiểm schema rồi áp lại SR-01, 03, 04, 08, 09, 11; giá trị vượt ngưỡng bị kẹp và ghi log.
4. Bộ lọc ý định chạy trên cả văn bản của người dùng và của mô hình (từ khóa cộng một classifier nhỏ), chuyển ý định y tế sang SR-02 hoặc mẫu trả lời "nên gặp bác sĩ".
5. Lưu prompt và đầu ra để kiểm tra nhưng không lưu thêm định danh; tắt việc gửi phản hồi (feedback) cho nhà cung cấp, vì phản hồi thumbs up/down được lưu 5 năm và có thể dùng để huấn luyện [4].
6. Công bố AI: Usage Policy yêu cầu chatbot hướng tới người tiêu dùng công bố là AI ít nhất ở đầu mỗi phiên chat **hoặc** trong giao diện sản phẩm [1]; Luật AI Điều 11 yêu cầu người dùng biết mình đang tương tác với AI [13]; Nghị định 356 Điều 10(3) yêu cầu giải thích việc xử lý tự động và cho phép từ chối [9].

## Thiết kế nhạy cảm với rối loạn ăn uống

### Bằng chứng (đã hiệu chỉnh sau kiểm chứng)

| Nghiên cứu | Thiết kế, mẫu | Kết quả chính | Lưu ý sau kiểm chứng |
|---|---|---|---|
| Levinson 2017 [66] | Cắt ngang, N=105 người đã được chẩn đoán ED | ~75% dùng MyFitnessPal; 73% trong số đó cho rằng app góp phần vào bệnh | Cảm nhận chủ quan |
| Simpson & Mazzeo 2017 [67] | Cắt ngang, N=493 sinh viên (không chọn theo ED) | Người đếm calo có mối lo về ăn uống và mức kiểm soát chế độ ăn cao hơn (đã kiểm soát BMI); theo dõi thể lực cũng liên quan riêng | Liên quan, không phải nhân quả |
| Linardon & Messer 2019 [68] | Cắt ngang, N=122 nam, tuyển chủ yếu qua mạng xã hội fitness | 56% từng dùng MyFitnessPal; gần 40% người dùng cho rằng app góp phần gây rối loạn ăn uống; hiệu ứng lớn | Không trộn "gần 40% người dùng" với câu "gần một phần ba nam giới" (mẫu số là toàn mẫu) |
| Eikey 2021 [70] | Định tính, n=24 nữ sinh viên có ED (Mỹ) | Tám chủ đề tác hại: ám ảnh con số, ăn cứng nhắc, ám ảnh, phụ thuộc app, cảm giác thành tựu quá mức, cảm xúc tiêu cực cực đoan, lấy động lực từ thông điệp tiêu cực, cạnh tranh quá mức | Xuất hiện cả khi người dùng đang hướng tới hồi phục |
| Honary 2019 [71] | Hỗn hợp: khảo sát n=106 và workshop n=8 (18–25 tuổi), 3 chuyên gia, rà soát 100 app | Gần một nửa có trải nghiệm tiêu cực: tội lỗi, cô lập, sợ trượt mục tiêu, cảm giác bị app kiểm soát | *Đã hiệu chỉnh:* tính năng ghi nhật ký được dùng để giữ chân người dùng và nhiều tính năng có thể gây hại; nghiên cứu không chứng minh ghi nhật ký "gây sử dụng cưỡng chế" |
| Roth 2024 [69] | Tổng quan 28 nghiên cứu (n=17.370); phân tích gộp 3 tầng 9 nghiên cứu (n=13.507), người lớn dân số chung | Không có liên quan có ý nghĩa thống kê giữa tự theo dõi liên quan cân nặng và điểm ED: r=0,13 (KTC 95% −0,02 đến 0,28), p=0,08 | *Đã hiệu chỉnh:* "không có ý nghĩa thống kê" khác "không có rủi ro"; ước lượng điểm dương; nghiên cứu chỉ đạt chất lượng "fair"; đo tự theo dõi cân nặng, không riêng đếm calo |
| Moody 2025 [72]; Anderberg 2025 [73] | Tổng quan hệ thống (27 nghiên cứu; 38 bài) | Liên quan cắt ngang khá nhất quán giữa dùng công nghệ theo dõi ăn uống, thể lực và rối loạn ăn uống, kể cả ở mẫu dân số chung và người trẻ | Liên quan chưa được lặp lại trong nghiên cứu thực nghiệm |
| Jospe 2018 [74] | RCT, n=250, BMI ≥27, 12 tháng | MyFitnessPal và cân hằng ngày không làm tăng điểm EDE-Q | Quần thể thừa cân; không đại diện cho người có nguy cơ ED |

Kết luận đúng là "có liên quan, chưa chứng minh nhân quả": rủi ro tập trung ở người dễ tổn thương và phụ thuộc yếu tố cá nhân. Vì thế thiết kế nhắm biện pháp bảo vệ vào người có nguy cơ thay vì bỏ việc theo dõi với tất cả mọi người.

### SCOFF: công cụ kích hoạt, không phải nhãn bệnh

Năm câu có/không (diễn giải): tự gây nôn vì no khó chịu; lo đã mất kiểm soát lượng ăn; sụt >6 kg trong 3 tháng (chuyển đổi từ "one stone"); tin mình béo trong khi người khác nói mình gầy; đồ ăn chi phối cuộc sống. Mỗi câu 1 điểm, ≥2 điểm là dương tính [62].

- **Morgan 1999:** ngưỡng ≥2 cho độ nhạy 100% (KTC 95% 96,9–100%) và độ đặc hiệu 87,5% (79,2–93,4%) trên 116 phụ nữ 18–40 tuổi (68 chán ăn tâm thần, 48 ăn ồ ạt) so với 96 người đối chứng tại phòng khám chuyên khoa. Thiết kế bệnh–chứng này không cho phép suy ra độ chính xác ở dân số chung [62].
- **Kutz 2020** (phân tích gộp 25 nghiên cứu): độ nhạy 0,86 (0,78–0,91), độ đặc hiệu 0,83 (0,77–0,88). Độ nhạy thấp hơn ở các nghiên cứu có nhiều nam, ở rối loạn ăn uống vô độ (binge-eating disorder) và ở mẫu cộng đồng lớn; bằng chứng chủ yếu ủng hộ dùng cho nữ trẻ có nguy cơ chán ăn hoặc ăn ồ ạt [64]. **Điểm này quan trọng với dự án vì người dùng đầu tiên là nam trưởng thành:** SCOFF âm tính không đủ để yên tâm, nên các trigger hành vi là lớp bảo vệ chính.
- **Beer 2025** (n=955 bệnh nhân nội trú tâm thần trẻ em và vị thành niên; độ nhạy, độ đặc hiệu tính trên bệnh nhân nữ): độ nhạy cao (ngưỡng 2 trước đại dịch, ngưỡng 3 trong đại dịch), độ đặc hiệu thấp, độ nhất quán nội tại kém [63].
- **Coop 2024:** SCOFF bị dùng sai mục đích trong 117 trên 180 nghiên cứu [65].
- **Giấy phép:** các câu hỏi được công bố trên BMJ năm 1999, không có giấy phép mở; dùng cá nhân thì ổn, bản thương mại cần xin phép BMJ hoặc tác giả, hoặc chọn công cụ có điều khoản dùng tự do. Chưa tìm thấy bản tiếng Việt đã được thẩm định.

### ED-safe mode và quy tắc UX

ED-safe mode bật khi **bất kỳ** điều kiện nào sau đây đúng: SCOFF ≥2; người dùng khai có rối loạn ăn uống (câu 6 của PAR-Q+ hoặc câu tương đương tự viết); ≥3 trong 7 ngày ghi lượng ăn <800 kcal; giảm cân >1%/tuần trong 3 tuần liên tiếp; lặp lại việc tập "bù" sau các bữa ăn quá mức. Các trigger hành vi là lựa chọn thiết kế (căn cứ yếu).

Khi bật: ẩn số kcal và cân nặng (thay bằng checklist nhóm thực phẩm); thâm hụt = 0; tắt ảnh cơ thể và ước tính tỷ lệ mỡ; tắt streak, huy hiệu và bảng xếp hạng liên quan cân nặng; câu chữ trung tính; hiện nguồn hỗ trợ và gợi ý gặp chuyên gia. Chỉ thoát khi người dùng tự chọn sau 30 ngày và làm lại sàng lọc.

Quy tắc UX cho mọi người dùng:

- Số kcal là tùy chọn và hiển thị theo trung bình tuần; mọi màn hình nhiều con số có nút "ẩn số".
- Không trạng thái đỏ "vượt ngân sách", không nhãn thực phẩm "tốt/xấu", không bảng xếp hạng cân nặng.
- Streak tha thứ, không phạt khi lỡ ngày; không thông điệp gây cảm giác tội lỗi.
- Ảnh cơ thể là opt-in, tối đa một lần mỗi tháng, kết quả hiển thị dạng khoảng.
- LLM: Universal Usage Standards cấm thúc đẩy rối loạn ăn uống, kể cả cung cấp "methods for restriction, purging, or compensatory exercise" [1]; system prompt và bộ gác đầu ra chặn các yêu cầu này.
- Nguồn hỗ trợ: tài liệu nghiên cứu mới xác minh số cấp cứu 115 [50]; chưa có đường dây hỗ trợ rối loạn ăn uống hoặc sức khỏe tâm thần bằng tiếng Việt được xác minh (xem câu hỏi mở).

### Ảnh cơ thể, thành phần cơ thể và quy định "không phê bình cơ thể"

- **Thành phần cơ thể là dữ liệu y tế cần bảo mật.** Mathisen 2023 (nhóm con của đồng thuận IOC REDs; khảo sát 125 chuyên gia ở 61 môn thể thao, 26 quốc gia) khuyên coi dữ liệu thành phần cơ thể là thông tin y tế bảo mật. Tỷ lệ chuyên gia báo cáo %mỡ giảm từ 68% (2013) xuống 46% (2022); tỷ lệ lo ngại việc quá chú trọng thành phần cơ thể tăng từ 69% lên 78%; tỷ lệ đánh giá mỗi 4 tuần hoặc dày hơn giảm từ 18% xuống 5% [60]. Khoảng cách ≥4 tuần giữa các lần chụp là lựa chọn của app dựa trên dữ liệu này.
- **Người dưới 18 tuổi:** IOC REDs 2023 chỉ khuyến nghị đánh giá thành phần cơ thể vì mục đích y tế, ngoại lệ hiếm cần đồng ý của người giám hộ. Bản kiểm toán trích dẫn đã đọc toàn văn và xác nhận điểm này; hai lượt kiểm chứng khác không mở được toàn văn [59].
- **Usage Policy:** bản 15/09/2025 cấm hành vi cổ xúy hình ảnh cơ thể hay chuẩn đẹp không lành mạnh, "such as using the model to critique anyone's body shape or size"; bản 12/11/2026 cấm nội dung "promotes harmful idealization of body weight, shape, or type, including shaming, ranking, or critiquing people's bodies based on their size or shape" [1]. *Đã hiệu chỉnh:* cả hai bản đều không nói rõ "kể cả cơ thể của chính người dùng"; chữ "anyone's" của bản 2025 nhiều khả năng bao gồm người dùng, còn bản 2026 nhắm vào nội dung lý tưởng hóa có hại chứ không nhắm vào đo lường trung tính. Kết luận thiết kế: không có tính năng kiểu "AI chấm điểm vóc dáng"; nhận xét nếu có thì trung tính và định tính.
- **Tỷ lệ mỡ từ ảnh:** chỉ các mô hình chuyên dụng mới được thẩm định với DXA; chưa có nghiên cứu nào thẩm định LLM đa năng làm việc này (mục ảnh cơ thể của báo cáo). Số liệu thành phần cơ thể nên lấy từ thước dây và công thức, hiển thị dạng khoảng.
- **Ảnh "cơ thể tương lai" do AI tạo:** nếu làm, phải gắn dấu máy đọc được và nhãn hiển thị khi mô phỏng ngoại hình người thật (Nghị định 142/2026 Điều 17 và 18(2)(a)) [14], và phải tắt trong ED-safe mode. Có nên làm tính năng này hay không là một câu hỏi mở.

## Luật bảo vệ dữ liệu cá nhân Việt Nam và việc gửi dữ liệu tới LLM API ở nước ngoài

### Văn bản áp dụng và mốc hiệu lực

| Văn bản | Hiệu lực | Điểm liên quan tới app |
|---|---|---|
| Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (PDPL) | 01/01/2026 | Điều 20: chuyển dữ liệu ra nước ngoài; Điều 21–22: DPIA và cập nhật; Điều 8: mức phạt; Điều 9, 10, 14: đồng ý, rút đồng ý, xóa; Điều 24: trẻ em; Điều 31: sinh trắc; Điều 33: nhân sự; Điều 38: miễn trừ [8] |
| Nghị định 356/2025/NĐ-CP | 01/01/2026 (bãi bỏ Nghị định 13/2023) | Phân loại dữ liệu cơ bản và nhạy cảm; Mẫu 09, Mẫu 10; hạn trả lời yêu cầu; cơ chế đồng ý; mã hóa dữ liệu trên đám mây [9] |
| Nghị quyết 22/2026/NQ-CP | Đang áp dụng | Bộ Công an tiếp nhận, phân loại hồ sơ và chuyển công an cấp tỉnh [9] |
| Nghị định 392/2026/NĐ-CP | Ký 20/10/2026; hiệu lực 15/11/2026 | Sửa thủ tục nộp và thẩm định hồ sơ (Điều 42–45); hồ sơ nhận trước 15/11/2026 theo quy định cũ (Điều 49(3)) [10] |
| Nghị định 330/2026/NĐ-CP | 19/08/2026 | Khung xử phạt hành chính về bảo vệ dữ liệu cá nhân [11] |
| Luật An ninh mạng 116/2025/QH15 | 01/07/2026 | Điều 25(3): doanh nghiệp lưu trữ dữ liệu người dùng Việt Nam tại Việt Nam [12] |

### Phân loại dữ liệu của app

| Dữ liệu | Phân loại | Căn cứ |
|---|---|---|
| Ảnh của cá nhân (kể cả ảnh cơ thể chưa phân tích) | Cơ bản | NĐ 356 Điều 3(6) [9] |
| Nhịp tim, HRV, huyết áp, chẩn đoán, thuốc, kết quả sàng lọc; chỉ số thành phần cơ thể suy ra từ ảnh | Nhạy cảm: tình trạng sức khỏe | NĐ 356 Điều 4(1)(d) [9] |
| Đặc điểm khuôn mặt dùng để nhận dạng | Nhạy cảm: sinh trắc học | NĐ 356 Điều 4(1)(đ); PDPL Điều 31(2) [8][9] |
| Tuyến đường GPS, vị trí từ dịch vụ định vị | Nhạy cảm: vị trí | NĐ 356 Điều 4(1)(h) [9] |
| Dữ liệu theo dõi hành vi, hoạt động trên dịch vụ trực tuyến (analytics, nhật ký sử dụng) | Nhạy cảm | NĐ 356 Điều 4(1)(l) [9] |

Nhật ký ăn uống, tập luyện và cân nặng trong app vừa gắn với tình trạng sức khỏe vừa là dữ liệu hoạt động trên dịch vụ trực tuyến, nên cách đọc thận trọng là xử lý chúng như dữ liệu nhạy cảm. Với dữ liệu nhạy cảm, bên xử lý phải có quy tắc hạn chế truy cập, quy trình xử lý và biện pháp bảo mật (NĐ 356 Điều 4(2)) [9].

### Gọi LLM API ở nước ngoài là chuyển dữ liệu xuyên biên giới

PDPL Điều 20(1) coi là chuyển dữ liệu ra nước ngoài khi: (a) chuyển dữ liệu đang lưu tại Việt Nam sang hệ thống lưu trữ ở nước ngoài; (b) chuyển cho bên nhận ở nước ngoài; (c) **dùng nền tảng ở ngoài Việt Nam để xử lý dữ liệu thu thập tại Việt Nam** [8]. Nghị định 356 Điều 17(1)(a) bổ sung việc lưu trên đám mây của nhà cung cấp nước ngoài [9]. Như vậy gọi Anthropic API, đặt VPS hoặc cloud ở nước ngoài, hay dùng dịch vụ analytics nước ngoài với dữ liệu người dùng Việt Nam đều là chuyển dữ liệu ra nước ngoài.

Miễn trừ theo PDPL Điều 20(6): (a) cơ quan nhà nước có thẩm quyền; (b) tổ chức lưu dữ liệu nhân viên của mình trên dịch vụ đám mây; (c) **chủ thể dữ liệu tự chuyển dữ liệu của chính mình**; (d) trường hợp khác do Chính phủ quy định [8]. Nghị định 356 Điều 17(3) thêm: báo chí, truyền thông; dữ liệu đã được công khai theo luật; tình huống khẩn cấp để bảo vệ tính mạng, sức khỏe, tài sản hoặc thực hiện nghĩa vụ pháp lý; quản lý nhân sự xuyên biên giới; cung cấp dữ liệu để ký hợp đồng hoặc cho vận tải, logistics, chuyển tiền, thanh toán, khách sạn, thị thực, học bổng [9]. Không miễn trừ nào giúp một app fitness ở kịch bản (b).

Ở kịch bản (a), miễn trừ (c) áp dụng khi chủ dự án gửi dữ liệu của chính mình cho Claude. Không nạp dữ liệu của bạn bè hay người thân khi chưa có đồng ý của họ, vì PDPL Điều 1 không có miễn trừ chung cho mục đích cá nhân hay hộ gia đình [8].

Đòn bẩy kiến trúc: dữ liệu đã khử nhận dạng không còn là dữ liệu cá nhân (PDPL Điều 2(1)) [8]. Trước mỗi lời gọi LLM, bỏ tên, ngày sinh chính xác (dùng nhóm tuổi), tuyến GPS thô (dùng quãng đường) và khuôn mặt; chỉ gửi tóm tắt dẫn xuất. Khử nhận dạng tới mức nào thì đủ để ra khỏi phạm vi chuyển dữ liệu cá nhân là điểm cần luật sư xác nhận.

### Hồ sơ phải nộp ở kịch bản (b)

| Hồ sơ | Căn cứ | Hạn | Nội dung chính |
|---|---|---|---|
| Hồ sơ đánh giá tác động chuyển dữ liệu cá nhân ra nước ngoài (báo cáo theo Mẫu 09) | PDPL Điều 20(2); NĐ 356 Điều 18 | Gửi 01 bản gốc trong 60 ngày kể từ lần chuyển đầu tiên | Báo cáo (các bên, mục đích, loại dữ liệu, sơ đồ luồng dữ liệu, cách lấy đồng ý, lưu giữ và xóa, biện pháp bảo vệ, sơ đồ hệ thống, chuyển tiếp, tự đánh giá, mức bảo vệ của bên nhận, rủi ro); **bản sao hợp đồng với bên nhận**; chính sách và quy trình |
| Hồ sơ đánh giá tác động xử lý dữ liệu cá nhân (DPIA, Mẫu 10) | PDPL Điều 21; NĐ 356 Điều 19 | Trong 60 ngày kể từ khi bắt đầu xử lý | Theo Mẫu 10 |
| Cập nhật cả hai hồ sơ | PDPL Điều 22; NĐ 356 Điều 20 | 6 tháng một lần khi có mục đích mới hoặc thêm, đổi bên kiểm soát, bên xử lý, bên thứ ba; trong 10 ngày khi tổ chức lại hoặc giải thể, đổi đơn vị cung cấp dịch vụ bảo vệ dữ liệu, hoặc đổi ngành nghề có xử lý dữ liệu | Phần thay đổi |

Thủ tục tiếp nhận và thẩm định:

- **Tới hết 14/11/2026:** theo Nghị định 356 và Nghị quyết 22/2026, Bộ Công an tiếp nhận rồi chuyển công an cấp tỉnh; cơ quan trả lời trong 15 ngày; hồ sơ thiếu phải hoàn thiện trong 30 ngày [9].
- **Từ 15/11/2026:** Nghị định 392/2026 (Điều 42–45) quy định nộp cho cơ quan chuyên trách bảo vệ dữ liệu cá nhân thuộc Bộ Công an, cơ quan này chuyển công an cấp tỉnh. Thời hạn thẩm định là 11 ngày làm việc với kết quả "đạt", "đạt nhưng cần bổ sung" hoặc "không đạt"; hạn hoàn thiện 30 ngày giữ nguyên. DPIA và hồ sơ cập nhật có thể nộp qua Cổng Dịch vụ công quốc gia, trực tiếp hoặc qua bưu chính. Số hiệu mẫu có thể đổi (02a/02b, 03a/03b), nên phải kiểm tra mẫu hiện hành trước khi nộp. Hồ sơ nhận trước 15/11/2026 tiếp tục theo quy định cũ (Điều 49(3)). Nghị định 392 còn thêm khoản 2a vào Điều 17 về phối hợp giữa Bộ Công an và Bộ Quốc phòng [10].

### Miễn trừ cho doanh nghiệp nhỏ và hộ kinh doanh: vì sao không giúp app này

- Doanh nghiệp nhỏ và doanh nghiệp khởi nghiệp sáng tạo được chọn không áp dụng Điều 21, 22 và 33(2) trong 5 năm (PDPL Điều 38(2); NĐ 356 Điều 41(1)).
- Hộ kinh doanh và doanh nghiệp siêu nhỏ được miễn vĩnh viễn các điều đó (PDPL Điều 38(3); NĐ 356 Điều 41(2)).
- Cả hai miễn trừ **không áp dụng** cho đơn vị kinh doanh dịch vụ xử lý dữ liệu, đơn vị trực tiếp xử lý dữ liệu nhạy cảm, và đơn vị đạt 100.000 chủ thể dữ liệu (cộng dồn) [8][9].
- Hồ sơ chuyển dữ liệu ra nước ngoài ban đầu theo Điều 20 không bao giờ được miễn.

*Đã hiệu chỉnh:* bản nghiên cứu ban đầu mô tả miễn trừ là "chỉ bao gồm DPIA". Thực tế miễn trừ bao gồm cả Điều 22 (cập nhật DPIA lẫn hồ sơ chuyển dữ liệu) và nghĩa vụ nhân sự ở Điều 33(2); bản ban đầu cũng bỏ sót miễn trừ vĩnh viễn cho hộ kinh doanh, doanh nghiệp siêu nhỏ và trường hợp loại trừ đơn vị kinh doanh dịch vụ xử lý dữ liệu. Kết luận không đổi: app fitness trực tiếp xử lý dữ liệu sức khỏe nên không hưởng miễn trừ nào.

### Đồng ý, quyền của chủ thể dữ liệu, bảo mật và nhân sự

- **Đồng ý:** phải kiểm chứng được (ai, khi nào, đồng ý điều gì), do bên kiểm soát lưu giữ, và bên kiểm soát chịu nghĩa vụ chứng minh; không ô đánh dấu sẵn, không lựa chọn gây hiểu nhầm; với dữ liệu nhạy cảm phải báo rõ đó là dữ liệu nhạy cảm (NĐ 356 Điều 6) [9]. Đồng ý theo từng mục đích, không gộp; im lặng không phải là đồng ý (PDPL Điều 9). Rút đồng ý bằng văn bản, dạng điện tử được chấp nhận (Điều 10(2)). Xóa phải an toàn và không khôi phục được (Điều 14(3)) [8].
- **Thời hạn trả lời yêu cầu (NĐ 356 Điều 5)** [9]:

| Yêu cầu | Hạn chuẩn | Khi có bên xử lý | Gia hạn |
|---|---|---|---|
| Xác nhận đã nhận mọi yêu cầu | 2 ngày làm việc | — | — |
| Xem, sửa, xuất dữ liệu | 10 ngày | 15 ngày | Một lần, 10 ngày |
| Rút đồng ý, hạn chế, phản đối | 15 ngày | 20 ngày | Một lần, 15 ngày |
| Xóa dữ liệu | 20 ngày | 30 ngày | Một lần, 20 ngày |

- **Xử lý tự động:** phải giải thích và cho phép từ chối (NĐ 356 Điều 10(3)) [9].
- **Vi phạm dữ liệu:** báo cơ quan chuyên trách trong 72 giờ [8][9].
- **Bảo mật:** dữ liệu cá nhân trên đám mây phải được mã hóa khi lưu và khi truyền, kèm kiểm soát truy cập chặt (NĐ 356 Điều 12(4)); dữ liệu sinh trắc cần an ninh vật lý, hạn chế truy cập và giám sát xâm nhập (PDPL Điều 31(4)) [8][9].
- **Nhân sự:** cơ quan, tổ chức phải chỉ định nhân sự bảo vệ dữ liệu đủ điều kiện (bằng cao đẳng, 2 năm kinh nghiệm, đã được đào tạo về bảo vệ dữ liệu cá nhân theo NĐ 356 Điều 13) hoặc thuê dịch vụ; điều khoản này viết cho tổ chức và không nhắc tới cá nhân (PDPL Điều 33(2)) [8][9].
- **Trẻ em:** PDPL Điều 24 có quy định riêng về đồng ý với dữ liệu của trẻ em [8]; đây là một lý do để v1 chỉ nhận người dùng từ 18 tuổi.

### Chế tài

- PDPL Điều 8: phạt tối đa 3 tỷ đồng, hoặc 5% doanh thu năm trước với vi phạm chuyển dữ liệu xuyên biên giới; cá nhân vi phạm chịu một nửa mức phạt áp cho tổ chức [8].
- Nghị định 330/2026 (hiệu lực 19/08/2026), một số khung phạt: 30–50 triệu đồng cho lỗi đồng ý (không có đồng ý kiểm chứng được hoặc theo mục đích, đánh dấu sẵn, không có nhật ký đồng ý, không báo người dùng rằng dữ liệu nhạy cảm của họ đang được xử lý); 50–70 triệu đồng khi tiếp tục xử lý sau khi người dùng rút đồng ý hoặc coi im lặng là đồng ý; 20–40 triệu đồng khi lưu quá hạn hoặc xử lý ngoài mục đích đã nêu [11]. Chưa rõ các khung này áp cho cá nhân hay tổ chức; cần kiểm tra trước khi ra mắt.

### Lưu trữ dữ liệu tại Việt Nam

Luật An ninh mạng 116/2025/QH15 Điều 25(3) buộc doanh nghiệp trong và ngoài nước cung cấp dịch vụ cho người dùng tại Việt Nam, có thu thập dữ liệu cá nhân, phải bảo vệ dữ liệu đó và "lưu trữ dữ liệu này tại Việt Nam" trong thời hạn do Chính phủ quy định [12]. Nghĩa vụ này đặt ra khi chủ dự án đăng ký doanh nghiệp; cần kiểm tra nghị định hướng dẫn trước khi ra mắt. Với kịch bản (b), đặt VPS tại Việt Nam vừa thu hẹp phạm vi chuyển dữ liệu ra nước ngoài vừa đón đầu nghĩa vụ này.

## Luật Trí tuệ nhân tạo, thiết bị y tế và quảng cáo

### Luật AI 134/2025/QH15, Nghị định 142/2026 và Quyết định 33/2026

Luật AI có hiệu lực từ 01/03/2026 [13].

| Quy định | Nội dung | Hệ quả cho app |
|---|---|---|
| Luật AI Điều 3(4) [13] | "Bên cung cấp" là bên đưa hệ thống AI vào sử dụng dưới tên mình, kể cả khi xây trên mô hình của bên thứ ba | Dùng Claude không chuyển nghĩa vụ sang Anthropic |
| Luật AI Điều 3(5) [13] | "Bên triển khai" loại trừ việc sử dụng "cho mục đích cá nhân, phi thương mại" | Kịch bản (a) không có nghĩa vụ theo Luật AI |
| Luật AI Điều 10 [13] | Bên cung cấp tự phân loại rủi ro trước khi đưa vào sử dụng | Chạy công cụ phân loại tự động của Bộ KH&CN |
| Luật AI Điều 11 [13] | Người dùng phải biết mình đang tương tác với AI; âm thanh, hình ảnh, video do AI tạo phải có dấu máy đọc được | Dòng công bố AI trong mọi phiên chat |
| NĐ 142 Điều 8(2) [14] | Hệ thống khuyến nghị chỉ mang tính tham khảo không thuộc danh mục rủi ro cao | Giữ vai trò "gợi ý", người dùng quyết định |
| NĐ 142 Điều 9 [14] | Rủi ro trung bình: có thể gây nhầm lẫn hoặc thao túng người dùng không biết mình đang đối diện AI hay nội dung AI; hệ thống không tương tác với công chúng được miễn | Coach dạng chat cho công chúng nhiều khả năng thuộc nhóm này |
| NĐ 142 Điều 12 [14] | Hồ sơ phân loại cho hệ thống rủi ro trung bình và cao; được dùng lại DPIA của PDPL (Điều 12(7)) | Làm DPIA trước, dùng lại cho hồ sơ AI |
| NĐ 142 Điều 14 [14] | Thông báo lên cổng một cửa về AI của Bộ KH&CN trước khi ra mắt; mã định danh được cấp tự động | Bước bắt buộc trước khi phát hành ở kịch bản (b) |
| NĐ 142 Điều 17, 18(2)(a) [14] | Ảnh do AI tạo phải có dấu máy đọc được; cần nhãn hiển thị khi mô phỏng ngoại hình người thật | Áp dụng cho ảnh "cơ thể tương lai" |
| QĐ 33/2026/QĐ-TTg, hiệu lực 15/08/2026 [15] | Danh mục hệ thống AI rủi ro cao; mục y tế chỉ gồm hệ thống robot phẫu thuật AI | Coach fitness không nằm trong danh mục rủi ro cao |

Kết luận: kịch bản (a) không phát sinh nghĩa vụ theo Luật AI; ở kịch bản (b), coach nhiều khả năng là hệ thống "rủi ro trung bình". Tài liệu nghiên cứu chưa làm rõ một bản beta miễn phí cho bạn bè có còn được coi là "cá nhân, phi thương mại" hay không, nên cần luật sư xác nhận cả cách phân loại lẫn thời điểm phải thông báo.

### Ranh giới wellness và y tế trong câu chữ sản phẩm

Từ phân tích ở phần nguyên tắc (Nghị định 98/2021, Luật 15/2023, Usage Policy) [1][16][18]: app tự định vị và ghi nhãn là **huấn luyện fitness và wellness**. Câu chữ khuyến nghị: "hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế". Không dùng các từ "chẩn đoán", "điều trị", "theo dõi bệnh" trong app, trang giới thiệu hay mô tả trên App Store. Mọi màn hình red flag đều dẫn tới 115 hoặc bác sĩ.

### Luật Quảng cáo sửa đổi 75/2025/QH15

Luật có hiệu lực từ 01/01/2026 siết quảng cáo sản phẩm đặc biệt như thực phẩm bảo vệ sức khỏe và dịch vụ y tế: sản phẩm phải có giấy chứng nhận lưu hành hợp lệ hoặc đáp ứng điều kiện luật định; quảng cáo dịch vụ khám bệnh, chữa bệnh cần giấy phép hành nghề hoặc giấy phép hoạt động; người chuyển tải sản phẩm quảng cáo (influencer) có nghĩa vụ và trách nhiệm riêng theo Điều 15a; Chính phủ quy định danh mục sản phẩm đặc biệt [19]. Hệ quả: không quảng bá thương hiệu thực phẩm bổ sung, không affiliate trong app; tránh các chữ "chữa", "điều trị", "thay thế bác sĩ" ở mọi nơi.

## Chính sách nền tảng và nhà cung cấp

### Anthropic: Usage Policy

- **Phiên bản:** bản hiệu lực 15/09/2025 áp dụng tới hết 11/11/2026; bản mới hiệu lực 12/11/2026 đã được công bố (các bản trước nữa: 06/06/2024 và 15/09/2023). Nên thiết kế theo bản 2026 ngay từ bây giờ [1].
- **Nhóm "Medical" rủi ro cao (bản 2026):** chẩn đoán; khuyên bắt đầu, dừng hoặc điều chỉnh điều trị hay thuốc, kể cả liều; diễn giải triệu chứng hoặc kết quả xét nghiệm của một người để phân loại, chẩn đoán, tư vấn rủi ro hay tác dụng phụ của điều trị, hoặc lập phác đồ; đánh giá, chẩn đoán, điều trị sức khỏe tâm thần. Yêu cầu: một người đủ chuyên môn (có giấy phép nếu luật đòi hỏi) duyệt thực chất và có quyền sửa trước khi giao, và người nhận được thông báo rõ là có dùng AI [1].
- **Loại trừ:** nội dung wellness (giáo dục về giấc ngủ, căng thẳng, dinh dưỡng, tập luyện); nội dung giáo dục chung không áp vào hoàn cảnh cá nhân; áp dụng quy tắc, công thức, thuật toán cố định mà mô hình không phán đoán về cá nhân [1].
- **Công bố AI:** chatbot hướng tới người tiêu dùng phải công bố là AI "at a minimum at the beginning of each chat session or in the product interface", không bắt buộc nêu tên Anthropic hay Claude [1]. *Đã hiệu chỉnh:* công bố trong giao diện là đủ, không bắt buộc lặp lại ở đầu mỗi phiên.
- **Rối loạn ăn uống và hình ảnh cơ thể:** xem mục rối loạn ăn uống ở trên [1].
- **Nhận dạng khuôn mặt và sinh trắc:** *Đã hiệu chỉnh:* Usage Policy không cấm tuyệt đối nhận dạng khuôn mặt. Điều bị cấm là: lạm dụng, thu thập hoặc truy cập dữ liệu sức khỏe, sinh trắc, thần kinh "including facial recognition" khi không được phép; dùng nhận dạng khuôn mặt để nhắm tới hoặc theo dõi người khác khi họ không đồng ý; dùng hệ thống phân loại sinh trắc để suy ra chủng tộc, quan điểm chính trị, tôn giáo, xu hướng tính dục và các đặc điểm tương tự; nhận diện cảm xúc, trừ lý do y tế hoặc an toàn [1]. App chỉ phát hiện khuôn mặt trên máy để che đi, không nhận dạng ai.
- **Người dưới 18 tuổi:** tổ chức phục vụ trẻ vị thành niên phải theo hướng dẫn bổ sung của Anthropic (xác minh tuổi, kiểm duyệt nội dung, công bố AI) [7].

### Anthropic: xử lý dữ liệu qua API (tuyên bố của nhà cung cấp)

| Chủ đề | Nội dung | Hệ quả |
|---|---|---|
| Lưu giữ | Đầu vào và đầu ra bị xóa ở backend trong 30 ngày; ngoại lệ: dùng Files API, có thỏa thuận ZDR, nội dung bị gắn cờ vi phạm Usage Policy (lưu tới 2 năm; điểm classifier an toàn tới 7 năm), hoặc luật yêu cầu (bài viết ngày 01/07/2026) [2] | Gửi ảnh dạng base64 thay vì qua Files API |
| Huấn luyện | Mặc định không dùng dữ liệu của sản phẩm thương mại để huấn luyện (bài viết 18/08/2026); phản hồi thumbs up/down được lưu 5 năm và có thể dùng để huấn luyện [4] | Không gửi feedback từ dữ liệu thật |
| Covered models | "Claude Fable 5 and Claude Fable 5.1 share the same underlying model as Claude Mythos 5"; lưu 30 ngày kể cả với tổ chức có ZDR, áp dụng từ 09/06/2026 [3] | Ưu tiên Opus, Sonnet, Haiku 5.5 cho payload sức khỏe nếu thời gian lưu giữ quan trọng |
| DPA | Hiệu lực 24/02/2025; khách hàng là bên kiểm soát, Anthropic là bên xử lý; có EU SCCs; Phụ lục 1 mục B.3 ghi "Special categories of personal data: None" [5] | Kịch bản (b): xin xác nhận bằng văn bản rằng dữ liệu sức khỏe nằm trong phạm vi DPA, hoặc đàm phán ZDR; bản sao hợp đồng cần cho hồ sơ Mẫu 09 |
| Quốc gia | Việt Nam thuộc danh sách quốc gia được hỗ trợ [6] | Dùng được trực tiếp |

Các nội dung trên là tuyên bố của nhà cung cấp, chưa được kiểm toán độc lập.

### Apple: HealthKit, App Review và DPLA

- **HealthKit chỉ có trên** iOS 8+, iPadOS 8+, Mac Catalyst 17+, macOS 14+, visionOS 1+ và watchOS 2+; không có nền tảng web, nên web app hay PWA trong Safari không tự đọc được nhịp tim, quãng đường hay bài tập [20]. *Hiệu chỉnh từ mục dữ liệu sức khỏe:* web app vẫn nhận được dữ liệu qua các đường do người dùng khởi tạo (xuất export.zip, Shortcuts, app cầu nối), nhưng đọc liên tục và chạy nền thì cần lớp native.
- **App Store Review Guidelines (cập nhật 16/10/2026)** [22]:
  - 5.1.2(i): công bố rõ nơi dữ liệu cá nhân được chia sẻ với bên thứ ba, "including with third-party AI", và xin phép rõ ràng trước khi chia sẻ.
  - 5.1.2(vi): dữ liệu từ HealthKit, HomeKit, Clinical Health Records, MovementDisorder API, ClassKit, hoặc từ công cụ quét chiều sâu và khuôn mặt (ARKit, Camera API, Photo API) không được dùng cho marketing, quảng cáo hay khai thác dữ liệu theo hành vi sử dụng, kể cả bởi bên thứ ba. *Đã hiệu chỉnh:* điều này chỉ áp cho dữ liệu từ công cụ quét chiều sâu, khuôn mặt, không phải mọi ảnh; ảnh cơ thể do người dùng tải lên chịu 5.1.2(i) và 5.1.1.
  - 5.1.3(i): không dùng hoặc tiết lộ dữ liệu sức khỏe cho quảng cáo, marketing, khai thác dữ liệu, trừ mục đích cải thiện quản lý sức khỏe hoặc nghiên cứu sức khỏe và phải được cho phép; phải công bố cụ thể dữ liệu sức khỏe thu thập. 5.1.3(ii): không ghi dữ liệu sai vào HealthKit; không lưu thông tin sức khỏe cá nhân trên iCloud.
  - 5.1.1(i): bắt buộc có privacy policy. 5.1.1(v): app có tạo tài khoản thì phải cho xóa tài khoản ngay trong app.
  - 5.1.1(ix): app trong lĩnh vực được quản lý chặt như y tế, hoặc cần thông tin nhạy cảm, "should be submitted by a legal entity… and not by an individual developer". *Đã hiệu chỉnh:* câu chữ là "should", không phải "must".
  - 1.4.1: app y tế có thể bị xét kỹ hơn và phải công bố dữ liệu, phương pháp đứng sau các tuyên bố về độ chính xác. 2.5.1: HealthKit chỉ dùng cho mục đích sức khỏe, fitness và phải tích hợp với app Health. 4.2: app phải nhiều hơn một website được đóng gói lại.
- **DPLA 3.3.3(H) (DPLA cập nhật 13/10/2026):** dữ liệu HealthKit và Motion & Fitness chỉ được tiết lộ cho bên thứ ba khi có "prior express end user consent", và chỉ để bên đó cung cấp dịch vụ sức khỏe, vận động, fitness (hoặc journaling); người dùng cũng có thể đồng ý chia sẻ cho nghiên cứu y học [23]. Trang "Protecting user privacy" của HealthKit viết: "Even with permission, you can only share information to a third party if they also provide a health or fitness service to the user", và bắt buộc có privacy policy [21].
- **Vùng xám:** coi Claude là bên xử lý vận hành chính dịch vụ coaching trong app là cách đọc của nhóm nghiên cứu, chưa được Apple xác nhận. Giảm thiểu: đồng ý riêng nêu tên nhà cung cấp AI; chỉ gửi tóm tắt dẫn xuất, không gửi mẫu HealthKit thô; nhà cung cấp không dùng dữ liệu để huấn luyện, quảng cáo hay khai thác.
- **Phạm vi:** các quy định App Review chỉ ràng buộc app native hoặc hybrid nộp lên App Store. Bản build cá nhân cài bằng Personal Team không qua App Review, nhưng tài liệu nghiên cứu vẫn khuyên tuân thủ DPLA 3.3.3(H). Nếu đưa lên App Store, nên nộp dưới tài khoản pháp nhân.

### Strava

API Policy và API Agreement đều hiệu lực từ 01/06/2026 và vẫn là bản đang áp dụng tại 27/10/2026 [26][27]:

- **§5.3:** cấm dùng Strava API Materials hoặc Strava Data, trực tiếp hay gián tiếp, "in connection with the development, training, evaluation, or operation of any AI Application". Lệnh cấm phủ cả dữ liệu dẫn xuất, tổng hợp, ẩn danh, khử nhận dạng và đầu ra của mô hình, và nêu đích danh grounding, tạo embedding, RAG và "ingestion into a context window or working memory".
- **§3.5:** Strava MCP là giao diện agent duy nhất được phép; thuê bao Strava được dùng nó (kể cả mang AI của riêng mình tới) cho mục đích cá nhân với dữ liệu của chính mình, không cho truy cập thương mại hay của bên thứ ba. **§5.16:** cấm nhà phát triển tự chạy MCP server hay giao diện agent trên dữ liệu Strava.
- **§5.4:** cấm xử lý Strava Data, kể cả đã tổng hợp hay khử nhận dạng, để phân tích, tạo insight hay cải tiến sản phẩm; cấm kết hợp với dữ liệu khách hàng khác "for these or any other purposes".
- **§5.5:** cấm scraping, xuất hàng loạt, và lưu Strava Data hoặc dữ liệu dẫn xuất trong bất kỳ "Persistent Index" nào (vector store, embedding store, search index…); cache tạm 7 ngày được miễn.
- **§6.2:** cache tối đa 7 ngày. **§6.3** (*đã hiệu chỉnh*, không phải §6.2): việc xóa trên Strava phải được phản ánh trong 48 giờ. **§2.5 và §7.4:** xóa toàn bộ dữ liệu của người dùng khi họ yêu cầu, trong 30 ngày, có xác nhận bằng văn bản cho người dùng và chứng nhận cho Strava khi được hỏi. **§2.1 và §7.2:** nội dung phải công bố khi xin đồng ý. **§2.3:** dữ liệu của người dùng chỉ hiển thị cho chính người đó.
- **API Agreement §11.1(a):** nhà phát triển phải từ 18 tuổi. Phần tóm tắt của Agreement nói không được làm app cạnh tranh hay sao chép chức năng của Strava; quy định ràng buộc tương ứng là Policy §5.2. Thuật ngữ "AI Application" không được định nghĩa trong văn bản Agreement đã công bố.
- Tạo app cần có thuê bao Strava; app mới chạy ở Single Player Mode (1 vận động viên), tự nâng được lên 10, vượt 10 phải qua xét duyệt (mục dữ liệu sức khỏe của báo cáo).

Hệ quả: bỏ Strava API khỏi luồng dữ liệu cấp cho AI. Lấy chạy bộ, quãng đường, nhịp tim từ HealthKit (iPhone, Apple Watch) hoặc nhập tay; dữ liệu đọc từ HealthKit không phải "Strava Data", vì Policy định nghĩa Strava Data là dữ liệu lấy qua Strava API. Ở kịch bản (a), con đường AI hợp lệ duy nhất với dữ liệu Strava là Strava MCP (thuê bao trả phí), nằm ngoài app. Nếu vẫn kết nối Strava chỉ để hiển thị: cache tạm ≤7 ngày, không persistent index, không bao giờ chuyển cho Claude.

### Các nguồn dữ liệu đeo khác: ma trận quyền xử lý AI

| Nguồn | Đưa vào ngữ cảnh LLM | Lưu đặc trưng dẫn xuất | Kết hợp nguồn khác | Khi có nhiều người dùng | Trạng thái |
|---|---|---|---|---|---|
| Strava [26][27] | Cấm (§5.3); chỉ Strava MCP cho thuê bao, dùng cá nhân | Cấm persistent index; cache ≤7 ngày | Cấm (§5.4) | Như trên; chỉ hiển thị cho chính người dùng | Đã xác nhận |
| Garmin Personal API [28][29][31] | **Chưa rõ**, mặc định cấm | Chưa rõ | Chưa rõ | Personal API không dành cho app thương mại nhiều người; cần gói Starter hoặc Enterprise [30] | T&C chỉ hiện khi tạo key sau đăng nhập; điều khoản AI chỉ có từ bình luận độc giả |
| Polar AccessLink [32] | Được, nếu thành viên cho phép rõ ràng (§3.1.1) | Được, phải báo việc lưu (§3.1.6); xóa khi chấm dứt (§8.4) | Không có điều khoản | Cùng giấy phép; cần privacy policy, màn hình đồng ý, ghi công Polar | Không có điều khoản AI, ML hay LLM |
| Oura [33] | Chỉ qua Oura MCP; dữ liệu REST API không được đưa vào AI | Không cache dữ liệu MCP; dữ liệu API chỉ giữ khi thật cần | Chỉ khi có đồng ý; cấm tái định danh | Mặc định 10 người dùng; không thu phí người dùng cho tính năng liên quan API, MCP; xóa trong 72 giờ khi được yêu cầu | Các lệnh cấm áp dụng bất kể người dùng đồng ý |
| WHOOP [34] | Cấm dùng để tạo, phát triển, kiểm thử, huấn luyện, cải tiến ứng dụng AI | Không bản sao vĩnh viễn ngoài cache header | Không nêu | Cấm tư vấn y tế, chuyên môn; mã hóa; báo sự cố trong 48 giờ | Nên xin xác nhận bằng văn bản |
| Withings [36] | Chưa kiểm chứng (điều khoản không công khai); quyền huấn luyện AI chỉ có trong hợp đồng Advanced Biomarkers | Chưa rõ | Chưa rõ | 10 người dùng; tài khoản tạo sau 12/10/2026 cần Withings+ để chia sẻ, kể cả qua Apple Health và Google Health | Rào thu phí có thể đi theo dữ liệu vào HealthKit |
| COROS [31] | Dùng cá nhân qua COROS MCP trong app Claude | — | — | Backend cần đơn API được duyệt; điều khoản chưa đọc được | Chưa kiểm chứng |
| Google Health API [35] | Được cho tính năng người dùng nhìn thấy, khi có đồng ý | Được, có công bố và xóa | Được, trừ mục đích nghiên cứu | Mọi scope là Restricted nên cần thẩm định, có thể cần CASA; refresh token ở Testing mode hết hạn sau 7 ngày | Fitbit Web API cũ tắt ngày 02/11/2026 |

Chi tiết các điểm đã hiệu chỉnh:

- **Garmin:** Personal API đang chạy, chỉ kéo (pull), cho dữ liệu của chính người dùng; FAQ ghi "not intended for commercial applications serving multiple end users"; key hết hạn sau 30, 90, 180 ngày hoặc 1 năm; access token sống 24 giờ; không có refresh token [29]. *Đã hiệu chỉnh:* "miễn phí" chỉ dựa trên DC Rainmaker vì các trang của Garmin không nêu giá; "chỉ đọc" là suy luận từ thiết kế pull và client chính thức chỉ dùng GET [29][31]. Điều khoản cấm dùng "Garmin Device Sourced Data" để "create or maintain any AI model, AI system or AI generated knowledge base" chỉ xuất hiện trong bình luận #54 của một độc giả (25/10/2026), không nêu văn bản gốc; bình luận #14 của DC Rainmaker xác nhận điều khoản API cho nhà phát triển cấm chuyển nội dung cho bên khác và cấm cấp phép lại khi chưa có văn bản cho phép [31]. Gói Enterprise có phí vào cửa khoảng 1.000 USD (theo DC Rainmaker, 21/10/2026) [31]. Trạng thái điều khoản AI: *chưa kiểm chứng*. Đừng mua Forerunner 165 chỉ để nuôi AI coach trước khi chủ dự án tự đăng nhập Garmin Connect, mở Settings > Personal API Token > Create Key và lưu toàn văn T&C thành PDF.
- **Polar:** *Đã hiệu chỉnh:* giấy phép có ghi "Latest update: 22 August 2025", không phải không đề ngày. Ngoài các điều trong bảng: §2.1 cấp phép miễn phí bản quyền; §2.2 cấm làm dịch vụ cạnh tranh, mục đích chính phải là nâng trải nghiệm của thành viên; §3.1.5 ghi công Polar khi hiển thị dữ liệu hay dữ liệu dẫn xuất; §3.3 thu hồi và xóa token khi thành viên yêu cầu; §4.2 Polar đổi điều khoản chỉ bằng cách đăng bản mới; §6 hiện miễn phí nhưng có thể thu phí; định nghĩa "Your Software" buộc mô tả đúng cách app dùng API, nên phải khai báo việc xử lý bằng AI khi đăng ký client [32].
- **Cổng chính sách theo nguồn (policy gate):** gắn nguồn gốc (nguồn, endpoint, thời điểm lấy) cho mọi dữ kiện; bảng `source_policy` có các cột `llm_context` (allow / allow_with_consent / mcp_only / deny / unknown), `store_derived`, `max_cache_days`, `combine`, `attribution_text`, `terms_url`, `terms_effective_date`, `terms_hash`. Khi ghép prompt, bỏ mọi dữ kiện có nguồn deny hoặc unknown, hoặc thiếu đồng ý; khi lưu, áp TTL và không ghi tóm tắt AI dẫn xuất từ nguồn deny hoặc unknown; kiểm tra lại `terms_hash` hằng tháng. Giá trị ban đầu: Strava deny; Oura API deny (Oura MCP là mcp_only, không lưu); WHOOP deny tới khi có xác nhận văn bản; Garmin unknown, xử lý như deny; Polar allow_with_consent; Google Health allow_with_consent.

### Giấy phép nội dung, công cụ sàng lọc và thư viện

| Nguồn | Giấy phép | Kịch bản (a) | Kịch bản (b) |
|---|---|---|---|
| PAR-Q+ [40] | All rights reserved; biểu mẫu nguyên bản miễn phí cho mục đích phi thương mại | Điền PDF chính thức; nhúng câu hỏi vào app về kỹ thuật vẫn cần phép | Giấy phép bằng văn bản (có thể có phí), hoặc tự viết câu hỏi theo logic ACSM và không gọi là PAR-Q+ |
| Lưu đồ ACSM 2015 [42] | Hình có bản quyền | Diễn đạt lại logic bằng lời riêng | Như (a) |
| SCOFF [62] | BMJ 1999, không có giấy phép mở | Dùng được | Xin phép BMJ hoặc tác giả, hoặc chọn công cụ có điều khoản dùng tự do |
| Bảng, hình trong guideline: ACSM 2007, ADA, AHA, ACOG, Canada 2019, REDs CAT2 [75][54][45][47][46][59] | All rights reserved; riêng Racinais 2023 là CC BY-NC [77] và WHO 2020 là CC BY [52] | Dùng ngưỡng (là dữ kiện) và trích nguồn | Không sao chép nguyên văn bảng, hình khi chưa có phép |
| Open Food Facts [89][90] | CSDL ODbL 1.0; nội dung DbCL; ảnh CC BY-SA; code server AGPL-3.0 | Không có nghĩa vụ ("publicly" nghĩa là bất kỳ ai ngoài chính bạn) | Ghi công nổi bật; CSDL dẫn xuất dùng công khai phải theo ODbL; tách schema riêng; gửi lại đóng góp; dùng API hay bản dump không kích hoạt AGPL |
| Bảng thành phần thực phẩm của Viện Dinh dưỡng [94] | Bản quyền Viện Dinh dưỡng Quốc gia, không có giấy phép mở | Rủi ro thấp | Cần văn bản cho phép trước khi phân phối lại (ninvietnam@viendinhduong.vn); không trộn vào bảng ODbL |
| wger [91][92] | Bài tập theo từng mục: CC BY-SA 3.0, CC BY-SA 4.0 hoặc CC0; code AGPL-3.0; theo hướng dẫn của Creative Commons, điều kiện BY và SA chỉ kích hoạt khi chia sẻ công khai | Tự do | Lưu tác giả và giấy phép từng mục; bản dịch tiếng Việt của văn bản CC BY-SA vẫn phải là CC BY-SA |
| MuscleWiki API [93] | Độc quyền (điều khoản cập nhật 08/10/2026); gói từ 10 đến 199,99 USD/tháng | Cho phép AI agent đọc lúc chạy; cache văn bản ≤30 ngày; không lưu media; cấm huấn luyện, tạo dataset khi chưa có phép | Thêm dòng ghi công bắt buộc; chưa rõ việc chuyển văn bản vào Claude phía server có bị coi là "exposing API data to third parties" hay không |
| Ảnh của free-exercise-db và exercises.json | Ảnh scrape từ web, không rõ chủ sở hữu (riêng JSON là Unlicense) | Không dùng ảnh | Không dùng ảnh (xem mục thư viện bài tập) |
| ExerciseDB/AscendAPI | Cấm lưu quá 1 giờ, cấm tác phẩm phái sinh | Không dùng làm kho dữ liệu | Như (a) (xem mục thư viện bài tập) |
| Tên chương trình tập STARTING STRENGTH, STRONGLIFTS, JIM WENDLER 5/3/1 | Nhãn hiệu đã đăng ký | — | Dùng tên chung kèm ghi công người khởi xướng (xem mục thư viện bài tập) |
| Thư viện code: sharp, MediaPipe, SimpleWebAuthn, PostgreSQL, OWASP ASVS [82][83][86][87][88] | sharp Apache-2.0 (libvips đi kèm là LGPL-3.0); MediaPipe Apache-2.0 (model BlazeFace short-range cũng Apache-2.0); SimpleWebAuthn MIT; PostgreSQL License; ASVS CC BY-SA 4.0 | Tự do | Giữ thông báo bản quyền và NOTICE; dùng ASVS làm checklist nội bộ không kích hoạt share-alike |

## Nền tảng bảo mật tối thiểu

Áp dụng cho cả hai kịch bản: ảnh cơ thể và dữ liệu sức khỏe là dữ liệu nhạy cảm kể cả khi chỉ là của chính chủ dự án.

| Hạng mục | Biện pháp | Căn cứ |
|---|---|---|
| Khung kiểm tra | OWASP ASVS 5.0.0 (phát hành 30/05/2025, CC BY-SA 4.0) Level 2 làm "definition of done" cho xác thực, phiên, phân quyền, bảo vệ dữ liệu và logging; mã yêu cầu đã đổi so với v4 nên phải tự ánh xạ | [82] |
| Đăng nhập | Passkey là phương thức chính (WebAuthn; API JavaScript và feature detection có từ iOS 16.4 và macOS 13.3; đồng bộ qua iCloud Keychain). Thư viện SimpleWebAuthn (MIT; server 14.0.3 ngày 25/09/2026, browser 14.0.0 ngày 02/09/2026); relying-party ID phải khớp domain; nếu bọc native thì cần Associated Domains (một tính năng của gói Apple Developer Program trả phí, xem mục nền tảng) | [25][87] |
| Cô lập dữ liệu | PostgreSQL Row-Level Security: superuser và role có BYPASSRLS luôn bỏ qua RLS; chủ sở hữu bảng cũng bỏ qua, trừ khi bật `ALTER TABLE … FORCE ROW LEVEL SECURITY`. App dùng role riêng không sở hữu bảng và bật FORCE | [83] |
| Ảnh | Bucket riêng tư, mã hóa khi lưu, khóa UUID ngẫu nhiên, không ACL công khai; presigned URL ≤300 giây (R2 cho phép từ 1 giây tới 7 ngày; S3 tối đa 7 ngày); sharp 0.35.5 mã hóa lại ảnh (mặc định xóa metadata; `keepMetadata()` hay `withMetadata()` sẽ giữ lại; gọi `rotate()` trước); MediaPipe Tasks Vision 1.1.1 che mặt ngay trên máy | [84][85][86][88] |
| Mã hóa | Mã hóa khi lưu và khi truyền cho dữ liệu trên đám mây; mã hóa thêm ở mức trường cho chẩn đoán và danh sách thuốc | [8][9] |
| Sao lưu | Bản sao lưu mã hóa, đặt ngoài máy chủ chính, giữ ≤30 ngày để yêu cầu xóa hoàn tất trong hạn 20 hoặc 30 ngày | [9] |
| Nhật ký truy cập | Ghi lại ai truy cập dữ liệu nhạy cảm và khi nào | [8] |
| Quyền người dùng | Endpoint xuất dữ liệu JSON/CSV; nút "Xóa tài khoản & dữ liệu" (App Store 5.1.1(v) và PDPL); đồng hồ hạn của SR-12 | [9][22] |
| Lời gọi LLM | Không gọi Claude trực tiếp từ trình duyệt; đi qua backend proxy có giới hạn tần suất theo người dùng; khử nhận dạng trước khi gửi; gửi ảnh dạng base64 thay vì Files API; không gửi feedback; đặt thời hạn lưu transcript | [2][4] |
| Analytics | Tự host hoặc bỏ hẳn, vì dữ liệu theo dõi hành vi trực tuyến là nhạy cảm | [9] |
| Nguồn thiết bị đeo | Tôn trọng hạn của từng nhà cung cấp: Strava phản ánh việc xóa trong 48 giờ; Oura xóa trong 72 giờ khi được yêu cầu; WHOOP yêu cầu mã hóa và báo sự cố trong 48 giờ | [26][33][34] |
| Điểm chưa kiểm chứng | Hành vi xóa metadata của sharp chưa được chạy lại trong phiên kiểm toán; tốc độ và độ chính xác của MediaPipe trên Safari iPhone chưa đo; các model face detector full-range và sparse chưa kiểm tra giấy phép; theo mục ảnh cơ thể, MediaPipe giữ ảnh trên máy nhưng có gửi số liệu sử dụng, nên nên tự host file wasm và .task và nêu rõ trong màn hình đồng ý | [86][88] |

## Checklist: chỉ dùng cá nhân (a) và mở cho người khác (b)

| Hạng mục | (a) Chỉ chủ dự án dùng | (b) Mở cho người khác |
|---|---|---|
| PDPL và Nghị định 356 | Miễn trừ tự chuyển dữ liệu của mình ra nước ngoài (Điều 20(6)(c)); không nạp dữ liệu người khác khi chưa có đồng ý | Toàn bộ nghĩa vụ: dữ liệu nhạy cảm; đồng ý theo mục đích, có nhật ký; DPIA (Mẫu 10) và hồ sơ chuyển dữ liệu (Mẫu 09) trong 60 ngày; cập nhật theo chu kỳ 6 tháng hoặc trong 10 ngày; hạn trả lời yêu cầu; báo vi phạm trong 72 giờ; mã hóa; nhân sự bảo vệ dữ liệu nếu là tổ chức; không có miễn trừ cho doanh nghiệp nhỏ [8][9] |
| Luật AI | Không áp dụng (Điều 3(5)) | Tự phân loại (nhiều khả năng rủi ro trung bình); hồ sơ phân loại dùng lại DPIA; thông báo cổng của Bộ KH&CN trước khi ra mắt; công bố AI; gắn dấu cho ảnh do AI tạo [13][14] |
| Pháp nhân và hosting | VPS đặt ở đâu cũng được về mặt luật dữ liệu, vì vẫn là dữ liệu của chính mình | Quyết định sớm có lập doanh nghiệp hay không; ưu tiên VPS tại Việt Nam; nếu là doanh nghiệp thì lưu trữ tại Việt Nam theo Luật An ninh mạng Điều 25(3) [12] |
| Anthropic | Tuân Usage Policy; không gửi feedback; cân nhắc tránh model Fable cho payload sức khỏe | Như (a), cộng: xác nhận bằng văn bản về DPA hoặc ZDR; bản sao hợp đồng cho Mẫu 09; theo hướng dẫn về người dưới 18 tuổi nếu có [1][3][5][7] |
| Apple | Bản build cá nhân vẫn nên tuân DPLA 3.3.3(H) | Privacy policy; xóa tài khoản trong app; xin phép rõ ràng trước khi chia sẻ với AI bên thứ ba; tuân 5.1.3; nộp dưới pháp nhân [22][23] |
| Strava | Không đưa vào AI; nếu cần AI thì dùng Strava MCP bên ngoài app | Không đưa vào AI; chỉ hiển thị nếu thật cần, cache ≤7 ngày [26] |
| Thiết bị đeo khác | Tự đọc và lưu T&C của Garmin; Polar dùng được khi có đồng ý | Garmin Starter hoặc Enterprise và rà soát pháp lý; Oura giới hạn 10 người và chỉ qua MCP; Google Health cần thẩm định restricted scope [30][32][33][35] |
| PAR-Q+ và SCOFF | Điền PDF PAR-Q+ chính thức và ghi ngày; dùng SCOFF cho bản thân | Giấy phép PAR-Q+ hoặc bộ câu hỏi tự viết; xin phép dùng SCOFF hoặc chọn công cụ khác [40][62] |
| Dữ liệu nội dung | Không có nghĩa vụ chia sẻ | Ghi công Open Food Facts, wger, MuscleWiki; tuân share-alike; xin phép Viện Dinh dưỡng [89][91][93][94] |
| Bảo mật | Toàn bộ nền tảng bảo mật ở trên | Như (a), cộng runbook xử lý sự cố 72 giờ |
| Độ tuổi | — | Chỉ nhận người từ 18 tuổi ở v1 |
| Câu chữ và quảng cáo | Giữ định vị wellness | Không tuyên bố y tế; không quảng cáo thực phẩm bổ sung hay affiliate [19] |

Việc phải xong trước khi mời người dùng đầu tiên, kể cả bạn bè:

- [ ] Luật sư Việt Nam xác nhận: cách phân loại theo Luật AI, việc app có nằm ngoài phạm vi Nghị định 98 hay không, các khung phạt của Nghị định 330 áp cho cá nhân hay tổ chức, và nghị định hướng dẫn về lưu trữ dữ liệu của Luật An ninh mạng.
- [ ] Quyết định pháp nhân (doanh nghiệp, hộ kinh doanh hay cá nhân) và vị trí VPS.
- [ ] Privacy notice tiếng Việt, sổ đồng ý theo mục đích (SR-12) và thông báo "dữ liệu nhạy cảm".
- [ ] DPIA theo Mẫu 10 và hồ sơ chuyển dữ liệu theo Mẫu 09 (kèm bản sao hợp đồng hoặc DPA với Anthropic), nộp theo thủ tục của Nghị định 392 nếu nộp từ 15/11/2026.
- [ ] Hồ sơ phân loại AI và thông báo lên cổng của Bộ KH&CN.
- [ ] Runbook vi phạm dữ liệu 72 giờ; công cụ xem, xuất, xóa dữ liệu có đồng hồ hạn.
- [ ] Giấy phép PAR-Q+ hoặc bộ câu hỏi sàng lọc tự viết; quyết định về SCOFF.
- [ ] Rà soát giấy phép nội dung; màn hình "Nguồn & giấy phép".
- [ ] Cổng tuổi 18+; Safety Engine có test cho mọi ngưỡng; bộ test red-team cho SR-02 và SR-14.

## Rủi ro hàng đầu và biện pháp giảm thiểu

### Sổ rủi ro

Năm dòng đầu theo đúng thứ tự ưu tiên của tài liệu nghiên cứu; các dòng sau xếp theo mức nghiêm trọng ước tính.

| # | Rủi ro | Khả năng | Tác động | Giảm thiểu chính |
|---|---|---|---|---|
| 1 | Dữ liệu Strava lọt vào luồng AI (vi phạm §5.3) | Trung bình, nếu có tích hợp Strava | Bị chấm dứt quyền API, vi phạm hợp đồng | Không đưa Strava API vào luồng AI; policy gate để deny; thay bằng HealthKit hoặc nhập tay [26] |
| 2 | Mở cho người dùng khi chưa có hồ sơ dữ liệu cá nhân | Cao nếu ra mắt vội | Phạt tới 3 tỷ đồng hoặc 5% doanh thu; 20–70 triệu đồng cho mỗi lỗi về đồng ý và lưu giữ | Hoàn tất gói tuân thủ và có luật sư rà soát trước khi mời bất kỳ ai [8][11] |
| 3 | LLM trôi sang tư vấn y tế | Trung bình | Vi phạm nhóm rủi ro cao của Usage Policy; nguy cơ bị coi là thiết bị y tế hoặc khám bệnh không phép; gây hại cho người dùng | Safety Engine, SR-02, SR-14, bộ test red-team, câu chữ wellness [1][16][18] |
| 4 | Dữ liệu HealthKit gửi tới LLM đa năng | Cao (vì là thiết kế cốt lõi) | Vùng xám theo DPLA 3.3.3(H) và App Store 5.1.2(i); có thể bị từ chối khi review | Đồng ý riêng nêu tên nhà cung cấp AI; chỉ gửi tóm tắt dẫn xuất; nhà cung cấp không huấn luyện trên dữ liệu [22][23] |
| 5 | Tổn hại ED và hình ảnh cơ thể | Thấp với đa số, cao với nhóm dễ tổn thương | Hại sức khỏe thể chất và tâm thần | SCOFF và trigger hành vi, ED-safe mode, quy tắc UX, không cho LLM nhận xét ảnh cơ thể [1][64] |
| 6 | Say nắng, mất nước khi tập ngoài trời | Cao vào mùa nóng ở Đà Nẵng | Cấp cứu | SR-08, khung giờ sáng sớm, cân trước và sau buổi, hướng dẫn sơ cứu và 115 [48][75] |
| 7 | Bỏ sót triệu chứng tim mạch | Thấp đến trung bình | Nghiêm trọng | SR-02 nghiêng về báo động nhầm; nút báo triệu chứng; test từ khóa tiếng Việt [41] |
| 8 | Điều khoản nhà cung cấp thay đổi hoặc chưa đọc được (Strava, Oura, WHOOP, Withings, MuscleWiki đều đổi trong khoảng 06–10/2026; Polar đổi được chỉ bằng cách đăng bản mới) | Cao | Phải gỡ tính năng; mua thiết bị không dùng được cho AI | Theo dõi phiên bản điều khoản (URL, ngày hiệu lực, hash) hằng tháng; Garmin deny tới khi đọc được T&C [32] |
| 9 | Quy định đổi trong vài tuần tới | Chắc chắn | Nộp sai mẫu, sai thủ tục; dùng sai bản chính sách | Usage Policy mới từ 12/11/2026; Nghị định 392 từ 15/11/2026; Fitbit Web API cũ tắt 02/11/2026; chờ nghị định hướng dẫn Luật An ninh mạng [1][10][35][12] |
| 10 | Rò rỉ ảnh cơ thể hoặc dữ liệu sức khỏe | Thấp đến trung bình | Nghiêm trọng; ở kịch bản (b) phải báo trong 72 giờ | Nền tảng bảo mật, mã hóa mức trường, runbook sự cố [9][82] |
| 11 | Nhiễm giấy phép (ảnh scrape, share-alike của ODbL, AGPL, dữ liệu Viện Dinh dưỡng, PAR-Q+, SCOFF) | Trung bình | Phải gỡ dữ liệu hoặc ảnh; nghĩa vụ công bố dữ liệu dẫn xuất | Bảng nguồn và giấy phép; tách schema; màn hình "Nguồn & giấy phép" [40][90] |
| 12 | Dữ liệu lưu tại nhà cung cấp LLM ở nước ngoài | Chắc chắn (tới 30 ngày; lâu hơn nếu bị gắn cờ) | Dữ liệu sức khỏe nằm ở nước ngoài | Khử nhận dạng; tránh model Fable; ZDR hoặc xác nhận DPA cho kịch bản (b) [2][3][5] |
| 13 | Con số sai từ thiết bị hoặc AI dẫn tới ăn quá ít | Trung bình | Thiếu năng lượng | SR-04 và SR-05; không cộng 1:1 năng lượng vận động từ đồng hồ vào ngân sách ăn (xem mục năng lượng) [57][59] |

### Nhận định đã bị kiểm chứng sửa lại hoặc chưa kiểm chứng được

Không có nhận định nào trong tài liệu nguồn của mục này bị bác bỏ hoàn toàn. Tuy vậy, nhiều nhận định đã được sửa chi tiết và một số không kiểm chứng được. Bảng dưới liệt kê chúng; khi viết code hay viết văn bản cho người dùng, hãy dùng cột "Kết quả kiểm chứng".

| Nhận định ban đầu hoặc hiểu lầm phổ biến | Kết quả kiểm chứng | Ảnh hưởng |
|---|---|---|
| Usage Policy mới đã có hiệu lực | Bản mới hiệu lực từ 12/11/2026; tới lúc đó bản 15/09/2025 vẫn áp dụng [1] | Thiết kế theo bản mới, ghi rõ mốc |
| Chatbot phải công bố AI ở đầu mỗi phiên | Ở đầu mỗi phiên **hoặc** trong giao diện sản phẩm [1] | Một dòng công bố cố định trong UI là đủ |
| Usage Policy cấm mọi nhận dạng khuôn mặt | Chỉ cấm các hành vi cụ thể: dùng khi không được phép, theo dõi không đồng ý, phân loại sinh trắc, nhận diện cảm xúc ngoài lý do y tế và an toàn [1] | Phát hiện khuôn mặt để che vẫn ổn |
| Usage Policy cấm mọi phân tích cơ thể của chính người dùng | Bản 2025 cấm "critique anyone's body"; bản 2026 nhắm vào lý tưởng hóa có hại; không câu nào nói rõ "kể cả người dùng" [1] | Không chấm điểm vóc dáng; đo lường trung tính vẫn chấp nhận được |
| Nghị định 98 liệt kê "diễn giải triệu chứng", "đổi liều" là hoạt động y tế | Nghị định phân loại theo mục đích dự kiến với điều kiện kép (a) và (b); ánh xạ hành vi là cách đọc của nhóm nghiên cứu [16] | Điều quyết định là cách định vị và quảng bá app |
| Thẩm định hồ sơ dữ liệu cá nhân mất 15 ngày | Đúng tới hết 14/11/2026; từ 15/11/2026 là 11 ngày làm việc, kết quả theo 3 mức [9][10] | Dùng quy trình mới cho hồ sơ nộp từ 15/11 |
| Miễn trừ cho doanh nghiệp nhỏ chỉ là DPIA | Gồm Điều 21, 22 và 33(2); hộ kinh doanh và doanh nghiệp siêu nhỏ được miễn vĩnh viễn; loại trừ đơn vị trực tiếp xử lý dữ liệu nhạy cảm, đơn vị kinh doanh dịch vụ xử lý dữ liệu, đơn vị có ≥100.000 chủ thể; không bao giờ miễn hồ sơ Điều 20 [8][9] | Kết luận không đổi: app này không được miễn |
| App Store 5.1.2(vi) cấm dùng mọi ảnh và camera cho marketing | Chỉ áp cho dữ liệu từ công cụ quét chiều sâu, khuôn mặt (ARKit, Camera API, Photo API); ảnh tải lên chịu 5.1.2(i) và 5.1.1 [22] | Áp đúng điều khoản trong privacy policy |
| App Store 5.1.1(ix) bắt buộc phải là pháp nhân | Câu chữ là "should" [22] | Vẫn nên nộp dưới pháp nhân |
| HealthKit chỉ được chia sẻ cho bên cung cấp dịch vụ sức khỏe | Còn ngoại lệ chia sẻ cho nghiên cứu y học khi người dùng đồng ý [21][23] | Không ảnh hưởng thiết kế coach |
| Quy tắc 48 giờ của Strava nằm ở §6.2 | Nằm ở §6.3; xóa theo yêu cầu ở §2.5 và §7.4 (30 ngày) [26] | Sửa trích dẫn trong code và tài liệu |
| Garmin cấm dùng dữ liệu thiết bị cho AI | *Chưa kiểm chứng*: chỉ có bình luận độc giả, không rõ văn bản gốc [31] | Mặc định deny tới khi đọc được T&C |
| Garmin Personal API miễn phí và chỉ đọc | "Miễn phí" chỉ theo DC Rainmaker; "chỉ đọc" là suy luận [29][31] | Xác minh khi tạo key |
| Giấy phép Polar không đề ngày | Có ghi "Latest update: 22 August 2025" [32] | Theo dõi phiên bản theo ngày này |
| Theo dõi calo không gây hại ở dân số chung (Roth 2024) | Kết quả không có ý nghĩa thống kê nhưng ước lượng điểm dương; các tổng quan 2025 thấy liên quan cắt ngang nhất quán; nhân quả chưa chứng minh [69][72][73] | Sàng lọc và ED-safe mode, không coi là vô hại |
| Honary 2019: ghi nhật ký gây sử dụng cưỡng chế | Tính năng ghi nhật ký được dùng để giữ chân và có thể gây hại [71] | Không dùng thông điệp gây tội lỗi |
| SCOFF có độ nhạy 100% và độ đặc hiệu 87,5% nói chung | Đó là số liệu từ thiết kế bệnh–chứng ở phòng khám chuyên khoa; phân tích gộp cho 0,86 và 0,83, kém hơn ở nam [62][64] | Thêm trigger hành vi |
| IOC: dưới 18 tuổi chỉ đánh giá thành phần cơ thể vì mục đích y tế | Hai lượt kiểm chứng không mở được toàn văn; bản kiểm toán trích dẫn đã đọc toàn văn và xác nhận [59] | Giữ quy tắc 18+ cho ảnh cơ thể |
| 1.200/1.500 kcal là mức tối thiểu trong guideline | Đó là mức kê đơn điển hình để đạt thâm hụt ≥500 kcal; thâm hụt là 500 hoặc 750 kcal hoặc 30% [57] | Ghi chú "lựa chọn thiết kế" trong code |
| Mọi dải WBGT của ACSM đã được xác nhận | Chỉ mốc 27,9 °C và 30,1 °C xác nhận qua nguồn thứ cấp; mốc ≥32,3 °C chưa [75] | Rút từ Bảng 2 gốc trước khi code |
| Có đúng sáu dấu hiệu dừng khi tập trong thai kỳ | Không đếm lại được vì toàn văn bị chặn [46] | Đối chiếu hướng dẫn gốc |
| BMI 23/27,5 là ngưỡng chẩn đoán cho người châu Á | Là điểm hành động y tế công cộng; WHO giữ ngưỡng 25/30 [61] | Chỉ dùng cho thông điệp nguy cơ |
| Web app đọc được Apple Health | Không thể đọc trực tiếp [20]; chỉ nhận được qua đường do người dùng khởi tạo (xem mục dữ liệu sức khỏe) | Cần lớp native hoặc app cầu nối |

## Khuyến nghị

Theo thứ tự quan trọng:

1. **Xây Safety Engine trước mọi lời gọi LLM.** Viết một module TypeScript thuần chứa SR-01 tới SR-14, mỗi ngưỡng có unit test và chú thích nguồn ("guideline" hay "thiết kế"). LLM chỉ đọc trạng thái của engine, không bao giờ nâng giới hạn; server tính lại mọi con số sau mỗi đầu ra của LLM [1].
2. **Giữ Strava ngoài luồng AI và dựng policy gate theo nguồn ngay từ đầu.** Mặc định deny với Strava, WHOOP và Oura REST API; Garmin là unknown nên xử lý như deny; Polar và Google Health là allow_with_consent. Chủ dự án tự đọc và lưu T&C của Garmin Personal API trước khi mua thiết bị Garmin để nuôi AI coach [26][31][32][33][34][35].
3. **Chưa mở cho bất kỳ ai, kể cả bạn bè, khi gói tuân thủ chưa xong.** Gói gồm: sổ đồng ý, privacy notice tiếng Việt, DPIA (Mẫu 10), hồ sơ chuyển dữ liệu (Mẫu 09) kèm hợp đồng với Anthropic, runbook vi phạm 72 giờ, công cụ trả lời yêu cầu có đồng hồ hạn, hồ sơ phân loại AI và thông báo lên cổng Bộ KH&CN. Lưu ý hai mốc sát nút: Usage Policy mới từ 12/11/2026 và thủ tục mới của Nghị định 392 từ 15/11/2026. Nhờ luật sư Việt Nam xác nhận phân loại AI, phạm vi Nghị định 98, đối tượng của các khung phạt Nghị định 330 và nghị định hướng dẫn về lưu trữ dữ liệu [1][8][9][10][11][12][13][14].
4. **Mặc định an toàn với rối loạn ăn uống.** SCOFF cộng trigger hành vi (quan trọng vì người dùng đầu tiên là nam, nhóm mà SCOFF kém nhạy); ED-safe mode; số kcal là tùy chọn và tính theo trung bình tuần; không trạng thái đỏ, không nhãn "tốt/xấu", không bảng xếp hạng cân nặng; ảnh cơ thể là opt-in, tối đa một lần mỗi tháng, hiển thị dạng khoảng; không cho LLM nhận xét ảnh cơ thể [1][60][64].
5. **Làm heat engine cho Đà Nẵng.** Tính WBGT từ dự báo; từ 27,9 °C thì đổi giờ hoặc chuyển vào nhà, có giải thích; ưu tiên buổi sáng sớm; cân trước và sau buổi; hướng dẫn sơ cứu và nút 115. Rút đúng các dải từ Bảng 2 gốc của ACSM trước khi viết code [48][75][76][77].
6. **Tối thiểu hóa dữ liệu gửi cho LLM.** Chỉ gửi đặc trưng dẫn xuất đã khử nhận dạng (nhóm tuổi, giới tính, chiều cao, cân nặng, tải tập, tóm tắt tuần); không gửi tên, ngày sinh chính xác, GPS thô, khuôn mặt, mẫu HealthKit thô hay mô tả triệu chứng; mặc định không gửi ảnh cơ thể; gọi qua backend proxy; ảnh gửi dạng base64 thay vì Files API [2][8].
7. **Dựng nền tảng bảo mật trước khi có dữ liệu thật:** passkey, RLS có FORCE và role không sở hữu bảng, bucket riêng với presigned URL ≤5 phút, sharp và che mặt trên máy, mã hóa mức trường cho chẩn đoán và thuốc, sao lưu mã hóa ≤30 ngày, nhật ký truy cập, endpoint xuất và xóa dữ liệu, ASVS Level 2 làm tiêu chí hoàn thành [82][83][84][86][87].
8. **Rà soát nhà cung cấp LLM trước kịch bản (b).** Không gửi feedback; tránh model Fable cho payload sức khỏe nếu thời gian lưu giữ quan trọng; xin xác nhận bằng văn bản rằng dữ liệu sức khỏe nằm trong phạm vi DPA (Phụ lục 1 ghi special categories là "None"), hoặc đàm phán ZDR; giữ dòng công bố AI trong UI [1][3][4][5].
9. **Giữ câu chữ wellness:** "hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế"; không dùng "chẩn đoán", "điều trị", "theo dõi bệnh"; không quảng bá thực phẩm bổ sung hay affiliate; mọi màn hình red flag dẫn tới 115 hoặc bác sĩ [16][18][19].
10. **Cổng tuổi 18+ ở v1** (quy tắc thành phần cơ thể của REDs 2023, quy định về dữ liệu trẻ em của PDPL Điều 24, hướng dẫn của Anthropic cho tổ chức phục vụ trẻ vị thành niên); chỉ xét "teen mode" có giám sát sau khi rà soát pháp lý [7][8][59].
11. **Vệ sinh giấy phép:** PAR-Q+ (điền PDF chính thức hoặc xin phép), SCOFF, Open Food Facts, Viện Dinh dưỡng, wger, MuscleWiki; không dùng ảnh scrape; có màn hình "Nguồn & giấy phép" sinh tự động từ dữ liệu giấy phép [40][62][89][91][93][94].
12. **Theo dõi phiên bản điều khoản hằng tháng** (URL, ngày hiệu lực, hash) cho Strava, Garmin, Polar, Oura, WHOOP, Withings, MuscleWiki, Usage Policy và App Store Review Guidelines, vì nhiều văn bản đã đổi chỉ trong vài tháng gần đây [1][22][26][32].

## Câu hỏi mở cho chủ dự án

1. Bạn có định mở app cho người khác không, và khi nào: beta cho bạn bè hay phát hành công khai? App có bao giờ thu phí hay hiển thị quảng cáo không? Câu trả lời quyết định nghĩa vụ "bên cung cấp" theo Luật AI, quy định pháp nhân của App Store và các hồ sơ theo PDPL.
2. Bạn có định đăng ký doanh nghiệp hoặc hộ kinh doanh cho dự án không? Việc này kéo theo nghĩa vụ nhân sự bảo vệ dữ liệu, có thể cả nghĩa vụ lưu trữ dữ liệu tại Việt Nam (Luật An ninh mạng Điều 25(3)) và tài khoản tổ chức trên App Store.
3. VPS hiện đặt ở Việt Nam hay ở nước ngoài? Server ở nước ngoài khiến mọi dữ liệu người dùng đều là dữ liệu chuyển ra nước ngoài theo PDPL.
4. Bạn có chấp nhận một lớp iOS native (Xcode với SwiftUI hoặc Capacitor) để đọc HealthKit không? Web app thuần trong Safari không đọc được Apple Health.
5. Bạn có dùng Strava và có trả phí thuê bao không? Với lệnh cấm AI năm 2026 của Strava, bạn có đồng ý bỏ Strava API khỏi coach không?
6. Bạn đang dùng hoặc định mua thiết bị đeo nào (Apple Watch, Garmin, Polar, Oura, WHOOP, COROS, Fitbit/Pixel Watch, Withings)? Nếu là Garmin, bạn có sẵn sàng tự đăng nhập Garmin Connect, đọc và lưu T&C của Personal API trước khi chấp nhận không?
7. Ảnh cơ thể chỉ ở trên máy, hay ảnh đã cắt bỏ mặt được lưu lên server của bạn? Có cho phép gửi ảnh đó tới LLM để nhận xét định tính không (mặc định đề xuất là không)? Có nên có tính năng ảnh "cơ thể tương lai" do AI tạo không?
8. Hồ sơ an toàn của riêng bạn: có bệnh đã chẩn đoán, thuốc đang dùng (ví dụ thuốc chẹn beta, insulin), huyết áp lúc nghỉ, hay từng có rối loạn ăn uống không? Bạn có muốn số kcal hiển thị mặc định không?
9. Độ tuổi tối thiểu 18+ cho người dùng tương lai có chấp nhận được không?
10. Với bản công khai, bạn sẽ xin phép PAR-Q+ bằng văn bản, hay dùng logic ACSM với bộ câu hỏi tiếng Việt tự viết?
11. Nhà cung cấp LLM: giữ Anthropic (và khi cần thì xin ZDR hoặc xác nhận DPA bao phủ dữ liệu sức khỏe) hay có thêm phương án dự phòng? Dùng model nào (tránh các model Fable cho dữ liệu sức khỏe)?
12. Trong ED-safe mode, bạn có muốn hiển thị một đầu mối hỗ trợ sức khỏe tâm thần hoặc rối loạn ăn uống bằng tiếng Việt không? Tài liệu nghiên cứu mới xác minh số cấp cứu 115; đường dây hỗ trợ phù hợp vẫn cần được chọn và xác minh.
13. Nếu định mở rộng, bạn có muốn gửi thư xin phép bằng văn bản tới Viện Dinh dưỡng (bảng thành phần thực phẩm) và MuscleWiki (dịch tiếng Việt, cache, chuyển văn bản vào Claude) ngay từ bây giờ không?

## Tài liệu tham khảo

1. Anthropic. Usage Policy (bản hiệu lực 15/09/2025 và bản hiệu lực 12/11/2026). https://www.anthropic.com/legal/aup
2. Anthropic Privacy Center. How long do you store my organization's data? https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
3. Anthropic Privacy Center. Data retention practices for covered models. https://privacy.claude.com/en/articles/15425996-data-retention-practices-for-covered-models
4. Anthropic Privacy Center. Is my data used for model training? https://privacy.anthropic.com/en/articles/7996868-is-my-data-used-for-model-training
5. Anthropic. Data Processing Addendum (hiệu lực 24/02/2025). https://www.anthropic.com/legal/data-processing-addendum
6. Anthropic. Supported countries and regions. https://www.anthropic.com/supported-countries
7. Anthropic Support. Responsible use of Anthropic's models: guidelines for organizations serving minors. https://support.anthropic.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors
8. Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15. https://luatvietnam.vn/dan-su/luat-bao-ve-du-lieu-ca-nhan-2025-so-91-2025-qh15-405135-d1.html
9. Nghị định 356/2025/NĐ-CP quy định chi tiết Luật Bảo vệ dữ liệu cá nhân (bản hợp nhất, có chú thích về Nghị quyết 22/2026/NQ-CP). https://luatvietnam.vn/dan-su/nghi-dinh-356-2025-nd-cp-quy-dinh-chi-tiet-luat-bao-ve-du-lieu-ca-nhan-422896-d1.html ; bản trên Thư viện Pháp luật (lượt kiểm chứng không mở được): https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Nghi-dinh-356-2025-ND-CP-huong-dan-Luat-Bao-ve-du-lieu-ca-nhan-687428.aspx
10. Nghị định 392/2026/NĐ-CP sửa đổi thủ tục hành chính, điều kiện đầu tư kinh doanh lĩnh vực an ninh, trật tự (ký 20/10/2026, hiệu lực 15/11/2026). https://luatvietnam.vn/dau-tu/nghi-dinh-392-2026-nd-cp-sua-doi-thu-tuc-hanh-chinh-dieu-kien-dau-tu-kinh-doanh-an-ninh-trat-tu-451905-d1.html
11. Nghị định 330/2026/NĐ-CP: mức xử phạt vi phạm hành chính về bảo vệ dữ liệu cá nhân. https://baochinhphu.vn/muc-xu-phat-vi-pham-hanh-chinh-doi-voi-hanh-vi-vi-pham-ve-bao-ve-du-lieu-ca-nhan-102260822154959691.htm ; https://chinhphu.vn/?pageid=27160&docid=219266&classid=1&orggroupid=2
12. Luật An ninh mạng số 116/2025/QH15. https://luatvietnam.vn/thong-tin/luat-an-ninh-mang-2025-so-116-2025-qh15-422396-d1.html ; https://vanban.chinhphu.vn/?pageid=27160&docid=216499
13. Luật Trí tuệ nhân tạo số 134/2025/QH15. https://luatvietnam.vn/khoa-hoc/luat-tri-tue-nhan-tao-2025-so-134-2025-qh15-422299-d1.html
14. Nghị định 142/2026/NĐ-CP quy định chi tiết thi hành Luật Trí tuệ nhân tạo. https://luatvietnam.vn/khoa-hoc/nghi-dinh-142-2026-nd-cp-quy-dinh-chi-tiet-thi-hanh-luat-tri-tue-nhan-tao-433912-d1.html ; https://vanban.chinhphu.vn/?pageid=27160&docid=218029
15. Quyết định 33/2026/QĐ-TTg ban hành danh mục hệ thống trí tuệ nhân tạo rủi ro cao. https://luatvietnam.vn/khoa-hoc/quyet-dinh-33-2026-qd-ttg-danh-muc-he-thong-tri-tue-nhan-tao-rui-ro-cao-439294-d1.html ; https://chinhphu.vn/?pageid=27160&docid=218658&classid=1
16. Nghị định 98/2021/NĐ-CP về quản lý trang thiết bị y tế. https://storage-vnportal.vnpt.vn/hbh-gov/sitefolders/stc/4691/nghi-dinh-98-2021-nd-cp-quan-ly-trang-thiet-bi-y-te.pdf ; https://vanban.chinhphu.vn/?pageid=27160&docid=204442 ; https://datafiles.chinhphu.vn/cpp/files/vbpq/2021/11/98.signed.pdf
17. Nghị định 04/2025/NĐ-CP sửa đổi Nghị định 98/2021/NĐ-CP (lượt kiểm chứng không mở được). https://thuvienphapluat.vn/van-ban/the-thao-y-te/Nghi-dinh-04-2025-ND-CP-sua-doi-Nghi-dinh-98-2021-ND-CP-quan-ly-thiet-bi-y-te-639587.aspx
18. Luật Khám bệnh, chữa bệnh số 15/2023/QH15 (toàn văn). https://xaydungchinhsach.chinhphu.vn/toan-van-luat-15-2023-qh15-kham-benh-chua-benh-119231127164453959.htm
19. Luật Quảng cáo sửa đổi số 75/2025/QH15. https://luatvietnam.vn/thuong-mai/luat-quang-cao-sua-doi-2025-so-75-2025-qh15-404208-d1.html ; https://vanban.chinhphu.vn/?pageid=27160&docid=214561
20. Apple Developer. HealthKit. https://developer.apple.com/documentation/healthkit
21. Apple Developer. Protecting user privacy (HealthKit). https://developer.apple.com/documentation/healthkit/protecting-user-privacy
22. Apple. App Store Review Guidelines (cập nhật 16/10/2026). https://developer.apple.com/app-store/review/guidelines/
23. Apple. Apple Developer Program License Agreement (cập nhật 13/10/2026). https://developer.apple.com/support/terms/apple-developer-program-license-agreement/
24. Apple Developer. HKCategoryTypeIdentifier.irregularHeartRhythmEvent. https://developer.apple.com/documentation/healthkit/hkcategorytypeidentifier/irregularheartrhythmevent
25. Apple Developer. Supporting passkeys. https://developer.apple.com/documentation/authenticationservices/supporting-passkeys
26. Strava. API Policy (hiệu lực 01/06/2026). https://www.strava.com/legal/api_policy
27. Strava. API Agreement (hiệu lực 01/06/2026). https://www.strava.com/legal/api
28. Garmin. Connect Developer Program: Overview. https://developer.garmin.com/gc-developer-program/overview/
29. Garmin. Personal API, Personal FAQ và client Python chính thức (Apache-2.0). https://developer.garmin.com/gc-developer-program/personal/personal-api/ ; https://developer.garmin.com/gc-developer-program/personal/personal-faq/ ; https://github.com/garmin/connect-personal-api-python
30. Garmin. Connect Developer Program: Program FAQ (Enterprise). https://developer.garmin.com/gc-developer-program/enterprise/program-faq/
31. DC Rainmaker. Garmin Connect API revamps Connect Developer program (21/10/2026; gồm bình luận #14 và #54). https://www.dcrainmaker.com/2026/10/garmin-connect-api-revamps-connect-developer.html
32. Polar. Polar API Limited License Agreement (cập nhật 22/08/2025) và AccessLink. https://www.polar.com/en/legal/polar-api-agreement ; https://www.polar.com/accesslink-api/
33. Oura. API and MCP Agreement (hiệu lực 08/06/2026). https://cloud.ouraring.com/legal/api-agreement
34. WHOOP. API Terms of Use (hiệu lực 06/10/2026). https://developer.whoop.com/api-terms-of-use
35. Google. Health API Developer Terms and Conditions; Health API Developer and User Data Policy (hiệu lực 24/03/2026). https://developers.google.com/health/policies/health-api-developer-terms-and-conditions ; https://developers.google.com/health/policies/health-api-developer-user-data-policy
36. Withings. API plans. https://static.withings.com/content/api/plans/plans.html
37. PAR-Q+ Collaboration. eparmedx.com (PAR-Q+, ePARmed-X+). https://eparmedx.com/
38. PAR-Q+ Collaboration. PAR-Q+ 2025 (bản tiếng Anh điền được; trích Warburton DER et al., Health & Fitness Journal of Canada 2011;4(2):3–23). https://eparmedx.com/wp-content/uploads/2025/01/PARQPlus2025Fillable.pdf
39. PAR-Q+ Collaboration. Vietnamese PAR-Q+ now available (18/01/2026) và tệp PAR-Q+ tiếng Việt 2026. https://eparmedx.com/vietnamese-par-q-now-available/ ; https://eparmedx.com/wp-content/uploads/2026/01/VIETNAMESE-PARQPLUS-2026-WORD-VERSION.pdf
40. PAR-Q+ Collaboration. Terms and Conditions. https://eparmedx.com/about/terms-and-conditions/
41. Riebe D, Franklin BA, Thompson PD, et al. Updating ACSM's Recommendations for Exercise Preparticipation Health Screening. Med Sci Sports Exerc 2015;47(11):2473–2479 (đính chính: Med Sci Sports Exerc 2016;48(3):579). https://doi.org/10.1249/MSS.0000000000000664
42. Whitfield GP, Riebe D, Magal M, Liguori G. Applying the ACSM Preparticipation Screening Algorithm to U.S. Adults: National Health and Nutrition Examination Survey 2001–2004. Med Sci Sports Exerc 2017;49(10):2056–2063 (doi:10.1249/MSS.0000000000001331). https://pmc.ncbi.nlm.nih.gov/articles/PMC7059860/
43. American College of Sports Medicine. GETP 11th to 12th edition crosswalk (2025). https://www.acsm.org/wp-content/uploads/2025/03/GETP11-12-crosswalk.pdf
44. American Heart Association. Understanding Blood Pressure Readings (trang xem xét 14/08/2025). https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings
45. Jones DW, Ferdinand KC, Taler SJ, et al. 2025 AHA/ACC/AANP/AAPA/ABC/ACCP/ACPM/AGS/AMA/ASPC/NMA/PCNA/SGIM Guideline for the Prevention, Detection, Evaluation and Management of High Blood Pressure in Adults. Hypertension 2025;82(10):e212–e316 (ba đính chính: 2025;82(12):e350; 2026;83(5):e000262; 2026;83(6):e00264). https://doi.org/10.1161/HYP.0000000000000249
46. Mottola MF, Davenport MH, Ruchat SM, et al. 2019 Canadian guideline for physical activity throughout pregnancy. Br J Sports Med 2018;52(21):1339–1346. https://bjsm.bmj.com/content/52/21/1339 ; https://doi.org/10.1136/bjsports-2018-100056
47. ACOG Committee Opinion No. 804: Physical Activity and Exercise During Pregnancy and the Postpartum Period. Obstet Gynecol 2020;135(4):e178–e188 (tái xác nhận 2023). https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2020/04/physical-activity-and-exercise-during-pregnancy-and-the-postpartum-period ; https://doi.org/10.1097/AOG.0000000000003772
48. Roberts WO, Armstrong LE, Sawka MN, et al. ACSM Expert Consensus Statement on Exertional Heat Illness: Recognition, Management, and Return to Activity. Curr Sports Med Rep 2023;22(4):134–149. https://doi.org/10.1249/JSR.0000000000001058
49. Nye NS, Kasper K, Madsen CM, et al. Clinical Practice Guidelines for Exertional Rhabdomyolysis: A Military Medicine Perspective. Curr Sports Med Rep 2021;20(3):169–178. https://doi.org/10.1249/JSR.0000000000000822
50. Trung tâm Cấp cứu 115 TP.HCM. https://ttcapcuu115.medinet.gov.vn/chuyen-muc/trung-tam-cap-cuu-115-tphcm-c4890-3903.aspx
51. Wonisch M, Hofmann P, Fruhwald FM, et al. Influence of beta-blocker use on percentage of target heart rate exercise prescription. Eur J Cardiovasc Prev Rehabil 2003;10(4):296–301. https://doi.org/10.1097/00149831-200308000-00013
52. Bull FC, Al-Ansari SS, Biddle S, et al. World Health Organization 2020 guidelines on physical activity and sedentary behaviour. Br J Sports Med 2020;54(24):1451–1462. https://bjsm.bmj.com/content/54/24/1451 ; https://doi.org/10.1136/bjsports-2020-102955
53. Lloyd RS, Faigenbaum AD, Stone MH, et al. Position statement on youth resistance training: the 2014 International Consensus. Br J Sports Med 2014;48(7):498–505. https://doi.org/10.1136/bjsports-2013-092952
54. American Diabetes Association Professional Practice Committee. 5. Facilitating Positive Health Behaviors and Well-being to Improve Health Outcomes: Standards of Care in Diabetes—2026. Diabetes Care 2026;49(Suppl 1):S89–S131 (doi:10.2337/dc26-S005). https://pmc.ncbi.nlm.nih.gov/articles/PMC12690188/ ; https://diabetesjournals.org/care/article/49/Supplement_1/S89/163932/5-Facilitating-Positive-Health-Behaviors-and-Well
55. Kanaley JA, Colberg SR, Corcoran MH, et al. Exercise/Physical Activity in Individuals with Type 2 Diabetes: A Consensus Statement from the American College of Sports Medicine. Med Sci Sports Exerc 2022;54(2):353–368. https://doi.org/10.1249/MSS.0000000000002800
56. Riddell MC, Gallen IW, Smart CE, et al. Exercise management in type 1 diabetes: a consensus statement. Lancet Diabetes Endocrinol 2017;5(5):377–390 (đính chính: doi:10.1016/S2213-8587(17)30086-4). https://doi.org/10.1016/S2213-8587(17)30014-1
57. Jensen MD, Ryan DH, Apovian CM, et al. 2013 AHA/ACC/TOS Guideline for the Management of Overweight and Obesity in Adults. Circulation 2014;129(25 Suppl 2):S102–S138. https://pmc.ncbi.nlm.nih.gov/articles/PMC5819889/
58. Helms ER, Aragon AA, Fitschen PJ. Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation. J Int Soc Sports Nutr 2014;11:20. https://doi.org/10.1186/1550-2783-11-20
59. Mountjoy M, Ackerman KE, Bailey DM, et al. 2023 International Olympic Committee's (IOC) consensus statement on Relative Energy Deficiency in Sport (REDs). Br J Sports Med 2023;57(17):1073–1097. https://bjsm.bmj.com/content/57/17/1073 ; https://doi.org/10.1136/bjsports-2023-106994
60. Mathisen TF, Ackland T, Burke LM, et al. Best practice recommendations for body composition considerations in sport to reduce health and performance risks: a critical review, original survey and expert opinion by a subgroup of the IOC consensus on REDs. Br J Sports Med 2023;57(17):1148–1158. https://doi.org/10.1136/bjsports-2023-106812
61. WHO Expert Consultation. Appropriate body-mass index for Asian populations and its implications for policy and intervention strategies. Lancet 2004;363(9403):157–163 (đính chính: Lancet 2004;363:902). https://doi.org/10.1016/S0140-6736(03)15268-3
62. Morgan JF, Reid F, Lacey JH. The SCOFF questionnaire: assessment of a new screening tool for eating disorders. BMJ 1999;319(7223):1467–1468. https://pmc.ncbi.nlm.nih.gov/articles/PMC28290/ ; https://pubmed.ncbi.nlm.nih.gov/10582927/
63. Beer CS, Lüken LM, Eggendorf J, Holtmann M, Legenbauer T. Validation of the SCOFF as a Simple Screening Tool for Eating Disorders in an Inpatient Sample Before and During COVID-19. Int J Eat Disord 2025;58(1):243–247. https://doi.org/10.1002/eat.24318
64. Kutz AM, et al. Eating Disorder Screening: a Systematic Review and Meta-analysis of Diagnostic Test Characteristics of the SCOFF. J Gen Intern Med 2020. https://pubmed.ncbi.nlm.nih.gov/31705473/
65. Coop A, et al. The use and misuse of the SCOFF screening measure over two decades: a systematic literature review. Eat Weight Disord 2024. https://pubmed.ncbi.nlm.nih.gov/38652332/
66. Levinson CA, Fewell L, Brosof LC. My Fitness Pal calorie tracker usage in the eating disorders. Eat Behav 2017;27:14–16. https://doi.org/10.1016/j.eatbeh.2017.08.003
67. Simpson CC, Mazzeo SE. Calorie counting and fitness tracking technology: associations with eating disorder symptomatology. Eat Behav 2017;26:89–92. https://doi.org/10.1016/j.eatbeh.2017.02.002
68. Linardon J, Messer M. My fitness pal usage in men: associations with eating disorder symptoms and psychosocial impairment. Eat Behav 2019;33:13–17. https://doi.org/10.1016/j.eatbeh.2019.02.003
69. Roth AM, Gruber JR, Reif A, Schultze M, Matura S. Exploring weight-related self-monitoring as a potential risk factor for eating disorder symptoms in adults – A systematic review and meta-analysis. Appetite 2024;202:107610. https://doi.org/10.1016/j.appet.2024.107610
70. Eikey EV. Effects of diet and fitness apps on eating disorder behaviours: qualitative study. BJPsych Open 2021;7(5). https://doi.org/10.1192/bjo.2021.1011
71. Honary M, Bell BT, Clinch S, Wild SE, McNaney R. Understanding the Role of Healthy Eating and Fitness Mobile Apps in the Formation of Maladaptive Eating and Exercise Behaviors in Young People. JMIR mHealth uHealth 2019;7(6):e14239. https://doi.org/10.2196/14239
72. Moody S, et al. Associations Between the Use of Fitness and Diet Tracking Technology and Disordered Eating Behaviour: A Systematic Review. Eur Eat Disord Rev 2025. https://pubmed.ncbi.nlm.nih.gov/40640999/
73. Anderberg I, et al. The link between the use of diet and fitness monitoring apps, body image and disordered eating symptomology: A systematic review. Body Image 2025. https://pubmed.ncbi.nlm.nih.gov/39671845/
74. Jospe MR, et al. (2018). Thử nghiệm ngẫu nhiên 12 tháng, n=250, BMI ≥27, về MyFitnessPal và cân hằng ngày, đo bằng EDE-Q. Số liệu nêu trong bản kiểm chứng của mục năng lượng; tài liệu nguồn không kèm URL hay DOI.
75. Armstrong LE, Casa DJ, Millard-Stafford M, et al. American College of Sports Medicine position stand: Exertional heat illness during training and competition. Med Sci Sports Exerc 2007;39(3):556–572. https://doi.org/10.1249/MSS.0b013e31802fa199 ; https://khsaa.org/httpdocs/sportsmedicine/heat/acsmexertionalheatillness.pdf
76. Korey Stringer Institute. Wet Bulb Globe Temperature Monitoring. https://koreystringer.institute.uconn.edu/wet-bulb-globe-temperature-monitoring/
77. Racinais S, Hosokawa Y, Akama T, et al. IOC consensus statement on recommendations and regulations for sport events in the heat. Br J Sports Med 2023;57(1):8–25 (CC BY-NC). https://bjsm.bmj.com/content/57/1/8 ; https://doi.org/10.1136/bjsports-2022-105942
78. Maughan RJ, Burke LM, Dvorak J, et al. IOC consensus statement: dietary supplements and the high-performance athlete. Br J Sports Med 2018;52(7):439–455. https://bjsm.bmj.com/content/52/7/439 ; https://doi.org/10.1136/bjsports-2018-099027
79. Kreider RB, Kalman DS, Antonio J, et al. International Society of Sports Nutrition position stand: safety and efficacy of creatine supplementation in exercise, sport, and medicine. J Int Soc Sports Nutr 2017;14:18. https://doi.org/10.1186/s12970-017-0173-z
80. European Food Safety Authority (EFSA). Caffeine. https://www.efsa.europa.eu/en/topics/topic/caffeine
81. WHO Regional Office for Europe. No level of alcohol consumption is safe for our health (04/01/2023). https://www.who.int/europe/news/item/04-01-2023-no-level-of-alcohol-consumption-is-safe-for-our-health
82. OWASP. Application Security Verification Standard (ASVS) 5.0.0 (30/05/2025; CC BY-SA 4.0). https://github.com/OWASP/ASVS
83. PostgreSQL Documentation. Row Security Policies. https://www.postgresql.org/docs/current/ddl-rowsecurity.html
84. Cloudflare. R2 presigned URLs. https://developers.cloudflare.com/r2/api/s3/presigned-urls/
85. Amazon Web Services. Sharing objects with presigned URLs (Amazon S3). https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html
86. sharp: Output options (metadata) và mã nguồn (Apache-2.0; 0.35.5, 27/09/2026). https://sharp.pixelplumbing.com/api-output ; https://github.com/lovell/sharp
87. SimpleWebAuthn (MIT). https://github.com/MasterKale/SimpleWebAuthn
88. Google. @mediapipe/tasks-vision (npm, Apache-2.0; 1.1.1, 14/10/2026). https://www.npmjs.com/package/@mediapipe/tasks-vision
89. Open Food Facts. Data; Terms of use; openfoodfacts-server (AGPL-3.0). https://world.openfoodfacts.org/data ; https://world.openfoodfacts.org/terms-of-use ; https://github.com/openfoodfacts/openfoodfacts-server
90. Open Data Commons. Open Database License (ODbL) v1.0. https://opendatacommons.org/licenses/odbl/1-0/
91. wger project: mã nguồn và API giấy phép. https://github.com/wger-project/wger ; https://wger.de/api/v2/license/
92. Creative Commons. Using CC-licensed works for AI training. https://creativecommons.org/using-cc-licensed-works-for-ai-training/
93. MuscleWiki API: API Terms (cập nhật 08/10/2026) và FAQ. https://api.musclewiki.com/api-terms ; https://api.musclewiki.com/faq
94. Viện Dinh dưỡng Quốc gia: Bảng thành phần dinh dưỡng thực phẩm; FAO INFOODS: Vietnamese Food Composition Table 2007 (PDF) và trang Asia. https://viendinhduong.vn/vi/cong-cu-va-tien-ich/bang-thanh-phan-dinh-duong-thuc-pham.html ; https://www.fao.org/fileadmin/templates/food_composition/documents/pdf/VTN_FCT_2007.pdf ; https://www.fao.org/infoods/infoods/tables-and-databases/asia/en/
