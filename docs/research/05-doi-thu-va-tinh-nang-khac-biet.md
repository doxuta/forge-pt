# 5. Đối thủ, nỗi đau người dùng và tính năng khác biệt

> **Phạm vi.** Phần này trả lời ba câu hỏi: đối thủ đang làm gì và bán giá bao nhiêu; người dùng thật sự gặp khó ở đâu, có bằng chứng; và tính năng nào giúp app khác biệt. Danh sách tính năng được xếp hạng lại theo mức khả thi thực tế, sau khi đối chiếu với các phần về nền tảng iPhone, dữ liệu và AI của báo cáo.
>
> **Mốc dữ liệu.** Giá, số đánh giá (rating) và trạng thái tính năng lấy ngày 2026-10-27; văn bản viết ngày 2026-10-28. Giá Mỹ lấy từ App Store US, giá Việt Nam lấy từ App Store VN.
>
> **Phương pháp.** Trong phiên nghiên cứu, WebSearch và WebFetch bị lỗi cấu hình model, nên dữ liệu được lấy bằng DuckDuckGo trong trình duyệt tích hợp, curl trên trang gốc, PubMed E-utilities và iTunes Search/Lookup/RSS API. Các nhận định quan trọng đã qua một vòng kiểm chứng đối kháng; chỗ nào bị sửa đều ghi “(đã sửa theo kiểm chứng)”. Số liệu lấy từ phần khác của báo cáo mà tài liệu không kèm URL gốc được dẫn bằng tên phần, ví dụ (xem phần “iPhone health & wearable data access”).
>
> **Quy ước.** Dấu chấm là dấu thập phân, dấu phẩy phân cách hàng nghìn, giữ như nguồn. Tiền Việt: 69k = 69,000 VND; 1.649 tr = 1,649,000 VND; “th” = tháng. “VN rating” là số lượt đánh giá trên App Store VN, chỉ là thước đo thô cho mức độ được dùng. “VI” là tiếng Việt có trong metadata App Store; app của người Việt thường ghi thiếu mục này. Ô “—” trong bảng nghĩa là tài liệu nghiên cứu không có số liệu, không có nghĩa là app thiếu tính năng đó.

## 5.1 Tóm tắt

- **Thị trường chia bốn nhóm, và các tính năng AI cơ bản đã thành hàng phổ thông.** Nhóm ghi dinh dưỡng có MacroFactor ($71.99/năm) và MyFitnessPal ($79.99/năm, đã mua Cal AI ngày 2026-03-02) [1][5][7]. Nhóm lập trình tập sức mạnh trải từ Hevy ($23.99/năm) tới RP, JuggernautAI và Dr. Muscle ($34.99–49.99/tháng) [12][17][18][19]. Nhóm coach người thật có Future ($199/tháng) [21]. Nhóm recovery/wearable có WHOOP ($199–359/năm) và Oura ($5.99/tháng) [25][26]. Gần như app nào cũng đã có ghi bữa ăn bằng ảnh/giọng nói và một dạng “AI coach”.
- **Chủ nền tảng đang lấy nốt phần còn lại.** Apple Watch Series 12/Ultra 4 có điểm readiness 0–10 [36][37]. Google Health Coach ra mắt “toàn cầu” (ở một số thị trường chọn lọc) từ 2026-05-19 trong gói $9.99/tháng, có ghi bữa ăn bằng ảnh và lập giáo án [46][47]. ChatGPT Health và Claude đọc được Apple Health, nhưng chỉ ở Mỹ [42][43]. App Health thiết kế lại của Apple (Movement Evaluations, exercise plans) vẫn chưa phát hành: iOS 27.2 ra ngày 2026-10-26 mà không có nó [38][39]. Điểm readiness hay chat AI chung chung vì thế không còn là điểm khác biệt.
- **Khoảng trống còn lại hẹp hơn nhận định ban đầu (đã sửa theo kiểm chứng).** App Việt không chỉ đếm calo: Caloer có giáo án tập theo cấp độ, the Meal ghi vận động, nhịp tim và giấc ngủ [53][55]. Vài app tập luyện nước ngoài có tiếng Việt đã có hàng chục nghìn rating ở Việt Nam [58]. Điều chưa app nào làm mà có người dùng thật là một PT nói tiếng Việt **gắn lập trình tập sức mạnh/cardio với dinh dưỡng món Việt và dữ liệu wearable**. Sáu app AI-PT của nhà phát triển Việt ra mắt từ 2026-06 tới 2026-10 (YouPT AI, ZyGym, GymBai, PT Online Pro, MiuFit, FitPath AI) đều chỉ có 0–1 rating [56][57][59].
- **Nỗi đau có bằng chứng:** ghi chép nặng nề dẫn tới bỏ cuộc; calo ước từ ảnh sai lệch lớn; paywall, quảng cáo và lỗi; dữ liệu nằm rải rác ở nhiều app; lời khuyên AI chung chung. Riêng ở Việt Nam còn có: AI đọc sai món Việt, không “thấy” dầu mỡ và nước chấm, thiếu món địa phương, và mất niềm tin vì PT ép mua thực phẩm chức năng.
- **Xếp hạng lại không làm đổi năm cụm tính năng v1, nhưng đổi nội dung bên trong từng cụm.** App không đọc được điểm readiness của Apple (không có HealthKit identifier); không được đưa dữ liệu Strava vào AI (chính sách API 2026); không gửi ảnh cơ thể cho LLM (Usage Policy của Anthropic); WBGT phải tự tính; cơ sở dữ liệu (CSDL) món ăn phải lưu khẩu phần tự nhiên như tô, đĩa, chén, ly.
- **v1 vẫn làm được dưới dạng web app trên Màn hình chính iPhone mà không cần Xcode.** Nhịp tim, quãng đường và dữ liệu vận động từ Apple Health đi qua app cầu nối Health Auto Export Premium ($6.99/năm ở App Store US) [135]. Nên bật cầu nối này ngay từ đầu, dù app vẫn chạy được khi chưa bật. Dữ liệu chỉ đồng bộ khi iOS cho phép chứ không theo lịch, và v1 không có nhịp tim trực tiếp trong lúc tập.

## 5.2 Ma trận đối thủ

Các bảng dưới gom đối thủ theo nhóm. Giá là giá niêm yết ngày 2026-10-27.

### 5.2.1 Nhóm ghi chép dinh dưỡng

| App | Giá US | Giá App Store VN | VI | VN rating | Điểm mạnh | Điểm yếu so với nhu cầu dự án |
|---|---|---|---|---|---|---|
| MacroFactor | $11.99/th; $47.99/6 th; $71.99/năm; gói Nutrition+Workouts $89.99/năm [1][3] | 279k/th; 1.649 tr/năm | Không (EN/JA) | 12 | Thuật toán năng lượng tiêu hao thích ứng; bản 07/2026 nâng cấp label scanner đa ngôn ngữ, thêm tạo món từ ảnh, Weight Trend V2 (beta) [2] | Không có CSDL món Việt; ăn và tập tách thành hai app |
| MyFitnessPal | $19.99/th; $79.99/năm [4][5] | 219k–469k/th; 1.119–1.999 tr/năm | Không | 6,582 | 20.5M+ món; Barcode, Meal Scan, Voice Log; “AI Nutrition Coach” ra 06/2026 [5][6] | CSDL cộng đồng nhiều lỗi; quảng cáo; không có CSDL món Việt |
| Cal AI | Gói “Unlimited” $2.99–$29.99; “Streak Restore” $0.99 [8] | — | Không | 2,344 | >15M lượt tải và >$30M doanh thu/năm khi bị MyFitnessPal mua [7] | Chụp là ra số; bị phàn nàn về độ chính xác; bán “khôi phục chuỗi” |
| Lose It! | Premium $39.99–79.99/năm; trọn đời $49.99–59.99 [9] | — | — | — | Ghi bằng giọng nói và ảnh (AI) | Không có CSDL món Việt |
| Cronometer Gold | $10.99/th; $59.99/năm [10] | — | — | — | Ghi bằng ảnh/giọng nói; “Crono Coach” | Không có CSDL món Việt |

Mọi app dẫn đầu nhóm này đã có ghi bữa ăn bằng ảnh/giọng nói. Lợi thế của MacroFactor là thuật toán thích ứng; của MyFitnessPal là quy mô CSDL cộng với Cal AI. Dự án không nên đua kích thước CSDL. Chỉ cần đạt mức nền (barcode qua Open Food Facts, ảnh, giọng nói), rồi thắng ở món Việt và ở mục tiêu ăn uống thích ứng gắn với tập luyện.

### 5.2.2 Nhóm lập trình tập sức mạnh

| App | Giá US | Giá App Store VN | VN rating | Cách tạo giáo án |
|---|---|---|---|---|
| Fitbod | $15.99/th; $95.99/năm [11] | 299k–399k/th | 225 (không VI) | “AI workouts”, thích ứng theo chỉnh sửa của người dùng |
| Hevy Pro | $2.99/th; $23.99/năm; $74.99 trọn đời [12] | 69k/th | 821 (không VI) | “Hevy Trainer” là thuật toán, không phải AI, theo trang trợ giúp của chính Hevy [13] |
| Strong PRO | $4.99/th; $29.99/năm; $99.99 trọn đời [14] | — | — | Ghi log buổi tập |
| Alpha Progression | $12.99/th; $79.99/năm [15] | — | — | Tạo giáo án theo dụng cụ có ở phòng tập |
| MacroFactor Workouts (ra 2026-01-12) | $11.99/th; $71.99/năm [16] | — | — | Giáo án theo thời gian và dụng cụ, “smart swaps”, Plate-Stack AI cho máy khối tạ (07/2026) |
| RP Hypertrophy | $34.99/th; $299.99/năm [17] | — | — | Tăng/giảm số set theo pump, đau cơ và độ nặng |
| JuggernautAI | $34.99/th [18] | — | — | “Readiness Rating System” |
| Dr. Muscle | $49.99/th; $399.99/năm; thêm thực đơn $18.99/th [19] | — | — | Giáo án AI |
| Boostcamp Pro | $14.99/th [20] | — | — | 11,000+ chương trình, 1.3M+ người tập, “AI coach” (nhà cung cấp tự công bố) |

Tạo giáo án theo thời gian và dụng cụ, tăng tải tự động và đổi bài đã là tính năng ngang bằng (parity) của nhóm này. Không thuật toán thương mại nào trong bảng có công bố kiểm chứng. Theo phần “Resistance-training programming science”, các mốc volume và luật tăng/giảm set theo pump và đau cơ kiểu RP chưa được kiểm chứng. Một preprint độc lập năm 2026 còn cho thấy tự điều chỉnh số set theo hiệu suất không hơn volume cố định, và cảm giác pump hay đau cơ không dự đoán được phì đại. Dự án nên làm phần lõi này bằng luật đơn giản và tạo khác biệt ở bối cảnh: phòng tập nhỏ đông người, nắng nóng, sau buổi nhậu, hướng dẫn bằng tiếng Việt.

### 5.2.3 Coach người thật và mô hình lai

| Dịch vụ | Giá (US) | Người dùng trả tiền cho điều gì |
|---|---|---|
| Future | $50 tháng đầu, sau đó $199/th cho coach 1-1; vừa thêm coach sức khỏe (dinh dưỡng, giấc ngủ) [21] | Một người theo sát hằng ngày |
| Caliber | Giáo án miễn phí; Caliber Plus $12/th hoặc $72/năm; coaching 1-1 có chat, review video kỹ thuật và review tiến độ hằng tuần [22] | Review kỹ thuật và tiến độ |
| Ladder | Chương trình theo nhóm do coach dẫn; PRO $29.99/th hoặc $179.99/năm; ELITE $44.99/th [23] | Cộng đồng và chương trình |
| Freeletics | “Coach” AI bán theo gói 3, 6 hoặc 12 tháng (SKU $34.99–89.99) [24] | Giáo án AI |

Người dùng nhóm này trả tiền cho ba thứ: có người bắt mình chịu trách nhiệm mỗi tuần, có người xem kỹ thuật, và có một kế hoạch tập–ăn thống nhất. App có thể tái tạo vòng lặp đó với chi phí thấp: check-in tuần (số đo, ảnh, mức tuân thủ), một kế hoạch chung, và sau này là phản hồi kỹ thuật bằng camera cho vài bài.

### 5.2.4 Recovery, wearable và sức bền

| App | Giá (US) | Ở Việt Nam | Ghi chú |
|---|---|---|---|
| WHOOP | One $199/năm, Peak $239/năm, Life $359/năm, đã gồm thiết bị; có “personalized coaching”; Advanced Labs chỉ ở Mỹ [25] | Không VI; 541 rating | — |
| Oura | Membership $5.99/th, gồm Oura Advisor AI; nhẫn bán riêng [26] | Không VI; 98 rating | — |
| Bevel | App Store vẫn liệt kê Pro $14.99/th hoặc $99.99/năm, cộng credit “Bevel Intelligence” $4.99–49.99 [27]. (Đã sửa theo kiểm chứng) Từ 12/2025 phần lõi miễn phí, AI “Bevel Intelligence” là tầng trả phí; giá tính theo credit chưa được xác nhận [28] | Có VI; 499k/th hoặc 2.999 tr/năm; 127 rating | Gần nhất với “tất cả trong một”: điểm recovery, strain, giấc ngủ, stress; ghi bữa ăn qua barcode, tìm ảnh hoặc mô tả (6M+ món); strength builder |
| Athlytic | $4.99/th; $29.99/năm [29] | — | Recovery từ HRV/RHR ban đêm, dùng Recovery HRV của Apple trên S12/Ultra 4; nhật ký rượu và caffeine |
| Gentler Streak | $8.99/th; $39.99/năm [30] | — | Gợi ý theo readiness, giọng điệu nhẹ nhàng |
| Welltory | $99.99–119.99/năm [31] | — | HRV bằng camera điện thoại hoặc wearable |
| Garmin Connect+ | $6.99/th (khoảng $69/năm); AI “Active Intelligence” (03/2025) [32] | Garmin Connect có VI, 3,310 rating (theo lượt kiểm chứng) | — |
| Strava | $11.99/th; $79.99/năm; Strava+Runna $149.99/năm; Runna riêng $19.99/th hoặc $119.99/năm, người bán là Strava Inc. [34][35] | Có VI; 129k/th hoặc 859k/năm; khoảng 31,310 rating, nhiều nhất trong các app nước ngoài đã kiểm tra [34][58] | “Athlete Intelligence” chỉ cho subscriber, chỉ trên mobile, chỉ cho chạy, chạy trail, đạp xe, gravel, MTB, đi bộ và leo núi (bài hỗ trợ 2026-09-18); không có tập sức mạnh [33] |

Bevel cho thấy chỉ có giao diện tiếng Việt là chưa đủ: app có VI nhưng chỉ 127 rating ở Việt Nam. Kiến thức món ăn và giá mới là yếu tố quyết định. Có thể mượn cách trình bày “một điểm số kèm vì sao” của Bevel, nhưng phải gắn điểm số với thay đổi cụ thể của buổi tập hôm đó.

**Strava (đã sửa theo các phần khác của báo cáo).** Khuyến nghị ban đầu là nếu chủ dự án chạy hoặc đạp xe thì nhập workout từ Strava/Apple thay vì tự làm coaching sức bền. Nửa sau vẫn đúng: AI nên tập trung vào sức mạnh và dinh dưỡng, nơi Strava vắng mặt [33]. Nhưng Strava API Policy (hiệu lực 2026-06-01, §5.3) cấm dùng dữ liệu Strava trong bất kỳ ứng dụng AI nào, kể cả chỉ nạp vào context window. Ngoại lệ duy nhất là Strava MCP do Strava cung cấp, cho subscriber dùng với dữ liệu của chính mình. Vì vậy workout chỉ nên lấy từ Apple Health (qua cầu nối) hoặc từ API của hãng thiết bị, ví dụ Garmin Personal API miễn phí từ 2026-10-21 nếu bạn dùng Garmin (điểm này chưa qua kiểm chứng đối kháng) (xem phần “iPhone health & wearable data access” và “Safety screening, guardrails, privacy & law”).

### 5.2.5 Chủ nền tảng

| Nền tảng | Đã có gì (2026-10-27) | Giới hạn liên quan tới Việt Nam |
|---|---|---|
| Apple | Watch S12/Ultra 4 (thông cáo 2026-09-09; tài liệu hỗ trợ 2026-10-06): điểm readiness 0–10, chia bốn lớp Go for it 8–10, Ready 5–7, Pace Yourself 2–4, Recover 0–1. Đầu vào là Activity/Training Load, vitals ngày và đêm gồm HRV, và sleep score; cần ít nhất 7 đêm dữ liệu và đã nhập chiều cao, cân nặng, tuổi [36][37]. App Health mới (Insights, tab Longevity, Movement Evaluations bằng camera iPhone + Watch, exercise plans) được hứa “later this year, starting in U.S. English” [36] | App Health mới bị rút khỏi iOS 27.2 beta 4; iOS 27.2 phát hành 2026-10-26 không có nó [38][39]. Workout Buddy không cần iPhone ở gần nhưng chỉ nói tiếng Anh và Tây Ban Nha [40]. Fitness+ có ở Việt Nam từ 2025-12-15 với giá 69k/th hoặc 499k/năm; bài tập bằng tiếng Anh, phụ đề 7 ngôn ngữ, không có tiếng Việt [49] |
| Google | Coach của Fitbit ra bản preview ngày 2026-02-10 (iOS ở Mỹ, cùng UK, CA, AU, NZ, SG; cần Premium) [44], mở thêm 31 nước ngày 2026-04-09 [45]. App Fitbit đổi tên thành Google Health ngày 2026-05-07. Google Health Coach ra “toàn cầu” ngày 2026-05-19 trong Google Health Premium $9.99/th hoặc $99/năm (gồm sẵn trong Google AI Pro/Ultra), có ghi bữa ăn bằng ảnh và lập giáo án tập [46][47] | Tài liệu không xác nhận có ở Việt Nam hay có tiếng Việt |
| OpenAI | ChatGPT Health giới thiệu ngày 2026-01-07; từ 2026-07-23 mở cho mọi người dùng Mỹ từ 18 tuổi trên web và iOS, các gói Free/Go/Plus/Pro, có connector Apple Health [41][42] | Chỉ ở Mỹ |
| Anthropic | Claude kết nối Apple Health ở dạng beta cho gói Pro/Max tại Mỹ từ 01/2026 [43] | Chỉ ở Mỹ |

Apple Intelligence đã hỗ trợ tiếng Việt [36] và Siri có tiếng Việt từ 04/2025 [50]. Apple nói Siri AI tiếng Việt sẽ có “by the end of the year” (thông cáo 2026-10-26) [48]. Apple hoàn toàn có thể bản địa hóa các tính năng sức khỏe sau này, nên cần kiểm tra lại sau mỗi bản iOS 27.x.

Kết luận: điểm readiness và chat AI đã thành hàng phổ thông, đang được bán kèm hoặc cho miễn phí. Cách đúng là dùng tín hiệu của nền tảng khi đọc được, và dồn công sức vào bối cảnh Việt Nam, liên kết ăn với tập, và khả năng giải thích. Cần sửa một điểm theo phần “Cardio, heart rate, recovery, sleep, steps & environment”: điểm readiness và Sleep Score của Apple không có HealthKit identifier, nên app bên thứ ba không đọc được. Khuyến nghị ban đầu “đọc readiness của Apple khi có” phải đổi thành “để người dùng tự nhập lớp readiness Apple đang hiển thị, hoặc tự tính từ HRV, nhịp tim nghỉ và giấc ngủ”.

### 5.2.6 Thị trường Việt Nam

Ở Việt Nam, phần lớn app nước ngoài dẫn đầu có rất ít người dùng: MacroFactor có 12 rating, trong khi app nội địa Calories: Eat Clean có 36,078 [3][51]. App nội địa rẻ và biết món Việt. Tuy vậy, chưa app nào có lượng người dùng đáng kể mà vừa có giáo án sức mạnh thích ứng, vừa gắn giáo án đó với dinh dưỡng và dữ liệu wearable.

**App dinh dưỡng của Việt Nam.** (Đã sửa theo kiểm chứng) Nhóm này không chỉ đếm calo. Caloer quảng bá giáo án tập theo cấp độ và kế hoạch ăn–tập cá nhân. The Meal ghi vận động, nhịp tim, giấc ngủ và lập thực đơn bằng AI. Eatsy, CalSnap và Nutree tạo thực đơn cá nhân hóa [52][53][54][55][58].

| App | Rating (lượt) | Giá (App Store VN) | Điểm chính |
|---|---|---|---|
| Calories: Eat Clean [51] | 4.84★ (36,078) | 69k/th; 99k/3 th; 149k/năm | Nhiều rating nhất nhóm; metadata chỉ ghi EN |
| CalSnap [52] | 4.82★ (13,213); ra 2025-07-31 | 129k–599k | Ghi bằng ảnh AI; thực đơn cá nhân |
| Caloer [53] | 4.72★ (4,989) | 209k–249k/3 th; 459k–499k/năm | CSDL món Việt; theo dõi cân nặng và buổi tập; giáo án theo cấp độ; metadata không ghi VI dù giao diện tiếng Việt |
| Eatsy [54] | 4.69★ (4,375) | 104k–899k | Ảnh/giọng nói AI; tự gọi là “personal AI nutrition coach”; thực đơn; cân thông minh; đồng bộ bước chân từ Apple Health; metadata chỉ ghi VI |
| Wao [54] | 4.66★ (1,457) | 39k/tuần; 79k/th; 599k/năm | “Built for Vietnamese food”, có cả món đường phố và trà sữa |
| the Meal [55] | 4.56★ (163) | Plus 79k/th hoặc 399k/năm; Pro 149k/th hoặc 799k/năm | Ảnh AI; dữ liệu Viện Dinh dưỡng (VDD) + USDA; đọc kết quả xét nghiệm máu |
| Nutree: Eat With Science [58] | 4,037 rating; ra 2026-02-20 | — | (Bổ sung theo kiểm chứng) Của NUTREE AI VIETNAM JSC; gợi ý bữa ăn bằng AI “dựa trên khoa học”; có VI |

**App AI-PT và app phòng tập của Việt Nam.** (Đã sửa theo kiểm chứng) Nhận định ban đầu coi YouPT AI và ZyGym là “những app AI-PT Việt đầu tiên” là sai. Lượt kiểm chứng tìm thấy ít nhất bốn app khác ra trước hoặc cùng đợt. Tất cả đều chưa có người dùng đáng kể.

| App | Ra mắt | Rating | Giá | Tính năng |
|---|---|---|---|---|
| YouPT AI [56] | 2026-07-28 | 0 | Lite 59k/th hoặc 499k/năm; Standard 129k/th hoặc 1.099 tr/năm; Pro 219k/th hoặc 1.899 tr/năm | Giáo án cá nhân theo mục tiêu, cơ thể, kinh nghiệm, lịch và dụng cụ; lập kế hoạch dựa trên chỉ số InBody; ghi set, rep, mức tạ, thời gian nghỉ; dinh dưỡng AI từ ảnh hoặc mô tả, cho sửa khẩu phần; metadata EN/VI |
| ZyGym [57] | 2026-08-13 | 0 | — | Kế hoạch ăn và tập theo tuần với mục tiêu calo; thực đơn từng bữa; tránh bài theo chấn thương; check-in hằng ngày; đồng hồ set/nghỉ; AI coach đọc log, kể cả tư vấn khi chững cân |
| GymBai (“AI Workout Plan & Form Check”), PT Online Pro, MiuFit (món Việt), FitPath AI [59] | Lần lượt 2026-06-11, 2026-07-22, 2026-07-26, 2026-10-24 | 0–1 | — | App AI coach kết hợp tập và ăn của nhà phát triển Việt |
| Cali Life của California Fitness & Yoga [60][61] | 2026-03-27 | — | Dành cho hội viên | Thẻ hội viên, đặt lớp, giáo án; chạy cả dưới dạng Zalo Mini App |

**App nước ngoài có tiếng Việt.** (Đã sửa theo kiểm chứng) Nhận định “trong 27 app phương Tây chỉ Bevel, Strava và Garmin có tiếng Việt” không tái lập được, vì bộ 27 app chưa từng được liệt kê rõ. Thực tế, Strava (khoảng 31,310 rating), Leap Health với 30 Day Fitness (16,416) và Home Workout (8,719), FITNESS ONLINE với Gym Workout (14,910; có giáo án tập, thực đơn và chat với coach), Fitness Planner Gym Workout AI (848), BodBot và Lyfta đều có tiếng Việt [58]. Các app “dẫn đầu” không có VI thì có rất ít người dùng ở Việt Nam: MyFitnessPal 6,582; Cal AI 2,344; Hevy 821; WHOOP 541; Fitbod 225; Oura 98; MacroFactor 12 (theo tra cứu App Store VN ngày 2026-10-27 trong nghiên cứu và lượt kiểm chứng). Khoảng trống mở vì thế hẹp hơn: không phải “app fitness tiếng Việt” nói chung, mà là coach AI tiếng Việt kết hợp tập và dinh dưỡng, có lượng người dùng thật.

**Giá PT người thật ở Việt Nam.**

| Hình thức | Giá | Nguồn |
|---|---|---|
| PT trực tiếp | 200k–2.5 tr/buổi, tức 3–25 tr/tháng (07/2026) | [62] |
| PT trực tiếp ở Hà Nội và TP.HCM | 300k–1 tr/buổi | [63] |
| PT online 1-1 qua video | 350k–400k/giờ, 12 buổi/tháng | [64] |
| Giáo án online có kiểm tra kỹ thuật qua video | 2–4 tr/tháng | [64] |
| PT online (tổng hợp) | 1.5–5 tr/tháng (06/2026) | [65] |

Đây là trang của nhà cung cấp hoặc trang SEO nên bằng chứng yếu, nhưng các con số khá nhất quán. Một độc giả VnExpress kể đã trả 13.5 tr cho gói PT rồi bị ép mua thực phẩm chức năng [66].

### 5.2.7 Ma trận năng lực

Các cột: (A) ghi bữa ăn bằng AI; (B) hiểu món Việt; (C) lập trình tập sức mạnh thích ứng; (D) dùng dữ liệu wearable/recovery; (E) coach AI hội thoại; (F) dùng được bằng tiếng Việt tại Việt Nam; (G) giải thích kèm nguồn cho từng khuyến nghị. Ký hiệu: ✓ có theo tài liệu; ~ có một phần hoặc có điều kiện; — không thấy trong tài liệu; ? chưa rõ.

| App | A | B | C | D | E | F | G | VN rating |
|---|---|---|---|---|---|---|---|---|
| MacroFactor (+ Workouts) | ✓ | — | ✓ (app riêng) | ~ (đồng bộ Apple Health) | — | — | ~ (bài viết phương pháp chung) | 12 |
| MyFitnessPal | ✓ | — | — | — | ✓ | — | — | 6,582 |
| Fitbod | — | — | ✓ | — | — | — | — | 225 |
| Bevel | ✓ | — | ~ | ✓ | ✓ (trả phí) | ✓ | — | 127 |
| WHOOP | — | — | — | ✓ | ~ | — | — | 541 |
| Oura | — | — | — | ✓ | ✓ | — | — | 98 |
| Strava | — | — | — | ✓ | ~ (chỉ sức bền) | ✓ | — | ~31,310 |
| Google Health Coach | ✓ | — | ~ | ✓ | ✓ | ? | — | — |
| Apple (S12/Ultra 4, iOS 27) | — | — | ~ (chưa phát hành) | ✓ | ~ (chỉ EN/ES) | ~ | — | — |
| ChatGPT Health, Claude | — | — | — | ✓ (chỉ ở Mỹ) | ✓ | — | — | — |
| Calories: Eat Clean, CalSnap, Wao | ✓ | ✓ | — | — | — | ✓ | — | 1,457–36,078 |
| Caloer | ✓ | ✓ | ~ | — | — | ✓ | — | 4,989 |
| the Meal | ✓ | ✓ | ~ | ~ | ~ (thực đơn AI) | ✓ | — | 163 |
| Eatsy | ✓ | ✓ | — | ~ (bước chân) | ✓ | ✓ | — | 4,375 |
| YouPT AI | ✓ | ? | ✓ | — | ~ | ✓ | — | 0 |
| ZyGym | ? | ? | ✓ | — | ✓ | ✓ | — | 0 |
| FITNESS ONLINE Gym Workout | — | ? | ~ | — | ~ (chat với coach) | ✓ | — | 14,910 |
| **Mục tiêu v1 của dự án** | ✓ (xác nhận trước khi lưu) | ✓ (kèm dầu, nước chấm, mâm cơm) | ✓ | ~ (qua cầu nối, có độ trễ) | ~ (lớp mỏng) | ✓ | ✓ | — |

Không hàng nào có đủ B + C + D + G mà đồng thời có người dùng. Cột G (giải thích kèm nguồn cho từng khuyến nghị) trống ở mọi đối thủ đã khảo sát.

### 5.2.8 Neo giá và định vị

- **Neo giá**, nếu sau này mở cho người khác (giá ngày 2026-10-27): app calo Việt khoảng 39k–149k/tháng [51][54][55]; Apple Fitness+ 69k/tháng [49]; các app nước ngoài trả phí dẫn đầu 219k–499k/tháng (MyFitnessPal, MacroFactor, Fitbod, Bevel) [3][4][11][27]; PT online 2–4 tr/tháng [64]. Khoảng cách giữa giá app và giá PT người thật chính là cơ hội. Một PT AI cá nhân có giáo án, check-in tuần và phản hồi kỹ thuật có thể thay một dịch vụ 2–4 tr/tháng.
- **Định vị** (đã sửa theo kiểm chứng): “một PT nói tiếng Việt, hiểu mâm cơm, quán nhậu và thời tiết Việt Nam; gắn giáo án sức mạnh/cardio với dinh dưỡng món Việt và dữ liệu wearable; giải thích được mọi con số”. Khác biệt nằm ở kiến thức món ăn và đồ uống Việt, ở lời giải thích bằng tiếng Việt và ở bối cảnh địa phương, chứ không nằm ở chuyện “có AI”.
- **Đối thủ cần theo dõi:** YouPT AI, ZyGym, GymBai, PT Online Pro, MiuFit, FitPath AI (cùng ý tưởng, chưa có người dùng) [56][57][59]; Nutree, Caloer, the Meal (dinh dưỡng, đã có người dùng) [53][55][58]; FITNESS ONLINE (giáo án và thực đơn bằng tiếng Việt, đã có người dùng) [58]. Chia sẻ bằng link Zalo hợp thói quen Việt; Cali Life chạy được cả dạng Zalo Mini App [61].

## 5.3 Nỗi đau người dùng

| # | Nỗi đau | Độ mạnh bằng chứng | Hệ quả thiết kế |
|---|---|---|---|
| 1 | Ghi chép nặng nề dẫn tới bỏ cuộc | Mạnh về xu hướng; số liệu riêng cho app fitness còn yếu | Lấy check-in tuần làm trục; chấp nhận ngày “đủ tốt”; ghi dưới 60–90 s/ngày; KPI chính là % ngày có ghi |
| 2 | Calo ước từ ảnh sai lệch lớn | Vừa | AI đề xuất, người dùng xác nhận; hiện dải bất định; đồ uống dùng preset |
| 3 | Dầu mỡ, nước chấm, muối “vô hình” | Yếu đến vừa | Nút chỉnh dầu và nước chấm, công tắc cách nấu, tổng muối theo tuần |
| 4 | Paywall, quảng cáo, lỗi, mất dữ liệu | Yếu (gắn nhãn theo từ khóa) | Không quảng cáo, không paywall; xuất dữ liệu và sao lưu; hiện “đồng bộ lần cuối” |
| 5 | Dữ liệu nằm rải rác ở nhiều app | Yếu | Một mô hình dữ liệu chung cho ăn, tập, số đo, bối cảnh; một cầu nối Apple Health |
| 6 | Lời khuyên AI chung chung, có thể bịa | Vừa | Luật và thuật toán quyết định; LLM giải thích và trích từ thư viện tuyển chọn |
| 7 | Mất niềm tin (PT bán hàng, quảng cáo giảm cân lừa đảo) | Yếu | Không bán sản phẩm; khuyến nghị nào cũng có “Vì sao?” và nguồn |
| 8 | Nguy cơ rối loạn ăn uống khi theo dõi calo/cân nặng | Vừa | Ngôn ngữ trung tính, không có “ngày đỏ”, có sàn calo và chế độ ẩn số |

### 5.3.1 Ghi chép nặng nề và bỏ cuộc (đã sửa theo kiểm chứng)

- Krebs & Duncan (2015) khảo sát 1,604 người dùng điện thoại ở Mỹ. Trong 934 người đã tải app sức khỏe, 427 người (45.7%) đã bỏ dùng một số app, chủ yếu vì nhập liệu nặng, mất hứng thú và chi phí ẩn [90]. Mẫu số là 934 người dùng app, không phải 1,604, và đây là một khảo sát Mỹ năm 2015 về mọi loại app sức khỏe.
- Meyerowitz-Katz (2020) gộp 17 nghiên cứu (9 RCT, 8 quan sát): tỷ lệ bỏ cuộc gộp 43% (95% CI 29–57; quan sát 49%, RCT 40%; I² >99%) [91]. Đây là can thiệp bệnh mạn tính qua app, không phải app fitness tiêu dùng.
- Business of Apps (trang cập nhật 07/2025, đọc qua bản lưu Wayback vì trang gốc bị Cloudflare chặn) ghi tỷ lệ giữ chân ngày 30 của Health & Fitness khoảng 3%, dữ liệu năm 2023. Đây là nguồn thứ cấp [93].
- RevenueCat SOSA 2026 (dữ liệu 2025) thay cho SOSA 2025. Trung vị trial-to-paid của Health & Fitness là 37.7% (nhóm tứ phân vị cao nhất trên 51.4%), giảm từ 39.9% [94][95]. Câu “gần 30% gói năm bị hủy trong tháng đầu” của SOSA 2025 là số chung mọi danh mục và mô tả phân bố thời điểm hủy. SOSA 2026 viết lại thành: tháng thứ nhất chiếm 35% tổng số lần hủy gói năm (23–50% tùy danh mục). Đó không phải 30% người đăng ký năm.
- Patel và cộng sự (2021) tổng quan 39 nghiên cứu với 67 can thiệp số ở người lớn thừa cân hoặc béo phì. Tự theo dõi nhiều hơn đi kèm giảm cân ở 74% trường hợp, nhưng ít can thiệp đạt mức ghi ≥75% số ngày [92]. Đây là liên quan, không chứng minh nhân quả.
- Chuyện “kiệt sức vì đếm calo sau khoảng 2 tuần” trên r/loseit là giai thoại, chưa kiểm chứng được [73].
- Hệ quả: tối ưu sự đều đặn hơn là độ chính xác. Cho phép ngày chỉ chụp ảnh, nút “giống hôm qua” 1 chạm, bỏ ngày không bị phạt. Mục tiêu dưới 60–90 s ghi chép mỗi ngày, và lấy % ngày có ghi của chính mình làm KPI chính.

### 5.3.2 Calo từ ảnh không đủ chính xác để tự lưu (đã sửa theo kiểm chứng)

- Fridolfsson (2025) dùng 52 ảnh chụp chuẩn hóa trong phòng thí nghiệm. ChatGPT-4o và Claude 3.5 Sonnet (chạy 09/2024) cùng có MAPE năng lượng 35.8%. Gemini 1.5 Pro có MAPE năng lượng 64.2%; khoảng 64–110% trong nhận định ban đầu là của mọi chất dinh dưỡng, cao nhất là protein 109.9%. Mọi model đều ước thấp hơn khi khẩu phần lớn hơn (độ dốc sai lệch −0.23 tới −0.50), và MAPE ở khẩu phần nhỏ thấp hơn khoảng 20–30% so với khẩu phần lớn [77]. Con số 36% vì thế thuộc về hai model năm 2024 trên ảnh chuẩn hóa, không đại diện cho “mọi LLM đa phương thức”.
- Chen (2025, AJCN) dùng 714 ảnh đời thực của 57 học viên dinh dưỡng ở Đài Loan, so với nhật ký cân 3 ngày. Tỷ lệ nhận diện món chỉ từ ảnh là 74% với bot tùy biến và 59% với GPT-4o. Cả bốn cấu hình, kể cả cấu hình chỉ có ảnh, đều giữ tổng năng lượng trung bình mỗi ngày trong biên tương đương ±10–20%. Thêm tên món làm sai lệch trung bình giảm từ −183/−139 xuống −53/−24 kcal/ngày [78]. Đây là kết quả ở mức nhóm, trên tổng năng lượng cả ngày, với khoảng đồng thuận cá nhân rộng (khoảng ±300 kcal/ngày). Nghiên cứu cũng không thử bước người dùng xác nhận khẩu phần. Nhận định ban đầu “chỉ đạt ±10–20% khi đã nêu tên món và xác nhận khẩu phần” vì thế là sai.
- Nakagawa (2026): Claude Sonnet 4.6 gần bằng Opus 4.6 (MedAPE chênh 1–3 điểm %), cả hai tốt hơn hẳn Haiku 4.5. Sai số năng lượng tuyệt đối (MAE) của Sonnet trên bộ SNAPMe là 116.9 kcal, và MedAPE của muối là 34–64% [79]. Nghiên cứu tiếp theo của cùng nhóm xác định khẩu phần là nguồn sai số chính [80].
- Carrillo-Larco (2026): Gemma-3 27B được cho cả tên món lẫn ảnh, vậy mà calo chỉ khớp với công thức sách nấu ăn ở 45% trong 510 bữa trưa Peru (MAE 108 kcal). Model nhỏ hơn còn tệ hơn [81]. Đây không phải phép thử “chỉ có ảnh” như nhận định ban đầu.
- Wang (2026, JMIR Diabetes): GPT-4o và GPT-5.1 trả số khác nhau cho cùng một bữa qua các lần gọi lặp lại và khi đổi góc chụp hoặc cách bày đĩa, kể cả khi đặt chế độ tất định [82]. Ngược lại, Isobe (2026) thấy GPT-4o và Gemini 1.5 Pro thường nằm trong ±10% trên ảnh suất ăn bệnh viện có kiểm soát [83]. Sai số phụ thuộc mạnh vào bối cảnh chụp.
- Phần “Food data & logging tech (Vietnam focus)” bổ sung preprint SeeFood (2026-10-24, chưa bình duyệt) trên 1,680 ảnh đời thực: MAPE 52–90% tùy chất; ảnh chỉ có đồ uống sai tới 312% vì không thấy đường hòa tan; thêm vật làm mốc kích thước không giúp gì.
- Review người dùng: lượt rút dữ liệu ban đầu ghi 31 trong 135 review ≤2★ của Cal AI (08–10/2026) nói về độ chính xác. Người kiểm chứng không tái lập được con số này (họ thấy khoảng 37–42 trong 238 review ≤2★ từ 2026-07-05 tới 2026-10-25), nhưng xu hướng thì đúng. Có một review 1★ ngày 2026-10-08 kể cùng một đĩa quét hai lần ra hai con số khác nhau [8][69]. Ở Việt Nam, Caloer đọc thịt luộc thành thịt kho và cà muối thành trứng; the Meal sai 400–500 kcal và bịa nguyên liệu [72].
- Hệ quả: “AI đề xuất, người dùng xác nhận”, luôn hiện dải bất định, đồ uống không ước từ ảnh, natri lấy từ công thức món chứ không lấy từ ảnh.

### 5.3.3 Dầu mỡ, nước chấm và muối

- Trong một thread voz.vn (2026-08-16) bàn về bài báo đếm calo của Tuổi Trẻ, người dùng nói app chỉ ước lượng, và 1 hay 2 thìa dầu đã làm calo thay đổi nhiều [68]. Chen (2025) liệt kê trạng thái nấu là một đầu vào giúp AI ước tính tốt hơn [78].
- STEPS 2021: người Việt ăn trung bình 8.1 g muối/ngày (nam 9.1, nữ 7.1; ước từ natri niệu), so với khuyến nghị dưới 5 g của WHO; 78.2% luôn hoặc thường thêm muối hay nước chấm mặn [124]. Theo phần “Food data & logging tech (Vietnam focus)”, bản ghi “Phở bò tái chín” của Viện Dinh dưỡng có 2,657 mg natri mỗi tô, tức khoảng 6.6 g muối.
- Hệ quả: mỗi món có nút dầu (ít/vừa/nhiều), nút nước chấm, công tắc cách nấu (luộc/hấp/xào/chiên), và một tổng muối theo tuần.

### 5.3.4 Paywall, quảng cáo, lỗi và mất dữ liệu

- Review ≤2★ ở Mỹ (RSS ngày 2026-10-27; gắn nhãn theo từ khóa nên chỉ là ước lượng; RSS chỉ trả review có lời gần nhất nên không đại diện cho mức 4.7–4.9★ chung):
  - MyFitnessPal: 226 trong 500 review (09–10/2026). Thanh toán 92, lỗi/đồng bộ 42, quảng cáo 33, CSDL cộng đồng sai và barcode lỗi 33, độ chính xác 24, ghi chép phiền 24 [70].
  - MacroFactor: 127 trong 500 (08/2025–10/2026). Thanh toán 67, độ chính xác 26, CSDL 19, lỗi kể cả đồng bộ Apple Health 19 [71].
  - Cal AI: 135 trong 300 (08–10/2026). Thanh toán 72, độ chính xác 31 (con số này không tái lập được, như mục 5.3.2), lỗi/đồng bộ 18 [69].
  - Fitbod: 14 trong 50. Thanh toán 9, “chung chung/lặp lại” 3 (cùng phương pháp; tài liệu không kèm URL feed).
- Review ≤2★ ở Việt Nam (RSS App Store VN, 2026-10-27) [72]:
  - Caloer: 105 trong 500. Lỗi 50, CSDL 17; quét lỗi tới khi hết lượt; mất dữ liệu sau cập nhật.
  - Eatsy: 63 trong 157. Lỗi 17, thanh toán 15, thiếu món 11, quảng cáo 11.
  - Wao: 39 trong 235. Thanh toán 19, CSDL 9; thiếu “bánh mì gà xé”; chức năng sửa nguyên liệu bị chuyển vào paywall; bị trừ tiền sau khi đã xóa app.
  - Calories: Eat Clean: 55 trong 289. Lỗi 15, ít món hoặc sai đơn vị 12; “xem 5 quảng cáo cho 1 lần phân tích”.
  - CalSnap: 16 trong 156. Quảng cáo dài; khoản 599k/năm không rõ ràng; không theo dõi chất xơ (một người tiểu đường phản ánh).
- Kiểu kiếm tiền nên tránh: Cal AI bán “Streak Restore” $0.99 cùng nhiều SKU $2.99–$29.99 [8]. Lally (2010) cho thấy bỏ lỡ một lần không ảnh hưởng đáng kể tới việc hình thành thói quen, nên phạt khi đứt chuỗi không có cơ sở [101].
- Hệ quả: app cá nhân không quảng cáo, không paywall; ưu tiên dữ liệu đã kiểm chứng (dựa trên Viện Dinh dưỡng) thay vì dữ liệu cộng đồng; có xuất dữ liệu và sao lưu; có theo dõi chất xơ.

### 5.3.5 Dữ liệu rải rác ở nhiều app

Một thread r/minimalism phê phán việc chồng nhiều gói thuê bao [74]; người dùng r/workout đi tìm một app cho cả tập lẫn ăn [75]. Chính MacroFactor cũng tách thành hai app với gói chung $89.99/năm [1]. Review của MyFitnessPal và MacroFactor nêu lỗi đồng bộ Apple Health [70][71]; một review CalSnap kể app liên kết không cập nhật calo tiêu hao [72]. Bằng chứng yếu, nhưng hệ quả rõ: dùng một mô hình dữ liệu chung cho ăn, tập, số đo và bối cảnh; một cầu nối Apple Health; và luôn hiện trạng thái đồng bộ.

### 5.3.6 Lời khuyên AI chung chung, có thể bịa

- Zaleski (2024): khuyến nghị tập luyện của chatbot chỉ đầy đủ ở 41.2% (107/260) dù chính xác ở 90.7% (146/161). Văn bản khó đọc ở mức đại học (Flesch-Kincaid 13.7). Phần lớn sai sót liên quan tới việc có cần khám sức khỏe trước khi tập hay không. Nhóm tác giả cũng ghi nhận nguy cơ thiên lệch và phân biệt đối xử nói chung; nhận định ban đầu “thiên lệch theo tuổi” là cách đọc hẹp [96].
- Dergaa (2026), scoping review 32 nghiên cứu: độ chính xác dao động rộng; nguy cơ bịa đặt (hallucination) ở chatbot đa dụng là nghiêm trọng và giảm đáng kể khi có truy xuất tài liệu (retrieval-augmented); bằng chứng chưa đủ cho dùng lâm sàng không giám sát [97].
- Trên Reddit, người dùng nhờ ChatGPT lập giáo án rồi đem đi hỏi người khác sửa [76].
- Phần “AI coach architecture & LLM health-coaching research” bổ sung nghiên cứu PHIA của Google: với câu hỏi số liệu trên dữ liệu wearable (tổng hợp), suy luận số ngay trong văn bản chỉ đúng 22%, sinh code đúng 74%, agent dùng công cụ đúng 84% (Gemini 1.0 Ultra; tác giả đều là nhân viên Google).
- Hệ quả: luật và thuật toán quyết định; LLM chỉ giải thích, cá nhân hóa câu chữ và trích từ thư viện tuyển chọn; lưu mã nguồn bằng chứng (evidence ID) cho từng khuyến nghị.

### 5.3.7 Mất niềm tin

VnExpress (2024-12-30) đăng chuyện một PT trở mặt sau khi khách đã trả gói 13.5 tr mà từ chối mua thực phẩm chức năng [66]. Tuổi Trẻ (2025-03-04) đưa tin Sở Y tế TP.HCM cảnh báo quảng cáo “giảm béo không xâm lấn” [67]. Một review Caloer kể nhóm cộng đồng của app bán gói giảm cân và loại thành viên trả lời đúng [53]. Hệ quả: app không bán sản phẩm nào; khuyến nghị nào cũng hiện lý do và nguồn.

### 5.3.8 Nguy cơ rối loạn ăn uống

Anderberg (2025) tổng quan 38 bài, chủ yếu là nghiên cứu cắt ngang: người dùng app ăn kiêng/fitness có nhiều triệu chứng rối loạn ăn uống, lo ngại hình thể và tập cưỡng ép hơn; nghiên cứu định tính ghi nhận áp lực và cảm giác tội lỗi [98]. Meta-analysis của Roth (2024; tổng quan 28 nghiên cứu, n=17,370; gộp 9 nghiên cứu, n=13,507) cho hệ số tương quan giữa tự theo dõi cân nặng và triệu chứng là r=0.13 (95% CI −0.02 tới 0.28; p=0.08), không có ý nghĩa thống kê [99]. Simpson & Mazzeo (2017; n=493 sinh viên) thấy người dùng app đếm calo lo âu về ăn uống và hạn chế ăn nhiều hơn [100]. Hệ quả: ngôn ngữ trung tính, không có “ngày đỏ”, có sàn calo và chế độ ẩn số. Điểm này càng quan trọng nếu sau này gia đình hoặc bạn bè cùng dùng.

### 5.3.9 Bối cảnh Việt Nam làm mặc định khác đi

| Chỉ số | Giá trị | Hệ quả cho mặc định của app |
|---|---|---|
| Thiếu vận động (STEPS 2021, 18–69 tuổi, n=4,738) | 22.2% chung, 28.3% ở thành thị; giảm từ 28.1% năm 2015 [124] | Tập trung vào NEAT cho người thành thị |
| Thừa cân/béo phì | 19.5% thừa cân theo ngưỡng quốc tế BMI ≥25 (tăng từ 15.6% năm 2015), 2.1% béo phì [124] | Thông điệp nguy cơ dùng ngưỡng hành động y tế công cộng cho người châu Á 23.0 và 27.5 kg/m² (WHO 2004) [89]. STEPS dùng ngưỡng quốc tế, nên đây là lựa chọn thiết kế của app |
| Rau quả | Khoảng 60% ăn thiếu rau quả [124] | Theo dõi chất xơ |
| Muối | 8.1 g/ngày; 78.2% luôn/thường thêm muối hoặc nước chấm [124] | Module muối và nước chấm |
| Rượu bia | 64.2% nam uống trong 30 ngày qua; 28.5% nam từng uống nhiều (≥6 ly một lần; chung 14.7%, nữ 1.0%); 27.3% người uống lái xe trong vòng 2 giờ [124]. Việt Nam uống khoảng 4.58 tỷ lít bia năm 2024, hạng 8 thế giới (2.4% tổng toàn cầu) [125] | Chế độ nhậu |
| Xe máy | 84,003,180 xe đăng ký (2026-07-08) [126] | Mục tiêu bước chân và “exercise snack” |
| Trà sữa | Khoảng US$360M/năm, thị trường lớn thứ 3 Đông Nam Á (số liệu 2022) [127] | Preset đồ uống |
| Không khí | Hà Nội: PM2.5 trung bình năm 2025 là 45.9 µg/m³, thủ đô ô nhiễm thứ 7, hơn 9 lần mức WHO, tệ nhất tháng 12–1 [128] | Lịch cardio theo AQI (giá trị thấp hơn ở Đà Nẵng) |
| Nóng ẩm | Đà Nẵng 14:00 ngày 2026-10-27: 30.2 °C, độ ẩm 58%, nhiệt độ cảm nhận 33.4 °C; Hà Nội 08:00 cùng ngày: PM2.5 35.7 µg/m³, US AQI 148 (mẫu Open-Meteo) [133] | Chốt chặn nóng ẩm |

Báo cáo STEPS 2021 do WHO WPRO xuất bản năm 2025 theo giấy phép CC BY-NC-SA 3.0 IGO. App được dùng từng con số có trích nguồn, nhưng không chép bảng biểu nếu sau này có thương mại hóa.

## 5.4 Tính năng khác biệt: chấm điểm và xếp hạng lại

### 5.4.1 Cách chấm

Điểm = V × F × E × U. Mỗi yếu tố từ 1 tới 5, tối đa 625.

- **V (giá trị)** cho một người dùng ở Đà Nẵng, bằng tần suất dùng × tác động.
- **F (khả thi)** khi là web app trên Màn hình chính iPhone do một người làm: 5 = PWA thuần; 4 = PWA + LLM phía server; 3 = cần cầu nối Apple Health hoặc ML on-device nặng; 2 = cảm biến trình duyệt chưa được kiểm chứng; 1 = chỉ làm được bằng app native.
- **E (bằng chứng):** 5 = meta-analysis hoặc position stand; 4 = nhiều nghiên cứu kiểm chứng hoặc RCT; 3 = một nghiên cứu kiểm chứng, RCT nhỏ hoặc đồng thuận chuyên gia; 2 = gián tiếp hoặc quan sát; 1 = không có.
- **U (độc đáo)** so với các app đã khảo sát: 5 = chưa thấy ai làm; 3 = đã có nhưng không bằng tiếng Việt hoặc không trong bối cảnh này; 1 = hàng phổ thông.
- Hòa điểm thì so V trước, rồi tới F.

Đây là heuristic kiểu RICE. Dạng nhân thiên vị các tính năng phụ rẻ mà độc đáo, nên tính năng lõi được kéo vào v1 theo quan hệ phụ thuộc trong vòng lặp ăn → tập → xem lại → điều chỉnh, chứ không chỉ theo điểm. Thang F chỉ đo nền tảng. Công sức làm dữ liệu và rào cản pháp lý được ghi ở cột riêng để không làm méo điểm F.

### 5.4.2 Những phát hiện ở phần khác làm thay đổi tính khả thi

1. **Apple Health không có đường web.** iOS 26/27 không có web API cho HealthKit, nên web app không tự đọc được Apple Health. Các đường còn lại:
   - Health Auto Export Premium. Trên App Store US: $1.99/th, $6.99/năm hoặc $24.99 trọn đời; bản Basic $2.99 một lần chỉ cho xuất tay và chạy Shortcuts; có dùng thử 7 ngày [135]. Trên App Store VN: 49k/th, 199k/năm hoặc 799k trọn đời.
   - Shortcuts: miễn phí, nhưng không lấy được workout và lộ trình.
   - File export.zip xuất một lần.
   
   Tự động hóa chỉ chạy khi iPhone đang mở khóa và iOS cho phép, nên dữ liệu đồng bộ “khi có thể”. Web app cũng không có nhịp tim trực tiếp trong lúc tập (xem phần “iPhone health & wearable data access”).
2. **Không đọc được readiness của Apple.** Điểm readiness và Sleep Score không có HealthKit identifier. Trên Apple Watch đời trước 2026, HRV là SDNN, đo khoảng 2–4 giờ/lần, MAPE khoảng 29% so với dây đo ngực. S12/Ultra 4 đo HRV tới 5 phút/lần. Kiểu RMSSD mới trong iOS 27 chưa có tài liệu về ngữ nghĩa (xem phần “Cardio, heart rate, recovery, sleep, steps & environment”).
3. **Strava ra khỏi pipeline AI** (mục 5.2.4).
4. **Giới hạn của PWA trên iOS.**
   - Web Push chỉ chạy khi app đã được thêm vào Màn hình chính (iOS 16.4+), phải xin quyền sau một lần chạm, và push nào cũng phải hiện thông báo [129].
   - Không có background sync, GPS nền, Web Bluetooth hay rung.
   - SpeechRecognition trong trang không có ở app Màn hình chính; cần thử trên máy thật.
   - BarcodeDetector chỉ có sau cờ thử nghiệm, nên phải dùng zxing-wasm 3.1.6 (MIT) hoặc ponyfill barcode-detector 3.2.3.
   - Screen Wake Lock chạy trong app Màn hình chính từ iOS 18.4. Từ iOS 26, mọi trang được thêm vào Màn hình chính đều mở như web app.
   
   (Xem phần “iOS web-app capabilities & tech stack”.)
5. **CSDL món Việt có, nhưng chưa đủ.** CSDL món trực tuyến của Viện Dinh dưỡng (xây 2025–2026) có 1,024 bản ghi tính theo khẩu phần.
   - Mức đầy đủ: năng lượng và protein gần 100%, natri khoảng 92%, chất xơ khoảng 30%; không có trường đường.
   - Nhiều món miền Bắc có cân từng nguyên liệu, ví dụ “Phở bò tái chín” 503.6 kcal cho tô 832.5 g, “Bún chả” 1,230.6 kcal.
   - Không có mì Quảng, cao lầu, cơm tấm hay trà sữa. Dữ liệu có bản quyền và không có API công khai.
   - Bảng thành phần trực tuyến (853 thực phẩm) thay cho bản PDF 2007 [137], nhưng vẫn có giá trị bất thường, ví dụ natri sữa tươi 352–380 mg/100 g so với 43 mg của USDA.
   
   (Xem phần “Food data & logging tech (Vietnam focus)”.)
6. **Khẩu phần phải khớp cách người dùng nói.** NutriBench cho thấy truy xuất CSDL chỉ giúp khi đơn vị khẩu phần trong CSDL khớp với cách người dùng mô tả; CSDL chỉ lưu số trên 100 g có thể làm kết quả tệ hơn. Kết quả tốt nhất (66.82% câu trả lời sai dưới 7.5 g carbohydrate) là GPT-4o có chain-of-thought và không truy xuất, một mốc từ năm 2024 (cùng phần trên).
7. **Hàng đóng gói.** Ngày 2026-10-27, API Open Food Facts trả về 1,664 sản phẩm gắn nhãn Việt Nam, trong đó 1,263 có thông tin dinh dưỡng; giới hạn 15 lượt đọc sản phẩm/phút/IP. Dữ liệu theo ODbL nên phải ghi nguồn [136]. Theo Thông tư 29/2023/TT-BYT, từ 2026-01-01 nhãn không đúng quy định không được sản xuất, in, nhập khẩu hay sử dụng. Nhãn phải có năng lượng (kcal), protein, carbohydrate, chất béo (g) và natri (mg). Chụp nhãn vì thế là đường dự phòng hợp lý, dù một khảo sát của Viện Dinh dưỡng/WHO (không ghi ngày) thấy chỉ gần 40% sản phẩm ghi natri đúng quy định (cùng phần trên).
8. **Ảnh cơ thể không được đưa cho LLM.** Usage Policy của Anthropic bản đang hiệu lực (2025-09-15) cấm dùng model “to critique anyone's body shape or size”. Bản hiệu lực từ 2026-11-12 cấm cả “shaming, ranking, or critiquing people's bodies based on their size or shape” (xem phần “Body photos, body composition from images & camera form-check”).
9. **WBGT phải tự tính.** Open-Meteo không có biến WBGT (từ chối wet_bulb_globe_temperature), nhưng có wet_bulb_temperature_2m, bức xạ và gió, đủ để tính WBGT theo Liljegren. Gói miễn phí chỉ cho dùng phi thương mại, dưới 10,000 lượt/ngày, dữ liệu theo CC BY 4.0 [133]. Ngoài châu Âu, dữ liệu chất lượng không khí là mô hình CAMS độ phân giải 0.4° (khoảng 45 km), cập nhật 3 giờ/lần (xem phần “Cardio, heart rate, recovery, sleep, steps & environment”).
10. **Kiến trúc AI.** Kết quả PHIA ủng hộ mô hình “engine tính số, LLM giải thích”. Giá Claude theo tài liệu chính thức ngày 2026-10-27, tính trên mỗi triệu token vào/ra: Haiku 5.5 $0.10/$0.50, Sonnet 5.5 $2/$10, Opus 5.5 $4/$20. Với một người dùng nặng và cache nguội (tình huống thực tế của app một người), chi phí khoảng US$12/tháng nếu chỉ dùng Sonnet 5.5 + Haiku 5.5, hoặc khoảng US$22 nếu định tuyến hỗn hợp có Opus 5.5; chỉ xuống khoảng US$8–14 khi cache luôn ấm và có dùng Batch (xem phần “AI coach architecture & LLM health-coaching research”).
11. **Thư viện bài tập phải tự dựng.** Chưa có bộ bài tập mở bằng tiếng Việt nào sạch giấy phép. free-exercise-db (876 bài) dùng được phần chữ (Unlicense), nhưng 1,746 ảnh kèm theo không rõ chủ sở hữu nên không được phát hành [138]. Dữ liệu wger phần lớn theo CC-BY-SA, mã nguồn theo AGPL [139]. PAR-Q+ chỉ được nhúng vào app khi có giấy phép bằng văn bản (xem phần “Exercise knowledge bases & open-source fitness apps” và “Resistance-training programming science”).
12. **Bằng chứng tập luyện mạnh hơn trước.** Position stand năm 2026 của ACSM tổng hợp 137 systematic review, với các kết luận chính:
    - Tập ít nhất 2 buổi/tuần.
    - Phì đại: ít nhất 10 set/nhóm cơ/tuần; đáp ứng theo liều nhưng lợi ích giảm dần.
    - Sức mạnh: 2–3 set/bài với tải ≥80% 1RM.
    - Loại dụng cụ (máy hay tạ tự do), tập tới kiệt sức và mô hình chu kỳ không ảnh hưởng nhất quán.
    
    (Xem phần “Resistance-training programming science”.)

### 5.4.3 Bảng xếp hạng lại 27 tính năng

Cột “V·F·E·U” ghi rõ yếu tố nào đổi (cũ→mới). Điểm in đậm là điểm đã đổi.

| Hạng | # | Tính năng | V·F·E·U | Điểm cũ → mới | Lý do; rào cản dữ liệu/pháp lý | Giai đoạn |
|---|---|---|---|---|---|---|
| 1 | 1 | Chốt chặn nóng ẩm | 4·5·4·4 | 320 → 320 | Không đổi. Dữ liệu: tự tính WBGT; Open-Meteo miễn phí chỉ cho dùng phi thương mại | v1, cụm 4 |
| 2 | 2 | Chỉnh dầu, nước chấm, natri cho từng món Việt | 4·5·3·5 | 300 → 300 | Không đổi. Dữ liệu: natri có ở khoảng 92% bản ghi món của Viện Dinh dưỡng; có bản quyền nên chỉ dùng cá nhân | v1, cụm 1 |
| 3 | 3 | Chế độ nhậu | 4·5·3·5 | 300 → 300 | Không đổi. Trình bày như giảm hại, không bao giờ khuyên uống | v1, cụm 4 |
| 4 | 9 | Checklist buổi tập theo thời gian và dụng cụ (“Tôi có 35 phút”) | 5·5·4→5·2 | 200 → **250** | E tăng nhờ position stand ACSM 2026. Dữ liệu: tự dịch 120–200 bài sang tiếng Việt; không dùng ảnh của free-exercise-db | v1, cụm 2 |
| 5 | 4 | Ghi bữa ăn “món Việt trước” (ảnh/giọng/chữ rồi xác nhận) | 5·4·4·3 | 240 → 240 | Điểm giữ nguyên, MVP đổi: khẩu phần tự nhiên; món miền Trung phải tự cân; barcode qua zxing-wasm; chụp nhãn | v1, cụm 1 |
| 6 | 6 | Động cơ thói quen “dễ tha thứ” + kế hoạch nếu–thì | 4·5·4·3 | 240 → 240 | Không đổi. Push chỉ chạy khi đã cài vào Màn hình chính; nhắc nhở phải do server gửi | v1, cụm 5 |
| 7 | 13 | Preset cà phê, trà sữa, bia | 4·5·2→3·4 | 160 → **240** | E tăng: preprint SeeFood thấy ước tính từ ảnh đồ uống sai 312%; CSDL Viện Dinh dưỡng không có trà sữa | v1, cụm 1 |
| 8 | 5 | “Vì sao?” kèm trích nguồn | 4·4·3·5 | 240 → 240 | Không đổi; PHIA củng cố thiết kế. Pháp lý: thư viện chỉ chứa tóm tắt tự viết và DOI | v1, cụm 5 |
| 9 | 8 | Check-in tuần thích ứng | 5·5·4·2 | 200 → 200 | Không đổi; cần hơn 28 ngày cân hằng ngày để ước tính ổn định | v1, cụm 3 |
| 10 | 7 | Chia phần mâm cơm | 5·4·2·5 | 200 → 200 | Không đổi; chưa có phương pháp được kiểm chứng, giữ dải bất định | v1, cụm 1 |
| 11 | 10 | “Đổi nhẹ” món đường phố, cơm bình dân | 4·5·2·5 | 200 → 200 | Không đổi. Dữ liệu: món miền Trung phải tự đo | v1.1 |
| 12 | 14 | Đổi bài ngay khi máy bận | 4·5·4→5·2 | 160 → **200** | E tăng: ACSM 2026 thấy loại dụng cụ không ảnh hưởng nhất quán; khi đổi bài phải đặt lại ước lượng tải | v1, cụm 2 |
| 13 | 11 | Phát hiện chững cân có chẩn đoán | 4·5·3·3 | 180 → 180 | Không đổi | v1, cụm 3 |
| 14 | 12 | Lịch cardio theo AQI | 3·4·3·5 | 180 → 180 | Không đổi. Dữ liệu: mô hình thô (khoảng 45 km); giá trị thấp ở Đà Nẵng | v1, cụm 4 (trọng số thấp) |
| 15 | 15 | Chỉ số đầu vào theo chuẩn châu Á | 3·5·5·2 | 150 → 150 | Không đổi; dùng Mifflin-St Jeor, tránh Schofield | v1, onboarding |
| 16 | 16 | Chế độ Tết và mùa cưới | 3·5·2·5 | 150 → 150 | Không đổi | v1.1, trước mùa Tết |
| 17 | 17 | Tăng NEAT cho người đi xe máy + exercise snack | 4·3·4·3 | 144 → 144 | Điểm giữ nguyên; bỏ ý suy ra exercise snack từ đỉnh nhịp tim vì dữ liệu cầu nối đến trễ | v1.1 |
| 18 | 19 | Ảnh tiến độ có hướng dẫn + số đo bằng thước dây | 4·5·3·2 | 120 → 120 | Điểm giữ nguyên; MVP hẹp lại: ảnh chỉ nằm trên máy, bỏ nhận xét bằng AI | v1, cụm 3 |
| 19 | 18 | Bạn đồng hành qua link Zalo | 3·4→3·4·3 | 144 → **108** | F giảm: xử lý dữ liệu vận động của người khác kéo theo nghĩa vụ đồng ý và luật dữ liệu cá nhân | v2 |
| 20 | 20 | Thực đơn theo ngân sách VND | 4·3·2·4 | 96 → 96 | Không đổi; nút thắt là cập nhật giá | v2 |
| 21 | 21 | Giọng nói tiếng Việt (nhắc khi tập, ghi bằng giọng) | 3·4·2·4 | 96 → 96 | Điểm giữ nguyên; ghi bằng đọc chính tả của bàn phím iOS thay cho SpeechRecognition | v1.1 |
| 22 | 22 | Hồ sơ dụng cụ phòng tập từ ảnh | 3·4·2·3 | 72 → 72 | Không đổi | v1.1 |
| 23 | 24 | Đổi bài theo cơn đau + quy tắc dừng khẩn | 3·5·2·2 | 60 → 60 | Không tính là khác biệt mà là yêu cầu an toàn bắt buộc; dùng logic ACSM 2015, không nhúng PAR-Q+ | v1, cụm 2 (bắt buộc) |
| 24 | 26 | Chat PT AI trên dữ liệu của bạn | 4·4·3·1 | 48 → 48 | Không đổi; hàng phổ thông, chỉ làm lớp mỏng gọi công cụ | v1.1 |
| 25 | 23 | Cổng readiness riêng | 4·3→2·3·2 | 72 → **48** | F giảm: không đọc được điểm của Apple; HRV qua cầu nối thưa và trễ | Gộp vào cụm 4 |
| 26 | 25 | Đếm rep và gợi ý kỹ thuật bằng camera | 3·3→2·3·2 | 54 → **36** | F giảm: chưa có số fps hiện tại của MediaPipe trên Safari iPhone; vị trí đặt máy khác nhau theo từng bài | v2, sau khi đo fps |
| 27 | 27 | Đo HRV bằng camera điện thoại | 2·2·3·2 | 24 → 24 | Không đổi | v2 hoặc bỏ |

Năm cụm v1 giữ nguyên thành phần so với phân tích ban đầu. Thứ thay đổi là thứ hạng (#9, #13, #14 lên; #18, #23, #25 xuống) và nội dung MVP của từng cụm (mục 5.5). Các thay đổi E dựa trên phát hiện đã qua kiểm chứng, riêng #13 dựa trên một preprint chưa bình duyệt.

### 5.4.4 MVP cho các tính năng ngoài năm cụm v1

- **#10 “Đổi nhẹ” món đường phố (v1.1).** Khoảng 50 món đường phố, mỗi món 1–2 cách đổi nhẹ kèm chênh lệch kcal và protein: cơm tấm thêm trứng, bớt mỡ hành; bún chả bớt nước chấm, thêm rau; bánh mì trứng thay pa-tê. Có gợi ý “hôm nay còn thiếu protein”. Bằng chứng chỉ gián tiếp, qua mục tiêu protein của Morton (2018) [117]. Wao ghi được món đường phố nhưng chưa thấy gợi ý đổi món [54].
- **#16 Chế độ Tết và mùa cưới (v1.1, trước mùa Tết).** Giai đoạn duy trì 2–3 tuần; preset mâm cỗ (bánh chưng, giò lụa, thịt đông, nem, mứt) và tiệc cưới; kế hoạch quay lại sau lễ; thông báo “tăng do giữ nước” khi cân. Căn cứ là Yanovski (2000), một bằng chứng phương Tây chưa chắc áp dụng được [108].
- **#17 NEAT cho người đi xe máy (v1.1).** Bước chân lấy từ Apple Health qua cầu nối hoặc nhập tay.
  - baseline = trung vị bước chân 7 ngày gần nhất.
  - Cứ 2 tuần: mục tiêu = min(mục tiêu + 750, trần). Trần là 8,000–10,000 bước nếu dưới 60 tuổi, 6,000–8,000 nếu từ 60 tuổi [122]. Mức +750 là heuristic.
  - Thêm 3 lần “exercise snack” 1–2 phút mỗi ngày (leo thang, đi nhanh), ghi bằng 1 chạm, và lời nhắc “gửi xe xa hơn”.
  
  Paluch (2022; 15 cohort, 47,471 người): nhóm đi bộ nhiều nhất so với ít nhất có HR 0.47 [122]. Stamatakis (2022; 25,241 người không tập thể dục): 3 lần/ngày, mỗi lần 1–2 phút vận động mạnh, đi kèm tử vong chung và do ung thư thấp hơn 38–40%, do tim mạch thấp hơn 48–49%. Đây là dữ liệu quan sát, tuổi trung bình 61.8 [123].
- **#21 Giọng nói tiếng Việt (v1.1).** Nhắc giờ nghỉ và đếm rep bằng speechSynthesis vi-VN. Cần nghe thử trên iPhone, vì giọng “Linh” được mô tả là chất lượng cơ bản (chưa kiểm chứng). Ghi bằng giọng qua đọc chính tả của bàn phím iOS (có tiếng Việt), sau đó LLM phân tích. Siri có tiếng Việt từ 04/2025 [50]; Workout Buddy của Apple chỉ có EN/ES [40]. Singh (2023) thấy chatbot dạng chữ hoặc AI hiệu quả hơn chatbot giọng nói cho việc ăn rau quả [105].
- **#22 Hồ sơ dụng cụ phòng tập từ ảnh (v1.1).** Chụp giá tạ và máy; LLM thị giác lập danh sách dụng cụ; người dùng xác nhận. MacroFactor đã có Plate-Stack AI cho khối tạ từ 07/2026 [16].
- **#26 Chat PT AI (v1.1, lớp mỏng).** Chat tiếng Việt gọi công cụ để đọc log của người dùng; mọi thay đổi kế hoạch cần người dùng xác nhận; gặp dấu hiệu nguy hiểm thì chuyển sang hướng dẫn an toàn. Đây là hàng phổ thông: MyFitnessPal, Bevel, Google, ChatGPT, Claude, ZyGym, YouPT AI đều có [6][27][46][42][43][57][56].
- **#20 Thực đơn theo ngân sách VND (v2).** Kế hoạch tuần đạt calo và protein trong một ngân sách VND, với bảng giá chợ/siêu thị sửa được và các combo cơm bình dân. Nút thắt là giữ giá luôn cập nhật.
- **#18 Bạn đồng hành qua Zalo (v2).** Trang mục tiêu chung theo tuần (số buổi hoặc bước chân), thi đua thân thiện, cam kết tự đặt (app không giữ tiền). Patel (2019; n=602, 70.9% nam, Mỹ): nhánh thi đua tăng 920 bước/ngày trong thời gian can thiệp và còn 569 bước/ngày khi theo dõi tiếp; nhánh hỗ trợ (+689) và hợp tác (+637) có ý nghĩa trong can thiệp nhưng phai dần sau đó [103]. Mitchell (2020): thưởng tiền khoảng US$1.40/ngày tăng 607 bước/ngày trong can thiệp (gộp 12 trong 23 RCT) và 514 bước/ngày sau đó, nhưng chỉ 4 trong 18 nghiên cứu còn lợi ích sau can thiệp. Cam kết trong app không dùng tiền nên bằng chứng này chỉ gián tiếp [104]. F giảm vì dữ liệu của người khác kéo theo nghĩa vụ đồng ý theo luật dữ liệu cá nhân [142][143].
- **#25 Đếm rep và gợi ý kỹ thuật bằng camera (v2).** MediaPipe Pose Landmarker (@mediapipe/tasks-vision 1.1.1, Apache-2.0, phát hành 2026-10-14) chạy được trong trình duyệt [131][132]. Chỉ làm squat, push-up và lunge, kèm hướng dẫn đặt máy riêng cho từng bài. Oliosi (2026) thử trên 44 người, mỗi người một bài (22 squat, 22 push-up), với 12 vị trí đặt máy [112]:
  - Tỷ lệ phát hiện trung bình 61.1% với push-up và 61.5% với squat; MAE khoảng 1.1 rep.
  - Squat tốt nhất khi đặt chéo góc ở 200 cm (95.5%, MAE 0.05).
  - Push-up tốt nhất khi đặt chéo góc ở 90–180 cm (85.7%), tệ nhất khi đặt chính diện ở 360 cm (20%, MAE 2.70).
  
  Phải đo fps trên iPhone thật trước khi cam kết. Movement Evaluations của Apple mới được công bố, chưa phát hành [36][39].
- **#27 Đo HRV bằng camera (v2, chỉ khi không có đồng hồ).** Đặt đầu ngón tay lên camera 60 s với đèn flash bật. Safari điều khiển được đèn từ khi lỗi WebKit 280970 được sửa (12/2024) [130]. Plews (2017; n=29): rMSSD đo bằng camera điện thoại khớp với ECG (sai số kỹ thuật CV khoảng 6.35%) [111], nhưng đó là app native; bản chạy trong trình duyệt chưa được kiểm chứng. Đối thủ: Welltory [31].

## 5.5 Năm cụm tính năng cho v1

Năm cụm tạo thành một vòng lặp ăn → tập → xem lại → điều chỉnh, cộng một lớp giải thích và duy trì thói quen. Thành phần giữ nguyên như phân tích ban đầu, nhưng nội dung từng cụm đã sửa theo mục 5.4.2. Phần lõi của mọi cụm làm được bằng PWA (F4–F5). Dữ liệu nhịp tim, quãng đường và vận động mà chủ dự án yêu cầu đi vào v1 qua cầu nối Health Auto Export; với dự án này nên bật ngay từ đầu, dù app vẫn chạy được khi chưa bật. Dữ liệu đó xuất hiện ở hai chỗ: check-in tuần (số phút cardio, quãng đường, thời gian trong từng vùng nhịp tim tính từ chuỗi heartRateData của mỗi workout) và cổng bối cảnh (HRV, nhịp tim nghỉ, giấc ngủ, bước chân). Giới hạn cần nói rõ: dữ liệu đến trễ, và v1 không có nhịp tim trực tiếp trong lúc tập; muốn có thì sau này phải làm thêm một app native nhỏ (xem phần “iPhone health & wearable data access”). Gộp lại, năm cụm phủ mọi năng lực chủ dự án yêu cầu, trừ hai thứ mà bằng chứng bảo nên hoãn hoặc đổi hướng: kiểm tra kỹ thuật bằng camera, và phân tích % mỡ từ ảnh.

| Cụm | Thành phần | Thay đổi sau xếp hạng lại | F của phần lõi |
|---|---|---|---|
| 1. Ghi bữa ăn “món Việt trước” | #4 + #2 + #13 + #7 | Khẩu phần tự nhiên; món miền Trung tự cân; barcode qua zxing-wasm; chụp nhãn; đồ uống không ước từ ảnh | 4 |
| 2. Checklist buổi tập | #9 + #14 + #24 | Thư viện bài tiếng Việt tự dựng; không nhúng PAR-Q+; đổi bài thì đặt lại tải | 5 |
| 3. Check-in tuần | #8 + #11 + #19, cộng #15 ở onboarding | Nhãn “đang hiệu chỉnh” cho tới khi đủ dữ liệu; ảnh chỉ nằm trên máy, bỏ nhận xét bằng AI; thêm tổng hợp cardio (phút, quãng đường, vùng nhịp tim) từ workout nhập qua cầu nối | 5 (dữ liệu cardio qua cầu nối: 3) |
| 4. Cổng bối cảnh hằng ngày | #1 + #3 + #12 + #23 rút gọn | Tự chấm là đầu vào chính; không đọc readiness của Apple; WBGT tự tính | 5 (HRV qua cầu nối: 3) |
| 5. “Vì sao?” + thói quen | #5 + #6 | Push cần cài vào Màn hình chính; thư viện chỉ chứa tóm tắt tự viết | 4–5 |

### Cụm 1 — Ghi bữa ăn “món Việt trước” (#4 + #2 + #13 + #7)

**Mục tiêu đo được:** dưới 20 s mỗi món, dưới 90 s mỗi ngày.

**Luồng MVP.**
1. Người dùng chụp ảnh, gõ, hoặc đọc chính tả bằng bàn phím iOS (“trưa ăn một tô bún bò”).
2. LLM chỉ được chọn trong danh sách món có ID của CSDL (structured output), trả về top-3 món và khẩu phần đề xuất.
3. Người dùng chọn món, chọn S/M/L hoặc gram, chỉnh dầu (ít/vừa/nhiều), nước chấm và cách nấu (luộc/hấp/xào/chiên).
4. Engine tính kcal, protein, chất xơ và natri từ CSDL, hiện dải bất định, rồi mới lưu.
5. Lối tắt: “giống hôm qua”, món yêu thích, và “quán quen” nhớ khẩu phần mặc định.

- **Đồ uống** không ước từ ảnh. Cà phê sữa đá, bạc xỉu và trà sữa dùng preset theo size × % đường × topping; bia theo lon/chai/tươi và độ cồn. Có tổng gram đường thêm vào mỗi tuần và gợi ý nhẹ (50% đường, bỏ trân châu).
- **Mâm cơm:** chụp cả mâm; LLM liệt kê món; người dùng nhập số người ăn, phần của mình cho từng món (ít/vừa/nhiều) và số chén cơm.
- **Hàng đóng gói:** quét barcode bằng zxing-wasm, tra bản sao Open Food Facts cục bộ (ghi nguồn theo ODbL) [136]. Không có thì chụp nhãn dinh dưỡng. Luôn xác nhận trước khi lưu.

**Dữ liệu.** Bắt đầu với khoảng 200 món, hướng tới khoảng 300 (phở, bún bò Huế, mì Quảng, cao lầu, cơm tấm, bánh mì, bánh xèo, xôi, chè...). Món nào cũng có khẩu phần tự nhiên: tô, đĩa, chén, ly, lon. Nguồn gồm CSDL món của Viện Dinh dưỡng (chỉ dùng cá nhân, phải xin phép trước khi mở cho người khác), bảng thành phần thực phẩm [137], và các món Đà Nẵng tự cân. Kiểm tra tự động: tính lại năng lượng từ macro và cảnh báo khi lệch quá 10%; so chéo giữa các nguồn.

**Đánh giá nhận diện món.** Dùng 30VNFoods (25,136 ảnh, 30 món, top-1 77.54%) làm bộ thử ngoại tuyến. Giấy phép ảnh không rõ nên không dùng nó để huấn luyện model thương mại [140]. Link dữ liệu của VinaFood21 (13,950 ảnh, 21 món) hiện trả 404 [141].

**Model.** Dùng Haiku 5.5 để phân tích chữ. Với ảnh, mặc định dùng Sonnet 5.5 cho tới khi bộ thử cá nhân cho thấy Haiku 5.5 đủ tốt. Bộ thử gồm 50 ảnh bữa ăn đã cân và 100 mô tả bằng chữ, chấm theo MAE và % nằm trong ±20%. Nakagawa (2026) ủng hộ model hạng Sonnet, nhưng nghiên cứu đó dùng thế hệ 4.6/4.5 [79].

**Công thức.**
- **Dải bất định:**
  - E_hiển_thị = E_model × (1 + k·[khẩu phần = L])
  - dải = E_hiển_thị × (1 ± b), với b = 0.35 khi chỉ có ảnh, 0.20 khi đã xác nhận món, 0.15 khi đã xác nhận khẩu phần (S/M/L hoặc gram)
  - Khởi đầu với k = 0.10. Sau đó hiệu chỉnh từ 20–30 bữa tự cân: k = trung vị(E_cân / E_model − 1) trên các bữa khẩu phần L. Khẩu phần mặc định của từng món được hiệu chỉnh theo cùng cách.
  
  (Đã sửa theo kiểm chứng) b = 0.35 lấy từ hai model năm 2024 trên ảnh chuẩn hóa [77]. Còn b = 0.20 và 0.15 là giả định, vì Chen (2025) không thử bước xác nhận khẩu phần và độ lệch của từng người vẫn khoảng ±300 kcal/ngày [78]. Hãy coi chúng là tham số cần hiệu chỉnh.
- **Mâm cơm:**
  - kcal_tôi = Σ_d (kcal_món,d × w_d / N) + n_chén × kcal_chén + phần thêm
  - w_d ∈ {0.5, 1, 1.5} (ít/vừa/nhiều so với phần chia đều); N = số người ăn
  - kcal_món,d tính bằng cách phân rã công thức trên nguyên liệu của Viện Dinh dưỡng, rồi nhân theo vật đựng (đĩa/tô/nồi)
  - Cân chén cơm quen một lần để có kcal_chén; protein và chất xơ tính cùng cách
  
  Đây là heuristic chưa được kiểm chứng.
- **Dầu và muối:**
  - kcal_dầu = g_dầu_mặc_định × m × 9 kcal/g, với m ∈ {0.5, 1, 1.5}
  - Na (mg) = Σ g_nước_chấm × Na (mg/g)
  - muối (g) = Na (mg) × 2.54 / 1000
  - So trung bình 7 ngày với mức WHO dưới 5 g muối/ngày [124].
- **Rượu bia:**
  - g_cồn = V (mL) × ABV × 0.789 g/mL
  - kcal = 7 × g_cồn + 4 × g_carb
  - Ví dụ: một lon 330 mL bia 5% chứa 13.0 g cồn, tức 91 kcal, chưa tính carb.

**Khác biệt so với đối thủ.** App Việt (Wao, Caloer, Eatsy, the Meal, CalSnap) đã biết món Việt nhưng vẫn chụp là ra số [52][53][54][55]. App quốc tế (Cal AI, MyFitnessPal Meal Scan, Lose It!, Cronometer, MacroFactor, Bevel, Google Health Coach) không có CSDL món Việt [3][4][8][9][10][27][46]. Chưa thấy app nào kết hợp chỉnh dầu và nước chấm, chia phần mâm cơm và dải bất định.

### Cụm 2 — Checklist buổi tập theo thời gian và dụng cụ (#9 + #14 + #24)

**MVP.**
- Người dùng nhập số phút có (ví dụ 35) và chọn hồ sơ dụng cụ của phòng tập; cổng bối cảnh (cụm 4) cho biết trạng thái hôm nay.
- App xếp buổi tập với bài đa khớp trước, ghép superset khi thiếu thời gian, đặt mục tiêu RIR, có đồng hồ nghỉ, chạm để tick từng set, và tự tăng tải theo double progression.
- Nút “máy bận” đổi sang bài cùng mẫu chuyển động. Trước buổi tập có hỏi nhanh về đau.
- Màn hình được giữ sáng bằng Wake Lock. Log ghi offline vào hàng đợi IndexedDB rồi đồng bộ sau (xem phần “iOS web-app capabilities & tech stack”).

**Công thức.**
- **Thời gian khả dụng** = T − 5 phút khởi động. Phân tích ban đầu ghi “khởi động riêng theo bài”, nhưng điểm này không có trong tóm tắt của Iversen (2021) nên cần đối chiếu toàn văn [113].
- **Thời gian mỗi set thẳng:** khoảng 40 s làm, cộng 90–120 s nghỉ với bài đa khớp hoặc 60 s nghỉ với bài cô lập. Ví dụ: T = 35 phút cho 30 phút = 1,800 s; bài đa khớp khoảng 145 s/set, vậy được khoảng 12 set thẳng.
- **Khi T < 40 phút:** ghép superset hoặc xen kẽ các bài không tranh nhóm cơ. Superset, drop set và rest-pause giảm khoảng một nửa thời gian, nhưng hợp với phì đại hơn là sức mạnh [113].
- **Thứ tự:** đẩy chân (squat hoặc leg press), rồi kéo thân trên, rồi đẩy thân trên, rồi các bài phụ theo mức thiếu volume trong tuần.
- **Volume:** sàn ít nhất 4 set nặng/nhóm cơ/tuần ở 6–15 RM [113], tăng dần về khoảng 10+ set.
  - Mỗi set thêm mỗi tuần tăng khoảng 0.37% phì đại. Xu hướng nghiêng về 10+ set chỉ ở mức P = 0.074 [114].
  - Set gián tiếp tính là 0.5 set (“fractional”), vì cách đếm này dự đoán kết quả tốt nhất [115].
  - ACSM 2026 khuyến nghị ít nhất 10 set/nhóm cơ/tuần cho phì đại.
- **Tải:** 6–15 RM ở RIR 1–3. Double progression: khi chạm đỉnh khoảng rep thì tăng 2.5–5% tải.
- **Đổi bài khi máy bận:** giữ nguyên số set và RIR, chọn bài cùng mẫu chuyển động. Phì đại giữa máy và tạ tự do tương đương (Haugen 2023: SMD −0.055, chỉ từ 5 nghiên cứu), nhưng sức mạnh thì đặc hiệu theo dụng cụ [116]. Vì vậy khi đổi bài phải đặt lại ước lượng tải và bắt đầu ở RIR 3.

**An toàn (#24, bắt buộc).**
- Sàng lọc ban đầu theo logic thuật toán ACSM 2015, viết bằng câu chữ riêng. Kèm đường dẫn tới PAR-Q+ tiếng Việt chính thức (phát hành 2026-01-18) thay vì nhúng.
- Mỗi bài có “đèn giao thông” đau. Đau ≤5/10 và hết vào sáng hôm sau thì tập tiếp; vượt ngưỡng đó hoặc đau nhói thì đổi bài, giảm biên độ hoặc giảm tải. Ngưỡng này chưa qua kiểm chứng đối kháng.
- Gặp dấu hiệu đỏ thì dừng buổi tập và gọi 115 hoặc đi khám. Dấu hiệu đỏ gồm đau ngực, choáng ngất, khó thở bất thường, tim đập nhanh bất thường.

(Xem phần “Safety screening, guardrails, privacy & law” và “Resistance-training programming science”.)

**Dữ liệu.** Catalog 120–200 bài lấy phần chữ của free-exercise-db (Unlicense), liên kết với UUID của wger [138][139]. Dịch bằng bảng thuật ngữ cố định, cho LLM dịch hàng loạt, rồi người duyệt. Hình minh họa dùng nét vẽ CC-BY-SA hoặc clip tự quay; không phát hành ảnh của free-exercise-db.

**Khác biệt.** Fitbod, MacroFactor Workouts, Hevy Trainer, Alpha Progression, Boostcamp và Freeletics đã có giáo án theo thời gian và dụng cụ [11][13][15][16][20][24]. YouPT AI và ZyGym có tiếng Việt nhưng chưa có người dùng [56][57]. Khác biệt nằm ở bối cảnh: phòng tập nhỏ đông người, trời nóng, sau buổi nhậu, lời nhắc tiếng Việt, và nút “Vì sao?”.

### Cụm 3 — Check-in tuần thích ứng (#8 + #11 + #19, cộng #15 ở onboarding)

**MVP.** Cân nặng xu hướng; TDEE ước lại mỗi tuần từ lượng ăn đã ghi; mục tiêu calo đổi tối đa ±150 kcal/tuần; % tuân thủ; ảnh tiến độ đặt cạnh nhau; tổng hợp vận động trong tuần từ workout nhập qua Health Auto Export (số phút cardio, quãng đường, thời gian trong từng vùng nhịp tim, bước chân trung bình). Vùng nhịp tim khởi đầu theo HRmax = 208 − 0.7 × tuổi (Tanaka; sai số cá nhân khoảng ±11 bpm) và %HRR, sau đó hiệu chỉnh bằng talk test hoặc HRmax quan sát được (xem phần “Cardio, heart rate, recovery, sleep, steps & environment”). Mọi con số do engine tất định tính; LLM chỉ viết bản tóm tắt tiếng Việt, kèm “Vì sao?”.

**Công thức.**
- **Cân nặng xu hướng:** trend_t = trend_(t−1) + α × (w_t − trend_(t−1)), với α ≈ 0.1–0.2 và w tính bằng kg.
- **TDEE tuần:** TDEE_tuần (kcal/ngày) = lượng ăn trung bình (kcal/ngày) − (trend_cuối − trend_đầu) (kg) × ρ / số ngày. ρ ≈ 7,700 kcal/kg là giả định khởi đầu.
- **Làm mượt:** TDEE = 0.7 × TDEE_cũ + 0.3 × TDEE_mới. Mục tiêu đổi tối đa ±150 kcal/tuần. Chỉ cập nhật khi 14 ngày gần nhất có ít nhất 10 ngày ghi ăn và 4 lần cân.
- **Độ tin cậy:** theo phần “Energy, macronutrient & body-composition algorithms”, ước tính TDEE chỉ từ công thức lệch khoảng 500 kcal/ngày (SD) với từng người. Cần cân hằng ngày hơn 28 ngày thì khoảng tin cậy 95% của ước tính mới xuống dưới khoảng ±300 kcal/ngày; trước đó app gắn nhãn “đang hiệu chỉnh”.
  - Hall (2011): cân nặng phản ứng chậm với thay đổi lượng ăn (nửa thời gian khoảng 1 năm) vì tiêu hao năng lượng thích nghi theo, nên quy tắc tĩnh dự báo sai [106].
  - Tính ngược từ lượng ăn đã ghi giúp hấp thụ lỗi ghi thiếu có hệ thống. Lichtman (1992) đo chuyển hóa 14 ngày ở nhóm “kháng ăn kiêng” (10 người trong 224 người được sàng lọc): họ khai thiếu lượng ăn 47±16% và khai thừa vận động 51±75% [107].
  - Con số “sai số trung vị khoảng 135 kcal sau 3–4 tuần” của MacroFactor là số liệu do nhà cung cấp tự công bố.
- **Chững cân:**
  - Tính hệ số góc OLS của trend trong 21 ngày. Mức giảm kỳ vọng = (thâm hụt mục tiêu mỗi ngày × 7) / ρ, tính bằng kg/tuần.
  - Báo chững khi cả ba điều kiện đều đúng: |hệ số góc| < 0.1 kg/tuần; mức kỳ vọng ≥ 0.25 kg/tuần; có ghi ăn ≥80% số ngày. Nếu ghi dưới 80% thì báo “thiếu dữ liệu ghi” trước.
  - Tạm hoãn 7 ngày sau Tết, đám cưới, nhậu nặng hoặc bữa mặn (cơ thể giữ nước). Yanovski (2000; Mỹ, n=195) thấy mùa lễ làm tăng 0.37 kg, ròng +0.48 kg tới tháng 2–3 và không giảm lại; chưa chắc kết quả này áp dụng được cho Tết [108].
  - Các lựa chọn đưa cho người dùng: 3 ngày cân đo kỹ, thêm 2,000 bước/ngày, nghỉ ăn kiêng 1–2 tuần, hoặc giảm 100–150 kcal.
- **Onboarding (#15):**
  - BMI và thông điệp nguy cơ theo các ngưỡng hành động y tế công cộng 23.0/27.5/32.5/37.5 kg/m². WHO (2004) giữ ngưỡng quốc tế và không đặt một ngưỡng riêng cho người châu Á, nên đây là ngưỡng hành động chứ không phải ngưỡng chẩn đoán [89].
  - Tỷ lệ eo/chiều cao.
  - Protein mặc định 1.6 g/kg/ngày. Morton (2018) thấy khối nạc không tăng thêm khi vượt khoảng 1.62 g/kg/ngày, nhưng khoảng tin cậy rộng (khoảng 1.03–2.20), nên đây là mức trung bình chứ không phải trần [117].
  - RMR khởi đầu tính theo Mifflin-St Jeor. Không dùng Schofield, vì phương trình FAO/WHO/UNU ước cao RMR đo được của người Việt 7–14% (xem phần “Energy, macronutrient & body-composition algorithms”).

**Ảnh tiến độ (#19, MVP đã thu hẹp).** Có khung hướng dẫn tư thế và khoảng cách; chụp cùng giờ và cùng ánh sáng mỗi tuần; so sánh cạnh nhau hoặc bằng thanh trượt. Ảnh chỉ lưu trên máy và được mã hóa. Thêm số đo eo, hông, cổ bằng thước dây. App **không** gửi ảnh cho LLM và **không** hiển thị % mỡ do LLM đoán, vì chỉ model chuyên dụng mới được kiểm chứng với DXA:
- Majmudar (2022), CNN “visual body composition” của Amazon Halo, n=134: MAE 2.16±1.54% mỡ, khoảng đồng thuận −5.5 tới +4.7%, CCC 0.96. Người châu Á chỉ chiếm 6.7% mẫu [84].
- Tinsley (2024), app quét 3D bằng điện thoại, n=131 (chỉ 8 người châu Á): MAE khoảng 3.5%, SEE khoảng 4.2%. ICC 0.996 là độ lặp lại giữa hai lần đo, không phải độ khớp với DXA; độ khớp thật là r=0.90, CCC 0.89–0.90 [85].
- (Đã sửa theo kiểm chứng) Nhận định “chưa kiểm chứng trên mẫu người châu Á” là sai. Nana (2022) ở Thái Lan, n=929, có đồng tác giả từ nhà phát triển app, đạt CCC 0.90 và RMSE 2.8–2.9% so với iDXA [86]. Wong (2023) lại thấy ước tính ở nữ châu Á lệch có ý nghĩa so với DXA [87]. Một app thị giác máy tính được thử độc lập năm 2026 (n=49) ước cao 2.2% và có MAE 4.0 so với BOD POD [88].
- Tới 2026-10-27 vẫn chưa có kiểm chứng nào cho LLM đa dụng hay cho mẫu người Việt (đã tìm trên PubMed, Europe PMC, arXiv).

**Khác biệt.** Check-in thích ứng là lõi của MacroFactor [3]; Caliber và Future có review tuần do người thật làm [21][22]; MyFitnessPal có AI Coach [6]; ZyGym có tư vấn khi chững cân [57]. Điểm U của cụm này thấp, nhưng nó là trái tim của vòng lặp nên vẫn vào v1. Khác biệt nằm ở chẩn đoán theo bối cảnh Việt (Tết, cỗ, nhậu, bữa mặn) và ở lời giải thích bằng tiếng Việt.

### Cụm 4 — Cổng bối cảnh hằng ngày (#1 + #3 + #12 + #23 rút gọn)

**MVP.** Mỗi sáng có một thẻ quyết định trạng thái buổi tập hôm nay (Push, Normal, Easy hoặc Recover), kèm điều chỉnh theo nhiệt độ và không khí, và nút “Vì sao?”.

**Đầu vào.**
- Tự chấm 1–5: bắt buộc, chỉ 1 chạm. Nếu có Watch S12/Ultra 4, người dùng có thể tự nhập lớp readiness mà Apple đang hiển thị.
- HRV, nhịp tim nghỉ và giấc ngủ từ Health Auto Export, chỉ dùng khi dữ liệu còn mới; luôn hiện “đồng bộ lần cuối”.
- Open-Meteo theo giờ: nhiệt độ, độ ẩm, bức xạ, gió, PM2.5, US AQI [133]. OpenAQ dùng để đối chiếu với trạm đo khi cần [134].
- Nhật ký nhậu từ cụm 1.

**Quy tắc.**
- **Có lớp readiness Apple do người dùng nhập:** 8–10 là Go, 5–7 là Ready, 2–4 là Pace, 0–1 là Recover [37].
- **Nếu không có:** z = (ln HRV trung bình 7 ngày − trung bình 30 ngày) / SD 30 ngày. Dùng đúng loại HRV mà nguồn cung cấp (với đa số Apple Watch là SDNN) và giữ baseline riêng cho từng nguồn. ΔRHR là chênh lệch nhịp tim nghỉ so với trung bình 30 ngày.
  - Recover: (z < −1.5 và ΔRHR ≥ +7 bpm), hoặc ngủ dưới 4.5 giờ, hoặc đang ốm/đau.
  - Easy (giảm 30% số set, RIR +2, không thử kỷ lục, cardio giới hạn ở Zone 2): z < −1, hoặc ΔRHR ≥ +5 bpm, hoặc cờ rượu đang bật.
  - Push (+1 set ở bài chính): chỉ khi z > +0.5 và tự chấm ≥4.
  - Còn lại là Normal.
- **Nhậu:** đêm qua uống từ khoảng 40 g cồn trở lên, hoặc ngừng uống chưa tới 8 giờ trước buổi tập, thì chuyển sang Easy: không thử 1RM, giảm 20–30% volume, uống thêm nước, bữa ăn ưu tiên protein. Không xếp buổi nặng ngay trước một buổi nhậu đã lên lịch.
  - Bằng chứng còn mỏng: Parr (2014) cho 8 nam uống 1.5 g cồn/kg (12±2 ly) sau tập. Tổng hợp protein cơ giảm 24% khi uống kèm protein và 37% khi kèm carbohydrate, so với chỉ uống protein; đây là một buổi duy nhất [118].
  - Chế độ này là giảm hại. App không bao giờ khuyên uống rượu, vì theo WHO không có mức uống an toàn (xem phần “Safety screening, guardrails, privacy & law”).
- **Nóng:**
  - Tính WBGT theo Liljegren từ dữ liệu Open-Meteo.
  - Dời buổi ngoài trời sang giờ mát hơn hoặc vào trong nhà; rút ngắn interval; thêm nghỉ và nước.
  - Đầu mùa nóng có lộ trình thích nghi nhiệt 1–2 tuần [121].
  - Thẻ dấu hiệu say nóng: nghi say nóng thì dừng ngay và làm mát nhanh [120].
  - Ngưỡng tham khảo lấy từ phần “Safety screening, guardrails, privacy & law” (chưa qua kiểm chứng đối kháng): WBGT 27.9–30.0 °C là mức hủy với bài tập liên tục; 30.1–32.2 °C thì dừng hoặc hủy với người chưa thích nghi hay chưa đủ thể lực; từ 32.3 °C thì hủy với mọi người. Phần đó ước tính 32 °C, độ ẩm 75%, nắng gắt cho WBGT khoảng 35 °C. Khung giờ khoảng 05:00–07:30 cho buổi nặng ngoài trời mùa nóng ở Đà Nẵng cũng chưa được kiểm chứng.
- **Không khí:** PM2.5 ≥ 100 µg/m³ thì đưa cardio cường độ cao vào trong nhà. Tainio (2016) tính rằng ở 100 µg/m³, tác hại vượt lợi ích sau khoảng 1.5 giờ đạp xe hoặc hơn 10 giờ đi bộ mỗi ngày. Đây là mức trung bình dài hạn, không phải giới hạn cho một buổi [119].
- **Không bao giờ** khuyên “hôm nay đừng vận động”.

**Bằng chứng cho phần HRV.** Düking (2021; 8 nghiên cứu, 198 người): tập theo HRV cải thiện chỉ số sinh lý dưới tối đa (g=0.296, có ý nghĩa), nhưng thành tích (g=0.079) và VO2peak (g=0.171) không có ý nghĩa; số người không đáp ứng ít hơn [109]. Manresa-Rocamora (2021): HRV phế vị tăng (SMD 0.50), VO2max (SMD 0.20) không có ý nghĩa. Cách lập baseline chưa thống nhất, nên cửa sổ 7 ngày/30 ngày ở trên là lựa chọn thiết kế, không phải kết luận của bài [110]. Vì vậy readiness chỉ điều chỉnh volume hoặc cường độ ±10–30% và dùng để chống quá tải, không phải tính năng tiêu đề.

**Khác biệt.** WHOOP, Oura, Athlytic, Bevel, Gentler Streak, JuggernautAI và Apple đều có readiness [18][25][26][27][29][30][37]. Trong các app đã khảo sát, chưa thấy app nào điều chỉnh giáo án theo nhiệt độ.

### Cụm 5 — “Vì sao?” và động cơ thói quen dễ tha thứ (#5 + #6)

**“Vì sao?”.**
- Mỗi thẻ khuyến nghị hiện: quy tắc đã kích hoạt; số liệu của chính người dùng; 1–2 nguồn từ thư viện 40–60 tài liệu tuyển chọn (position stand và meta-analysis, có DOI và con số chính); nhãn độ tin cậy (mạnh, vừa, yếu, hoặc “nhà cung cấp tự công bố”).
- LLM chỉ được trả lời từ thư viện (RAG). Không có nguồn thì trả lời “chưa có nguồn”. Mỗi khuyến nghị được lưu kèm evidence ID.
- Thư viện lưu tóm tắt tự viết và mã định danh, không chép nguyên văn. Ví dụ, Paluch (2022) theo giấy phép CC BY-NC-ND và STEPS 2021 theo CC BY-NC-SA 3.0 IGO [122][124].

Cơ sở: Zaleski (2024) và Dergaa (2026), đã nêu ở mục 5.3.6 [96][97]. Singh (2023; 19 thử nghiệm, 74% chất lượng thấp) thấy chatbot tăng vận động (SMD 0.28), bước chân (0.28), MVPA (0.53), ăn rau quả (0.59) và thời lượng ngủ (0.44). Chatbot vì thế là lớp hỗ trợ, không phải sản phẩm chính [105].

**Thói quen.**
- Kế hoạch nếu–thì lúc onboarding, ví dụ “Nếu 6:30 gửi xe xong thì tập 25 phút”. Silva (2018; 13 RCT) cho hiệu ứng gộp 0.25 (95% CI 0.05–0.45) ở nhóm có củng cố kế hoạch [102].
- Chuỗi kiểu “không bỏ hai lần liên tiếp”, tự khôi phục miễn phí; có “ngày ghi tối thiểu”.
- Nhắc bằng Web Push khi app đã được cài vào Màn hình chính [129]. Tối đa khoảng 2 thông báo/ngày, có giờ yên lặng (xem phần “AI coach architecture & LLM health-coaching research”).
- Lally (2010): mỗi người cần 18–254 ngày để đạt 95% mức tự động hóa của chính mình, và bỏ lỡ một lần không ảnh hưởng đáng kể [101]. Nên đặt kỳ vọng theo tháng, không phải “21 ngày”.

**Khác biệt.** MacroFactor có viết bài về phương pháp, nhưng chưa thấy app nào trích nguồn cho từng khuyến nghị. Gentler Streak có giọng điệu nhẹ nhàng [30]. Cal AI bán khôi phục chuỗi $0.99, đúng kiểu cần tránh [8].

### Thứ tự xây và chi phí vận hành

1. Mô hình dữ liệu chung, cụm 1 (ghi bữa ăn), ghi cân nặng, và endpoint nhận dữ liệu Health Auto Export (workout, nhịp tim, quãng đường, bước chân) ngay từ ngày đầu, vì cụm 3 và cụm 4 cần dữ liệu tích lũy.
2. Cụm 2 (checklist buổi tập).
3. Cụm 4. Phần nóng, nhậu và tự chấm khá rẻ: phân tích ban đầu ước 1–2 ngày cho phần nóng, cộng thêm khâu tự tính WBGT. Quy tắc HRV chỉ bật khi đã có đủ baseline 14–28 ngày.
4. Cụm 3, khi đã có ít nhất 3–4 tuần dữ liệu.
5. Cụm 5 làm xuyên suốt; thư viện nguồn bắt đầu từ chính báo cáo này.

Chi phí cá nhân ước tính: Health Auto Export Premium 199k/năm hoặc 799k trọn đời ở App Store VN (khuyến nghị) [135]; API Claude khoảng US$12–22/tháng; Open-Meteo miễn phí cho dùng phi thương mại [133].

## 5.6 Những thứ không xây (và vì sao)

- **Tự lưu calo từ ảnh kiểu Cal AI:** sai số theo từng bữa lớn, và cùng một bữa có thể ra số khác nhau qua các lần gọi [77][82].
- **% mỡ do LLM ước từ ảnh, hay bất kỳ kiểu “AI chấm vóc dáng” nào:** không có kiểm chứng [84][85][86], và Usage Policy của Anthropic cấm phê bình cơ thể theo kích thước, hình dáng.
- **Bán khôi phục chuỗi, quảng cáo, phân tích đổi bằng xem quảng cáo** [8][72][101].
- **Giao diện lấy chat làm trung tâm:** chat đã là hàng phổ thông [42][43][46].
- **Điểm readiness tự chế làm tính năng tiêu đề:** Apple đã có [37], và lợi ích của điều chỉnh theo HRV chỉ khiêm tốn [109].
- **Đưa dữ liệu Strava API vào pipeline AI:** vi phạm Strava API Policy 2026.
- **“Ăn bù” toàn bộ calo vận động của Apple Watch:** MAPE năng lượng tiêu hao dao động từ 9.71% tới 151.66% tùy hoạt động (xem phần “Energy, macronutrient & body-composition algorithms”).
- **Chỉ số “% nguy cơ chấn thương” từ tỷ lệ tải cấp/mạn (ACWR):** chỉ số này bị phê phán vì gây tương quan giả. Với người chạy, nên cảnh báo khi một buổi chạy dài hơn 110% buổi dài nhất trong 30 ngày qua (xem phần “Cardio, heart rate, recovery, sleep, steps & environment”).
- **Dùng tốc độ thanh tạ đo bằng camera để quyết định tải, hay tăng/giảm volume theo pump và đau cơ kiểu RP** (xem phần “Resistance-training programming science”).
- **Nhúng PAR-Q+** khi chưa có giấy phép bằng văn bản.

## 5.7 Yêu cầu xuyên suốt: an toàn, quyền riêng tư, pháp lý

- **Chế độ an toàn ăn uống.**
  - Ngôn ngữ trung tính; không có “ngày đỏ”; có chế độ ẩn số.
  - Sàn calo 1,200 kcal/ngày với nữ và 1,500 với nam; không thúc giảm nhanh hơn khoảng 1% cân nặng/tuần.
  - Sàng lọc bằng SCOFF lúc onboarding. SCOFF bắt kém ở nam giới và ở rối loạn ăn uống vô độ, nên chỉ coi là tín hiệu nghi ngờ.
  
  Căn cứ: [98][99][100], và các phần “Safety screening, guardrails, privacy & law” và “Energy, macronutrient & body-composition algorithms”.
- **Công khai là AI** ít nhất ở đầu mỗi phiên chat hoặc ngay trong giao diện, theo Usage Policy bản 2026-11-12.
- **Giữ trong phạm vi “wellness”.** Usage Policy loại nội dung wellness và đầu ra từ công thức cố định ra khỏi nhóm rủi ro cao. Ngược lại, chẩn đoán, đổi thuốc hay liều, diễn giải triệu chứng hay xét nghiệm thuộc nhóm “Medical” rủi ro cao và cần người có chuyên môn duyệt. App không làm những việc đó.
- **Ảnh cơ thể** chỉ nằm trên máy và được mã hóa; sao lưu là tùy chọn.
- **Pháp lý khi chỉ dùng một mình.** Luật Bảo vệ dữ liệu cá nhân cho phép một người tự chuyển dữ liệu của chính mình ra nước ngoài (Điều 20(6)(c)). Luật Trí tuệ nhân tạo 134/2025/QH15 (hiệu lực 2026-03-01) loại trừ việc dùng cá nhân, phi thương mại.
- **Pháp lý khi mở cho người khác.**
  - Theo Luật 91/2025/QH15 (hiệu lực 2026-01-01) và Nghị định 356/2025/NĐ-CP, dữ liệu sức khỏe, sinh trắc học, vị trí và dữ liệu theo dõi hành vi trực tuyến là dữ liệu nhạy cảm.
  - Cần đồng ý theo từng mục đích, có lưu vết. Hồ sơ đánh giá tác động xử lý và hồ sơ chuyển dữ liệu ra nước ngoài phải nộp trong 60 ngày.
  - Miễn trừ cho doanh nghiệp siêu nhỏ không áp dụng khi xử lý dữ liệu nhạy cảm [142][143].
  - Gửi ảnh cơ thể và nhật ký sức khỏe sang API LLM ở nước ngoài chính là chuyển dữ liệu nhạy cảm ra nước ngoài [142].
  - Nếu làm app native trên App Store, Guideline 5.1.2(i) yêu cầu xin phép rõ ràng trước khi chia sẻ dữ liệu cá nhân với AI bên thứ ba (xem phần “Safety screening, guardrails, privacy & law”).

## Khuyến nghị

1. **Định vị theo bối cảnh Việt, không theo chuyện “có AI”.** Xây “một PT nói tiếng Việt, hiểu mâm cơm, quán nhậu, nắng nóng, và giải thích được mọi con số”. Đừng cạnh tranh bằng chat AI hay điểm readiness, vì Apple, Google, OpenAI và Anthropic đã làm [37][42][43][46].
2. **v1 gồm đúng năm cụm ở mục 5.5, làm dưới dạng web app trên Màn hình chính, chưa cần Xcode.** Xây theo thứ tự: ghi bữa ăn và cân nặng, checklist buổi tập, cổng bối cảnh, check-in tuần; “Vì sao?” làm xuyên suốt. Nhịp tim, quãng đường và workout lấy từ Apple Health qua Health Auto Export: nên bật ngay từ đầu (app vẫn chạy được nếu chưa bật), chấp nhận dữ liệu đến trễ và chưa có nhịp tim trực tiếp trong lúc tập [135].
3. **Engine tính số, LLM giải thích.** LLM chỉ chọn ID món hoặc bài tập từ danh sách đóng và viết lời giải thích. Không bao giờ tự lưu calo từ ảnh; đồ uống dùng preset; luôn hiện dải bất định [77][78][96].
4. **Đầu tư vào dữ liệu trước tiên.** Dựng CSDL khoảng 200 món Việt với khẩu phần tự nhiên; tự cân các món Đà Nẵng mà Viện Dinh dưỡng chưa có; chạy kiểm tra chất lượng tự động; xin phép Viện Dinh dưỡng trước khi mở cho người khác [137].
5. **Kiểm chứng N-of-1 trong tháng đầu.** Cân 20–30 bữa quen (mâm cơm nhà, phở/bún, cơm tấm, bánh mì, trà sữa) để hiệu chỉnh k và khẩu phần mặc định. Đo thời gian ghi, nhắm dưới 20 s/món và dưới 90 s/ngày. Lấy % ngày có ghi làm KPI chính [92].
6. **Cổng bối cảnh lấy tự chấm làm đầu vào chính.** HRV qua cầu nối chỉ bổ trợ và chỉ điều chỉnh ±10–30% [109][110]. Tự tính WBGT và áp quy tắc nóng [120][121]. Không bao giờ khuyên ngừng vận động [119].
7. **Ảnh cơ thể chỉ để so sánh bằng mắt.** Ảnh tiến độ chuẩn hóa chỉ nằm trên máy, đi kèm số đo thước dây và tỷ lệ eo/chiều cao. Không có % mỡ từ LLM, không gửi ảnh cho LLM [84][85][86][89].
8. **Giữ nghiêm danh sách “không xây” ở mục 5.6,** nhất là không đưa dữ liệu Strava vào AI và không bán khôi phục chuỗi.
9. **Theo dõi đối thủ mỗi quý:** YouPT AI, ZyGym, GymBai, PT Online Pro, MiuFit, FitPath AI, Nutree, Caloer, the Meal, FITNESS ONLINE [53][55][56][57][58][59]. Kiểm tra lại tiếng Việt trong app Health của Apple sau mỗi bản iOS 27.x [38][48], và xem Google Health Coach đã có ở Việt Nam chưa [46].
10. **Model và ngân sách.** Dùng Haiku 5.5 cho phân tích chữ. So Haiku 5.5 với Sonnet 5.5 cho ảnh trên bộ thử cá nhân rồi mới chốt [79]. Đặt ngân sách khoảng US$12–22/tháng cho API, có cơ chế tự hạ xuống model rẻ hơn khi chạm trần.
11. **Nếu mở cho người khác,** làm trước các nghĩa vụ của Luật 91/2025/QH15, Nghị định 356/2025 và Luật Trí tuệ nhân tạo, cộng quy định App Store nếu làm native [142][143]. Neo giá tham khảo: 39k–149k/tháng (app calo Việt), 69k/tháng (Fitness+), 219k–499k/tháng (app nước ngoài), 2–4 tr/tháng (PT online) [49][51][64].

## Câu hỏi mở cho chủ dự án

1. Bạn đeo thiết bị gì? Nếu là Apple Watch thì đời nào? Series 12/Ultra 4 có điểm readiness của Apple, nhưng app chỉ dùng được nếu bạn tự nhập. Bạn có đeo khi ngủ không, có dây đo nhịp tim ở ngực không?
2. Bạn có chấp nhận trả Health Auto Export Premium (199k/năm hoặc 799k trọn đời ở App Store VN) làm cầu nối Apple Health không? Hay bạn muốn đường miễn phí bằng Shortcuts (không lấy được workout), hoặc sau này tự làm một app native nhỏ (cần cài Xcode)?
3. Mục tiêu chính trong 3–6 tháng tới là gì: giảm mỡ, tăng cơ/recomp, sức mạnh, chạy/đạp xe, hay sức khỏe chung? Có con số hay mốc ngày cụ thể không?
4. Bạn tập ở đâu tại Đà Nẵng: phòng tập nào, có điều hòa không, hay ngoài trời, hay ở nhà? Có những dụng cụ gì? Giờ bạn tập có đông không, mỗi buổi bao nhiêu phút, mỗi tuần mấy buổi? Câu trả lời quyết định giá trị thật của chốt chặn nóng ẩm.
5. Một tuần ăn uống điển hình của bạn ra sao: bao nhiêu bữa mâm cơm gia đình, bao nhiêu bữa ăn quán, cơm bình dân hay căng tin; mấy ly cà phê sữa, trà sữa; bao lâu đi nhậu một lần và mỗi lần khoảng mấy lon?
6. Mỗi bữa bạn chịu bỏ ra bao nhiêu công để ghi, ví dụ một ảnh cộng một chạm xác nhận? Bạn có cân bếp để hiệu chỉnh trong 1–2 tuần không?
7. Ảnh tiến độ chỉ nằm trên điện thoại, hay được sao lưu mã hóa lên VPS? Trong mọi trường hợp, ảnh không được gửi cho LLM.
8. Bạn có chấn thương, cơn đau, bệnh hay thuốc nào mà kế hoạch phải tránh không? Ví dụ: đầu gối, lưng, huyết áp, hay thuốc chẹn beta (làm vùng nhịp tim không còn chính xác).
9. Bạn có dùng Strava không? Nếu có, bạn có đồng ý để Strava nằm ngoài pipeline AI và lấy workout từ Apple Health thay thế không?
10. Bạn có muốn giọng nhắc tiếng Việt khi tập không, dù giọng vi-VN có sẵn trên iPhone có thể chỉ ở mức cơ bản?
11. Sau này có ai khác dùng app không: gia đình, bạn bè, hay người trả tiền? Bạn có muốn khích lệ hoặc thi đua với bạn bè qua link Zalo, hay giữ mọi thứ riêng tư?
12. Ngân sách hằng tháng cho API AI là bao nhiêu, ví dụ dưới US$10 hay dưới US$20?

## Tài liệu tham khảo

**Đối thủ quốc tế — dinh dưỡng**

- [1] MacroFactor – trang giá MacroFactor Workouts và gói Nutrition+Workouts. https://macrofactor.com/workouts/price/
- [2] MacroFactor – bản cập nhật 07/2026. https://macrofactor.com/mm-july-2026/
- [3] MacroFactor – App Store US. https://apps.apple.com/us/app/macrofactor-macro-tracker/id1553503471
- [4] MyFitnessPal – App Store US. https://apps.apple.com/us/app/myfitnesspal-calorie-counter/id341232718
- [5] MyFitnessPal – trang Premium. https://www.myfitnesspal.com/premium
- [6] MyFitnessPal – trang chủ (AI Nutrition Coach). https://www.myfitnesspal.com/
- [7] TechCrunch (2026-03-02): MyFitnessPal mua Cal AI. https://techcrunch.com/2026/03/02/myfitnesspal-has-acquired-cal-ai-the-viral-calorie-app-built-by-teens/
- [8] Cal AI – App Store US. https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616
- [9] Lose It! – App Store US. https://apps.apple.com/us/app/lose-it-calorie-counter/id297368629
- [10] Cronometer – App Store US. https://apps.apple.com/us/app/cronometer-calorie-counter/id1145935738

**Đối thủ quốc tế — tập sức mạnh**

- [11] Fitbod – App Store US. https://apps.apple.com/us/app/fitbod-gym-fitness-planner/id1041517543
- [12] Hevy – App Store US. https://apps.apple.com/us/app/hevy-workout-tracker-gym-log/id1458862350
- [13] Hevy Help Center – Hevy Trainer Explained. https://help.hevyapp.com/hc/en-us/articles/38385724273047-Hevy-Trainer-Explained-How-It-Builds-Your-Workout-Program
- [14] Strong – App Store US. https://apps.apple.com/us/app/strong-workout-tracker-gym-log/id464254577
- [15] Alpha Progression – App Store US. https://apps.apple.com/us/app/alpha-progression-gym-tracker/id1462277793
- [16] MacroFactor Workouts. https://macrofactor.com/workouts/
- [17] RP Hypertrophy – App Store US. https://apps.apple.com/us/app/rp-hypertrophy/id1555614554
- [18] JuggernautAI – App Store US. https://apps.apple.com/us/app/juggernautai/id1515756471
- [19] Dr. Muscle – App Store US. https://apps.apple.com/us/app/dr-muscle-ai-personal-trainer/id1073943857
- [20] Boostcamp – App Store US. https://apps.apple.com/us/app/boostcamp-workout-tracker/id1529354455

**Coach người thật và mô hình lai**

- [21] Future. https://www.future.co/
- [22] Caliber – App Store US. https://apps.apple.com/us/app/caliber-strength-training/id1482405410
- [23] Ladder – App Store US. https://apps.apple.com/us/app/ladder-strength-training-plans/id1502936453
- [24] Freeletics – App Store US. https://apps.apple.com/us/app/freeletics-workouts-fitness/id654810212

**Recovery, wearable, sức bền**

- [25] WHOOP – Membership. https://www.whoop.com/us/en/membership/
- [26] Oura – Membership. https://ouraring.com/membership
- [27] Bevel – App Store US. https://apps.apple.com/us/app/bevel-ai-health-coach/id6456176249
- [28] Gadgets & Wearables (2025-12-21): Bevel app free. https://gadgetsandwearables.com/2025/12/21/bevel-app-free/
- [29] Athlytic – App Store US. https://apps.apple.com/us/app/athlytic-fitness-recovery/id1543571755
- [30] Gentler Streak – App Store US. https://apps.apple.com/us/app/gentler-streak-workout-tracker/id1576857102
- [31] Welltory – App Store US. https://apps.apple.com/us/app/welltory-stress-heart-rate/id1074367771
- [32] DC Rainmaker (03/2025): Garmin Connect+ subscription walkthrough. https://www.dcrainmaker.com/2025/03/garmin-connect-plus-subscription-walkthrough.html
- [33] Strava Support – Athlete Intelligence on Strava. https://support.strava.com/hc/en-us/articles/26786795557005-Athlete-Intelligence-on-Strava
- [34] Strava – App Store US. https://apps.apple.com/us/app/strava-run-bike-walk/id426826309
- [35] Runna – App Store US. https://apps.apple.com/us/app/runna-running-plans-coach/id1594204443

**Chủ nền tảng**

- [36] Apple Newsroom (2026-09-09): Apple advances health and fitness capabilities using Apple Intelligence. https://www.apple.com/newsroom/2026/09/apple-advances-health-and-fitness-capabilities-using-apple-intelligence/
- [37] Apple Support 128112 – readiness trên Apple Watch (2026-10-06). https://support.apple.com/en-us/128112
- [38] MacRumors (2026-10-12): app Health mới không có trong iOS 27.2. https://www.macrumors.com/2026/10/12/apple-new-health-app-in-beta-wont-launch-ios-27-2/
- [39] AppleInsider (2026-10-26): iOS 27.2 ra mắt mà không có Apple Health mới. https://appleinsider.com/articles/26/10/26/ios-272-is-out-without-the-apple-health-revamp
- [40] Apple – watchOS feature availability. https://www.apple.com/watchos/feature-availability/
- [41] OpenAI – Introducing ChatGPT Health. https://openai.com/index/introducing-chatgpt-health/
- [42] TechCrunch (2026-07-23): ChatGPT Health mở cho mọi người dùng Mỹ. https://techcrunch.com/2026/07/23/openai-makes-chatgpt-health-available-to-all-u-s-users/
- [43] MacRumors (2026-01-22): Claude thêm kết nối Apple Health. https://www.macrumors.com/2026/01/22/claude-ai-adds-apple-health-connectivity/
- [44] The Verge: Fitbit AI health coach public preview trên iOS. https://www.theverge.com/gadgets/876692/fitbit-ai-health-coach-public-preview-ios
- [45] Google Blog: mở rộng Fitbit personal health coach. https://blog.google/products-and-platforms/devices/fitbit/fitbit-personal-health-coach-expansion/
- [46] Google Blog: Google Health Coach. https://blog.google/products-and-platforms/products/google-health/google-health-coach/
- [47] TechCrunch (2026-05-07): AI health coach $9.99/tháng của Google ra mắt 19/5. https://techcrunch.com/2026/05/07/googles-9-99-per-month-ai-health-coach-launches-may-19/
- [48] Apple Newsroom (2026-10): Siri AI có thêm ngôn ngữ. https://www.apple.com/newsroom/2026/10/siri-ai-is-available-in-more-languages-starting-today/
- [49] Apple Newsroom Việt Nam (12/2025): Fitness+ ra mắt ở các nước mới từ 15/12. https://www.apple.com/vn/newsroom/2025/12/apple-fitness-plus-launches-in-new-countries-on-december-15/
- [50] Apple Newsroom Việt Nam (04/2025): Siri có tiếng Việt. https://www.apple.com/vn/newsroom/2025/04/siri-is-available-in-vietnamese-today/

**Thị trường Việt Nam**

- [51] Calories: Eat Clean – App Store VN. https://apps.apple.com/vn/app/id1533430697
- [52] CalSnap – App Store VN. https://apps.apple.com/vn/app/id6748605019
- [53] Caloer – App Store VN. https://apps.apple.com/vn/app/id6474173293
- [54] Eatsy và Wao – App Store VN, hai trang (tài liệu nguồn gán ID không nhất quán giữa hai app nên trích chung): https://apps.apple.com/vn/app/id1537221492 ; https://apps.apple.com/vn/app/id6737834587
- [55] the Meal – App Store VN. https://apps.apple.com/vn/app/id6747251065
- [56] YouPT AI – App Store VN. https://apps.apple.com/vn/app/id6789037106
- [57] ZyGym – App Store VN. https://apps.apple.com/vn/app/id6801042218
- [58] Tra cứu App Store VN trong lượt kiểm chứng: Nutree, Leap Health, FITNESS ONLINE, Strava (tài liệu không ghi rõ ID nào ứng với app nào): https://apps.apple.com/vn/app/id6751159552 ; https://itunes.apple.com/lookup?id=1167377348&country=vn ; https://itunes.apple.com/lookup?id=1114387800&country=vn ; https://itunes.apple.com/search?term=Strava&country=vn&entity=software
- [59] Tra cứu iTunes Lookup (VN) cho bốn app AI-PT Việt mới: GymBai, PT Online Pro, MiuFit, FitPath AI (tài liệu không ghi rõ ID nào ứng với app nào): https://itunes.apple.com/lookup?id=6768295023&country=vn ; https://itunes.apple.com/lookup?id=6779544553&country=vn ; https://itunes.apple.com/lookup?id=6767679535&country=vn ; https://itunes.apple.com/lookup?id=6819146269&country=vn
- [60] California Fitness & Yoga – ra mắt ứng dụng dành riêng cho hội viên. https://cali.vn/blog/chinh-thuc-ra-mat-ung-dung-danh-rieng-cho-hoi-vien-cali
- [61] Cali Life. https://me.cali.vn/
- [62] lead.edu.vn – Thuê PT bao nhiêu 1 tháng (07/2026). https://www.lead.edu.vn/thue-pt-bao-nhieu-1-thang
- [63] HTFitness – Thuê PT gym. https://private.htfitness.vn/kien-thuc/thue-pt-gym/
- [64] LeanHD – Giá PT online bao nhiêu tiền. https://leanhd.com/tu-van/gia-pt-online-bao-nhieu-tien/
- [65] Ninja Van – Giá thuê PT online (06/2026). https://www.giaohangninjavan.com/gia-thue-pt-online/
- [66] VnExpress (2024-12-30): PT phòng gym trở mặt khi khách từ chối mua thực phẩm chức năng. https://vnexpress.net/pt-phong-gym-tro-mat-khi-toi-tu-choi-mua-thuc-pham-chuc-nang-4833468.html
- [67] Tuổi Trẻ (2025-03-04): giảm béo theo quảng cáo trên mạng. https://tuoitre.vn/di-giam-beo-tu-quang-cao-tren-mang-chua-thay-giam-can-nhieu-nguoi-an-cu-lua-hang-chuc-trieu-dong-20250304095227761.htm
- [68] voz.vn (2026-08-16): thread về đếm calo. https://voz.vn/t/dem-calo-tung-muong-dau-an-tung-trai-vai-an-theo-che-do-cua-ai-so-ky-con-nguyen.1270749/page-2

**Đánh giá người dùng và diễn đàn**

- [69] RSS review gần nhất – Cal AI (US). https://itunes.apple.com/us/rss/customerreviews/page=1/id=6480417616/sortby=mostrecent/json
- [70] RSS review gần nhất – MyFitnessPal (US). https://itunes.apple.com/us/rss/customerreviews/page=1/id=341232718/sortby=mostrecent/json
- [71] RSS review gần nhất – MacroFactor (US). https://itunes.apple.com/us/rss/customerreviews/page=1/id=1553503471/sortby=mostrecent/json
- [72] RSS review gần nhất – sáu app dinh dưỡng Việt (VN): https://itunes.apple.com/vn/rss/customerreviews/page=1/id=6474173293/sortby=mostrecent/json ; https://itunes.apple.com/vn/rss/customerreviews/page=1/id=6737834587/sortby=mostrecent/json ; https://itunes.apple.com/vn/rss/customerreviews/page=1/id=1537221492/sortby=mostrecent/json ; https://itunes.apple.com/vn/rss/customerreviews/page=1/id=1533430697/sortby=mostrecent/json ; https://itunes.apple.com/vn/rss/customerreviews/page=1/id=6747251065/sortby=mostrecent/json ; https://itunes.apple.com/vn/rss/customerreviews/page=1/id=6748605019/sortby=mostrecent/json
- [73] Reddit r/loseit: Calorie counting burnout. https://www.reddit.com/r/loseit/comments/1awnuij/calorie_counting_burnout/
- [74] Reddit r/minimalism: Has fitness become too complicated. https://www.reddit.com/r/minimalism/comments/1934tkl/has_fitness_become_too_complicated_consumption/
- [75] Reddit r/workout: An app to track specific workouts and nutrition. https://www.reddit.com/r/workout/comments/1bbckhq/an_app_to_track_specific_workouts_and_nutrition/
- [76] Reddit r/workout: I asked ChatGPT to create a workout plan for me. https://www.reddit.com/r/workout/comments/1afiub7/i_asked_chatgpt_to_create_a_workout_plan_for_me/

**Bằng chứng — ước tính dinh dưỡng bằng AI**

- [77] Fridolfsson J, Sjöberg E, Thiwång M, Pettersson S (2025). Performance Evaluation of 3 Large Language Models for Nutritional Content Estimation from Food Images. Curr Dev Nutr 9(10):107556. https://doi.org/10.1016/j.cdnut.2025.107556
- [78] Chen YJ, Chang CC, Hoang YN, et al. (2025). Customized multimodal Diabot-GPT-4o enhances accuracy of image-based dietary assessments in dietetic trainees in Taiwan: validation against weighed food records. Am J Clin Nutr 122(6):1836–1849. https://doi.org/10.1016/j.ajcnut.2025.10.013
- [79] Nakagawa S, Yamamoto A (2026). Prompt Engineering and Model Selection for LLM-Based Nutritional Estimation from Food Images: A Multi-Dataset Investigation. Nutrients 18(12):2017. https://doi.org/10.3390/nu18122017
- [80] Nghiên cứu tiếp theo của nhóm Nakagawa (Nutrients 2026) về khẩu phần là nguồn sai số chính. https://doi.org/10.3390/nu18172892
- [81] Carrillo-Larco RM, et al. (2026). Evaluating Large Language Model Accuracy in Predicting Peruvian Meal Nutrition. J Nutr 156(10):101786. https://doi.org/10.1016/j.tjnut.2026.101786
- [82] Wang và cộng sự (2026). JMIR Diabetes – độ nhất quán của GPT-4o và GPT-5.1 khi ước tính cùng một bữa ăn. https://doi.org/10.2196/102715
- [83] Isobe và cộng sự (2026). Nutrients – GPT-4o và Gemini 1.5 Pro trên ảnh suất ăn bệnh viện có kiểm soát. https://doi.org/10.3390/nu18060966

**Bằng chứng — thành phần cơ thể**

- [84] Majmudar MD, Chandra S, Yakkala K, et al. (2022). Smartphone camera based assessment of adiposity: a validation study. npj Digit Med 5:79. https://doi.org/10.1038/s41746-022-00628-3
- [85] Tinsley GM, et al. (2024). Smartphone three-dimensional imaging for body composition assessment using non-rigid avatar reconstruction. Front Med 11:1485450. https://doi.org/10.3389/fmed.2024.1485450
- [86] Nana và cộng sự (2022). Obes Res Clin Pract 16:37–43 – % mỡ từ ảnh 2D điện thoại so với iDXA, n=929, Thái Lan. https://doi.org/10.1016/j.orcp.2021.12.006
- [87] Wong và cộng sự (2023). Am J Clin Nutr – độ chính xác của quét 3D quang học theo sắc tộc. https://doi.org/10.1016/j.ajcnut.2023.07.010
- [88] Nghiên cứu năm 2026 về một app thị giác máy tính trên điện thoại so với BOD POD/InBody, n=49. PLOS Digit Health. https://doi.org/10.1371/journal.pdig.0000983
- [89] WHO Expert Consultation (2004). Appropriate body-mass index for Asian populations and its implications for policy and intervention strategies. Lancet 363(9403):157–163. https://doi.org/10.1016/S0140-6736(03)15268-3

**Bằng chứng — gắn bó, hành vi, lời khuyên AI**

- [90] Krebs P, Duncan DT (2015). Health App Use Among US Mobile Phone Owners: A National Survey. JMIR mHealth uHealth 3(4):e101. https://doi.org/10.2196/mhealth.4924
- [91] Meyerowitz-Katz G, Ravi S, Arnolda L, Feng X, Maberly G, Astell-Burt T (2020). Rates of Attrition and Dropout in App-Based Interventions for Chronic Disease: Systematic Review and Meta-Analysis. J Med Internet Res 22(9):e20283. https://doi.org/10.2196/20283
- [92] Patel ML, Wakayama LN, Bennett GG (2021). Self-Monitoring via Digital Health in Weight Loss Interventions: A Systematic Review Among Adults with Overweight or Obesity. Obesity 29(3):478–499. https://doi.org/10.1002/oby.23088
- [93] Business of Apps – Health & Fitness App Benchmarks (cập nhật 2025-07-23): https://www.businessofapps.com/data/health-fitness-app-benchmarks/ ; bản lưu Wayback: http://web.archive.org/web/20250808211917/https://www.businessofapps.com/data/health-fitness-app-benchmarks/
- [94] RevenueCat – State of Subscription Apps 2025. https://www.revenuecat.com/state-of-subscription-apps-2025/
- [95] RevenueCat – State of Subscription Apps (bản 2026, dữ liệu 2025). https://www.revenuecat.com/state-of-subscription-apps/
- [96] Zaleski AL, Berkowsky R, Craig KJT, Pescatello LS (2024). Comprehensiveness, Accuracy, and Readability of Exercise Recommendations Provided by an AI-Based Chatbot: Mixed Methods Study. JMIR Med Educ 10:e51308. https://doi.org/10.2196/51308
- [97] Dergaa I, et al. (2026). Generative artificial intelligence and large language models in sports medicine: a scoping review of applications, accuracy, and ethical implications. Front Public Health 14:1843535. https://doi.org/10.3389/fpubh.2026.1843535
- [98] Anderberg I, Kemps E, Prichard I (2025). The link between the use of diet and fitness monitoring apps, body image and disordered eating symptomology: A systematic review. Body Image 52:101836. https://doi.org/10.1016/j.bodyim.2024.101836
- [99] Roth AM, et al. (2024). Appetite 202:107610 – tổng quan hệ thống và meta-analysis về tự theo dõi cân nặng và triệu chứng rối loạn ăn uống. https://doi.org/10.1016/j.appet.2024.107610
- [100] Simpson & Mazzeo (2017). Eating Behaviors – theo dõi calo/fitness và triệu chứng rối loạn ăn uống, n=493. https://doi.org/10.1016/j.eatbeh.2017.02.002
- [101] Lally P, van Jaarsveld CHM, Potts HWW, Wardle J (2010; bản trực tuyến 2009). How are habits formed: Modelling habit formation in the real world. Eur J Soc Psychol 40(6):998–1009. https://doi.org/10.1002/ejsp.674
- [102] Silva MAVD, São-João TM, Brizon VC, Franco DH, Mialhe FL (2018). Impact of implementation intentions on physical activity practice in adults: A systematic review and meta-analysis of randomized clinical trials. PLoS One 13(11):e0206294. https://doi.org/10.1371/journal.pone.0206294
- [103] Patel MS, Small DS, Harrison JD, et al. (2019). Effectiveness of Behaviorally Designed Gamification Interventions With Social Incentives for Increasing Physical Activity Among Overweight and Obese Adults Across the United States: The STEP UP Randomized Clinical Trial. JAMA Intern Med 179(12):1624–1632. https://doi.org/10.1001/jamainternmed.2019.3505
- [104] Mitchell MS, Orstad SL, Biswas A, et al. (2020). Financial incentives for physical activity in adults: systematic review and meta-analysis. Br J Sports Med 54(21):1259–1268. https://doi.org/10.1136/bjsports-2019-100633
- [105] Singh B, Olds T, Brinsley J, et al. (2023). Systematic review and meta-analysis of the effectiveness of chatbots on lifestyle behaviours. npj Digit Med 6:118. https://doi.org/10.1038/s41746-023-00856-1

**Bằng chứng — năng lượng, tập luyện, hồi phục, môi trường**

- [106] Hall KD, Sacks G, Chandramohan D, et al. (2011). Quantification of the effect of energy imbalance on bodyweight. Lancet 378(9793):826–837. https://doi.org/10.1016/S0140-6736(11)60812-X
- [107] Lichtman SW, Pisarska K, Berman ER, et al. (1992). Discrepancy between self-reported and actual caloric intake and exercise in obese subjects. N Engl J Med 327(27):1893–1898. https://doi.org/10.1056/NEJM199212313272701
- [108] Yanovski JA, Yanovski SZ, Sovik KN, et al. (2000). A prospective study of holiday weight gain. N Engl J Med 342(12):861–867. https://doi.org/10.1056/NEJM200003233421206
- [109] Düking P, Zinner C, Trabelsi K, et al. (2021). Monitoring and adapting endurance training on the basis of heart rate variability monitored by wearable technologies: A systematic review with meta-analysis. J Sci Med Sport 24(11):1180–1192. https://doi.org/10.1016/j.jsams.2021.04.012
- [110] Manresa-Rocamora A, Sarabia JM, Javaloyes A, Flatt AA, Moya-Ramón M (2021). Heart Rate Variability-Guided Training for Enhancing Cardiac-Vagal Modulation, Aerobic Fitness, and Endurance Performance: A Methodological Systematic Review with Meta-Analysis. IJERPH 18(19):10299. https://doi.org/10.3390/ijerph181910299
- [111] Plews DJ, Scott B, Altini M, Wood M, Kilding AE, Laursen PB (2017). Comparison of Heart-Rate-Variability Recording With Smartphone Photoplethysmography, Polar H7 Chest Strap, and Electrocardiography. Int J Sports Physiol Perform 12(10):1324–1328. https://doi.org/10.1123/ijspp.2016-0668
- [112] Oliosi E, et al. (2026). Evaluation of Smartphone Camera Positioning on Artificial Intelligence Pose Estimation Accuracy for Exercise Detection: Observational Study. JMIR mHealth uHealth 14:e82412. https://doi.org/10.2196/82412
- [113] Iversen VM, Norum M, Schoenfeld BJ, Fimland MS (2021). No Time to Lift? Designing Time-Efficient Training Programs for Strength and Hypertrophy: A Narrative Review. Sports Med 51(10):2079–2095. https://doi.org/10.1007/s40279-021-01490-1
- [114] Schoenfeld BJ, Ogborn D, Krieger JW (2017). Dose-response relationship between weekly resistance training volume and increases in muscle mass: A systematic review and meta-analysis. J Sports Sci 35(11):1073–1082. https://doi.org/10.1080/02640414.2016.1210197
- [115] Pelland JC, et al. (2026). The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains. Sports Med 56(2):481–505. https://doi.org/10.1007/s40279-025-02344-w
- [116] Haugen ME, Vårvik FT, Larsen S, et al. (2023). Effect of free-weight vs. machine-based strength training on maximal strength, hypertrophy and jump performance – a systematic review and meta-analysis. BMC Sports Sci Med Rehabil 15:103. https://doi.org/10.1186/s13102-023-00713-4
- [117] Morton RW, Murphy KT, McKellar SR, et al. (2018). A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults. Br J Sports Med 52(6):376–384. https://doi.org/10.1136/bjsports-2017-097608
- [118] Parr EB, Camera DM, Areta JL, et al. (2014). Alcohol ingestion impairs maximal post-exercise rates of myofibrillar protein synthesis following a single bout of concurrent training. PLoS One 9(2):e88384. https://doi.org/10.1371/journal.pone.0088384
- [119] Tainio M, de Nazelle AJ, Götschi T, et al. (2016). Can air pollution negate the health benefits of cycling and walking? Prev Med 87:233–236. https://doi.org/10.1016/j.ypmed.2016.02.002
- [120] Roberts WO, Armstrong LE, Sawka MN, et al. (2023). ACSM Expert Consensus Statement on Exertional Heat Illness: Recognition, Management, and Return to Activity. Curr Sports Med Rep 22(4):134–149. https://doi.org/10.1249/JSR.0000000000001058
- [121] Racinais S, Alonso JM, Coutts AJ, et al. (2015). Consensus recommendations on training and competing in the heat. Br J Sports Med 49(18):1164–1173. https://doi.org/10.1136/bjsports-2015-094915
- [122] Paluch AE, Bajpai S, Bassett DR, et al. (2022). Daily steps and all-cause mortality: a meta-analysis of 15 international cohorts. Lancet Public Health 7(3):e219–e228. https://doi.org/10.1016/S2468-2667(21)00302-9
- [123] Stamatakis E, Ahmadi MN, Gill JMR, et al. (2022). Association of wearable device-measured vigorous intermittent lifestyle physical activity with mortality. Nat Med 28(12):2521–2529. https://doi.org/10.1038/s41591-022-02100-x

**Bối cảnh Việt Nam**

- [124] Ministry of Health Viet Nam & WHO (2025). National survey on the risk factors of noncommunicable diseases in Viet Nam (STEPS) 2021. WHO WPRO, Manila; CC BY-NC-SA 3.0 IGO. https://cdn.who.int/media/docs/default-source/ncds/ncd-surveillance/data-reporting/viet-nam/viet_nam_step_2021_report.pdf
- [125] Kirin Holdings (2025-12-22): tiêu thụ bia toàn cầu năm 2024. https://www.kirinholdings.com/en/newsroom/release/2025/1222_01.pdf
- [126] Dân Trí International (2026-07-08): số phương tiện đăng ký tại Việt Nam. https://dtinews.dantri.com.vn/vietnam-today/vietnam-registers-more-than-21-million-new-vehicles-in-first-half-20260708082318830.htm
- [127] VOV: thị trường trà sữa Việt Nam. https://english.vov.vn/en/economy/vietnam-remains-huge-potential-market-for-bubble-tea-post966421.vov
- [128] VnExpress International: ba thành phố Việt Nam trong top 100 ô nhiễm nhất châu Á. https://e.vnexpress.net/news/news/environment/three-vietnamese-cities-rank-among-100-most-polluted-in-asia-5061111.html

**Nền tảng kỹ thuật, dữ liệu mở, pháp lý**

- [129] WebKit Blog: Web Push for Web Apps on iOS and iPadOS. https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- [130] WebKit Bugzilla 280970 (giá trị torch của getSettings). https://bugs.webkit.org/show_bug.cgi?id=280970
- [131] npm – @mediapipe/tasks-vision. https://www.npmjs.com/package/@mediapipe/tasks-vision
- [132] MediaPipe – GitHub (Apache-2.0). https://github.com/google-ai-edge/mediapipe
- [133] Open-Meteo – Terms of use (API miễn phí cho dùng phi thương mại, dữ liệu CC BY 4.0). https://open-meteo.com/en/terms
- [134] OpenAQ API v3 – tài liệu. https://docs.openaq.org/
- [135] Health Auto Export – App Store US. https://apps.apple.com/us/app/health-auto-export-json-csv/id1115567069
- [136] Open Food Facts server – GitHub (mã AGPL-3.0; CSDL ODbL, nội dung DbCL). https://github.com/openfoodfacts/openfoodfacts-server
- [137] Viện Dinh dưỡng Quốc gia – Bảng thành phần thực phẩm Việt Nam 2007 (bản FAO lưu). https://www.fao.org/fileadmin/templates/food_composition/documents/pdf/VTN_FCT_2007.pdf
- [138] free-exercise-db – GitHub (Unlicense). https://github.com/yuhonas/free-exercise-db
- [139] wger – GitHub (AGPL-3.0-or-later). https://github.com/wger-project/wger
- [140] 30VNFoods – GitHub. https://github.com/ds4v/30VNFoods
- [141] VinaFood21 – arXiv 2108.02929. https://arxiv.org/abs/2108.02929
- [142] DFDL (2026-04-08): Vietnam Personal Data Protection 2026 – What Foreign Organizations Need to Know. https://www.dfdl.com/insights/legal-and-tax-updates/vietnam-personal-data-protection-2026-what-foreign-organizations-need-to-know/
- [143] Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (bản tiếng Anh trên LuatVietnam). https://english.luatvietnam.vn/dan-su/law-on-personal-data-protection-law-no-91-2025-qh15-405135-d1.html
