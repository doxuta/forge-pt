# Nền tảng iPhone, đường lấy dữ liệu sức khỏe và tech stack

> Số liệu tính đến 27–28/10/2026. Giá, phiên bản và chính sách thay đổi nhanh, nên cần kiểm tra lại trước khi trả tiền hoặc chốt kiến trúc. Phần này chỉ dùng tài liệu nghiên cứu đã được kiểm chứng chéo. Chỗ nào bản kiểm chứng đã sửa phát biểu gốc thì ghi "hiệu đính"; chỗ nào chưa xác minh được thì ghi "chưa kiểm chứng".

**Phạm vi:** cách app lấy dữ liệu Apple Health và thiết bị đeo; khả năng của web app trên iOS 26/27; các phương án tech stack và chi phí; offline-first; kiểm thử trên iPhone thật; yêu cầu môi trường dev trên macOS.

**Ngoài phạm vi** (chỉ nhắc khi cần; chi tiết ở các phần khác của báo cáo): công thức readiness/HRV (phần tim mạch và phục hồi), phân tích ảnh cơ thể (phần thị giác và ảnh cơ thể), pháp lý dữ liệu sức khỏe (phần an toàn và pháp lý), prompt và lựa chọn LLM (phần AI coach).

**Viết tắt:** HSWA là web app đã thêm vào Màn hình chính (Home Screen web app); HAE là Health Auto Export; HR là nhịp tim; HRV là biến thiên nhịp tim; PWA là progressive web app.

## Tóm tắt

1. **Web app không đọc được HealthKit.** Cả iOS 26 lẫn iOS 27 đều không có API web nào cho Apple Health [13][7]. Nhịp tim, quãng đường và bài tập chỉ đến được PWA qua một app native trên iPhone: app cầu nối của bên thứ ba, Phím tắt (Shortcuts) của Apple, file xuất thủ công, hoặc app native do bạn tự viết. Hai đường đầu không đòi hỏi bạn viết Swift [16].
2. **Dữ liệu luôn đến trễ.** iPhone mã hóa kho HealthKit khi khóa máy, nên mọi đường chạy nền chỉ là "cố gắng hết mức": trễ hằng giờ, có khi phải chờ lần mở khóa sau [19][20][22]. Hệ thống phải chịu được dữ liệu đến muộn và đến trùng, và luôn hiện "cập nhật X giờ trước".
3. **Cầu nối cho giai đoạn đầu là Health Auto Export Premium.** Giá 199.000đ/năm hoặc 799.000đ trọn đời trên App Store Việt Nam (27/10/2026) [30]. App này đẩy JSON tới endpoint của bạn, gồm workout có chuỗi HR và GPS route, giai đoạn ngủ, HRV và VO2 max, mà không cần Xcode [21][26]. Gọi nó là "cầu nối đầy đủ rẻ nhất" là nhận định của nhóm nghiên cứu, không phải số liệu từ nguồn.
4. **Strava bị loại khỏi pipeline AI.** Chính sách API hiệu lực từ 1/6/2026 cấm đưa dữ liệu Strava vào bất kỳ ứng dụng AI nào, kể cả nạp vào context window [85].
5. **Ngoài Apple Watch, đa số thiết bị phổ biến ở Việt Nam chỉ ghi một tập dữ liệu mỏng vào Apple Health**: thường không có HRV, và workout thiếu chuỗi HR lẫn route [41][42][48]. Garmin là ngoại lệ hữu ích nhờ Personal API mở ngày 21/10/2026: server có thể tự kéo HRV, giấc ngủ và file FIT mà không cần đụng tới iOS [70][73].
6. **PWA trên iOS 26/27 đủ cho lập kế hoạch, dinh dưỡng, checklist, push nhắc lịch và giữ màn hình sáng khi tập** [111][113]. Nhưng PWA không chạy nền, không hẹn được báo thức trên máy, không rung, không đọc được dây đo nhịp tim BLE và không ghi GPS khi khóa máy [109][123][15]. Vì vậy trong buổi tập, PWA chỉ dùng được ở chế độ màn hình luôn sáng.
7. **Stack mặc định đề xuất:** PWA Next.js + API Go/Hono + Postgres trên VPS sẵn có + HAE cho giai đoạn đầu. Sau đó thêm một app SwiftUI mỏng (companion) để chạy HealthKit ở nền và để có buổi tập trực tiếp với HR và Live Activity. Phương án này thay cho khuyến nghị trước đó là "SPA Vite sẵn sàng bọc Capacitor", vì hai lý do: plugin Capacitor thiếu background delivery, anchored query và RMSSD; và stack nào rồi cũng phải viết Swift [159][157][167].
8. **Tài khoản Apple miễn phí đủ để chạy app HealthKit trên iPhone của bạn**, với giới hạn: profile hết hạn sau 7 ngày, tối đa 3 app mỗi thiết bị [153][154]. Background delivery dưới tài khoản miễn phí rất có thể chạy được nhưng chưa kiểm chứng, cần một buổi tối thử trên máy thật. Khoản 99 USD/năm chỉ cần khi có người dùng khác (TestFlight), khi cần push, hoặc khi không muốn ký lại app mỗi tuần [155].
9. **Máy Mac đủ chỗ nhưng chật.** Lần đo gần nhất (28/10/2026) còn 50 GiB trống, trong khi lúc cài Xcode nên chừa 45–50 GB. Hãy dọn Docker (khoảng 87 GB đã cấp phát) và cache npm (khoảng 5,5 GB) trước, rồi cài Xcode 27.1 ngay tuần đầu [3][4].

## 1. Bối cảnh nền tảng cuối tháng 10/2026

Giả định "iOS 26" trong đề bài đã lỗi thời:

- iOS/Safari 27.0 phát hành ngày 14/9/2026 [1]. Safari 27.2 đang beta (13/10/2026) [2].
- Toolchain hiện hành là Xcode 27.1, phát hành 15/10/2026, đi kèm Swift 6.4 và SDK iOS 27.1. Bản này yêu cầu macOS Tahoe 26.6 trở lên và debug được trên thiết bị chạy iOS 17 trở lên [3][4].
- Xcode 27.2 RC (27B48) ra ngày 19/10/2026 [5].
- Từ Xcode 27, Device Hub thay cho ứng dụng Simulator [6].

Dù vậy vẫn nên thử trên cả iOS 26.x và 27.x, vì người dùng khác (nếu có) chưa chắc đã lên 27.

Các thay đổi liên quan trực tiếp đến app:

- **HealthKit, mục "June 2026" của change log:** thêm workout zones (vùng nhịp tim và vùng công suất đạp, time-in-zone, cấu hình vùng ưa thích, cập nhật vùng trực tiếp) và Menopause API. Không có mục nào cho web [7]. Change log chỉ ghi nhãn "June 2026"; việc gắn với iOS 27 là suy ra từ thời điểm WWDC.
- **Kiểu HRV mới:** `HKQuantityTypeIdentifier.heartRateVariabilityRMSSD` có từ iOS/watchOS/macOS 27.0. Nó tồn tại song song với `heartRateVariabilitySDNN`, kiểu mà HealthKit tự ghi trên Apple Watch từ iOS 11 [8][9]. Phần lớn cầu nối và plugin hiện chỉ đọc SDNN.
- **Apple Watch Series 12 và Ultra 4:** đo HR bằng LED xanh liên tục, dày tới mức mỗi 5 giây một lần, và có chỉ số "Recovery HRV". Apple chưa công bố Recovery HRV được ghi vào kiểu HealthKit nào [239][10].
- **App Sức khỏe của Apple trong iOS 27.2** (đang thử nghiệm, ra tiếng Anh Mỹ trước) thêm Apple Intelligence Insights, điểm Readiness 0–10 (chỉ trên Series 12/Ultra 4), Longevity/Health Age và đo VO2 max bằng camera iPhone [10]. Hệ quả: đừng cạnh tranh bằng một "điểm sẵn sàng" chung chung. Điểm khác biệt nên nằm ở tiếng Việt, món ăn Việt, lập trình tập tạ có checklist và theo dõi ảnh cơ thể.
- **WWDC26:** Foundation Models framework nay dùng được mô hình của bất kỳ nhà cung cấp nào tuân theo giao thức của nó, ví dụ Claude hay Gemini [11]. App thuộc Small Business Program và dưới 2 triệu lượt tải được dùng Apple Foundation Models trên Private Cloud Compute mà "không tốn phí API đám mây" [11].
- **ClaudeForFoundationModels:** gói Swift của Anthropic, bản beta 0.2.3 ra ngày 7/10/2026, giấy phép Apache-2.0, cần OS 27 và Xcode 27. Cách xác thực được khuyến nghị là App Attest, nhưng tài khoản miễn phí không ký được App Attest. Vì vậy với tài khoản miễn phí, phải đi qua relay trên VPS bằng chế độ `.proxied` [12][153]. Việc chọn LLM thuộc phần AI coach.

## 2. Web app có đọc được Apple Health không?

### 2.1 Kết luận đã kiểm chứng (có hiệu đính)

Không có API JavaScript hay WebKit nào cho HealthKit:

- Apple liệt kê HealthKit cho iOS 8.0+, iPadOS 8.0+, Mac Catalyst 17.0+, macOS 14.0+, visionOS 1.0+ và watchOS 2.0+. Danh sách này không có nền tảng web [13].
- Ghi chú phát hành Safari từ 26 đến 27.2 không có mục nào về sức khỏe, Bluetooth hay cảm biến [1][2].
- App Clip không phải lối tắt. HealthKit và CoreMotion "không có chức năng lúc chạy" trong App Clip, `HKHealthStore.isHealthDataAvailable()` trả về false, và App Clip không đọc được dữ liệu Health hay dữ liệu vận động [14].
- WebKit giữ quan điểm "oppose" với Web Bluetooth, vì lý do quyền riêng tư, bảo mật và độc lập thiết bị. Do đó PWA không nói chuyện được với cảm biến BLE [15].
- WKWebView chỉ chạm được tới HealthKit qua cầu nối native (plugin Capacitor/React Native hoặc message handler). Khi đó nó đã là một app native và phải qua App Review [16].

**Hiệu đính.** Phát biểu gốc "đọc Apple Health luôn cần native code trên iPhone" bị hai lượt kiểm chứng đánh giá là chỉ đúng một phần. Câu này quá mạnh nếu hiểu là code native do bạn tự viết. Một web app thuần vẫn nhận được dữ liệu Health qua ba đường do người dùng khởi động [16][17][18]:

1. Người dùng vào app Sức khỏe, bấm "Xuất tất cả dữ liệu sức khỏe" (Export All Health Data), rồi tải file lên.
2. Người dùng dựng một automation trong Phím tắt gồm "Find Health Samples" và "Get Contents of URL" để POST dữ liệu lên backend.
3. Người dùng cài một app xuất dữ liệu của bên thứ ba, ví dụ Health Auto Export, để POST tới một REST endpoint.

Cả ba đường dùng app native của Apple hoặc của bên thứ ba. Bạn không viết Swift và không phải qua App Review. Đổi lại, dữ liệu chỉ là ảnh chụp tại một thời điểm hoặc được gửi theo kiểu "cố gắng hết mức", không phải luồng trực tiếp. Muốn đọc liên tục, có background delivery và có hộp thoại xin quyền ngay trong app thì vẫn cần một binary iOS có entitlement HealthKit.

### 2.2 Khóa máy là nút thắt của mọi đường chạy nền

Apple viết rằng thiết bị mã hóa kho HealthKit khi người dùng khóa máy, nên app chạy nền "có thể không đọc được" dữ liệu. Dữ liệu ghi trong lúc khóa được lưu đệm và ghi lại sau khi mở khóa [19]. Apple dùng chữ "may not", tức là có rủi ro chứ không phải lần nào cũng thất bại. Bằng chứng thực tế:

- **Health Auto Export.** Automation chỉ chạy khi máy đang mở khóa, và iOS tự quyết định thời điểm chạy. Tác vụ nền thường phải xong trong khoảng 30 giây và bị giới hạn bộ nhớ. Payload lớn có thể khiến hệ thống giết tiến trình; khi đó nhật ký ghi lỗi "The device may have locked during the export." Cắm sạc giúp automation chạy thường hơn, còn iPhone Mirroring được tính như đang mở khóa [20][21].
- **Junction (SDK thương mại).** Lịch đồng bộ hằng giờ chỉ là "advisory and non-binding". iOS có thể dời xuống một lần mỗi ngày, hoặc dời tới khi hết Sleep Mode, hoặc tới khi cắm sạc [22].
- **Phím tắt.** Một báo cáo trên Apple Community (đăng 11/9/2026, iOS 26.6.2) cho thấy automation theo giờ đặt "Run Immediately" dừng ở bước "Tap to run 'Find Health Samples Where'" khi máy khóa. Trong cùng chủ đề, sau khi khởi động lại máy hoặc bật "Notify When Run", lệnh đọc đôi khi vẫn chạy. Nghĩa là nó không ổn định, chứ không phải luôn bị chặn [23].
- **Background delivery của HealthKit.** Hệ thống đánh thức app tối đa một lần cho mỗi chu kỳ đã chọn; trên iOS, `stepCount` bị giới hạn tối đa mỗi giờ một lần. Nếu app ba lần không gọi completion handler, HealthKit ngừng gửi. Tính năng này không chạy trong Simulator [24].
- **Ngoại lệ.** Từ iOS 26, khi một `HKWorkoutSession` chạy trên iPhone, hệ thống hiện hộp thoại xin phép một lần. Sau đó app đọc được dữ liệu buổi tập ngay cả khi máy khóa [25].

### 2.3 Hệ quả cho kiến trúc

- Giao diện web chỉ đọc từ database của bạn. Dữ liệu Health đổ về qua một endpoint ingest.
- Thiết kế theo eventual consistency. Mỗi chỉ số có dòng "cập nhật X giờ trước". Đồng bộ chạy khi mở app, qua widget, hoặc khi người dùng bấm tay. Ingest phải idempotent và chấp nhận việc gửi lại các khoảng thời gian chồng lấn.
- AI coach phải kiểm tra độ tươi của dữ liệu trước khi đánh giá mức hồi phục (mục 4.3). Không hứa dashboard thời gian thực, trừ khi đang có một buổi tập native chạy.

## 3. Các đường lấy dữ liệu

### 3.1 Ma trận tổng hợp

Chi phí tính đến 27/10/2026.

| Đường | Dữ liệu lấy được | Độ tươi | Chi phí | Công sức dev | Độ tin cậy | Cần Xcode | Cần tài khoản Apple trả phí |
|---|---|---|---|---|---|---|---|
| Safari/PWA đọc HealthKit trực tiếp | Không có | – | – | – | Không thể | – | – |
| Phím tắt → POST JSON [17][33] | Bước chân, HR, HR nghỉ, HRV (SDNN), năng lượng hoạt động, quãng đường, cân nặng, giai đoạn ngủ. **Không có** workout và route | Hằng ngày đến hằng giờ, chỉ khi máy mở khóa | 0đ | Thấp–vừa (dựng và ký shortcut, parse số theo locale) | Thấp–vừa (kẹt khi khóa máy, lỗi không báo) | Không (Mac chỉ dùng để chạy `shortcuts sign`) | Không |
| Health Auto Export Premium → REST JSON v2 [21][26] | 150+ chỉ số; workout có chuỗi HR, HR recovery, GPS route; giai đoạn ngủ, HRV, VO2 max, ECG, thuốc | Chạy nền theo lịch của iOS (hằng giờ đến hằng ngày) khi máy mở khóa; chạy ngay qua widget, Shortcut hoặc xuất tay | Store VN: 49.000đ/tháng, 199.000đ/năm, 799.000đ trọn đời [30] | Thấp (đã có ingester Go [31]) | Vừa | Không | Không |
| HealthFit → Intervals.icu → API [38][39] | Workout dạng FIT (luồng HR, GPS) và một ít dữ liệu wellness | Vài phút sau buổi tập | 6,99 USD, mua một lần | Thấp–vừa | Vừa–cao với workout, nhưng đang biến động (mục 3.5) | Không | Không |
| Xuất export.zip thủ công [18] | Toàn bộ lịch sử, gồm route và ECG (ảnh chụp một thời điểm) | Chỉ khi xuất tay | 0đ | Vừa (importer streaming, file 1–2 GB) | Đầy đủ nhưng luôn cũ | Không | Không |
| App native mỏng của bạn (SwiftUI, hoặc Expo + @kingstinct/react-native-healthkit) [24][107] | Mọi thứ, gồm RMSSD (iOS 27), route, chuỗi HR; buổi tập trực tiếp với dây đo BLE và Live Activity | Tức thì khi mở app; chạy nền tối đa hằng giờ, iOS có thể dời, không đọc được khi khóa | 0đ (ký lại mỗi 7 ngày) hoặc 99 USD/năm | Vừa | Vừa–cao | Có | Tùy chọn (cần cho TestFlight, profile dài hạn, build đám mây EAS, push) |
| Capacitor 8 + plugin Capgo/mley [159][160] | Một phần: Capgo thiếu route và chuỗi HR, mley thiếu giấc ngủ và HRV, trừ khi tự viết plugin Swift | Như app native | 0đ hoặc 99 USD/năm | Vừa–cao | Vừa | Có (Xcode 26+) | Tùy chọn |
| Flutter + health 13.3.2 [161] | Rộng, nhưng chỉ có SDNN, không có background delivery, không có anchored query | Như app native | 0đ hoặc 99 USD/năm | Vừa (đã có kỹ năng) | Vừa | Có | Tùy chọn |
| Aggregator trả phí: Terra, Junction, ROOK, Sahha, Spike, Thryve [88]–[93] | Đa hãng, đã chuẩn hóa; Apple Health vẫn phải qua SDK nằm trong app của bạn (trừ ROOK Extraction App) | Khoảng hằng giờ | 299–499+ USD/tháng | Thấp–vừa | Vừa–cao | Có (trừ app ROOK) | Trên thực tế là có |
| Open Wearables tự host [94] | OAuth đám mây của nhiều hãng; Apple Health qua SDK của họ hoặc import file XML | Push/webhook | Chỉ tiền VPS | Vừa (pre-1.0, Python) | Vừa | Có, nếu cần Apple Health trực tiếp | Tùy chọn |
| Garmin Personal API, nếu có đồng hồ Garmin [70][71] | Activity (JSON, FIT) và Health (JSON) | Kéo bất kỳ lúc nào, sau khi đồng hồ đã sync | Miễn phí (theo DC Rainmaker [73]) | Thấp | Cao | Không | Không |
| Polar AccessLink, Oura OAuth, WHOOP, COROS MCP, Withings Public API [76]–[81] | Tùy từng hãng | Gần thời gian thực sau khi thiết bị sync | Miễn phí; riêng Withings+ 99,50 USD/năm với tài khoản Withings mới | Thấp–vừa cho mỗi hãng | Cao | Không | Không |
| Strava API [85] | Activity | – | Phải có gói Strava | – | **Không dùng được cho AI** (mục 5.3 của chính sách) | Không | Không |
| Web Bluetooth qua trình duyệt Bluefy [137] | Chỉ HR từ dây đeo ngực BLE | Thời gian thực | Miễn phí | Thấp | Thấp (không phải Safari hay PWA; chỉ hợp cho dev) | Không | Không |
| HR trực tiếp từ Apple Watch (workout session trên watchOS + mirroring) [25] | HR và vùng nhịp tim thời gian thực | Thời gian thực | 0đ hoặc 99 USD/năm | Cao | Cao | Có | Tùy chọn |

### 3.2 Health Auto Export: cầu nối chính của giai đoạn đầu

**Chức năng, đã đối chiếu với tài liệu của hãng:**

- **Automation REST API.**
  - Gửi HTTP POST dạng JSON hoặc CSV; CSV đi dưới dạng multipart/form-data.
  - Cho phép đặt header tùy chỉnh (ví dụ `Authorization: Bearer ...`) và timeout.
  - Khoảng ngày chọn được: Default, Since Last Sync, Today, Yesterday, Previous 7 Days.
  - Có tùy chọn bật/tắt Summarize, Time Grouping, và Batch Requests (chỉ với JSON) cho payload lớn.
  - Tài liệu cảnh báo backend nên chịu được payload "có thể vài trăm megabyte".
  - URL nhận cả `http://` lẫn `https://` [21].
- **Header tự động.** Mỗi request tự mang Content-Type cùng các header `automation-name`, `automation-id`, `automation-aggregation`, `automation-period` và `session-id` [21].
- **Workout JSON v2** (gom theo phút hoặc theo giây) [26]:
  - Luôn có `heartRateData` [{date, Min, Avg, Max, units, source}] và `heartRateRecovery`.
  - Khi bật Include Workout Metrics: thêm các chuỗi `activeEnergy`, `basalEnergy`, `walkingAndRunningDistance`, `cyclingDistance` và các chuỗi khác.
  - Khi bật Include Route Data: thêm `route` [{latitude, longitude, altitude, course, courseAccuracy, horizontalAccuracy, verticalAccuracy, timestamp, speed, speedAccuracy}].
- **Phiên bản.** App bản 10.0.5 phát hành 23/10/2026, cần iOS 17 trở lên; nhãn quyền riêng tư trên App Store là "Data Not Collected" [29].

**Giá (hiệu đính).** FAQ của hãng (cập nhật 23/8/2026) ghi Premium 0,99 USD/tháng và 5,99 USD/năm [27]. App Store ngày 27/10/2026 niêm yết khác, và App Store là nguồn giá có thẩm quyền:

| Gói | App Store Việt Nam | App Store Mỹ | Bao gồm |
|---|---|---|---|
| Basic (mua một lần) | 99.000đ | 2,99 USD | Xuất thủ công, automation đơn giản qua Shortcuts, giai đoạn ngủ, GPX, workout có HR và HR recovery |
| Premium theo tháng | 49.000đ | 1,99 USD | Thêm automation chạy nền (REST API, cloud, MQTT…) và MCP server |
| Premium theo năm | 199.000đ | 6,99 USD | Như trên |
| Premium trọn đời | 799.000đ | 24,99 USD | Như trên |

Premium có 7 ngày dùng thử. Mọi gói đều dùng được Family Sharing [29][30][27].

**MCP server chạy trên máy (Premium).** Server lắng nghe trong mạng LAN tại `http(s)://{LAN_IP}:9000/mcp` với bearer token; HTTPS là tùy chọn, dùng CA do app tạo. Ngoài ra còn chế độ TCP cũ không xác thực. Server chỉ chạy khi app ở foreground và tự dừng khi app xuống nền [28]. Nó hữu ích để Claude trên Mac truy vấn dữ liệu trong lúc phát triển, nhưng không dùng để đồng bộ.

**Mã nguồn tái sử dụng:**

- **irvinlim/apple-health-ingester** (Go, MIT, 115 sao, push lần cuối 18/10/2026) [31]: server HTTP nhận payload HAE (metrics và workouts), có Bearer tùy chọn và tham số `?target=` để tách theo người dùng.
  - Hiện mới có sink LocalFile và InfluxDB. Cần fork để thêm Postgres, hoặc chỉ chép các struct payload.
  - Trước khi dựa vào, hãy kiểm tra nó xử lý đủ các trường workout v2 (`heartRateData`, `route`).
- **Lybron/health-auto-export** [32]: repo tài liệu, không có giấy phép, nghĩa là mặc định giữ mọi quyền. Chỉ đọc, không chép. Tự viết receiver tương thích định dạng JSON của HAE thì không sao.

**Cấu hình đề xuất** [21]:

- Tạo hai automation REST:
  - "Health Metrics": bật Summarize, gom theo giờ, bật Batch Requests, khoảng ngày "Since Last Sync".
  - "Workouts v2": bật Include Route, bật Include Workout Metrics, gom theo phút.
- Thêm widget HAE ra Màn hình chính.
- Định kỳ gửi lại khoảng "Previous 7 Days" để vá những lần chạy bị cắt ngang.

### 3.3 Phím tắt: đường 0đ nhưng không có workout

- **Không đọc được workout và route.** Hành động Find Health Samples (tên nội bộ `is.workflow.actions.filter.health.quantity`) chỉ xin quyền đọc kiểu Quantity và Category. Bản dump ScPL (2019) và một dự án thực hành kiểm trên iOS 26 (10/2026) đều xác nhận điều này. Muốn lấy workout phải dùng action của bên thứ ba, ví dụ "Get workouts" của Toolbox Pro [33][34].
  - Một khuyến nghị trong tài liệu nguồn có liệt kê "workouts" cho đường Phím tắt. Khuyến nghị đó mâu thuẫn với bằng chứng trên nên bị loại.
- **Gửi dữ liệu.** "Get Contents of URL" hỗ trợ POST, PUT, PATCH với thân JSON, Form hoặc File, có header [35].
- **Lịch chạy.** Từ iOS 17, automation theo giờ có thể đặt "Run Immediately", nhưng vẫn kẹt khi máy khóa (mục 2.2).
- **Kinh nghiệm thực hành** từ dự án subzet (10/2026) [34]:
  - Bật Cài đặt > Phím tắt > Nâng cao > "Allow Sharing Large Amounts of Data".
  - Gom bước chân và năng lượng theo giờ, vì mẫu thô lên tới hàng nghìn mỗi ngày. Không gom nhịp tim, vì Phím tắt sẽ cộng dồn các giá trị.
  - Ngày giờ và số được định dạng theo locale của máy; tiếng Việt dùng dấu phẩy thập phân.
  - Bộ lọc "is in the last N hours" dùng được cho đồng bộ tăng dần; bộ lọc "after <biến ngày>" lại trả về 0.
  - Xếp các loại dữ liệu từ nhỏ đến lớn, vì lần chạy dài sẽ bị giết khi máy khóa.
  - Ký shortcut tạo tự động bằng `shortcuts sign` trên Mac.
  - Có cả Watch lẫn iPhone thì mẫu từ hai nguồn đều về, dễ đếm đôi.
  - Lưu ý về chính dự án này: mã mới, một tác giả, chỉ kiểm trên iOS 26 với locale tiếng Tây Ban Nha, và các khóa plist dò ngược có thể vỡ ở iOS 27.
- **Chưa kiểm chứng:** VO2 max có lấy được qua Phím tắt không, và iOS 27 có thay đổi các action sức khỏe không.
- **Vai trò:** phương án 0đ cho chỉ số hằng ngày (giấc ngủ, HR nghỉ, HRV, bước chân, cân nặng), dùng kèm endpoint `GET /cursor` trên server. Không đủ để phân tích buổi tập.

### 3.4 Nhập lịch sử: file export.zip

- **Cách xuất.** Vào Sức khỏe > ảnh hồ sơ > Xuất tất cả dữ liệu sức khỏe. File zip gồm `export.xml`, các file GPX trong `workout-routes` và các file CSV điện tâm đồ [18]. Riêng `export.xml` có thể vượt 1,7 GB.
- **DTD nhúng bị lỗi từ export version 12 (iOS 16)** [36][37]:
  - thiếu một dấu `>`;
  - thừa một dòng `device CDATA #IMPLIED`;
  - khai báo `MetadataEntry` bị lặp;
  - thuộc tính `startDate` bị lặp.

  xmllint báo lỗi "ATTLIST: no name for Attribute". Issue #24 của healthkit-to-sqlite (ParseError ở dòng 156) vẫn còn mở.
- **Thử nghiệm trong phiên nghiên cứu**, trên một file tổng hợp tái tạo các lỗi trên:
  - Go 1.26.4 `encoding/xml` (Strict=true) đọc streaming được toàn bộ Record và chịu được thuộc tính lặp.
  - Python ElementTree và xmllint lỗi ngay ở DTD.
  - expat vẫn lỗi với thuộc tính lặp, kể cả sau khi đã bỏ DOCTYPE.

  Kết quả này trái với một blog của nhà cung cấp cho rằng Go thất bại. Lưu ý: chưa thử trên file xuất thật của iOS 27. Con số "5–10 GB RAM khi parse bằng DOM" trong một blog khác cũng chưa kiểm chứng.
- **Cách làm đề xuất:** viết một importer Go chạy một lần.
  1. Mở zip bằng `archive/zip`, đọc bằng `xml.NewDecoder` và vòng lặp `dec.Token()`.
  2. Gặp thuộc tính lặp thì giữ giá trị đầu tiên.
  3. Gom mỗi Workout cùng WorkoutStatistics và đường dẫn tới file route.
  4. Ghi vào Postgres bằng COPY theo lô 5–10 nghìn dòng; import các file GPX.
  5. Bỏ những bản ghi sau ngày cắt mà luồng đồng bộ trực tiếp đã phủ.

  Chuyển zip sang Mac bằng AirDrop rồi chạy CLI, hoặc upload theo từng khúc. Không dùng parser DOM.

### 3.5 HealthFit → Intervals.icu (tùy chọn, chỉ cho workout)

- **HealthFit** (6,99 USD mua một lần, bản 12.16.x cập nhật 10/2026) đồng bộ nền workout của Apple Watch sang Intervals.icu, TrainingPeaks, Runalyze và Strava, đồng thời xuất được FIT, GPX, CSV [38].
- **Intervals.icu** có REST API mở, xác thực bằng API key hoặc OAuth 2.0, cho tải activity, dữ liệu wellness và có webhook. API key bị giới hạn 5.000 request/ngày và 2.500 request/15 phút [39][40].
- **Chuỗi này đang biến động:**
  - Ngày 9/10/2026, diễn đàn Intervals.icu viết rằng họ "có thể sẽ sớm phải chặn" truy cập dữ liệu Garmin qua API.
  - Ngày 14/10, họ lại cho rằng việc Garmin mở lại chương trình nhà phát triển là "một con đường dễ hơn" [40].
  - Activity mà Intervals.icu nhập từ Strava kế thừa hạn chế của Strava.
- **Khuyến nghị:** chỉ dùng nếu payload workout của HAE quá nặng, và đọc điều khoản về AI của Intervals.icu trước.

### 3.6 Thiết bị đeo: cái gì thật sự vào được Apple Health

**Hiệu đính.** Tài liệu nguồn từng viết rằng Mi Fitness, Zepp và Huawei Health "đều ghi bước chân, HR, giấc ngủ, workout vào Apple Health". Kiểm chứng cho thấy câu này chỉ đúng một phần. Các app này có ghi, nhưng chỉ một tập con mỏng, và gần như không có dữ liệu đủ tốt để tính readiness hay vùng nhịp tim.

| Hãng / app | Ghi vào Apple Health | Không ghi hoặc bị cắt | Đường trực tiếp cho cá nhân |
|---|---|---|---|
| Apple Watch | Đầy đủ: HR dày, HRV (SDNN; RMSSD từ iOS 27), giai đoạn ngủ, workout có route, VO2 max [9][8] | – | Không có cloud API, phải qua iPhone [13] |
| Garmin Connect (trang chính thức) [41] | Active/Resting Energy, Body Fat %, BMI, Flights Climbed, HR cả ngày, Sleep Analysis, Steps, Walking+Running Distance, Water, Weight, Workouts | Workout chỉ có HR cao/thấp (app Activity hiện "Chart Unavailable"); không ghi GPS track; không HRV, không VO2 max. Chỉ đẩy dữ liệu khi Garmin Connect đang mở ở foreground; đồng bộ một chiều; lần bật đầu chỉ lấy khoảng 2 tuần lịch sử | Personal API (kéo, miễn phí) [70] |
| Polar Flow (trang chính thức) [42] | Active energy, HR trong workout, Resting energy, Sleep (chỉ thời lượng và giờ ngủ/giờ dậy), Steps, Weight (giá trị đặt trong Flow), Workouts (tổng năng lượng, HR trung bình) | Không đồng bộ HR liên tục; không HRV; không giai đoạn ngủ. Polar liệt kê riêng mục "HR trong workout" nhưng không nói mật độ mẫu, nên chưa thể khẳng định Polar chỉ gửi HR trung bình. Route không được nhắc tới | AccessLink (miễn phí) [76] |
| COROS (trang chính thức) [43] | Cycling/Swimming/Walking+Running Distance, Heart Rate, Sleep Analysis, Steps | Không HRV | MCP server chính thức cho người dùng [81] |
| Amazfit / Zepp | Bước, giấc ngủ, HR, workout, SpO2, cân nặng (khi có cân), theo nguồn bên thứ ba [238] | HRV chỉ có trên 3 mẫu: Helio Strap (firmware 3.3.10.3, từ 28/10/2025), Active 3 Premium (bản cập nhật 4/2026), Balance 2 (firmware 6.2.208.7, Zepp OS 6, cuối 8/2026). Người dùng mô tả chỉ có "vài lần đo mỗi ngày", không phải chuỗi đo qua đêm; Amazfit không công bố tần suất [44][45][46][47] | Chương trình dev chỉ dành cho doanh nghiệp [73] |
| Xiaomi Mi Fitness (Band 8–11, Redmi Watch) | Có công tắc chính thức trong app nhưng Xiaomi không công bố danh sách dữ liệu [59][237]. Người dùng báo có HR (có khi chỉ 5–6 giá trị theo giờ mỗi ngày) và giờ ngủ dạng in-bed/asleep/awake [48][49] | Không HRV, SpO2, stress, giai đoạn ngủ (theo báo cáo của người dùng) | Không có API công khai; chỉ có API do người ngoài dò ngược [84] |
| Zepp Life (Mi Band đời cũ) | Bước, giấc ngủ, cân nặng [59][237] | App không cập nhật từ 17/3/2025 [60] | – |
| Huawei Health (ở Việt Nam là listing "HUAWEI Health: Global", bản 17.0.8.318 ngày 13/10/2026) [52] | Chính thức: cân nặng và dữ liệu tập [51]. Theo Sahha có thêm bước, HR, tổng thời gian ngủ [50] | Không HRV; giấc ngủ chỉ có tổng thời lượng. Người dùng iPhone báo phải mở app hằng ngày để kết nối lại [53] | Health Kit gần như đóng với cá nhân [83] |
| WHOOP | Có tích hợp Apple Health | WHOOP chính thức xác nhận không xuất HRV sang Apple Health (16/4/2026) [54] | OAuth 2.0, webhook, cần được duyệt app [78] |
| Oura | HR, nhịp thở, giai đoạn ngủ và một số kiểu khác | Danh sách chính thức không có HRV [55] | OAuth2, API v2 [77] |
| Samsung Galaxy Watch 4 trở lên | – | Không tương thích iOS [56] | – |
| Cân Xiaomi S400 (ghép với Xiaomi Home, không phải Mi Fitness) [57][58] | Cân nặng, % mỡ, chiều cao, BMI | % mỡ đo bằng BIA không đủ chính xác để đưa vào công thức | – |

**Hệ quả:**

- **Chỉ Apple Watch cho đủ dữ liệu.** Trên đường PWA + HAE, chỉ khi có Apple Watch mới có HRV, chuỗi HR trong workout, giai đoạn ngủ và route ổn định.
- **Dữ liệu mỏng là trường hợp mặc định.** Nhóm thiết bị phổ biến nhất ở Việt Nam (Xiaomi, sau đó là Huawei và Amazfit) lại có dữ liệu Apple Health mỏng nhất. Với nhóm này, "không có HRV, không có vùng nhịp tim" là trải nghiệm mặc định chứ không phải trường hợp hiếm.
- **Đừng mã hóa cứng giả định theo hãng.** App của hãng thay đổi dữ liệu ghi ra giữa các phiên bản. Hãy chạy capability profiler (mục 4.4) trên file xuất thật rồi bật/tắt tính năng theo cờ.
- **App cầu nối bên thứ ba có tồn tại, nhưng không phải lựa chọn tốt.** HRV Sync đẩy HRV qua đêm của Garmin vào Health [62]. App này đang là bản beta TestFlight v1.3, đăng nhập bằng tài khoản Garmin theo cách không chính thức, và để VO2 max, SpO2, nhịp thở khi ngủ trong gói trả phí "Vitals Pack". Việc có app như vậy xác nhận khoảng trống dữ liệu; đường Personal API chính thức vẫn sạch hơn.
- **Thị phần ở Việt Nam còn thiếu số liệu.** Không tìm thấy số liệu công khai 2025–2026 theo hãng.
  - Garmin tự công bố chiếm 32% thị trường đồng hồ thông minh theo giá trị năm 2024 (dẫn IDC), với hơn 480.000 người dùng [63].
  - Con số "Huawei 18,5%, Xiaomi 18%" hay được trích thực ra là ước tính IDC cho quý 2/2022, không phải năm 2025 [64].
  - Chỉ báo yếu: ngày 27/10/2026, số lượt đánh giá trên App Store Việt Nam của Mi Fitness là 69.056, của HUAWEI Health: Global là 5.856 [61][52].

Giá tham khảo tại Việt Nam (27/10/2026, giá thay đổi hằng tuần):

| Thiết bị | Giá | Ghi chú |
|---|---|---|
| Garmin Forerunner 165 | 3.990.000đ [65] | Có HRV Status [240]. Thiết bị rẻ nhất giúp server có đủ HRV, giấc ngủ và chuỗi HR workout qua Personal API mà không cần Xcode |
| Apple Watch SE 3 GPS 40mm | 6.790.000đ máy mới; từ 4.720.000đ máy đổi trả có bảo hành [65][66] | Nguồn HealthKit đầy đủ nhất cho bản native: có giai đoạn ngủ, VO2 max, GPS L1; không có ECG; pin khoảng 18 giờ [69] |
| Apple Watch Series 12 GPS 42mm | 11.490.000đ [65] | HR liên tục, dày tới mỗi 5 giây; có Recovery HRV [239] |
| Polar H10 (dây đo ngực) | Từ 2.619.000đ [67] | Chỉ đáng mua khi có app native, hoặc app HRV bên thứ ba ghi vào Health; PWA không dùng được Web Bluetooth |
| Cân Xiaomi S400 | 549.000đ [68] | Tự đưa cân nặng vào Apple Health qua Xiaomi Home |
| Xiaomi Mi Band 10 / Huawei Band 10 | 1.090.000đ / 740.000–790.000đ [65] | Chỉ đủ cho số liệu hoạt động và thời lượng ngủ |
| Amazfit Active 3 Premium | 3.990.000đ [65] | Có ghi HRV vào Apple Health nhưng thưa |

### 3.7 API đám mây của hãng (không cần iOS)

**Garmin Connect Personal API.** Garmin mở lại Connect Developer Program ngày 21/10/2026 [70][73][74]. Ngày này lấy theo DC Rainmaker và Gadgets & Wearables; trang của Garmin không ghi ngày và cũng không ghi giá, nên "miễn phí" là theo DC Rainmaker. Các điểm dưới đây đã đối chiếu với tài liệu của Garmin [71][72]:

- **Tạo key:** người dùng tự tạo key trên Garmin Connect Web, chọn hạn 30, 90, 180 hoặc 365 ngày. Key chỉ hiện một lần và không có bước duyệt.
- **Token:** key được đổi lấy access token tại `https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token`. Token sống 24 giờ (hoặc tới khi key hết hạn) và không có refresh token. Vì vậy server phải lưu key ở dạng mã hóa, tự xin token mới mỗi 24 giờ, và xoay key bằng tay, muộn nhất mỗi năm một lần.
- **Phạm vi sử dụng:** chỉ kéo (pull), chỉ cho dữ liệu của chính mình. Garmin ghi rõ API này "không dành cho ứng dụng thương mại phục vụ nhiều người dùng".
- **Endpoint trong OpenAPI:**
  - `/hrv-service/hrv/daily/{fromDate}/{toDate}`
  - `/sleep-service/sleep/dailySleep`
  - `/wellness-service/wellness/dailyHeartRate`
  - `/download-service/files/activity/{activityId}`
  - `/weight-service/weight/range/{startDate}/{endDate}`
  - `/wellness-service/wellness/bodyBattery/reports/daily`
  - `/usersummary-service/stats/stress/daily/{startDate}/{endDate}`
  - `/biometric-service/heartRateZones/v2`
  - `/nutrition-service/food/logs/{date}`
- **Chưa kiểm chứng:**
  - Garmin có cắt các trường FIT độc quyền (VO2 max ước tính, recovery time, performance condition) khỏi file giao qua Personal API hay không. Runalyze báo việc cắt này xảy ra với file giao cho bên thứ ba [74].
  - Điều khoản phải chấp nhận khi tạo key, kể cả phần về AI, không đọc được nếu không đăng nhập.
  - Open Wearables hiểu thỏa thuận mới là cấm huấn luyện mô hình trên dữ liệu Garmin, nhưng vẫn cho chạy mô hình có sẵn trên dữ liệu của một người để trả lời chính người đó, nếu có đồng ý. Đây là cách hiểu của họ, không phải tư vấn pháp lý [75].
- **Các tầng khác** [70][73]:
  - Starter (doanh nghiệp): theo DC Rainmaker miễn phí tới khoảng 1.000 người dùng. Chỉ push qua webhook, không có lịch sử, nhưng có Training API và Courses API để đẩy bài tập có cấu trúc xuống đồng hồ.
  - Enterprise: phí đầu vào khoảng 1.000 USD, được trừ vào phí tính theo người dùng hoạt động hằng tháng, bắt đầu thu từ 1/4/2027.
  - Chưa kiểm chứng: dev cá nhân có được duyệt vào Starter không, và Training API có hỗ trợ bước tập tạ không.

**Các hãng khác (10/2026):**

- **Polar AccessLink v3:** mọi người dùng Polar Flow đều tự đăng ký client được, hiện miễn phí. Cho HR liên tục 5 phút một lần, Nightly Recharge (`heart_rate_variability_avg`, `beat_to_beat_avg`), giấc ngủ, và bài tập dạng FIT/TCX/GPX [76].
- **Oura:** personal access token bị bỏ từ 12/2025; phải dùng OAuth2 với API v2 [77].
- **WHOOP:** OAuth 2.0, webhook, cần được duyệt app. Theo DC Rainmaker, WHOOP không còn thu phí API [78][73].
- **Withings:** Public API mở cho cá nhân. Tuy nhiên tài khoản tạo từ 13/10/2026 trở đi cần Withings+ (99,50 USD/năm ở Mỹ) mới tự động đồng bộ sang bên thứ ba, kể cả Apple Health [79][80].
- **COROS:** MCP server chính thức (mcp.coros.com) miễn phí cho người dùng. Repo coroslab/COROS-MCP không có giấy phép và không chứa code server, chỉ hợp dùng cá nhân với AI client [81].
- **Fitbit:** hỗ trợ Web API cũ đã kết thúc 30/9/2026 và endpoint sẽ tắt ngày 2/11/2026. Phải chuyển sang Google Health API (đăng nhập Google OAuth). Không làm việc mới trên Fitbit Web API [82].
- **Huawei Health Service Kit** [83]:
  - Dev cá nhân phải có app đã phát hành trên AppGallery, và chỉ được dữ liệu mức cơ bản: bước, calo, quãng đường, độ cao, cường độ, tóm tắt và chi tiết bài tập (gồm HR trong bài tập), vị trí GPS.
  - Mức nâng cao chỉ dành cho doanh nghiệp, gồm chiều cao, cân nặng/% mỡ, HR cả ngày (gồm HR nghỉ và HRV), stress, giấc ngủ, SpO2, nhiệt độ, ECG, VO2 max, huyết áp.
  - Doanh nghiệp ngoài EU, Nhật và Trung Quốc cần vốn góp tối thiểu 500.000 CNY cho mức cơ bản hoặc 5 triệu CNY cho mức nâng cao, và phải thành lập tối thiểu 1 năm.
- **Xiaomi:** không có API công khai. Dự án HealthMi (Apache-2.0) ánh xạ đám mây Xiaomi (`hlth.io.mi.com`) sang HealthKit, lấy được cả giai đoạn ngủ và HRV khi ngủ. Nhưng nó dựa trên API riêng không chính thức, passToken ngắn hạn (lỗi mã 70016) và có rủi ro vi phạm điều khoản [84]. Chỉ hợp để thử nghiệm cá nhân có chủ đích, không làm nền cho tính năng.

**Strava: không dùng cho AI coach.** Chính sách API 2026 hiệu lực từ 1/6/2026, và vẫn là bản hiện hành ngày 27/10/2026 [85].

- **Cấm dùng cho AI (mục 5.3).** Cấm dùng tài liệu API hoặc dữ liệu Strava, "trực tiếp hoặc gián tiếp", cho việc phát triển, huấn luyện, đánh giá hay vận hành bất kỳ AI Application nào. Chính sách nêu đích danh grounding, tạo embedding, RAG và "ingestion into a context window or working memory". Lệnh cấm áp cả cho dữ liệu dẫn xuất, gộp hay đã ẩn danh.
- **Các hạn chế khác:**
  - 5.4: cấm phân tích gộp và ghép với dữ liệu khác.
  - 5.5: cấm lưu vào "Persistent Index" (vector store, chỉ mục tìm kiếm).
  - 6.2: chỉ được cache tối đa 7 ngày.
  - 6.3: phải phản ánh việc xóa trong vòng 48 giờ.
  - 2.3: chỉ hiển thị dữ liệu cho chính người dùng đó.
  - 5.16: cấm tự dựng MCP server hay agent trên dữ liệu Strava.
- **Ngoại lệ duy nhất (mục 3.5):** Strava MCP chính chủ, cho người có gói Strava dùng cá nhân với dữ liệu của chính mình. Ngoại lệ này không mở đường cho tích hợp riêng của app.
- **Điều kiện truy cập** [86][87]:
  - Phải có gói Strava mới tạo được app.
  - App mới ở Single Player Mode (1 vận động viên), tự nâng lên 10 trên dashboard được; vượt 10 cần Strava duyệt.
  - Tầng Standard có mức 10 và 9.999 người dùng; từ 10.000 người là tầng Extended.
  - Giới hạn mặc định: tổng 200 request/15 phút và 2.000 request/ngày; endpoint không phải upload là 100/15 phút và 1.000/ngày.
  - Ở mức 10 vận động viên: tổng tăng lên 400/15 phút và 4.000/ngày; đọc là 200/15 phút và 2.000/ngày.
- **Hệ quả:** không có tính năng nào gửi dữ liệu nguồn Strava cho Claude. Workout lấy từ HealthKit, Garmin hoặc Polar. Nếu sau này dùng Open Wearables, phải tắt connector Strava của nó.

### 3.8 Aggregator thương mại và Open Wearables

Giá aggregator tính đến 27/10/2026:

- Terra Quick Start: từ 499 USD/tháng (100 nghìn credit). Apple Health chỉ lấy được qua Terra Mobile SDK [88].
- Junction (tên cũ Vital) Launch: 300 USD/tháng cho 1–500 người dùng. Kết nối HealthKit "dựa trên SDK" [89].
- ROOK Core: 399 USD/tháng (750 người dùng). Có "Extraction App" trên App Store cho một số gói [90].
- Sahha Starter: 299 USD/tháng nếu trả theo năm, 399 USD nếu trả theo tháng; 1.000 người dùng; dùng thử 30 ngày [91].
- Spike: từ 450 USD/tháng [92].
- Thryve Start Up: từ 499 EUR/tháng; 500 người dùng; dùng thử 14 ngày [93].

Không gói nào hợp với giai đoạn chỉ có một người dùng.

**Open Wearables** (the-momentum, MIT) là phương án tự host miễn phí [94].

- **Dự án sống tốt.** Bản 0.10.0 ra ngày 16/10/2026. Repo có khoảng 2.700 sao, 63 người đóng góp, 127–154 commit mỗi tháng trong tháng 9 và 10/2026.
- **Nhưng vẫn là pre-1.0.** README ghi "APIs may change before version 1.0". Cả bản 0.9.0 lẫn 0.10.0 đều có breaking change: tách provider Google làm hai, đổi tên `energy` thành `active_energy`, ẩn giai đoạn ngủ nếu không truyền `?include=stages`, và trả calo là null thay vì 0.
- **Nặng để vận hành.** Docker Compose chạy 8 service: postgres:18, app, celery-worker, celery-beat, flower, redis:8, svix-server và frontend (FastAPI + SvelteKit). Telemetry ẩn danh bật sẵn, tắt bằng `TELEMETRY_ENABLED=false`. "Connect App", bản dùng không cần app riêng, là sản phẩm trả phí.
- **SDK iOS** (Swift, MIT, tag 0.16.0, iOS 14+) [95]:
  - Có sẵn HKObserverQuery, `enableBackgroundDelivery(.immediate)`, BGTaskScheduler, HKAnchoredObjectQuery và outbox lưu bền.
  - Đọc được RMSSD (khi Swift ≥ 6.4 và iOS 27), giai đoạn ngủ và 39 loại dữ liệu dinh dưỡng.
  - Thiếu route: workout được gửi với `"route": NSNull()`.
- **Endpoint đồng bộ.** SDK gửi dữ liệu tới `{host}/api/v1/sdk/users/{userId}/sync` theo schema SyncRequest (khoảng 300 dòng Pydantic). Vì vậy có thể trỏ SDK vào một endpoint Go tương thích [96].

Khuyến nghị:

- Chưa tự host Open Wearables lúc này.
- Dùng schema SyncRequest làm khuôn cho `/ingest`, để sau này chuyển sang Open Wearables cho rẻ.
- Có thể vendor SDK Swift ở một tag cố định, hoặc chép riêng phần observer, anchor, outbox rồi thêm phần upload route.
- Xem xét lại khi Open Wearables lên 1.0, hoặc khi cần dữ liệu đám mây từ nhiều hãng thiết bị.

### 3.9 Độ tin cậy cảm biến: quy tắc cho lớp dữ liệu

Phần này chỉ nêu những quy tắc mà lớp dữ liệu cần mã hóa. Thuật toán readiness nằm ở phần tim mạch và phục hồi.

- **Tổng quan hệ thống Fuller 2020** (158 công bố, 9 hãng, tài liệu tới 5/2019) [97]. Trong phòng thí nghiệm, Fitbit, Apple Watch và Samsung đếm bước chính xác. HR biến thiên nhiều hơn: Apple Watch và Garmin chính xác nhất, Fitbit có xu hướng đo thấp. Không hãng nào đo năng lượng tiêu hao chính xác. Lưu ý: độ chính xác của bước và HR ở đây là trong điều kiện phòng thí nghiệm.
- **Tập kháng lực, Yun 2026** (n=70, so với ECG và nhiệt lượng gián tiếp) [98]:
  - Apple Watch S8 đo HR trung bình với sai số tuyệt đối 1,81 nhịp/phút (ICC 0,969).
  - Ngay sau mỗi hiệp, Samsung đo thấp 25,6 nhịp/phút và Fitbit đo thấp 19,6 nhịp/phút.
  - ICC của năng lượng tiêu hao chỉ đạt 0,021–0,033 trên mọi thiết bị.
- **HRV, Hernando 2018** (n=20, so với Polar H7) [99]:
  - Chuỗi RR của Apple Watch có độ tin cậy và độ đồng thuận > 0,9.
  - Trung bình mỗi lần đo có 5 khoảng trống, mỗi khoảng khoảng 6,5 giây.
  - Chỉ số miền thời gian (SDNN, RMSSD) không bị ảnh hưởng đáng kể; công suất LF và HF thì giảm.
  - Hiệu đính: bài báo nói cả LF lẫn HF đều giảm, không nói gì về tỷ số LF/HF.
- **HRV ban đêm, Dial 2025** (536 đêm, so với ECG), CCC/MAPE [100]: Oura Gen 4 0,99/5,96%; WHOOP 0,94/8,17%; Garmin Fenix 6 0,87/10,52%; Polar Grit X Pro 0,82/16,32%.
- **VO2 max, Lambe 2025** (n=30, so với đo khí trực tiếp trên máy chạy) [101]: Apple Watch đo thấp trung bình 6,07 mL/kg/phút (95% CI 3,77–8,38); giới hạn đồng thuận từ −6,11 đến 18,26; MAPE 13,31%.
- **Giấc ngủ:**
  - Chinoy 2021: độ đặc hiệu theo epoch chỉ 0,18–0,54, và giai đoạn ngủ không nhất quán [102].
  - Mi Band 5 (Concheiro-Moscoso 2023, n=45): accuracy 78%, specificity 35%, Cohen κ 0,22 [103].
- **Cân thông minh, Frija-Masson 2021** [104]: sai số cân nặng trung vị 0–0,3 kg; sai số khối mỡ trung vị −2,2 đến −4,4 kg.

**Quy tắc mã hóa vào lớp dữ liệu:**

- HR và bước chân từ Apple Watch hay Garmin: độ tin cậy cao.
- Năng lượng hoạt động do đồng hồ báo: chỉ là tín hiệu tương đối. Không cộng 1:1 vào mục tiêu ăn uống; nhu cầu năng lượng được hiệu chỉnh theo xu hướng cân nặng.
- VO2 max và giai đoạn ngủ: chỉ hiển thị như xu hướng, có nhãn "ước tính".
- HRV: giữ baseline riêng cho từng thiết bị.
- % mỡ đo bằng BIA: chỉ để hiển thị.

## 4. Lộ trình theo giai đoạn và lớp ingest

### 4.1 Các giai đoạn

**Bước 0: kiểm kê (1–2 giờ, trước khi viết code).**

- Liệt kê các thiết bị đang đeo.
- Xuất dữ liệu Apple Health một lần.
- Chạy capability profiler (mục 4.4) để biết nguồn nào thật sự có HR dày, HRV, giai đoạn ngủ và route.

Chọn đường dữ liệu dựa trên kết quả này.

**Phase 0: ngày 1–3, chưa cần Xcode.**

- Dựng endpoint HTTPS `POST /ingest` trên VPS (Go, hoặc Hono + Drizzle), bảo vệ bằng Bearer token ngẫu nhiên dài. Dùng một bảng lưu payload thô và một bảng mẫu đã chuẩn hóa có khóa duy nhất (mục 4.2).
- Dùng thử HAE Premium 7 ngày, rồi mua gói năm 199.000đ. Cấu hình hai automation như mục 3.2 và thêm widget.
- Import lịch sử bằng importer Go streaming (mục 3.4).
- Nếu có Garmin: thêm job Go kéo dữ liệu từ Personal API, xin token mới mỗi 24 giờ.
- Làm song song: dọn ổ đĩa và cài Xcode 27.1 (mục 9).

**Phase 1: tuần 1–4.**

- PWA Next.js, giao diện tiếng Việt, chỉ đọc database riêng. Mỗi chỉ số hiển thị độ tươi của dữ liệu.
- Phân tích vùng HR sau buổi tập từ `heartRateData` của HAE, nhưng chỉ khi chuỗi HR đủ dày (mục 4.5).
- "Chế độ buổi tập": màn hình luôn sáng, đồng hồ nghỉ, cue âm thanh, push dự phòng (mục 5.4). Nhắc lịch bằng push từ server.
- Strava đứng ngoài pipeline AI.
- Tùy chọn 0đ: một Shortcut gửi giấc ngủ, HR nghỉ và HRV hằng ngày về cùng endpoint.

**Hai cổng quyết định, trong tuần 1–2, trước khi chốt v1:**

1. **Bài thử 30 phút trên iPhone thật cho PWA** (mục 8.3). Nếu trượt ngưỡng, hoặc nếu bạn cần ghi chạy bộ ngoài trời có GPS ngay trong app, thì đưa app native vào v1 thay vì chờ tới Phase 2.
2. **Một buổi tối thử background delivery với Personal Team miễn phí** (mục 8.4). Nếu `enableBackgroundDelivery` báo lỗi entitlement thì tài khoản 0đ không có đồng bộ nền. Khi đó có hai lựa chọn: chấp nhận chỉ đồng bộ khi mở app, hoặc trả 99 USD/năm.

**Phase 2: tháng 2–3 (sớm hơn nếu cổng 1 trượt).** Làm một app SwiftUI mỏng, tối thiểu iOS 26, Swift 6.4, phần RMSSD đặt sau `#available(iOS 27)`. Phạm vi:

- Đồng bộ anchored kết hợp background delivery (mục 4.6).
- HKWorkoutSession trên iPhone với dây đo BLE (hoặc Powerbeats Pro 2, hoặc AirPods Pro 3 qua HealthKit), kèm Live Activity hiển thị checklist trên màn hình khóa.
- Báo hết giờ nghỉ bằng AlarmKit, hoặc bằng thông báo cục bộ có giọng tiếng Việt.
- WorkoutKit, nếu có Apple Watch.
- Chụp ảnh cơ thể với Vision 3D: chạy trên máy từ ảnh tĩnh, trả về 17 khớp theo mét. Chiều cao đo được chỉ khi dùng camera LiDAR [181]. Chi tiết ở phần ảnh cơ thể.

PWA giữ toàn bộ phần còn lại.

**Phase 3: chỉ khi có người dùng khác.**

- Thêm màn hình xin đồng ý trước khi chia sẻ dữ liệu sức khỏe với AI bên thứ ba (App Review 5.1.2(i)).
- Không lưu dữ liệu sức khỏe lên iCloud (App Review 5.1.3(ii)) [108].
- Phát hành qua TestFlight (99 USD/năm).
- Cân nhắc tự host Open Wearables để có OAuth đa hãng; chuyển Garmin sang tầng Starter.
- Chỉ xét aggregator trả phí khi đã có doanh thu.

### 4.2 Ingest idempotent và khóa chống trùng

Tài liệu nguồn đưa ra bốn biến thể khóa chống trùng. Hợp nhất lại như sau:

- **Bản ghi có UUID HealthKit** (do app native gửi lên; HealthKit gán UUID cho mọi HKObject [105]):
  - Khóa duy nhất là `(user_id, hk_uuid)`.
  - Xóa mềm theo `deletedObjects` mà anchored query trả về.
- **Bản ghi không có UUID** (HAE ở chế độ Summarize, Phím tắt):
  - Khóa tổ hợp là `(user_id, metric, start_utc, end_utc, source)`.
  - Nếu nguồn gửi lại cùng khoảng thời gian với giá trị đã tính lại, thêm `value` vào khóa, hoặc dùng `sha256(metric, start, end, value, source)`.

Quy trình [31][34][21]:

1. Lưu mọi request thô kèm header `automation-id` và `session-id`. Mỗi dòng giới hạn khoảng 1 MB; lô HAE lớn hơn thì đẩy sang object storage như R2.
2. Chuẩn hóa thành dòng `(metric, start_utc, end_utc, value, unit, source, tz_offset)`.
3. Ghi bằng `INSERT ... ON CONFLICT (...) DO UPDATE`, nhờ vậy gửi lại bao nhiêu lần cũng không gây hại.
4. Lấy dữ liệu tăng dần:
   - HAE: dùng "Since Last Sync", định kỳ gửi lại "Previous 7 Days".
   - Phím tắt: gọi `GET /cursor` để lấy số giờ kể từ mẫu cuối của từng loại, rồi lọc bằng "Start Date is in the last N hours".
5. Parse ngày của HAE theo dạng `yyyy-MM-dd HH:mm:ss Z`. Với dữ liệu Phím tắt, parse số và ngày theo locale vi_VN (dấu phẩy thập phân).
6. Nếu chạy trên Cloudflare Workers thì thân request tối đa 100 MB. Khi đó gom dữ liệu theo giờ hoặc theo ngày, gửi route riêng, hoặc chuyển ingest sang VPS [106].

### 4.3 Độ tươi dữ liệu trước khi gọi LLM

- Mỗi chỉ số giữ hai mốc `last_sample_end` và `last_received_at`. Mỗi prompt kèm `age_hours` của từng chỉ số.
- Nếu HR, HRV hoặc giấc ngủ qua đêm cũ hơn 36 giờ:
  - đánh dấu readiness là "unknown";
  - nhắc người dùng mở app cầu nối hoặc app native để đồng bộ.
- Không bao giờ suy ra "đã hồi phục tốt" từ dữ liệu thiếu.
- UI hiện "cập nhật X giờ trước".
- Ngưỡng 36 giờ là heuristic thiết kế, dựa trên độ trễ đã ghi nhận, từ hằng giờ đến hằng ngày [22][20].
- Chỉ gửi cho LLM bản tóm tắt gộp theo ngày hoặc tuần, có chú thích độ tươi; không gửi chuỗi mẫu thô. Cách này rẻ hơn, giảm rủi ro riêng tư và làm văn bản xin đồng ý đơn giản hơn.

### 4.4 Capability profiler và cờ tính năng

Đầu vào là `export.xml` (đọc streaming) hoặc 14 ngày JSON của HAE với Summarize tắt. Gom mọi Record theo `(type, sourceName, device)`, rồi bật các cờ theo bảng dưới [41][42][9]:

| Cờ | Điều kiện bật |
|---|---|
| `hr_dense` | Trung vị Δt giữa hai mẫu HR trong ngày ≤ 300 s, và độ phủ ≥ 0,6 (tỷ lệ ô 5 phút có ít nhất một mẫu). Tính riêng cho khung 08:00–22:00 và cửa sổ ngủ |
| `hrv_nightly` | ≥ 70% số đêm có ít nhất một mẫu HRV (SDNN, hoặc RMSSD trên iOS 27) |
| `sleep_stages` | Có giá trị AsleepCore, AsleepDeep hoặc AsleepREM |
| `workout_hr_series` | Trung vị Δt của các mẫu HR cùng nguồn trong khoảng [start, end] của workout ≤ 10 s |
| `routes` | ≥ 80% workout ngoài trời có WorkoutRoute |
| `auto_weighins` | ≥ 4 lần cân mỗi tuần từ nguồn là cân thông minh |

Profiler chạy lại hằng tuần. UI và thuật toán chỉ đọc cờ, không đọc tên hãng. Các ngưỡng trên là lựa chọn thiết kế, chưa được kiểm định.

### 4.5 Quy tắc riêng cho từng loại chỉ số

**Chống đếm đôi chỉ số cộng dồn.** Áp dụng cho bước chân, quãng đường (m) và năng lượng hoạt động (kcal) khi iPhone, Watch và vòng bên thứ ba cùng ghi dữ liệu.

- Gom mẫu theo giờ địa phương h. Trong mỗi giờ, cộng riêng theo từng nguồn s, rồi lấy giá trị lớn nhất giữa các nguồn. Tổng ngày là tổng của các giờ:
  `daily_total = Σ_h max_s Σ_{i ∈ (h, s)} value_i`
- Không bao giờ cộng HR giữa các nguồn.
- Đây là heuristic. Người dùng thực tế cho biết kết quả gần với thứ tự ưu tiên nguồn của app Sức khỏe, nhưng có thể đếm thiếu khi một lần đi bộ bị chia giữa hai thiết bị.
- Nếu có app native, nên tính tổng ngày bằng statistics query ngay trên máy và chỉ gửi tổng lên server [34].

**HRV.** [8][9][99][100]

- Lưu `hrv_ms` kèm `method ∈ {SDNN, RMSSD}`, `source` và `context ∈ {overnight, morning, workout, unknown}`.
- Baseline và thống kê trượt tính riêng cho từng bộ (method, source, context).
- Không quy đổi SDNN sang RMSSD, và không gộp hai loại vào cùng một baseline. Chỉ dùng chỉ số miền thời gian.
- Lịch sử của Apple là SDNN. RMSSD của HealthKit chỉ có từ iOS 27 nên chưa có lịch sử.
- Khi đổi nguồn chính, đặt baseline sang trạng thái "đang hiệu chỉnh" cho tới khi có đủ khoảng 14 đêm hợp lệ (ngưỡng heuristic).

**Vùng HR cho mỗi workout.** [41][42]

- Chỉ tính time-in-zone khi trung vị Δt của các mẫu HR cùng nguồn ≤ 10 s, và các khoảng trống dài hơn 30 s chiếm dưới 10% thời lượng buổi tập.
- Nếu chỉ có HR tóm tắt (Garmin qua Apple Health chỉ có HR cao/thấp, Polar có HR trung bình): chỉ hiển thị HR trung bình và tối đa, và tính tải tập = thời lượng × session-RPE.
- Với thiết bị không phải của Apple, ưu tiên file FIT từ Garmin Personal API hoặc Polar AccessLink hơn dữ liệu đi qua Apple Health.

**Cân nặng.** [57][104]

- Nhận `bodyMass` từ Xiaomi Home, Garmin Connect, Huawei Health, Withings, hoặc người dùng nhập tay.
- Mỗi ngày địa phương chỉ giữ lần cân đầu tiên; bỏ các lần cân cách nhau dưới 2 phút.
- Loại giá trị lệch quá 2 kg so với trung vị 7 ngày.
- Chỉ cập nhật TDEE thích ứng khi có ít nhất 4 lần cân trong 7 ngày gần nhất.
- `bodyFatPercentage` chỉ hiển thị dưới dạng trung vị 7 ngày, không đưa vào công thức năng lượng hay công thức đạm.

### 4.6 Vòng đồng bộ native (Phase 2)

Vòng này chạy cho từng loại mẫu: HR, HR nghỉ, SDNN, RMSSD (iOS 27), giấc ngủ, workout, năng lượng hoạt động, quãng đường, cân nặng [24][105][95][107].

1. **Đăng ký lúc khởi động app**, trong `init` của SwiftUI App hoặc trong `didFinishLaunching` qua `UIApplicationDelegateAdaptor`:
   - chạy HKObserverQuery;
   - gọi `enableBackgroundDelivery(for:frequency:)` với `.immediate` (riêng stepCount dùng `.hourly`);
   - ghi log cặp `(success, error)`.
2. **Trong handler của observer:** mở một background task của UIApplication, rồi chạy HKAnchoredObjectQuery từ anchor đã lưu, giới hạn 500–2.000 mẫu, với vị từ bắt đầu từ `max(backfillStart, earliestAuthorizedSampleDate)`.
   - Lý do: chế độ "limited access" của iOS 27 chỉ cho đọc lịch sử sau một ngày do người dùng chọn.
   - Thông tin này hiện chỉ có một nguồn là changelog của kingstinct, chưa đối chiếu được với trang của Apple.
3. **Ánh xạ dữ liệu:**
   - mỗi mẫu thành `{hk_uuid, type, start, end, value, unit, source, device, metadata}`;
   - mỗi phần tử `deletedObjects` thành `{hk_uuid, deleted: true}`;
   - với mỗi HKWorkout, chạy thêm HKWorkoutRouteQuery để đính kèm route.
4. **Gửi lên server:** `POST /ingest` với header `Idempotency-Key` bằng hash của lô.
5. **Lưu anchor mới chỉ sau khi nhận 2xx.**
6. **Lặp lại** nếu lô đầy.
7. **Luôn gọi completion handler của observer.** Bỏ lỡ ba lần thì HealthKit dừng gửi.
8. **Bắt kịp khi vào foreground:** mỗi lần app vào foreground, chạy lại toàn bộ vòng để bắt kịp phần dữ liệu bị lỡ khi máy khóa hoặc sau lần ký lại 7 ngày.

Nên viết vòng này hoàn toàn bằng Swift. Nếu dùng runtime JS hoặc Dart, việc khởi động engine trong nền là điểm yếu:

- kingstinct phải gọi completion handler ngay, rồi để Hermes khởi động trong khoảng 30 giây;
- plugin Flutter có báo cáo FlutterEngine chạy nền bị watchdog giết khi tải nặng [107][162].

## 5. Khả năng của web app trên iOS 26/27

Nguồn chính: MDN browser-compat-data 8.1.7 (22/10/2026) [109], caniuse (bản 22/10/2026) [110], các bài phát hành của WebKit và tài liệu của Apple. Hai bộ dữ liệu đôi khi lệch phiên bản; chỗ nào lệch đều được ghi rõ. Mục nào đã hiệu đính so với tài liệu gốc cũng được đánh dấu.

### 5.1 Những gì có

| Tính năng | Có từ iOS/Safari | Chỉ trong HSWA | Ghi chú cho app PT |
|---|---|---|---|
| Web Push | 16.4 | Có; ngoài HSWA không có `Notification` | Nhắc tập, nhắc ăn do server gửi; không cần tham gia Apple Developer Program [111][120] |
| Declarative Web Push (`window.pushManager`) | 18.4 | Có | Không cần service worker; payload JSON tự hiện thông báo và đặt badge [112][113] |
| Badging (`setAppBadge`, `clearAppBadge`) | 16.4 | Có | Đặt được khi app đang ở foreground hoặc khi xử lý push. Hiệu đính: không chỉ lúc nhận push |
| Screen Wake Lock | 16.4 trong tab; trong HSWA từ 18.4 (sửa lỗi 108573133) | – | Giữ màn hình sáng trong buổi tập [113][138] |
| Camera qua `getUserMedia` | Safari 11; trong HSWA từ 13.4 | – | Kiểm tra động tác trực tiếp; xem lỗi hỏi lại quyền ở mục 5.3 |
| `<input type="file" accept="image/*" capture>` | iOS 10 | – | Chụp ảnh cơ thể bằng giao diện camera của hệ thống |
| `requestVideoFrameCallback` | 15.4 | – | Vòng xử lý từng khung hình |
| WebCodecs | Video (VideoEncoder/Decoder, VideoFrame): 16.4; AudioEncoder/Decoder: 26.0 | – | Hiệu đính: tài liệu gốc ghi "audio + video từ 26.0" là sai [114] |
| OffscreenCanvas | 2D: 16.4 theo MDN và WebKit (caniuse ghi 16.2, hỗ trợ một phần); WebGL: 17.0 | – | |
| MediaStreamTrackProcessor | 18 | – | |
| ImageCapture | Đang tranh cãi: MDN ghi 18.4 (constructor, `takePhoto`); caniuse ghi chưa hỗ trợ tới 27.2; WebKit 26.0 thêm `grabFrame` | – | Phải feature-detect trước khi dùng [114] |
| WebGPU | 26.0 | – | WebKit cho biết Transformers.js và ONNX Runtime "chạy rất tốt" [114] |
| WebAssembly | SIMD: 16.4. Threads: 14.5 (caniuse) hoặc 15.2 (MDN). SharedArrayBuffer với COOP+COEP: 15.2. GC: 18.2. Exception handling: 15.2. JSPI: 27.0. Không có relaxed-SIMD và memory64 | – | Không hỗ trợ COEP `credentialless`, nên muốn cross-origin isolation thì mọi tài nguyên con phải có `require-corp` hoặc CORP [117] |
| IndexedDB 2.0 | 10.3 | – | |
| OPFS (`getDirectory`, SyncAccessHandle) | 15.2; FileSystemWritableFileStream từ 26.0 | – | |
| StorageManager | `persist()`: 15.2; `estimate()`: 17.0 | – | |
| Web Share | 12.2 (chia sẻ file từ 14) | – | Chia sẻ ảnh tiến độ |
| Service Worker | 11.3; static routing API từ 27.0 | – | [117] |
| Navigation API | 26.2 | – | [115] |
| View Transitions | 18.0 (cross-document từ 18.2) | – | |
| `DeviceMotionEvent.requestPermission` | iOS 13 theo WebKit và Apple; MDN ghi 14.5 | – | Hiệu đính phiên bản [118]. Dùng thay cho Generic Sensor |
| `speechSynthesis` | 7 | – | Có giọng Apple "Linh" vi-VN, chất lượng thấp hoặc bình thường [129] |
| MediaRecorder | 14.0 (MDN) hoặc 14.5 (caniuse) | – | Ghi âm để nhận dạng giọng nói phía server |
| WebTransport | 26.4 | – | [116] |
| Media query `display-mode` | 12.2 | – | Phát hiện app đang chạy standalone |
| Rung nhẹ qua `<input type="checkbox" switch>` | 18.0 | – | Cách duy nhất có phản hồi rung trên web, và chỉ khi người dùng chạm thật [119][139] |

Ước lượng tư thế ngay trên máy là khả thi:

- Benchmark của nhóm TF.js trên Safari WebGL, iPhone 12: MoveNet SinglePose Lightning 51 FPS, Thunder 43 FPS, BlazePose lite 34 FPS [135].
- Lựa chọn đang được bảo trì là @mediapipe/tasks-vision 1.1.1 (Apache-2.0, phát hành 14/10/2026), dùng file `pose_landmarker_lite.task` nặng 5,8 MB [136][207].
- Model card BlazePose GHUM 3D theo giấy phép Apache-2.0.
- Chi tiết ở phần ảnh cơ thể.

### 5.2 Những gì không có

| Thiếu | Hệ quả | Cách xử lý |
|---|---|---|
| Background Sync, Periodic Background Sync, Background Fetch [109][125] | Không có việc nào chạy nền | Đẩy outbox khi mở app, khi có sự kiện `online`, khi `visibilitychange` chuyển sang visible |
| Notification Triggers (hẹn thông báo cục bộ) | Không tự báo hết giờ nghỉ khi máy khóa | Server gửi push đúng giờ, hoặc dùng app native |
| Push ẩn (silent) | Safari thu hồi quyền push nếu push không hiện thông báo [120] | Push nào cũng phải hiện thông báo. Nói "không chạy nền" là hơi quá: service worker vẫn được đánh thức ngắn khi có push |
| GPS nền | Theo đặc tả W3C Geolocation (bản CR 26/3/2026), cập nhật vị trí chỉ gửi cho tài liệu đang hiển thị. Wake Lock bị nhả khi trang chuyển sang hidden [123][124] | Ghi chạy bộ bằng app Fitness của iPhone hoặc bằng đồng hồ rồi import, hoặc dùng app native |
| Web Bluetooth | WebKit "oppose" [15] | Không đọc được dây đo HR BLE trong PWA |
| Vibration API | WebKit "oppose" [122] | Dùng âm thanh, giọng nói, push; rung chỉ qua checkbox switch khi người dùng chạm |
| SpeechRecognition trong HSWA | Có `webkitSpeechRecognition` từ 14.5 (cần bật Siri/Dictation), nhưng không có trong SafariViewController và HSWA. Bug 225298 đang ở trạng thái RESOLVED LATER [121] | Dùng nút micro trên bàn phím iOS (đọc chính tả tiếng Việt, kể cả on-device trên iOS 27 [130]), rồi để LLM phân tích nội dung |
| BarcodeDetector | Chỉ có khi bật cờ "Shape Detection API" (Safari 17+) | Polyfill barcode-detector + zxing-wasm (MIT) [140] |
| `BeforeInstallPromptEvent`, `getInstalledRelatedApps` | Không có nút cài app | Màn hình hướng dẫn "Chia sẻ > Thêm vào MH chính" |
| Manifest `shortcuts` (chỉ có trên Safari macOS 17.4+), `share_target`, `orientation`; `ScreenOrientation.lock()` | Không dùng được trên iPhone | – |
| Generic Sensor API (Accelerometer, Gyroscope) | – | Dùng DeviceMotionEvent |
| `showSaveFilePicker` | – | Dùng Web Share hoặc tải file xuống |
| Fullscreen API | Chỉ có trên iPad, không có trên iPhone | – |

### 5.3 Cài đặt, lưu trữ, đăng nhập, camera, giọng nói

- **Cài đặt.** Từ iOS 26, website nào được thêm vào Màn hình chính cũng mặc định mở như web app; người dùng có thể tắt "Open as Web App". Không còn điều kiện nào để được "cài", và manifest chỉ còn dùng cho tên và icon [114].
  - Ghi chú cũ rằng Web Push cần manifest có `display` khác giá trị mặc định vì thế chỉ còn đúng một phần. Chưa ai kiểm chứng `Notification` có xuất hiện trong một HSWA không có manifest hay không.
  - Cách an toàn: vẫn khai báo manifest với `display: "standalone"`, thử trên máy thật, và chỉ hiện giao diện push/badge khi `matchMedia('(display-mode: standalone)')` trả về đúng.
- **Hạn mức lưu trữ** [126]:
  - Mỗi origin được dùng tới 60% dung lượng đĩa; tổng mọi origin tới 80%. HSWA có cùng hạn mức như trong trình duyệt.
  - Vượt hạn mức thì ném QuotaExceededError.
  - Khi vượt tổng hạn mức hoặc khi máy thiếu chỗ, origin bị xóa theo LRU.
  - `persist()` được cấp theo heuristic; một trong các yếu tố là trang có được mở như HSWA hay không.
- **ITP và phiên đăng nhập.** Tên miền chính của HSWA được miễn quy tắc của ITP xóa dữ liệu script sau 7 ngày. Dữ liệu website của HSWA tách khỏi Safari, nên người dùng phải đăng nhập lại trong app đã cài; nên dùng passkey hoặc magic link [127].
- **IndexedDB.** Các lỗi còn sót đã được sửa ở Safari 26.5 và 27.0 [241][117]. Người dùng PowerSync vẫn báo Safari hết bộ nhớ khi dùng wa-sqlite IndexedDB VFS, và bị timeout khóa OPFS khi kéo để làm mới [217].
- **Camera** [128]:
  - Bug 280394 ("Persist permissions for getUserMedia") vẫn ở trạng thái NEW, sửa lần cuối ngày 8/7/2026, chưa có kỹ sư WebKit nào phản hồi.
  - Cộng đồng báo HSWA hỏi lại quyền camera, có thể do hồi quy từ iOS 26.3.1, và hỏi lại khi khóa màn hình lúc stream đang mở. Đây là bằng chứng yếu: chỉ là báo cáo cộng đồng, Apple chưa xác nhận.
  - Hướng xử lý: chụp ảnh cơ thể bằng `<input capture>`, vì nó mở giao diện camera của hệ thống thay vì `getUserMedia` (giả định này cần thử trên máy). Với camera trực tiếp, dừng mọi track khi có `visibilitychange` hoặc `pagehide`.
- **Giọng nói.** `speechSynthesis` có giọng Apple "Linh" (vi-VN, nữ, cài sẵn, chất lượng thấp hoặc bình thường). Trong danh sách giọng, giọng tiếng Việt chất lượng cao chỉ có ở các trình duyệt khác [129]. Safari 27 đã sửa lỗi hàng đợi của `speechSynthesis.cancel()` [117].

### 5.4 Buổi tập trực tiếp: PWA chỉ dùng được khi màn hình luôn sáng

Từ iOS 26 đến 27.2, web app không có API nào để hẹn trước một cảnh báo trên máy. Khi màn hình khóa, cảnh báo hết giờ nghỉ chỉ có thể đến từ hai nguồn [125][131]:

1. Web Push do server gửi.
2. Âm thanh đã phát từ trước khi khóa máy. Phần tử `<audio>` vẫn phát nền từ iOS 15.4, còn Web Audio bị chặn vì được coi là âm thanh "Ambient".

Chưa có nguồn nào của WebKit nói thẳng rằng timer JS dừng khi khóa máy. Kết luận này dựa trên hai điều:

- Quy tắc chung của Apple: app ở nền "thường" bị treo, trừ khi khai báo background mode, mà web app thì không khai báo được [145].
- Bằng chứng thực hành: Liftosaur, một app tập tạ PWA mã nguồn mở, ghi rằng push báo hết giờ nghỉ "chỉ chạy trên app native", và nhóm phát triển phải bọc PWA bằng một app native mỏng [132].

Các điểm cần lưu ý khi làm chế độ tập trong PWA:

- **Declarative Web Push làm báo thức dự phòng.**
  - Payload: `{"web_push": 8030, "notification": {"title": ..., "body": ..., "navigate": "/today"}, "app_badge": "1"}` [112].
  - Push đi qua APNs theo kiểu best-effort và không có độ trễ công bố. Priority 10 nghĩa là "gửi ngay". Khi máy offline, APNs chỉ giữ thông báo mới nhất [133].
  - Thông báo hiện trên màn hình khóa và trên Apple Watch đã ghép đôi [111].
  - Ở phòng tập dưới tầng hầm sóng yếu, báo hết 90 giây nghỉ có thể đến muộn.
- **Wake Lock.**
  - OS có thể từ chối hoặc nhả bất cứ lúc nào, ví dụ khi pin yếu hoặc bật chế độ tiết kiệm pin.
  - Wake Lock bị nhả khi trang chuyển sang hidden, và trang không biết được khi OS từ chối ngầm [124].
  - Phải xin lại mỗi khi `visibilitychange` chuyển sang visible.
- **Pin (bằng chứng yếu).**
  - Apple công bố iPhone 17 phát video được tối đa 30 giờ. Từ đó suy ra mức tiêu hao sàn: `drain ≈ (100% / 30 h) × k ≈ 3,3%/giờ × k`, với k ≈ 1 khi tập trong nhà ở độ sáng vừa.
  - Một buổi 90 phút như vậy tốn khoảng 5% pin [134].
  - Chạy ngoài trời nắng (độ sáng cao, GPS, mạng di động) tốn hơn nhiều nhưng chưa đo.
  - Thay các con số này bằng số đo thật ở bài thử mục 8.3.
- **Giọng tiếng Việt khi khóa máy.**
  - Giả thuyết khả thi nhất: server dựng sẵn một track âm thanh gồm các câu nhắc chèn khoảng lặng đúng mốc thời gian (AAC mono 64 kbps, khoảng 29 MB/giờ). Track được phát bằng một `<audio>`, khởi động bằng một lần chạm trước khi khóa máy.
  - Cách này chỉ hợp với buổi tập có thời gian cố định (4x4, HIIT, EMOM), không hợp với thời gian nghỉ thay đổi liên tục của tập tạ.
  - Chưa kiểm chứng `speechSynthesis` có đọc được khi máy khóa hay không.

So sánh các cơ chế [123][25][146][151][70]:

| Cơ chế | PWA | App iPhone native | WorkoutKit trên Apple Watch | Garmin (đẩy bài tập) |
|---|---|---|---|---|
| Cảnh báo khi khóa máy | Chỉ có push dự phòng | Có (AlarmKit, thông báo cục bộ) | Có (rung) | Có |
| Giọng tiếng Việt khi khóa máy | Track dựng sẵn, chưa thử | Có (âm thanh thông báo tùy chỉnh) | Không có giọng do app cung cấp | Không |
| HR trực tiếp | Không | Có | Có | Có |
| GPS khi khóa máy | Không | Có | Có | Có |
| Rung | Không | Qua thông báo hoặc báo thức | Có | Có |

**Các lựa chọn native cho buổi tập:**

- **HKWorkoutSession trên iPhone (iOS 26)** [141][25][142][143][144][145]:
  - HKLiveWorkoutBuilder và `recoverActiveWorkoutSession` có từ iOS 26.0. Bản thân HKWorkoutSession có từ iOS 17, khi đó dùng cho mirroring.
  - Mọi loại hoạt động đều chạy được trên iPhone.
  - iPhone không có cảm biến HR, nên HealthKit lấy HR từ thiết bị hỗ trợ GATT heart-rate profile, như dây đeo ngực hay Powerbeats Pro 2.
  - AirPods Pro 3 cũng cung cấp HR cho app bên thứ ba trên iOS 26, nhưng chỉ qua HealthKit (app cần quyền đọc HR và quyền đọc/ghi workout), vì tai nghe không phát tín hiệu HR Bluetooth chuẩn.
  - Nếu chỉ có iPhone, app Fitness của Apple chạy được Outdoor Walk/Run, Hiking, Outdoor Push và Outdoor Cycle.
  - Apple khuyên dùng Live Activity và intent Siri trên màn hình khóa.
  - Lưu ý: bảng background mode của Apple vẫn ghi `workout-processing` chỉ dành cho watchOS, và WWDC25 không nói code của app iPhone tiếp tục chạy khi máy khóa. Vì vậy cảnh báo nên dựa vào cơ chế do hệ thống hẹn giờ.
- **AlarmKit (iOS 26.0)** [146]:
  - Báo thức đếm ngược hoặc theo lịch, xuyên qua chế độ im lặng và Focus.
  - Có Live Activity đếm ngược trên màn hình khóa, Dynamic Island và StandBy, đồng thời hiện trên Apple Watch.
  - Chỉ cần khai báo `NSAlarmKitUsageDescription` và người dùng đồng ý.
  - Chưa kiểm chứng tài khoản miễn phí có dùng được AlarmKit không, vì bảng capability không có dòng nào cho AlarmKit.
- **Thông báo cục bộ** [147][148]: hệ thống vẫn giao thông báo khi app không chạy. Âm thanh tùy chỉnh phải là aiff, wav hoặc caf và dài dưới 30 giây, nên một câu nhắc tiếng Việt dựng sẵn dùng làm âm báo được.
- **Live Activity** [149][153]: chạy tối đa 8 giờ, sau đó còn hiện trên màn hình khóa tối đa 4 giờ nữa; state tối đa 4 KB. Tài khoản miễn phí chỉ cập nhật được cục bộ, không có push.
- **CLBackgroundActivitySession (iOS 17+)** [150]: app chỉ có quyền vị trí "khi dùng app" vẫn nhận được vị trí ở nền, kèm chỉ báo hiển thị cho người dùng.
- **WorkoutKit (iOS 17+/watchOS 10+)** [151][152]:
  - Đồng bộ bài tập có cấu trúc (khởi động, các khối lặp work/recovery, thả lỏng) sang app Workout trên Apple Watch.
  - Có cảnh báo vùng HR, pace, cadence và công suất.
  - App Workout lưu kết quả thành HKWorkout, và đọc lại được kế hoạch gốc.
  - Cần Apple Watch đã ghép đôi.
  - Apple ghi Custom Workouts dùng được cho mọi loại hoạt động trừ Multisport và Open Water Swim. Chưa kiểm chứng `CustomWorkout.supportsActivity(.traditionalStrengthTraining)` có trả về true không, và cảnh báo HR có áp dụng cho tập tạ không (xem mục 8.4).
- **Garmin** [70][73]: muốn đẩy bài tập xuống đồng hồ thì cần tầng Starter với Training API. Tầng Personal chỉ kéo dữ liệu về được.

## 6. Tech stack

### 6.1 Companion native: bốn ứng viên

Không tránh được Swift. Hiện chưa có binding JS hay Dart nào được bảo trì cho phép chạy HKWorkoutSession cùng HKLiveWorkoutBuilder trên iPhone. Với kingstinct, issue #107 vẫn mở từ 16/9/2024 và changelog ghi đã "remove all HKWorkoutSession references" [157]. ClaudeForFoundationModels cũng chỉ có dạng gói Swift [12].

**Hiệu đính.** Tài liệu gốc từng viết ba điều sau, và cả ba đều sai:

- "WorkoutKit chỉ có binding cho Flutter": thực tế còn có react-native-workouts và capacitor-workoutkit.
- "Vision 3D không có binding": thực tế có apple_vision_pose_3d.
- "Live Activity viết bằng JS chỉ có ở Expo": thực tế còn có Voltra và capacitor-live-activities.

Chi tiết ở bảng dưới. Kết luận "vẫn phải viết Swift" không đổi. Phần lớn các binding này còn nhỏ, nên cần xem mức độ bảo trì trước khi dùng.

| Tiêu chí | SwiftUI thuần | Expo SDK 58 + kingstinct 16.2.0 | Capacitor 8.5.3 + plugin | Flutter 3.47.8 + health 13.3.2 |
|---|---|---|---|---|
| Đọc HealthKit | Đầy đủ | 100+ kiểu quantity, 63 kiểu category, route, heartbeat series [107] | Capgo 8.11.13 (MPL-2.0): HR, SDNN, giai đoạn ngủ, workout. mley 8.4.0 (MIT): HR và route, không có giấc ngủ và HRV [159][160] | HR, SDNN, giai đoạn ngủ, route [161] |
| Background delivery | Có (bạn tự viết) | Có, nhưng phần chuyển dữ liệu sang JS mới hoàn thiện trong tháng 7–9/2026 (#365, #384); #356 vẫn mở [158] | Không | health: không (#521 vẫn mở) [162]. health_kit_reporter 3.0.0: có, nhưng chỉ SDNN [163] |
| Anchored query (lấy thay đổi và bản ghi bị xóa) | Có | Có, từ 16.0.0 | Không | health: không. health_kit_reporter: có |
| RMSSD (iOS 27) | Có | Có, từ 16.0.0 | Không | Không |
| HKWorkoutSession trên iPhone | Có | Không (#107) [157] | Không | Không |
| Lên lịch WorkoutKit | Có | react-native-workouts 0.2.3 (5 sao, không có giấy phép) [176] | capacitor-workoutkit 0.0.6 [177] | flutter_workoutkit 1.0.0 (Apache-2.0, 9 sao) [178] |
| Live Activity | Widget extension viết bằng SwiftUI | expo-widgets (JSX + @expo/ui) [164]; Voltra (MIT, khoảng 850 sao, v2.4.0) [174] | capacitor-live-activities 8.0.0: layout JSON viết từ TypeScript, nhưng vẫn phải thêm target Widget Extension trong Xcode [175] | live_activities 2.6.0: vẫn cần widget SwiftUI viết tay. README yêu cầu capability Push, thứ tài khoản miễn phí không ký được, dù code cho phép bỏ push [180] |
| Vision 3D | Có [181] | Không tìm thấy binding | Không tìm thấy binding | apple_vision_pose_3d 0.1.0 [179] |
| Tương thích Xcode 27 / SDK iOS 27 | Đã dựa trên scene sẵn | SDK 58 ghi "built for iOS 27", cần Xcode 26.4+ [6]. CI của kingstinct đã chạy qua Xcode 27 (bản 27.2 beta), nhưng với Expo 54; chưa có CI cho Expo 58 + kingstinct | Cần 8.5.0+ để có UIScene [166]. #8607 (định dạng project.xcproj JSON của Xcode 27.2) vẫn mở, PR sửa bị đóng mà không merge [167]. #8662: cảnh báo của Swift 6.4 | Cần 3.47.5+ [170]. Với UIScene, plugin chỉ được đăng ký sau `didFinishLaunching`, nên BGTask và background delivery phải hook trong AppDelegate [169] |
| Ràng buộc với PWA | Không | Không | Phải đóng gói SPA tĩnh vào app (`server.url` được ghi là "không dành cho production") [168] | Flutter web trên Safari rơi về dart2js + CanvasKit, không hợp làm PWA [171] |
| Build bằng tài khoản Apple miễn phí | Build bằng Xcode trên máy | Build bằng Xcode trên máy (EAS internal distribution cần tài khoản trả phí) [165] | Build bằng Xcode trên máy | Build bằng Xcode trên máy |
| Kết luận | **Khuyến nghị** | Phương án dự phòng nếu muốn TypeScript | Loại khỏi v1 | Loại khỏi v1 |

**UIScene bắt buộc từ SDK iOS 27.**

- Theo Apple TN3187, từ bản iOS lớn ngay sau iOS 26, app build bằng SDK mới nhất mà chưa chuyển sang vòng đời UIScene sẽ không khởi chạy được [172].
- Đây là lỗi lúc chạy (EXC_BREAKPOINT trong `_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`), không phải lỗi biên dịch. Hiệu đính: tài liệu gốc gọi đây là cổng "build sạch".
- Ví dụ thực tế: open_wearables_health_sdk sửa crash này bằng PR #64, merge ngày 27/10/2026 (tài liệu gốc gọi nhầm là issue) [173]. Bảo trì viên đã thử qua đêm qua TestFlight trên iPhone 14 Pro chạy iOS 27.0.1: app được HealthKit đánh thức ở nền, 13 lần upload đều trả 202, không crash.
- Rủi ro còn lại: SDK native của họ vẫn gọi `BGTaskScheduler.register` trong init của singleton, giờ chạy sau `didFinishLaunching`. Điều này trái yêu cầu của Apple là mọi launch handler phải đăng ký xong trước khi `didFinishLaunching` kết thúc [95].
- Tình trạng các stack khác:
  - Capacitor 8.5.0 (31/7/2026) đã thêm hỗ trợ UIScene và công cụ migrate [166].
  - Expo SDK 58 tạo SceneDelegate khi prebuild [6].
  - SwiftUI App vốn đã dựa trên scene.
  - kingstinct đăng ký observer qua hook `+load`, nên không phụ thuộc scene [107].

**Kết luận.** PWA vẫn là giao diện chính, nên một companion SwiftUI mỏng là lựa chọn ít lớp trung gian nhất và ít chỗ dễ hỏng nhất khi lên Xcode 27. Phạm vi của companion gồm:

- onboarding và xin quyền;
- trạng thái đồng bộ;
- màn hình buổi tập đang chạy;
- chụp ảnh.

Nên lấy dependency qua SPM; OpenWearablesHealthSDK và ClaudeForFoundationModels đều có gói SPM [95][12].

### 6.2 Web client

**Lựa chọn mặc định: Next.js 16.4.3** (phát hành 23/10/2026, cần Node ≥ 20.9), dùng Serwist 9.5.13 (MIT) cho service worker. Tài liệu PWA của Next.js có dẫn tới ví dụ dùng Serwist [182][183][184].

Static export (`output: 'export'`) có nhiều giới hạn, nhưng chúng chỉ đáng lo khi bọc app bằng Capacitor. Khi export tĩnh, các tính năng sau không dùng được [182]:

- Server Actions
- Route Handler dựa trên Request (riêng GET với `dynamic = 'force-static'` vẫn chạy)
- cookies, rewrites, redirects, headers
- Proxy (tên mới của middleware)
- ISR
- tối ưu ảnh bằng loader mặc định (loader tùy chỉnh vẫn chạy)
- Draft Mode
- Intercepting Routes
- dynamic route thiếu `generateStaticParams()`

Nếu companion viết bằng SwiftUI thì PWA cứ dùng Next.js bình thường. Dù vậy, vẫn nên đặt logic nghiệp vụ trong API Go/Hono, để sau này cần export tĩnh thì không phải viết lại.

**Phương án thay thế ngang hàng:** Vite 8.3.5 + React 19 SPA, chọn một trong hai router:

- TanStack Router;
- React Router 8.5 ở SPA mode (`ssr: false`).

Đi kèm là vite-plugin-pwa 2.0.0 (dựa trên Workbox 7.4.1; Workbox ra bản mới chậm) [185][186].

TanStack Start 1.169 có SPA mode và prerender. Tuy nhiên, khi chạy SPA bằng Capacitor, server function phải gọi tới URL tuyệt đối của server từ xa [187]. Vấn đề này do một người dùng nêu trong thảo luận #3394 ngày 10/8/2025; ngày 7/9/2025, bảo trì viên xác nhận server function không chạy được trên máy.

**UI kit:**

- Konsta UI 5.5.0 (MIT): giao diện kiểu iOS 26 và Material 2025 trên Tailwind v4. Mô tả này chưa được audit xác nhận từ README [188].
- Ionic Framework 9.0.9 (MIT): Ionic React 9 chỉ hỗ trợ React Router 6. Điểm này cũng chưa được audit xác nhận [189].
- shadcn CLI 4.23 + Tailwind 4.3.3: không theo phong cách iOS.
- Framework7 9.2.0.

**Biểu đồ:**

- uPlot 1.6.32 (MIT, khoảng 48 KB) cho chuỗi HR dày. Bản npm cuối là 14/3/2025, dù repo vẫn có commit mới [190].
- Recharts 3.10.x (MIT, vẽ bằng SVG, là nền của shadcn charts) cho các màn tổng quan tuần, macro và xu hướng cân nặng [191].
- So sánh kích thước và tốc độ, theo benchmark trên desktop do chính tác giả uPlot tự đo và tự công bố:

  | Thư viện | Kích thước | Thời gian |
  |---|---|---|
  | uPlot | 47,9 KB | 34 ms |
  | Chart.js 4.2.1 | 254 KB | 38 ms |
  | ECharts 5.4.1 | 1.000 KB | 55 ms |

**Không dùng Flutter web hay Expo web làm PWA trên iPhone:**

- Flutter web trên Safari chạy bằng dart2js + CanvasKit [171].
- Expo khuyên "build native apps whenever possible", và service worker phải tự thêm bằng Workbox [192].

### 6.3 Backend, lưu trữ và chi phí

Giả định cho mỗi người dùng hoạt động: mỗi ngày 100 lần gọi API, ghi 70 dòng và đọc 700 dòng; mỗi tháng 2 MB ảnh. Bảng dưới chỉ tính chi phí hạ tầng tại thời điểm 27/10/2026, chưa gồm LLM, phí Apple và app cầu nối.

| Phương án | 1 người dùng | 1.000 người dùng | Ghi chú |
|---|---|---|---|
| Hono + Drizzle + Postgres trên VPS sẵn có, ảnh để trên R2 [193][194][200] | ≈ 0 USD | ≈ 0 USD thêm nếu dùng VPS hiện có (thuê VPS nhỏ mới ≈ 7–16 USD/tháng) | Tự lo auth và backup. R2 miễn phí 10 GB-tháng, không tính phí egress; vượt mức thì 0,015 USD/GB-tháng |
| Cloudflare Workers + D1 + R2 [198][199][106] | 0 | ≈ 5–6 USD | Workers Paid tối thiểu 5 USD/tháng, gồm 10 triệu request và 30 triệu CPU-ms. Giới hạn 128 MB RAM, thân request tối đa 100 MB. Dùng SQLite, không có pgvector |
| Supabase Pro, Singapore (ap-southeast-1) [196][205] | 0 (gói Free tạm dừng sau 1 tuần không hoạt động) | ≈ 25–40 USD | Pro từ 25 USD/tháng: 8 GB đĩa, 100 GB file, 250 GB egress, 100 nghìn MAU, 10 USD credit compute. Edge Functions: 2 s CPU mỗi request, 256 MB RAM, wall-clock 150 s (Free) / 400 s (trả phí) |
| Neon Launch + Workers + R2 [197] | 0 | ≈ 20–35 USD | 0,106 USD/CU-giờ + 0,35 USD/GB-tháng; Neon ghi "điển hình 15 USD/tháng". Có region Singapore |
| Convex [202] | 0 | ≈ 5–6 USD (gói Starter) | 1 triệu lượt gọi hàm, vượt mức 2,20 USD/triệu. Gói Professional 25 USD/dev/tháng |
| Turso [203] | 0 | ≈ 0–5 USD, cộng chỗ chạy API | Gói Developer 4,99 USD/tháng |
| Firebase [201] | 0 (gói Spark) | Chưa tính | Cloud Functions và Cloud Storage cần gói Blaze. Quota Storage miễn phí chỉ áp dụng cho region ở Mỹ |
| PocketBase [206] | 0 (tự host) | Chỉ tiền VPS | Một binary Go (SQLite, auth, file, realtime). Repo GitHub đã archive, việc phát triển chuyển sang ganigeorgiev.com. Vẫn là pre-1.0 |

Ngoài bảng trên:

- Hetzner Cloud có giá từ 5,99 EUR/tháng và có location Singapore [204].
- Các chi phí cố định khác:
  - HAE Premium: 199.000đ/năm.
  - Apple Developer Program: 99 USD/năm (hoặc mức giá tiền địa phương), chỉ khi cần [155].
  - HealthFit: 6,99 USD, trả một lần.
  - Withings+: 99,50 USD/năm, nếu dùng tài khoản Withings mới.
- Chi phí biến đổi lớn nhất sẽ là LLM (xem phần AI coach).
- Nên đặt hạ tầng ở Singapore để giảm độ trễ từ Đà Nẵng.

### 6.4 Stack mặc định khuyến nghị

| Lớp | Lựa chọn | Phiên bản (10/2026) và giấy phép |
|---|---|---|
| PWA | Next.js + Serwist | Next.js 16.4.3; Serwist 9.5.13 (MIT) |
| Giao diện | Konsta UI, hoặc shadcn/ui + Tailwind | Konsta 5.5.0 (MIT); Tailwind 4.3.3 |
| Offline | Dexie (outbox) | 4.4.7 (Apache-2.0) [211] |
| Biểu đồ | uPlot cho HR, Recharts cho màn tổng quan | uPlot 1.6.32, Recharts 3.10.x (cả hai MIT) |
| API | Go (máy đã cài 1.26.4), hoặc Hono + Drizzle | Hono 4.13.14 (MIT); Drizzle 0.45.4 (Apache-2.0, vẫn pre-1.0) [193][194] |
| Database | Postgres trên VPS sẵn có (hoặc Supabase Pro ở Singapore) | – |
| Ảnh | Cloudflare R2, upload qua presigned URL | – |
| Push | web-push + payload Declarative Web Push | web-push 3.6.7 (MPL-2.0; bản npm cuối ngày 16/1/2024; dùng nguyên bản, không sửa) [195] |
| Ingest dữ liệu Health | HAE Premium → `POST /ingest` (Go) | Fork irvinlim/apple-health-ingester (MIT) [31] |
| Nhập lịch sử | Importer Go đọc streaming bằng `encoding/xml` | – |
| Garmin (nếu có) | Job Go kéo dữ liệu qua Personal API | – |
| Companion native (Phase 2) | SwiftUI, Swift 6.4, iOS 26+, chỉ dùng SPM | Tùy chọn vendor OpenWearablesHealthSDK 0.16.0 (MIT) [95] |
| Quét mã vạch | barcode-detector + zxing-wasm | 3.2.3 / 3.1.6 (MIT; ZXing-C++ bên trong theo Apache-2.0) [140] |
| Ước lượng tư thế | @mediapipe/tasks-vision | 1.1.1 (Apache-2.0) [207] |
| Phản hồi rung | ios-haptics | 3.3.0 (MIT) [139] |
| Giọng nói | `speechSynthesis` + danh sách giọng của readium/speech | BSD-3-Clause [129] |

**Vì sao phương án này thay cho "Option A" trong tài liệu nguồn** (SPA Vite + React, sẵn sàng bọc bằng Capacitor):

1. Plugin HealthKit của Capacitor không có background delivery, anchored change tracking hay RMSSD. Gần như mọi nhu cầu native đều phải tự viết plugin Swift [159][160].
2. Capacitor còn một lỗi đang mở với định dạng project của Xcode 27.2 (#8607) [167].
3. Các giới hạn của static export trong Next.js chỉ phát sinh khi dùng Capacitor; với companion SwiftUI thì không áp dụng [182][168].
4. Stack nào cũng vẫn cần Swift để chạy buổi tập trên iPhone, nên chọn đường có ít lớp trung gian nhất.

Nên ghi các lý do này vào một ADR, để các khuyến nghị cũ (Capacitor, Flutter) chính thức được thay thế.

### 6.5 Giấy phép cần lưu ý

- **MPL-2.0 (copyleft ở mức file):** @capgo/capacitor-health và web-push [159][195].
  - Dùng nguyên bản thì không phát sinh nghĩa vụ gì thêm.
  - Nếu sửa file của chúng rồi phân phối, phải công bố mã nguồn các file đã sửa theo MPL-2.0.
  - Chỉ chạy web-push trên server thì không tính là phân phối.
- **FSL-1.1-ALv2:** service của PowerSync. Đây là giấy phép source-available, không phải nguồn mở theo OSI [209].
  - Được tự host cho app của mình, nhưng không được cung cấp như một dịch vụ sync cạnh tranh.
  - Mỗi bản phát hành chuyển sang Apache-2.0 sau hai năm.
  - SDK client của PowerSync dùng Apache-2.0.
- **Giấy phép riêng, không phải OSI:** flutter_blue_plus dùng "FlutterBluePlus License v1.6". Miễn phí cho cá nhân, người làm vì sở thích, tổ chức phi lợi nhuận và giáo dục; dùng thương mại phải mua giấy phép [208].
- **Không có giấy phép (tác giả giữ mọi quyền), chỉ đọc để tham khảo:** Lybron/health-auto-export, coroslab/COROS-MCP, react-native-workouts [32][81][176].
- **AGPL:** Liftosaur [132].
- **Apache-2.0** (Dexie, Drizzle, MediaPipe, ZXing-C++): phải giữ LICENSE và NOTICE, và đánh dấu các file đã sửa.
- **MIT/BSD:** phải giữ thông báo bản quyền.
- Khi phân phối app, nên có một màn hình "Giấy phép mã nguồn mở".
- **Dữ liệu:**
  - Dữ liệu HealthKit chịu quy định App Review 5.1.3: không dùng cho quảng cáo hay khai thác dữ liệu, không lưu thông tin sức khỏe lên iCloud [108].
  - Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 có hiệu lực từ 1/1/2026 (thông tin từ nguồn thứ cấp) [210].
  - Chi tiết ở phần pháp lý.

## 7. Offline-first

iOS không có Background Sync [109], còn phòng tập có thể sóng yếu. Dữ liệu sức khỏe tự đổ về server qua cầu nối nên không cần đồng bộ ngược. Phần cần chạy offline là nhật ký tập, bữa ăn và checklist.

### 7.1 Outbox không cần Background Sync

1. Mỗi thay đổi (ghi một hiệp, thêm một bữa ăn) được ghi vào bảng Dexie, kèm một dòng outbox `{id: UUIDv7 tạo ở client, entity, op, payload, updatedAt, attempts}`.
2. Giao diện đọc dữ liệu từ bảng cục bộ qua `liveQuery`.
3. Outbox được đẩy lên server vào các thời điểm sau. Không dựa vào SyncManager hay Periodic Sync.
   - khi app khởi động;
   - khi có sự kiện `online`;
   - khi `visibilitychange` chuyển sang visible, và khi có `pagehide`;
   - sau mỗi thay đổi, nếu `navigator.onLine` đúng;
   - theo timer 30 giây khi app ở foreground.
4. Client gửi `POST /sync/push` theo lô. Server ghi bằng `INSERT ... ON CONFLICT (id) DO UPDATE ... WHERE excluded.updated_at > t.updated_at` (last-writer-wins theo từng dòng), rồi trả về danh sách id đã nhận.
5. Client gọi `GET /sync/pull?cursor=N` để lấy các dòng có `server_seq > N`, áp vào dữ liệu cục bộ và lưu cursor mới.
6. Chỉ xóa dòng outbox sau khi server xác nhận. Nếu lỗi thì thử lại với backoff lũy thừa.
7. Ở lần đầu chạy standalone, gọi `navigator.storage.persist()`. Cảnh báo người dùng khi `estimate().usage` vượt 80% quota [126].

Last-writer-wins chấp nhận được với dữ liệu cá nhân của một người, nhưng không hợp với chỉnh sửa cộng tác. Đây là mẫu kỹ thuật thông dụng, không phải kết quả nghiên cứu.

### 7.2 Chiến lược cache của service worker

| Loại request | Chiến lược |
|---|---|
| App shell có hash | Precache (vite-plugin-pwa `injectManifest` hoặc Serwist) |
| Điều hướng | NetworkFirst, timeout 3 giây, rơi về `index.html` đã cache |
| Dữ liệu tham chiếu (thư viện bài tập, các trang cơ sở dữ liệu món ăn) | StaleWhileRevalidate |
| GET dữ liệu người dùng | NetworkFirst; khi offline thì nguồn thật là database cục bộ |
| Model và ảnh (file `.task` của MediaPipe, thumbnail) | CacheFirst, URL có số phiên bản, có hạn hết |
| POST và phản hồi xác thực | Không cache |

Thêm hai điểm [183][185][117]:

- Hiện thông báo "có phiên bản mới" trước khi gọi `skipWaiting`.
- Dùng static routing của service worker (Safari 27) để các file media lớn không đi qua worker.

### 7.3 Công cụ đồng bộ (10/2026)

| Công cụ | Giấy phép | Ghi offline | Nhận xét |
|---|---|---|---|
| Dexie 4.4.7 | Apache-2.0 | Có (tự viết phần sync) | Lựa chọn cho v1. Dexie Cloud miễn phí cho 3 người dùng production, sau đó 0,12 EUR/người/tháng (giá này chưa được audit kiểm lại) [211][212] |
| PowerSync | SDK: Apache-2.0; service: FSL-1.1-ALv2 | Có | Đồng bộ Postgres ↔ SQLite phía client đầy đủ nhất. Gói Free: 2 GB sync/tháng, 500 MB lưu trữ, tối đa 50 client cùng lúc, bị vô hiệu hóa sau 1 tuần không hoạt động. Gói Pro từ 49 USD/tháng (giá chưa được audit kiểm lại). Có báo cáo lỗi trên Safari (hết bộ nhớ, timeout khóa OPFS) [213][209][217] |
| Zero (Rocicorp) | Apache-2.0 | Không ("Zero does not support offline writes") | Bản 1.0.0 phát hành 24/3/2026 theo npm (hiệu đính: tài liệu gốc ghi 6/2026). Bản hiện tại là 1.11.3, ra ngày 23/10/2026 (tài liệu gốc ghi 27/10) [214] |
| ElectricSQL client 1.5.28 | Apache-2.0 | Không có chiều ghi ("Electric does not do write-path sync") | Chỉ đồng bộ chiều đọc [215] |
| RxDB 17.6 | Lõi: Apache-2.0 | Có | Các storage cao cấp (OPFS, IndexedDB, SQLite) giá 99 USD/tháng, trả theo năm [216] |

Khuyến nghị: v1 dùng Dexie + outbox + hai endpoint push/pull. Chỉ cân nhắc PowerSync khi bắt đầu có xung đột giữa nhiều thiết bị, và khi đó phải thử OPFS trên Safari trước.

## 8. Kiểm thử trên iPhone thật

### 8.1 PWA không cần Xcode

Cần bật hai thứ:

- Trên iPhone: vào Cài đặt > Ứng dụng > Safari > Nâng cao, bật Web Inspector.
- Trên Mac: trong Safari, bật "Show features for web developers".

Sau đó kiểm tra được trang web, service worker và cả HSWA đã cài. Lần đầu phải cắm cáp; từ lần sau có thể chọn "Connect via Network" [218]. Safari 26 tự kiểm tra và tạm dừng service worker mới; Safari 27 có thêm Safari MCP server cho coding agent [114][117].

### 8.2 HTTPS và hostname ổn định

Camera, service worker và push đều cần secure context. Từ Safari 26.4, MediaDeviceInfo cũng chỉ có trong secure context [116].

| Cách | Ưu điểm | Nhược điểm |
|---|---|---|
| Tailscale Serve (`tailscale serve 3000` → `https://<máy>.<tailnet>.ts.net`) [219] | Chứng chỉ hợp lệ, tên ổn định; Tailscale đã cài sẵn trên Mac | iPhone phải cài app Tailscale |
| Cloudflare named tunnel trên tên miền riêng | Ổn định, truy cập được từ mọi mạng | Cần có tên miền và phải cấu hình |
| Cloudflare Quick Tunnel (trycloudflare.com) [220] | Không cần tài khoản | URL tạm thời; tối đa 200 request đồng thời, vượt thì trả 429; **không hỗ trợ Server-Sent Events**. URL đổi làm hỏng danh tính của app đã cài và các đăng ký push; thiếu SSE làm hỏng câu trả lời AI dạng stream |
| ngrok Free [221] | Dựng nhanh | Có trang chặn trung gian; giới hạn 1 GB và 20 nghìn request |
| mkcert (BSD-3-Clause) [222] | Chạy hoàn toàn trong LAN | Phải cài root CA lên iPhone và bật tin cậy hoàn toàn; repo không có push nào từ 13/8/2024 |

Quy tắc chung khi kiểm thử:

- Luôn thử ở dạng HSWA đã cài, vì lưu trữ, push và quyền của HSWA khác với tab Safari.
- Thử trên cả iOS 26.x và 27.x.
- Kiểm lại bảng khả năng ở mục 5 mỗi khi có bản iOS mới (27.1, 27.2).

### 8.3 Bài thử 30 phút cho PWA (đã thiết kế, chưa chạy)

**Chuẩn bị:**

- PWA thử nghiệm phục vụ qua HTTPS từ VPS, đã cài lên Màn hình chính, đã cấp quyền thông báo bằng một lần chạm.
- Ghi lại model iPhone và bản iOS.
- Tắt chế độ nguồn điện thấp, cố định độ sáng ở 50%, pin ở mức 80–90%.

**Các bước:**

1. **Báo nghỉ khi khóa máy (6 phút).**
   - Đặt timer 90 giây. Khi hết giờ: phát tiếng beep bằng `<audio>`, gọi `speechSynthesis.speak('Hết giờ nghỉ')`, và ghi `Date.now()` vào IndexedDB.
   - Khóa máy ở giây 10, mở lại ở giây 120.
   - Ghi lại hai điều: ở giây 90 có nghe thấy gì không, và log được ghi lúc nào.
   - Lặp lại với ba trường hợp: (a) không có gì đang phát; (b) có một `<audio>` lặp tiếng nhỏ, phát từ trước khi khóa; (c) có một track cue 90 giây dựng sẵn.
2. **TTS (3 phút).**
   - Liệt kê các giọng có `lang` bắt đầu bằng `vi`.
   - Đọc một câu tiếng Việt khi app đang ở foreground.
   - Hẹn đọc một câu sau 15 giây rồi khóa máy.
3. **Độ trễ push (8 phút).**
   - Service worker gọi `showNotification`, rồi POST `{id, received_at}` về VPS.
   - Lúc bắt đầu, gọi một lệnh `/time` để hiệu chỉnh lệch đồng hồ giữa máy và VPS.
   - Khi máy khóa, gửi 10 push cách nhau 30 giây qua Wi-Fi phòng tập, sau đó 10 push qua 4G.
   - Báo cáo p50, p95, max và số push bị mất.
   - Gửi thêm 3 Declarative push và ghi tay thời điểm nhận.
4. **Camera (3 phút).**
   - Mở `getUserMedia`, khóa máy 10 giây, rồi mở lại.
   - Lặp lại, lần này dừng các track khi có `visibilitychange`.
   - Mở lại app.
   - Đếm số lần app hỏi quyền. Thử cả `<input capture>`.
5. **GPS (5 phút, ngoài trời).** Ghi log `watchPosition`, khóa máy 2 phút, rồi xem khoảng trống trong log.
6. **Pin (suốt bài thử).** Ghi thời gian màn hình bật có Wake Lock và % pin lúc đầu, lúc cuối, rồi quy ra %/giờ.

**Ngưỡng đề xuất** để giữ PWA cho buổi tập ở phòng gym (đây là nhận định của nhóm nghiên cứu, không phải chuẩn):

- Báo nghỉ trên màn hình lệch tối đa ±2 giây.
- Push đạt p95 ≤ 5 giây và không mất cái nào trên mạng phòng tập.
- Wake Lock tốn tối đa 6% pin/giờ ở độ sáng dùng trong phòng tập.

Nếu trượt bất kỳ ngưỡng nào, hoặc cần ghi chạy bộ ngoài trời, thì đưa app native vào v1. APNs không có SLA, nên chạy lại bài thử vào hai ngày khác nhau [133][123][128][138].

### 8.4 Thử app native (cần Xcode 27.1)

**Chuẩn bị:**

- Bật Developer Mode trên iPhone: vào Cài đặt > Quyền riêng tư & Bảo mật, bật, khởi động lại máy rồi xác nhận [223].
- Đăng nhập Apple ID vào Xcode để có Personal Team.

**Giới hạn của tài khoản miễn phí (Personal Team):**

- Ký được các capability: HealthKit, Background Modes, App Groups, Data Protection, HomeKit, Keychain Sharing, Maps, Inter-App Audio, Wireless Accessory Configuration.
- Không ký được [153]:
  - Push Notifications
  - App Attest
  - iCloud (CloudKit, documents, key-value)
  - Associated Domains
  - Sign in with Apple (chỉ có ở gói ADP)
  - Siri
  - Time Sensitive Notifications
  - HealthKit Estimate Recalibration
- Giới hạn số lượng [154]:
  - Tối đa 10 App ID, mỗi App ID hết hạn sau 7 ngày.
  - Tối đa 3 thiết bị, cũng hết hạn sau 7 ngày.
  - Tối đa 3 app trên mỗi thiết bị.
  - Provisioning profile hết hạn 7 ngày sau khi cấp; khi đó phải build và cài lại.
- Suy luận, chưa thử:
  - Mỗi extension (ví dụ widget Live Activity) có bundle ID riêng, nên cũng tốn một App ID.
  - Apple Watch được tính là một trong 3 thiết bị.
  - Companion chiếm một trong 3 suất app.

**Hệ quả thiết kế cho v1 dùng tài khoản miễn phí:**

- Live Activity chỉ cập nhật cục bộ, không có push-to-start.
- Liên kết từ PWA sang app dùng custom URL scheme.
- Claude chạy phía server, hoặc qua ClaudeForFoundationModels ở chế độ `.proxied` đi qua VPS.
- Tránh đổi bundle ID liên tục.
- Khi profile hết hạn, đồng bộ chỉ tạm dừng chứ không mất dữ liệu [95][107]:
  - dữ liệu vẫn nằm trong HealthKit;
  - build đè lên bản cũ giữ nguyên container, nên anchor đã lưu vẫn còn và đồng bộ chạy tiếp từ chỗ dừng;
  - nếu xóa app thì anchor mất, nên server phải dedupe theo UUID.

**Gói trả phí (99 USD/năm, hoặc theo giá tiền địa phương)** mở thêm App Store Connect, TestFlight và Xcode Cloud [155][156]. TestFlight cho phép tối đa 100 người thử nội bộ và 10.000 người thử bên ngoài (sau khi qua Beta App Review); mỗi build thử được trong 90 ngày. Profile của tài khoản trả phí được cho là sống khoảng một năm, nhưng điều này chưa kiểm chứng được vì nguồn diễn đàn chặn bot.

**Thử nghiệm một buổi tối (spike) để quyết định có đồng bộ nền với 0đ hay không:**

1. Tạo app SwiftUI mới, tối thiểu iOS 26, chọn Signing Team là Personal Team.
   - Thêm capability HealthKit và tick ô "Background Delivery" lồng bên trong; Xcode sẽ sinh entitlement `com.apple.developer.healthkit.background-delivery`.
   - Thêm `NSHealthShareUsageDescription` [224].
2. Build lên iPhone. Chạy `codesign -d --entitlements - <đường-dẫn>/App.app` để xác nhận entitlement có giá trị true, và xem thêm file `embedded.mobileprovision`.
3. Khi app khởi động:
   - xin quyền đọc HR, SDNN, RMSSD (iOS 27) và workout;
   - chạy observer query;
   - ghi kết quả `(success, error)` của `enableBackgroundDelivery` ra `os_log` và gửi về một endpoint thử trên VPS.
4. Force-quit app. Thêm tay một mẫu HR trong app Sức khỏe, hoặc kết thúc một buổi tập trên Apple Watch. Xem VPS có nhận được POST chạy nền trong vài phút không. Sau 24 giờ thì lặp lại.
5. Đọc kết quả:
   - Theo tài liệu Apple, từ iOS 15, nếu thiếu entitlement thì `enableBackgroundDelivery` thất bại với lỗi `HKError.errorAuthorizationDenied` [24].
   - Bảng capability không có dòng riêng cho Background Delivery, vì đây là tùy chọn lồng trong HealthKit [153][224].
   - Việc tính năng này chạy được dưới Personal Team mới chỉ là suy luận; chưa có báo cáo nào xác nhận hay bác bỏ.

Background delivery không chạy trong Simulator [24]. Vì vậy chỉ thử trên máy thật, và không cần tải simulator runtime.

**Probe WorkoutKit (nếu có Apple Watch)** [225][151]:

- Chạy với từng loại hoạt động `.traditionalStrengthTraining`, `.functionalStrengthTraining`, `.highIntensityIntervalTraining`, `.running`, `.cycling`…
- Với mỗi loại, in ra kết quả của:
  - `CustomWorkout.supportsActivity(t)`
  - `CustomWorkout.supportsGoal(.time(120, .seconds), activity: t, location: .indoor)`
  - `HeartRateZoneAlert(zone: 4).supports(activity: t, location: .indoor)`
- Sau đó in thêm `WorkoutScheduler.isSupported` và `maxAllowedScheduledWorkoutCount`.

## 9. Môi trường dev trên macOS

### 9.1 Hiện trạng máy

Các lần đo trong phiên nghiên cứu cho kết quả khác nhau. Trước khi làm, hãy đo lại bằng `df -h /`, `node -v` và `which -a node`.

| Hạng mục | Đo ngày 27/10/2026 | Đo ngày 28/10/2026 | Nhận xét |
|---|---|---|---|
| macOS | 27.2 (26B123) | 27.2 (26B123) | Đủ cho Xcode 27.1, vốn cần macOS Tahoe 26.6 trở lên [3] |
| Ổ đĩa trống | Khoảng 65 GiB trên 460 GiB | 50 GiB | Sát với mức cần chừa khi cài Xcode |
| Xcode | Chưa cài, chỉ có Command Line Tools | Như cũ | SDK MacOSX26.0 đi kèm Command Line Tools thiếu `Foundation/NSCoder.h`, nên `swiftc` báo lỗi với mọi file import Foundation |
| Node | 22.23.0 (npm 10.9.8) | v26.10.0 | Có thể đang có nhiều bản Node trên PATH |
| Công cụ khác | Bun 1.3.13, Docker 29.9.1, Go 1.26.4, Flutter 3.44.6 (cài qua Homebrew, 3,8 GB), CocoaPods 1.17.0, Tailscale | Flutter 3.44.6 | Flutter đang thấp hơn bản 3.47.5 cần cho Xcode 27 |
| Thư mục chiếm nhiều chỗ | Docker.raw: khoảng 87 GB đã cấp phát (460 GB logic); ~/.npm: 5,5 GB; ~/.gradle: 3,6 GB; CoreSimulator: 3,7 GB; Android Studio: 3,2 GB | – | Có thể giải phóng được |

### 9.2 Dung lượng theo giai đoạn

| Thành phần | Khi nào cần | Dung lượng ước tính |
|---|---|---|
| Node LTS, pnpm, dependency của PWA và API | Phase 0 | Cả đường PWA khoảng 3–6 GB |
| Image Postgres cho dev local | Phase 0 | Nhỏ. Nếu dùng stack local của Supabase thì khoảng 2,3 GB image và 1,6 GB RAM (theo một benchmark bên thứ ba, bằng chứng yếu) [242] |
| Xcode 27.1 | Spike và Phase 2 | Tải về 3,08 GB từ Mac App Store [226]. Sau khi cài khoảng 7–15 GB; từ Xcode 26, bản chỉ dành cho Apple silicon nhỏ hơn khoảng 25% [227][229]. Lúc cài nên chừa 45–50 GB trống. Phiên nghiên cứu chưa tự đo dung lượng sau cài |
| Simulator runtime iOS 27.1 | Không cần, có thể bỏ qua | 7,87 GB. Bên thứ ba ước tính mỗi runtime 6–10 GB [5][228][230] |
| Device support | Khi cắm iPhone để debug | 1–5 GB cho mỗi bản iOS |
| Tổng cho đường native | – | Thêm khoảng 20–35 GB nếu cài một runtime; ít hơn nếu bỏ runtime |
| Flutter 3.47.8 | Chỉ khi chọn Flutter | File zip 2,27 GB [233] |

### 9.3 Trình tự cài đặt

1. **Dọn ổ đĩa trước.**
   - Docker Desktop: prune image và volume, hoặc thu nhỏ Docker.raw (khoảng 87 GB). Một lựa chọn khác là chuyển sang OrbStack; Supabase khuyến nghị OrbStack trên macOS [235].
   - Chạy `npm cache clean --force` để lấy lại khoảng 5,5 GB.
   - Mục tiêu: lúc cài Xcode còn trống trên 45–50 GB, cộng thêm chỗ cho dữ liệu dev.
2. **Cài Node.** [231][232]
   - Chọn một trong hai:
     - Node 24.22.1 "Krypton" LTS: vào giai đoạn maintenance từ 20/10/2026, hết hỗ trợ (EOL) 30/4/2028.
     - Node 26: lên LTS ngày 28/10/2026, EOL 30/4/2029.
   - Node 22 hết hỗ trợ ngày 30/4/2027.
   - Cả hai bản đều đáp ứng yêu cầu của mọi framework trong danh sách: Next 16 cần ≥ 20.9; Vite 8 cần ≥ 20.19 hoặc 22.12; React Router 8 cần ≥ 22.22; Capacitor 8 cần ≥ 22; Expo 58 cần ≥ 22.13.
   - Cài thêm pnpm 12.15.0. Bun bản mới nhất hiện là 1.4.4.
3. **Cài Xcode 27.1 ngay trong tuần đầu**, từ Mac App Store, rồi trỏ `xcode-select` về Xcode.app [4].
   - Không nên đợi tới Phase 2, vì ba lý do:
     - spike Personal Team là bước quyết định kiến trúc;
     - Command Line Tools hiện tại không biên dịch được Swift có import Foundation;
     - với tài khoản miễn phí, mọi stack native đều phải build trên máy, vì build đám mây của EAS cần tài khoản trả phí [165].
   - Dùng bản 27.1. Chưa dùng 27.2 RC cho tới khi công cụ hỗ trợ định dạng project.xcproj JSON (xem Capacitor #8607) [5][167].
   - Không tải simulator runtime. Nếu cần chạy Simulator thì lần khởi động đầu có thể mất vài phút [4].
   - Capacitor 8 cần Xcode 26.0 trở lên [236].
4. **Flutter:** chỉ nâng lên 3.47.8 nếu chọn đường Flutter [233][170].
5. **CocoaPods:** trunk ngừng nhận podspec mới từ 2/12/2026, sau đợt chạy thử ngày 1–7/11/2026. Các build hiện có vẫn chạy bình thường [234]. Nên ưu tiên dependency qua SPM; riêng companion SwiftUI có thể chỉ dùng SPM.
6. **iPhone:** bật Web Inspector và cài app Tailscale. Khi bắt đầu phần native thì bật thêm Developer Mode.

## Khuyến nghị

Xếp theo mức độ quan trọng, việc quan trọng nhất đứng đầu.

1. **Kiểm kê thiết bị và chạy capability profiler trước khi viết code.** Đường dữ liệu phụ thuộc vào việc bạn đeo Apple Watch, Garmin hay Xiaomi/Huawei. Hãy đọc `sourceName` và `device` trong file xuất thật thay vì tin vào quảng cáo của hãng.
2. **Phase 0 chưa cần Xcode.** Gồm ba thứ:
   - `POST /ingest` idempotent, viết bằng Go hoặc Hono, dữ liệu vào Postgres trên VPS;
   - HAE Premium (dùng thử 7 ngày, sau đó 199.000đ/năm);
   - importer Go cho dữ liệu lịch sử.

   Khóa chống trùng là `hk_uuid` khi có; nếu không có thì dùng khóa tổ hợp (metric, start, end, source).
3. **Thiết kế cho dữ liệu đến trễ.**
   - Mỗi chỉ số đều có độ tươi đi kèm.
   - Readiness là "unknown" khi dữ liệu qua đêm cũ hơn 36 giờ.
   - Chỉ gửi cho LLM bản tóm tắt có chú thích độ tươi.
4. **Giữ Strava ngoài pipeline AI.**
   - Nếu có Garmin thì dùng Personal API: xin token mới mỗi 24 giờ, xoay key muộn nhất mỗi năm một lần.
   - Không xây gì mới trên Fitbit Web API, vì API này tắt ngày 2/11/2026.
5. **PWA Next.js là giao diện chính, logic nằm trong API.** Không chọn Capacitor hay Flutter cho v1. Ghi quyết định này vào ADR.
6. **Tuần đầu: dọn ổ đĩa, cài Xcode 27.1, rồi chạy hai cổng quyết định trước khi chốt v1.**
   - Bài thử PWA 30 phút ở phòng tập.
   - Spike Personal Team trong một buổi tối.
7. **Buổi tập trong v1 dùng "Chế độ buổi tập" với màn hình luôn sáng; push chỉ là dự phòng.**
   - Chạy bộ thì ghi bằng app Fitness hoặc đồng hồ, rồi import.
   - Nếu cổng 1 trượt, hoặc cần chạy bộ ngoài trời có GPS ngay trong app, thì đưa SwiftUI session-runner vào v1.
8. **Companion SwiftUI (Phase 2).**
   - Đồng bộ anchored kết hợp background delivery, viết hoàn toàn bằng Swift.
   - HKWorkoutSession với dây BLE hoặc AirPods Pro 3, kèm Live Activity.
   - AlarmKit hoặc thông báo cục bộ có giọng tiếng Việt.
   - WorkoutKit nếu có Apple Watch.
   - Chỉ dùng SPM.
9. **Dùng tài khoản Apple miễn phí khi app mới có một người dùng.** Chuyển sang gói 99 USD/năm khi cần TestFlight, push hoặc App Attest, hoặc khi việc ký lại app mỗi tuần trở thành gánh nặng.
10. **Lưu HRV kèm phương pháp đo và nguồn.**
    - Không gộp SDNN với RMSSD.
    - Không đưa calo đồng hồ hay % mỡ BIA vào công thức năng lượng.
11. **Offline dùng Dexie + outbox.** Không dùng Zero hay Electric cho nhật ký tập.
12. **Luôn kiểm thử ở dạng HSWA đã cài, với HTTPS ổn định** (Tailscale Serve hoặc named tunnel). Không dùng quick tunnel vì URL thay đổi và không có SSE.
13. **Làm màn hình xin đồng ý gửi dữ liệu sức khỏe cho AI ngay từ đầu.** Không lưu dữ liệu sức khỏe lên iCloud.
14. **Rà lại phần này mỗi quý.** Chỉ trong 12 tháng qua đã có ba loại thay đổi:
    - hãng thêm HRV vào Apple Health (Amazfit);
    - hãng mở API (Garmin);
    - hãng đổi điều khoản (Strava, Withings).

## Câu hỏi mở cho chủ dự án

1. Bạn đang đeo thiết bị gì (hãng, model chính xác)? Có Apple Watch không; nếu có thì model và bản watchOS nào? Bạn có cân thông minh hoặc dây đo nhịp tim đeo ngực không?
2. iPhone của bạn là model nào, đang chạy iOS 26.x hay 27.x? Có phải bản Pro (có LiDAR) không?
3. Bạn có chấp nhận trả phí HAE Premium (199.000đ/năm hoặc 799.000đ trọn đời) không? Hay bạn muốn chỉ dùng đường 0đ (Phím tắt + xuất file, không có workout và route)?
4. Bản đầu tiên có cần nhịp tim trực tiếp và cảnh báo vùng nhịp tim trong lúc tập không, hay chỉ cần phân tích sau buổi tập?
5. Về phòng tập:
   - Có Wi-Fi hoặc 4G ổn định không (có ở tầng hầm không)?
   - Khi tập, điện thoại đặt ở đâu (ghế, giá đỡ, túi, tủ đồ)?
   - Bạn có nghe nhạc khi tập không?
   - Bạn có chấp nhận để màn hình sáng suốt 60–90 phút không?
6. Bạn có mang điện thoại khi chạy bộ ngoài trời không? Bạn cần xem quãng đường và pace ngay lúc chạy, hay chỉ cần xem lại sau?
7. Bạn có sẵn sàng cài Xcode và cứ 7 ngày lại cài lại app cá nhân từ Xcode (miễn phí) không, hay muốn trả 99 USD/năm?
8. Bạn chọn hướng nào:
   - một app Swift mỏng (Claude Code viết phần lớn), với PWA là giao diện chính; hay
   - toàn bộ giao diện trên điện thoại là app native viết bằng TypeScript (Expo)?
9. Khi nào sẽ có người khác dùng app, và khoảng bao nhiêu người? Có cần hỗ trợ Android không?
10. Bạn có cho phép gửi bản tóm tắt dữ liệu sức khỏe lên LLM đám mây không? Những dữ liệu nào không bao giờ được rời khỏi VPS (ví dụ ảnh cơ thể, HR thô)?
11. Bạn có muốn nhập toàn bộ lịch sử Apple Health (có thể nặng 1–2 GB) ngay từ đầu không?
12. Bạn có dùng Strava, Garmin, Polar, Oura hay WHOOP không? Nếu dùng Xiaomi hoặc Huawei, bạn có chấp nhận dùng API không chính thức cho dữ liệu của riêng mình không?
13. VPS hiện tại ở đâu (nhà cung cấp, region, RAM, CPU)? Bạn muốn tự host Postgres và tự lo backup, hay dùng Supabase ở Singapore?
14. Bạn có đồng ý hai việc sau không:
    - dọn Docker (khoảng 87 GB) và cache npm (khoảng 5,5 GB) trước khi cài Xcode;
    - dành 30 phút ở phòng tập để làm bài thử PWA?

## Tài liệu tham khảo

- [1] Apple. Safari 27 Release Notes. https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes
- [2] Apple. Safari 27.2 Release Notes. https://developer.apple.com/documentation/safari-release-notes/safari-27_2-release-notes
- [3] Apple. Xcode system requirements. https://developer.apple.com/xcode/system-requirements/
- [4] Apple. Xcode 27.1 Release Notes. https://developer.apple.com/documentation/xcode-release-notes/xcode-27_1-release-notes
- [5] Xcode Releases. https://xcodereleases.com/
- [6] Expo. SDK 58 changelog. https://expo.dev/changelog/sdk-58
- [7] Apple. HealthKit updates. https://developer.apple.com/documentation/updates/healthkit
- [8] Apple. HKQuantityTypeIdentifier.heartRateVariabilityRMSSD. https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/heartratevariabilityrmssd
- [9] Apple. HKQuantityTypeIdentifier.heartRateVariabilitySDNN. https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/heartratevariabilitysdnn
- [10] MacRumors. iOS 27 Health app new features. https://www.macrumors.com/guide/ios-27-health-app-new-features/
- [11] Apple. WWDC26 guide: iOS. https://developer.apple.com/wwdc26/guides/ios/
- [12] Anthropic. ClaudeForFoundationModels. https://github.com/anthropics/ClaudeForFoundationModels
- [13] Apple. HealthKit. https://developer.apple.com/documentation/healthkit
- [14] Apple. Choosing the right functionality for your App Clip. https://developer.apple.com/documentation/appclip/choosing-the-right-functionality-for-your-app-clip
- [15] WebKit standards-positions #570 (Web Bluetooth). https://github.com/WebKit/standards-positions/issues/570
- [16] Sahha. Can a web app read Apple Health? https://sahha.ai/blog/can-a-web-app-read-apple-health/
- [17] Apple. Shortcuts User Guide: intro to find and filter actions. https://support.apple.com/guide/shortcuts/intro-to-find-and-filter-actions-apd3c845e881/ios
- [18] Apple. iPhone User Guide: share your health data. https://support.apple.com/guide/iphone/share-your-health-data-iph5ede58c3d/ios
- [19] Apple. HealthKit: Protecting user privacy. https://developer.apple.com/documentation/healthkit/protecting-user-privacy
- [20] Health Auto Export. Automations. https://help.healthyapps.dev/en/health-auto-export/automations
- [21] Health Auto Export. REST API automation. https://help.healthyapps.dev/en/health-auto-export/automations/rest-api/
- [22] Junction. Apple HealthKit guide. https://docs.junction.com/wearables/guides/apple-healthkit
- [23] Apple Community, thread 256355267. https://discussions.apple.com/thread/256355267
- [24] Apple. enableBackgroundDelivery(for:frequency:withCompletion:). https://developer.apple.com/documentation/healthkit/hkhealthstore/enablebackgrounddelivery(for:frequency:withcompletion:)
- [25] Apple. WWDC25 session 322 (workouts on iPhone and iPad). https://developer.apple.com/videos/play/wwdc2025/322/
- [26] Health Auto Export. Workouts export format. https://help.healthyapps.dev/en/health-auto-export/export-format/workouts
- [27] Health Auto Export. FAQ. https://help.healthyapps.dev/en/health-auto-export/faq
- [28] Health Auto Export. Server connection (MCP). https://help.healthyapps.dev/en/health-auto-export/automations/server-connection
- [29] App Store (US). Health Auto Export - JSON+CSV. https://apps.apple.com/us/app/health-auto-export-json-csv/id1115567069
- [30] App Store (VN). Health Auto Export - JSON+CSV. https://apps.apple.com/vn/app/health-auto-export-json-csv/id1115567069
- [31] irvinlim/apple-health-ingester. https://github.com/irvinlim/apple-health-ingester
- [32] Lybron/health-auto-export. https://github.com/Lybron/health-auto-export
- [33] ScPL docs. Find Health Samples. https://docs.scpl.dev/actions/findhealthsamples
- [34] subzet/apple-health-cloudflare. https://github.com/subzet/apple-health-cloudflare
- [35] Apple. Shortcuts User Guide: request your first API. https://support.apple.com/guide/shortcuts/request-your-first-api-apd58d46713f/ios
- [36] Apple Community, thread 254202523 (export.xml DTD). https://discussions.apple.com/thread/254202523
- [37] dogsheep/healthkit-to-sqlite, issue #24. https://github.com/dogsheep/healthkit-to-sqlite/issues/24
- [38] App Store. HealthFit. https://apps.apple.com/us/app/healthfit/id1202650514
- [39] Intervals.icu. Open API. https://www.intervals.icu/features/open-api/
- [40] Intervals.icu forum. API access to Intervals.icu. https://forum.intervals.icu/t/api-access-to-intervals-icu/609
- [41] Garmin Support. Garmin Connect and Apple Health FAQ. https://support.garmin.com/en-US/?faq=lK5FPB9iPF5PXFkIpFlFPA
- [42] Polar Support. Connecting Polar Flow with Apple Health. https://support.polar.com/en/support/connecting_polar_flow_with_apple_health
- [43] COROS Support. Connecting Apple Health with COROS App. https://support.coros.com/hc/en-us/articles/360041549551-Connecting-Apple-Health-with-COROS-App
- [44] Notebookcheck. Amazfit Balance 2 receives Zepp OS 6 and Apple Health integration. https://www.notebookcheck.net/Amazfit-Balance-2-receives-major-update-with-Zepp-OS-6-and-Apple-Health-integration.1384022.0.html
- [45] Gadgets & Wearables. Helio Strap HRV sync to Apple Health. https://gadgetsandwearables.com/2025/10/28/helio-strap-hrv-sync-apple-health/
- [46] the5krunner. Amazfit April update. https://the5krunner.com/2026/04/22/amazfit-april-update/
- [47] TrainConstant. Amazfit Helio Strap HRV. https://trainconstant.com/blog/amazfit-helio-strap-hrv
- [48] Bevel feedback. Xiaomi Mi Band integration. https://feedback.bevel.health/feature-requests/p/xiaomi-mi-band-integration
- [49] Apple Community (Chinese), thread 255513829. https://discussionschinese.apple.com/thread/255513829
- [50] Sahha. Huawei Health integration. https://sahha.ai/integrations/huawei-health/
- [51] App Store. HUAWEI Health. https://apps.apple.com/us/app/huawei-health/id1325481372
- [52] iTunes lookup. HUAWEI Health: Global (VN). https://itunes.apple.com/lookup?id=6740115642&country=vn
- [53] VOZ. Chia sẻ tất cả về các dòng đồng hồ Huawei. https://voz.vn/t/chia-se-tat-ca-ve-cac-dong-dong-ho-huawei.1077367/
- [54] WHOOP Support. Apple Health Integration. https://support.whoop.com/s/article/Apple-Health-Integration
- [55] Oura Support. Apple Health. https://support.ouraring.com/hc/en-us/articles/360025438734-Apple-Health
- [56] Samsung. Galaxy wearables that are compatible with iOS. https://www.samsung.com/ae/support/mobile-devices/galaxy-wearables-that-are-compatible-with-ios/
- [57] Xiaomi. FAQ KA-235575 (cân và Apple Health). https://www.mi.com/global/support/faq/details/KA-235575/
- [58] Xiaomi Việt Nam. Xiaomi Body Composition Scale S400. https://www.mi.com/vn/product/xiaomi-body-composition-scale-s400/
- [59] Xiaomi. FAQ KA-243012. https://www.mi.com/global/support/faq/details/KA-243012/
- [60] iTunes lookup. Zepp Life (VN). https://itunes.apple.com/lookup?id=938688461&country=vn
- [61] iTunes lookup. Mi Fitness (VN). https://itunes.apple.com/lookup?id=1493500777&country=vn
- [62] HRV Sync. https://hrvsync.nglx.io/
- [63] Thanh Niên. Garmin dẫn đầu thị trường đồng hồ thông minh tại Việt Nam. https://thanhnien.vn/garmin-dan-dau-thi-truong-dong-ho-thong-minh-tai-viet-nam-185250715140817697.htm
- [64] RetailNews Asia. Huawei, Xiaomi lead Vietnam's smartwatch market. https://www.retailnews.asia/huawei-xiaomi-lead-vietnams-smartwatch-market
- [65] Thế Giới Di Động. Đồng hồ thông minh. https://www.thegioididong.com/dong-ho-thong-minh
- [66] Thế Giới Di Động. Máy đổi trả Apple Watch. https://www.thegioididong.com/may-doi-tra/dong-ho-thong-minh-apple
- [67] Techwear.vn. Cảm biến nhịp tim Polar H10. https://techwear.vn/cam-bien-nhip-tim-polar-h10
- [68] Điện Máy Chợ Lớn. Cân sức khỏe Xiaomi Body Composition Scale S400. https://dienmaycholon.com/can-suc-khoe/can-suc-khoe-xiaomi-body-composition-scale-s400-bhr7793gl
- [69] Apple. Apple Watch SE 3 technical specifications. https://www.apple.com/apple-watch-se-3/specs/
- [70] Garmin. Connect Developer Program overview. https://developer.garmin.com/gc-developer-program/overview/
- [71] Garmin. Personal API FAQ. https://developer.garmin.com/gc-developer-program/personal/personal-faq/
- [72] Garmin. Personal API Swagger docs. https://developer.garmin.com/gc-developer-program/personal/swagger-docs/
- [73] DC Rainmaker. Garmin Connect API revamps Connect Developer program (10/2026). https://www.dcrainmaker.com/2026/10/garmin-connect-api-revamps-connect-developer.html
- [74] Gadgets & Wearables. Garmin Connect Personal API. https://gadgetsandwearables.com/2026/10/21/garmin-connect-personal-api-health-data-access/
- [75] Open Wearables. Garmin Connect Developer Program reopened. https://openwearables.io/blog/garmin-connect-developer-program-reopened
- [76] Polar. AccessLink API. https://www.polar.com/accesslink-api/
- [77] Oura. API v2 docs. https://cloud.ouraring.com/v2/docs
- [78] WHOOP. Developer docs. https://developer.whoop.com/docs/introduction
- [79] Withings. Public Health Data API overview. https://developer.withings.com/developer-guide/v3/integration-guide/public-health-data-api/public-health-data-api-overview/
- [80] MacRumors. Withings+ and Apple Health syncing (15/10/2026). https://www.macrumors.com/2026/10/15/withings-plus-apple-health-syncing/
- [81] coroslab/COROS-MCP. https://github.com/coroslab/coros-mcp
- [82] Google. Google Health API. https://developers.google.com/health
- [83] Huawei. Health Kit application qualification description. https://developer.huawei.com/consumer/en/doc/HMSCore-Guides/application-qualification-description-0000001425636570
- [84] ShawnDiego/HealthMi. https://github.com/ShawnDiego/HealthMi
- [85] Strava. API Policy (2026). https://www.strava.com/legal/api_policy
- [86] Strava. Rate limits. https://developers.strava.com/docs/rate-limits/
- [87] Strava. Getting started. https://developers.strava.com/docs/getting-started/
- [88] Terra. Pricing. https://tryterra.co/pricing
- [89] Junction. Pricing. https://www.junction.com/pricing
- [90] ROOK. Pricing. https://tryrook.io/pricing/
- [91] Sahha. Pricing. https://sahha.ai/pricing
- [92] Spike. Pricing. https://www.spikeapi.com/pricing
- [93] Thryve. Pricing. https://www.thryve.health/pricing
- [94] the-momentum/open-wearables. https://github.com/the-momentum/open-wearables
- [95] the-momentum/open_wearables_ios_sdk. https://github.com/the-momentum/open_wearables_ios_sdk
- [96] Open Wearables. SyncRequest schema. https://github.com/the-momentum/open-wearables/blob/main/backend/app/schemas/providers/mobile_sdk/sync_request.py
- [97] Fuller D, Colwell E, Low J, et al. Reliability and Validity of Commercially Available Wearable Devices for Measuring Steps, Energy Expenditure, and Heart Rate: Systematic Review. JMIR mHealth uHealth. 2020;8(9):e18694. https://doi.org/10.2196/18694
- [98] Yun JH, Ko JM, Lee TH. Criterion Validity of Smartwatches for Measuring Heart Rate and Energy Expenditure During Resistance Exercise. Bioengineering. 2026;13(10):1099. https://doi.org/10.3390/bioengineering13101099
- [99] Hernando D, Roca S, Sancho J, Alesanco A, Bailón R. Validation of the Apple Watch for Heart Rate Variability Measurements during Relax and Mental Stress in Healthy Subjects. Sensors. 2018;18(8):2619. https://doi.org/10.3390/s18082619
- [100] Dial MB, Hollander ME, Vatne EA, et al. Validation of nocturnal resting heart rate and heart rate variability in consumer wearables. Physiol Rep. 2025;13(16):e70527. https://doi.org/10.14814/phy2.70527
- [101] Lambe R, O'Grady B, Baldwin M, Doherty C. Investigating the accuracy of Apple Watch VO2 max measurements: A validation study. PLOS ONE. 2025;20(5):e0323741. https://doi.org/10.1371/journal.pone.0323741
- [102] Chinoy ED, Cuellar JA, Huwa KE, et al. Performance of seven consumer sleep-tracking devices compared with polysomnography. Sleep. 2021;44(5):zsaa291. https://doi.org/10.1093/sleep/zsaa291
- [103] Concheiro-Moscoso P, Groba B, Alvarez-Estevez D, et al. Quality of Sleep Data Validation From the Xiaomi Mi Band 5 Against Polysomnography: Comparison Study. J Med Internet Res. 2023;25:e42073. https://doi.org/10.2196/42073
- [104] Frija-Masson J, Mullaert J, Vidal-Petiot E, et al. Accuracy of Smart Scales on Weight and Body Composition: Observational Study. JMIR mHealth uHealth. 2021;9(4):e22487. https://doi.org/10.2196/22487
- [105] Apple. HKObject.uuid. https://developer.apple.com/documentation/healthkit/hkobject/uuid
- [106] Cloudflare. Workers limits. https://developers.cloudflare.com/workers/platform/limits/
- [107] kingstinct/react-native-healthkit. https://github.com/kingstinct/react-native-healthkit
- [108] Apple. App Review Guidelines. https://developer.apple.com/app-store/review/guidelines/
- [109] MDN browser-compat-data. https://unpkg.com/@mdn/browser-compat-data/data.json
- [110] caniuse full data. https://raw.githubusercontent.com/Fyrd/caniuse/main/fulldata-json/data-2.0.json
- [111] WebKit. Web Push for Web Apps on iOS and iPadOS. https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- [112] WebKit. Meet Declarative Web Push. https://webkit.org/blog/16535/meet-declarative-web-push/
- [113] WebKit. WebKit Features in Safari 18.4. https://webkit.org/blog/16574/webkit-features-in-safari-18-4/
- [114] WebKit. WebKit Features in Safari 26.0. https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
- [115] WebKit. WebKit Features for Safari 26.2. https://webkit.org/blog/17640/webkit-features-for-safari-26-2/
- [116] WebKit. WebKit Features for Safari 26.4. https://webkit.org/blog/17862/webkit-features-for-safari-26-4/
- [117] WebKit. WebKit Features for Safari 27.0. https://webkit.org/blog/18325/webkit-features-for-safari-27-0/
- [118] WebKit. New WebKit Features in Safari 13. https://webkit.org/blog/9674/new-webkit-features-in-safari-13/
- [119] WebKit. WebKit Features in Safari 18.0. https://webkit.org/blog/15865/webkit-features-in-safari-18-0/
- [120] Apple. Sending web push notifications in web apps and browsers. https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
- [121] WebKit Bugzilla 225298 (SpeechRecognition trong web app ở Màn hình chính). https://bugs.webkit.org/show_bug.cgi?id=225298
- [122] WebKit standards-positions #267 (Vibration API). https://github.com/WebKit/standards-positions/issues/267
- [123] W3C. Geolocation. https://www.w3.org/TR/geolocation/
- [124] W3C. Screen Wake Lock API. https://www.w3.org/TR/screen-wake-lock/
- [125] firt.dev. iOS PWA notes. https://firt.dev/notes/pwa-ios/
- [126] WebKit. Updates to Storage Policy. https://webkit.org/blog/14403/updates-to-storage-policy/
- [127] WebKit. Tracking Prevention in WebKit. https://webkit.org/tracking-prevention/
- [128] WebKit Bugzilla 280394 (Persist permissions for getUserMedia). https://bugs.webkit.org/show_bug.cgi?id=280394
- [129] readium/speech. https://github.com/readium/speech
- [130] Apple. iOS feature availability. https://www.apple.com/ios/feature-availability/
- [131] WebKit Bugzilla 198277 (audio khi web app ở nền). https://bugs.webkit.org/show_bug.cgi?id=198277
- [132] astashov/liftosaur. https://github.com/astashov/liftosaur
- [133] Apple. Sending notification requests to APNs. https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
- [134] Apple. iPhone 17 technical specifications. https://www.apple.com/iphone-17/specs/
- [135] TensorFlow.js. pose-detection. https://github.com/tensorflow/tfjs-models/tree/master/pose-detection
- [136] Google AI Edge. MediaPipe Pose Landmarker. https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
- [137] App Store. Bluefy – Web BLE Browser. https://apps.apple.com/us/app/bluefy-web-ble-browser/id1492822055
- [138] WebKit Bugzilla 254545 (Wake Lock trong Home Screen Web Apps). https://bugs.webkit.org/show_bug.cgi?id=254545
- [139] tijnjh/ios-haptics. https://github.com/tijnjh/ios-haptics
- [140] Sec-ant/barcode-detector. https://github.com/Sec-ant/barcode-detector
- [141] Apple. HKLiveWorkoutBuilder. https://developer.apple.com/documentation/healthkit/hkliveworkoutbuilder
- [142] Apple. AirPods User Guide: track heart rate during workouts (AirPods Pro 3). https://support.apple.com/guide/airpods/track-heart-rate-workouts-airpods-pro-3-dev1b40fb47d/web
- [143] DC Rainmaker. AirPods Pro 3 in-depth sports and fitness review. https://www.dcrainmaker.com/2025/09/airpods-pro-3-in-depth-sports-fitness-review.html
- [144] Apple. iPhone User Guide: start a workout in Fitness. https://support.apple.com/guide/iphone/start-a-workout-in-fitness-iph8475d8510/ios
- [145] Apple. Configuring background execution modes. https://developer.apple.com/documentation/xcode/configuring-background-execution-modes
- [146] Apple. AlarmKit. https://developer.apple.com/documentation/alarmkit
- [147] Apple. Scheduling a notification locally from your app. https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app
- [148] Apple. UNNotificationSound. https://developer.apple.com/documentation/usernotifications/unnotificationsound
- [149] Apple. Displaying live data with Live Activities. https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities
- [150] Apple. CLBackgroundActivitySession. https://developer.apple.com/documentation/corelocation/clbackgroundactivitysession-3mzv3
- [151] Apple. WorkoutKit. https://developer.apple.com/documentation/workoutkit
- [152] Apple. Apple Watch User Guide: create a custom workout. https://support.apple.com/guide/watch/create-a-custom-workout-apd66fcd5c5c/watchos
- [153] Apple. Supported capabilities (iOS). https://developer.apple.com/help/account/reference/supported-capabilities-ios
- [154] Apple. Developer account overview (compare memberships). https://developer.apple.com/support/compare-memberships/
- [155] Apple. What's included in the Apple Developer Program. https://developer.apple.com/programs/whats-included/
- [156] Apple. TestFlight overview. https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/
- [157] kingstinct/react-native-healthkit, issue #107. https://github.com/kingstinct/react-native-healthkit/issues/107
- [158] kingstinct/react-native-healthkit, issue #365. https://github.com/kingstinct/react-native-healthkit/issues/365
- [159] Cap-go/capacitor-health. https://github.com/Cap-go/capacitor-health
- [160] mley/capacitor-health. https://github.com/mley/capacitor-health
- [161] pub.dev. health. https://pub.dev/packages/health
- [162] carp-dk/carp-health-flutter, issue #521. https://github.com/carp-dk/carp-health-flutter/issues/521
- [163] kvs-coder/health_kit_reporter. https://github.com/kvs-coder/health_kit_reporter
- [164] Expo. expo-widgets. https://docs.expo.dev/versions/latest/sdk/widgets/
- [165] Expo. Internal distribution. https://docs.expo.dev/build/internal-distribution/
- [166] ionic-team/capacitor releases. https://github.com/ionic-team/capacitor/releases
- [167] ionic-team/capacitor, issue #8607. https://github.com/ionic-team/capacitor/issues/8607
- [168] Capacitor. Configuration. https://capacitorjs.com/docs/config
- [169] Flutter. Breaking change: UISceneDelegate. https://docs.flutter.dev/release/breaking-changes/uiscenedelegate
- [170] Flutter. Stable CHANGELOG. https://github.com/flutter/flutter/blob/stable/CHANGELOG.md
- [171] Flutter. WebAssembly support. https://docs.flutter.dev/platform-integration/web/wasm
- [172] Apple. TN3187: Migrating to the UIKit scene-based life cycle. https://developer.apple.com/documentation/technotes/tn3187-migrating-to-the-uikit-scene-based-life-cycle
- [173] the-momentum/open_wearables_health_sdk, PR #64. https://github.com/the-momentum/open_wearables_health_sdk/pull/64
- [174] callstackincubator/voltra. https://github.com/callstackincubator/voltra
- [175] npm. capacitor-live-activities. https://www.npmjs.com/package/capacitor-live-activities
- [176] npm. react-native-workouts. https://www.npmjs.com/package/react-native-workouts
- [177] npm. capacitor-workoutkit. https://www.npmjs.com/package/capacitor-workoutkit
- [178] pub.dev. flutter_workoutkit. https://pub.dev/packages/flutter_workoutkit
- [179] pub.dev. apple_vision_pose_3d. https://pub.dev/packages/apple_vision_pose_3d
- [180] istornz/live_activities. https://github.com/istornz/live_activities
- [181] Apple. Identifying 3D human body poses in images. https://developer.apple.com/documentation/vision/identifying-3d-human-body-poses-in-images
- [182] Next.js. Static Exports. https://nextjs.org/docs/app/guides/static-exports
- [183] Next.js. Progressive Web Apps. https://nextjs.org/docs/app/guides/progressive-web-apps
- [184] serwist/serwist. https://github.com/serwist/serwist
- [185] vite-pwa/vite-plugin-pwa. https://github.com/vite-pwa/vite-plugin-pwa
- [186] React Router. SPA mode. https://reactrouter.com/how-to/spa
- [187] TanStack Router, discussion #3394. https://github.com/TanStack/router/discussions/3394
- [188] Konsta UI. Release notes. https://konstaui.com/release-notes
- [189] Ionic. Announcing Ionic Framework 9. https://ionic.io/blog/announcing-ionic-framework-9
- [190] leeoniya/uPlot. https://github.com/leeoniya/uPlot
- [191] recharts/recharts. https://github.com/recharts/recharts
- [192] Expo. Progressive web apps. https://docs.expo.dev/guides/progressive-web-apps/
- [193] honojs/hono. https://github.com/honojs/hono
- [194] drizzle-team/drizzle-orm. https://github.com/drizzle-team/drizzle-orm
- [195] web-push-libs/web-push. https://github.com/web-push-libs/web-push
- [196] Supabase. Pricing. https://supabase.com/pricing
- [197] Neon. Pricing. https://neon.com/pricing
- [198] Cloudflare. Workers pricing. https://developers.cloudflare.com/workers/platform/pricing/
- [199] Cloudflare. D1 pricing. https://developers.cloudflare.com/d1/platform/pricing/
- [200] Cloudflare. R2 pricing. https://developers.cloudflare.com/r2/pricing/
- [201] Firebase. Pricing. https://firebase.google.com/pricing
- [202] Convex. Pricing. https://www.convex.dev/pricing
- [203] Turso. Pricing. https://turso.tech/pricing
- [204] Hetzner. Cloud. https://www.hetzner.com/cloud/
- [205] Supabase. Edge Functions limits. https://supabase.com/docs/guides/functions/limits
- [206] PocketBase. https://pocketbase.io
- [207] google-ai-edge/mediapipe. https://github.com/google-ai-edge/mediapipe
- [208] flutter_blue_plus LICENSE. https://github.com/chipweinberger/flutter_blue_plus/blob/master/LICENSE.md
- [209] powersync-ja/powersync-service. https://github.com/powersync-ja/powersync-service
- [210] LuatVietnam. Law on Personal Data Protection No. 91/2025/QH15. https://english.luatvietnam.vn/dan-su/law-on-personal-data-protection-law-no-91-2025-qh15-405135-d1.html
- [211] dexie/Dexie.js. https://github.com/dexie/Dexie.js
- [212] Dexie Cloud. Pricing. https://dexie.org/cloud/pricing
- [213] PowerSync. Pricing. https://powersync.com/pricing
- [214] Zero (Rocicorp). Connection docs. https://zero.rocicorp.dev/docs/connection
- [215] Electric. Writes guide. https://electric.ax/docs/sync/guides/writes
- [216] RxDB. Premium. https://rxdb.info/premium/
- [217] powersync-ja/powersync-js, issue #808. https://github.com/powersync-ja/powersync-js/issues/808
- [218] Apple. Inspecting iOS and iPadOS (Safari developer tools). https://developer.apple.com/documentation/safari-developer-tools/inspecting-ios
- [219] Tailscale. Tailscale Serve. https://tailscale.com/kb/1312/serve
- [220] Cloudflare. Quick Tunnels (TryCloudflare). https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/
- [221] ngrok. Pricing. https://ngrok.com/pricing
- [222] FiloSottile/mkcert. https://github.com/FiloSottile/mkcert
- [223] Apple. Enabling Developer Mode on a device. https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device
- [224] Apple. Configuring HealthKit access. https://developer.apple.com/documentation/xcode/configuring-healthkit-access
- [225] Apple. CustomWorkout. https://developer.apple.com/documentation/workoutkit/customworkout
- [226] iTunes lookup. Xcode (Mac App Store). https://itunes.apple.com/lookup?id=497799835&country=us&entity=macSoftware
- [227] Bitrise. Xcode app size reduction in 26.0 beta 5. https://bitrise.io/blog/post/xcode-app-size-reduction-in-26-0-beta-5
- [228] dev.to. Where 51 GB of Xcode simulator storage went on my Mac. https://dev.to/chamav/where-51-gb-of-xcode-simulator-storage-went-on-my-mac-4a99
- [229] MacPaw. Why is Xcode so big. https://macpaw.com/how-to/why-xcode-so-big
- [230] decruft. Xcode taking up space on Mac. https://decruft.app/blog/xcode-taking-up-space-mac
- [231] Node.js. Release schedule. https://raw.githubusercontent.com/nodejs/Release/main/schedule.json
- [232] Node.js. Distribution index. https://nodejs.org/dist/index.json
- [233] Flutter. macOS releases. https://storage.googleapis.com/flutter_infra_release/releases/releases_macos.json
- [234] CocoaPods. CocoaPods Trunk Read-only Plan. https://blog.cocoapods.org/CocoaPods-Specs-Repo/
- [235] Supabase. Local development with the CLI. https://supabase.com/docs/guides/local-development/cli/getting-started
- [236] Capacitor. Environment setup. https://capacitorjs.com/docs/getting-started/environment-setup
- [237] Xiaomi. Support article KA-12890. https://www.mi.com/global/support/article/KA-12890/
- [238] TrainConstant. Amazfit/Zepp and Apple Health. https://trainconstant.com/blog/amazfit-zepp-apple-health
- [239] Apple Support. Article 120277 (Apple Watch Series 12/Ultra 4: heart rate and Recovery HRV). https://support.apple.com/en-us/120277
- [240] Garmin. Forerunner 165 Owner's Manual: HRV Status. https://www8.garmin.com/manuals/webhelp/GUID-607F08F6-33FC-40BF-9727-84E54043D82D/EN-US/GUID-9282196F-D969-404D-B678-F48A13D8D0CB.html
- [241] WebKit. WebKit Features for Safari 26.5. https://webkit.org/blog/17938/webkit-features-for-safari-26-5/
- [242] dev.to. Running Supabase locally without Docker in 2026: 3 options compared. https://dev.to/mark_fa/running-supabase-locally-without-docker-in-2026-3-options-compared-1fcg
