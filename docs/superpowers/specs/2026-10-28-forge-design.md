# Forge — Bản thiết kế v1

- Ngày: 2026-10-28
- Trạng thái: chờ chủ dự án duyệt (đã qua 1 vòng soát của 4 người xây)
- Nguồn: hội thoại thiết kế ngày 27–28/10/2026 và báo cáo nghiên cứu đã kiểm chứng (`docs/research/`)
- Quy ước: **[Chủ dự án]** = điều chủ dự án đã quyết; **[Claude]** = lựa chọn của Claude, đổi được; phần không đánh dấu là hệ quả trực tiếp của hai loại trên hoặc của nghiên cứu.

---

## 1. Tóm tắt

Forge là một web app (PWA) cài ra màn hình chính iPhone, đóng vai PT riêng cho chủ dự án [Chủ dự án 2026-10-29]. Người dùng chọn mục tiêu (tăng cân, giảm cân, thể trạng đẹp). App lên giáo án tập gym và tự điều chỉnh theo sức thật, đặt chỉ tiêu calo và đạm mỗi ngày, và mỗi tuần tự chỉnh lại kế hoạch theo dữ liệu.

Mọi con số (tạ, số hiệp, calo, đạm, mức hồi phục) do một bộ quy tắc xác định tính ra. Bộ quy tắc này viết bằng code thuần, có unit test, dựa trên nghiên cứu đã kiểm chứng. AI chỉ làm bốn việc: đọc món ăn từ chữ hoặc ảnh (để sau, không làm trong v1), giải thích "vì sao", trả lời câu hỏi ngắn dựa trên thư viện bằng chứng (để sau [Chủ dự án 2026-10-29]), và viết nhận xét tuần. AI không tự đề xuất thay đổi giáo án và không chọn bài tập.

## 2. Ý định và lý do

- Chủ dự án tập gym 4–5 buổi/tuần, mỗi buổi khoảng 60 phút. Hiện chia buổi theo nhóm cơ, có thêm plyometrics, lịch tùy hứng. Thỉnh thoảng đá bóng, chơi cầu lông. Tập plyometrics để khỏe người và nhanh nhẹn hơn.
- Chưa từng dùng app tập hay app ăn nào. Cái cần là một PT chỉ bài tập đúng mục tiêu và có hiệu quả thật.
- Thước đo thành công của chủ dự án là "dùng và cảm nhận": vẫn muốn mở app mỗi ngày, và thấy nó giúp được thật.
- Không có hạn chót. App được làm thành từng phần nhỏ, phần nào xong là dùng được ngay.

## 3. Người dùng

- **[Chủ dự án]** Chỉ chủ dự án dùng [Chủ dự án 2026-10-29] (trước đó: chủ dự án và vài người quen, bạn bè, người nhà; chỉ người từ 18 tuổi). Mỗi tài khoản có dữ liệu riêng, không ai xem được dữ liệu của ai (đã có từ Phần 0). Vào bằng lời mời, không mở đăng ký tự do.
- **[Chủ dự án]** Từ phần 0 đến phần 4 chỉ chủ dự án dùng. Phần 5 (mở cho người quen): đã bỏ [Chủ dự án 2026-10-29]; nếu sau này mời ai thì phải chốt cách đáp ứng Luật 91/2025 trước.
- Thiết bị: iPhone. Chủ dự án có AirPods Pro 3, loại này chỉ đo nhịp tim khi đang ghi một buổi tập trong app Fitness hoặc app tập có hỗ trợ. Chủ dự án không có đồng hồ, vòng tay hay nhẫn thông minh.
- **[Claude]** Giao diện tiếng Việt; đơn vị kg và cm.
- **[Chủ dự án]** Chủ yếu ăn ngoài: cơm bụi, quán, đồ ăn đường phố. Tập ở phòng gym có đủ máy.

## 4. Mục tiêu, ngoài phạm vi, phản mục tiêu

### Mục tiêu v1
- G1. Chọn mục tiêu (tăng cân, giảm cân, thể trạng đẹp) thì có ngay giáo án gym và chỉ tiêu ăn tương ứng. Đổi mục tiêu lúc nào cũng được.
- G2. Giáo án đúng trình độ từ tuần đầu, tự tăng tải, không bao giờ "nhẹ quá".
- G3. Không ghi món trong v1: chỉ tiêu calo và đạm mỗi ngày, cân buổi sáng, check-in tuần tự chỉnh calo theo xu hướng cân. **[Chủ dự án 2026-10-28]**
- G4. Hồi phục: điểm độ nặng sau mỗi buổi (sRPE) cho deload phản ứng. Check-in sáng bỏ cùng Phần 3 [brief 2026-10-29].
- G5. Mỗi tuần, calo và khối lượng tập tự điều chỉnh theo dữ liệu thật.
- G6. Đề xuất nào cũng có "Vì sao?" kèm nguồn.
- G7. Ở gym sóng yếu hay mất mạng vẫn dùng được.

### Ngoài phạm vi v1
App native iOS; Apple Watch; nhịp tim trực tiếp khi đang tập; đếm số lần và nhận xét form bằng camera; ảnh body và ước % mỡ từ ảnh (**[Chủ dự án]** bỏ hẳn); mạng xã hội; thanh toán; Strava (chính sách API của Strava cấm dùng dữ liệu cho AI); giao diện tiếng Anh; các tính năng phụ đã đưa ra nhưng chủ dự án không chọn (chế độ nhậu, chế độ Tết/đám cưới, thi đua bạn bè, giọng nói tiếng Việt).

### Phản mục tiêu (dù chạy được vẫn tính là thất bại)
- Bài tập nhẹ quá, không hợp, không hiệu quả.
- AI tự bịa con số (tạ, calo, dinh dưỡng món ăn) hoặc đưa lời khuyên chung chung.
- Ghi chép nặng nề đến mức người dùng bỏ app.
- Gây hại: đẩy người dùng ăn quá ít, ám ảnh cân nặng, chấm điểm ngoại hình, đưa lời khuyên y tế hay chẩn đoán.

## 5. Ràng buộc

- **PWA trên iOS 26/27:** không đọc trực tiếp được HealthKit, không chạy nền, không Web Bluetooth, không SpeechRecognition trong app ở màn hình chính. Push chỉ chạy khi đã cài ra màn hình chính (iOS 16.4+). Wake Lock trong app ở màn hình chính chạy từ iOS 18.4.
- **[Chủ dự án]** Toàn bộ server chạy trên Mac của chủ dự án: API, Postgres và 9router, mở ra ngoài bằng Tailscale Funnel. Hệ quả: khi Mac ngủ hoặc tắt thì đồng bộ, thông báo đẩy và AI tạm ngừng. App trên iPhone vẫn ghi offline và đồng bộ lại khi Mac thức.
- **[Chủ dự án]** Địa chỉ web cố định là một tên miền `*.ts.net`, công khai qua Tailscale Funnel, miễn phí.
- **[Chủ dự án]** AI đi qua 9router cả lúc dev lẫn khi chạy thật. Chủ dự án đã được nghe các rủi ro về điều khoản, dữ liệu và độ ổn định, và vẫn chọn như vậy.
- **[Chủ dự án]** Dữ liệu Apple Health lấy qua Phím tắt iOS (miễn phí). Cách này không lấy được đối tượng "buổi tập" của Apple. HealthKit bị khóa khi máy khóa, nên đồng bộ là best-effort và có thể trễ. (bỏ cùng Phần 3 [brief 2026-10-29])
- Chi phí: hạ tầng gần như 0 vì chạy trên Mac sẵn có của chủ dự án (Docker Compose gồm Postgres, API và node Tailscale `forge`, công khai tại https://forge.tail165c5b.ts.net qua Tailscale Funnel). AI dùng model miễn phí qua 9router.
- Máy dev: MacBook M3 Pro, 36 GB RAM, còn khoảng 60 GB trống (Docker đang chiếm nhiều), Node 22, Docker. Chưa có Xcode, và v1 không cần.
- Pháp lý: dữ liệu sức khỏe của người khác là dữ liệu nhạy cảm theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (hiệu lực 01/01/2026).
- Giấy phép dữ liệu: Bảng thành phần thực phẩm của Viện Dinh dưỡng chỉ dùng cho mục đích cá nhân, chưa có phép phân phối. Ảnh minh họa bài tập phải có giấy phép rõ ràng: không dùng ảnh của free-exercise-db, ExerciseDB hay MuscleWiki.

## 6. Quyết định của chủ dự án (27–28/10/2026)

1. Dạng app: web app (PWA), vì dễ triển khai. Sau này cần thì bọc Capacitor.
2. Mục tiêu tập: tăng cân, giảm cân, thể trạng đẹp (giảm mỡ và lên cơ cùng lúc).
3. Hồi phục: check-in buổi sáng và điểm độ nặng sau mỗi buổi. Sau này có đồng hồ thì lấy thêm số đo.
4. Không có tính năng ảnh body. Tiến độ theo dõi bằng cân nặng, vòng eo và sức tập.
5. Người dùng: chủ dự án và vài người quen, mỗi người dữ liệu riêng.
6. Tập ở gym, 4–5 buổi/tuần, khoảng 60 phút mỗi buổi.
7. Ăn chủ yếu ở ngoài.
8. Chống "nhẹ quá" bằng: tuần hiệu chỉnh, RIR, tự tăng tạ, phản hồi cuối buổi, đổi bài thoải mái, giải thích "vì sao".
9. AI qua 9router, cả dev lẫn chạy thật.
10. Không có hạn chót; làm từng phần, phần nào xong dùng phần đó.
11. Tên app là Forge; icon là quả tạ ấm có ngọn lửa (do Claude vẽ).
12. Tính năng khác biệt trong v1: chỉ tiêu calo/đạm và cân buổi sáng (ghi món để sau, [Chủ dự án 2026-10-28]), bộ lọc bối cảnh mỗi ngày, check-in tuần tự điều chỉnh, "Vì sao?" cùng thói quen. Không thêm tính năng phụ.
13. Apple Health lấy qua Phím tắt iOS.
14. Riêng Claude Code không đi qua 9router; chỉ app mới dùng 9router.
15. 9router chạy trên Mac; server của app gọi qua Tailscale.
16. Địa chỉ web là `*.ts.net`, công khai qua Tailscale Funnel.
17. Từ phần 0 đến phần 4 chỉ chủ dự án dùng. Trước khi mời bạn bè sẽ chốt hướng đáp ứng Luật 91/2025.
18. Server, database và 9router chạy hết trên Mac, mở ra ngoài bằng Tailscale Funnel.
19. Bỏ Phần 3 [Chủ dự án 2026-10-29]. Bỏ Phần 5 (mở cho người quen) [Chủ dự án 2026-10-29]. Điều chỉnh khối lượng tập hằng tuần: để sau [Claude 2026-10-29], vì spec §14 Phần 4 chưa từng liệt kê nó (chỉ lộ trình cũ có) và đầu vào của nó (check-in sáng, sRPE cho đèn hồi phục) thuộc Phần 3, nay đã bỏ. Phần 4 gồm: nhận xét AI cho check-in tuần, thư viện 100–150 thẻ, ba thông báo đẩy (nhắc cân buổi sáng, nhắc ngày tập, nhắc check-in tuần), kế hoạch "nếu… thì…", "không bỏ 2 lần liền" [brief 2026-10-29]. Mục này thay các phần liên quan của mục 3 (check-in buổi sáng), 5 và 17 (người dùng), và 13 (Phím tắt iOS); không sửa chữ của các mục đó.

## 7. Trải nghiệm chính

### 7.1 Onboarding (≤ 5 phút)
1. Mở lời mời, tạo tài khoản bằng passkey. Lời mời cho người khác: chỉ khi mời người khác, Phần 5 đã bỏ [Chủ dự án 2026-10-29].
2. Đồng ý điều khoản và xử lý dữ liệu. Màn này ghi rõ dữ liệu ăn uống và tập luyện được gửi tới AI qua 9router, tức là tới nhà cung cấp model (mặc định là Google Gemini). Màn đồng ý: chỉ khi mời người khác [Chủ dự án 2026-10-29].
3. Sàng lọc an toàn: xác nhận từ 18 tuổi; bộ câu hỏi theo logic ACSM 2015, viết bằng lời của mình, kèm link tới PDF PAR-Q+ tiếng Việt chính thức; hỏi về thai kỳ, cho con bú, thuốc tiểu đường, bệnh thận; SCOFF là tùy chọn.
4. Hồ sơ: giới tính, tuổi, chiều cao, cân nặng, vòng eo, vòng cổ (tùy chọn), mức vận động trong công việc.
5. Mục tiêu và tốc độ thay đổi.
6. Lịch: số buổi mỗi tuần, số phút mỗi buổi, giờ hay tập.
7. Phòng gym: chọn thiết bị từ danh sách có sẵn, chỉnh được.
8. Kinh nghiệm tập và mức tạ hiện tại ở vài bài chính (tùy chọn).
9. Đặt kế hoạch "nếu… thì…" (ví dụ: nếu 6:30 gửi xe xong thì vào tập). Phần 4 đặt ở Cài đặt vì chủ dự án đã qua onboarding [Claude, Phần 4].
10. Hướng dẫn cài app ra màn hình chính và bật thông báo, ở Cài đặt [Claude, Phần 4]. Phím tắt Health bỏ cùng Phần 3.

### 7.2 Màn "Hôm nay"
- (bỏ cùng Phần 3) **Thẻ bối cảnh:** thời tiết và AQI, mức hồi phục, tối qua có uống rượu bia không. Từ đó ra quyết định cho hôm nay: *Bình thường / Nhẹ bớt / Nghỉ chủ động*, kèm nút "Vì sao?".
- (bỏ cùng Phần 3) **Kế hoạch ngoài trời hôm nay:** người dùng báo trước nếu hôm nay đá bóng, chạy hay có hoạt động ngoài trời khác, kèm giờ dự kiến. Nhờ vậy quy tắc nóng/AQI và quy tắc tránh buổi chân nặng hay plyometrics được áp dụng trước khi ra sân. **[Claude]**
- **Thẻ "Buổi tiếp theo":** nút bắt đầu buổi tập. Giáo án xoay vòng, không gắn với thứ trong tuần.
- **Thẻ chỉ tiêu:** calo và đạm hôm nay, béo/tinh bột/chất xơ, nút "Cân hôm nay", "Vì sao?", nút ẩn số. **[Chủ dự án 2026-10-28]**
- (bỏ cùng Phần 3) Lời nhắc check-in sáng nếu hôm đó chưa làm.
- Dòng "không bỏ 2 lần liền" (chỉ hiện khi hôm nay là ngày tập và vừa lỡ ngày tập dự kiến) và thẻ kế hoạch "nếu… thì…" [Claude, Phần 4].

### 7.3 Buổi tập
- Danh sách bài theo thứ tự. Mỗi hiệp ghi rõ "tạ đề xuất × số lần mục tiêu @ RIR".
- Làm xong hiệp nào thì tick hiệp đó, nhập số lần thực tế và "còn mấy lần nữa" (RIR). Bài có tạ bắt buộc chọn RIR (một chạm 0–5+) trước khi bấm Xong hiệp; bài tự trọng lượng và bật nhảy thì không bắt buộc **[Chủ dự án 2026-10-29]**. App dựa vào đó chỉnh tạ cho hiệp sau.
- Đồng hồ nghỉ tự chạy, màn hình được giữ sáng bằng Wake Lock.
- Đổi bài khi máy bận, khi không thích hoặc khi đau. Báo đau theo thang 0–10; chọn mức trên 0 thì hỏi thêm một câu "Đau này mới hay đã lâu?" (Đau mới hoặc khác lạ / Đau đã lâu, quen thuộc, không nặng thêm), lưu ở `set_logs.pain_kind` (null = chưa trả lời) **[Chủ dự án 2026-10-30]**.
- Nút dừng khẩn cấp: đau ngực, chóng mặt, khó thở bất thường thì dừng buổi và hiện số 115.
- Cuối buổi trả lời: độ nặng 1–10 (sRPE), buổi đó nhẹ, vừa hay nặng, có đau khớp không.
- Chạy offline hoàn toàn, có mạng thì đồng bộ.
- Hướng dẫn: muốn có nhịp tim từ AirPods thì bắt đầu một buổi tập trong app Fitness của Apple chạy song song. (bỏ cùng Phần 3)

### 7.4 Ghi thể thao khác
Đá bóng, cầu lông, chạy… Ghi loại môn, thời lượng và độ nặng 1–10.

### 7.5 Ghi món
Để sau, không làm trong v1.

Thứ tự mặc định, từ nhanh nhất:
1. Món hay ăn hoặc ăn gần đây: hai chạm là xong.
2. Gõ tiếng Việt tự nhiên (ví dụ "1 tô phở bò tái thêm trứng"). AI tách ra từng món, app khớp với kho món, người dùng xác nhận.
3. Chụp ảnh. AI đề xuất 3 món khả năng cao nhất và khẩu phần, người dùng bắt buộc xác nhận (S/M/L hoặc gram). App hiện khoảng sai số chứ không một con số đơn lẻ.
4. Quét mã vạch qua Open Food Facts, hoặc chụp nhãn dinh dưỡng.

Các điều chỉnh đi kèm:
- Dầu mỡ ít/vừa/nhiều, nước chấm, cách nấu (luộc, hấp, xào, chiên).
- Mâm cơm: số người ăn, phần của mình ở mỗi món (ít/vừa/nhiều), số chén cơm.
- Đồ uống: cà phê, trà sữa theo cỡ, % đường và topping.

### 7.6 Check-in sáng (khoảng 10 giây)
Bỏ cùng Phần 3 [brief 2026-10-29], trừ phần cân nặng của Phần 2.

Giờ ngủ và giờ dậy; chất lượng ngủ, mức mỏi cơ, mức mệt, mức căng thẳng (thang 1–5); tối qua có uống rượu bia không, bao nhiêu lon hoặc ly. Cân nặng buổi sáng là tùy chọn, khuyến khích ít nhất 4 ngày mỗi tuần. Phần 2 làm riêng phần cân nặng: một lần cân cho mỗi ngày theo giờ Việt Nam, cân lại trong ngày thì thay số cũ. **[Chủ dự án 2026-10-28]**

### 7.7 Check-in tuần (lần mở app đầu tiên từ thứ Hai, hoặc vòng lặp nền 07:00–11:00 thứ Hai — [Claude, Phần 2, Phần 4])
- Cân nặng theo xu hướng, vòng eo, mức duy trì ước tính theo xu hướng cân.
- Engine tính các thay đổi cho tuần mới: calo (tối đa ±150 kcal), khối lượng tập theo từng nhóm cơ, deload nếu đến hạn. Thay đổi tự áp dụng từ đầu tuần mới và hiện trong check-in kèm nút "Hoàn tác". Bỏ qua check-in thì thay đổi vẫn áp dụng, và 9router có hỏng thì phần này vẫn chạy. **[Claude]**
- Thời điểm: tính ở lần mở app đầu tiên từ thứ Hai 00:00 (+07), dùng cân tới hết Chủ nhật; tuần không mở app và Mac không thức sáng thứ Hai (07:00–11:00) thì không chỉnh bù. **[Claude, Phần 2]** Từ Phần 4, vòng lặp nền cũng tính dòng của tuần lúc 07:00–11:00 thứ Hai để gửi lời nhắc check-in; kết quả giống lần mở app đầu tiên vì chỉ dùng cân trước thứ Hai [Claude, Phần 4].
- Câu hỏi một chạm "Tuần qua bạn ăn so với chỉ tiêu thế nào?" (Ít hơn / Gần đúng / Nhiều hơn; không trả lời thì coi là gần đúng). Ít hơn hoặc nhiều hơn thì giữ chỉ tiêu và không dùng cân của tuần đó để chỉnh. Mức duy trì học được nằm trong ±15% ước tính theo công thức; chạm mép thì không hạ chỉ tiêu và nhờ người dùng kiểm tra lại **[Claude, Phần 2]**. Mép dưới luôn giữ; mép trên chỉ được vượt trong tuần người dùng trả lời "Gần đúng" (không trả lời thì vẫn dừng ở mép) **[Chủ dự án 2026-10-29]**. Khi mức duy trì học được chạm mép trên, lần nâng chỉ tiêu đó hiện như thay đổi của tuần nhưng không có nút Hoàn tác, vì hoàn tác sẽ trả lại thâm hụt lớn hơn **[Claude, Phần 2]**. Với mục tiêu tăng cân, ước tính dùng cho mép trên không thấp hơn ước tính ở cân lúc bắt đầu mục tiêu **[Claude, final review Phần 2]**. Không có trần ăn dư riêng: chỉ tiêu = mức duy trì đang dùng + chênh theo tốc độ, nên không mục tiêu nào bị giữ dưới mức duy trì học được (trần ăn dư 10% trên công thức đã giữ người tăng cân và Thể trạng đẹp dưới mức duy trì thật, xem audit CODE-1/CODE-2) **[Chủ dự án 2026-10-30 "bỏ mức trần"]**.
- Tóm tắt tập: khối lượng theo từng nhóm cơ so với dải mục tiêu, xu hướng e1RM, các bài đang chững.
- Phần 2 đặt các mục này trên màn "Kế hoạch tuần" (`/tuan-nay`): mức duy trì ước tính, thay đổi calo và Hoàn tác, câu hỏi ăn so với chỉ tiêu, buổi tập, set mỗi nhóm cơ và bài chính đang chững. Cân xu hướng, vòng eo và xu hướng e1RM nằm ở Hôm nay và Tiến độ. **[Claude, Phần 2]**
- AI chỉ viết phần nhận xét tiếng Việt, giải thích các thay đổi do engine tính ra. AI không tự đề xuất thay đổi. Nhận xét hiện dưới khối calo ở Tuần này. Chưa có nhận xét (AI chưa viết, đang hỏng, `users.ai_enabled` false, hay bộ số vừa đổi) thì hiện câu dự phòng cố định không có số; Ẩn số thì nhận xét bị ẩn [Claude, Phần 4].

### 7.8 "Vì sao?"
Thẻ đề xuất nào cũng có nút "Vì sao?". Bấm vào thấy: quy tắc nào đã chạy, số liệu của chính người dùng, 1–2 nguồn từ thư viện bằng chứng, và nhãn độ mạnh của bằng chứng.

### 7.9 Thói quen
- Kế hoạch "nếu… thì…": một kế hoạch hành động và một kế hoạch dự phòng, mỗi vế tối đa 120 ký tự, hiện mỗi ngày trên Hôm nay.
- "Không bỏ 2 lần liền": ngày tập dự kiến là ngày mà nếu không tập thì tụt sau nhịp đều (tới hết ngày đó cần min(⌊số buổi × thứ trong tuần / 7⌋, số buổi − 1) buổi); không gắn thứ cố định; tuần đạt số buổi − 1 thì không còn ngày lỡ (đếm buổi xong như chuỗi tuần; nhịp đều đếm ngày tập); tuần đầu của giáo án bắt đầu giữa tuần tính "thứ" từ ngày bắt đầu [Claude, final review Phần 4]; thứ Hai không bao giờ là ngày dự kiến; lỡ một ngày dự kiến thì không phạt, chuỗi tuần giữ nguyên, Hôm nay mời tập lại; không bao giờ đếm số lần lỡ.
- Ngày tối thiểu: nút "Buổi ngắn 25 phút", buổi đó vẫn tính. Dưới 45 phút, sau các bước cắt thường, mỗi bài phụ còn 1 hiệp rồi bỏ dần bài phụ từ cuối (giữ bài phụ đầu và bài chính) cho tới khi vừa 25 phút [Claude, final review Phần 4].
- Nhắc nhở: đúng ba loại do chủ dự án chọn [brief 2026-10-29]: cân 07:00–10:00 khi hôm nay chưa cân; check-in tuần thứ Hai 07:00–11:00 khi câu hỏi tuần chưa trả lời (thay nhắc cân của hôm đó); ngày tập trong 60 phút trước "Giờ hay tập" (đổi ở Cài đặt, mặc định 18:00). Tối đa 2 lời nhắc mỗi ngày, giờ im lặng 21:00–06:00 [Claude, Phần 4], không nhắc bù khi Mac ngủ qua giờ [Claude, Phần 4].

## 8. Bộ quy tắc (engine) và các con số mặc định

Công thức đầy đủ và nguồn trích dẫn nằm trong `docs/research/`. Dưới đây là các giá trị mặc định đã chọn.

### 8.1 Dinh dưỡng
- **RMR:** Mifflin-St Jeor là mặc định. Hiển thị thêm khoảng Mifflin/Henry/Ganpule để người Việt tham khảo. Chỉ dùng Katch-McArdle hoặc Cunningham khi có khối nạc (FFM) đáng tin.
- **Mức duy trì ban đầu (TDEE ban đầu):** `E0 = round(RMR Mifflin × PAL)`. PAL = kẹp trong [1,4; 2,1] của (nền theo công việc: ít vận động 1,5; nhẹ 1,65; vừa 1,85; nặng 2,1) + 0,025 × số buổi/tuần × số phút mỗi buổi / 60. Dải tham khảo = (nhỏ nhất, lớn nhất của ba phương trình Mifflin, Henry, Ganpule) × PAL, làm tròn 10. Cân dùng để tính là xu hướng ở lần cân gần nhất, chưa có thì lần cân gần nhất, chưa cân thì cân lúc đăng ký. **[Chủ dự án 2026-10-28]**
- **Mức duy trì theo xu hướng cân (thay cho TDEE thích nghi theo lượng ăn):** không có nhật ký ăn, nên lượng ăn được xấp xỉ bằng chỉ tiêu đã áp dụng. Mỗi tuần: độ dốc cân thô trong cửa sổ 28 ngày (hồi quy Huber, ρ = 7.700 kcal/kg); `Ehat = chỉ tiêu trung bình − 7.700 × độ dốc (kg/ngày)`; `E mới = E cũ + 0,4 × (Ehat − E cũ)`. Cần ≥ 8 lần cân trải ≥ 14 ngày, ≥ 4 lần cân trong 7 ngày gần nhất; bỏ 7 ngày sau một thay đổi chỉ tiêu lớn (> 300 kcal); khoảng trống > 7 ngày thì bắt đầu lại. Chưa đủ thì gắn nhãn "đang hiệu chỉnh" và giữ chỉ tiêu. **[Claude, Phần 2]**
- **Xu hướng cân:** EMA với α = 0,1, bắt đầu từ lần cân thứ 3 (trung bình 3 lần đầu), chỉ dùng để hiển thị. Số đo lệch quá max(2,5 kg; 3%) so với xu hướng thì bị loại, trừ khi người dùng xác nhận.
- **Tốc độ thay đổi** (% cân nặng mỗi tuần):
  - Giảm cân: mặc định 0,5%, trần 1,0%. Người BMI < 23 và eo/chiều cao < 0,47 (chưa có số eo thì BMI < 23 là đủ, để giới hạn an toàn không tắt khi thiếu số đo [audit COMPUTED-1]): tối đa 0,7% và thâm hụt không quá 500 kcal/ngày. BMI < 20 thì không thâm hụt: dưới 18,5 là thiếu cân (WHO GHO "Underweight among adults, BMI < 18.5"; WHO Expert Consultation 2004, Lancet, doi 10.1016/S0140-6736(03)15268-3, giữ mốc này cho người châu Á), còn 18,5 ≤ BMI < 20 là dải "BMI thấp" của Forge, nằm trong mức bình thường, được cùng mức an toàn nhưng không bao giờ bị gọi là "gầy" hay "thiếu cân" **[Chủ dự án 2026-10-30]**. Không có guideline tập luyện riêng cho người BMI thấp; mốc 20 là lựa chọn an toàn của chủ dự án, suy ra từ phân loại WHO và việc thâm hụt làm giảm tăng cơ (Murphy & Koehler 2022, doi 10.1111/sms.14075) **[Chủ dự án 2026-10-30]**. BMI tính từ cân hiện tại (xu hướng, rồi lần cân gần nhất, rồi cân lúc đăng ký), giống mọi chỗ khác. Khi cân tuột qua mốc 20 giữa tuần, màn chỉ tiêu (`targetsView`) giữ kcal ở mức duy trì và dòng tốc độ, đạm cũng đọc cân hiện tại (không còn nói "giảm 0,5%/tuần" hay đạm mức thâm hụt).
  - Tăng cân: theo hồ sơ, tối đa 0,5% (nâng cao 0,25%); không có trần ăn dư riêng, phần dư chỉ do tốc độ quyết định **[Chủ dự án 2026-10-30 "bỏ mức trần"]**.
  - Thể trạng đẹp: phần tập giống hệt tăng cân: ≥ 10 set/nhóm cơ/tuần và tăng tải đều [ACSM 2026, doi 10.1249/MSS.0000000000003897]; 1–3 RIR (ACSM chỉ nêu gần thất bại hoặc 2–3 RIR và nói chưa đủ bằng chứng để định lượng RIR) và mẫu giáo án không phụ thuộc mục tiêu là thiết kế của Forge **[Claude]**; không có mức tập "ở giữa" tăng và giảm **[Chủ dự án 2026-10-30]**. Chỉ phần ăn khác, và khác ở calo chứ không ở đạm: bằng chứng cho phép ăn duy trì hoặc thâm hụt nhẹ (dưới khoảng 500 kcal/ngày là suy luận từ Murphy & Koehler 2022, doi 10.1111/sms.14075; tổng quan Barakat 2020, doi 10.1519/SSC.0000000000000584, chỉ nói "tập tăng tiến + dinh dưỡng theo bằng chứng", không nêu mức năng lượng hay đạm). Đạm giống tăng cân: khuyến nghị chung cho người tập là 1,4–2,0 g/kg [Jäger 2017 (ISSN), doi 10.1186/s12970-017-0177-8]; Forge đặt 1,6 g/kg (Iraki 2019, doi 10.3390/sports7070154 là tổng quan cho vận động viên thể hình ăn dư, không dùng làm nguồn cho recomp). Forge chọn ăn ở mức duy trì và không đặt thâm hụt nhẹ **[Claude]**; code: `effectiveRate` = 0 và `macroTargets` 1,6 g/kg cho recomp.
  - Chênh mỗi ngày so với mức duy trì: `7.700 × tốc độ × cân / 100 / 7` kcal.
- **Đạm:** tập tạ ở mức duy trì hoặc ăn dư: 1,6 g/kg (khuyến nghị chung tới 2,2 g/kg; Forge không đặt mức trên 1,6 khi không thâm hụt). Đang thâm hụt: 2,0 g/kg; người BMI < 23 và eo/chiều cao < 0,47 đang thâm hụt: 2,4 g/kg. Chia ít nhất 3–4 bữa, mỗi bữa khoảng 0,4 g/kg.
- **Béo, tinh bột, chất xơ, rượu:** béo = max(27% năng lượng; 0,5 g/kg) (khuyến nghị chung 20–35% năng lượng). Tinh bột là phần còn lại. Chất xơ 14 g mỗi 1.000 kcal. Rượu tính 7 kcal/g.
- **Giới hạn điều chỉnh:** chỉ tiêu calo đổi tối đa ±150 kcal mỗi tuần (thay đổi dưới 50 kcal thì giữ). Thâm hụt không quá min(25% mức duy trì, 750 kcal), đo trên mức lớn hơn giữa mức duy trì đang dùng và ước tính theo công thức. Mức duy trì học được nằm trong ±15% ước tính theo công thức (xem 7.7). **[Claude, Phần 2]**
- **Sàn an toàn:** 1.200 kcal (nữ) và 1.500 kcal (nam); sàn luôn thắng mọi giới hạn khác. Cảnh báo hiển thị (không chặn): giảm nhanh hai tuần liền (> 1,5%/tuần, > 1,0% khi BMI < 20), ba tuần liền ở đúng mức sàn, và khi chọn giảm cân mà BMI < 20 thì nói rõ chỉ tiêu đang giữ ở mức duy trì.
- **Chỉ số cơ thể:** BMI theo ngưỡng của Bộ Y tế (2022): 18,5 / 23 / 25, thêm dải "BMI thấp" 18,5–19,9 của Forge trong mức bình thường **[Chủ dự án 2026-10-30]**. BMI hiển thị được cắt (không làm tròn lên) tới 1 chữ số thập phân, để số hiển thị, tên dải và luật thâm hụt luôn khớp (19,99 hiện 19,9 "thấp", không hiện 20,0) **[Claude]**. Tỉ lệ eo/chiều cao (WHtR) nên dưới 0,5. % mỡ chỉ hiện dưới dạng khoảng, tính từ Navy và RFM theo số đo thước dây, không bao giờ là một con số duy nhất (để sau, không làm trong Phần 2).
- **Không cộng calo hoạt động của Apple vào chỉ tiêu ăn.**

### 8.2 Tập tạ
- **Mẫu giáo án theo số buổi:**
  - 4 buổi: Thân trên / Thân dưới × 2.
  - 5 buổi: Thân trên, Thân dưới, Đẩy, Kéo, Chân.
  - Có thêm mẫu 2, 3 và 6 buổi cho người quen.
- **Khối lượng mỗi tuần,** tính bằng set phân số (cơ chính 1,0, cơ phụ 0,5):
  - Người mới và trung cấp: 10–16 set/nhóm cơ/tuần. Nâng cao: 12–20. ACSM 2026 (Currier et al., MSSE 58(4):851–872, doi 10.1249/MSS.0000000000003897) thấy phì đại tăng từ ≥ 10 set/nhóm cơ/tuần và không có ngoại lệ theo trình độ, nên người mới nhận cùng số set với trung cấp (trước đây 6–10) **[Chủ dự án 2026-10-30]**. Người mới chỉ khác ở mức tạ: hiệp thử tạ ở RIR 3 rồi double progression, đúng ý ACSM "người mới có thể bắt đầu tải thấp rồi tăng dần"; không có bậc tăng số set riêng **[Claude]**.
  - Set mỗi tuần của người mới (bằng trung cấp) cho nhóm cơ lớn, theo ước tính phút của builder: ul4 ở 60/75/90 phút: ngực 10, xô 12, lưng trên 11, đùi trước 12, đùi sau 12, mông 12, vai giữa 10. ulppl5 ở 60/75/90 phút: 10 / 12 / 11,5 / 11 / 11 / 12 / 10,5. Ở 45 phút không mẫu nào đủ 10 cho mọi nhóm cơ lớn (ul4: 9 / 9 / 7,5 / 9 / 9 / 10 / 4; ulppl5: 10 / 11 / 10,5 / 9 / 9 / 10 / 7,5), và buổi tập ghi lý do volume.band cho từng nhóm cơ thiếu **[Claude]**.
  - **[Claude]** Nhóm cơ nhỏ (tay trước, tay sau, vai sau, bắp chân, bụng) có sàn 6 set, trần theo level. Lý do: các nhóm này nhận nhiều set gián tiếp (0,5) từ bài đa khớp, và buổi 60 phút không đủ chỗ cho sàn của nhóm cơ lớn. Đây là thỏa hiệp vì thời gian, không phải bằng chứng: ACSM 2026 (Currier et al., MSSE 58(4):851–872, PMID 41843416) cho ≥ 10 set/nhóm cơ/tuần là mức giúp phì đại tốt hơn và không miễn cho cơ nhỏ. Vì vậy ul4 người mới và trung cấp có bài tay riêng (2 set mỗi buổi thân trên), giữ ở 75–90 phút; ở 60 phút đó là bài bị bỏ đầu tiên và buổi tập ghi lý do volume.band [audit EVIDENCE-1].
  - Nhóm cơ ưu tiên +4 set, trần mềm 25, trần cứng 30.
  - Mỗi nhóm cơ ít nhất 2 lần/tuần, tối đa 10 set/nhóm cơ trong một buổi.
- **Số lần và RIR:**
  - Bài đa khớp: 6–10 lần @ RIR 1–3.
  - Bài đơn khớp: 10–20 lần @ RIR 0–2; riêng bắp chân và vai giữa 12–25 lần.
  - RIR tối thiểu theo loại bài: loại A (tạ tự do chịu tải dọc cột sống hoặc cần người đỡ) ≥ 2; loại B ≥ 1; loại C (máy, cáp, đơn khớp) 0–2.
- **Thời gian nghỉ:** bài đa khớp 2–3 phút, bài đơn khớp 60–120 giây.
- **Tuần hiệu chỉnh:** lấy mức tạ người dùng khai báo, hoặc hiệp đầu tập ở khoảng RIR 3. Từ đó tính e1RM bằng Epley có hiệu chỉnh theo RIR, chỉ dùng các hiệp ≤ 10–12 lần.
- **Chỉnh tải trong buổi:** RIR thực tế lệch mục tiêu từ 2 trở lên thì chỉnh khoảng 2,5% cho mỗi đơn vị RIR ở hiệp sau.
- **Tăng tải:** dùng double progression. Khi mọi hiệp đều chạm đỉnh dải số lần với RIR ≥ mục tiêu, buổi sau tăng một bước tạ nhỏ nhất máy cho phép. Nếu bước đó lớn hơn 10% mức tạ đang dùng thì tăng số lần trước.
- **Chững:** e1RM không tăng ≥ 1% qua ít nhất 3 lần tập trong ít nhất 14 ngày, với mức tuân thủ ≥ 80%; mức tăng đo bằng đường thẳng khớp ln(e1RM) qua cả cửa sổ, không so điểm với điểm, để 1 lần lặp (~2,5% e1RM) hay bước tăng tạ của double progression không bị coi là chững [audit CODE-3]. Khi chững, xử lý lần lượt: kiểm tra hồi phục và ăn uống → giảm tạ 10% → đổi biến thể bài → deload. Khi mục tiêu là giảm cân, e1RM đi ngang là thành công: không giảm tạ, không đổi bài. Chỉ khi cả 3 lần tập gần nhất thấp hơn trung vị các lần tập trước đó ít nhất 5% thì giảm tạ 10%, và không đổi bài **[Claude, Phần 2]**.
- **Deload:** sau 4–6 tuần (trung cấp) hoặc khi bị kích hoạt. Giảm 30–50% số set, RIR +2, giữ nguyên bài và tần suất.
- **Đổi bài:** chấm điểm theo kiểu chuyển động, cơ chính và cơ phụ, thiết bị có sẵn, độ khó kỹ thuật, cờ đau. Đổi xong thì tính lại mức tạ và bắt đầu ở RIR 3.
- **Plyometrics:** đặt ở đầu buổi thân dưới, liều thấp đến vừa, 2 buổi/tuần **[Claude]**. Khi buổi quá giờ, bỏ khối bật nhảy trước khi cắt bài phụ (bụng, bắp chân, vai) xuống dưới 2 hiệp, vì bật nhảy không tính vào khối lượng **[audit COMPUTED-2]**. Bỏ vào ngày sau trận đá bóng.
- **Kết hợp thể thao:** tránh buổi chân nặng trong khoảng 24 giờ sau một trận đấu hoặc một lần chạy dài. Nếu cùng ngày có cả tạ và cardio thì tập tạ trước.
- **Nghỉ lâu:** nghỉ ≥ 14 ngày thì tuần đầu quay lại giảm tạ 10%, RIR +1. Nghỉ ≥ 28 ngày thì 2 tuần đầu giảm tạ 20% và giảm 30% khối lượng.
- **Đau, theo kiểu đèn giao thông:** 0–2 xanh, tập tiếp. 3–5 vàng, giữ tạ, không tăng. Trên 5, hoặc sáng hôm sau đau hơn, hoặc tăng dần qua các tuần: đỏ, giảm tải hoặc đổi bài.
- **Đau cấp và đau mạn tách riêng** **[Chủ dự án 2026-10-30]**:
  - Đau mới (mới chấn thương, sưng, đau tăng dần, tê hay yếu, đau nhói): ở bất kỳ mức nào, nhóm cơ chính của bài bị đánh dấu 7 ngày và builder chọn bài không dùng chính nhóm cơ đó (`pain.skip_muscle`); màn báo đau khuyên đổi bài và đi khám bác sĩ hoặc chuyên viên vật lý trị liệu. Thay bài hoặc tránh bài và chuyển tới chuyên gia là thực hành chuẩn, chưa có nguồn trong phiên rà soát **[Claude]**. Trong buổi, khi báo đau mới thì danh sách đổi bài bỏ mọi bài có cùng nhóm cơ chính với bài đang đau (và với nhóm cơ đã báo đau mới trước đó trong buổi); nếu không còn bài nào thì có nút "Bỏ bài này" (bỏ các hiệp còn lại, đánh dấu bài xong, ghi cơn đau); các bài sau cùng nhóm cơ được đánh dấu trên danh sách bài **[Claude]**. Nút dừng khẩn cấp và số 115 giữ nguyên.
  - Đau đã lâu, ổn định: không đánh dấu nhóm cơ, giữ bài và chỉnh: 3–5 giữ tạ; trên 5 buổi sau giảm khoảng 10% tạ (làm tròn xuống bước tạ), rồi double progression đưa tạ lên lại từng bước (`pain.chronic`); trong buổi gợi ý giảm tạ, làm biên độ ngắn hơn hoặc đổi kiểu bài, giữ đau ở mức chịu được [Smith 2017, BJSM, doi 10.1136/bjsports-2016-097383, PMID 28596288: 7 RCT, 385 người, bài tập cho phép đau nhỉnh hơn ngắn hạn (ES −0,27), trung và dài hạn như nhau]. Quy tắc "đau về mức thường trong khoảng 24 giờ" là quy tắc thực hành, không có nguồn **[Claude]**; mốc 10% và ngưỡng 3/5 là lựa chọn của Forge **[Claude]**. Có trần: đau đã lâu từ 8/10 trở lên không còn là "chịu được" (Smith 2017 chỉ ủng hộ đau chấp nhận được), nên coi như đau mới: đánh dấu nhóm cơ 7 ngày, khuyên đi khám, không đưa "Giảm 10%" (`CHRONIC_PAIN_CEILING` = 8, một lựa chọn an toàn của Forge, không có nguồn) **[Claude]**. Lần giảm 10% vì đau cộng dồn với hệ số quay lại sau nghỉ (×0,8): đau và nghỉ lâu là hai lý do độc lập, cả hai đều làm tạ nhẹ đi **[Claude]**. Lần giảm có chủ đích này (và lần giữ tạ vì đau) bắt đầu lại cửa sổ chững, nên e1RM thấp hơn sau đó không bị coi là "chững" **[Claude]**.
  - Chưa trả lời (và mọi log trước câu hỏi này): giữ luật cũ, tức đỏ (trên 5) thì đánh dấu nhóm cơ như đau mới, để phía an toàn thắng **[Claude]**.

### 8.3 Hồi phục và bối cảnh
Bỏ cùng Phần 3 [brief 2026-10-29]. Từ Phần 1 chỉ còn sRPE cuối buổi cho deload phản ứng; Forge không có đèn hồi phục.

- **Tải buổi tập** = sRPE (1–10) × số phút. Hiển thị xu hướng 7 ngày và 42 ngày. Không dùng ACWR, không hiện "% nguy cơ chấn thương".
- **Đèn hồi phục:** tính từ check-in sáng, so với mức nền của chính người dùng trong 14–28 ngày.
  - Xanh: tập như kế hoạch.
  - Vàng: giảm 10–30% khối lượng, hoặc giữ tạ không tăng.
  - Đỏ: buổi nhẹ hoặc nghỉ chủ động.
- **Rượu bia tối qua:** từ khoảng 40 g cồn trở lên, hoặc uống xong chưa đến 8 giờ trước buổi tập, thì buổi đó thành buổi nhẹ: không thử kỷ lục, giảm 20% khối lượng.
- **Phòng gym không máy lạnh:** hồ sơ phòng gym có mục "có máy lạnh không". Nếu không có máy lạnh và WBGT cao, app nhắc nghỉ lâu hơn và uống nước, nhưng không tự hạ buổi tập. **[Claude]**
- **Nóng:** lấy dự báo theo giờ của Open-Meteo cho vị trí người dùng, tính WBGT (mô hình Liljegren). Buổi ngoài trời khi WBGT ≥ 27,9 °C thì rút ngắn, dời giờ (mùa nóng ở Đà Nẵng ưu tiên 5:00–7:30) hoặc chuyển vào trong nhà.
- **AQI (thang US):** 101–150 thì giảm cường độ ngoài trời. Từ 151 trở lên thì chuyển vào trong nhà.
- **Bước chân** (nếu có từ Phím tắt): mục tiêu tăng dần 750–1.000 bước mỗi tuần, cho đến 8.000–10.000 bước.

### 8.4 Ghi món
Để sau, không làm trong v1.

- **Bốn lớp dữ liệu,** mỗi dòng ghi rõ nguồn, phương pháp, giấy phép và ngày:
  - L0, nguyên liệu tính trên 100 g: Viện Dinh dưỡng (chỉ dùng riêng), USDA FDC (CC0), MEXT, CIQUAL.
  - L1, món ăn: công thức, khẩu phần chuẩn, hệ số S/M/L.
  - L2, đồ đóng gói: Open Food Facts (mã 893…) và nhãn chụp.
  - L3, món riêng của từng người.
- **Seed v1 khoảng 200 món,** chọn theo tần suất ăn:
  - Bún, phở, mì: khoảng 60 món.
  - Cơm và các món cơm bình dân: khoảng 40.
  - Bánh, xôi, cháo: khoảng 25.
  - Đồ uống: khoảng 25.
  - Chè, ăn vặt: khoảng 20.
  - Đồ ăn của người tập gym: khoảng 30.
  - Ưu tiên món Đà Nẵng trước: mì Quảng, bún chả cá, bánh xèo…
- **Phân vai:** AI chỉ chọn món (theo ID) và khẩu phần. Engine tính dinh dưỡng. Người dùng luôn là người xác nhận. Nhập bằng ảnh thì khoảng sai số hiển thị là ±35% khi mới chỉ có ảnh, ±20% khi đã xác nhận món, ±15% khi đã xác nhận khẩu phần.
- **Món ngoài kho:** AI ghép món từ các nguyên liệu L0, tìm qua công cụ tìm nguyên liệu, kèm số gram ước tính. Engine tính dinh dưỡng, người dùng xác nhận, món được gắn nhãn "ước tính" với khoảng sai số ±35%. Bấm "Lưu thành món của tôi" là tạo được món L3. Cũng có thể nhập tay: tên món kèm nguyên liệu, hoặc chép số trên nhãn. **[Claude]**
- **Quy tắc seed:** mỗi món cần ít nhất một nguồn có ghi chép, ví dụ công thức có gram hoặc bảng chính thức. Món chưa tìm được nguồn thì dùng tạm bản phân rã do AI soạn, nhưng phải gắn nhãn "chưa kiểm chứng", dùng khoảng sai số rộng hơn, và đưa vào hàng chờ để chủ dự án cân kiểm tra. **[Claude]**
- **Nguồn nguyên liệu:** giá trị gốc lấy từ dữ liệu mở (USDA FDC, MEXT, CIQUAL, IFPRI). Dữ liệu Viện Dinh dưỡng chỉ dùng riêng để đối chiếu, không hiện cho người khác. Nếu sau này xin được phép thì chỉ cần đổi bảng nguồn, không phải làm lại pipeline. **[Claude]**
- **Chỉ số theo dõi:**
  - Nhóm 1, luôn hiện: calo và đạm.
  - Nhóm 2, hiện kèm % độ phủ dữ liệu: chất xơ, natri, đường tự do, cồn.
  - Không theo dõi vi chất.
- **Hiệu chỉnh cá nhân trong tháng đầu:** cân 20–30 bữa hay ăn để chỉnh khẩu phần mặc định. Phần này tùy chọn.

### 8.5 Check-in tuần
- Như mục 7.7.
- Không có cảnh báo chững riêng: bộ chỉnh tuần là phản ứng với chững. Tuần đặc biệt (Tết, đám cưới): trả lời "Nhiều hơn" (hoặc "Ít hơn") ở câu hỏi "Tuần qua bạn ăn so với chỉ tiêu thế nào?" thì Forge giữ chỉ tiêu và bỏ các lần cân của tuần đó khỏi mọi lần chỉnh sau. Không trả lời thì các lần cân đó vẫn nằm trong cửa sổ 28 ngày (Huber chỉ giảm ảnh hưởng của vài ngày lệch). **[Claude, Phần 2]**

### 8.6 "Vì sao?" và thư viện bằng chứng
- Thư viện 106 thẻ: 43 thẻ quy tắc (mỗi `rule_id` một thẻ) và 63 thẻ kiến thức (`edu.*`) mở từ mục "Đọc thêm" và màn "Thư viện Vì sao?". Mỗi thẻ: tóm tắt tiếng Việt tự viết, các con số chính, DOI hoặc PMID, nhãn độ mạnh. Không có tóm tắt tiếng Anh [Claude, Phần 4]. 6 thẻ chỉ nêu chính sách hay ngưỡng của Forge (nguồn `forge()`, nhãn "Ngưỡng tự đặt", không DOI/PMID) và không tính vào mốc 100 thẻ có nguồn; 100 thẻ còn lại có DOI hoặc PMID đã kiểm [Claude, final review Phần 4].
- Mỗi khuyến nghị lưu `rule_id` trong `Reason`; nguồn của nó là nguồn của thẻ ứng với `rule_id` đó; không có bảng `recommendations` [Claude, Phần 4].
- AI chỉ trả lời dựa trên thư viện này. Không có nguồn thì AI phải trả lời "chưa có nguồn" (AI trả lời câu hỏi tự do: để sau).

### 8.7 An toàn
Safety Engine được làm trước mọi lời gọi AI.
- Chỉ người từ 18 tuổi.
- Sàng lọc theo logic ACSM 2015.
- Nếu kết quả sàng lọc khuyên hỏi bác sĩ: app hiện thông báo; người dùng tự xác nhận đã được bác sĩ đồng ý thì dùng bình thường. (Không ghi sổ đồng ý: bỏ cùng Phần 5 [Chủ dự án 2026-10-29].) **[Claude]**
- Thai kỳ hoặc đang cho con bú: không có chỉ tiêu thâm hụt calo. Dùng insulin hoặc sulfonylurea: không thâm hụt quá mức nhẹ (mức nhẹ = giảm tối đa 0,25% cân nặng mỗi tuần); giới hạn này luôn áp khi dùng insulin hoặc sulfonylurea; nút "Bác sĩ đã đồng ý" của Phần 1 là xác nhận cho tập luyện, không gỡ giới hạn này. Có bệnh thận: đạm tối đa 0,8 g/kg (KDIGO 2024: bệnh thận mạn giai đoạn 3–5 chưa lọc máu); mức phù hợp, nhất là khi đang lọc máu, do bác sĩ quyết định. **[Claude]**
- SCOFF là tùy chọn. Nếu có dấu hiệu rối loạn ăn uống thì gợi ý bật chế độ ẩn số.
- Sàn calo như mục 8.1.
- Dừng khẩn cấp và hiện số 115 như mục 7.3.
- Không chẩn đoán, không khuyên dùng thuốc.
- Thực phẩm bổ sung chỉ nhắc tới loại an toàn (creatine, whey, caffeine), không đề cập chất cấm (PED).
- Câu chữ trong app: "hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế".
- Không dùng màu đỏ kiểu "vượt calo". Màn hình nào nhiều số cũng có nút ẩn số.

## 9. Lớp AI

- **Nguyên tắc "engine tính, AI giải thích":**
  - Mọi con số hiển thị đều đến từ engine hoặc database.
  - AI chỉ chọn ID món ăn hoặc ID nguyên liệu (kèm số gram) qua structured output. AI không chọn bài tập.
  - Server kiểm tra ID có tồn tại không, khẩu phần và số gram có nằm trong khoảng hợp lý không. Sai thì cho AI sửa, tối đa 2 vòng.
  - Mỗi người dùng có công tắc AI riêng, ghi vào sổ đồng ý. Tắt thì mọi tính năng AI bị ẩn, còn lại chỉ tiêu, cân và tập; ghi món (bằng tay hay từ kho món) để sau, không làm trong v1. (Công tắc riêng từng người thuộc Phần 5, đã bỏ [Chủ dự án 2026-10-29]; cột `users.ai_enabled` có sẵn, mặc định true, không có giao diện.) **[Claude]**
- **Việc AI làm:**
  - Tách món từ câu tiếng Việt.
  - Đề xuất món từ ảnh.
  - Đọc nhãn dinh dưỡng.
  - Nhận xét tuần.
  - Trả lời "Vì sao?" và câu hỏi ngắn, dựa trên dữ liệu của chính người dùng và thư viện bằng chứng.
  - App không lấy chat làm giao diện chính.
- **Đường gọi model ([Chủ dự án] + [Claude]):**
  - Mọi lời gọi đi từ server qua 9router, theo endpoint kiểu OpenAI.
  - Model cho từng việc đọc từ cấu hình.
  - **[Claude]** Mặc định dùng model Gemini qua 9router. Không dùng các model `cc/` (gói Claude) để phục vụ người khác, vì điều khoản của Anthropic cấm việc này.
- **Giảm dữ liệu gửi đi:**
  - Chỉ gửi số liệu tổng hợp theo ngày hoặc tuần.
  - Ảnh món ăn được bỏ EXIF và thu về khoảng 1.000 px.
  - Không gửi dữ liệu định danh.
- **Đánh giá chất lượng:**
  - Bộ đánh giá tách món từ chữ làm cùng ghi món (để sau). Bộ này sinh từ chính kho món (câu mô tả ↔ món và khẩu phần đã biết), nên không cần cân. **[Claude]**
  - (Để sau, cùng ghi món) Ghi món bằng ảnh ra mắt với nhãn "thử nghiệm": bắt buộc xác nhận, khoảng sai số rộng.
  - Bộ ảnh tự cân 20–50 bữa là tùy chọn. Khi chủ dự án có thời gian thì dùng nó để chỉnh khẩu phần mặc định và chọn model.
  - Bộ golden khoảng 60 ca: dinh dưỡng, tập, an toàn, chất lượng tiếng Việt (để sau; Phần 4 kiểm câu AI bằng `acceptNote`).
  - Đổi prompt hay đổi model là chạy lại.
- **Khi Mac ngủ, tắt hoặc 9router hỏng:**
  - Mọi phần không dùng AI vẫn chạy đủ, gồm chỉ tiêu, cân, tập, check-in (ghi món để sau, không làm trong v1). Thay đổi hằng tuần do engine tính nên vẫn được áp dụng.
  - Các nút AI hiện trạng thái "AI đang nghỉ".
  - Nhận xét tuần được viết bù khi AI có lại: mỗi lần thử cách nhau ít nhất 60 phút, tối đa 6 lần cho một bộ số; bộ số đổi thì viết lại ngay [Claude, Phần 4]. **[Claude]**

## 10. Apple Health qua Phím tắt iOS

Bỏ cùng Phần 3 [brief 2026-10-29].

- Mỗi người dùng tự cài một Phím tắt; app đưa link iCloud kèm hướng dẫn. Phím tắt chạy bằng tự động hóa cá nhân mỗi ngày, cũng bấm chạy tay được. Nó gọi "Tìm mẫu sức khỏe", rồi POST JSON tới `/ingest/health` kèm token Bearer riêng của người đó.
- Dữ liệu lấy về: bước chân, quãng đường đi bộ và chạy, năng lượng hoạt động, các mẫu nhịp tim, nhịp tim lúc nghỉ, HRV, giấc ngủ, cân nặng (ba thứ cuối chỉ khi có).
- Phím tắt không lấy được đối tượng "buổi tập" của Apple. App tự khớp các mẫu nhịp tim với khung thời gian của buổi tập đã ghi trong Forge.
- Đồng bộ là best-effort. Ingest phải idempotent: UNIQUE theo (metric, start, end, source). App hiện "đồng bộ lần cuối".
- Về sau, khi cần đồng bộ tự động hoặc nhịp tim trực tiếp, thì bọc Capacitor (cần Xcode). Endpoint giữ nguyên.

## 11. Kiến trúc và tech stack ([Claude])

- **Monorepo pnpm:**
  - `apps/web`: PWA.
  - `apps/api`: Hono.
  - `packages/engine`: các quy tắc viết bằng TypeScript thuần, có unit test, dùng chung cho web, API và bản native sau này.
  - `packages/db`: schema và migration Drizzle.
  - `packages/content`: dữ liệu seed gồm bài tập, món ăn, thẻ bằng chứng và bản dịch.
- **Web:**
  - Vite, React 19 dạng SPA, TanStack Router.
  - Tailwind 4 cùng Konsta UI để có giao diện kiểu iOS. Biểu đồ vẽ bằng SVG inline, không thêm thư viện.
  - vite-plugin-pwa để có service worker và cài được ra màn hình chính.
  - Dexie (IndexedDB) kèm hàng đợi outbox cho chế độ offline.
  - Build ra file tĩnh, để sau bọc Capacitor được.
- **API:**
  - Hono, Drizzle, Postgres 18, chạy trong Docker Compose trên Mac của chủ dự án.
  - Web Push: payload Declarative Web Push (iOS 18.4+), `push-sw.js` dự phòng nạp qua `workbox.importScripts`; khóa VAPID trong `~/.config/forge/forge.env`.
  - Vòng lặp 5 phút trong tiến trình API cho nhắc nhở và nhận xét tuần; không cron [Claude, Phần 4].
- **Đăng nhập:** lời mời cộng passkey (WebAuthn). Mọi truy vấn đều giới hạn theo `user_id` (Postgres RLS hoặc ràng buộc ở tầng truy vấn).
- **Triển khai:**
  - Docker Compose.
  - Công khai qua Tailscale Funnel bằng một node Tailscale riêng tên `forge`, chạy dạng container sidecar. Địa chỉ là `forge.<tailnet>.ts.net`; TLS do Tailscale cấp, không cần Caddy. **[Claude]**
  - Lý do dùng node riêng: tên miền không đổi khi đổi máy chạy. Passkey, thông báo và Phím tắt đều gắn với tên miền này.
  - **[Chủ dự án]** Máy chạy server là Mac của chủ dự án. API, Postgres và node `forge` chạy trong Docker; 9router chạy trên máy host, API gọi qua `host.docker.internal`.
  - Vận hành trên Mac **[Claude]**:
    - Giữ máy thức bằng Amphetamine (đã cài). Nếu gập máy thì phải cắm sạc và để chế độ clamshell.
    - Docker và 9router tự bật cùng máy.
    - Mỗi đêm `pg_dump` được mã hóa rồi chép ra ngoài máy (iCloud Drive hoặc ổ ngoài), giữ 30 ngày.
    - Có trang `/health` để kiểm tra nhanh tình trạng.
  - Sau này nếu cần chạy liên tục, chuyển cả stack sang VPS. Địa chỉ giữ nguyên vì node `forge` chuyển theo.
- **Giao diện:** tông sáng, nền ấm, màu nhấn là cam lửa của icon. Tránh tím và indigo. Font Be Vietnam Pro.

## 12. Các thực thể dữ liệu chính

`users`, `invites`, `consents`, `profiles` (mục tiêu, tốc độ), `screenings`, `user_equipment` (Phần 1; `gyms` để sau), `declared_loads` (mức tạ tự khai), `exercises` (kèm `exercise_i18n`, `exercise_media` có giấy phép, đồ thị thay thế), `programs` và `mesocycles`, `sessions` (kế hoạch và đã tập), `set_logs` (tạ, số lần, RIR, đau, bài đổi), `sport_sessions` (môn, thời lượng, sRPE), `checkins_daily`, `checkins_weekly`, `body_measurements` (cân, eo, cổ), `foods` (nguyên liệu, món, đồ đóng gói, món riêng), `food_logs` và `food_log_items` (khẩu phần, điều chỉnh, độ tin cậy), `health_samples` (đã chuẩn hóa), `context_snapshots` (thời tiết, AQI), `recommendations` (`rule_id`, `evidence_ids`, dữ liệu đầu vào), `evidence_cards`, `push_subscriptions`, `ai_calls` (việc, model, số token, chi phí).

**[Claude, Phần 2]** Phần 2 thêm `weigh_ins` (một dòng mỗi ngày địa phương), `energy_targets` (chỉ tiêu, mức duy trì, kết quả check-in tuần, Hoàn tác), `intake_reports` (tự báo ăn so với chỉ tiêu, một dòng mỗi tuần) và `waist_logs` (vòng eo, một số đo mỗi ngày địa phương). `profiles.waist_cm` chỉ còn là số lúc đăng ký; `body_measurements` (vòng cổ), `checkins_*`, `foods`, `food_logs*` để sau.

**[Claude, Phần 4]** `push_subscriptions` (một dòng mỗi endpoint), `push_log` (một dòng mỗi người, loại nhắc, ngày địa phương), `weekly_notes` (nhận xét tuần, khóa theo bộ số), `if_then_plans` (kế hoạch hành động và dự phòng). `consents`, `checkins_daily`, `health_samples`, `context_snapshots`, `recommendations`, `ai_calls` để sau hoặc bỏ cùng Phần 3/5.

**[Claude, Phần 1]** `user_equipment` là một phòng tập cho mỗi người; `gyms` để sau. `exercises`, `exercise_i18n` và `evidence_cards` là dữ liệu có version trong `packages/content`, không phải bảng. Bảng phiên đăng nhập là `auth_sessions`, tách khỏi `sessions` (buổi tập).

## 13. Quyền riêng tư, bảo mật, pháp lý

Xuất/xóa dữ liệu, sổ đồng ý và trang "Nguồn & giấy phép": để dành (§16) cùng Phần 5, đã bỏ [Chủ dự án 2026-10-29].

- Mã hóa khi truyền và khi lưu. Backup mã hóa. Nhật ký ai đã truy cập dữ liệu nhạy cảm. Người dùng tự xuất (JSON, CSV) và tự xóa dữ liệu của mình.
- Sổ ghi nhận đồng ý: ai đồng ý gì, lúc nào, gồm cả việc dữ liệu đi qua AI bên thứ ba. App có thông báo rõ là có dùng AI.
- Trang "Nguồn & giấy phép" tự sinh: Open Food Facts (ODbL), USDA, Viện Dinh dưỡng, ảnh CC-BY-SA, Open-Meteo (CC BY 4.0).
- Trước khi mời người quen dùng, chủ dự án cần quyết cách đáp ứng Luật 91/2025 (xem mục 17).

## 14. Lộ trình theo phần (phần nào xong dùng phần đó)

- **Phần 0 — Nền móng:** repo, monorepo, CI, Postgres, khung API, khung PWA và icon, đăng nhập bằng lời mời và passkey, node Tailscale `forge` kèm Funnel cho địa chỉ HTTPS cố định, kết nối tới 9router trên Mac, thử trên iPhone.
- **Phần 1 — PT cốt lõi:** onboarding; thư viện bài tập tiếng Việt (khoảng 120–200 bài cốt lõi); engine tập (mẫu giáo án, khối lượng, RIR, e1RM, double progression, đổi bài, đau, deload); màn "Buổi tiếp theo" và màn tập chạy offline; ghi thể thao khác; "Vì sao?" cho phần tập.
- **Phần 2 — Mục tiêu và tiến độ:** chỉ tiêu calo/đạm (RMR, PAL, macro, sàn, giới hạn sàng lọc), cân buổi sáng và xu hướng, check-in tuần tự chỉnh calo theo xu hướng cân (kèm câu hỏi ăn so với chỉ tiêu), nhật ký vòng eo, màn Tuần này, màn Tiến độ; RIR bắt buộc cho bài có tạ; giảm cân mà giữ sức không tính là chững.
- **Phần 3 — Hồi phục và bối cảnh:** **Đã bỏ** [Chủ dự án 2026-10-29]; các mục chuyển vào §16.
- **Phần 4 — Tự điều chỉnh và thói quen:** nhận xét AI cho check-in tuần; thư viện 106 thẻ bằng chứng và màn thư viện; ba thông báo đẩy; kế hoạch "nếu… thì…"; "không bỏ 2 lần liền" và buổi ngắn 25 phút. Điều chỉnh khối lượng tập hằng tuần theo dữ liệu: để sau [Claude 2026-10-29], xem §16.
- **Phần 5 — Mở cho người quen:** **Đã bỏ** [Chủ dự án 2026-10-29]; các mục chuyển vào §16.

## 15. Đo thành công

- Sau 4 tuần và 8 tuần, chủ dự án vẫn mở app hằng ngày.
- Chỉ số gián tiếp:
  - Tập đủ ≥ 4 buổi/tuần.
  - e1RM ở các bài chính tăng.
  - Cân ≥ 4 ngày/tuần.
  - Không bỏ check-in tuần nào.
- RIR thực tế bám RIR mục tiêu trong khoảng ±1. Đây là chỉ báo cho thấy bài tập không bị "nhẹ quá".

## 16. Để dành cho các bản sau

- Bọc Capacitor để đọc HealthKit trực tiếp; Apple Watch hoặc đai ngực; nhịp tim trực tiếp khi tập.
- Đếm số lần và nhận xét form bằng camera.
- Chế độ nhậu, chế độ Tết, thi đua bạn bè qua Zalo, giọng nói tiếng Việt.
- Lên thực đơn theo ngân sách VND.
- Nhận diện thiết bị gym từ ảnh.
- Đo HRV bằng camera.
- Nhập lịch sử Apple Health từ file `export.xml`.
- Phần 3 (bỏ 2026-10-29): check-in sáng, sRPE dùng cho đèn hồi phục (sRPE cuối buổi của Phần 1 cho deload phản ứng giữ nguyên, đã có từ trước), đèn hồi phục, rượu bia, thời tiết/WBGT/AQI, kế hoạch ngoài trời, Phím tắt iOS và `/ingest/health`, nhịp tim, bước chân.
- Phần 5 (bỏ 2026-10-29): lời mời thành viên, sổ đồng ý, xuất/xóa dữ liệu, trần chi phí AI, trang "Nguồn & giấy phép", bộ golden 60 ca, mẫu 2/3/6 buổi, công tắc AI riêng từng người.
- Điều chỉnh khối lượng tập hằng tuần theo dữ liệu (lộ trình cũ Phần 4 mục 2): engine hiện dùng dải set cố định theo trình độ cộng deload; để sau [Claude 2026-10-29] vì spec §14 Phần 4 chưa từng liệt kê nó và đầu vào của nó thuộc Phần 3, nay đã bỏ.
- Hiệu chuẩn RIR bằng AMRAP: xem §22.
- AI trả lời câu hỏi tự do từ thư viện bằng chứng.

## 17. Rủi ro đã biết

- **9router và model miễn phí:** vi phạm điều khoản thì có thể bị khóa tài khoản; bản free của Gemini cho Google dùng dữ liệu; dịch vụ có thể gián đoạn. Cách giảm rủi ro: đổi model chỉ bằng cấu hình, phần không dùng AI vẫn chạy đủ, giảm tối đa dữ liệu gửi đi, có màn đồng ý.
- **Dữ liệu Viện Dinh dưỡng:** đã giải quyết bằng cách lấy dữ liệu mở làm gốc (mục 8.4).
- **Luật 91/2025 khi mở cho người quen:** dữ liệu sức khỏe của người khác là dữ liệu nhạy cảm, và còn chuyển ra nước ngoài qua AI. Chủ dự án cần quyết trước khi mời ai. Rủi ro này chỉ áp dụng khi mời người khác (Phần 5 đã bỏ [Chủ dự án 2026-10-29]).
- **Mac là máy chủ duy nhất:** Mac ngủ, hết pin, đem đi hoặc bị hỏng là app ngừng đồng bộ và ngừng AI. Mất máy hoặc hỏng ổ thì chỉ còn bản backup. Cách giảm rủi ro: app offline-first, backup mã hóa ra ngoài mỗi đêm, có thể chuyển sang VPS mà không đổi địa chỉ.
- **Phím tắt iOS:** đồng bộ có thể trễ hoặc thất bại mà không báo. App hiện thời điểm đồng bộ gần nhất.
- **Calo từ ảnh có thể sai nhiều:** vì vậy bắt buộc xác nhận và hiện khoảng sai số.
- **Ổ cứng máy dev còn khoảng 60 GB:** Docker đang chiếm nhiều. Chỉ dọn khi chủ dự án đồng ý.

## 18. Phần để người xây tự quyết

Thư viện router và chi tiết component; schema Drizzle chi tiết; cách quản lý state; framework test; bố cục UI cụ thể; liều plyometrics chi tiết (theo hướng dẫn NSCA, mức thấp đến vừa); thứ tự seed món ăn và bài tập; cách hiện thực WBGT; định dạng thẻ bằng chứng; tên model 9router cho từng việc (đặt trong cấu hình); chiến lược cache.

## 19. Lựa chọn của Claude (đổi được)

- Stack PWA: Vite, React SPA, Konsta UI. Backend: Hono, Drizzle, Postgres, chạy bằng Docker trên Mac. Cấu trúc monorepo pnpm.
- Node Tailscale riêng tên `forge` (sidecar) để địa chỉ không đổi; không dùng Caddy.
- Engine tính mọi thay đổi hằng tuần và tự áp dụng, có nút hoàn tác. AI chỉ viết lời giải thích, chỉ chọn ID món ăn hoặc nguyên liệu, không chọn bài tập.
- Món ngoài kho: AI ghép từ nguyên liệu, người dùng xác nhận, có thể lưu thành món riêng.
- Dữ liệu dinh dưỡng gốc lấy từ nguồn mở; số liệu Viện Dinh dưỡng chỉ dùng riêng để đối chiếu. Món chưa có nguồn thì gắn nhãn "chưa kiểm chứng".
- Sàng lọc: người dùng tự xác nhận đã được bác sĩ đồng ý; giới hạn riêng cho thai kỳ, thuốc tiểu đường, bệnh thận.
- Ô "kế hoạch ngoài trời hôm nay"; hồ sơ phòng gym có mục "có máy lạnh" (bỏ cùng Phần 3 [brief 2026-10-29]: ô "Ngoài trời" ở ghi thể thao và mục "có máy lạnh" vẫn lưu nhưng chưa quy tắc nào đọc, giữ cho quy tắc nóng sau này).
- Bộ đánh giá tách món làm cùng ghi món (để sau); ghi món bằng ảnh ở chế độ thử nghiệm (để sau); mỗi người có công tắc AI riêng (bỏ cùng Phần 5 [Chủ dự án 2026-10-29], xem §9 và §16).
- Đăng nhập bằng passkey kèm lời mời.
- Mặc định model Gemini qua 9router, không dùng `cc/`.
- Giao diện tiếng Việt, đơn vị kg/cm, tông sáng, màu nhấn cam lửa.
- Nhắc cân 07:00–10:00, check-in tuần thứ Hai 07:00–11:00, nhắc tập 60 phút trước giờ hay tập; tối đa 2 lần/ngày. Check-in tuần tính ở lần mở app đầu tiên từ thứ Hai 00:00 (+07), hoặc ở vòng lặp nền 07:00–11:00 thứ Hai, tùy cái nào đến trước.
- Repo GitHub private `forge-pt`.
- Kho khoảng 200 món (để sau); thư viện 100–150 thẻ bằng chứng; 120–200 bài tập cốt lõi.
- Plyometrics 2 buổi/tuần, đặt ở đầu buổi thân dưới.
- Mẫu giáo án 4 buổi Thân trên/Thân dưới và 5 buổi Thân trên, Thân dưới, Đẩy, Kéo, Chân.

## 20. Tài liệu kèm theo

- Báo cáo nghiên cứu: `docs/research/00-tong-quan.md` và 6 phần chi tiết. Đây là nơi có công thức, nguồn và kết quả kiểm chứng.
- Bản tóm tắt thô theo từng hướng nghiên cứu: `docs/research/raw/`.

## 21. Quyết định Phần 2 (2026-10-28, 2026-10-29)

**Chủ dự án, 2026-10-28, nguyên văn:** "làm đơn giản thôi, quan trọng là logic mỗi ngày phải ăn target bao nhiêu calo, bài tập gì tập bao lâu cho chuẩn khoa học và tuần này tập gì, kỳ vọng tăng tiến ra sao, check in cân nặng ra sao", rồi "Không ghi món. Làm Phần 2 theo đề xuất: chỉ tiêu calo/đạm, check-in cân nặng, check-in tuần tự chỉnh calo theo xu hướng cân, màn Tuần này, kỳ vọng tăng tiến."

**Chủ dự án, 2026-10-29, nguyên văn:** "Bắt buộc chọn RIR (1 chạm 0–5+) cho bài có tạ trước khi bấm Xong hiệp."

**Thứ tự thẩm quyền khi tài liệu mâu thuẫn:** đề xuất đã được chủ dự án duyệt (gọi tắt "brief") > spec > nghiên cứu. Quyết định của chủ dự án ngày 2026-10-29 có thẩm quyền ngang brief.

**Đã chốt (ruling P3 và P4, 2026-10-29).** Các số trước đây chờ chủ dự án nay theo spec, cộng một quyết định của chủ dự án về mép trên:
- `palMax` 2,1 (§8.1). Chỉ người "Lao động nặng" bị ảnh hưởng.
- (Ruling P4) Khoảng ±15% chỉ chặn trôi xuống: mép dưới 0,85 lần ước tính và trần thâm hụt đo trên `max(E, ước tính)` luôn giữ; mép trên chỉ mở trong tuần trả lời "Gần đúng", và khi đó trần ăn dư đo trên E. Bước tối đa ±150 kcal/tuần giữ nguyên.
- `surplusShare` 0,1 (§8.1: "ăn dư 5–10%").
- Đạm theo §8.1: 1,6 / 2,0 / 2,4 g/kg (2,4 khi BMI < 23, eo/chiều cao < 0,47 và đang giảm cân). Thẻ ghi rõ mức này vượt khuyến nghị dài hạn tối đa 2 g/kg của Viện Dinh dưỡng.
- Béo 27% năng lượng (§8.1). Thẻ ghi rõ trần 25% của Viện Dinh dưỡng.

**Lựa chọn của Claude, mỗi mục đổi được bằng một hằng số (`packages/engine/src/constants.ts`):**
- "Thâm hụt nhẹ" = giảm 0,25%/tuần, luôn áp khi dùng insulin hoặc sulfonylurea; nút "Bác sĩ đã đồng ý" của Phần 1 là xác nhận cho tập luyện, không gỡ giới hạn này.
- Bệnh thận: đạm tối đa 0,8 g/kg (KDIGO: giai đoạn 3–5 chưa lọc máu); người lọc máu cần 1,0–1,2 g/kg, và câu hỏi sàng lọc không tách hai nhóm này.
- Luật "người ít mỡ" (`isLean`) := BMI < 23 và eo/chiều cao < 0,47, vì Phần 2 không có % mỡ. Chữ trên màn hình nói thẳng tiêu chí này, không gọi là "gầy", vì luật này bao cả người BMI 18,6 **[Chủ dự án 2026-10-30]**.
- Khoảng ±15% cho mức duy trì học được (`CHECKIN.maintenanceBand`), trần thâm hụt đo trên `max(E, ước tính công thức)`, bước 150 kcal, cửa sổ 28 ngày, ngưỡng hỏi lại vòng eo 3 cm / 35 ngày và nhắc đo lại sau 14 ngày (`WAIST`).
- Luật chững khi giảm cân: ngưỡng "giảm thật" là cả 3 lần tập gần nhất thấp hơn trung vị các lần tập trước đó từ 5% trở lên; không bao giờ đổi bài khi đang giảm cân.

## 22. Quyết định Phần 4 (2026-10-29)

**Chủ dự án, 2026-10-29, nguyên văn:** "bỏ phần 3, làm phần còn lại của lộ trình, dọn dẹp, sửa lỗi".

**Chủ dự án, 2026-10-29, trả lời câu hỏi có bỏ Phần 5 (mở cho người quen) hay không, nguyên văn:** "Bỏ Phần 5". Cũng ngày đó, chủ dự án chọn đúng ba loại thông báo đẩy: nhắc cân buổi sáng, nhắc ngày tập, nhắc check-in tuần [brief 2026-10-29].

**Điều chỉnh khối lượng tập hằng tuần theo dữ liệu:** chủ dự án chưa trả lời riêng. Hoãn là lựa chọn của Claude (2026-10-29): spec §14 Phần 4 chưa từng liệt kê nó (chỉ lộ trình cũ có), đầu vào của nó (check-in sáng, sRPE cho đèn hồi phục) thuộc Phần 3 đã bỏ, và "làm đơn giản thôi" (§21). Nếu sai thì cái giá là làm thêm một tính năng sau; ghi ở §16.

**Brief cùng ngày** (không đặt trong ngoặc kép): Phần 3 bỏ; Phần 4 gồm nhận xét AI cho check-in tuần, thư viện 100–150 thẻ, ba thông báo đẩy, kế hoạch "nếu… thì…" và "không bỏ 2 lần liền"; đề xuất bỏ Phần 5 và để sau điều chỉnh khối lượng. Câu trả lời "Bỏ Phần 5" xác nhận đề xuất thứ nhất.

**Thứ tự thẩm quyền khi tài liệu mâu thuẫn:** câu nguyên văn của chủ dự án > brief > spec > nghiên cứu.

**Quyết định của Claude cho Phần 4, mỗi mục đổi được bằng một hằng số hoặc một hàm:**
- **[Claude, Phần 4]** **Ngày tập dự kiến** = ngày mà nếu không tập thì tụt sau nhịp đều; không gắn thứ cố định (giáo án xoay vòng, spec §7.2), không thêm cột "thứ tập"; tuần đạt `max(1, d − 1)` buổi thì không còn ngày lỡ. Trần đếm buổi xong, như `weekStreak`, để một tuần app báo "đã đạt mục tiêu" không bao giờ còn ngày dự kiến; nhịp đều đếm ngày tập (hai buổi một ngày là một ngày). Giáo án bắt đầu (hay đổi) giữa tuần thì "thứ trong tuần" của tuần đó tính từ ngày bắt đầu, nên ngày đầu không bao giờ là ngày dự kiến và tuần lẻ đầu không bị đòi nhịp cả tuần; đổi giáo án giữa tuần vì vậy hạ ngưỡng phần còn lại của tuần đó [Claude, final review Phần 4]. Thứ Hai không bao giờ là ngày dự kiến, nên thứ Hai không có nhắc tập. Đổi bằng một hàm.
- **[Claude, Phần 4]** **Thứ Hai gộp nhắc cân vào nhắc check-in** để nhắc ít (một lời nhắc buổi sáng thay vì hai) mà vẫn đủ ba loại chủ dự án chọn. Thứ Hai không có nhắc tập (mục Ngày tập dự kiến ở trên), nên mỗi ngày thực tế có tối đa 2 lời nhắc; trần 2 lần/ngày (spec §7.9) vẫn ghim trong `dueReminders`.
- **[Claude, Phần 4]** **Giờ nhắc tập** = 60 phút trước "Giờ hay tập" của hồ sơ (đổi ở Cài đặt), mặc định 18:00. Giờ nhắc cân và check-in cố định. Câu §7.9 "Nhắc check-in lúc 7:00, mỗi người tự đổi được" (check-in sáng của Phần 3) được viết lại.
- **[Claude, Phần 4]** **Vòng lặp 5 phút trong tiến trình API**, không cron, không launchd: không thêm dependency, chống trùng bằng khóa trong DB, không gửi bù sau khi Mac ngủ.
- **[Claude, Phần 4]** **Vòng lặp tính dòng check-in của tuần từ 07:00 thứ Hai** (để biết câu hỏi tuần đã sẵn sàng). Kết quả giống lần mở app đầu tiên vì bộ chỉnh chỉ dùng cân trước thứ Hai (`targets.ts` `weekCtx`). Hệ quả: tuần Mac thức lúc 07:00–11:00 thứ Hai luôn được tính, kể cả khi không mở app.
- **[Claude, Phần 4]** **AMRAP để hiệu chuẩn RIR: không làm.** Nghiên cứu thấy cách đo gọi RIR giữa set vững và tương đối rẻ, nhưng chính nghiên cứu khuyên cắt nó đầu tiên khi cần gọn; nó vẫn phải đi qua `PlannedSet`, `set_logs`, `sync.ts` và Dexie; câu hỏi số 10 cho chủ dự án ở `docs/research/02-thuat-toan-dua-tren-bang-chung.md` (có chấp nhận set AMRAP định kỳ trên máy không) chưa được trả lời; kết luận "vững và rẻ" nằm ở `part4-habit-evidence.md` §3; theo "làm đơn giản thôi" nên không làm, thay bằng thẻ `edu.rir.accuracy`. Lợi ích cũng nhỏ (lệch trung bình khoảng 1 rep, Halperin 2022; tập sát failure chỉ thêm ES 0,19, Refalo 2023).
- **[Claude, Phần 4]** **Thẻ chỉ tiếng Việt.** §8.6 "tóm tắt tiếng Anh" bỏ: app một người dùng, §4 đã loại giao diện tiếng Anh. `rule_id` của mỗi khuyến nghị đã lưu trong `Reason` của buổi tập và chỉ tiêu; nguồn (`evidence_ids`) là nguồn của thẻ ứng với `rule_id` đó, nên không thêm bảng `recommendations`.
