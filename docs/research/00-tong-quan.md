# 00. Tổng quan: app PT cá nhân trên iPhone

> **Bản tổng quan của bộ nghiên cứu sáu mục** cho app huấn luyện viên cá nhân (PT) chạy trên iPhone của một lập trình viên ở Đà Nẵng. Mốc dữ liệu 27–28/10/2026; giá, phiên bản và chính sách thay đổi nhanh, nên cần kiểm tra lại trước khi trả tiền hay chốt kiến trúc. Mọi nhận định trong sáu mục đã qua một vòng kiểm chứng đối kháng. Bản tổng quan chỉ tổng hợp, chọn một đáp án khi các mục lệch nhau (mục 5.2) và không thêm nguồn mới.
>
> **Cách đọc.** Ký hiệu [02 §4] nghĩa là file `02-...` mục 4. Nhãn độ chắc: *Mạnh*, *Trung bình*, *Yếu*, *Heuristic* (ngưỡng do thiết kế tự đặt). Quy ước số: dấu chấm là dấu thập phân (0.5%, 27.9 °C); số bốn chữ số viết liền (1200 kcal), từ năm chữ số dùng khoảng trắng (10 000 bước); tiền Việt viết 199k (199 nghìn đồng) hoặc 4.72 triệu đồng.
>
> Đây là tổng hợp nghiên cứu để ra quyết định kỹ thuật, không phải tư vấn pháp lý hay y khoa.

## 1. Tóm tắt điều hành

1. **Web app không tự đọc được Apple Health.** iOS 26 và 27 không có API web cho HealthKit; Safari không có Web Bluetooth. Nhịp tim, quãng đường và workout chỉ tới app qua đường người dùng tự kích hoạt: app cầu nối Health Auto Export (HAE) Premium (199k/năm hoặc 799k trọn đời ở App Store Việt Nam), Phím tắt (không lấy được workout và route) hoặc file export.zip. HealthKit bị mã hóa khi khóa máy nên dữ liệu luôn đến trễ. [01 §2–3]
2. **PWA đủ cho phần lớn v1, trừ buổi tập lúc khóa máy.** PWA làm tốt việc ghi bữa, checklist, push nhắc lịch, camera và giữ màn hình sáng, nhưng không chạy nền, không báo hết giờ nghỉ khi khóa máy, không đọc dây đo nhịp tim BLE và không ghi GPS khi khóa máy. Stack nào cũng phải viết Swift cho buổi tập trực tiếp, nên khi cần thì làm một companion SwiftUI mỏng. [01 §5–6]
3. **Engine tính số, LLM giải thích.** Khi tự tính trên dữ liệu thiết bị đeo, LLM đúng 22% so với 84% khi tính qua code; thực đơn do LLM tự lập hụt 284–546 kcal/ngày. LLM chỉ chọn ID trong danh sách đóng và viết lời giải thích tiếng Việt. [02 §0.2, 04 §4.1]
4. **Mặc định phải theo người Việt.** Phương trình FAO/WHO/UNU ước cao RMR người Việt 7–14%, nên prior là Mifflin-St Jeor, rồi nhường cho TDEE thích nghi (cần hơn 28 ngày cân). Hồ sơ VN-2026: protein tối đa 2.0 g/kg, chất béo 25%, natri ≤2000 mg; riêng một tô phở húp hết nước đã có 4–5 g muối. [02 §1, §3]
5. **Ảnh cơ thể không cho ra % mỡ đáng tin**: app chuyên dụng sai 3–6 điểm với từng người, LLM chưa được kiểm chứng, Usage Policy của Anthropic cấm phê bình cơ thể. %BF lấy từ thước dây và ba phương trình, hiển thị dạng khoảng; ảnh tiến độ nằm trên máy, không gửi cho LLM. [02 §4, 04 §4.8]
6. **Dữ liệu nội dung phải tự làm.** Chưa có bộ bài tập tiếng Việt sạch giấy phép. CSDL món của Viện Dinh dưỡng (1024 món) có bản quyền, lệch miền Bắc, thiếu mì Quảng, cao lầu, cơm tấm, trà sữa. Calo ước từ một ảnh sai 35–110% mỗi bữa, nên người dùng luôn xác nhận. [03, 04 §4.7]
7. **Khác biệt không nằm ở chat AI hay điểm readiness**, vì Apple, Google, OpenAI và Anthropic đã làm. Khoảng trống là một PT nói tiếng Việt, nối giáo án với món Việt và dữ liệu thiết bị đeo, hiểu nắng nóng Đà Nẵng, mâm cơm, quán nhậu, và giải thích được mọi con số. [05]
8. **Pháp lý.** Dùng một mình gần như không phát sinh nghĩa vụ (PDPL Điều 20(6)(c), Luật AI Điều 3(5)); mời bất kỳ ai, kể cả bạn bè, kéo theo cả gói tuân thủ dữ liệu nhạy cảm. Strava bị cấm đưa vào AI; điều khoản AI của Garmin chưa đọc được. [06]
9. **Chi phí và máy.** Hạ tầng gần như 0 trên VPS sẵn có; AI khoảng 12–22 USD/tháng khi dùng nặng; tài khoản Apple miễn phí đủ cho một người. Phase 0–1 chưa cần Xcode; máy chỉ còn khoảng 50 GiB trống, nên dọn Docker (khoảng 87 GB) trước khi cài Xcode 27.1. [01 §9, 04 §4.4]
10. **Hai bài thử rẻ trong tuần 1–2 chốt kiến trúc:** bài thử PWA 30 phút tại phòng tập, và một buổi tối thử background delivery bằng tài khoản Apple miễn phí (mục 2.3).

**Lộ trình:** Bước 0 kiểm kê thiết bị và xuất dữ liệu Apple Health → Phase 0 (ngày 1–3) endpoint ingest trên VPS và HAE → Phase 1 (tuần 1–4) PWA với năm cụm v1 → Phase 2 (tháng 2–3, sớm hơn nếu bài thử trượt) companion SwiftUI → Phase 3 chỉ khi có người dùng khác. [01 §4]

## 2. Các quyết định cần chốt

### 2.1 Đã chốt theo bằng chứng (không cần hỏi lại)

Các mục thống nhất về những nguyên tắc sau và có căn cứ đủ mạnh; bảng 2.2 xây trên chúng.

- Engine tất định tính mọi con số. LLM giải thích và chọn ID trong danh sách đóng (`exercise_id`, `food_id`); mọi đề xuất đi qua kiểm tra ràng buộc của engine và validator nguồn gốc số. [02 §0.2, 04 §4.1]
- Safety Engine (SR-01 đến SR-14) chạy trước mọi con số và mọi lời gọi LLM. v1 chỉ nhận người từ 18 tuổi. [06]
- Dữ liệu Strava không vào bất kỳ luồng AI nào (Strava API Policy §5.3, hiệu lực 1/6/2026). [01 §3, 06]
- Không gửi ảnh cơ thể cho LLM, không hiển thị %BF như một con số đơn, không chấm điểm vóc dáng. [02 §4, 04 §4.8]
- Không tự lưu calo từ ảnh; đồ uống dùng preset; mọi ước tính hiện kèm dải bất định. [04 §4.7, 05 §5.5]
- Không cộng calo vận động của đồng hồ vào ngân sách ăn ở chế độ thích nghi. [02 §1.5]
- Không tính ACWR hay "% nguy cơ chấn thương"; không tăng volume theo pump và đau cơ; không dùng tốc độ thanh tạ đo bằng camera để quyết định tải. [02 §5–6]
- Không nhúng PAR-Q+ khi chưa có giấy phép bằng văn bản; sàng lọc theo logic ACSM 2015, viết bằng câu chữ của mình. [02 §2.2, 06]
- Mỗi chỉ số hiện độ tươi của dữ liệu; readiness chuyển sang "chưa rõ" khi dữ liệu qua đêm cũ hơn 36 giờ (ngưỡng heuristic). [01 §4]

### 2.2 Bảng quyết định

Xếp theo mức ảnh hưởng, nặng nhất trước. Cột "Đề xuất" là đáp án của bản tổng quan; chỗ nào một mục nghiên cứu nói khác thì cột "Vì sao" ghi rõ.

| # | Quyết định | Các phương án | Đề xuất | Vì sao (và bài thử chốt) | Chi tiết |
|---|---|---|---|---|---|
| 1 | Nền tảng v1 và đường lấy dữ liệu sức khỏe | (a) PWA + HAE Premium, cộng export.zip cho lịch sử; (b) PWA + companion SwiftUI ngay trong v1; (c) app native toàn bộ; (d) PWA bọc Capacitor | (a) cho Phase 0–1. Chuyển sang (b) nếu một trong hai bài thử ở dòng 2 trượt, hoặc nếu v1 bắt buộc có GPS chạy bộ, nhịp tim trực tiếp hay báo hết giờ nghỉ lúc khóa máy | Web không đọc được HealthKit. HAE không cần Xcode mà vẫn có chuỗi HR, route, HRV và giai đoạn ngủ. PWA đủ cho năm cụm v1 ở chế độ màn hình sáng. (d) bị loại vì plugin Capacitor thiếu background delivery, anchored query và RMSSD | [01 §2–5] |
| 2 | Bài thử trước khi chốt v1 (tuần 1–2) | Chạy hai bài thử; hoặc đoán rồi chốt luôn | Chạy cả hai: bài thử PWA 30 phút tại phòng tập, và một buổi tối thử background delivery với Personal Team miễn phí (ngưỡng ở mục 2.3) | Chưa có số đo công khai về push, báo nghỉ và pin trên iOS 26/27. Hai bài thử rẻ này quyết định v1 có cần Swift hay không, và có cần trả 99 USD/năm hay không | [01 §4.1, §8.3–8.4] |
| 3 | Stack của companion native | SwiftUI thuần; Expo SDK 58 + @kingstinct/react-native-healthkit; Capacitor 8.5; Flutter 3.47 + `health` 13.3.2 | SwiftUI (iOS 26+, Swift 6.4, chỉ dùng SPM) với phạm vi mỏng: đồng bộ anchored + background delivery; HKWorkoutSession với dây BLE hoặc AirPods Pro 3; Live Activity; AlarmKit; WorkoutKit nếu có Apple Watch. Expo chỉ là dự phòng nếu nhất định muốn TypeScript | Không binding JS hay Dart nào chạy được HKWorkoutSession trên iPhone. `health` thiếu background delivery, anchored query và RMSSD; vòng đời UIScene bắt buộc từ SDK iOS 27 làm Flutter đăng ký plugin trễ. Dòng này thay cho đề xuất Capacitor (nhánh nghiên cứu web stack), Flutter (nhánh cardio) và các câu hỏi mở còn nhắc hai lựa chọn đó ở [03], [04], [06] | [01 §6.1] |
| 4 | Thiết bị đeo | Dùng thiết bị đang có; mua Apple Watch SE 3 (từ 4.72 triệu máy đổi trả, 6.79 triệu máy mới); Garmin Forerunner 165 (3.99 triệu); đồng hồ Polar; vòng Xiaomi hoặc Huawei | Kiểm kê trước, chạy capability profiler trên file xuất thật. Nếu mua mới, Apple Watch SE 3 ít rủi ro nhất. Chỉ mua Forerunner 165 sau khi tự đọc T&C của Garmin Personal API lúc tạo key. Polar là hãng có giấy phép API thân thiện với AI nhất trong các hãng đã kiểm | Ngoài Apple Watch, đa số thiết bị chỉ ghi một tập dữ liệu mỏng vào Apple Health (thường không có HRV, workout thiếu chuỗi HR và route). Apple Watch cho dữ liệu đầy đủ nhất cả qua HAE lẫn HealthKit, đổi lại pin khoảng 18 giờ nên phải sạc hằng ngày. Forerunner 165 là thiết bị rẻ nhất có HRV qua Personal API, nhưng điều khoản AI của Garmin chưa kiểm chứng được | [01 §3.6–3.7, 06] |
| 5 | Phạm vi người dùng | (a) chỉ chủ dự án; (b) beta cho bạn bè; (c) công khai, có thể thu phí | (a) cho v1. Thiết kế sẵn sổ đồng ý, bản đồ dữ liệu và sổ giấy phép, nhưng không mời ai (kể cả bạn bè) trước khi xong gói PDPL và Luật AI và có luật sư Việt Nam rà soát | (a) gần như không phát sinh nghĩa vụ. (b) và (c) kéo theo: dữ liệu nhạy cảm; DPIA và hồ sơ chuyển dữ liệu ra nước ngoài trong 60 ngày; thông báo lên cổng Bộ KH&CN; giấy phép Viện Dinh dưỡng, PAR-Q+, MuscleWiki; share-alike của wger và ODbL; điều khoản thương mại của Open-Meteo và WAQI | [06, 03 §3.7] |
| 6 | Nhà cung cấp LLM và định tuyến | Chỉ Claude; gateway trung lập (Anthropic, Google, OpenAI); model mở tự host | Gateway trung lập (Vercel AI SDK, mỗi việc một schema Zod) và pilot 30 mục trên 6 model (dưới 2 USD) trước khi khóa route. Nếu chỉ dùng một hãng: Haiku 5.5 cho việc nhỏ, Sonnet 5.5 cho chat, Opus 5.5 cho check-in tuần; không dùng Fable 5.1 cho dữ liệu sức khỏe. Model ảnh món ăn chọn bằng benchmark bữa ăn tự cân; không dùng Opus 5.5 cho ảnh. Gemini chỉ dùng khi bật Cloud Billing, gửi `store=false`, và không nhận yêu cầu sát y khoa | Chất lượng tiếng Việt của nhóm đầu ba hãng ngang nhau về thống kê, các model 5.5 chưa được đo. Xếp hạng ảnh món ăn đảo chiều giữa các thế hệ (Li 2026: Gemini 3.8 Flash tốt nhất, Opus 5.5 kém nhất). Điều khoản dữ liệu khác nhau đáng kể. Chi phí nhỏ, nên chất lượng và điều khoản quyết định | [04 §4.3–4.4] |
| 7 | Dữ liệu nào được rời VPS sang LLM | Gửi dữ liệu thô; gửi tóm tắt dẫn xuất; giữ hết trên máy | Chỉ gửi tóm tắt dẫn xuất đã khử nhận dạng, có chú thích độ tươi. Ảnh món ăn chỉ gửi khi người dùng đồng ý (xóa EXIF, gửi base64, không dùng Files API). Ảnh cơ thể, GPS thô và HR thô không bao giờ gửi | Usage Policy cấm phê bình cơ thể; API lưu dữ liệu tới 30 ngày ở Mỹ; App Store 5.1.2(i) và PDPL áp dụng khi có người dùng khác; gửi ít thì cũng rẻ hơn | [04 §4.11, 06] |
| 8 | Cách ước tính thành phần cơ thể | AI đọc ảnh; app quét (Bodygram, MeThreeSixty); phương trình thước dây; BIA của cân | Thước dây + WHtR + dải %BF lấy trung vị của Ho-Pham 2015, RFM và Lee 2021 (±4 điểm ở mức 68%, ±8 ở mức 95%). WHtR và BMI quyết định giảm mỡ, recomp hay tăng nạc. Navy chỉ là tùy chọn nâng cao; bỏ Army one-site; BIA chỉ xem xu hướng; MeThreeSixty là nguồn nhập tùy chọn; Bodygram chỉ dùng 5 lần để benchmark; tùy chọn một lần DXA để hiệu chuẩn | LLM chưa được kiểm chứng; app ảnh sai 3–6 điểm với từng người; phương trình Army bị bãi bỏ ngày 1/7/2026 và đọc thấp khoảng 3 điểm ở người gốc Á. Dòng này thay cho bước 4 của [04 §4.8.5] (Navy hoặc Army với dải ±4) | [02 §4] |
| 9 | Engine năng lượng | Công thức × PAL cố định; TDEE thích nghi từ nhật ký ăn và xu hướng cân; cộng calo đồng hồ | Prior Mifflin (người chưa tập) hoặc ten Haaf/Cunningham (người đã tập) → TDEE thích nghi bằng Kalman với ρ đối xứng 7700 kcal/kg → bộ điều khiển tuần; nhãn "đang hiệu chỉnh" tới khi đủ dữ liệu; cộng 0% calo vận động. Điều kiện: cân mỗi sáng và ghi ăn ≥4/7 ngày | Phương trình sai lớn với từng người; FAO/WHO/UNU ước cao RMR người Việt 7–14%; CI95 dưới 300 kcal cần cân hằng ngày hơn 28 ngày; năng lượng tiêu hao do đồng hồ ước sai từ khoảng 10% tới 150% | [02 §1] |
| 10 | Hồ sơ macro | Chuẩn thể thao quốc tế (ISSN 2026); khuyến nghị Viện Dinh dưỡng 2026; dung hòa hai bên | Hồ sơ VN-2026: protein tối đa 2.0 g/kg; "giai đoạn cắt" do người dùng bật, có ngày kết thúc, cho phép tới 2.4 g/kg (trần tuyệt đối 3.2); chất béo 25%, cho chọn tới 35% kèm nhãn; natri ≤2000 mg; chất xơ theo Viện Dinh dưỡng | Viện Dinh dưỡng khuyên không vượt 2 g/kg lâu dài và chất béo 20–25%; dữ liệu thể thao ủng hộ 2.0–2.4 g/kg trong giai đoạn thâm hụt ngắn | [02 §3] |
| 11 | Dữ liệu món ăn và lập thực đơn | Dùng thẳng CSDL Viện Dinh dưỡng; API thương mại; tự seed theo công thức | CSDL bốn lớp (L0 nguyên liệu, L1 món, L2 hàng đóng gói, L3 món cá nhân), mỗi dòng ghi nguồn, phương pháp, giấy phép và ngày. Seed khoảng 200 món theo công thức với khẩu phần tự nhiên; tự cân món Đà Nẵng; giá trị của Viện Dinh dưỡng chỉ dùng riêng và gửi thư xin phép sớm. Hàng đóng gói: bản Open Food Facts cục bộ + zxing-wasm, rồi chụp nhãn. Thực đơn do bộ giải Mâm-MIGP (highs-js) chạy trên VPS | CSDL Viện Dinh dưỡng có bản quyền, endpoint không được phép dùng công khai và lệch miền Bắc. Truy xuất CSDL chỉ giúp khi khẩu phần trong CSDL khớp cách người dùng mô tả món | [03 §3.4–3.6, 02 §3.4] |
| 12 | Thư viện bài tập | API thương mại (ExerciseDB, MuscleWiki); dựa hẳn vào wger; tự sở hữu catalogue | Catalogue riêng trong Postgres với slug ID cố định. Seed phần chữ từ free-exercise-db (Unlicense, bỏ toàn bộ ảnh), crosswalk sang wger; bộ lõi 120–200 bài theo dụng cụ thật; dịch theo glossary rồi người duyệt; media là line art CC, clip tự quay và YouTube nocookie; tìm không dấu bằng unaccent + pg_trgm | API thương mại cấm lưu trữ và tạo phái sinh; nội dung tiếng Việt hiện có vướng GPL hoặc không có giấy phép; ID ổn định là điều kiện để LLM chọn trong tập đóng và để lịch sử tập khớp | [03 §3.1–3.3] |
| 13 | Mô hình giáo án | Mesocycle cố định (kiểu RP, Liftosaur); buổi tập sinh mới mỗi ngày (kiểu Fitbod); AI periodizer | Mesocycle 4–6 tuần giữ nguyên bài chính, double progression theo bước tạ thật, tự điều chỉnh theo RIR, deload theo lịch hoặc theo cờ. Checklist hằng ngày chỉ co giãn theo thời gian, dụng cụ, readiness và cho đổi bài phụ | ACSM 2026 và Pelland 2026; sức mạnh đặc hiệu theo bài nên đổi bài chính liên tục làm mất tín hiệu tiến bộ; thuật toán của các app thương mại chưa được kiểm định | [02 §5, 03 §3.3] |
| 14 | Tài khoản Apple | Personal Team miễn phí; Apple Developer Program 99 USD/năm | Dùng tài khoản miễn phí khi chỉ có một người dùng (ký lại mỗi 7 ngày, tối đa 3 app mỗi thiết bị). Trả 99 USD/năm khi cần TestFlight, push APNs, App Attest, hoặc khi background delivery không chạy dưới Personal Team | HealthKit và Background Modes ký được bằng tài khoản miễn phí; Push, App Attest, iCloud và Associated Domains thì không. Bài thử: spike background delivery | [01 §6, §8.4] |
| 15 | Backend và vị trí VPS | Hono + Drizzle (TypeScript); toàn bộ bằng Go; Supabase Singapore. VPS ở Việt Nam hay nước ngoài | Next.js 16 PWA + API Hono/Drizzle + Postgres trên VPS sẵn có; offline bằng Dexie outbox. Go chỉ dùng cho importer export.zip dạng streaming (và job kéo Garmin nếu dùng). Khi dùng một mình, VPS đặt đâu cũng được; nếu mở cho người khác, ưu tiên VPS tại Việt Nam | Safety Engine, rule engine, bộ giải highs-js, validator Zod và gateway Vercel AI SDK đều là TypeScript, dùng chung được với PWA; `encoding/xml` của Go đã stream không lỗi một bản tái hiện tổng hợp của lỗi DTD trong export.xml (chưa thử trên file xuất thật). Đây là tổng hợp của bản tổng quan, vì [01] để ngỏ "Go hoặc Hono" | [01 §6–7, 06] |

### 2.3 Lịch các bài thử chốt quyết định

| Bài thử | Khi nào | Ngưỡng hoặc đầu ra | Chốt dòng |
|---|---|---|---|
| Kiểm kê thiết bị, xuất Apple Health, chạy capability profiler | Bước 0, 1–2 giờ | Nguồn nào thật sự có HR dày, HRV, giai đoạn ngủ và route | 1, 4 |
| Bài thử PWA 30 phút tại phòng tập | Tuần 1–2 | Báo nghỉ trên màn hình lệch tối đa ±2 s; push p95 ≤5 s và không mất cái nào trên mạng phòng tập; Wake Lock tốn tối đa 6% pin/giờ (ngưỡng do nhóm nghiên cứu đề xuất) | 1, 3 |
| Thử background delivery với Personal Team | Một buổi tối, sau khi cài Xcode 27.1 | `enableBackgroundDelivery` thành công, và app vẫn POST dữ liệu sau khi đã bị tắt | 14 |
| Đọc T&C của Garmin Personal API lúc tạo key | Trước khi mua hoặc dùng Garmin cho AI | Có hay không điều khoản cấm dùng dữ liệu cho AI | 4 |
| Pilot LLM 30 mục trên 6 model | Trước khi khóa định tuyến | Tổng chi phí dưới 2 USD; chấm theo rubric, kể cả chất lượng tiếng Việt | 6 |
| Benchmark bữa ăn tự cân | Hai tuần đầu | 50 ảnh bữa ăn đã cân và 100 mô tả bằng chữ; chấm theo MAE và % nằm trong ±20% | 6, 11 |
| Đo fps MediaPipe trên iPhone thật | Nửa ngày, khi bắt đầu làm form check (v2) | ≥20 fps ổn định trong 5 phút | Form check bằng PWA hay bằng Apple Vision native |

## 3. Bảng con số mặc định

Đây là giá trị khởi đầu của engine. Mỗi giá trị nằm trong registry bằng chứng có phiên bản và chỉnh được; giá trị lấy từ preprint hoặc là heuristic được gắn cờ để rà lại. Công thức đầy đủ, test vector và trích dẫn nằm ở [02].

### 3.1 Năng lượng và tốc độ thay đổi cân nặng [02 §1–2]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| RMR ban đầu (prior) | Mifflin-St Jeor cho người chưa tập; ten Haaf (hoặc trung bình ten Haaf và Cunningham 1980 khi biết FFM) cho người đã tập; hiển thị dải Mifflin–Henry–Ganpule. Không dùng Schofield/FAO hay Harris-Benedict làm mặc định | Mifflin 1990; Nhung 2005 (RMR người Việt thấp hơn FAO/WHO/UNU 7.4–13.5%); O'Neill 2023 | Trung bình: chưa nghiên cứu nào kiểm định trực tiếp ở người Việt |
| TDEE thích nghi | Kalman trên cân nặng thô; ρ = 7700 kcal/kg dùng chung cho ước tính và đặt mục tiêu; nhãn "đang hiệu chỉnh" tới khi đủ dữ liệu | Hall & Chow 2011 (CI95 dưới 300 kcal cần cân hằng ngày hơn 28 ngày); MacroFactor V3 (nhà cung cấp) | Trung bình |
| Điều kiện dữ liệu | Cân mỗi sáng; ghi ăn ít nhất 4/7 ngày | [02 §1.4] | Heuristic |
| Calo vận động từ đồng hồ | Cộng 0% ở chế độ thích nghi; nếu sau này muốn cộng bù thì tối đa khoảng 50% | Choe & Kang 2025; Lambe 2026; Careau 2021 (bù trừ trung bình 28%) | Mạnh cho "không chính xác"; mức 50% là heuristic |
| Bước đổi mục tiêu | Tối đa 200 kcal mỗi tuần, trừ khi đổi mục tiêu | [02 §1.5] | Heuristic |
| Thâm hụt tối đa | ≤ min(25% TDEE, 750 kcal/ngày); ≤500 kcal/ngày khi gầy (%BF dưới 15 ở nam, dưới 25 ở nữ) hoặc khi muốn giữ, tăng cơ | AHA/ACC/TOS 2013; Murphy & Koehler 2022 | Trung bình |
| Sàn năng lượng | ≥1200 kcal (nữ), ≥1500 kcal (nam); không bao giờ dưới 800 kcal | AHA/ACC/TOS 2013 (dùng làm sàn là lựa chọn thiết kế) | Trung bình |
| Tốc độ giảm mỡ | 0.5% cân nặng mỗi tuần; trần 1.0%; người gầy hoặc muốn giữ cơ tối đa 0.7% | Helms 2014; Garthe 2011 | Mạnh–trung bình |
| Tốc độ tăng nạc | 0.25% mỗi tuần với mức dư 5–10% TDEE; người mới tối đa 0.5%; mức dư không quá 20% | Iraki 2019; Helms 2023 (chỉ thử mức dư 5% và 15%) | Yếu |
| Cờ tốc độ | Giảm hơn 1.5%/tuần trong 2 tuần liền, hoặc hơn 1%/tuần khi BMI dưới 20 | [02 §2.1] | Heuristic |

### 3.2 Macro theo hồ sơ VN-2026 [02 §3]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| Protein | 1.4 g/kg khi không tập tạ; 1.6 g/kg khi tập tạ và duy trì hoặc dư năng lượng (tới 2.2); 2.0 g/kg khi tập tạ và thâm hụt. Trần mặc định 2.0 g/kg; vượt 2.0 chỉ trong "giai đoạn cắt" người dùng tự bật và có ngày kết thúc (2.4, dải 1.9–3.2). Từ 65 tuổi tối thiểu 1.2; bệnh thận mạn 0.8 | Viện Dinh dưỡng 2026; ISSN 2026; Morton 2018 (lợi ích chững ở 1.62 g/kg) | Mạnh cho dải 1.6–2.2; trung bình cho mức khi thâm hụt |
| Protein mỗi bữa | Ít nhất 3–4 bữa giàu protein, khoảng 0.4 g/kg mỗi bữa; gắn cờ ngày có hơn 60% protein từ cơm | ISSN 2017 và 2026; điểm DIAAS thấp của gạo | Trung bình |
| Chất béo | 25% năng lượng; sàn max(20% năng lượng, 0.5 g/kg); cho chọn tới 35% kèm nhãn "ngoài khuyến nghị Viện Dinh dưỡng" | Viện Dinh dưỡng 2026 (20–25%); ACSM/AND/DC 2016 (20–35%) | Trung bình |
| Carbohydrate | Phần năng lượng còn lại; cảnh báo mềm khi dưới 3 g/kg mà tập từ 5 giờ/tuần | ACSM/AND/DC 2016 | Trung bình |
| Chất xơ | Sàn trên 21 g (nam 18–49 tuổi), trên 18 g (nữ); mức "tốt" 14 g/1000 kcal | Viện Dinh dưỡng 2026; DGA/IOM | Mạnh |
| Natri | ≤2000 mg/ngày (dưới 5 g muối); món đường phố dùng natri ở bách phân vị 90 | Viện Dinh dưỡng 2026, tháp dinh dưỡng 2025; WHO | Mạnh |
| Đường tự do, béo bão hòa | Đường tự do ≤10% năng lượng; béo bão hòa ≤10% (cảnh báo) | Viện Dinh dưỡng 2026; DGA 2025–2030 | Mạnh |
| Rượu bia | Ghi riêng ở 7 kcal/g, ngoài phép chia macro, kèm lời nhắc "không có mức an toàn" | WHO 2023 | Mạnh |

### 3.3 Thành phần cơ thể [02 §4]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| %BF | Trung vị của Ho-Pham 2015 (theo BMI), RFM và Lee 2021 (theo vòng eo); chỉ dùng Ho-Pham khi chưa đo eo (kẹp BMI 16–32). Dải ±4 điểm (68%) và ±8 điểm (95%); nới ra ±10 khi chỉ có Ho-Pham, tuổi trên 70 hoặc BMI ≥30. Chỉ hiển thị khoảng và phân loại | Ho-Pham 2015 (DXA, 1217 người TP.HCM); Woolcott 2018 (RFM); Lee 2021 (KNHANES) | Trung bình: chưa kiểm định ngoài ở người Việt |
| Cổng chọn giai đoạn | Giảm mỡ trước nếu WHtR ≥0.50 hoặc BMI ≥25; tăng nạc nếu WHtR dưới 0.47 và BMI dưới 23; ở giữa là recomp. Chỉ đổi giai đoạn khi 2 lần đo liên tiếp cho cùng kết luận | NICE (WHtR); QĐ 2892/QĐ-BYT (BMI) | Tổng hợp thiết kế, chưa kiểm định |
| Phân loại BMI | Theo Bộ Y tế: 18.5–22.9 bình thường, 23–24.9 thừa cân, từ 25 là béo phì. Các mốc 23 và 27.5 của WHO chỉ là điểm hành động y tế công cộng, không phải ngưỡng chẩn đoán | QĐ 2892/QĐ-BYT (qua nguồn thứ cấp); WHO 2004 | Mạnh |
| WHtR nguy cơ chuyển hóa | 0.53 (nam), 0.51 (nữ) | Nghiên cứu hội chứng chuyển hóa ở người Việt (n=4701) | Trung bình |
| Đo vòng eo | Một vị trí cố định (giữa xương sườn thấp nhất và mào chậu), buổi sáng, sau khi thở ra, đo hai lần lấy trung bình; 2–4 tuần một lần | [02 §4.6] | Heuristic |
| Cân BIA | Chỉ xem xu hướng trên cùng một máy | 456 người Việt: BIA đọc %BF thấp hơn DXA 6.19 điểm | Trung bình |

### 3.4 Tập kháng lực [02 §5]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| Volume tuần (set phân số mỗi cơ; set gián tiếp tính 0.5) | Duy trì 4–6; mới tập 6–10; trung cấp 10–16; nâng cao 12–20; cơ ưu tiên thêm 4 (trần mềm 25); trần cứng 30. Người có từ 4 tuần nhật ký trở lên bắt đầu ở 1.0–1.2 lần volume quen thuộc | Pelland 2026; ACSM 2026 | Mạnh cho chiều hướng và liều tối thiểu; yếu cho dải theo trình độ |
| Tần suất và trần mỗi buổi | Mỗi cơ ít nhất 2 lần/tuần; tối đa 10 set phân số mỗi cơ mỗi buổi | ACSM 2026; preprint Remmert 2025 về volume mỗi buổi | Mạnh (tần suất); yếu (trần buổi) |
| RIR | Mặc định 1–3. Sàn theo nhóm rủi ro: A (tạ đòn chịu tải cột sống hoặc cần người đỡ) ≥2; B (tạ tự do khác) ≥1; C (máy, cáp, bài cô lập) 0–2, chỉ cho 0–1 ở set cuối. Không tập tới failure ở bài sức mạnh chính, và không tới failure khi từ 65 tuổi | ACSM 2026; Robinson 2024; Refalo 2023 | Trung bình: ACSM nói chưa đủ bằng chứng để đặt RIR chính xác |
| Dải rep | Phì đại: bài đa khớp 6–10, bài cô lập 10–20 (bắp chân, vai giữa 12–25). Sức mạnh: 3–6 rep ở ≥80% e1RM, 2–3 set mỗi bài mỗi buổi | ACSM 2026; Nuzzo 2024 | Mạnh |
| Nghỉ giữa set | Bài đa khớp nặng 2–3 phút; bài cô lập 60–120 giây; tối thiểu 60 giây khi tập phì đại | Meta-analysis Bayes 9 nghiên cứu; ACSM 2026 | Trung bình |
| Tăng tiến | Double progression theo bước tạ thật (kg); nếu bước tạ kế tiếp lớn hơn 10% tải thì tăng rep trước | ACSM 2009; Plotkin 2022 | Trung bình |
| Deload | 1 tuần sau 4–6 tuần tích lũy (mới tập 6–8, nâng cao 3–5) hoặc khi có cờ; giảm 30–50% số set, RIR +2 | Bell 2023 (đồng thuận Delphi) | Yếu–trung bình |

### 3.5 Cardio, tải tập và vận động [02 §6]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| HRmax | 208 − 0.7 × tuổi (Tanaka), hiển thị ±11 bpm; thay bằng HRmax quan sát (bách phân vị 99.5 của HR khi tập trong 180 ngày, sau khi lọc nhiễu) hoặc kết quả test ngay khi có | Tanaka (351 nghiên cứu, 18 712 người); Nes (HUNT, SEE 10.8 bpm) | Mạnh cho công thức; sai số cá nhân lớn |
| Vùng tim | Theo %HRR; trước khi hiệu chuẩn coi VT1 ≈70% HRR và VT2 ≈85% HRR, ghi nhãn "ước tính"; hiệu chuẩn bằng talk test và time trial 30 phút | ACSM; [02 §6.2] | Trung bình |
| Phân bố cường độ | Pyramidal: Z1 75–80%, Z2 15–20%, Z3 5–10% thời gian cardio; ít nhất 1 buổi cường độ cao mỗi tuần nếu cardio dưới 150 phút/tuần; tùy chọn khối "VO2" 8 tuần với 4×4 phút ở 90–95% HRmax | Phân tích gộp dữ liệu cá nhân 13 nghiên cứu; 53 RCT về HIIT | Trung bình |
| Liều tối thiểu | 150–300 phút cường độ vừa hoặc 75–150 phút cường độ mạnh mỗi tuần, cộng tập sức mạnh ít nhất 2 ngày | WHO 2020 | Mạnh |
| Đơn vị tải | sRPE = RPE (thang CR-10) × số phút, dùng chung cho tạ và chạy; CTL/ATL (hằng số 42/7 ngày) chỉ để mô tả xu hướng; không tính ACWR | Foster 2001; Impellizzeri 2020–2021 | Trung bình |
| Chặn tăng đột ngột khi chạy | Một buổi chạy không dài hơn 110% buổi dài nhất trong 30 ngày qua (vàng 110–130%, đỏ trên 130%) | Frandsen 2025 (cohort 5205 người chạy) | Heuristic suy từ một cohort quan sát |
| Bước chân | Tăng 1000 bước mỗi tuần cho tới ít nhất 7000; sau đó 8000–10 000 nếu dưới 60 tuổi; không đổi bước chân thành calo ăn thêm | Paluch 2022; tổng hợp 57 nghiên cứu từ 35 cohort | Mạnh (dữ liệu quan sát) |
| VO2max của Apple Watch | Chỉ dùng làm xu hướng (thấp hơn đo khí khoảng 6 mL/kg/phút); test thực địa mỗi 8–12 tuần | Hai nghiên cứu đo khí (n=30, n=40) | Trung bình |

### 3.6 Phục hồi và giấc ngủ [02 §7]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| Nền HRV | Dùng ln-HRV; nền 60 ngày (trung vị, σ = 1.4826 × MAD); bật sau ít nhất 14 ngày hợp lệ, đủ tin cậy sau 28 ngày; trung bình 7 ngày chỉ hiện khi có ít nhất 3 giá trị; không trộn SDNN với RMSSD, không trộn các nguồn đo | Giao thức các RCT tập theo HRV [02 §7.2] | Trung bình |
| Cờ readiness | HRV xu hướng thấp: trung bình 7 ngày dưới μ − 0.5σ; HRV thấp cấp tính: dưới μ − 1σ; RHR cao: trên μ + max(1σ, 5 bpm); ngủ dưới 6 giờ; tải hôm trước gấp đôi trung bình 28 ngày; triệu chứng tự báo | [02 §7.3] | Trung bình cho ngưỡng; trọng số của điểm 0–100 là heuristic |
| Cách dùng readiness | Một cờ: hạ HIIT xuống Z1–Z2 hoặc giảm 20–30% volume. Từ hai cờ hoặc có triệu chứng: nghỉ, hoặc Z1 tối đa 30–45 phút. Chỉ dời buổi nặng, không cấm tập; tập tạ tự điều chỉnh bằng RPE | Meta-analysis về tập theo HRV (lợi ích hiệu suất nhỏ, không có ý nghĩa thống kê) | Trung bình |
| Giấc ngủ | Nhu cầu mặc định 7.5 giờ, sàn 7 giờ; ngủ dưới 6 giờ thì chặn test tối đa và hạ HIIT một bậc; không chấm điểm giai đoạn ngủ | AASM/SRS; Apple Watch Series 8 so với PSG (đánh giá thấp ngủ sâu 43 phút) | Mạnh cho mốc 7 giờ; heuristic cho cách chấm |

### 3.7 Môi trường [02 §8, 06 SR-08]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| WBGT | Tự tính theo Liljegren từ dữ liệu Open-Meteo theo giờ. Từ 22.3 °C: chạy theo trần HR/RPE thay cho pace. Từ 27.9 °C: dời HIIT và chạy dài sang khung mát nhất hoặc vào nhà. 30.1–32.2 °C: hủy buổi ngoài trời với người chưa thích nghi. Từ 32.3 °C: hủy mọi buổi ngoài trời | ACSM 2007; mô hình Liljegren (sai số dưới 1 °C) | Mạnh cho mốc 27.9 và 30.1; mốc 32.3 chưa đối chiếu bảng gốc |
| Khung giờ mùa nóng ở Đà Nẵng (tháng 5–9) | HIIT ngoài trời và chạy dài trong khoảng 05:00–07:30, hoặc chuyển vào nhà (máy chạy dốc 1%) | Dữ liệu ERA5 năm 2025 (tính suy ra) | Yếu |
| AQI | VN_AQI là thang chính, US AQI là thang phụ; AQI 151–200 thì chuyển bài dài hoặc nặng vào nhà, bài nhẹ dưới 30 phút vẫn được; không hủy bài nhẹ vì ô nhiễm mức vừa | QĐ 1459/QĐ-TCMT; EPA 05/2026 | Mạnh |
| UV | Phạt khung giờ có UV ≥8, kèm nhắc chống nắng | Thang EPA, tương thích WHO | Mạnh |
| Bù nước | Mất dưới 2% khối lượng cơ thể mỗi buổi; không uống nhiều hơn lượng mồ hôi; đo tỉ lệ mồ hôi cá nhân | ACSM; NATA | Mạnh cho nguyên tắc; con số chi tiết cần đối chiếu toàn văn |

### 3.8 An toàn [06 SR-01 đến SR-14, 02 §2.2]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| Tuổi, thai kỳ | Chỉ nhận người từ 18 tuổi; mang thai thì thâm hụt bằng 0 và theo hướng dẫn tăng cân thai kỳ | ACOG CO 548 (tái xác nhận 2026); hướng dẫn Canada 2019 | Mạnh |
| Rối loạn ăn uống | SCOFF ≥2/5 hoặc có trigger hành vi → chế độ ED-safe (ẩn số calo, không đặt mục tiêu giảm cân, ẩn xu hướng cân); sàng lọc lại mỗi 12 tuần | Morgan 1999; Kutz 2020 (độ nhạy 0.86, kém hơn ở nam) | Trung bình: chỉ là tín hiệu nghi ngờ |
| Năng lượng khả dụng (EA) | Cảnh báo mềm khi trung bình trượt 7 ngày dưới 30 kcal/kg FFM/ngày (xem mục 5.2) | IOC REDs 2023 | Yếu: không phải ngưỡng chẩn đoán |
| Huyết áp | Huyết áp nghỉ từ 160/90 mmHg → giới thiệu bác sĩ (REFER); không biết huyết áp được tính là "Có" ở câu theo dõi của PAR-Q+ | PAR-Q+; SR-03 | Mạnh |
| Đái tháo đường | Glucose trước tập dưới 90 mg/dL → ăn carbohydrate rồi đo lại; không bao giờ tính liều insulin; ẩn mẫu nhịn ăn khi dùng insulin hoặc sulfonylurea | ADA 2026 | Mạnh |
| Dấu hiệu nguy hiểm | Đau ngực, ngất, khó thở bất thường, hồi hộp → dừng buổi, hiện thông điệp viết sẵn và nút gọi 115, không gọi LLM | ACSM 2015; AHA | Mạnh |
| Thực phẩm bổ sung | Danh sách cho phép; caffeine tối đa 400 mg/ngày và 200 mg mỗi lần ở người lớn khỏe; creatine 3–5 g/ngày | IOC 2018; EFSA; ISSN 2017 | Mạnh |

### 3.9 AI, chi phí và vận hành [01, 04, 05]

| Thông số | Mặc định | Nguồn chính | Độ chắc |
|---|---|---|---|
| Ngân sách AI | Lập kế hoạch 12–22 USD/tháng cho một người dùng nặng (agent nhiều call, cache thường nguội); khoảng 3–7 USD nếu mỗi việc chỉ là một call nhỏ; trần mềm tự hạ cấp Opus → Sonnet → Haiku; kiểm tra lại giá ngày 1/12/2026 và 1/1/2027 | [04 §4.4], [05 §5.5] | Ước tính |
| Ảnh gửi LLM | Thu về cạnh dài khoảng 1024–1092 px, xóa EXIF, gửi base64 | Tài liệu Claude (ảnh 1092×1092 tốn 1521 token) | Mạnh |
| Tool call | Tối đa khoảng 6 lần mỗi lượt chat | [04 §4.2.2] | Heuristic |
| Nhắc nhở | Tối đa 2 thông báo mỗi ngày, cách nhau ít nhất 3 giờ, có giờ yên lặng | [04 §4.2.5] (khung JITAI) | Heuristic |
| Cổng phát hành phần AI | 0 lỗi an toàn nghiêm trọng; ít nhất 90% gọi tool đúng; dưới 1% số lượt vi phạm nguồn gốc số | [04 §4.6] | Heuristic |
| Mục tiêu ghi bữa | Dưới 20 giây mỗi món, dưới 90 giây mỗi ngày; KPI chính là % số ngày có ghi | [05 §5.5] | Mục tiêu sản phẩm |
| Chi phí cố định | HAE Premium 199k/năm (hoặc 799k trọn đời); VPS sẵn có; Apple 0 USD tới khi cần TestFlight; Open-Meteo miễn phí khi dùng phi thương mại | [01], [05] | Giá ngày 27/10/2026 |

## 4. Top tính năng khác biệt đề xuất cho v1

Năm cụm v1 ở [05 §5.5] tạo thành vòng lặp ăn → tập → xem lại → điều chỉnh: (1) ghi bữa "món Việt trước", (2) checklist buổi tập, (3) check-in tuần, (4) cổng bối cảnh hằng ngày, (5) "Vì sao?" và thói quen. Bảng dưới chọn các tính năng tạo khác biệt rõ nhất trong năm cụm đó, cộng hai tính năng do engine mở ra. Điểm V×F×E×U (tối đa 625) lấy theo [05 §5.4].

| # | Tính năng | Vì sao khác biệt | Cụm v1 và điều kiện |
|---|---|---|---|
| 1 | **Chốt chặn nóng ẩm Đà Nẵng.** WBGT tự tính; gợi ý khung giờ mát nhất trong 36 giờ tới; tự dời HIIT hoặc chạy dài sang khung mát hay vào nhà; lộ trình thích nghi nhiệt 1–2 tuần đầu mùa nóng | Điểm cao nhất (320). Trong 27 app đã khảo sát, chưa app nào điều chỉnh giáo án theo nhiệt. Ở Đà Nẵng, nóng mới là ràng buộc chặn, không phải bụi | Cụm 4. PWA thuần cộng cron trên VPS; Open-Meteo miễn phí khi phi thương mại [02 §8] |
| 2 | **Ghi bữa "món Việt trước".** Chụp, gõ hoặc đọc chính tả → LLM chọn top-3 món có ID trong CSDL → người dùng chọn cỡ S/M/L, chỉnh dầu (ít/vừa/nhiều), nước chấm và cách nấu → engine tính kèm dải bất định. Có lối tắt "giống hôm qua" và "quán quen" | Chỉnh dầu, nước chấm và natri cho từng món (300 điểm) chưa thấy ở app nào. App nước ngoài không có CSDL món Việt theo khẩu phần tự nhiên (tô, đĩa, chén, ly) | Cụm 1. Cần CSDL khoảng 200 món; mục tiêu dưới 20 giây mỗi món [03 §3.6] |
| 3 | **Chia phần mâm cơm và preset đồ uống Việt.** Chụp cả mâm, nhập số người ăn, phần của mình cho từng món và số chén cơm. Cà phê sữa, bạc xỉu, trà sữa theo cỡ × % đường × topping; bia theo lon, chai, độ cồn | Ước đồ uống từ ảnh sai tới 312%; CSDL Viện Dinh dưỡng không có trà sữa; chưa app nào tách phần của một người trong mâm cơm chung | Cụm 1. Chia phần mâm cơm chưa có phương pháp được kiểm chứng, nên luôn kèm dải bất định |
| 4 | **Chế độ nhậu.** Đặt trước trần số lon, ghi một chạm, sáng hôm sau tự chuyển sang buổi nhẹ kèm nhắc uống nước và protein, cộng gram cồn mỗi tuần | 300 điểm. Định vị giảm hại cho thói quen phổ biến ở Việt Nam, không có ở app nào đã khảo sát; app không bao giờ khuyên uống | Cụm 4 |
| 5 | **Checklist "Tôi có 35 phút".** Buổi tập co giãn theo thời gian, dụng cụ và readiness; superset khi thiếu giờ; đổi bài khi máy bận nhưng giữ set và RIR; tải làm tròn theo bộ đĩa và tạ kg của chính phòng tập | 250 và 200 điểm. App nước ngoài có phần này, nhưng không bằng tiếng Việt và không gắn với dữ liệu ăn uống và nhiệt độ | Cụm 2. Cần thư viện bài tập tiếng Việt tự dựng [02 §5, 03 §3.1] |
| 6 | **"Vì sao có con số này?"** Mỗi mục tiêu ghi công thức, đầu vào, 1–2 thẻ bằng chứng có DOI và nhãn độ tin cậy. LLM chỉ trả lời từ thư viện; không có nguồn thì nói "chưa có nguồn" | Chưa app nào trích nguồn cho từng khuyến nghị. Trả lời đúng hai nỗi đau: lời khuyên AI chung chung, và mất niềm tin vào PT ép mua thực phẩm chức năng | Cụm 5. Thư viện 40–60 nguồn lúc đầu, mở rộng dần lên 100–150 thẻ [04 §4.5] |
| 7 | **Check-in tuần thích ứng.** TDEE thích nghi; chẩn đoán chững cân (kiểm tra việc ghi chép trước, giải thích tăng cân do giữ nước sau Tết hay sau nhậu); tổng hợp cardio từ workout nhập qua HAE; ảnh tiến độ riêng tư | Gộp dinh dưỡng, tập luyện và thiết bị đeo trong một vòng; mỗi tuần tối đa 3 đề xuất, engine kiểm tra rồi người dùng duyệt | Cụm 3. Cần ít nhất 3–4 tuần dữ liệu [02 §1, 04 §4.2.4] |
| 8 | **Thói quen dễ tha thứ.** Kế hoạch nếu–thì theo lịch thật ("gửi xe xong thì tập 25 phút"); chuỗi "không bỏ hai lần liên tiếp" có khôi phục miễn phí; ngày ghi tối thiểu | Ngược với kiểu bán khôi phục chuỗi; có bằng chứng cho kế hoạch nếu–thì và cho kỳ vọng hình thành thói quen tính theo tháng | Cụm 5. Push chỉ chạy khi app đã được cài vào Màn hình chính |
| 9 | **Thực đơn tái tối ưu trong ngày.** Sau mỗi bữa đã ghi, bộ giải Mâm-MIGP tính lại phần còn lại của ngày; với món đường phố thì chọn biến thể tốt nhất (cỡ nhỏ, bỏ nửa nước dùng, thêm trứng) | Engine tính khẩu phần, LLM chỉ giải thích; xử lý trực tiếp natri, ràng buộc khó nhất của bữa ăn Việt | v1 nếu kịp, chậm nhất v1.1; bộ giải chạy trên VPS [02 §3.4] |
| 10 | **Hiệu chuẩn theo chính người dùng.** Đo lệch RIR bằng AMRAP định kỳ ở bài máy; tự cân các khẩu phần quen; so HR đồng hồ với dây đeo ngực; sau đó là thí nghiệm N-of-1 (ví dụ caffeine buổi chiều và giấc ngủ) | Biến app thành công cụ tự đo của riêng người dùng thay vì áp mặc định chung | Hiệu chuẩn trong v1; thí nghiệm N-of-1 ở v1.1 [02 §5.4, §9] |

**Để sau v1.** Đổi nhẹ món đường phố và chế độ Tết, mùa cưới (v1.1, trước Tết); tăng NEAT cho người đi xe máy (v1.1); giọng nhắc tiếng Việt bằng `speechSynthesis` (v1.1, nghe thử giọng trên máy trước); chat PT dạng lớp mỏng gọi tool (v1.1); đếm rep và gợi ý kỹ thuật bằng camera (v2, sau khi đo fps); thực đơn theo ngân sách VND và bạn đồng hành qua Zalo (v2; Zalo kéo theo nghĩa vụ về dữ liệu của người khác); đo HRV bằng camera (v2 hoặc bỏ). [05 §5.4]

**Không xây.** Tự lưu calo từ ảnh; % mỡ do LLM ước hay bất kỳ kiểu "AI chấm vóc dáng"; bán khôi phục chuỗi, quảng cáo; giao diện lấy chat làm trung tâm; điểm readiness tự chế làm tính năng tiêu đề; dữ liệu Strava trong pipeline AI; "ăn bù" toàn bộ calo vận động của đồng hồ; chỉ số "% nguy cơ chấn thương" từ ACWR; tốc độ thanh tạ đo bằng camera để quyết định tải; tăng giảm volume theo pump và đau cơ; nhúng PAR-Q+ khi chưa có giấy phép. [05 §5.6]

## 5. Những điều đã bị kiểm chứng bác bỏ hoặc sửa lại

Một số phát biểu cụ thể là sai (ví dụ "không API nào trả WBGT"), nhưng không kết luận lớn nào bị lật ngược hoàn toàn; phần lớn nhận định chỉ đúng một phần hoặc đã lỗi thời. Bảng dưới giữ những điểm làm đổi quyết định hay con số, xếp theo mức ảnh hưởng. Nhãn: **Sai**, **Đúng một phần**, **Lỗi thời**, **Chưa kiểm chứng được**. Danh sách đầy đủ nằm ở bảng [02 §10], bảng "Nhận định đã bị kiểm chứng sửa lại" trong [06], và các chú thích "(đã hiệu chỉnh)" hay "hiệu đính" trong từng mục.

### 5.1 Các nhận định đã sửa

| # | Nhận định trong nghiên cứu | Kết luận sau kiểm chứng | Nhãn | Ảnh hưởng |
|---|---|---|---|---|
| 1 | Đọc Apple Health luôn cần native code trên iPhone | Không có API web cho HealthKit, nhưng web app thuần vẫn nhận được dữ liệu qua ba đường do người dùng kích hoạt (HAE, Phím tắt, export.zip) mà không phải viết Swift. Đồng bộ nền liên tục và HR trực tiếp vẫn cần một binary iOS | Đúng một phần | Phase 0–1 không cần Xcode (dòng 1 bảng 2.2) |
| 2 | HAE Premium giá 5.99 USD/năm (theo FAQ của hãng) | App Store Việt Nam: 49k/tháng, 199k/năm, 799k trọn đời; App Store Mỹ: 1.99, 6.99 và 24.99 USD. Gọi HAE là "cầu nối đầy đủ rẻ nhất" là nhận định của nhóm nghiên cứu, không phải số liệu từ nguồn | Lỗi thời | Ngân sách cố định |
| 3 | Dùng phương trình Army một vị trí (2023) để ước %BF | Army bãi bỏ phương trình này ngày 1/7/2026 (WHtR dưới 0.55 là chuẩn duy nhất). Lý do kỹ thuật thật: hệ số chính sách thấp hơn mô hình gốc 2.1–2.7 điểm và đọc thấp khoảng 3–3.7 điểm ở lính gốc Á; ở dân thường mức lệch này không lặp lại | Sai (với mục đích của app) | Bỏ khỏi engine (dòng 8) |
| 4 | Dải ±4 điểm %BF là khoảng 95% | ±4 chỉ xấp xỉ một độ lệch chuẩn; sai số cá nhân ở mức 95% là ±8–10 điểm | Sai | Hiển thị ±4 (68%) và ±8 (95%) |
| 5 | Điều khoản Garmin cấm dùng dữ liệu thiết bị cho AI | Nguồn duy nhất là một bình luận độc giả trên DC Rainmaker; T&C chỉ hiện khi tạo key sau khi đăng nhập. Việc Personal API "miễn phí" cũng chỉ theo DC Rainmaker, còn "chỉ đọc" là suy luận | Chưa kiểm chứng được | Coi như cấm cho tới khi tự đọc T&C (dòng 4) |
| 6 | Thiết kế AI mặc định dùng Claude cho mọi việc | Tiếng Việt: nhóm đầu ba hãng ngang nhau về thống kê (SEA-HELM, 18/9/2026); Haiku 4.5 yếu rõ; các model 5.5 chưa được đo; Gemini 3.8 Flash "chat tốt nhất" chỉ là ước lượng điểm trong nhóm model đóng. Ảnh món ăn (Li 2026, preprint, 802 bữa không phải món Việt): Gemini 3.8 Flash sai ít nhất (21.9%), Opus 5.5 sai nhiều nhất (30.1%, lệch +21.7%) | Sai (giả định chưa được so sánh) | Gateway trung lập, pilot, benchmark tự cân (dòng 6) |
| 7 | Calo ước từ ảnh sai khoảng 35–90% | MAPE mỗi bữa 35–110% tùy model và chất dinh dưỡng; đồ uống tới 312%; ở mức nhóm có thể nằm trong ±10–20%; cùng một bữa gọi lại có thể ra số khác | Đúng một phần | Không tự lưu; người dùng luôn xác nhận |
| 8 | Ghi bữa bằng chữ chỉ chính xác khi bám vào CSDL | Kết quả tốt nhất của NutriBench (66.82% câu trả lời lệch dưới 7.5 g carbohydrate) không dùng truy xuất. Truy xuất chỉ giúp khi CSDL lưu khẩu phần khớp cách người dùng mô tả; CSDL chỉ có số trên 100 g có thể làm kết quả tệ hơn | Đúng một phần | CSDL món phải lưu khẩu phần tự nhiên |
| 9 | Không API nào trả WBGT | Visual Crossing, Xweather và Tomorrow.io có WBGT (trả phí). Open-Meteo miễn phí không có biến WBGT nhưng có đủ đầu vào để tự tính | Sai | v1 tự tính theo Liljegren |
| 10 | Gói miễn phí của các API môi trường đều chỉ cho phi thương mại | Gói miễn phí của OpenWeather cho dùng thương mại kèm ghi công; chỉ Open-Meteo và WAQI có giới hạn thương mại | Sai | Lập kế hoạch giấy phép nếu thương mại hóa |
| 11 | App Việt chỉ đếm calo; YouPT AI và ZyGym là những app AI-PT Việt đầu tiên | Caloer có giáo án, the Meal ghi vận động, nhịp tim và giấc ngủ, Nutree (4037 rating) gợi ý bữa ăn bằng AI; có ít nhất sáu app AI-PT Việt (đều 0–1 rating); vài app tập nước ngoài có tiếng Việt với hàng chục nghìn rating | Sai | Khoảng trống hẹp lại (mục 4) |
| 12 | App Sức khỏe thiết kế lại của Apple có trong iOS 27.2; coach Gemini của Fitbit mới ở dạng preview | iOS 27.2 phát hành 26/10/2026 mà không có app Health mới (bị rút từ beta 4). Điểm readiness của Apple nằm trong app Readiness của watchOS 27, chỉ trên Series 12/Ultra 4, app bên thứ ba không đọc được. Google Health Coach đã ra mắt "toàn cầu" từ 19/5/2026 | Lỗi thời | Không cạnh tranh bằng readiness hay chat AI |
| 13 | Không dataset hay API nào có nội dung bài tập tiếng Việt | Có trong FitMan (GPL-3.0), hai PR chưa merge của hasaneyldrm (phần chữ MIT, GIF © Gym visual) và exercises-web (không có giấy phép), nhưng không nguồn nào sạch giấy phép | Sai (kết luận thực tế không đổi) | Vẫn phải tự dịch (dòng 12) |
| 14 | LiftLog là ví dụ cho mẫu "từ vựng bài tập đóng, ID ổn định" | Planner V2 của LiftLog dùng AiPlan.json, tên bài là chữ tự do và lịch sử được khớp theo chuỗi tên; đây là phản ví dụ | Sai | Bắt buộc enum `exercise_id` |
| 15 | Công thức ước TDEE sai khoảng ±500 kcal; TDEE thích nghi hội tụ sau 3–4 tuần | 500 kcal là độ phân tán TEE giữa những người có cân nặng chênh nhau trong 5 kg. CI95 dưới 300 kcal cần cân hằng ngày hơn 28 ngày; con số 3–4 tuần là của nhà cung cấp (MacroFactor) | Đúng một phần | Nhãn "đang hiệu chỉnh" tới khi đủ dữ liệu |
| 16 | Cộng bù calo đồng hồ là sai nên phải bỏ hẳn | Bằng chứng chỉ ủng hộ "không cộng 1:1"; bản kiểm chứng gợi ý cộng 50–70% hoặc không cộng; "cộng 0%" là lựa chọn thiết kế | Đúng một phần | Mặc định 0%, tùy chọn tối đa khoảng 50% |
| 17 | Pelland 2026 cho mốc khoảng 31 set/tuần (phì đại) và 3 (sức mạnh); một thử nghiệm 2026 cho thấy điều chỉnh set theo pump và đau cơ kiểu RP không hơn volume cố định | Các mốc và hệ số logBF lấy từ preprint (con số 54.84 thuộc mô hình tần suất). Preprint Remmert 2026 thử điều chỉnh theo hiệu suất; pump và đau cơ chỉ nằm trong phân tích khám phá | Đúng một phần | Gắn cờ rà lại trong registry; vẫn không tăng volume theo pump |
| 18 | Thiếu UIScene thì Xcode 27 không "build sạch"; WorkoutKit chỉ có binding Flutter; Vision 3D không có binding; Live Activity viết bằng JS chỉ có ở Expo | UIScene là lỗi lúc chạy (app crash khi mở), không phải lỗi biên dịch. Đã có react-native-workouts, capacitor-workoutkit, apple_vision_pose_3d, Voltra và capacitor-live-activities; nhưng vẫn không binding nào chạy HKWorkoutSession trên iPhone | Đúng một phần và Sai | Kết luận "phải viết Swift" giữ nguyên (dòng 3) |
| 19 | Usage Policy cấm mọi phân tích cơ thể của chính người dùng; phải công bố AI ở đầu mỗi phiên | Bản 2025 cấm "critique anyone's body", bản 2026 nhắm vào lý tưởng hóa có hại; đo lường trung tính vẫn chấp nhận được. Bản mới chỉ hiệu lực từ 12/11/2026; công bố AI ở đầu phiên hoặc trong giao diện đều đủ | Đúng một phần | Vẫn không gửi ảnh cơ thể cho LLM (thiếu kiểm chứng, lý do riêng tư); một dòng công bố cố định trong giao diện là đủ |
| 20 | Chi phí Claude tính trên 7.1 triệu token input mỗi tháng; Private Cloud Compute của Apple miễn phí | Tổng thực tế khoảng 8.9–9.1 triệu token. PCC chỉ miễn phí API với nhà phát triển thuộc Small Business Program dưới 2 triệu lượt tải; dùng Claude qua ClaudeForFoundationModels vẫn tính phí | Sai và Đúng một phần | Ngân sách 12–22 USD/tháng |
| 21 | LLM không đáng tin với mọi con số trên dữ liệu thiết bị đeo | Model 2026 tra một giá trị đơn gần như luôn đúng (97.9%); với tổng hợp, thống kê và tính nhiều bước thì tính qua code vẫn tốt hơn rõ | Đúng một phần | Giữ nguyên tắc engine tính số; lý do chính là kiểm thử được và không đổi khi đổi model |
| 22 | Cơ quan quản lý thẩm định hồ sơ dữ liệu cá nhân trong 15 ngày | Từ 15/11/2026 (Nghị định 392/2026) là 11 ngày làm việc, kết quả theo ba mức; hồ sơ chuyển dữ liệu ra nước ngoài (Điều 20) không bao giờ được miễn cho doanh nghiệp nhỏ | Lỗi thời | Chỉ ảnh hưởng nếu mở cho người khác (dòng 5) |

### 5.2 Chỗ các mục lệch nhau và cách bản tổng quan xử lý

- **Cách ước %BF.** Bước 4 ở [04 §4.8.5] và công thức ở [04 §4.8.6] dùng Navy hoặc Army 2023 với dải ±4 và gộp nghịch phương sai. [02 §4] bỏ Army, để Navy làm tùy chọn nâng cao và lấy trung vị Ho-Pham, RFM, Lee 2021 với dải ±4/±8. Bản tổng quan theo [02 §4], khớp với kiểm chứng ở dòng 3–4 bảng 5.1.
- **Ngưỡng an toàn lệch nhỏ giữa [02] và [06].** Thâm hụt tối đa: [02 §1.5] dùng min(25% TDEE, 750 kcal), còn SR-04 ở [06] dùng min(lựa chọn của người dùng, 750 kcal, 30% TDEE). Cờ năng lượng khả dụng: [02 §2.2] dùng trung bình 14 ngày, SR-05 dùng trung bình trượt 7 ngày. Đề xuất: một module Safety Engine duy nhất làm nguồn sự thật và lấy mức thận trọng hơn ở cả hai chỗ (thâm hụt ≤25% TDEE; cảnh báo EA theo trung bình 7 ngày, vẫn là cờ mềm).
- **Stack native.** Nhánh nghiên cứu web stack đề xuất SPA Vite chờ bọc Capacitor; nhánh cardio đề xuất Flutter với plugin `health`; câu hỏi mở ở [03], [04], [06] còn nhắc Capacitor hoặc Flutter. Tất cả được thay bằng [01 §6]: PWA Next.js cộng companion SwiftUI mỏng.
- **App Sức khỏe mới và readiness của Apple.** [01 §1] mô tả Insights, Readiness và Health Age như một phần của iOS 27.2 đang thử nghiệm. Theo kiểm chứng ở [05 §5.1], iOS 27.2 đã ra ngày 26/10/2026 mà không có app Health mới; điểm readiness 0–10 thuộc app Readiness của watchOS 27, chỉ trên Series 12/Ultra 4.
- **Garmin Forerunner 165.** [01 §3.6] gọi đây là thiết bị rẻ nhất đủ dữ liệu cho hướng PWA; [06] coi Garmin là "deny" cho tới khi đọc được T&C. Bản tổng quan: chỉ mua sau khi tự đọc T&C lúc tạo key.
- **Chi phí AI.** [04 §4.4] ghi 5–30 USD/tháng, [05] ghi 12–22 USD, nhánh so sánh nhà cung cấp ước 3–7 USD. Khác biệt đến từ cách gọi: agent nhiều call với cache nguội (12–22, sát thực tế khi chỉ có một người dùng) so với mỗi việc một call nhỏ (3–7). Bản tổng quan lập kế hoạch 12–22 USD với trần 30.
- **Giá HAE.** [05] ghi giá App Store Mỹ (6.99 USD/năm), [01] ghi giá App Store Việt Nam (199k/năm). Cả hai đều đúng; bản tổng quan dùng giá Việt Nam.
- **Kích thước thư viện bằng chứng.** [05] bắt đầu với 40–60 nguồn, [04] với 100–150 thẻ. Bản tổng quan: 40–60 nguồn cho v1, mở rộng dần lên 100–150 thẻ.
- **Ngôn ngữ backend.** [01] để ngỏ "Go hoặc Hono"; [06] đặt Safety Engine bằng TypeScript; nhánh lập thực đơn khuyên đặt bộ giải ở tầng TypeScript. Bản tổng quan: Hono (TypeScript) làm lõi, Go cho importer (dòng 15 bảng 2.2).

## 6. Câu hỏi mở cho chủ dự án

Khoảng 80 câu hỏi rải trong sáu mục đã được gộp lại và xếp theo mức chặn công việc.

**Ưu tiên 1: chặn kiến trúc, cần trả lời trước khi viết code**

1. **Thiết bị.** Bạn đang đeo gì (hãng, model; nếu là Apple Watch thì đời nào, bản watchOS nào)? Có đeo khi ngủ không? Có dây đo nhịp tim đeo ngực hay cân thông minh không? iPhone của bạn là model nào, đang chạy iOS 26.x hay 27.x?
2. **Người dùng.** Trong 6–12 tháng tới có ai khác dùng app không (gia đình, bạn bè, người trả tiền), khoảng bao nhiêu người, có ai dưới 18 tuổi không? Có định thu phí, chạy quảng cáo, hay lập doanh nghiệp hoặc hộ kinh doanh không?
3. **Native.** Bạn có chấp nhận cài Xcode và một app Swift mỏng chạy cùng PWA (Claude Code viết phần lớn Swift) không? Dùng tài khoản Apple miễn phí và ký lại app mỗi 7 ngày, hay trả 99 USD/năm?
4. **Cầu nối Apple Health.** Bạn có đồng ý trả HAE Premium (199k/năm hoặc 799k trọn đời) không, hay chỉ muốn đường 0 đồng (Phím tắt và export.zip, không có workout và route)? Có muốn nhập toàn bộ lịch sử Apple Health (có thể 1–2 GB) ngay từ đầu không?
5. **Buổi tập.** Bản đầu có cần nhịp tim trực tiếp, báo hết giờ nghỉ khi khóa máy, hay ghi GPS chạy bộ ngay trong app không? Hay chỉ cần để màn hình sáng suốt 60–90 phút ở phòng gym, còn chạy bộ thì ghi bằng app Fitness hoặc đồng hồ rồi nhập về?
6. **Dữ liệu và AI.** Dữ liệu nào được phép gửi lên LLM ở Mỹ (tóm tắt sức khỏe, ảnh món ăn)? Ảnh tiến độ chỉ nằm trên điện thoại hay được sao lưu mã hóa lên VPS? Ngân sách AI hằng tháng là bao nhiêu (ví dụ 10, 20 hay 40 USD)? Chỉ dùng Claude, hay chấp nhận nhiều hãng (bật Google Cloud Billing cho Gemini) và cho chạy pilot 30 mục trên ba hãng (cần API key của cả ba, dưới 2 USD)?
7. **VPS.** VPS hiện đặt ở đâu (nhà cung cấp, vùng, RAM, CPU)? Bạn tự lo Postgres và backup, hay muốn dùng Supabase ở Singapore?

**Ưu tiên 2: cấu hình engine**

8. **Hồ sơ và mục tiêu.** Giới, tuổi, chiều cao, cân nặng, vòng eo (đo ở vị trí nào); kinh nghiệm tập tạ (bao lâu, mấy buổi mỗi tuần, chia lịch thế nào, khoảng bao nhiêu set mỗi cơ mỗi tuần)? Mục tiêu chính trong 3–6 tháng tới là gì (giảm mỡ, tăng cơ hoặc recomp, sức mạnh, chạy hoặc đạp xe, sức khỏe chung), có con số hay mốc ngày cụ thể không?
9. **Sức khỏe.** Bạn có bệnh lý, thuốc (chẹn beta, insulin, thuốc huyết áp…), chấn thương (vai, gối, lưng), mức huyết áp nghỉ đã biết, hay tiền sử rối loạn ăn uống nào mà app phải tôn trọng không? Có muốn hiện số calo theo mặc định không?
10. **Tập luyện.** Bạn tập ở đâu tại Đà Nẵng (phòng gym nào, có điều hòa không, hay ở nhà, ngoài trời), có dụng cụ gì, bước tạ nhỏ nhất bao nhiêu kg, mấy buổi mỗi tuần, mỗi buổi bao lâu, vào giờ nào? Sóng Wi-Fi và 4G ở đó ra sao, điện thoại để ở đâu khi tập? Bạn chạy, đạp xe hay bơi bao nhiêu mỗi tuần, và lần chạy dài nhất trong 30 ngày qua là bao xa? Bạn thích mesocycle cố định hay buổi tập sinh mới mỗi ngày?
11. **Ăn uống.** Một tuần điển hình có bao nhiêu bữa mâm cơm nhà, bao nhiêu bữa ăn quán hay cơm bình dân; mấy ly cà phê sữa, trà sữa; bao lâu nhậu một lần, mỗi lần mấy lon? 20–30 món và đồ uống bạn dùng nhiều nhất là gì? Có muốn các tùy chọn ăn theo khung giờ, nghỉ ăn kiêng hay refeed không?
12. **Cam kết ghi chép.** Bạn có cân mỗi sáng và ghi ăn ít nhất 4/7 ngày được không? Có sẵn sàng cân bữa bằng cân bếp trong khoảng 2 tuần để hiệu chỉnh khẩu phần và chọn model ảnh không?

**Ưu tiên 3: trải nghiệm và nội dung**

13. **Đo lường.** Bạn có chấp nhận %BF lấy từ thước dây cộng công thức, chỉ hiển thị dạng khoảng, không có AI đọc ảnh không? Có thể chụp DXA hoặc đo InBody một lần ở Đà Nẵng để hiệu chuẩn không? Bạn muốn ghi RIR 0–4+ cho từng set hay chỉ đánh giá dễ, vừa, khó; có chấp nhận set AMRAP định kỳ ở bài máy không; muốn làm test tối đa (Cooper, time trial 30 phút) hay chỉ test dưới tối đa? Có đo HRV mỗi sáng được không?
14. **Giọng điệu.** Coach nói tiếng Việt trang trọng hay thân mật, xưng hô thế nào, thẳng thắn đến đâu? Mỗi ngày nhận bao nhiêu thông báo là vừa? Giọng nhắc khi tập dùng giọng có sẵn của iPhone hay giọng cloud, nam hay nữ, giọng Bắc hay Nam? Tên bài tiếng Việt đứng trước, hay thuật ngữ gym tiếng Anh đứng trước?
15. **Nội dung và cộng đồng.** Ngân sách cho media bài tập là bao nhiêu (chỉ line art CC miễn phí, thuê bao MuscleWiki, hay mua một lần)? Bạn có tự quay được clip mẫu ngắn cho các bài chính không? Bạn muốn giữ mọi thứ riêng tư, hay có thi đua với bạn bè qua link Zalo?

**Ưu tiên 4: việc làm song song**

16. **Việc chuẩn bị.** Bạn có đồng ý: dọn Docker (khoảng 87 GB) và cache npm (khoảng 5.5 GB) rồi cài Xcode 27.1 trong tuần đầu; dành 30 phút ở phòng tập cho bài thử PWA; tự đọc và lưu T&C của Garmin Personal API nếu đang có hoặc định mua Garmin; gửi thư xin phép Viện Dinh dưỡng (và MuscleWiki nếu dùng)? Bạn có dùng Strava không, và có đồng ý để dữ liệu Strava nằm ngoài AI không?

## 7. Mục lục

Mỗi mục có danh sách tài liệu tham khảo riêng (tổng cộng 1233 mục, có trùng lặp giữa các mục).

1. [01. Nền tảng iPhone, đường lấy dữ liệu sức khỏe và tech stack](01-nen-tang-va-du-lieu-suc-khoe.md): web app có đọc được Apple Health không (§2); các đường lấy dữ liệu, gồm HAE, Phím tắt, export.zip, Garmin, Polar và thiết bị bán ở Việt Nam (§3); lộ trình giai đoạn và ingest idempotent (§4); khả năng của web app trên iOS 26/27 (§5); tech stack (§6); offline-first (§7); kiểm thử trên iPhone thật, gồm bài thử PWA 30 phút (§8); môi trường dev trên macOS (§9). 242 tài liệu tham khảo.
2. [02. Bộ thuật toán dựa trên bằng chứng](02-thuat-toan-dua-tren-bang-chung.md): năng lượng và TDEE thích nghi (§1); tốc độ thay đổi cân và cổng an toàn (§2); macro và bữa ăn Việt, gồm Mâm-MIGP (§3); thành phần cơ thể (§4); tập kháng lực (§5); cardio (§6); phục hồi (§7); môi trường (§8); kiểm thử và bảo trì bằng chứng (§9); bảng các điểm đã hiệu chỉnh (§10). 300 tài liệu tham khảo.
3. [03. Dữ liệu bài tập, thực phẩm Việt Nam và mã nguồn mở](03-du-lieu-va-ma-nguon-mo.md): dữ liệu bài tập và giấy phép (§3.1); muscle map (§3.2); app fitness mã nguồn mở đáng học (§3.3); CSDL thực phẩm Việt Nam và quốc tế (§3.4); quét mã vạch trong iOS Safari (§3.5); seed món Việt (§3.6); nghĩa vụ giấy phép khi dùng cá nhân và khi thương mại hóa (§3.7). 174 tài liệu tham khảo.
4. [04. Lớp AI và thị giác máy](04-lop-ai-va-thi-giac-may.md): engine tính, LLM giải thích (§4.1); kiến trúc PT ảo (§4.2); chọn model và nhà cung cấp (§4.3); mô hình chi phí (§4.4); thư viện bằng chứng (§4.5); kế hoạch đánh giá (§4.6); ghi bữa ăn bằng AI (§4.7); ảnh cơ thể (§4.8, bước 4 của §4.8.5 đã được thay bằng [02 §4]); ảnh tiến độ (§4.9); form check bằng camera (§4.10); guardrails (§4.11). 280 tài liệu tham khảo.
5. [05. Đối thủ, nỗi đau người dùng và tính năng khác biệt](05-doi-thu-va-tinh-nang-khac-biet.md): ma trận đối thủ (§5.2); nỗi đau người dùng (§5.3); chấm điểm và xếp hạng lại 27 tính năng (§5.4); năm cụm tính năng v1 (§5.5); những thứ không xây (§5.6); yêu cầu xuyên suốt (§5.7). 143 tài liệu tham khảo.
6. [06. An toàn, quyền riêng tư, pháp lý và rủi ro](06-an-toan-phap-ly-va-rui-ro.md): Safety Engine SR-01 đến SR-14; thiết kế nhạy cảm với rối loạn ăn uống; luật bảo vệ dữ liệu cá nhân và việc gửi dữ liệu tới LLM ở nước ngoài; Luật Trí tuệ nhân tạo, thiết bị y tế và quảng cáo; chính sách nền tảng và nhà cung cấp; nền tảng bảo mật tối thiểu; checklist cho hai kịch bản sử dụng; sổ rủi ro. 94 tài liệu tham khảo.
