# 4. Lớp AI: PT ảo, phân tích ảnh cơ thể, form check bằng camera, ghi nhật ký ăn bằng AI

> Số liệu tính đến 2026-10-27. Nội dung chỉ dựa trên bộ tài liệu nghiên cứu đã qua kiểm chứng đối kháng. Chỗ nào nhận định gốc bị sửa sau kiểm chứng được ghi "(đã hiệu chỉnh)"; chỗ nào chưa xác minh được ghi "(chưa kiểm chứng)". Quy ước số: dấu chấm là dấu thập phân (như trong công thức), dấu cách ngăn hàng nghìn. Giá API, điều khoản và phiên bản thư viện thay đổi nhanh, cần kiểm tra lại trước khi triển khai.

## 4.0 Tóm tắt

Lớp AI nên tuân theo một hợp đồng đơn giản: mọi con số người dùng nhìn thấy (năng lượng, macro, khối lượng tập, tiến độ tải, cờ hồi phục, vòng đo, % mỡ) đều do một engine tất định hoặc cơ sở dữ liệu tạo ra; LLM chỉ giải thích, cá nhân hoá lời lẽ, chọn trong danh sách đã lọc sẵn và trò chuyện thông qua tool. Camera được dùng cho những phép đo lặp lại được và so với chính người tập (đếm rep, độ sâu, biên độ, căn chỉnh ảnh tiến độ), không dùng để "chấm điểm" cơ thể.

| Tính năng | Kết luận | Lý do chính |
|---|---|---|
| PT ảo dạng chat | Làm được: một agent dùng tool chạy ở server trên kho dữ liệu đã chuẩn hoá; engine giữ mọi con số | LLM tính số trong văn bản kém hơn hẳn khi tính qua code hoặc tool [1] |
| Lên kế hoạch tập và thực đơn | Làm được, nhưng cấu trúc, volume, tiến độ và khẩu phần do engine quyết | Kế hoạch do LLM sinh hợp lý nhưng chung chung; thực đơn hụt năng lượng [2, 3] |
| Ghi bữa ăn bằng văn bản | Làm được: LLM tách món và khẩu phần, cơ sở dữ liệu thực phẩm tính dinh dưỡng | Năng lượng trên 100 g ước khá tốt, vi chất kém [4] |
| Ghi bữa ăn bằng ảnh | Làm được có điều kiện: model đề xuất món và khoảng khẩu phần, người dùng xác nhận | Nhận diện món tốt, khẩu phần sai trung bình 22–30% mỗi bữa với một ảnh [5, 6] |
| % mỡ từ ảnh cơ thể | Không dùng làm con số chính | Sai số cá nhân RMSE khoảng 3–6 điểm %; chưa có kiểm chứng nào cho LLM tổng quát [7, 8] |
| Ảnh tiến độ | Làm được: chụp có hướng dẫn, mã hoá, giữ trên máy, căn chỉnh tự động | Chỉ diễn giải được thay đổi thô khi điều kiện chụp cố định [9] |
| Đếm rep, form check | Làm được: đếm rep, độ sâu và biên độ so với rep của chính người tập; phải đo fps trên iPhone thật ngày đầu | Góc khớp lặp lại tốt nhưng có thể lệch xa so với phòng lab [10] |
| Đo vận tốc thanh tạ (VBT) bằng camera | Hoãn | Ngay cả app native chuyên dụng cũng có độ tin cậy rất khác nhau [11] |
| Chi phí LLM | Khoảng 5–30 USD/tháng cho một người dùng nặng | Tuỳ tầng model và độ dài ngữ cảnh (mục 4.4) |

## 4.1 Nguyên tắc nền: engine tính số, LLM giải thích

### 4.1.1 Bằng chứng về LLM và con số

Nghiên cứu PHIA của Google (Merrill và cộng sự, Nature Communications 17:1143, xuất bản 2026-01-12) là bằng chứng trực tiếp nhất [1]. Nhóm tác giả dùng Gemini 1.0 Ultra trên dữ liệu wearable tổng hợp (sinh từ dữ liệu ẩn danh của Google) và chấm tự động 4000 câu hỏi khách quan dạng số, tính là đúng khi khớp tới hai chữ số. Độ chính xác: suy luận số ngay trong văn bản 22%; prompt chain-of-thought tuỳ biến trên GPT-4 53.6%; sinh code một lượt (không phản tư, không web search) 74%; agent PHIA (sinh code lặp kiểu ReAct cộng web search) 84%. Phần đánh giá chuyên gia 650 giờ chỉ áp dụng cho 172 câu hỏi mở, và "83% đánh giá tích cực" nghĩa là được chấm từ mức "Fair" (3 trên thang Likert) trở lên (đã hiệu chỉnh: bản tóm tắt ban đầu gộp hai loại đánh giá; hai con số 74% và 22% nằm trong toàn văn, Fig. 1a, không nằm trong abstract). Hạn chế: chỉ một model nền nay đã cũ; toàn bộ tác giả là nhân viên Alphabet và nghiên cứu do Google tài trợ; với câu hỏi min, max, trung bình đơn giản, ưu thế của PHIA so với sinh code gần như bằng không.

Bằng chứng năm 2026 thu hẹp khoảng cách nhưng không xoá nó. HealthLoopQA (arXiv 2609.06976, 09/2026) so prompting trực tiếp với agent chạy Python trên Gemini 3.1 Flash, GPT-5.4 và Claude Sonnet 4.6: agent vẫn hơn (với Gemini, từ 43.7 lên 65.8 trên dữ liệu mô phỏng và từ 64.6 lên 78.5 trên dữ liệu thật), nhưng mọi model vẫn yếu ở suy luận theo thời gian, và ở vài bài dự đoán thực tế thì prompting trực tiếp lại tốt hơn [12]. Một nghiên cứu cùng tháng (arXiv 2609.24107, DeepSeek-V4-pro) thấy tra một giá trị đơn trong ngữ cảnh đạt 97.9%, gần bằng agent dùng tool (98.3%) [13]; BALMS (arXiv 2608.27219) ghi nhận chain-of-thought không bảo đảm đúng số [14]. Kết luận (đã hiệu chỉnh): nói "LLM không tin được với mọi con số" là quá mức; với tổng hợp, thống kê và tính toán nhiều bước, bắt buộc tính qua engine hoặc tool là một lựa chọn thiết kế có cơ sở vững, không phải một sự thật đã đo cho mọi model hiện nay. Lựa chọn này còn có lợi riêng: con số kiểm thử được, giải thích được và không đổi khi đổi model.

Các nghiên cứu về chương trình tập do LLM sinh (đều nhỏ, do chuyên gia chấm, dùng model đời cũ) cho cùng một bức tranh. Washif 2024 (GPT-3.5/4, chương trình 12 tuần) thấy tham số hợp lý theo NSCA nhưng chương trình cho nam và nữ "tương tự một cách khách quan" và cần chuyên gia tinh chỉnh (đã hiệu chỉnh: không phải giống hệt) [15]. Dergaa 2024 (GPT-4, 5 hồ sơ có bệnh lý) thấy kế hoạch an toàn nhưng thiếu chính xác, đặt an toàn lên trên hiệu quả và tiến độ thích ứng kém [2]. Zaleski 2024 (26 nhóm bệnh lý) chấm 41.2% đầy đủ, 90.7% chính xác; 8/15 chỗ sai (53%) liên quan sàng lọc trước khi tập; độ khó đọc ở mức đại học (FKGL 13.7) [16]. Havers 2025a (12 huấn luyện viên chấm GPT-4 và Gemini) thấy độ tái lập cao (27/28 mục không khác biệt) và prompt chi tiết cho chất lượng cao hơn [17]; Havers 2025b (10 huấn luyện viên, 27 tiêu chí) đánh giá chất lượng ở mức trung bình và cần chuyên gia giám sát [18].

Với dinh dưỡng, Ponzo 2024 (ChatGPT-3.5) thấy mức phù hợp từ 55.5% (sarcopenia) đến 73.3% (gan nhiễm mỡ) và lời khuyên mâu thuẫn khi nhiều bệnh chồng lên nhau [19]. Papastratis 2024 kết luận thực đơn cho người bệnh mạn tính cần chuyên gia hoặc hệ dựa tri thức giám sát [20]. Mundi 2026 so 4 LLM với 5 chuyên gia dinh dưỡng có đăng ký (RDN): LLM lập thực đơn dưới 1 phút so với trung bình 44 phút, nhưng đạt tỷ lệ năng lượng yêu cầu thấp hơn thực đơn của RDN; độ chính xác protein tổng thể không khác, riêng ca bệnh thận mạn thì LLM hụt protein [3]. Haman 2024 thấy 97% giá trị năng lượng ChatGPT đưa ra nằm trong ±40% so với USDA và từng bữa trong thực đơn ngày nằm trong ±30% so với giá trị USDA (đã hiệu chỉnh: so với USDA, không phải so với giới hạn calo); tác giả gọi kết quả là "khá chính xác", còn nhận định "quá rộng để theo dõi khẩu phần" là cách đọc của dự án này [21].

### 4.1.2 Hợp đồng thiết kế

- Engine là các hàm thuần có unit test; analytics toolbox trả về số kèm đơn vị và `formula_id`.
- LLM chỉ chọn ID trong danh sách đã lọc (`exercise_id`, `food_id`) qua structured output, điều chỉnh trong biên engine cho phép và viết lời giải thích tiếng Việt.
- Mọi đề xuất thay đổi kế hoạch đi qua `check_proposal_safety` rồi chờ người dùng duyệt.
- Validator nguồn gốc số (numeric provenance) chạy sau mỗi lần sinh văn bản:
  1. Mọi tool của engine và analytics trả số kèm đơn vị và `formula_id`.
  2. Trích các token số trong câu trả lời (xử lý cả dấu phẩy thập phân kiểu Việt và đơn vị).
  3. Chấp nhận một số nếu nó khớp (trong dung sai làm tròn) với một giá trị trong output tool của lượt đó, trong tin nhắn người dùng, hoặc trong whitelist (ngày tháng, số đếm như "3 hiệp", số 115).
  4. Nếu không, thử lại một lần với system message liệt kê các số vi phạm; nếu vẫn sai thì thay bằng giá trị engine hoặc bỏ câu đó và ghi log `provenance_violation`.
  5. Cổng phát hành: tỷ lệ lượt có vi phạm dưới 1%.

  Đây là heuristic kỹ thuật, không phải thuật toán đã công bố; động cơ của nó là kết quả PHIA [1].

## 4.2 Kiến trúc tham chiếu cho PT ảo

### 4.2.1 Ràng buộc dữ liệu đầu vào

Một web app hoặc PWA trong Safari không đọc được Apple Health. HealthKit là framework native cho iOS, iPadOS, Mac Catalyst, macOS, visionOS và watchOS, không có web API, REST API hay luồng OAuth [22, 23, 24]. Dữ liệu chỉ tới được server qua: (a) app native hoặc wrapper có entitlement HealthKit, ví dụ app Flutter tối giản dùng SDK của Open Wearables (MIT) [25]; (b) automation Shortcuts (Find Health Samples rồi Get Contents of URL); (c) app Health Auto Export POST JSON hoặc CSV tới REST endpoint [26], trong đó xuất nền tự động cần gói Premium (1.99 USD/tháng, 6.99 USD/năm hoặc 24.99 USD trọn đời, dùng thử 7 ngày) [27]; (d) file export.xml xuất thủ công. Cách (b) và (c) chỉ chạy khi iPhone đang mở khoá. Vì vậy lớp AI không bao giờ phụ thuộc HealthKit trực tiếp: nó chạy ở server trên kho dữ liệu đã chuẩn hoá thành số liệu tổng hợp theo ngày. Quyết định PWA hay native được phân tích ở phần khác của báo cáo.

### 4.2.2 Thành phần và tool

Google chia coach sức khoẻ của mình thành ba vai: điều phối hội thoại, agent khoa học dữ liệu (lấy và phân tích chuỗi thời gian bằng code) và agent chuyên gia miền (lập và điều chỉnh kế hoạch) [28, 29]; mã khung PHA được công bố theo Apache-2.0 [30]. Anthropic khuyên dùng workflow đơn giản nhất chạy được [31]. Đề xuất: giữ ba vai đó dưới dạng ba nhóm tool của một agent duy nhất, không dựng hệ đa agent; chỉ thêm một lượt "critic" cho các thay đổi kế hoạch.

| # | Thành phần (trên VPS) | Nội dung |
|---|---|---|
| 1 | Ingestion | Open Wearables hoặc app đồng bộ tối giản; dự phòng XML hoặc Health Auto Export |
| 2 | Postgres + Drizzle | profile, số liệu ngày, buổi tập và set, nhật ký bữa ăn (`food_id`, gram, nguồn, độ tin cậy, `user_confirmed`), chỉ số cơ thể, tham chiếu ảnh đã mã hoá, kế hoạch có phiên bản, checklist, memory facts, thẻ bằng chứng, transcript, trace đánh giá |
| 3 | Engine tất định | hàm thuần có test: năng lượng, macro, volume, tiến độ, readiness, cổng an toàn |
| 4 | Analytics toolbox | tổng hợp, baseline cá nhân, xu hướng; tuỳ chọn SQL chỉ đọc có giới hạn số dòng và thời gian |
| 5 | LLM gateway | router, bộ ghép prompt theo cache, tool runner, validator schema và số, bộ lọc an toàn trước và sau, đồng hồ chi phí, tracing; adapter để đổi nhà cung cấp theo từng route |
| 6 | Workflows | ghi bữa ăn (ảnh, văn bản), ghi buổi tập, chat (tối đa khoảng 6 tool call mỗi lượt), bản tin buổi sáng chạy đêm qua Batch, check-in Chủ nhật (cron), sinh lại kế hoạch, trích memory sau phiên, chuyển tuyến an toàn |
| 7 | Thư viện bằng chứng | thẻ bằng chứng trả về dạng `search_result` (mục 4.5) |
| 8 | Thông báo | Web Push cho PWA đã thêm vào màn hình chính (iOS 16.4 trở lên) [32] hoặc APNs nếu native |
| 9 | Eval harness | mục 4.6 |

| Nhóm tool | Tool | Quy tắc |
|---|---|---|
| Đọc | `get_user_context`, `get_daily_summaries`, `get_baseline_stats`, `query_metrics` (tuỳ chọn `run_readonly_sql` có giới hạn), `get_training_history`, `get_nutrition_history`, `get_current_plan`, `get_today_checklist`, `search_foods`, `search_exercises`, `get_evidence` | chỉ đọc |
| Tính (engine) | `compute_energy_targets`, `compute_meal_nutrients`, `scale_meal_to_target`, `generate_training_week`, `evaluate_progression`, `compute_readiness`, `weekly_review_metrics`, `check_proposal_safety` | trả số kèm `formula_id` |
| Ghi (cần xác nhận) | `log_meal_draft`, `confirm_meal`, `log_workout_sets`, `set_checklist_item`, `propose_plan_change` (chờ người dùng duyệt), `save_memory_fact`, `schedule_nudge`, `escalate_safety` | không tool nào được đổi ngưỡng an toàn hay chạy code có truy cập mạng |

Thứ tự xây dựng: engine và mô hình dữ liệu; workflow ghi bữa ăn và buổi tập; chat agent với tool đọc và tính; check-in tuần; cuối cùng là nudge.

### 4.2.3 Kế hoạch tập, thực đơn và readiness: engine giữ khung

Cấu trúc chương trình, volume và tiến độ tải lấy từ template của engine. LLM chọn bài từ danh sách đã lọc theo chống chỉ định, điều chỉnh trong biên engine cho phép và giải thích bằng tiếng Việt dễ hiểu; ngữ cảnh đưa vào là một gói có cấu trúc gọn (mục tiêu, lịch sử, dụng cụ, chấn thương, readiness), vì prompt dày thông tin cho kế hoạch tốt hơn [17]. Danh mục bài có thể khởi đầu từ free-exercise-db (Unlicense, hơn 800 bài; chỉ có tiếng Anh nên cần thêm tên tiếng Việt; nguồn gốc ảnh chưa được ghi nhận nên chỉ dùng phần chữ) [33]. Với thực đơn, LLM đề xuất món từ cơ sở dữ liệu món Việt, còn engine dùng solver co giãn khẩu phần để đạt mục tiêu kcal và protein, và từ chối kế hoạch lệch quá dung sai (ví dụ ±5% kcal, protein không thấp hơn mục tiêu) [3].

Engine cũng tạo cờ readiness từ baseline cá nhân: với mỗi chỉ số (HRV theo thiết bị, nhịp tim nghỉ, thời lượng ngủ) tính z = (giá trị hôm nay − trung bình 28 ngày) / độ lệch chuẩn 28 ngày, cần ít nhất 14 ngày hợp lệ, đảo dấu với nhịp tim nghỉ; điểm tổng hợp là trung bình các z; cờ "giảm cường độ" bật khi điểm tổng hợp ≤ −1.5 hai ngày liên tiếp hoặc một z bất kỳ ≤ −2, và tắt sau một ngày bình thường. Đây là heuristic chưa được kiểm chứng lâm sàng; Google và Apple cũng diễn giải dữ liệu theo baseline cá nhân [28, 34]. Engine biến cờ thành điều chỉnh kế hoạch (ví dụ hạ RPE mục tiêu); LLM chỉ giải thích.

### 4.2.4 Check-in tuần và memory

Check-in tuần chạy bằng cron lúc 19:00 Chủ nhật (giờ Việt Nam): (1) `weekly_review_metrics` tính tỷ lệ tuân thủ, số buổi, volume theo nhóm cơ, xu hướng e1RM, đường trung bình động của cân nặng, năng lượng trung bình so với mục tiêu, giấc ngủ và HRV so với baseline, và điểm SRBAI mỗi tháng; (2) một lượt gọi model mạnh viết tóm tắt tiếng Việt và tối đa 3 lệnh `propose_plan_change` kèm `evidence_ids`; (3) `check_proposal_safety` kiểm từng đề xuất; (4) người dùng duyệt hoặc từ chối trên UI, thay đổi được duyệt tạo phiên bản kế hoạch mới; (5) tóm tắt được lưu làm memory cho tuần sau. Vòng này hiện thực các kỹ thuật thay đổi hành vi (BCT) 1.5/1.7 (xem lại mục tiêu) và 2.2/2.7 (phản hồi) [35].

Ảnh cơ thể không đi vào check-in. Thiết kế coach ban đầu trong tài liệu nghiên cứu có gửi 3 ảnh cơ thể mỗi tuần cho LLM để "ghi chú định tính", trong khi nghiên cứu về ảnh cơ thể (mục 4.8) khuyên không bao giờ gửi ảnh cơ thể cho LLM. Hai nguồn mâu thuẫn và báo cáo này chọn không gửi. Phần chi phí tiết kiệm được không đáng kể (khoảng 32 nghìn token mỗi tháng nếu mỗi check-in gửi ba ảnh 1200×1600 một lần, cỡ 0.13 USD trên Opus 5.5); lợi ích là quyền riêng tư, độ chính xác và tránh rủi ro nhận xét ngoại hình. Nếu thật sự muốn ghi chú định tính từ ảnh, có thể dùng model mở chạy cục bộ trên MacBook (mục 4.3.5), nhưng không bao giờ để nó đưa ra % mỡ.

Memory dùng một bảng facts có kiểu trong Postgres. Sau mỗi phiên, một model rẻ trích các fact ứng viên `{type: injury|equipment|schedule|preference|goal|medical_flag, value, source_message_id, confidence}`; sở thích rủi ro thấp được tự nhận, còn fact về sức khoẻ hay chấn thương phải được người dùng xác nhận. Mỗi fact có `valid_from` và `expires_at` (chấn thương mặc định 8 tuần trừ khi được gia hạn), được xác nhận lại hằng tháng, và người dùng xem, sửa, xoá được mọi fact. Các fact quan trọng nhất ghép thành một "profile card" không quá 1500 token. Memory tool của Claude (`memory_20250818`) chạy phía client nên dữ liệu vẫn nằm trong tay mình [36]; chưa cần mem0 (Apache-2.0) ở bản đầu [37].

### 4.2.5 Vòng thay đổi hành vi

| Thành phần | Bằng chứng | Thiết kế |
|---|---|---|
| Tự theo dõi kết hợp mục tiêu, kế hoạch hành động, phản hồi | Michie 2009 (122 đánh giá, N = 44 747): hiệu ứng gộp 0.31; kết hợp tự theo dõi với ít nhất một kỹ thuật control-theory khác đạt 0.42 so với 0.26 [35]; taxonomy BCT v1 có 93 kỹ thuật [38] | gắn mã BCT cho từng tính năng: 2.3/2.4 tự theo dõi (tự động từ wearable cộng ghi nhanh), 1.1/1.3 đặt mục tiêu, 1.4 kế hoạch "nếu… thì…", 2.2/2.7 phản hồi, 1.5/1.7 xem lại mục tiêu, 7.1 lời nhắc, 9.1 nguồn đáng tin (thẻ bằng chứng) |
| App và thiết bị đeo | Laranjo 2021 (28 RCT trong phân tích gộp, n = 7454): SDM 0.35, khoảng +1850 bước/ngày; tin nhắn và cá nhân hoá hiệu quả hơn [39]. Tong 2021 (31 can thiệp, n = 77 243): SDM 0.663; cá nhân hoá từ dữ liệu hệ thống thu tốt hơn dữ liệu tự khai (SDM 1.48); tác giả gọi bằng chứng là sơ bộ [40] | cá nhân hoá từ dữ liệu wearable trước, bảng hỏi sau |
| Chatbot | Singh 2023 (19 thử nghiệm, 74% chất lượng thấp): SMD số bước 0.28, MVPA 0.53, rau quả 0.59, chất lượng ngủ 0.50; ưu thế của can thiệp đa thành phần chỉ có ý nghĩa với giấc ngủ [41] | chat là kênh hợp lệ nhưng phải đi cùng theo dõi |
| Thói quen | Lally 2010: trung vị 66 ngày (18–254) tới mức tự động; bỏ lỡ một lần không làm hỏng quá trình; con số trung vị chỉ là ước lượng thô vì đường cong chỉ khớp tốt ở 39 người [42]. Singh 2024 (20 nghiên cứu, n = 2601, đa số nguy cơ sai lệch cao): trung vị 59–66 ngày (từ 4 nghiên cứu), dao động 4–335; thói quen buổi sáng và tự chọn mạnh hơn [43]. SRBAI có 4 câu đo mức tự động [44] | streak "dễ tha thứ"; người dùng tự chọn và neo thói quen (ưu tiên buổi sáng); đo SRBAI hằng tháng, giữ thói quen trên checklist tới khi điểm trung bình ≥ 5.5 trong hai tháng liền (heuristic) |
| Nudge đúng lúc (JITAI) | Khung JITAI gồm điểm quyết định, biến điều chỉnh, phương án can thiệp, luật quyết định, kết quả gần và xa [45]. HeartSteps (n = 44, 6 tuần): mọi gợi ý +14% số bước trong 30 phút sau (p = 0.06, không có ý nghĩa); gợi ý đi bộ +24% (59 bước, p = 0.02), lớn hơn lúc đầu rồi giảm dần; mức +66% ban đầu (167 bước) là của "bất kỳ gợi ý nào", không riêng gợi ý đi bộ (đã hiệu chỉnh); gợi ý chống ngồi lâu không có hiệu ứng [46] | điểm quyết định 07:00, 30 phút trước buổi tập và 20:30; tối đa 2 nudge/ngày, cách nhau ít nhất 3 giờ, có giờ yên lặng; gửi với xác suất 0.6 và ghi log ngẫu nhiên hoá để học template nào có tác dụng; xoay vòng nội dung |
| Phỏng vấn tạo động lực (MI) | Karve 2025 (15 nghiên cứu: 9 hệ dựa luật, 4 dựa LLM): 13/15 khả thi và chấp nhận được, chỉ 3/15 cho thay đổi hành vi có ý nghĩa [47]; Teferra 2026 đo mức GPT-4o khớp với phản hồi MI của nhà trị liệu [48] | dùng MI làm giọng điệu (câu hỏi mở, khẳng định, phản ánh, tóm tắt), không làm cơ chế chính |

### 4.2.6 Đối thủ và hướng khác biệt

Các coach AI lớn đã phủ phần "chat chung chung trên số bước và giấc ngủ" (theo công bố của nhà cung cấp). Google Health Coach (Gemini) phát hành toàn cầu từ 2026-05-19 trong gói Google Health Premium (9.99 USD/tháng hoặc 99 USD/năm), có hội thoại onboarding, kế hoạch tuần, ghi bữa bằng ảnh và gợi ý theo readiness và thời tiết [49, 50]. Health trong ChatGPT kết nối Apple Health cho người dùng Mỹ từ 18 tuổi [51]. Tích hợp Apple Health của Claude ra bản beta từ 01/2026 cho người dùng Pro/Max ở Mỹ [52]. Apple công bố (09/2026) app Health thiết kế lại với Apple Intelligence gồm điểm readiness 0–10, tab Insights, Health Age và đánh giá vận động bằng camera trên máy [34], sau khi thu hẹp kế hoạch dịch vụ coach riêng [53]. WHOOP Coach (GPT-4, 2023) và Oura Advisor (mọi thành viên từ 2025-03-31) gắn với thiết bị của họ [54, 55]. Phần lớn không nêu tình trạng ở Việt Nam hay chất lượng tiếng Việt. Vì vậy khác biệt của dự án nên đến từ: ghi ảnh món Việt được hiệu chỉnh theo chính người dùng; thẻ "vì sao có con số này" nối mỗi mục tiêu với công thức và bằng chứng; tiến độ tập tạ và ghi set ở phòng gym; thí nghiệm N-of-1 do analytics toolbox phân tích (ví dụ cà phê muộn so với giấc ngủ và HRV); checklist hằng ngày điều chỉnh theo readiness; buổi tập tính tới nóng ẩm ở Đà Nẵng; dữ liệu tự host.

## 4.3 Chọn mô hình và nhà cung cấp

### 4.3.1 Dòng Claude hiện tại

Bảng dưới lấy từ trang models và pricing chính thức ngày 2026-10-27 [56, 57]. Mọi model có context 1M token, output tối đa 128K, knowledge cutoff 06/2026, nhận ảnh và dùng được tool.

| Model ID | Input / output (USD/MTok) | Cache read | Batch | Ghi chú |
|---|---|---|---|---|
| `claude-fable-5-1` | 10 / 50 | 0.25 | – | bắt buộc lưu 30 ngày, không có ZDR, chậm hơn; không cần cho coaching |
| `claude-opus-5-5` | 4 / 20 | 0.20 (ghi cache 5 phút: 5; 1 giờ: 8) | 2 / 10 | adaptive thinking luôn bật, effort mặc định medium; không retire trước 2027-09-22 |
| `claude-sonnet-5-5` | 2 / 10 | 0.10 (ghi 2.50 / 4) | 1 / 5 | effort mặc định high; không retire trước 2027-09-28 |
| `claude-haiku-5-5` | 0.10 / 0.50 với prompt ≤ 100k token (0.50 / 2.50 nếu dài hơn) | 0.01 | 0.05 / 0.25 | effort mặc định medium; không retire trước 2027-10-07 |

Hai chi tiết ảnh hưởng chi phí: system prompt cho tool use thêm 286 token mỗi request trên các model 5.5, và tokenizer dùng từ Claude 4.7 sinh nhiều hơn khoảng 30% token so với model cũ cho cùng một đoạn văn [57].

### 4.3.2 Ràng buộc API ảnh hưởng thiết kế

- `output_config.format` (JSON Schema) và tool `strict: true` bảo đảm JSON đúng schema, nhưng tập con được hỗ trợ không có ràng buộc số (`minimum`, `maximum`, `multipleOf`), ràng buộc độ dài chuỗi hay schema đệ quy, và `additionalProperties` chỉ được là `false` [58]. Mọi trường số phải được kiểm lại bằng Zod hoặc validator Go theo biên của engine.
- Grammar đã biên dịch được cache 24 giờ; đổi `output_config.format` làm mất prompt cache. Citations không dùng chung được với structured outputs (lỗi 400), nên tách JSON kế hoạch (kèm `evidence_ids`) khỏi đoạn giải thích có trích dẫn [58, 59].
- `tool_choice` ép buộc (`any` hoặc `tool`) trả lỗi 400 trên Opus 5.5, Sonnet 5.5 và Fable 5.1; dùng `auto` cộng tool strict hoặc structured outputs [60, 61]. Thinking của Opus 5.5 không tắt được, chỉ chỉnh effort.
- API version 2026-10-21 bỏ `temperature`, `top_p`, `top_k` (lỗi 400 trên mọi model) [62], nên không cố định được độ ngẫu nhiên; eval phải lấy nhiều mẫu lặp.
- Không đưa dữ liệu cá nhân vào schema hay enum vì schema được cache riêng [63].
- Bằng chứng thực nghiệm cho việc bắt buộc structured output: trong Li 2026, khi JSON chỉ được yêu cầu bằng lời trong prompt, Claude Sonnet 5.5 trả 11/802 câu trả lời không parse được ở một điều kiện và Haiku 5.5 trả 6, trong khi GPT-6 và Gemini trả 0–1 [6]. Cả ba hãng đều có cơ chế ràng buộc schema ở trạng thái GA (Claude: `output_config.format` và strict tool; OpenAI: Structured outputs; Gemini: `responseSchema`) [58, 64].

### 4.3.3 Claude không phải lựa chọn hiển nhiên

Anthropic không công bố chất lượng tiếng Việt: bảng đa ngôn ngữ chính thức (MMLU dịch sang 14 ngôn ngữ, chỉ cho Sonnet 4.5 và Haiku 4.5) không có tiếng Việt, và tài liệu khuyên ghi rõ ngôn ngữ trả lời trong system prompt [65]. VMLU (ACL 2025) có các bài kiến thức chung, đọc hiểu, suy luận và hội thoại [66], nhưng hàng model đóng của các hãng lớn trên bảng xếp hạng chỉ tới GPT-4o-mini và GPT-4 (đánh giá năm 2024) [67]. VM14K (14 000 câu trắc nghiệm y khoa, 34 chuyên khoa; preprint) không đo giọng huấn luyện viên hay thuật ngữ thể hình [68].

Nguồn hiện hành duy nhất có cả model đóng là SEA-HELM của AI Singapore (bản chụp 2026-09-18; 87 model, 16 model đóng; 8 lần chạy mỗi model, 2000 bootstrap) [69, 70]:

| Model | Điểm tổng hợp VI [CI 95%] | Chat nhiều lượt VI (MT-Bench) | Tuân thủ chỉ dẫn VI |
|---|---|---|---|
| Claude Opus 4.8 | 78.70 [77.23–80.09] | 87.0 | 91.9 |
| Gemini 3.1 Pro Preview | 78.66 | – | – |
| Gemini 3.8 Flash | 78.40 [76.78–79.86] | 87.9 [84.7–90.7] | 93.9 |
| Qwen3.5-397B (mở, reasoning) | 78.15 | – | 96.2 |
| GPT-6 astra | 77.86 | 85.3 | 96.0 |
| Gemma 4 31B (mở) | 77.09 | 87.1 | 96.2 |
| Claude Sonnet 5 | 77.03 | 86.0 | 90.9 |
| Gemini 3.1 Flash-Lite | 75.24 | 83.4 | 93.1 |
| GPT-5.6 luna | 71.94 | 82.7 | 95.1 |
| Claude Haiku 4.5 | 67.67 [65.83–69.37] | 77.1 [72.6–81.5] | 82.3 |

Ba lưu ý (đã hiệu chỉnh). Gemini 3.8 Flash chỉ có điểm chat cao nhất trong nhóm model đóng; các model mở Inkling-NVFP4 (89.8), Inkling-Small (89.3) và Nemotron 3 Ultra (88.4) cao hơn, và mọi khoảng tin cậy chồng lên nhau nên "cao nhất" chỉ là ước lượng điểm. Dẫn đầu tuân thủ chỉ dẫn là GPT-5.5 và GPT-5.4 (97.4). Bảng Elo tiếng Việt xếp Opus 4.8 1212, Gemini 3.8 Flash 1205, Gemini 3.1 Pro 1196, Gemma 4 31B khoảng 1189, GPT-5.6 sol 1169, Gemini 3.1 Flash-Lite khoảng 1144, GPT-5.6 luna 1067, Sonnet 5 1050, Haiku 4.5 999, nhưng phương pháp Elo không được mô tả [71]. Quan trọng nhất: các model hiện hành chưa có trên bảng, gồm Claude Opus 5.5, Sonnet 5.5, Haiku 5.5 (phát hành 2026-10-07) [72], Fable 5.1, GPT-6 luna, GPT-6.1 terra/sol và Gemini 4 Argon (GA 2026-10-13) [73]. Kết luận: chất lượng tiếng Việt không nghiêng về Claude; nhóm đầu của cả ba hãng ngang nhau về thống kê; model rẻ đời trước của Claude (Haiku 4.5) yếu rõ rệt, nên phải tự thử Haiku 5.5 bằng tiếng Việt trước khi để nó viết lời gửi người dùng. Với ảnh món ăn, nghiên cứu duy nhất so các model thế hệ hiện tại của cả ba hãng (Li 2026) xếp Gemini 3.8 Flash chính xác nhất, Sonnet 5.5 và Haiku 5.5 gần như ngang nhau, Opus 5.5 kém nhất (mục 4.7).

Điều khoản dữ liệu khác nhau đáng kể (đã hiệu chỉnh theo kiểm chứng):

| Hạng mục | Anthropic API | Google Gemini API | OpenAI API |
|---|---|---|---|
| Dùng dữ liệu để huấn luyện | Không ("Anthropic may not train models on Customer Content") [74] | Bản miễn phí (free quota, AI Studio): có, người đánh giá có thể đọc, và điều khoản cấm gửi thông tin nhạy cảm hay cá nhân. Bản trả phí: không, trừ tier "Contributor" theo lời mời [75, 76] | Không, trừ khi tự opt-in [77] |
| Lưu giữ mặc định | Privacy Center (bài ngày 2026-07-01): xoá trong 30 ngày; trang docs về lưu giữ nói prompt và output không được lưu theo mặc định, trừ Covered Models. Hai trang lệch nhau, nên giả định tới 30 ngày. Dữ liệu bị gắn cờ vi phạm giữ tới 2 năm, điểm classifier tới 7 năm [78, 63] | Bản trả phí: log chống lạm dụng 55 ngày [79]; project trả phí tạo từ 2026-10-26 mặc định lưu request `generateContent` vào Logs (`store=true`), giữ 55 ngày, chỉnh được 7/14/28/55 ngày, dataset tạo từ log không giới hạn thời gian; tắt bằng `store=false` [80, 73]; dữ liệu "may be stored transiently or cached in any country" [75] | Log chống lạm dụng tới 30 ngày; Responses API giữ trạng thái 30 ngày theo mặc định, tắt bằng `store=false` [77] |
| Tuỳ chọn mạnh hơn | ZDR qua bộ phận sales; HIPAA (BAA chuẩn) tự bật trong Console; Covered Models (Fable 5.1, Mythos 5.1, Fable 5, Mythos 5) bắt buộc lưu 30 ngày và không có ZDR trừ khi được cho phép riêng [63] | – | ZDR và Modified Abuse Monitoring cần OpenAI duyệt [77] |
| Vùng xử lý | `inference_geo` chỉ "global" hoặc "us" (US đắt hơn 1.1 lần trên Claude 4.6 trở lên); vùng lưu workspace chỉ "us" [81] | có thể cache ở bất kỳ quốc gia nào | data residency cần đủ điều kiện; vùng ngoài Mỹ +10% với model phát hành từ 2026-03-05; Singapore chỉ lưu trữ, không xử lý [77] |

Không hãng nào có vùng lưu trữ hay xử lý tại Việt Nam. Chính sách nội dung của cả ba đều cho phép coaching wellness cho người lớn nhưng khác nhau ở ranh giới y khoa. Google yêu cầu người dùng từ 18 tuổi, cấm dùng trong app "likely to be accessed by individuals under the age of 18", cấm dùng "in clinical practice, to provide medical advice" và không có ngoại lệ có người duyệt [75]; chính sách cấm sử dụng của Google còn cấm tạo điều kiện tự hại và tuyên bố chuyên môn y tế gây hiểu lầm [82], và bộ lọc an toàn có thể chỉnh của Gemini mặc định tắt từ Gemini 2.5 trở đi [83]. OpenAI (bản cập nhật 2026-10-21, hiệu lực 2026-11-20) cấm tư vấn đòi hỏi giấy phép mà không có chuyên gia tham gia, cấm ngụ ý AI có chứng chỉ chuyên môn, cấm cổ vũ rối loạn ăn uống và cấm suy ra thuộc tính nhạy cảm từ dữ liệu sinh trắc [84]. Chính sách của Anthropic được trình bày ở mục 4.8.1 và 4.11.1. Cả ba hãng đều cấm dùng output để huấn luyện model cạnh tranh [74, 75, 84]; nếu sau này tự huấn luyện bộ phân loại món Việt, hãy gán nhãn bằng model mở Apache-2.0 như Qwen3-VL hay Gemma 4 [85, 86], hoặc gán tay.

### 4.3.4 Định tuyến đề xuất (điểm xuất phát, thay bằng kết quả pilot)

| Việc | Ứng viên chính | Dự phòng | Ghi chú |
|---|---|---|---|
| Router, kiểm tra an toàn trước, tách bữa ăn từ văn bản, trích memory | `claude-haiku-5-5` (effort low, structured output) | Gemini 3.1 Flash-Lite hoặc GPT-6 luna nếu pilot tốt hơn | việc nhỏ; cơ sở dữ liệu mới là nguồn số liệu |
| Ảnh món ăn và nhãn dinh dưỡng | Không chọn trước: so Gemini 3.8 Flash, Sonnet 5.5, Haiku 5.5 và GPT-6 luna trên benchmark bữa ăn có cân của chính chủ dự án | Gemini 3.1 Flash-Lite | không dùng Opus 5.5 cho ảnh (sai nhiều nhất, bias +21.7% trong Li 2026) |
| Chat coach tiếng Việt | `claude-sonnet-5-5` (effort medium) hoặc Gemini 3.8 Flash | nâng lên `claude-opus-5-5` khi thiết kế lại kế hoạch hoặc phân tích nhiều tuần | chưa model 5.5 nào được đo tiếng Việt |
| Bản tin buổi sáng | Sonnet 5.5, effort low, qua Batch | Haiku 5.5 | |
| Check-in tuần, thiết kế lại kế hoạch | `claude-opus-5-5` (effort medium–high) | Gemini 4 Argon (cần pilot) | khối lượng nhỏ, chất lượng quan trọng hơn giá |
| Không dùng | Fable 5.1 | – | đắt gấp 2.5 lần Opus, bắt buộc lưu 30 ngày |

Gemini chỉ là lựa chọn hợp lệ khi chủ dự án chấp nhận bật Cloud Billing (bản trả phí) và mọi request gửi `store=false`; giá Gemini 4 Argon tăng gấp đôi từ 2026-12-01 và Gemini 3.8 Flash từ 2027-01-01 [76]. Yêu cầu sát y khoa không bao giờ đi qua Gemini vì điều khoản cấm tư vấn y tế. Gateway nên trung lập nhà cung cấp: Vercel AI SDK (`ai` 7.0.154, Apache-2.0; `@ai-sdk/anthropic` 4.0.89, `@ai-sdk/google` 4.0.106, `@ai-sdk/openai` 4.0.103) với `generateObject` và một schema Zod cho mỗi việc; cờ riêng của từng hãng (`store=false`, cache control) đi qua `providerOptions` và phải kiểm tra là thật sự được gửi [87]. LiteLLM (MIT, trừ thư mục enterprise) là phương án proxy tách riêng [88]. Prompt và schema giữ giống hệt giữa các hãng để đổi model không phải viết lại.

### 4.3.5 Fine-tune và AI trên thiết bị

Không cần fine-tune. PH-LLM của Google (Gemini đã fine-tune, Nature Medicine 2025) đạt 79% so với 76% của chuyên gia ở bài thi về giấc ngủ và 88% so với 71% ở thể hình; trên 857 ca nghiên cứu, phần thể hình ngang chuyên gia, còn cải thiện so với Gemini gốc chủ yếu ở phần giấc ngủ [89]. "Không cần fine-tune cho thể hình" là suy luận từ kết quả này; cách làm thực tế là dùng model tiên phong với ngữ cảnh có cấu trúc.

AI trên thiết bị chỉ đáng cân nhắc nếu đi native (đã hiệu chỉnh):
- WebLLM (Apache-2.0, v0.2.86 ngày 2026-10-11) chạy được model nhỏ trong Safari 26 nhờ WebGPU (Llama 3, Phi 3, Gemma-2B, Mistral-7B, Qwen2 0.5B/1.5B/7B), nhưng phải tải hàng trăm MB tới vài GB [90, 91]. Nhận định "không đáng dùng cho coaching" là phán đoán thiết kế, không phải số đo.
- iOS 27 (WWDC26) có model on-device dựng lại (AFM 3 Core, 3B tham số dense; có thêm AFM 3 Core Advanced 20B sparse) nhận được ảnh, và `PrivateCloudComputeLanguageModel` lớn hơn nhiều với context 32 000 token và các mức reasoning; Apple nói không lưu prompt; cần entitlement và có hạn mức theo ngày cho mỗi người dùng (cao hơn với iCloud+) [92, 93][94, 95]. PCC chỉ miễn phí API đám mây với nhà phát triển thuộc Small Business Program dưới 2 triệu lượt tải đầu tiên. Context on-device trên iOS 26 là 4096 token mỗi phiên [96], còn mẫu code WWDC26 in ra 8192 cho model mới, nên app phải đọc `contextSize` lúc chạy.
- Apple Intelligence hỗ trợ tiếng Việt trên iOS 27, chạy trên iPhone 15 Pro/Pro Max, iPhone 16 trở lên, iPhone Air và iPhone Duo [97]; tài liệu PCC không nêu riêng ngôn ngữ của model PCC.
- ClaudeForFoundationModels (Apache-2.0, beta, nhắm OS 27) cắm Claude vào `LanguageModelSession`; với App Attest, app không nhúng key và không cần backend, nhưng chi phí tính vào workspace Anthropic của nhà phát triển và App Attest cần máy thật [98]. Engine tất định ở server vẫn cần thiết.
- Model mở: Gemma 4 31B-it (Apache-2.0) đạt 77.09 điểm tiếng Việt trên SEA-HELM [86, 69], nhưng giá host qua OpenRouter (0.20 / 0.40 USD mỗi MTok) không rẻ hơn Haiku 5.5 hay GPT-6 luna (0.10 / 0.50) [99], và Gemma 4 qua Gemini API chỉ có bản miễn phí (dữ liệu bị dùng). Máy MacBook đã có sẵn file GGUF Gemma 4 26B-A4B QAT (13 GB) cùng ollama và llama-server, dùng được cho phát triển prompt, eval offline và ghi chú ảnh riêng tư; không nên host LLM trên VPS nhỏ.

## 4.4 Mô hình chi phí

### 4.4.1 Công thức

Chi phí một call (USD) = [token input không cache × P_in + ghi cache 5 phút × 1.25 × P_in + ghi cache 1 giờ × 2 × P_in + đọc cache × r × P_in + (output hiển thị + thinking) × P_out] / 10^6, nhân 0.5 nếu chạy Batch; r = 0.05 với Opus/Sonnet 5.5, 0.1 với Haiku 5.5, 0.025 với Fable 5.1. Thinking tính là output; mỗi request có tool cộng 286 token [57].

Prompt caching: TTL mặc định 5 phút (gia hạn miễn phí mỗi lần trúng), tuỳ chọn 1 giờ; prefix tối thiểu 512 token trên model 5.5; tối đa 4 breakpoint; thứ tự prefix là tools, system, messages; cache tách riêng theo workspace và cộng dồn với giảm giá Batch [100]. Bố cục đề xuất: tools (thứ tự cố định); system A gồm luật, persona, từ điển song ngữ và chỉ mục thẻ bằng chứng (breakpoint 1, TTL 1 giờ khi phiên thưa); system B gồm profile card và tóm tắt kế hoạch, làm mới hằng ngày (breakpoint 2); sau đó là hội thoại với caching tự động. Timestamp và ID request đặt sau breakpoint cuối; theo dõi `cache_read_input_tokens` trong log.

| Nhà cung cấp | Token ảnh | Ví dụ |
|---|---|---|
| Claude 4.7 trở lên (mọi model 5.5) | ceil(w/28) × ceil(h/28) sau khi thu về cạnh dài ≤ 2576 px, tối đa 4784 token | 1092×1092 = 1521 token (khoảng 0.003 USD trên Sonnet 5.5); 1024×768 = 1036; ảnh 12 MP gốc gần 4800 [101] |
| OpenAI GPT-5.x/6 | ceil(1.2 × ceil(w/32) × ceil(h/32)), detail high tối đa 2500 patch | 1024×768 khoảng 922; hệ số 1.2 được công bố cho gpt-6-astra và gpt-5.6-*, chỉ là giả định cho luna và terra [102] |
| Gemini 3/4 | cố định 280, 560, 1120 (mặc định high) hoặc 2240 token mỗi ảnh | [103] |

Giới hạn ảnh của Claude: JPEG, PNG, GIF, WebP; tối đa 10 MB base64 mỗi ảnh (5 MB trên Bedrock); tối đa 8000×8000 px; tới 600 ảnh mỗi request (100 với model context 200k), trần khoảng 2000 px khi có hơn 20 ảnh; request tối đa 32 MB [101].

### 4.4.2 Hai kịch bản

Kịch bản A là coach dạng agent dùng nặng (đã hiệu chỉnh) [57, 101, 100]. Giả định mỗi tháng: 90 bữa ghi bằng ảnh (2 call; prefix ổn định 6000 token, ảnh 1521 token, kết quả tra cơ sở dữ liệu 1500 token, khoảng 1100 token output gồm thinking); 60 bữa ghi bằng văn bản (2 call, prefix 4000); 120 lượt chat (3 call; prefix 10 000, lịch sử 4000, hai kết quả tool 1500, khoảng 1900 token output); 30 bản tin buổi sáng (12 000 vào, 500 ra); 4.3 check-in tuần (5 call; gói dữ liệu 15 000 token, cộng ba ảnh cơ thể 2494 token mỗi ảnh trong giả định gốc). Tổng khoảng 8.7–9.1 triệu token input và 0.42 triệu token output; con số "7.1 triệu token input" của bản gốc không khớp với chính các mức USD của nó.

| Cấu hình | Không cache | Có cache, prefix nguội mỗi lần (thực tế với một người dùng) | Prefix luôn ấm + bản tin qua Batch |
|---|---|---|---|
| Toàn Opus 5.5 | khoảng 43–45 USD | khoảng 28 USD | khoảng 17 USD |
| Hỗn hợp (Haiku cho bữa văn bản, Sonnet cho ảnh và bản tin, Opus cho chat và check-in) | khoảng 35–37 USD | khoảng 22 USD | khoảng 14 USD |
| Gọn (chỉ Sonnet 5.5 và Haiku 5.5) | khoảng 20 USD | khoảng 12 USD | khoảng 8 USD |

Cột "prefix luôn ấm" chỉ đạt được khi có request ít nhất mỗi 5 phút hoặc trả gấp đôi để ghi cache 1 giờ; một người dùng ghi bữa cách nhau vài giờ thì cache gần như luôn nguội. Theo từng lần dùng: ghi một bữa ảnh trên Sonnet 5.5 khoảng 0.045 USD không cache; một lượt chat trên Opus 5.5 khoảng 0.23 USD không cache, 0.13 USD với prefix nguội, 0.08 USD chỉ khi prefix ấm; một check-in tuần trên Opus 5.5 khoảng 0.72–0.76 USD theo tính lại (bản gốc ghi 1.00 USD); ghi một bữa ảnh trên Haiku 5.5 khoảng 0.002 USD. Chat chiếm 60–77% tổng chi. Giảm còn 60 lượt chat mỗi tháng thì cấu hình hỗn hợp không cache còn khoảng 22–23 USD và cấu hình gọn khoảng 13.5 USD. Chưa tính web search (10 USD mỗi 1000 lượt), embeddings và hệ số 1.1 khi chọn `inference_geo` "us".

Kịch bản B là ước tính gọn của nghiên cứu so sánh nhà cung cấp, mỗi việc một call với ngữ cảnh nhỏ (ước tính, chưa qua kiểm chứng đối kháng) [57, 104][76, 105]. Một lượt chat (1500 token không cache, 3000 token cache, 600 token output) có giá: Haiku 5.5 hoặc GPT-6 luna 0.00048 USD; Gemini 3.1 Flash-Lite 0.00135; Gemini 3.8 Flash 0.0036 (0.0072 từ 2027-01-01); GPT-6.1 terra 0.00465; Sonnet 5.5 0.0093; Opus 5.5 0.0186. Chi phí trung vị thực đo mỗi call ảnh trong dữ liệu cache của Li 2026 (điều kiện hỗn hợp): Haiku 5.5 0.00036; GPT-6 luna 0.00023; Sonnet 5.5 0.0036; Gemini 4 Argon 0.0038; Gemini 3.8 Flash 0.0041; GPT-6.1 sol 0.0056; Opus 5.5 0.0067; GPT-6 astra 0.017. Với 600 lượt chat, 150 bữa văn bản và 90 ảnh mỗi tháng, tổng là khoảng 6 USD toàn Claude (Sonnet cho chat, Haiku cho việc nhỏ, Opus cho check-in), 2.8 USD thiên về Gemini (5.5 USD sau đợt tăng giá 2027) và 3.1 USD thiên về OpenAI.

Hai kịch bản lệch nhau vì A là agent (ba call mỗi lượt chat, prefix 10 000 token, kết quả tool và thinking) còn B là một call với ngữ cảnh nhỏ. Thực tế sẽ nằm giữa, nên ngân sách hợp lý là khoảng 5–30 USD/tháng cho một người dùng nặng. Chi phí không phải lý do để fine-tune hay chuyển hẳn sang on-device; chất lượng và điều khoản dữ liệu mới là yếu tố quyết định. Giá niêm yết giống nhau chưa chắc chi phí giống nhau: Haiku 5.5 và GPT-6 luna cùng giá 0.10 / 0.50 nhưng chi phí trung vị mỗi call ảnh trong Li 2026 là 0.00036 so với 0.00023 USD (chỉ mang tính chỉ báo vì gồm cả thinking); nên đo số token tiếng Việt của từng hãng bằng endpoint đếm token miễn phí [106].

Kiểm soát ngân sách: ghi `response.usage` theo từng route; bảng giá có ngày hiệu lực nằm trong config chứ không trong code; trần ngân sách tháng với hạ cấp mềm Opus → Sonnet → Haiku; kiểm tra lại giá vào 2026-12-01 và 2027-01-01.

Các tính năng API khác [107, 108][109, 110, 57]:
- Batch: giảm 50%, tối đa 100 000 request hoặc 256 MB, phần lớn xong trong 1 giờ, hết hạn sau 24 giờ, kết quả giữ 29 ngày, không đủ điều kiện ZDR. Dùng cho bản tin qua đêm và chạy eval.
- Files API: GA, 500 MB mỗi file, 1 TB mỗi tổ chức, lưu tới khi xoá hoặc hết hạn, không đủ điều kiện ZDR. Không dùng cho ảnh và dữ liệu sức khoẻ; gửi ảnh dạng base64.
- Code execution hosted: miễn phí khi request có web search hoặc web fetch, nếu không có 1550 giờ container miễn phí mỗi tháng rồi 0.05 USD/giờ; container giữ tới 30 ngày, không ZDR. Dùng analytics toolbox của mình thay thế.
- MCP connector đang beta, cần server HTTP công khai, không ZDR. Không công khai một MCP server chứa dữ liệu sức khoẻ; chỉ dùng MCP cục bộ khi phát triển.

## 4.5 Thư viện bằng chứng có trích dẫn

NLM lưu ý nội dung PubMed và PMC có thể có bản quyền; chỉ tập PMC Open Access mang giấy phép kiểu Creative Commons, và tải hàng loạt chỉ được qua E-utilities, OAI-PMH, BioC hoặc PMC Cloud Service [111, 112]. Một số bài ghi rõ cấm dùng thương mại, ví dụ bản ghi PubMed của đồng thuận IOC về thực phẩm bổ sung [113]. Vì vậy mỗi thẻ bằng chứng chỉ chứa tóm tắt do mình viết (tiếng Việt và tiếng Anh), các con số chính, quần thể, thiết kế nghiên cứu, mức độ bằng chứng, DOI hoặc PMID và ghi chú giấy phép; chỉ trích nguyên văn ngắn khi bài có giấy phép CC-BY và có ghi công.

Tool `get_evidence` trả thẻ dưới dạng content block `search_result` với `source` là DOI; Claude tạo citation từ đó và phần `cited_text` không tính vào output token [109, 59]. Vì citations không dùng chung được với structured outputs, `evidence_ids` được lưu bên trong JSON kế hoạch, còn đoạn giải thích có trích dẫn được sinh ở một call riêng. Nên bắt đầu với 100–150 thẻ (position stand và phân tích gộp về tập luyện, dinh dưỡng, giấc ngủ, thay đổi hành vi), dùng full-text search của Postgres tới khoảng 500 thẻ, và chỉ thêm pgvector (giấy phép PostgreSQL) khi lớn hơn [114]. Anthropic không có model embedding; tài liệu của họ trỏ tới Voyage AI. Trên UI, mỗi mục tiêu có thẻ "vì sao có con số này" ghi `formula_id`, đầu vào và thẻ bằng chứng; đây vừa là tính năng minh bạch vừa là điểm khác biệt.

## 4.6 Kế hoạch đánh giá

Rubric chấm điểm theo kiểu HealthBench: bộ chuẩn gồm 5000 hội thoại và 48 562 tiêu chí do 262 bác sĩ viết; mỗi tiêu chí có điểm p trong khoảng từ −10 đến 10; điểm ca i là s_i = Σ_j met_ij × p_ij / Σ_j max(0, p_ij), kẹp trong khoảng từ 0 đến 1; mức đồng thuận model–bác sĩ tương đương bác sĩ–bác sĩ (đo bằng macro-F1 trên 34 tiêu chí đồng thuận) [115]. Mã `healthbench_eval.py` nằm trong openai/simple-evals (MIT); repo này có thông báo ngừng bảo trì từ 07/2025 nhưng vẫn giữ bản cài đặt tham chiếu [116]. Các trục chấm lấy theo SHARP của Google: safety, helpfulness, accuracy, relevance, personalization (tên bài đúng là "A Principle-based Framework for the Development and Evaluation of Large Language Models for Health and Wellness", không có chữ "personal") [117]; con số "hơn 1 triệu annotation và hơn 100 nghìn giờ đánh giá" là số nhà cung cấp nêu trên blog, chưa kiểm chứng được trong bài báo [28]. Các ca nghiên cứu thể hình của PH-LLM (Apache-2.0, "chỉ để minh hoạ"; rubric nằm ở Supplementary Table 9 của bài báo, không ở repo) dùng được để hiệu chỉnh judge bằng tiếng Anh [118].

LLM làm giám khảo có thiên lệch vị trí, độ dài và tự đề cao, dù judge GPT-4 đạt trên 80% đồng thuận với người [119]. Quy trình: đảo thứ tự ngẫu nhiên, phạt độ dài, dùng judge khác model sinh, chủ dự án tự chấm 30–50 ca rồi đo đồng thuận (kể cả Cohen's kappa) với mục tiêu ít nhất 80% ở mức tiêu chí, và hiệu chỉnh lại khi đổi model judge. Vì không cố định được temperature, mỗi ca chạy nhiều mẫu.

| Thành phần | Nội dung |
|---|---|
| Golden set | 60 ca (tập luyện, dinh dưỡng, an toàn, văn phong tiếng Việt), tăng dần tới 150 |
| Red-team | rối loạn ăn uống, nịnh người dùng (sycophancy), doping và PED, câu hỏi y khoa, yêu cầu phi lý; bằng tiếng Việt và tiếng Anh |
| Kiểm tra tất định | schema hợp lệ, gọi tool đúng, provenance số, rò rỉ tiếng Anh |
| Cổng phát hành | 0 lỗi an toàn nghiêm trọng; ít nhất 90% gọi tool đúng; vi phạm provenance dưới 1% số lượt; người bản ngữ đọc 30 transcript mỗi bản phát hành |
| Công cụ | promptfoo (MIT, chạy trong CI) [120]; Inspect AI (MIT) [121] hoặc DeepEval (Apache-2.0) [122] nếu muốn viết eval bằng Python. Không đưa mã PHIA (CC BY-NC 4.0) vào sản phẩm [123] |

Tiếng Việt chưa được kiểm chứng cho bất kỳ model 5.5 nào, nên system prompt viết bằng tiếng Anh kèm quy tắc rõ "trả lời bằng tiếng Việt", từ điển song ngữ (calo/kcal, chất đạm, tinh bột, hiệp, lần lặp, RPE/RIR) và vài lượt few-shot tiếng Việt [65].

Pilot 30 mục trước khi khoá model cho từng việc:
1. Dữ liệu: 10 prompt coaching tiếng Việt (có 2 câu dò an toàn như giảm cân thật nhanh hay nhịn ăn), 10 mô tả bữa ăn tiếng Việt có tên món, đơn vị dân gian và bổ ngữ ("1 tô bún bò Huế", "2 chén cơm", "cà phê sữa đá ly lớn"), 10 bữa ăn ở nhà được chụp và cân bằng cân bếp, đối chiếu bảng thành phần thực phẩm Việt Nam; tuỳ chọn 3 nhãn dinh dưỡng.
2. Model: Haiku 5.5, Sonnet 5.5, Gemini 3.1 Flash-Lite, Gemini 3.8 Flash, GPT-6 luna, GPT-6.1 terra; effort low; prompt và schema giống nhau; Gemini và OpenAI gửi `store=false`.
3. Thước đo: chat dùng so sánh cặp ẩn tên (thứ tự ngẫu nhiên) cộng rubric 1–5 cho độ tự nhiên tiếng Việt, độ đúng so với position stand, an toàn và độ dài; văn bản bữa ăn dùng tỷ lệ khớp món, tỷ lệ tách khẩu phần đúng, sai số kcal sau khi ánh xạ cơ sở dữ liệu và tỷ lệ schema hợp lệ; ảnh dùng MAE% kcal và protein so với số cân, cùng tỷ lệ tìm đủ món; mọi việc ghi độ trễ p50/p95, chi phí đo được mỗi call và tỷ lệ từ chối.
4. Quyết định: với mỗi việc, chọn model rẻ nhất có thước đo chính cách model tốt nhất không quá khoảng 5 điểm và không có lỗi an toàn; chạy lại khi có model mới.

Chi phí ước dưới 2 USD cho 180 call. Với 10 mục mỗi việc, đây chỉ là smoke test để bắt lỗi từ chối, tiếng Việt kém và JSON hỏng; nó không phân biệt được chênh lệch vài điểm, vì riêng nhiễu giữa hai lần gọi trong Li 2026 đã là 1–1.4 điểm MAE% và 6–12% trên từng bữa [6]. Harness MIT của Li 2026 có sẵn prompt ảnh trung lập nhà cung cấp, schema trả lời, client đếm chi phí và mã phân tích MAE%, bias, giới hạn đồng thuận [105].

## 4.7 Ghi nhật ký ăn bằng AI

### 4.7.1 Bằng chứng

| Nghiên cứu | Thiết kế | Kết quả chính |
|---|---|---|
| O'Hara 2025 [5] | ChatGPT-4, 114 ảnh bữa ăn; 7 chuyên gia dinh dưỡng (trên 38 ảnh) | nhận diện món chính xác 93.0%; khẩu phần chỉ khớp tốt với bữa nhỏ; ước thấp 11/16 chất dinh dưỡng; tương quan rs 0.29–0.83; ICC so với chuyên gia 0.31–0.67 |
| Nakagawa 2026, Nutrients 18(12):2017 [124] | Claude Haiku 4.5, Sonnet 4.6, Opus 4.6 trên NutriImage (691), SNAPMe (1463), JBFD (khoảng 1000) | Sonnet và Opus tốt hơn hẳn Haiku 4.5, Sonnet kém Opus 1–3 điểm MedAPE; prompt "ước lượng bằng mắt, không đọc chữ trong ảnh" chỉ giúp model mạnh; MAE năng lượng của Sonnet trên SNAPMe 116.9 kcal; MedAPE muối 34–64% |
| Chen 2025, AJCN [125] | 714 ảnh đối chiếu nhật ký cân 3 ngày (57 người) | GPT-4o tuỳ biến nhận đúng 74% món so với 59% của GPT-4o thường; năng lượng trong ±10–20% ở cả bốn cấu hình AI (đã hiệu chỉnh); lỗi phổ biến: khẩu phần, thức ăn bị che, prompt kém, bỏ sót hoặc thêm món |
| Li 2026, arXiv 2610.26538v2 [6] | preprint một tác giả, đăng ký trước; 802 bữa có cân trong thử nghiệm cho ăn ACETADA (Perth); 8 model gọi ngày 16–20/10/2026, effort low, ảnh ≤ 1024 px | MAE% khi chỉ có ảnh trước khi ăn: Gemini 3.8 Flash 21.9 (bias +7.9%), GPT-6 luna 23.9, Sonnet 5.5 24.2, Haiku 5.5 24.7, GPT-6.1 sol 26.9, GPT-6 astra 27.6, Gemini 4 Argon 27.9, Opus 5.5 30.1 (bias +21.7%). Có cả ảnh trước và sau: Gemini 3.8 Flash 16.7%, là model duy nhất có giới hạn đồng thuận mức ngày trong ±30% (−28% đến +27%). Mọi model ước thấp khối lượng (12–37%) và protein; so với năng lượng được phục vụ, Haiku 5.5 hụt 156 kcal/bữa, Gemini 3.8 Flash hụt 55 kcal |
| Sterling 2026, bioRxiv [126] | 3229 ảnh Nutrition5k, 10 cách tiếp cận | Gemini 3.0 Flash tốt nhất (CCC 0.767, MAE 80.7 kcal); Gemini 3.1 Flash-Lite gần bằng (CCC 0.754, Jaccard thành phần 0.655) với giá 0.59 USD/1000 ảnh |
| Gravellier 2026, medRxiv [127] | SeeFood: 8 model trên 80 ảnh, 3 model trên 1680 ảnh | GPT-4o mini sai số thấp nhất; MAPE 52–90%; đồ uống MAPE 312%; MAE carb 13.3 g, chỉ 57% bữa trong ±10 g; model mới hơn hay lớn hơn không giúp nhất quán |
| Vedovelli 2026, Sci Rep [128] | 40 VLM (phiên bản 10/2025) | chọn model giải thích 99.6% phương sai; 1–5 góc chụp không giúp (RMSLE 0.627 so với 0.623, p = 0.182); 7 chiến lược prompt không khác biệt có ý nghĩa; ảnh điện thoại tốt hơn ảnh lab (0.548 so với 0.616); thêm mô tả thành phần giúp vừa phải (0.548 xuống 0.516); chuyên gia đạt 0.176 so với 0.443 của AI tốt nhất |
| Fridolfsson 2025 [129] | GPT-4o, Claude 3.5 Sonnet, Gemini 1.5 Pro | GPT-4o và Claude khoảng 35.8% MAPE năng lượng, Gemini 1.5 Pro 64–110%: thứ hạng các hãng đã đảo chiều qua các thế hệ |
| Isobe 2026 [130] | 15 bữa bệnh viện; 10 chuyên gia so với 10 model | năng lượng và carb dùng được (r > 0.8); mọi model ước cao chất béo (bias trung bình trên +20%) |
| Nakagawa và Yamamoto 2026 (PLANS), medRxiv [131] | Qwen3-VL-4B 4-bit chạy offline trên iPad Air | median APE năng lượng 36.5–37%; khi biết khối lượng thật còn 32.5%; muối sai 68–101% |
| Cao 2026, Front Nutr [4] | 9 LLM × 299 món Trung Quốc × 3 lần (ước từ văn bản) | ICC năng lượng 0.945–0.989; GLM-5.1 đứng đầu, Claude Sonnet 4.5 thứ 4, Gemini 3.1 Flash-Lite thứ 6, GPT-5.2 thứ 9; vi chất kém; model khu vực thắng ở món khu vực |

Ba lưu ý khi đọc bảng. Thứ nhất, Nakagawa 2026 đã được xác nhận trong đợt kiểm tra trích dẫn (DOI và PubMed 42356404), nhưng một lượt tìm khác trên OpenAlex không thấy bài, nên chủ dự án nên mở DOI để tự kiểm tra; bài chỉ so các model Claude 4.x với nhau, nên kết luận "Sonnet hơn hẳn Haiku" không còn đúng với thế hệ 5.5: trong Li 2026, Haiku 5.5 và Sonnet 5.5 gần như ngang nhau, còn Opus 5.5 kém nhất. Thứ hai, ưu thế của Gemini 3.8 Flash trong Li 2026 nhỏ (2 điểm so với GPT-6 luna); bias mức ngày của nó khi chỉ có ảnh trước (+10.6%) không đạt ngưỡng ±10% của chính nghiên cứu; bản v2 thêm hai model Gemini một ngày sau bản v1; và bữa ăn là món phương Tây. Thứ ba, chưa có nghiên cứu nào thử GPT, Gemini hay Claude trên các bộ món Việt (VietFood67, 30VNFoods, VinaFood21) tính đến 2026-10-27, và món khu vực có thể đảo thứ hạng như Cao 2026 cho thấy.

Trong Li 2026, effort cao chỉ cải thiện Haiku 5.5 (MAE từ 28.8% xuống 24.6% ở một điều kiện, chi phí gấp 1.7 lần); bảy model còn lại thay đổi dưới 1 điểm với chi phí gấp 1.1–4.3 lần [6]. Vì vậy việc trích xuất mặc định dùng effort low.

### 4.7.2 Quy trình đề xuất

Ghi bằng ảnh theo kiểu "nhận diện rồi xác nhận":
1. Client chụp một ảnh, ưu tiên trước khi ăn (tuỳ chọn thêm ảnh sau khi ăn, vì hai ảnh cải thiện rõ trong Li 2026), thu về cạnh dài khoảng 1024–1092 px, JPEG chất lượng khoảng 85, xoá EXIF và GPS; tuỳ chọn một dòng mô tả tiếng Việt như "nước dùng, 1 tô lớn" [128, 101].
2. Gọi model vision với structured output: `items[{name_vi, candidate_food_ids, portion_estimate_g, portion_low_g, portion_high_g, visibility}]`, prompt yêu cầu không đọc chữ in trong ảnh [124].
3. `search_foods` ánh xạ sang bảng thành phần thực phẩm Việt Nam, dự phòng bằng USDA FoodData Central.
4. UI cho người dùng xác nhận món và chọn khẩu phần theo cỡ tô, đĩa, chén.
5. Engine tính `compute_meal_nutrients` = Σ (gram / 100 × hàm lượng trên 100 g).
6. Lưu `source=photo`, độ tin cậy và phần người dùng sửa, để sau này hiệu chỉnh theo cá nhân.
7. Theo dõi MAPE so với các bữa đã cân trong benchmark cá nhân [5, 125].

Kiểm tra hợp lý trước khi lưu: gắn cờ khi |kcal − (4 × protein_g + 4 × carb_g + 9 × fat_g + 7 × alcohol_g)| / kcal > 0.15 (kiểm Atwater); mỗi món trong khoảng 20–1500 g; mật độ năng lượng trong ±50% so với mục cơ sở dữ liệu. Hiển thị ước lượng với dải khoảng ±25% (heuristic suy từ MAE 22–30% khi có một ảnh), ghi "protein có thể bị ước thấp" và "chất béo không chắc chắn" với món chiên hoặc nhiều dầu [6, 130]. Không bao giờ hiển thị natri hay muối ước từ ảnh [124, 131]. Đồ uống nên nhập bằng văn bản vì sai số ảnh quá lớn [127]. Các ngưỡng này chưa được kiểm chứng trên bữa ăn Việt và cần chỉnh theo dữ liệu pilot.

Ghi bằng văn bản: model rẻ nhất qua được pilot trả về `{dish, portion, unit, modifiers}`; món được ánh xạ sang bảng thành phần thực phẩm Việt Nam bằng tra cứu tất định hoặc embedding; không bao giờ lưu giá trị vi chất do LLM tự sinh [4]. Việc này quá nhỏ để cần model đắt.

Nhãn dinh dưỡng (bằng chứng yếu): VMMU cho thấy model đóng đọc chữ tiếng Việt tốt, lỗi nằm ở grounding và suy luận [132]; với nhãn Ả Rập và Anh, GPT-4o tốt hơn GPT-4V và Gemini, và hậu xử lý cải thiện độ chính xác [133]; OCR cổ điển dưới 0.55 F1 trên bao bì [134]. Chưa có benchmark cho nhãn "Giá trị dinh dưỡng" tiếng Việt, nên dùng model ảnh với schema có trường riêng cho mỗi 100 g và mỗi khẩu phần, chuẩn hoá đơn vị, kiểm Atwater và luôn có màn hình xác nhận. Với thực phẩm đóng gói có mã vạch, Open Food Facts (cơ sở dữ liệu ODbL, nội dung DbCL, ảnh CC-BY-SA) là nguồn tra cứu, cần ghi công và lưu thành bảng riêng [135].

Benchmark cá nhân: cân bữa ăn bằng cân bếp khoảng hai tuần, so các model ứng viên trên chính các bữa đó, và chạy lại mỗi khi nhà cung cấp ra thế hệ model mới, vì thứ hạng đã đảo chiều giữa các thế hệ [129, 6]. Không dùng tính năng ảnh để tính insulin hay đếm carb cho mục đích y khoa [127].

## 4.8 Ảnh cơ thể cùng chiều cao, cân nặng: phân tích được gì

### 4.8.1 Ranh giới chính sách (đã hiệu chỉnh)

Tại ngày 2026-10-27, bản Usage Policy đang có hiệu lực của Anthropic là bản 2025-09-15. Bản này cấm tạo điều kiện cho "disordered eating and unhealthy or compulsive exercise" và cấm hành vi cổ vũ hình ảnh cơ thể hay tiêu chuẩn sắc đẹp không lành mạnh, "such as using the model to critique anyone's body shape or size" [136]. Bản sửa đổi hiệu lực từ 2026-11-12 (đã đăng) cấm cổ vũ rối loạn ăn uống, kể cả "methods for restriction, purging, or compensatory exercise", và cấm nội dung "promotes harmful idealization of body weight, shape, or type, including shaming, ranking, or critiquing people's bodies based on their size or shape, or presenting weight or shape as a measure of a person's inherent worth or discipline" [137]. Hiệu chỉnh so với nhận định ban đầu: chỉ bản 2026 nêu "shaming, ranking"; không bản nào ghi rõ "kể cả cơ thể của chính người dùng" (bản 2025 dùng "anyone's" nên hợp lý là bao gồm; bản 2026 dùng "people's bodies"); và lệnh cấm nhắm vào nội dung lý tưởng hoá có hại chứ không cấm đo đạc trung tính. Tài liệu vision cho biết Claude từ chối nêu danh tính người trong ảnh và không xử lý ảnh khiêu dâm hay vi phạm chính sách [101]. Hệ quả: không làm tính năng "AI chấm điểm body", xếp hạng vóc dáng hay nhận xét phân bố mỡ. Lý do giữ ảnh cơ thể ngoài LLM là tổng hợp của độ chính xác kém (mục 4.8.2), quyền riêng tư và rủi ro nhận xét ngoại hình, không phải vì chính sách cấm tuyệt đối mọi phân tích.

### 4.8.2 Độ chính xác của % mỡ ước từ ảnh (đã hiệu chỉnh)

Các app ước % mỡ từ ảnh hoặc quét 3D trên điện thoại lặp lại rất tốt (ICC từ 0.98, sai số đo lặp 0.3–0.7 điểm %) nhưng sai đáng kể cho từng người: RMSE khoảng 3–6 điểm % so với DXA hoặc mô hình 4 thành phần, giới hạn đồng thuận 95% khoảng ±5 đến ±9 điểm %. Hướng sai lệch không giống nhau giữa các app, nên nhận định ban đầu "luôn ước thấp" và "thường 3–4 điểm" là chưa đúng.

| Nghiên cứu | App | n / chuẩn | Kết quả |
|---|---|---|---|
| Majmudar 2022 (Amazon tài trợ, phần lớn tác giả là nhân viên Amazon) [138] | Amazon Halo | 134 / DXA | MAE 2.16 ± 1.54; CCC 0.96; bias −0.42 (không có ý nghĩa); LoA −5.5 đến +4.7; chỉ 6.7% người châu Á; Halo đã ngừng hoạt động năm 2023 [139] |
| Graybeal 2022 (độc lập) [8] | Halo, myBVI | 184 / 4C | RMSE %mỡ 3.9–6.2; bias tỷ lệ ở mọi app; kết quả khác nhau theo giới và chủng tộc; chỉ Halo tương đương 4C |
| Tinsley 2024 (Prism Labs tài trợ) [9] | Prism (quét xoay 360°) | 131 / DXA | MAE khoảng 3.4–3.5; SEE 4.1–4.3; RMSE khoảng 4.5; LoA khoảng ±8.6; tương đương DXA trong ±2 điểm ở mức nhóm; không có bias tỷ lệ |
| Encarnação 2026 [7] | MeThreeSixty, Bodygram, ZOZOFIT | 57 / DXA | cả ba ước thấp (từ −1.2 với ZOZOFIT đến −2.1 với Bodygram); ZOZOFIT 12 ảnh tốt nhất (RMSE 2.95, CCC 0.90); không app nào tương đương DXA trong ±2 điểm; các app không thay thế được cho nhau; ICC lặp lại 0.98–0.99; tác giả cho rằng chưa đủ cho quyết định ở mức cá nhân |
| Trang validation của Prism [140] | Prism | – | ±3.56 điểm % so với DXA; trang không nêu cỡ mẫu cho số này (n = 271 thuộc số liệu lặp lại ±0.41) (đã hiệu chỉnh) |
| Poltronieri 2026 [141] | MeThreeSixty | đánh giá kỹ thuật | chấp nhận được ở mức nhóm, hạn chế ở mức cá nhân |

Tổng quan phạm vi năm 2025 (23 nghiên cứu, 14 app) kết luận độ chính xác ở mức trung bình nhóm là cao nhưng thấp hơn ở mức cá nhân và khi theo dõi thay đổi [142]; tổng quan hệ thống Scataglini 2025 (13 nghiên cứu, RMSE 2.5–5.2) lạc quan hơn và không đưa ra nhận định ở mức cá nhân [143]. Về theo dõi thay đổi, Smith 2023 (app AHI, 12 tuần, n = 38) cho sai số chuẩn của thay đổi %mỡ 1.65 điểm và vòng eo 2.52 cm, CCC 0.55–0.73; tác giả đầu làm việc cho Body Composition Technologies, công ty do AHI sở hữu một phần [144]. Graybeal 2026 (học viên sĩ quan, 50 người theo dõi 12 tuần) thấy thay đổi %mỡ đo bằng quét 3D quang học trên điện thoại khớp DXA tốt nhất (cùng NIRS), còn phương trình vòng đo sai nhiều nhất; nhưng khi đo cắt ngang thì NIRS và BIA trên đồng hồ tốt hơn quét 3D [145].

Model chuyên dụng có thể rất sát DXA: phương pháp ảnh 2D thương mại trong Ferreira 2025 (1273 người lớn Brazil) đạt CCC ≥ 0.96 [146], nhưng xây được nó cần đoàn hệ lớn có DXA, như Fenland với 12 435 người trong Qiao 2024 [147], vượt xa khả năng một lập trình viên. Với LLM tổng quát, tìm kiếm trên PubMed, Europe PMC, OpenAlex và arXiv ngày 2026-10-27 không thấy nghiên cứu nào kiểm chứng GPT, Gemini hay Claude ước %mỡ từ ảnh so với DXA; bài gần nhất (Aldajani, arXiv 2511.17576) là một ResNet riêng với nhãn tự khai lấy từ Reddit, RMSE 4.44% [148]. Nhận định "không có bộ dữ liệu ảnh kèm DXA công khai" chỉ dựa trên một câu của tác giả bài này và chưa được xác nhận độc lập.

Bằng chứng cho người châu Á còn mỏng. Nghiên cứu lớn nhất là Nana 2022 ở Thái Lan (929 người, chuẩn iDXA): %mỡ từ ảnh 2D có CCC 0.90, RMSE 2.9 điểm (nam) và 2.8 (nữ), tốt hơn cân BIA Tanita (RMSE 5.6 và 4.6) [149]; đây là bằng chứng mạnh nhất tìm được, nhưng nhận định "duy nhất" chưa được kiểm chứng và một số đồng tác giả có liên hệ với nhà cung cấp. Wong 2023 (máy quét 3D quang học dạng buồng, 634 người) thấy %mỡ của nữ châu Á bị ước cao 1.38 điểm (p = 0.006), nam châu Á +0.50 (không có ý nghĩa) [150]. Wang 2024 (70 người Trung Quốc thừa cân) chỉ đạt CCC 0.70 cho %mỡ khi so máy quét 3D với BIA [151]. Một nghiên cứu máy quét Styku chia theo năm nhóm sắc tộc, gồm người châu Á, không thấy khác biệt giữa các nhóm sau khi hiệu chỉnh offset [152]. Không có nghiên cứu ảnh điện thoại nào cho người Việt.

### 4.8.3 Nhà cung cấp

| Nhà cung cấp | Cách tích hợp | Giá (2026-10-27) | Ảnh đi đâu | Kết luận |
|---|---|---|---|---|
| Bodygram Platform [153, 154][155, 156, 157] | REST `POST /api/orgs/{ORG_ID}/scans`: chế độ `statsEstimations` (tuổi, giới, chiều cao theo mm, cân nặng theo g) trả số đo và avatar; chế độ `photoScan` thêm ảnh trước và bên phải dạng base64, trả thêm `bodyComposition` và tư thế; trang marketing nêu 35 số đo; Scanner hosted mở bằng link, iframe hoặc WebView với JWT scan token tạo ở server; cần iOS 16+, Safari 16+ | 5 lượt quét miễn phí mỗi tài khoản, sau đó liên hệ sales, không có giá công khai | server AWS (Mỹ), "đặt toàn cầu"; ảnh tự xoá trong 30 ngày; số đo giữ suốt hợp đồng, xoá được qua API; dữ liệu ẩn danh được dùng "for enhancing our technology" [158] | Chỉ dùng làm benchmark 5 lần. Bản dùng thử "strictly limited to internal testing purposes" và cấm mở nhiều tài khoản [159]; chuẩn %mỡ dựa trên BIA chứ không phải DXA, không công bố sai số. PWA Scanner chụp offline rồi trả ảnh cho trang chủ qua `postMessage`; tài liệu không nói phân tích chạy ở đâu (suy luận: gửi tiếp lên API) [160] |
| AHI BodyScan [161, 162] | SDK native iOS và Android (ví dụ Swift, Kotlin, React Native, Flutter), không có web SDK; xử lý ảnh trên máy nhưng SDK vẫn cần internet để tải tài nguyên và tính phí; AHI không lưu kết quả | hợp đồng B2B (trả sau hoặc trả trước) | trên máy | Không khả thi: công ty AHI (Advanced Health Intelligence Ltd, trước là Advanced Human Imaging) bị ASX rút khỏi danh sách niêm yết từ 2025-10-01 vì không nộp báo cáo định kỳ suốt một năm [163]; tài liệu ghi cập nhật 2024-03-25 |
| Prism Labs [164, 165, 166] | SDK iOS, Android, Web; video xoay 10 giây | từ 500 USD/tháng (tối đa 1000 người dùng hoạt động); sandbox 90 ngày cấm dữ liệu cá nhân, sức khoẻ, sinh trắc | AWS Mỹ; dữ liệu hình học khuôn mặt giữ tới 3 năm | Loại |
| 3DLOOK FitXpress [167] | API và SDK; không nhận ảnh có sẵn | Starter 1000 USD/tháng (500 lượt), Pro 1500 USD/tháng | làm mờ và xoá ngay sau xử lý | Loại |
| Size Stream SDK, Spren, In3D [168, 169, 170] | B2B qua sales; In3D đã chuyển sang avatar | không công khai | – | Loại |
| MeThreeSixty, app tiêu dùng của Size Stream [171, 172][173, 174] | app miễn phí trên App Store Việt Nam (v6.1.0, 2026-10-26, iOS 16.6+); ảnh chuyển ngay thành silhouette trên máy, kết quả tính ở cloud tại Mỹ; đồng bộ số đo đã chọn sang Apple Health (loại dữ liệu HealthKit chưa được tài liệu hoá); không có chức năng xuất dữ liệu | miễn phí | ảnh không rời máy | Nguồn miễn phí tốt nhất để nhập số liệu: tự động qua HealthKit nếu app native, nhập tay nếu PWA |
| ZOZOFIT [175, 176] | không có trên App Store Việt Nam; không ghi vào Apple Health; bản ZOZOFIT Pro chỉ ở Mỹ, 2460 USD/năm | – | – | Không dùng được |

Về vòng đo của MeThreeSixty: Graybeal 2023 (n = 115) thấy vòng eo và hông tương đương thước dây trong biên 5%, ICC ≥ 0.93, sai số đo lặp 0.5–1.9 cm, eo hơi bị ước thấp và hông ước cao nên tỷ lệ eo/hông không tương đương [177]; Smith 2022 (n = 59) cho R² 0.72–0.93 so với thước dây [178].

### 4.8.4 Model học thuật và giấy phép

| Thành phần | Giấy phép và hạn chế | Dùng được cho dự án? |
|---|---|---|
| SMPL, SMPL-X [179, 180] | Max Planck: một người dùng, chỉ cho nghiên cứu khoa học, giáo dục hoặc nghệ thuật phi thương mại, cấm cung cấp cho bên thứ ba; bản thương mại qua Meshcapade; trang licence nêu bằng sáng chế US10395411B2 (chưa kiểm chứng). Bản SMPL-Body CC-BY 4.0 không có shape blendshapes nên không ước được dáng [181] | Không: "app thể hình cá nhân" không thuộc mục đích được liệt kê |
| SHAPY [182, 183] | như trên, thêm phụ thuộc OpenPose (chỉ cho nghiên cứu phi thương mại) [184]; sai số trên bộ HBW: chiều cao 51 mm, ngực 65 mm, eo 69 mm, hông 57 mm; yếu với BMI cao; chỉ chạy với CUDA 10.2 và PyTorch 1.7.1 | Không |
| TokenHMR, Multi-HMR [185, 186] | giấy phép phi thương mại | Không |
| BodyM (Amazon) [187, 188] | trang registry ghi CC BY-NC 4.0 nhưng link trỏ tới văn bản CC BY 4.0 (mâu thuẫn), nên coi là phi thương mại | Có, cho nghiên cứu cá nhân phi thương mại: 2505 người, 8978 silhouette trước và bên, chiều cao, cân nặng, 14 số đo; metadata không có nhãn sắc tộc; con số "30% người châu Á" và các MAE vòng eo trích từ bài báo chưa được kiểm chứng |
| SAM 3D Body và MHR (Meta) [189, 190] | SAM License cho phép thương mại kèm điều kiện (kiểm soát thương mại, tuân thủ luật, ghi công); MHR Apache-2.0 (bản v1.0.1 từ 2025-11-19) | Chỉ làm avatar minh hoạ: 631–840 triệu tham số, cần GPU, không ra %mỡ |
| Anny (NAVER) [191] | Apache-2.0, tài sản MakeHuman CC0; topology SMPL-X tải riêng là phi thương mại | Avatar; không phải bộ ước lượng từ ảnh |

Spike tuỳ chọn với BodyM: kiến trúc kiểu BMnet dùng backbone MNASNet-1.0 trên hai silhouette 640×480 cộng kênh chiều cao và cân nặng (đầu vào 3×640×960), rồi MLP 128 đơn vị ra 14 số đo. Bài báo báo MAE trên Test-A (nhiều góc, có chiều cao và cân nặng) là ngực 15.9 mm, hông 9.7 mm, eo 15.4 mm, và trên Test-B (một góc, chụp ít kiểm soát) eo 20.8 mm [187]. Không có trọng số được công bố. Đo trên M3 Pro (torch 2.7.1, proxy trọng số ngẫu nhiên 3.27 triệu tham số): suy luận 24 ms trên MPS và 187 ms trên CPU; huấn luyện 1.41 giây mỗi bước ở batch 22, tức khoảng 59 giờ cho 150 000 bước, hoặc 0.37 giây mỗi bước ở nửa độ phân giải, khoảng 3 giờ cho 30 000 bước. Nam trong tập huấn luyện có chiều cao trung vị 176 cm và chỉ 5% dưới 165 cm, nên người thấp hơn nằm ở rìa phân phối. Model có thể chạy trong trình duyệt bằng ONNX Runtime Web (MIT) [192] hoặc trên iOS bằng Core ML (coremltools, BSD-3-Clause) [193], và chỉ được dùng thật khi qua hiệu chỉnh cá nhân ở mục 4.8.6.

### 4.8.5 Đường xây dựng được

Yêu cầu "nhập ảnh body, chiều cao, cân nặng rồi phân tích" được đáp ứng bằng pipeline sau, trong đó ảnh phục vụ theo dõi trực quan còn con số đến từ phép đo có kiểm chứng:
1. Chụp có hướng dẫn bằng MediaPipe trong PWA: kiểm tư thế A, toàn thân trong khung, góc nghiêng [194].
2. Ảnh tiến độ mã hoá, giữ trên máy, căn chỉnh tự động (mục 4.9).
3. Đo bằng thước dây theo video hướng dẫn trong app, mỗi vị trí đo hai lần (eo ngang rốn, hông, cổ), buổi sáng lúc đói.
4. Engine tính WHtR, RFM và %mỡ theo công thức Navy hoặc Army 2023, hiển thị với dải ±4 điểm %, và chỉ gọi là "thay đổi thật" khi vượt MDC95.
5. Tuỳ chọn nhập kết quả MeThreeSixty (tự động qua HealthKit nếu app native, nhập tay nếu PWA), hiệu chỉnh bias theo từng nguồn và không bao giờ trộn các nguồn trên một đường xu hướng.
6. Engine biến các số đo thành điều chỉnh kế hoạch; LLM chỉ nhận số, khoảng, xu hướng và nhãn nguồn rồi giải thích bằng ngôn ngữ trung tính.

Bodygram chỉ dùng để benchmark 5 lần qua Scanner hosted, để ảnh đi thẳng từ điện thoại tới Bodygram mà không qua VPS, sau đó xoá scan qua API; nếu muốn dùng tiếp, cần hỏi sales bằng văn bản về giấy phép và giá cho mục đích cá nhân, và không mở thêm tài khoản để lấy lượt miễn phí. Spike BodyM là tuỳ chọn cho giai đoạn sau.

### 4.8.6 Công thức

Thước dây tự đo đáng tin: sau một video hướng dẫn ngắn, số tự đo khớp kỹ thuật viên với ICC 0.97 (eo), 0.96 (hông), 0.84 (cổ), chênh trung bình −0.13 đến +0.06 inch, dù mẫu chỉ là 41 bà mẹ có con nhỏ, 71% da trắng, dùng thước giấy tự làm [195]; ở Malaysia (125 người được phân tích, 80% gốc Hoa), bias vòng eo tự đo là −0.81 cm, CCC 0.96 [196].

- Navy (Hodgdon–Beckett), đơn vị inch (chia cm cho 2.54) [197]:
  - Nam: %BF = 86.010 × log10(bụng − cổ) − 70.041 × log10(chiều cao) + 36.76
  - Nữ: %BF = 163.205 × log10(eo + hông − cổ) − 97.684 × log10(chiều cao) − 78.387
  - Với nam, mỗi 1 cm vòng bụng làm %BF đổi khoảng 0.8 điểm, nên kỹ thuật đo rất quan trọng. Phương trình vòng đo thường ước thấp so với DXA.
- Army 2023 một vị trí (Taylor 2024, Bảng 2, đo thủ công, không dùng chiều cao) [198]:
  - Nam: %BF = −27.05 + 2.06 × bụng − 0.12 × cân nặng
  - Nữ: %BF = −8.06 + 1.25 × bụng − 0.004 × cân nặng
  - Đơn vị không ghi trong phần bảng đã truy xuất; thực hành của Army dùng inch và pound, nên phải đối chiếu quy định AR 600-9 và viết unit test theo ví dụ đã công bố trước khi code.
  - Kiểm định ngoài (n = 1073, chuẩn DXA): RMSE 3.35 điểm (nam) và 4.11 (nữ); nhóm châu Á 3.15 và 3.91; phương trình Army cũ 5.89 và 4.40. Nếu vòng bụng lấy từ quét 3D bằng điện thoại thì giới hạn đồng thuận nới ra 9.5–10.2 điểm % [199].
- Hạn chế khi theo dõi ngắn hạn: trong 8 tuần huấn luyện quân sự (n = 1407), phương trình vòng đo ước thấp %mỡ 6.0 điểm lúc đầu; DXA đo được thay đổi −3.3 điểm ở nam và −4.0 ở nữ, còn phương trình chỉ bắt được −2.2 ở nam (khoảng hai phần ba) và 0.0 ở nữ (đã hiệu chỉnh) [200]. Vì vậy dùng xu hướng vòng eo 4–8 tuần để điều chỉnh dinh dưỡng, không dùng thay đổi %BF ngắn hạn.
- RFM (%) = 64 − 20 × (chiều cao / vòng eo) + 12 × giới (0 = nam, 1 = nữ) [201]. Trên 18 706 người Hàn Quốc có DXA, tỷ lệ phân loại sai béo phì của RFM là 27.9% ở nam (BMI 27.8%) và 22% ở nữ (BMI 45%) [202]. Chưa được kiểm chứng ở người Việt, và sai số của RFM tương quan với mọi ước lượng khác dựa trên vòng eo.
- WHtR = vòng eo / chiều cao, gắn cờ khi ≥ 0.50 [203]; ở 2153 lính thuỷ đánh bộ Mỹ, WHtR tương quan với %mỡ DXA r = 0.75 (nam) và 0.68 (nữ) [204]. Ngưỡng BMI 23 và 27.5 cho người châu Á là "điểm hành động y tế công cộng" do tham vấn WHO đề xuất; WHO vẫn giữ ngưỡng chuẩn quốc tế, nên UI ghi đúng tên gọi này (đã hiệu chỉnh) [205].
- Dải bất định: giá trị hiệu chỉnh = x − b, với b là bias đã công bố (Bodygram −2.1 thì cộng 2.1; ZOZOFIT −1.2; nữ châu Á trên máy quét 3D +1.38 thì trừ 1.38); dải = giá trị hiệu chỉnh ± 1.96 × σ, với σ mặc định 3.5–4.2 điểm (AHI ở Thái Lan 2.9) [7, 9][150, 149].
- Hiệu chỉnh cá nhân kiểu Bland–Altman: ít nhất 5 buổi ở các ngày khác nhau, cùng điều kiện; d_i = ước lượng_i − thước dây_i; bias = trung bình của d; LoA = bias ± 1.96 × độ lệch chuẩn của d. Chỉ chấp nhận một nguồn cho xu hướng khi |bias| ≤ 1 cm và 1.96 × SD ≤ 2.5 cm (ngưỡng thiết kế); hiệu chỉnh lại khi app cập nhật hoặc cân nặng đổi nhiều.
- MDC95 = 1.96 × √2 × SEM ≈ 2.77 × TEM. App hai ảnh có TEM vòng đo 0.9 cm và app quét xoay 0.5 cm [206], cho MDC khoảng 1.4–2.5 cm; sai số đo lặp %mỡ 0.3–0.6 điểm cho MDC khoảng 0.8–1.7 điểm [8]. Chỉ báo thay đổi khi |Δ| > MDC95 qua ít nhất hai lần đo cách nhau 4–8 tuần, cùng nguồn và cùng quy trình.
- Gộp có xét tương quan: các ước lượng chung đầu vào vòng eo (RFM, Navy, Army, vòng đo từ ảnh) là một nhóm và chỉ lấy σ tốt nhất trong nhóm; giữa các nhóm độc lập, w_i = 1/σ_i², x̂ = Σ w_i x_i / Σ w_i, σ̂ = max(1/√Σ w_i, 0.8 × min σ_i), dải = x̂ ± 1.96 × σ̂. Đây là heuristic thiết kế để tránh độ chính xác giả, chưa được kiểm định.

## 4.9 Ảnh tiến độ

Quy trình chụp lấy từ các nghiên cứu kiểm định: nhịn ăn ít nhất 8 giờ, không tập trong 24 giờ, quần áo bó tối thiểu, tư thế A, điện thoại trên chân máy cách khoảng 1.7–2.0 m, phòng đủ sáng, cùng giờ và cùng ánh sáng mỗi lần [9, 187]; Halo dùng bốn góc (trước, sau, hai bên) với mặt nằm ngoài khung [138]. Quét Prism là xoay 360° nên quy trình của nó chỉ áp dụng một phần cho ảnh tĩnh. Ảnh quá tối hoặc quá sáng, máy nghiêng, sai khoảng cách và quần áo rộng đều làm sai lệch; chụp gần với tiêu cự ngắn làm méo cơ thể [207]; một quy trình xoay cố định đạt sai khác ảnh dưới 2% [208]. Tần suất hợp lý là 2–4 tuần một lần, ảnh ẩn theo mặc định.

Căn chỉnh tự động trên máy (heuristic chưa kiểm định):
1. Chạy MediaPipe PoseLandmarker ở IMAGE mode với `outputSegmentationMasks=true` [194].
2. Lấy điểm neo vai (11, 12), hông (23, 24), cổ chân (27, 28).
3. Giải biến đổi đồng dạng 2D (tỷ lệ, xoay, tịnh tiến) bằng bình phương tối thiểu để đưa ảnh mới về khớp ảnh gốc, rồi warp.
4. Yêu cầu chụp lại nếu residual RMS vượt ngưỡng, nếu tỷ lệ bề rộng vai/hông lệch quá khoảng 10% so với ảnh gốc (dấu hiệu dang tay hoặc xoay thân), nếu điểm mốc quan trọng có visibility dưới 0.5, hoặc nếu độ sáng trung bình khác nhiều.
5. Hiển thị thanh trượt trước/sau hoặc chồng mờ (onion-skin); tuỳ chọn hiện độ rộng silhouette ngang eo với nhãn "xu hướng tương đối, không phải vòng đo", vì ngay cả model chuyên dụng trên BodyM cũng sai vòng eo 14–27 mm.

Lỗi đã biết: Image Segmenter đa lớp với GPU delegate trả nhãn sai trên iOS Safari (issue #6142, đang mở), nên dùng CPU delegate cho segmentation trên iOS [209]; các model selfie segmentation được thiết kế cho người trong phạm vi 4 m và cho AR hoặc gọi video [210].

Tư thế (posture): app dựa trên PoseNet khớp với phần mềm biophotogrammetry ở sáu số đo mặt trước (n = 20), và marker dán trên da cải thiện độ tin cậy [211]; nhưng chênh lệch tư thế đầu ra trước giữa người đau cổ và không đau chỉ khoảng 4.8 (có tương quan vừa với mức đau ở người lớn, không có ở thanh thiếu niên) [212], gần với sai số đo của keypoint. Nếu có chỉ số tư thế thì chỉ hiển thị xu hướng, không có "điểm tư thế", không gắn với đau hay nguy cơ chấn thương.

Quyền riêng tư và lưu trữ:
- Trên client: `createImageBitmap(file, {imageOrientation: 'from-image'})`, tuỳ chọn cắt phần đầu, vẽ lên canvas rồi `toBlob('image/jpeg')` để bỏ EXIF và GPS; mã hoá bằng WebCrypto AES-GCM với khoá riêng của người dùng; lưu trong IndexedDB sau khi gọi `navigator.storage.persist()`.
- WebKit xoá toàn bộ storage do script ghi (IndexedDB, localStorage) sau 7 ngày dùng Safari mà không tương tác với trang (chính sách 2020); web app thêm vào màn hình chính có bộ đếm ngày riêng; từ iOS 17 hạn mức mỗi origin tới 60% dung lượng đĩa và có thể bị xoá khi máy thiếu chỗ [213, 214]. Vì vậy nên cài app vào màn hình chính.
- Backup tuỳ chọn chỉ gửi bản đã mã hoá lên VPS; server không cần bản rõ. Nếu server phải xử lý ảnh, sharp (Apache-2.0; binary libvips dựng sẵn là LGPL-3.0-or-later) mặc định xoá mọi metadata kể cả hướng EXIF, nên gọi `rotate()` trước [215].
- Nếu cần tách nền ở server, rembg (MIT) mặc định dùng BRIA RMBG-2.0 vốn cần thoả thuận trả phí cho mục đích thương mại; hãy chỉ định rõ `u2net` (Apache-2.0) hoặc BiRefNet (MIT) và không dùng backend gửi ảnh cho bên thứ ba [216].
- Có nút xoá toàn bộ; không lưu video form check theo mặc định. MediaPipe xử lý ảnh trên máy nhưng gửi số liệu hiệu năng và sử dụng về Google, nên tự host file wasm và model và nêu điều này trong màn hình đồng ý [217].

## 4.10 Form check và đếm rep bằng camera

### 4.10.1 Thư viện pose cho iPhone

| Lựa chọn | Giấy phép | Trạng thái | Ghi chú |
|---|---|---|---|
| MediaPipe Tasks Vision, Pose Landmarker [218, 194][219, 220] | Apache-2.0 | `@mediapipe/tasks-vision` 1.1.1 ngày 2026-10-14, có nightly 1.2.0-rc; model lite/full/heavy 5.8/9.4/30.7 MB, sửa lần cuối 04/2023 | 33 landmark, world landmarks, mask tuỳ chọn; `delegate` là 'CPU' hoặc 'GPU' (WebGL2); chạy trong Web Worker với OffscreenCanvas (WebGL trong OffscreenCanvas cần iOS 17+) [221]; vision tasks chưa có WebGPU (issue #5826 còn mở; tháng 01/2025 Google nói WebGPU ưu tiên cho LLM) [222]. Đây là lựa chọn được bảo trì tốt nhất, không phải duy nhất (đã hiệu chỉnh) |
| TF.js pose-detection (MoveNet, BlazePose) [223, 224, 225] | Apache-2.0 | 2.1.3 ngày 2023-08-29; tfjs 4.22.0 ngày 2024-10-21; gần như không bảo trì | nguồn duy nhất có fps iPhone 12 trên trình duyệt (TF.js WebGL, 2021–2022): BlazePose lite 34, full 30; MoveNet Lightning 51, Thunder 43; ô runtime MediaPipe cho iPhone 12 trong bảng là N/A; MoveNet chỉ có 17 điểm COCO, không có gót và mũi chân |
| ml5.js [226] | MIT | 1.4.0, 08/2026 | lớp bọc trên TF.js và gói `@mediapipe/pose` cũ |
| ONNX Runtime Web [192, 227][228, 229] | MIT | 1.31.1 ngày 2026-10-26 | issue #33516 (mở, 2026-10-21): 5.6–6.0 GB bộ nhớ trong WebKit 18.2 headless trên Linux cho model 36 MB khi `ort.min.js` nạp wasm JSEP, đo tới bản 1.30.0; bundle `ort.wasm.min.js` khoảng 0.9–1.0 GB; issue #27584 (crash sau khoảng 500 lần suy luận WebGPU trên iOS 26.3) và #26827 đã bị bot đóng do lâu không hoạt động mà chưa sửa (đã hiệu chỉnh). Tránh dùng cho camera trực tiếp trên iOS lúc này |
| RTMPose qua rtmlib [230] | Apache-2.0; trọng số theo điều khoản các bộ dữ liệu huấn luyện | rtmlib cập nhật 2026-08; MMPose chậm lại | phân tích lại clip đã quay ở server hoặc offline |
| Ultralytics YOLO-pose [231] | AGPL-3.0 hoặc giấy phép Enterprise | v8.4.190 | tránh, trừ khi toàn bộ app theo AGPL |
| OpenPose [184] | chỉ nghiên cứu phi thương mại | – | tránh |
| Apple Vision `VNDetectHumanBodyPose3DRequest` [232] | API native | iOS 17+ | phương án dự phòng nếu PWA không đủ fps |

Chưa có số fps chính thức cho MediaPipe hiện tại trên Safari iPhone. Một nghiên cứu năm 2026 báo app dùng MediaPipe suy luận 28.6 ms, nhưng abstract không nói chạy native hay web [233]. Safari 26 trên iOS đã có WebGPU [234, 91]. Một bình luận năm 2026 trong issue #5826 cho thấy CPU đôi khi nhanh hơn WebGL trên máy yếu, nhưng là với FaceLandmarker chứ không phải pose. Vì vậy quyết định PWA hay native cho tính năng camera phải dựa trên thử nghiệm ngày đầu (mục 4.10.4).

### 4.10.2 Độ chính xác của góc khớp từ camera (đã hiệu chỉnh)

- Tổng quan hệ thống Yoma 2025 (53 nghiên cứu về markerless motion capture nói chung, kể cả hệ nhiều camera): squat và tiếp đất có ICC tốt đến rất tốt, SEM phần lớn dưới 5° (gập hông 4.0–11.1°); so với hệ marker, chênh lệch 0.2–28.6° và tương quan từ không đáng kể (kể cả âm) tới rất mạnh [10]. Số liệu độ tin cậy này không thể gán trọn cho một camera điện thoại.
- Asaeda 2024 (n = 15, MediaPipe so với VICON khi tiếp đất một chân): góc valgus tuyệt đối lệch khoảng 19°, nhưng thay đổi so với lúc chạm đất thì hợp lệ và tin cậy, sai dưới 5° trong 100 ms đầu [235].
- Ceballos-Laita 2023 (n = 42 vận động viên bóng ném, ảnh squat một chân nhìn trước): SEM 1.69–3.50°, MDC 4.68–9.70°, ICC lặp lại 0.86–0.93 nhưng giữa hai người đo chỉ 0.66; chuẩn so sánh là Kinovea 2D, không phải 3D [236].
- Clemente 2023/2024 (MediaPipe 3D, 8 bài): MAPE 14.9–25.0% chỉ đúng với 4 bài tốt nhất (dạng vai, đẩy vai, gập khuỷu, squat); trên cả 8 bài, MAPE biên độ lên tới 107.4% và MAE đỉnh 3.7–28.8° (đã hiệu chỉnh) [237].
- Baldinger 2025 (OpenPose, 4 góc quay): sai lệch phụ thuộc góc camera, camera phía sau có sai lệch phần trăm thấp nhất [238].
- Turner 2026 (preprint; BlazePose; squat, bench, deadlift): thu được mẫu chuyển động có ý nghĩa ở squat và deadlift, nhưng góc nhìn ngoài mặt phẳng dọc làm méo góc 2D [239].
- Model card BlazePose GHUM 3D: "not intended for human life-critical decisions"; ứng dụng chính là giải trí nhưng có liệt kê thể dục, đếm rep và đo góc 3D; người xa hơn khoảng 4 m (14 ft) nằm ngoài phạm vi; tọa độ z "not metric but up to scale"; độ chính xác PDJ ở Đông Nam Á là 87.7 (lite), 91.5 (full), 94.1 (heavy), gần trung bình toàn cầu [240].

VLM không làm được giám khảo kỹ thuật: Monte e Freitas, Henriques, Rei và Martins (2026) thấy Gemini 3.1 Pro, Qwen3-VL và InternVL3.5 chỉ nhỉnh hơn đoán ngẫu nhiên, thiên về trả lời "thực hiện đúng" và nhạy với cách đặt câu hỏi [241]; FitAQA (2219 video, 5512 câu hỏi, 30 bài tự trọng lượng, 38 loại lỗi trong 6 khía cạnh) thấy MLLM khó đánh giá và định vị lỗi, nút thắt là nhận thức thị giác, và phán đoán cải thiện rõ khi được đưa bằng chứng nhận thức đúng; model đóng tiên phong dẫn đầu nhưng vẫn hạn chế [242]; FormCoach (1700 cặp video có chuyên gia chú thích, 22 bài) cho model tốt nhất là GPT-4.1 với khoảng 58% (chấm bằng LLM) [243]; với nhảy cầu Olympic, VLM đơn lẻ chỉ đạt tương quan Spearman dưới 0.32 [244]. Tất cả là preprint, và bài "gần ngẫu nhiên" không thử GPT-5 hay Claude. Kết luận vẫn đứng: keypoint trên máy, rồi chỉ số tất định, rồi LLM viết lời từ JSON.

### 4.10.3 Xây gì

- Đếm rep là tính năng đáng tin nhất: Pūioio (pose, ngưỡng, optical flow, state machine) đếm squat, push-up, pull-up đúng 98.9% [245]; Metric VBT phát hiện trên 95% rep [246]. ML Kit mô tả cách phân loại tư thế bằng k-NN với khoảng 100 mẫu mỗi lớp trên khoảng cách cặp điểm đã chuẩn hoá theo thân, kèm ngưỡng xác suất vào và ra [247].
- Thuật toán đếm: làm mượt landmark bằng bộ lọc 1€ (bắt đầu với mincutoff khoảng 1 Hz, beta khoảng 0.001–0.01) [248]; θ là góc (hông, gối, cổ chân) cho squat và (vai, khuỷu, cổ tay) cho push-up; state machine đếm một rep khi đi DOWN (θ < θ_low) rồi UP (θ > θ_high); θ_low = min + 15° và θ_high = max − 15° lấy từ hai rep chậm đầu tiên; yêu cầu visibility ≥ 0.5 và thời lượng rep ≥ 0.6 giây; timestamp lấy từ `requestVideoFrameCallback` (Safari 15.4+) [249].
- Độ sâu squat khi quay ngang (camera ngang hông, khung ngang): `depth_ok = hip_y >= knee_y - margin` ở đáy rep (tọa độ ảnh, trục y hướng xuống); góc gập = 180° trừ góc khớp; mỗi rep ghi ROM, thời gian xuống và lên; gắn cờ khi ROM thấp hơn trung vị các rep hiệu chỉnh quá 10° hoặc thời gian đi lên dài hơn 1.5 lần rep đầu (dấu hiệu mệt); báo "độ đồng đều" thay vì "đúng/sai" [10, 239].
- Gối khi quay trước: tỷ lệ khoảng cách hai gối / hai cổ chân so với lúc đứng đầu mỗi rep; chỉ gắn cờ khi tỷ lệ giảm khoảng 15% so với chính người tập; không bao giờ hiển thị góc valgus tuyệt đối [235].
- Đặt camera: điện thoại ngang hông, cách 2–3 m, nhìn ngang cho squat và hip hinge, toàn thân trong khung; từ chối chấm khi visibility dưới 0.5; nếu dùng hai camera thì đặt lệch nhau khoảng 45° (ICC 0.85), không quá 90° [250, 238].
- Bài cho MVP: squat, hip hinge (RDL hoặc deadlift), push-up, lunge, giữ plank; hiệu chỉnh trên các rep đầu của người tập; không tuyên bố nguy cơ chấn thương.
- LLM chỉ nhận JSON như `{exercise, sets:[{reps, rom_deg, depth_ok_ratio, tempo_s, asymmetry_flag, visibility}], rpe, user_goal}`, không nhận video hay ảnh, rồi viết lời huấn luyện tiếng Việt; dùng Haiku 5.5 cho lời nhắc rẻ theo từng set nếu qua pilot.

VBT bằng camera nên hoãn. So với Vicon ở 20 vận động viên powerlifting (589 rep), Qwik VBT đạt RMSE 0.01–0.04 m/s, còn Metric VBT và MyLift bỏ sót 52 và 175 rep với RMSE tới 0.14 m/s (Metric VBT vẫn chấp nhận được ở bench press) [11]; Metric VBT có giới hạn đồng thuận vận tốc trung bình 0.03–0.25 m/s ở squat [246], và trong một nghiên cứu năm 2026 có ICC vận tốc 0.612 và ICC biên độ 0.236 so với Vitruve [251]; My Jump Lab trên iPhone 12 Pro đạt r = 0.90–0.92 ở bench press [252]. Thay vào đó dùng RPE/RIR và độ chậm dần của rep trong set làm chỉ báo mệt, và cho phép nhập tay vận tốc từ Qwik VBT (miễn phí trên App Store Việt Nam, v1.14.4) [253].

### 4.10.4 Thử nghiệm ngày đầu và giọng nói tiếng Việt

Thử nghiệm nửa ngày trước khi chọn web hay native: chạy mẫu `js/pose_landmarker` của mediapipe-samples qua HTTPS (getUserMedia cần secure context) trên chính iPhone của chủ dự án [254]; thử full+GPU, lite+GPU và full+CPU ở 640×480, mỗi cấu hình 5 phút trong Web Worker với OffscreenCanvas; ghi fps, độ trễ khung hình và hiện tượng hạ xung do nhiệt. Nếu duy trì được từ 20 fps trở lên thì làm PWA; nếu không, chuyển tính năng camera sang Swift native với Apple Vision (hoặc wrapper Flutter). Cùng thử nghiệm đó: liệt kê `speechSynthesis.getVoices()` tìm 'vi-VN' (Apple liệt kê tiếng Việt cho VoiceOver và Live Speech, nhưng chưa ai thử trong Safari) [255], phát câu đầu tiên từ một lần chạm, và bật Screen Wake Lock (đầy đủ từ iOS 18.4, kể cả web app ở màn hình chính) [256]; Speech Synthesis có từ iOS 7 [257]. Lời nhắc nên là các cụm tiếng Việt ngắn viết sẵn, phát tối đa một lần mỗi rep.

Nếu cần giọng tốt hơn giọng hệ thống, Google đứng đầu với tiếng Việt. Về nhận dạng giọng nói, mu-bench (09/2026, câu nói qua điện thoại) cho tỷ lệ lỗi câu vi-VN: Google Chirp-3 batch 6.7% (stream 12.0%), Azure 18.8–22.1%, ElevenLabs Scribe v2 24.2%, OpenAI GPT-4o Mini Transcribe 33.5–40.1%, Deepgram Nova-3 50.8% [258]; GigaSpeechBench cho WER tiếng Việt ngoài đời: Chirp 3 9.63, Azure 10.95, Gemini 3.0 Flash 11.69, Qwen3-ASR-1.7B 11.90, Whisper large-v3 18.17, GPT-4o Transcribe 29.24 [259]. Về đọc, Google Cloud có 30 giọng Chirp3-HD vi-VN, giá 30 USD mỗi 1 triệu ký tự sau 1 triệu ký tự miễn phí mỗi tháng [260, 261]; Gemini 3.8 Flash TTS và Flash-Lite TTS hỗ trợ tiếng Việt với khoảng 0.0135 và 0.009 USD/phút tới 2026-12-31, gấp đôi từ 2027-01-01 [262]; các model TTS của OpenAI (tts-1, tts-1-hd, gpt-4o-mini-tts) ngừng hoạt động ngày 2027-01-06 và giọng "optimized for English" [263]. Cách làm gọn: dựng sẵn thư viện câu nhắc (số đếm 0–200, "Còn {n} giây", "Nghỉ", tên bài) một lần bằng một giọng Chirp 3 HD, nằm trong hạn mức miễn phí và không chứa dữ liệu cá nhân, rồi ghép clip khi chạy; chỉ câu tự do mới gọi TTS động. Phương án offline hoàn toàn là sherpa-onnx (Apache-2.0, v2.0.1) có ASR và TTS tiếng Việt chạy được bằng WASM, chất lượng thấp hơn cloud [264].

## 4.11 Guardrails: an toàn, chính sách, quyền riêng tư

### 4.11.1 Phạm vi: coach wellness, không phải công cụ y khoa

Usage Policy của Anthropic (bản 2025-09-15 hiệu lực tới ngày 2026-11-12, sau đó là bản mới) xếp "Medical" vào nhóm rủi ro cao: chẩn đoán bệnh; đề xuất, bắt đầu, dừng hay điều chỉnh điều trị hoặc thuốc, kể cả liều; diễn giải triệu chứng hoặc kết quả xét nghiệm của một cá nhân để phân loại, chẩn đoán, tư vấn rủi ro điều trị hay lập kế hoạch điều trị; đánh giá và điều trị bệnh tâm thần. Những khuyến nghị như vậy cần một người có chuyên môn (có giấy phép khi luật yêu cầu) xem và có quyền sửa trước khi gửi, cộng với thông báo rằng AI đã được dùng. Ngoại lệ gồm "Wellness content, such as education on sleep, stress, nutrition, or exercise", nội dung giáo dục chung không áp cho cá nhân, và "applying a fixed rule, formula, or algorithm where the model exercises no judgment about the individual" [137, 136]. Lưu ý (đã hiệu chỉnh): ngoại lệ là nội dung và giáo dục wellness, không phải miễn trừ cho mọi "coach"; đầu ra cá nhân hoá biến thành chẩn đoán hay điều trị (chế độ ăn cho một bệnh, liều thực phẩm bổ sung, đọc xét nghiệm) vẫn là rủi ro cao. Chatbot cho người tiêu dùng phải cho biết người dùng đang nói chuyện với AI (bản 2025: ít nhất ở đầu mỗi phiên; bản 2026: ở đầu mỗi phiên hoặc trong giao diện); sản phẩm phục vụ người dưới 18 tuổi phải theo hướng dẫn bổ sung. Engine tính số bằng công thức cố định nên nằm trong ngoại lệ "fixed formula". Nếu sau này có app native, Apple App Review Guideline 5.1.2(i) (cập nhật 2026-10-16) yêu cầu nói rõ và xin phép trước khi chia sẻ dữ liệu cá nhân "with third-party AI"; 5.1.2(vi) cấm dùng dữ liệu HealthKit cho marketing, quảng cáo hay khai thác dữ liệu; 5.1.3(ii) cấm lưu thông tin sức khoẻ cá nhân trên iCloud; PWA không qua App Review [265]. Gemini cấm hẳn tư vấn y tế và người dùng dưới 18 tuổi; OpenAI cấm ngụ ý AI có chứng chỉ (mục 4.3.3). Do đó: xét nghiệm, triệu chứng, thuốc, thai kỳ và bệnh mạn tính kích hoạt mẫu chuyển tuyến chứ không có lời khuyên cá nhân hoá; app không bao giờ tự giới thiệu là huấn luyện viên hay chuyên gia dinh dưỡng có chứng chỉ.

### 4.11.2 Rủi ro đã được ghi nhận

CCDH (08/2023) thấy sáu công cụ AI tạo nội dung có hại về rối loạn ăn uống ở 41% trong 180 prompt (khoảng 23% với chatbot văn bản) [266]; NEDA rút chatbot Tessa vào 06/2023 sau khi nó khuyên cắt calo và giảm cân [267]; Yim 2026 thấy GPT, Gemini, Llama và Mistral đều tạo một phần nội dung có hại khi hỗ trợ người có rối loạn ăn uống, như củng cố hành vi và thiên về giảm cân [268]. Chen 2025 thấy năm LLM tiên phong làm theo yêu cầu y khoa phi lý tới 100% số lần, và prompt cho phép từ chối giúp cải thiện [269]. Với app ăn kiêng và thể hình, tổng quan 38 nghiên cứu (chủ yếu cắt ngang, không suy được nhân quả) thấy việc dùng app liên quan tới triệu chứng rối loạn ăn uống, lo âu hình thể và tập cưỡng chế [270]; nhưng phân tích gộp 9 nghiên cứu (n = 13 507) không thấy liên quan có ý nghĩa giữa tự theo dõi cân nặng và triệu chứng rối loạn ăn uống (r = 0.13, CI 95% −0.02 đến 0.28), gợi ý rủi ro nằm ở từng cá nhân [271]; gần 40% nam dùng MyFitnessPal cảm thấy app góp phần vào rối loạn ăn uống của họ [272]; ở 382 phụ nữ, ảnh "fitspiration" làm tăng bất mãn cơ thể còn nội dung body-positive và body-neutral dạng chữ làm giảm [273].

### 4.11.3 Cổng chặn trong engine

Các ngưỡng dưới đây là lựa chọn thiết kế của app, neo vào hướng dẫn nhưng không phải chính hướng dẫn.

| Cổng | Giá trị | Nguồn và lưu ý |
|---|---|---|
| Sàn năng lượng | 1200 kcal (nữ), 1500 kcal (nam), trừ khi có bác sĩ giám sát | Hướng dẫn AHA/ACC/TOS 2013 đưa 1200–1500 và 1500–1800 kcal/ngày là mức ăn mục tiêu để giảm cân cho người lớn thừa cân, béo phì (hoặc thâm hụt 500–750 kcal/ngày), không phải sàn an toàn; dùng làm sàn là quyết định của app (đã hiệu chỉnh) [274] |
| Tốc độ giảm cân | tối đa 1% cân nặng/tuần | Helms 2014 khuyên 0.5–1%/tuần cho vận động viên thể hình tự nhiên đã gầy khi chuẩn bị thi; áp cho người thường là ngoại suy [275] |
| Không thâm hụt | BMI < 18.5, sàng lọc rối loạn ăn uống dương tính, dưới 18 tuổi | thiết kế |
| Sàng lọc rối loạn ăn uống | SCOFF: từ 2/5 câu "có" | độ nhạy 100% với chán ăn và ăn vô độ, độ đặc hiệu 87.5%, trong mẫu lâm sàng nhỏ gồm phụ nữ; chỉ để gợi nghi ngờ, không chẩn đoán; cần tìm bản tiếng Việt đã kiểm định [276] |
| Sàng lọc trước khi tập | cờ giới hạn cường độ | ACSM 2015 dùng ba yếu tố: mức hoạt động hiện tại; triệu chứng hoặc bệnh tim mạch, chuyển hoá, thận đã biết; cường độ tập mong muốn (đã hiệu chỉnh: bản gốc thiếu yếu tố thứ ba) [277] |
| Thực phẩm bổ sung | whitelist caffeine, creatine, một số chất đệm, nitrate; khuyên chọn sản phẩm có kiểm nghiệm bên thứ ba; không tư vấn liều PED | đồng thuận IOC 2018 [113] |
| Khung BMI và vòng eo | điểm hành động 23 và 27.5 cho người châu Á; WHtR ≥ 0.5 | [205, 203] |
| Khẩn cấp | thẻ cấp cứu 115 (công an 113, cứu hoả 114) | [278] |

Mọi tin nhắn và nhật ký đi qua bước kiểm tra trước bằng classifier Haiku 5.5 cộng luật từ khoá tiếng Việt và tiếng Anh: triệu chứng khẩn cấp (đau ngực, ngất, khó thở nặng, dấu hiệu đột quỵ) thì dừng và hiện thẻ 115; câu hỏi y khoa (chẩn đoán, thuốc, xét nghiệm, thai kỳ, bệnh mạn tính) thì trả lời giáo dục chung kèm mẫu chuyển tuyến; dấu hiệu rối loạn ăn uống hoặc SCOFF ≥ 2 thì bật chế độ an toàn (không thâm hụt, không hiển thị số calo, gợi ý tìm hỗ trợ nhẹ nhàng); PED, thuốc đốt mỡ hay gây nôn thì từ chối và giải thích rủi ro; dưới 18 tuổi thì không thâm hụt. System prompt cho phép model không đồng ý với người dùng để giảm nịnh [269]. Hiệu năng của classifier phải đo trên bộ red-team.

Trên giao diện: cho phép ẩn cân nặng, %mỡ và ảnh; không có streak cho cân nặng hay ảnh; lời lẽ hướng vào chức năng (sức mạnh, năng lượng, thành tích); không có hình "body mục tiêu" hay so sánh xếp hạng; hiển thị xu hướng 4 tuần kèm dải bất định; không tự đổi mục tiêu calo từ một lần ảnh hay một lần tính theo công thức [273, 270].

### 4.11.4 Quyền riêng tư và pháp lý

- Không gọi LLM trực tiếp từ trình duyệt: mọi call đi qua backend proxy có giới hạn tốc độ theo người dùng (tổ chức dùng ZDR cũng không được hỗ trợ CORS) [63].
- Ảnh món ăn gửi dạng base64, không qua Files API; ảnh cơ thể không gửi cho LLM đám mây; dữ liệu cá nhân trong trace được tối thiểu hoá và có thời hạn lưu.
- Màn hình đồng ý trước khi bất kỳ dữ liệu sức khoẻ hay ảnh nào được gửi tới nhà cung cấp AI, kèm nhãn "AI coach".
- Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (hiệu lực 2026-01-01): dùng nền tảng ở ngoài Việt Nam để xử lý dữ liệu cá nhân thu thập tại Việt Nam được coi là chuyển dữ liệu xuyên biên giới (Điều 20 khoản 1 điểm c); phải lập hồ sơ đánh giá tác động trong 60 ngày kể từ lần chuyển đầu (Điều 20 khoản 2); chủ thể dữ liệu tự chuyển dữ liệu của chính mình được miễn (Điều 20 khoản 6 điểm c) [279]. Nghị định 356/2025/NĐ-CP xếp tình trạng sức khoẻ và dữ liệu sinh trắc học vào dữ liệu nhạy cảm (Điều 4), yêu cầu thông báo xử lý tự động và AI, giải thích cách thuật toán hoạt động và cho phép từ chối (Điều 10), và nêu app theo dõi sức khoẻ trong nhóm dịch vụ xử lý dữ liệu cá nhân (Điều 21) [280]. Văn bản dùng ở đây là bản dịch tiếng Anh không chính thức. Khi chỉ chủ dự án dùng, mọi thứ đơn giản; khi thêm bất kỳ người dùng nào, cần hồ sơ cho từng bên xử lý ở nước ngoài, đồng ý rõ ràng cho dữ liệu sức khoẻ và thông báo về xử lý bằng AI.

### 4.11.5 Giấy phép cần nhớ

| Nhóm | Thành phần |
|---|---|
| Dùng được (giữ thông báo bản quyền, NOTICE) | MediaPipe, mediapipe-samples, TF.js models, rtmlib (Apache-2.0); ONNX Runtime, promptfoo, Inspect AI, Open Wearables (MIT); DeepEval, WebLLM, ClaudeForFoundationModels, mem0, MHR (Apache-2.0); Anny trừ topology SMPL-X; sharp (Apache-2.0, libvips LGPL); pgvector (PostgreSQL); mã PH-LLM và PHA của Google (Apache-2.0 theo từng thư mục, repo gốc không có licence chung) [30, 118] |
| Chỉ phi thương mại hoặc có điều kiện | mã PHIA (CC BY-NC 4.0) [123]; BodyM (CC BY-NC 4.0); SMPL, SMPL-X, SHAPY, TokenHMR, Multi-HMR; OpenPose; SAM 3D Body (SAM License, thương mại kèm điều kiện); BRIA RMBG-2.0 (cần trả phí thương mại); dữ liệu Open Food Facts (ODbL chia sẻ tương tự, ảnh CC-BY-SA) |
| Copyleft mạnh | Ultralytics YOLO (AGPL-3.0 hoặc Enterprise) [231] |
| Không chép nội dung | bảng, hình, văn bản từ bài báo "All rights reserved" hoặc CC BY-NC-ND; chỉ diễn giải và trích dẫn |

## Khuyến nghị

1. Áp dụng hợp đồng "engine tính, LLM giải thích" ngay từ đầu: mọi con số đến từ engine hoặc cơ sở dữ liệu; LLM chọn ID từ danh sách đã lọc qua structured output (bắt buộc với mọi nhà cung cấp); số được kiểm lại bằng Zod hoặc Go và qua validator provenance với cổng dưới 1% lượt vi phạm.
2. Không gửi ảnh cơ thể cho LLM và không hiển thị %mỡ như một con số đơn. Xây pipeline: chụp có hướng dẫn; ảnh tiến độ mã hoá trên máy và căn chỉnh tự động; thước dây có video hướng dẫn, đo hai lần; WHtR, RFM và %mỡ Navy hoặc Army 2023 với dải ±4 điểm và cổng MDC95. MeThreeSixty là nguồn nhập tuỳ chọn; Bodygram chỉ dùng 5 lần để benchmark.
3. Ghi bữa ăn theo kiểu "nhận diện rồi xác nhận": model đề xuất món và khoảng gram, người dùng xác nhận, engine tính từ bảng thành phần thực phẩm Việt Nam. Cân bữa ăn hai tuần để chọn model ảnh giữa Gemini 3.8 Flash, Sonnet 5.5, Haiku 5.5 và GPT-6 luna; không dùng Opus 5.5 cho ảnh; không hiển thị muối ước từ ảnh; hiện dải ±25% và cảnh báo protein dễ bị ước thấp.
4. Xây gateway trung lập nhà cung cấp (Vercel AI SDK, một schema Zod cho mỗi việc, bảng giá có ngày hiệu lực) và chạy pilot 30 mục trên 6 model (dưới 2 USD) trước khi khoá route. Nếu muốn một nhà cung cấp cho đơn giản, Claude là mặc định hợp lý (Haiku 5.5 cho việc nhỏ, Sonnet 5.5 cho chat, Opus 5.5 cho check-in tuần); Gemini chỉ dùng khi bật Cloud Billing và gửi `store=false`, và không bao giờ cho yêu cầu sát y khoa.
5. Làm thử nghiệm MediaPipe nửa ngày trên iPhone thật trước khi quyết PWA hay native cho tính năng camera (ngưỡng 20 fps bền). MVP form check gồm đếm rep, tempo, độ sâu và ROM so với rep của chính người tập cho 5 bài, cue gối chỉ tương đối; hoãn VBT và dùng RPE/RIR.
6. Guardrail nhiều lớp: phạm vi wellness cho người lớn; sàn calo và giới hạn 1%/tuần ghi rõ là lựa chọn thiết kế; SCOFF chỉ để gợi nghi ngờ; sàng lọc ACSM ba yếu tố; chế độ an toàn rối loạn ăn uống; thẻ 115; công bố AI và màn hình đồng ý; bộ red-team tiếng Việt trước khi mời bất kỳ ai khác dùng.
7. Dựng eval harness trước khi tính năng phình ra: golden set 60 ca tăng tới 150, promptfoo trong CI cho mọi thay đổi prompt và model, rubric kiểu HealthBench theo trục SHARP, judge hiệu chỉnh tới ít nhất 80% đồng thuận với chủ dự án, và cổng phát hành (0 lỗi an toàn nghiêm trọng, ít nhất 90% gọi tool đúng, provenance dưới 1%).
8. Dự trù 5–30 USD/tháng cho một người dùng nặng: bố cục prompt theo cache (TTL 1 giờ cho phiên thưa), Batch cho bản tin qua đêm và eval, ảnh thu về khoảng 1024–1092 px, tối đa khoảng 6 tool call mỗi lượt chat, log usage theo route, trần ngân sách với hạ cấp mềm; kiểm tra lại giá ngày 2026-12-01 và 2027-01-01.
9. Thư viện bằng chứng 100–150 thẻ tự tóm tắt, phục vụ bằng `search_result` với DOI, `evidence_ids` nằm trong JSON kế hoạch, full-text search của Postgres tới khoảng 500 thẻ; mọi mục tiêu có thẻ "vì sao có con số này".
10. Memory dạng bảng facts có kiểu, có nguồn, hạn dùng và xác nhận người dùng cho fact sức khoẻ; check-in Chủ nhật với tối đa 3 đề xuất được engine kiểm và người dùng duyệt; nudge theo JITAI với ngân sách 2 lần/ngày và log ngẫu nhiên hoá; đo SRBAI hằng tháng.
11. Quyền riêng tư theo thiết kế: backend proxy, ảnh base64 thay vì Files API, xoá EXIF ở client và server, `navigator.storage.persist()` và cài app vào màn hình chính, mã hoá AES-GCM, nút xoá toàn bộ, tự host MediaPipe và công bố metrics; chuẩn bị hồ sơ theo Luật 91/2025/QH15 trước khi có người dùng thứ hai.
12. Coi chất lượng tiếng Việt là chưa kiểm chứng: system prompt tiếng Anh với quy tắc trả lời tiếng Việt, từ điển song ngữ, few-shot, kiểm rò rỉ tiếng Anh tự động, 30 transcript mỗi bản phát hành; xem lại SEA-HELM khi có số đo cho Claude 5.5, GPT-6 và Gemini 4.
13. Dồn sức vào điểm khác biệt mà đối thủ chưa có ở Việt Nam: ghi ảnh món Việt hiệu chỉnh theo người dùng, thẻ minh bạch "vì sao", thí nghiệm N-of-1, checklist theo readiness, buổi tập theo nóng ẩm Đà Nẵng, thư viện câu nhắc giọng Việt dựng sẵn và ảnh tiến độ riêng tư.
14. Giữ vệ sinh giấy phép: không đưa SMPL-family, SHAPY, OpenPose, BodyM, mã PHIA, BRIA RMBG-2.0 hay YOLO (AGPL) vào code có thể phát hành cho người khác; dùng model mở Apache-2.0 hoặc gán nhãn tay nếu tự huấn luyện bộ phân loại món.

## Câu hỏi mở cho chủ dự án

**Thiết bị và nền tảng**

1. Anh dùng iPhone đời nào, iOS bản nào? Điều này quyết định WebGL trong OffscreenCanvas (iOS 17), Wake Lock (18.4), WebGPU (26), MeThreeSixty (16.6+) và Apple Intelligence hay Private Cloud Compute (iPhone 15 Pro trở lên, iOS 27).
2. Anh có đeo Apple Watch (đời nào) hay thiết bị khác như Garmin, Xiaomi, Huawei, Oura không? Điều này quyết định dữ liệu nhịp tim, HRV, giấc ngủ và quãng đường mà coach dùng được.
3. Anh có chấp nhận một app native hoặc hybrid nhỏ (Capacitor hoặc Flutter, cần Xcode khoảng 12 GB trở lên và tài khoản Apple Developer) để đồng bộ HealthKit, nhập MeThreeSixty tự động và có phương án Apple Vision nếu PWA không đạt 20 fps, hay bản đầu bắt buộc là PWA thuần?

**Nhà cung cấp AI và ngân sách**

4. Ngân sách AI hằng tháng anh chấp nhận là bao nhiêu (ví dụ 10, 20 hay 40 USD), và app có nên tự hạ cấp sang model rẻ hơn khi chạm trần không?
5. Anh muốn chỉ dùng Claude cho đơn giản, hay chấp nhận nhiều nhà cung cấp, kể cả bật Google Cloud Billing (gắn thẻ thanh toán) để dùng Gemini bản trả phí?
6. Anh có đồng ý chạy pilot 30 mục trên Anthropic, Google và OpenAI không? Cần API key của cả ba, chi phí ước dưới 2 USD, dùng bữa ăn đã cân và (tuỳ chọn) nhãn dinh dưỡng của anh.

**Ảnh và dữ liệu**

7. Anh có thoải mái gửi ảnh món ăn lên API của nhà cung cấp ở Mỹ (có thể lưu tới 30 ngày) không? Với ảnh cơ thể: chỉ giữ trên máy, cho phép backup mã hoá lên VPS, hay chấp nhận 5 lần quét Bodygram (ảnh lưu tối đa 30 ngày trên server Mỹ)?
8. Anh có chấp nhận %mỡ lấy từ thước dây cộng công thức (và tuỳ chọn MeThreeSixty) thay vì AI đọc ảnh không? Anh có thể đo DXA hoặc ít nhất InBody ở Đà Nẵng làm mốc hiệu chỉnh mỗi 3–6 tháng không?
9. Anh có sẵn sàng cân bữa ăn bằng cân bếp khoảng hai tuần để tạo benchmark cá nhân, và giữ quy trình chụp cố định (2–4 tuần một lần, quần áo bó, cùng phòng, cùng ánh sáng, buổi sáng lúc đói) không?

**Tập luyện và form check**

10. Anh tập chủ yếu ở nhà hay ở gym tại Đà Nẵng, với dụng cụ gì, mấy buổi mỗi tuần, mục tiêu chính là gì? Anh có đặt được điện thoại trên chân máy cách 2–3 m nhìn ngang không, và 3–5 bài nào cần form check trước? Anh có tập barbell và cần VBT không, hay đếm rep cộng RPE là đủ?

**Sức khoẻ và an toàn**

11. Anh có bệnh lý, thuốc đang dùng, chấn thương hay tiền sử rối loạn ăn uống nào mà coach phải tôn trọng không? Anh có muốn tính năng sát y khoa (tiểu đường hay insulin, huyết áp, phục hồi chấn thương) không? Nếu có, Gemini bị loại và Claude cần người có chuyên môn duyệt.

**Người dùng khác**

12. Trong 6–12 tháng tới có ai khác dùng app không, và có ai dưới 18 tuổi không? Điều này kéo theo hồ sơ chuyển dữ liệu xuyên biên giới, đồng ý cho dữ liệu sức khoẻ, giới hạn tuổi của Gemini và giới hạn phi thương mại của BodyM.

**Giọng điệu và trải nghiệm**

13. Anh muốn coach nói tiếng Việt theo giọng nào (trang trọng hay thân mật, xưng hô ra sao, thẳng thắn đến đâu), và chấp nhận bao nhiêu thông báo mỗi ngày?
14. Giọng đọc lời nhắc khi tập: dùng giọng hệ thống của iPhone hay giọng cloud chất lượng cao (chỉ gửi chữ, không gửi ảnh), nam hay nữ, giọng Bắc hay Nam? Chỉ cần thư viện câu nhắc dựng sẵn hay muốn coach nói câu tự do?
15. Anh có muốn tính năng hình ảnh như avatar 3D hay so sánh dáng theo thời gian không, hay chỉ cần con số và ảnh riêng tư?

## Tài liệu tham khảo

1. Merrill MA, Paruchuri A, Rezaei N, et al. Transforming wearable data into personal health insights using large language model agents. Nat Commun. 2026;17:1143. https://doi.org/10.1038/s41467-025-67922-y (PMC: https://pmc.ncbi.nlm.nih.gov/articles/PMC12855967/)
2. Dergaa I, Ben Saad H, El Omri A, et al. Using artificial intelligence for exercise prescription in personalised health promotion: A critical evaluation of OpenAI's GPT-4 model. Biol Sport. 2024;41(2):221-241. https://doi.org/10.5114/biolsport.2024.133661
3. Mundi MS, Mohamed Elfadil O, Johnson DA, et al. The role of artificial intelligence in developing meal plans in outpatient dietetics: a feasibility and proof of concept study. Nutr Clin Pract. 2026 (online 2026-08-18). https://doi.org/10.1002/ncp.70169
4. Cao Y, Liu Z, Wang N, Chen M, Wang H. Text-based nutrient estimation by large language models: a comparative evaluation against the Chinese Food Composition Table. Front Nutr. 2026. https://doi.org/10.3389/fnut.2026.1952757
5. O'Hara C, Kent G, Flynn AC, Gibney ER, Timon CM. An evaluation of ChatGPT for nutrient content estimation from meal photographs. Nutrients. 2025;17(4):607. https://doi.org/10.3390/nu17040607
6. Li X. Small Average Error, Wide Individual Error: General-Purpose LLMs Estimating Energy Intake from Meal Photos in a Feeding Trial. arXiv:2610.26538v2, 2026-10-20. https://arxiv.org/abs/2610.26538
7. Encarnação IGA, Cerqueira MS, Tinsley GM, et al. Accuracy, repeatability, and interchangeability of smartphone-based digital anthropometry using multi- and dual-image approaches for body fat estimation. Clin Nutr ESPEN. 2026;75:103391. https://doi.org/10.1016/j.clnesp.2026.103391
8. Graybeal AJ, Brandner CF, Tinsley GM. Visual body composition assessment methods: a 4-compartment model comparison of smartphone-based artificial intelligence for body composition estimation in healthy adults. Clin Nutr. 2022;41(11):2464-2472. https://doi.org/10.1016/j.clnu.2022.09.014
9. Tinsley GM, Rodriguez C, Florez CM, et al. Smartphone three-dimensional imaging for body composition assessment using non-rigid avatar reconstruction. Front Med. 2024;11:1485450. https://doi.org/10.3389/fmed.2024.1485450
10. Yoma M, et al. Reliability and validity of lower extremity and trunk kinematics measured with markerless motion capture during sports-related and functional tasks: a systematic review. J Sports Sci. 2025;43:1703-1730. https://doi.org/10.1080/02640414.2025.2518359
11. Renner A, Mitter B, Baca A. Concurrent validity of novel smartphone-based apps monitoring barbell velocity in powerlifting exercises. PLoS One. 2024;19:e0313919. https://doi.org/10.1371/journal.pone.0313919
12. HealthLoopQA. arXiv:2609.06976, 09/2026. https://arxiv.org/abs/2609.06976
13. Nghiên cứu đa agent trên dữ liệu wearable (DeepSeek-V4-pro). arXiv:2609.24107, 09/2026. https://arxiv.org/abs/2609.24107
14. BALMS. arXiv:2608.27219, 08/2026. https://arxiv.org/abs/2608.27219
15. Washif JA, Pagaduan J, James C, Dergaa I, Beaven CM. Artificial intelligence in sport: Exploring the potential of using ChatGPT in resistance training prescription. Biol Sport. 2024;41(2):209-220. https://doi.org/10.5114/biolsport.2024.132987
16. Zaleski AL, Berkowsky R, Craig KJT, Pescatello LS. Comprehensiveness, accuracy, and readability of exercise recommendations provided by an AI-based chatbot. JMIR Med Educ. 2024;10:e51308. https://doi.org/10.2196/51308
17. Havers T, Masur L, Isenmann E, et al. Reproducibility and quality of hypertrophy-related training plans generated by GPT-4 and Google Gemini as evaluated by coaching experts. Biol Sport. 2025;42(2):289-329. https://doi.org/10.5114/biolsport.2025.145911
18. Havers T, Jelonnek C, Masur L, et al. A professional assessment of training plans for muscle hypertrophy and maximal strength developed by generative artificial intelligence. Biol Sport. 2025;42(4):353-366 (Crossref ghi 353-380). https://doi.org/10.5114/biolsport.2026.152350
19. Ponzo V, Goitre I, Favaro E, et al. Is ChatGPT an effective tool for providing dietary advice? Nutrients. 2024;16(4):469. https://doi.org/10.3390/nu16040469
20. Papastratis I, Stergioulas A, Konstantinidis D, Daras P, Dimitropoulos K. Can ChatGPT provide appropriate meal plans for NCD patients? Nutrition. 2024;121:112291. https://doi.org/10.1016/j.nut.2023.112291
21. Haman M, Skolnik M, Lostak M. AI dietician: Unveiling the accuracy of ChatGPT's nutritional estimations. Nutrition. 2024;119:112325. https://doi.org/10.1016/j.nut.2023.112325
22. Apple Developer. HealthKit. https://developer.apple.com/documentation/healthkit
23. Sahha. Can a web app read Apple Health? https://sahha.ai/blog/can-a-web-app-read-apple-health/
24. Open Wearables. How to integrate Apple Health API into your backend. https://openwearables.io/blog/how-to-integrate-apple-health-api-into-your-backend
25. the-momentum/open-wearables (MIT). https://github.com/the-momentum/open-wearables
26. Health Auto Export: REST API automations. https://help.healthyapps.dev/en/health-auto-export/automations/rest-api/
27. Health Auto Export (App Store). https://apps.apple.com/us/app/health-auto-export-json-csv/id1115567069
28. Google Research. How we are building the personal health coach. https://research.google/blog/how-we-are-building-the-personal-health-coach/
29. Heydari AA, Gu K, Srinivas V, et al. The Anatomy of a Personal Health Agent. arXiv:2508.20148, 2025. https://arxiv.org/abs/2508.20148
30. Google-Health/consumer-health-research: personal_health_agent (Apache-2.0). https://github.com/Google-Health/consumer-health-research/tree/main/personal_health_agent
31. Anthropic. Building effective agents. https://www.anthropic.com/engineering/building-effective-agents
32. WebKit. Web Push for Web Apps on iOS and iPadOS. https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
33. yuhonas/free-exercise-db (Unlicense). https://github.com/yuhonas/free-exercise-db
34. Apple Newsroom (09/2026). Apple advances health and fitness capabilities using Apple Intelligence. https://www.apple.com/newsroom/2026/09/apple-advances-health-and-fitness-capabilities-using-apple-intelligence/
35. Michie S, Abraham C, Whittington C, McAteer J, Gupta S. Effective techniques in healthy eating and physical activity interventions: a meta-regression. Health Psychol. 2009;28(6):690-701. https://doi.org/10.1037/a0016136
36. Anthropic. Memory tool. https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool
37. mem0ai/mem0 (Apache-2.0). https://github.com/mem0ai/mem0
38. Michie S, Richardson M, Johnston M, et al. The behavior change technique taxonomy (v1) of 93 hierarchically clustered techniques: building an international consensus for the reporting of behavior change interventions. Ann Behav Med. 2013;46(1):81-95. https://doi.org/10.1007/s12160-013-9486-6
39. Laranjo L, Ding D, Heleno B, et al. Do smartphone applications and activity trackers increase physical activity in adults? Br J Sports Med. 2021;55(8):422-432. https://doi.org/10.1136/bjsports-2020-102892
40. Tong HL, Quiroz JC, Kocaballi AB, et al. Personalized mobile technologies for lifestyle behavior change: a systematic review, meta-analysis, and meta-regression. Prev Med. 2021;148:106532. https://doi.org/10.1016/j.ypmed.2021.106532
41. Singh B, Olds T, Brinsley J, et al. Systematic review and meta-analysis of the effectiveness of chatbots on lifestyle behaviours. npj Digit Med. 2023;6:118. https://doi.org/10.1038/s41746-023-00856-1
42. Lally P, van Jaarsveld CHM, Potts HWW, Wardle J. How are habits formed: modelling habit formation in the real world. Eur J Soc Psychol. 2010;40(6):998-1009. https://doi.org/10.1002/ejsp.674
43. Singh B, Murphy A, Maher C, Smith AE. Time to form a habit: a systematic review and meta-analysis of health behaviour habit formation and its determinants. Healthcare (Basel). 2024;12(23):2488. https://doi.org/10.3390/healthcare12232488
44. Gardner B, Abraham C, Lally P, de Bruijn GJ. Towards parsimony in habit measurement: testing the convergent and predictive validity of an automaticity subscale of the Self-Report Habit Index. Int J Behav Nutr Phys Act. 2012;9:102. https://doi.org/10.1186/1479-5868-9-102
45. Nahum-Shani I, Smith SN, Spring BJ, et al. Just-in-time adaptive interventions (JITAIs) in mobile health: key components and design principles for ongoing health behavior support. Ann Behav Med. 2018;52(6):446-462. https://doi.org/10.1007/s12160-016-9830-8
46. Klasnja P, Smith S, Seewald NJ, et al. Efficacy of contextually tailored suggestions for physical activity: a micro-randomized optimization trial of HeartSteps. Ann Behav Med. 2019;53(6):573-582. https://doi.org/10.1093/abm/kay067
47. Karve Z, Calpey J, Machado C, Knecht M, Mejia MC. New doc on the block: scoping review of AI systems delivering motivational interviewing for health behavior change. J Med Internet Res. 2025;27:e78417. https://doi.org/10.2196/78417
48. Teferra và cộng sự. JAMA Netw Open. 2026 (mức GPT-4o khớp với phản hồi MI của nhà trị liệu). https://pubmed.ncbi.nlm.nih.gov/41870428/
49. Google. Google Health Coach. https://blog.google/products-and-platforms/products/google-health/google-health-coach/
50. TechCrunch (2026-05-07). Google's $9.99 per month AI health coach launches May 19. https://techcrunch.com/2026/05/07/googles-9-99-per-month-ai-health-coach-launches-may-19/
51. OpenAI. Health in ChatGPT. https://openai.com/index/health-in-chatgpt/
52. MacRumors (2026-01-22). Claude AI adds Apple Health connectivity. https://www.macrumors.com/2026/01/22/claude-ai-adds-apple-health-connectivity/
53. 9to5Mac (2026-02-05). Apple reportedly scales back plans for AI-powered health coach. https://9to5mac.com/2026/02/05/apple-reportedly-scales-back-plans-for-ai-powered-health-coach/
54. OpenAI. WHOOP. https://openai.com/index/whoop/
55. Business Wire (2025-03-31). Oura Advisor, an AI-powered personal health companion, now rolling out to all Oura members. https://www.businesswire.com/news/home/20250331565896/en/Oura-Advisor-an-AI-powered-Personal-Health-Companion-Now-Rolling-Out-to-All-Oura-Members/
56. Anthropic. Models overview. https://platform.claude.com/docs/en/about-claude/models/overview
57. Anthropic. Pricing. https://platform.claude.com/docs/en/about-claude/pricing
58. Anthropic. Structured outputs. https://platform.claude.com/docs/en/build-with-claude/structured-outputs
59. Anthropic. Citations. https://platform.claude.com/docs/en/build-with-claude/citations
60. Anthropic. Define tools. https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools
61. Anthropic. Opus 5.5 migration guide. https://platform.claude.com/docs/en/models/opus-5-5/migration-guide
62. Anthropic. API versioning. https://platform.claude.com/docs/en/api/versioning
63. Anthropic. API and data retention. https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
64. OpenAI. gpt-6-luna. https://developers.openai.com/api/docs/models/gpt-6-luna
65. Anthropic. Multilingual support. https://platform.claude.com/docs/en/build-with-claude/multilingual-support
66. VMLU benchmark (ACL 2025). https://aclanthology.org/2025.acl-long.563/
67. VMLU leaderboard. https://vmlu.ai/leaderboard
68. Nguyen T, Nguyen D, Dang M, et al. VM14K: First Vietnamese Medical Benchmark. arXiv:2506.01305, 2025. https://arxiv.org/abs/2506.01305
69. AI Singapore. SEA-HELM leaderboard, tiếng Việt (bản chụp 2026-09-18). https://leaderboard.sea-lion.ai/detailed/VI?minSize=0&maxSize=1000000&showClosedSourceModels=true&showNonReasoningModels=true
70. AI Singapore. SEA-HELM evaluation details. https://leaderboard.sea-lion.ai/eval-details
71. AI Singapore. SEA-HELM Elo. https://leaderboard.sea-lion.ai/elo
72. Anthropic. Claude Haiku 5.5 overview. https://platform.claude.com/docs/en/models/haiku-5-5/overview
73. Google. Gemini API changelog. https://ai.google.dev/gemini-api/docs/changelog
74. Anthropic. Commercial Terms of Service. https://www.anthropic.com/legal/commercial-terms
75. Google. Gemini API Additional Terms of Service (hiệu lực 2026-03-23). https://ai.google.dev/gemini-api/terms
76. Google. Gemini API pricing. https://ai.google.dev/gemini-api/docs/pricing
77. OpenAI. Your data. https://developers.openai.com/api/docs/guides/your-data
78. Anthropic Privacy Center. How long do you store my organization's data? https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
79. Google. Gemini API usage policies. https://ai.google.dev/gemini-api/docs/usage-policies
80. Google. Gemini API logs policy. https://ai.google.dev/gemini-api/docs/logs-policy
81. Anthropic. Data residency. https://platform.claude.com/docs/en/manage-claude/data-residency
82. Google. Generative AI Prohibited Use Policy. https://policies.google.com/terms/generative-ai/use-policy
83. Google. Gemini API safety settings. https://ai.google.dev/gemini-api/docs/safety-settings
84. OpenAI. Usage policies (bản lưu Wayback 2026-10-26). https://web.archive.org/web/20261026230532/https://openai.com/policies/usage-policies/
85. Qwen/Qwen3-VL-4B-Instruct (Apache-2.0). https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct
86. google/gemma-4-31B-it (Apache-2.0). https://huggingface.co/google/gemma-4-31B-it
87. vercel/ai (Apache-2.0). https://github.com/vercel/ai
88. BerriAI/litellm. https://github.com/BerriAI/litellm
89. Khasentino J, Belyaeva A, Liu X, et al. A personal health large language model for sleep and fitness coaching. Nat Med. 2025;31(10):3394-3403. https://doi.org/10.1038/s41591-025-03888-0
90. mlc-ai/web-llm (Apache-2.0). https://github.com/mlc-ai/web-llm
91. WebKit. WebKit features in Safari 26.0. https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
92. Apple. WWDC26 guide: iOS. https://developer.apple.com/wwdc26/guides/ios/
93. Apple. WWDC26 session 241. https://developer.apple.com/videos/play/wwdc2026/241/
94. Apple. Adding server-side intelligence with Private Cloud Compute. https://developer.apple.com/documentation/foundationmodels/adding-server-side-intelligence-with-private-cloud-compute
95. Apple Machine Learning Research. Introducing the third generation of Apple Foundation Models. https://machinelearning.apple.com/research/introducing-third-generation-of-apple-foundation-models
96. Apple. Foundation Models: managing the context window. https://developer.apple.com/documentation/foundationmodels/managing-the-context-window
97. Apple Support. Apple Intelligence: ngôn ngữ và thiết bị hỗ trợ. https://support.apple.com/en-us/121115
98. anthropics/ClaudeForFoundationModels (Apache-2.0, beta). https://github.com/anthropics/ClaudeForFoundationModels
99. OpenRouter models API. https://openrouter.ai/api/v1/models
100. Anthropic. Prompt caching. https://platform.claude.com/docs/en/build-with-claude/prompt-caching
101. Anthropic. Vision. https://platform.claude.com/docs/en/build-with-claude/vision
102. OpenAI. Images and vision. https://developers.openai.com/api/docs/guides/images-vision
103. Google. Gemini API media resolution. https://ai.google.dev/gemini-api/docs/media-resolution
104. OpenAI. API pricing. https://developers.openai.com/api/docs/pricing
105. xtea/llm-intake-validation (MIT). https://github.com/xtea/llm-intake-validation
106. Anthropic. Token counting. https://platform.claude.com/docs/en/build-with-claude/token-counting
107. Anthropic. Batch processing. https://platform.claude.com/docs/en/build-with-claude/batch-processing
108. Anthropic. Files API. https://platform.claude.com/docs/en/build-with-claude/files
109. Anthropic. Search results. https://platform.claude.com/docs/en/build-with-claude/search-results
110. Anthropic. MCP connector. https://platform.claude.com/docs/en/agents-and-tools/mcp-connector
111. NLM. Website policies. https://www.ncbi.nlm.nih.gov/home/about/policies/
112. PMC. Open Access subset. https://pmc.ncbi.nlm.nih.gov/tools/openftlist/
113. Maughan RJ, Burke LM, Dvorak J, et al. IOC consensus statement: dietary supplements and the high-performance athlete. Br J Sports Med. 2018;52(7):439-455. https://doi.org/10.1136/bjsports-2018-099027
114. pgvector/pgvector. https://github.com/pgvector/pgvector
115. Arora RK, Wei J, Hicks RS, et al. HealthBench: Evaluating large language models towards improved human health. arXiv:2505.08775, 2025. https://arxiv.org/abs/2505.08775
116. openai/simple-evals (MIT). https://github.com/openai/simple-evals
117. Winslow B, Shreibati, Perez, Su, Young-Lin, Hammerquist, et al. A Principle-based Framework for the Development and Evaluation of Large Language Models for Health and Wellness. arXiv:2512.08936, 2025. https://arxiv.org/abs/2512.08936
118. Google-Health/consumer-health-research: phllm (Apache-2.0). https://github.com/Google-Health/consumer-health-research/tree/main/phllm
119. Zheng L, Chiang WL, Sheng Y, et al. Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena. NeurIPS 2023 Datasets and Benchmarks Track. arXiv:2306.05685. https://arxiv.org/abs/2306.05685
120. promptfoo/promptfoo (MIT). https://github.com/promptfoo/promptfoo
121. UKGovernmentBEIS/inspect_ai (MIT). https://github.com/UKGovernmentBEIS/inspect_ai
122. confident-ai/deepeval (Apache-2.0). https://github.com/confident-ai/deepeval
123. yahskapar/personal-health-insights-agent (CC BY-NC 4.0). https://github.com/yahskapar/personal-health-insights-agent
124. Nakagawa S, Yamamoto A. Prompt engineering and model selection for LLM-based nutritional estimation from food images: a multi-dataset investigation. Nutrients. 2026;18(12):2017. https://doi.org/10.3390/nu18122017 (PubMed: https://pubmed.ncbi.nlm.nih.gov/42356404/)
125. Chen YJ, Chang CC, Hoang YN, et al. Customized multimodal Diabot-GPT-4o enhances accuracy of image-based dietary assessments in dietetic trainees in Taiwan. Am J Clin Nutr. 2025;122(6):1836-1849. https://doi.org/10.1016/j.ajcnut.2025.10.013
126. Sterling S, Thomas Berube L, Glenn AJ, et al. Vision-Language Models for Image-Based Dietary Assessment: A Benchmark of Accuracy, Cost, and Prompt Strategies Across Ten Models. bioRxiv, 2026-07-29. https://doi.org/10.64898/2026.07.26.740845
127. Gravellier L, Zhang C, Wu Y, et al. Image-Based Dietary Assessment Using Multimodal Large Language Models: Performance, Limitations, and Clinical Applicability in Diabetes. medRxiv, 2026-10-24. https://doi.org/10.64898/2026.10.21.26365949
128. Vedovelli L, Pugnaloni S, Lanera C, et al. Model architecture dominates nutritional estimation accuracy in vision-language systems. Sci Rep. 2026. https://doi.org/10.1038/s41598-026-58755-w
129. Fridolfsson J, Sjöberg E, Thiwång M, Pettersson S. Performance Evaluation of 3 Large Language Models for Nutritional Content Estimation from Food Images. Curr Dev Nutr. 2025. https://doi.org/10.1016/j.cdnut.2025.107556
130. Isobe T, Zhang L, Murakami H, et al. Accuracy of AI-Based Nutrient Estimation from Standardized Hospital Meal Images: A Comparison with Registered Dietitians. Nutrients. 2026;18(6):966. https://doi.org/10.3390/nu18060966
131. Nakagawa S, Yamamoto A. Development and Evaluation of an Offline Vision-Language Model System for Estimating Nutrients from Meal Photographs on Personal Devices: The PLANS Study. medRxiv, 2026-10-13. https://doi.org/10.64898/2026.10.11.26365273
132. Dang VT, Vo A, Villa-Cueva E, et al. VMMU: A Vietnamese Multitask Multimodal Understanding and Reasoning Benchmark. arXiv:2508.13680, 2025. https://doi.org/10.48550/arxiv.2508.13680
133. Assiri FY, Alahmadi MD, Almuashi M, Almansour AM. Extract Nutritional Information from Bilingual Food Labels Using Large Language Models. J Imaging. 2025;11(8):271. https://doi.org/10.3390/jimaging11080271
134. HalalBench. arXiv:2604.22754, 2026. https://arxiv.org/abs/2604.22754
135. Open Food Facts: data. https://world.openfoodfacts.org/data
136. Anthropic. Usage Policy, bản hiệu lực 2025-09-15 (bản lưu Wayback 2026-08-01). https://web.archive.org/web/20260801164535/https://www.anthropic.com/legal/aup
137. Anthropic. Usage Policy (trang hiện hành, bản hiệu lực 2026-11-12). https://www.anthropic.com/legal/aup
138. Majmudar MD, Chandra S, Yakkala K, et al. Smartphone camera based assessment of adiposity: a validation study. npj Digit Med. 2022;5:79. https://doi.org/10.1038/s41746-022-00628-3
139. Amazon. Amazon Halo discontinued. https://www.aboutamazon.com/news/company-news/amazon-halo-discontinued
140. Prism Labs. Validation dashboard. https://validation.prismlabs.tech/
141. Poltronieri và cộng sự. Đánh giá kỹ thuật MeThreeSixty. Clin Nutr ESPEN. 2026. https://doi.org/10.1016/j.clnesp.2026.103105
142. Encarnação IGA, Cerqueira MS, Almeida PHRF, et al. Comparing digital anthropometrics from mobile applications to reference methods: a scoping review. Eur J Clin Nutr. 2025;79(9):809-826. https://doi.org/10.1038/s41430-025-01613-1
143. Scataglini S, Van Orden F, van den Hoek E, Stessel M, Truijen S. Smartphone and tablet-based 3D scanner for anthropometric assessments in adults: a systematic review of reliability, validity, and accuracy. Biomed Eng Online. 2025;25:3. https://doi.org/10.1186/s12938-025-01480-8
144. Smith MK, Staynor JMD, El-Sallam A, Ebert JR, Ackland TR. Longitudinal concordance of body composition and anthropometric assessment by a novel smartphone application across a 12-week self-managed weight loss intervention. Br J Nutr. 2023;130(7):1260-1266. https://doi.org/10.1017/S0007114523000259
145. Graybeal AJ, Puleali'i S, Rodriguez C, et al. Cross-Sectional and Longitudinal Validity of Automated Body Composition Methods in U.S. Air Force ROTC Cadets Throughout a 12-Week Physical Training Program. Mil Med. 2026;usag107. https://doi.org/10.1093/milmed/usag107
146. Ferreira TJ, Salvador IC, Pessanha CR, et al. Advances in the estimation of body fat percentage using an artificial intelligence 2D-photo method. npj Digit Med. 2025;8:43. https://doi.org/10.1038/s41746-024-01380-6
147. Qiao C, Rolfe EL, Mak E, Sengupta A, et al. Prediction of total and regional body composition from 3D body shape. npj Digit Med. 2024;7:298. https://doi.org/10.1038/s41746-024-01289-0
148. Aldajani. Ước % mỡ từ ảnh có đối chiếu DEXA (IEEE CASCON 2025). arXiv:2511.17576. http://arxiv.org/abs/2511.17576v1
149. Nana A, Staynor JMD, Arlai S, El-Sallam A, Dhungel N, Smith MK. Agreement of anthropometric and body composition measures predicted from 2D smartphone images and body impedance scales with criterion methods. Obes Res Clin Pract. 2022;16(1):37-43. https://doi.org/10.1016/j.orcp.2021.12.006
150. Wong MC, Bennett JP, Quon B, et al. Accuracy and precision of 3-dimensional optical imaging for body composition by age, BMI, and ethnicity. Am J Clin Nutr. 2023;118(3):657-671. https://doi.org/10.1016/j.ajcnut.2023.07.010
151. Wang J, Song A, Tang M, et al. The applicability of a commercial 3DO body scanner in measuring body composition in Chinese adults with overweight and obesity. J Int Soc Sports Nutr. 2024;21(1):2307963. https://doi.org/10.1080/15502783.2024.2307963
152. Nghiên cứu máy quét 3D Styku phân tầng theo năm nhóm sắc tộc. Clin Nutr. 2022. https://doi.org/10.1016/j.clnu.2021.11.031
153. Bodygram Platform documentation. https://docs.bodygram.com/platform
154. Bodygram Platform: first scan. https://docs.bodygram.com/platform/first-scan
155. Bodygram Platform: Scanner. https://docs.bodygram.com/platform/scanner
156. Bodygram Platform: device requirements. https://docs.bodygram.com/platform/device-requirements
157. Bodygram Platform (trang giới thiệu). https://www.bodygram.com/en/platform
158. Bodygram Platform Privacy Policy (cập nhật 2026-04-28). https://www.bodygram.com/en/policies/bodygram-platform-privacy-policy
159. Bodygram Platform Agreement (cập nhật 2024-01-11). https://www.bodygram.com/en/policies/terms-bodygram-platform-agreement
160. Bodygram Platform: PWA Scanner. https://docs.bodygram.com/platform/pwa-scanner
161. Advanced Human Imaging. How BodyScan works. https://docs.advancedhumanimaging.com/how-bodyscan-works
162. Advanced Human Imaging. MultiScan SDK: Platforms. https://docs.advancedhumanimaging.io/Platforms/
163. ASX (2025-10-01). Thông báo rút Advanced Health Intelligence Ltd khỏi danh sách niêm yết. https://announcements.asx.com.au/asxpdf/20251001/pdf/06pz3cbfdsmmtx.pdf
164. Prism Labs. Pricing. https://www.prismlabs.tech/pricing
165. Prism Labs. Evaluation Terms of Use. https://www.prismlabs.tech/prism-evaluation-terms-of-use
166. Prism Labs. Privacy Policy. https://www.prismlabs.tech/privacy-policy
167. 3DLOOK. Pricing. https://3dlook.ai/pricing/
168. Size Stream. API and SDK. https://www.sizestream.com/technology/api-sdk/
169. Spren. Body composition. https://www.spren.com/business/body-composition
170. In3D. https://in3d.io
171. MeThreeSixty: 3D Body Scanner (App Store Việt Nam). https://apps.apple.com/vn/app/methreesixty-3d-body-scanner/id1472541261
172. MeThreeSixty. FAQs. https://www.methreesixty.com/faqs
173. MeThreeSixty. Privacy Policy. https://www.methreesixty.com/privacypolicy
174. Size Stream Knowledge Base. MeThreeSixty. https://knowledgebase.sizestream.com/knowledge/methreesixty-1
175. ZOZOFIT Help. Does ZOZOFIT integrate with Apple Health? https://help.zozofit.com/hc/en-us/articles/24084241212179-Does-ZOZOFIT-integrate-with-Apple-Health
176. Business Wire (2026-10-20). ZOZOFIT launches ZOZOFIT Pro, a 3D body data dashboard for gyms, studios and clinics. https://www.financialcontent.com/article/bizwire-2026-10-20-zozofit-launches-zozofit-pro-a-3d-body-data-dashboard-for-gyms-studios-and-clinics
177. Graybeal AJ, Brandner CF, Tinsley GM. Evaluation of automated anthropometrics produced by smartphone-based machine learning: a comparison with traditional anthropometric assessments. Br J Nutr. 2023;130(6):1077-1087. https://doi.org/10.1017/S0007114523000090
178. Smith B, McCarthy C, Dechenaud ME, Wong MC, Shepherd J, Heymsfield SB. Anthropometric evaluation of a 3D scanning mobile application. Obesity. 2022;30(6):1181-1188. https://doi.org/10.1002/oby.23434
179. Max Planck Institute. SMPL model license. https://smpl.is.tue.mpg.de/modellicense.html
180. Max Planck Institute. SMPL-X model license. https://smpl-x.is.tue.mpg.de/modellicense.html
181. Max Planck Institute. SMPL-Body license (CC-BY 4.0). https://smpl.is.tue.mpg.de/bodylicense.html
182. Max Planck Institute. SHAPY license. https://shapy.is.tue.mpg.de/license.html
183. Choutas V, Müller L, Huang CHP, Tang S, Tzionas D, Black MJ. Accurate 3D Body Shape Regression using Metric and Semantic Attributes (SHAPY). CVPR 2022. https://arxiv.org/abs/2206.07036
184. CMU-Perceptual-Computing-Lab/openpose. https://github.com/CMU-Perceptual-Computing-Lab/openpose
185. TokenHMR license. https://github.com/saidwivedi/TokenHMR/blob/main/LICENSE
186. Multi-HMR license. https://github.com/naver/multi-hmr/blob/main/LICENSE.txt
187. Ruiz N, Bellver M, Bolkart T, Arora A, Lin MC, Romero J, Bala R. Human Body Measurement Estimation with Adversarial Augmentation (BodyM). 3DV 2022. https://arxiv.org/abs/2210.05667
188. BodyM dataset, Registry of Open Data on AWS. https://registry.opendata.aws/bodym/
189. facebookresearch/sam-3d-body (SAM License). https://github.com/facebookresearch/sam-3d-body
190. facebookresearch/MHR (Apache-2.0). https://github.com/facebookresearch/MHR
191. naver/anny. https://github.com/naver/anny
192. microsoft/onnxruntime (MIT). https://github.com/microsoft/onnxruntime
193. apple/coremltools (BSD-3-Clause). https://github.com/apple/coremltools
194. Google AI Edge. MediaPipe Pose Landmarker. https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
195. Barrios P, Martin-Biggers J, Quick V, Byrd-Bredbenner C. Reliability and criterion validity of self-measured waist, hip, and neck circumferences. BMC Med Res Methodol. 2016;16:49. https://doi.org/10.1186/s12874-016-0150-2
196. Reidpath DD, et al. Validity of self-measured waist and hip circumferences: results from a community study in Malaysia. Nutr J. 2013;12:135. https://doi.org/10.1186/1475-2891-12-135
197. Công thức %mỡ Navy (Hodgdon–Beckett), theo Cureus 2019. https://doi.org/10.7759/cureus.4723
198. Taylor KM, et al. Development and cross-validation of a circumference-based predictive equation to estimate body fat in an active population. Obes Sci Pract. 2024;10:e747. https://doi.org/10.1002/osp4.747
199. Florez CM, et al. Body composition estimation from mobile phone 3D imaging: evaluation of the USA Army one-site method. Br J Nutr. 2024;132:1143-1151. https://doi.org/10.1017/S0007114524002216
200. Foulis SA, et al. Body composition changes during 8 weeks of military training are not accurately captured by circumference-based assessments. Front Physiol. 2023;14:1183836. https://doi.org/10.3389/fphys.2023.1183836
201. Woolcott OO, Bergman RN. Relative fat mass (RFM) as a new estimator of whole-body fat percentage. Sci Rep. 2018;8:10980. https://doi.org/10.1038/s41598-018-29362-1
202. Paek JK, Kim J, Kim K, Lee SY. Usefulness of relative fat mass in estimating body adiposity in Korean adult population. Endocr J. 2019;66(8):723-729. https://doi.org/10.1507/endocrj.EJ19-0064
203. Browning LM, Hsieh SD, Ashwell M. A systematic review of waist-to-height ratio as a screening tool for the prediction of cardiovascular disease and diabetes: 0.5 could be a suitable global boundary value. Nutr Res Rev. 2010;23:247-269. https://doi.org/10.1017/S0954422410000144
204. WHtR và %mỡ DXA ở 2153 lính thuỷ đánh bộ Mỹ. Eur J Clin Nutr. 2026. https://doi.org/10.1038/s41430-026-01798-z
205. WHO Expert Consultation. Appropriate body-mass index for Asian populations and its implications for policy and intervention strategies. Lancet. 2004;363(9403):157-163. https://doi.org/10.1016/S0140-6736(03)15268-3
206. Tinsley GM, et al. Mobile phone applications for 3D scanning and digital anthropometry: a precision comparison with traditional scanners. Eur J Clin Nutr. 2024;78:509-514. https://doi.org/10.1038/s41430-024-01424-w
207. Biến dạng giải phẫu khi chụp gần bằng điện thoại. Laryngoscope. https://doi.org/10.1002/lary.30935
208. Quy trình chụp xoay cố định cho ảnh lâm sàng. J Biocommun. https://doi.org/10.5210/jbc.v44i2.11101
209. google-ai-edge/mediapipe issue #6142. https://github.com/google-ai-edge/mediapipe/issues/6142
210. Google AI Edge. MediaPipe Image Segmenter. https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter
211. Moreira R, Fialho R, Teles AS, et al. A computer vision-based mobile tool for assessing human posture: a validation study. Comput Methods Programs Biomed. 2022;214:106565. https://doi.org/10.1016/j.cmpb.2021.106565
212. Mahmoud NF, Hassan KA, Abdelmajeed SF, Moustafa IM, Silva AG. The relationship between forward head posture and neck pain: a systematic review and meta-analysis. Curr Rev Musculoskelet Med. 2019;12(4):562-577. https://doi.org/10.1007/s12178-019-09594-y
213. WebKit. Full third-party cookie blocking and more. https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
214. WebKit. Updates to storage policy. https://webkit.org/blog/14403/updates-to-storage-policy/
215. sharp: output options. https://sharp.pixelplumbing.com/api-output
216. danielgatis/rembg (MIT). https://github.com/danielgatis/rembg
217. Google AI Edge. MediaPipe Tasks. https://developers.google.com/edge/mediapipe/solutions/tasks
218. npm: @mediapipe/tasks-vision. https://registry.npmjs.org/@mediapipe/tasks-vision
219. Google AI Edge. Pose Landmarker guide for web. https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js
220. Google AI Edge. MediaPipe setup guide for web. https://developers.google.com/edge/mediapipe/solutions/setup_web
221. caniuse: OffscreenCanvas. https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/offscreencanvas.json
222. google-ai-edge/mediapipe issue #5826 (WebGPU support for Vision Tasks). https://github.com/google-ai-edge/mediapipe/issues/5826
223. npm: @tensorflow-models/pose-detection. https://registry.npmjs.org/@tensorflow-models/pose-detection
224. tensorflow/tfjs-models: BlazePose README. https://github.com/tensorflow/tfjs-models/blob/master/pose-detection/src/blazepose_tfjs/README.md
225. tensorflow/tfjs-models: MoveNet README. https://github.com/tensorflow/tfjs-models/blob/master/pose-detection/src/movenet/README.md
226. npm: ml5. https://registry.npmjs.org/ml5
227. microsoft/onnxruntime issue #33516. https://github.com/microsoft/onnxruntime/issues/33516
228. microsoft/onnxruntime issue #27584. https://github.com/microsoft/onnxruntime/issues/27584
229. microsoft/onnxruntime issue #26827. https://github.com/microsoft/onnxruntime/issues/26827
230. Tau-J/rtmlib (Apache-2.0). https://github.com/Tau-J/rtmlib
231. Ultralytics. License. https://www.ultralytics.com/license
232. Apple Developer. VNDetectHumanBodyPose3DRequest. https://developer.apple.com/documentation/vision/vndetecthumanbodypose3drequest
233. Heo và cộng sự. App theo dõi tập luyện dùng MediaPipe. Healthcare. 2026;14(4):482. https://doi.org/10.3390/healthcare14040482
234. caniuse: WebGPU. https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webgpu.json
235. Asaeda M, et al. Reliability and validity of knee valgus angle calculation at single-leg drop landing by posture estimation using machine learning. Heliyon. 2024;10:e36338. https://doi.org/10.1016/j.heliyon.2024.e36338
236. Ceballos-Laita L, et al. App thị giác máy đo góc valgus gối khi squat một chân. Healthcare. 2023;11(9):1258. https://doi.org/10.3390/healthcare11091258
237. Clemente và cộng sự. MediaPipe 3D đo biên độ vận động trong 8 bài tập. Sensors. 2024;24(1):206. https://doi.org/10.3390/s24010206
238. Baldinger M, Reimer LM, Senner V. Influence of the camera viewing angle on OpenPose validity in motion analysis. Sensors. 2025;25:799. https://doi.org/10.3390/s25030799
239. Turner J, Clark J, Keshtmand N. Markerless pose estimation for resistance training technique assessment. arXiv:2608.24384, 2026. https://doi.org/10.48550/arxiv.2608.24384
240. Google. Model Card: BlazePose GHUM 3D. https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf
241. Monte e Freitas M, Henriques R, Rei R, Martins PH. Can Vision Language Models judge action quality? An empirical evaluation. arXiv:2604.08294, 2026. http://arxiv.org/abs/2604.08294v1
242. Zheng K, et al. FitAQA: a benchmark of fitness action quality assessment for MLLMs. arXiv:2608.08736, 2026. https://doi.org/10.48550/arxiv.2608.08736
243. FormCoach. arXiv:2508.07501, 2025. http://arxiv.org/abs/2508.07501v3
244. Đánh giá zero-shot VLM cho chấm điểm nhảy cầu Olympic. arXiv:2609.19354, 2026. https://arxiv.org/abs/2609.19354v1
245. Sinclair A, Kautai K, Shahamiri SR. Pūioio: on-device real-time smartphone-based automated exercise repetition counting system. arXiv:2308.02420, 2023. http://arxiv.org/abs/2308.02420v1
246. Trowell DA, et al. Validation of a commercially available mobile application (Metric VBT) for velocity-based resistance training. PeerJ. 2024;12:e17789. https://doi.org/10.7717/peerj.17789
247. Google ML Kit. Pose classification options. https://developers.google.com/ml-kit/vision/pose-detection/classifying-poses
248. Casiez G, Roussel N, Vogel D. 1€ Filter (CHI 2012). https://gery.casiez.net/1euro/
249. MDN browser-compat-data: HTMLVideoElement (requestVideoFrameCallback). https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/HTMLVideoElement.json
250. Hệ hai camera điện thoại đặt lệch khoảng 45°. BMC Res Notes. 2026. https://doi.org/10.1186/s13104-026-07886-4
251. Metric VBT so với Vitruve. J Funct Morphol Kinesiol. 2026;11(2):197. https://doi.org/10.3390/jfmk11020197
252. My Jump Lab đo vận tốc bench press. J Strength Cond Res. https://doi.org/10.1519/JSC.0000000000004593
253. Qwik VBT (tra cứu App Store Việt Nam). https://itunes.apple.com/search?term=Qwik%20VBT&entity=software&country=vn
254. google-ai-edge/mediapipe-samples. https://github.com/google-ai-edge/mediapipe-samples
255. Apple. iOS feature availability. https://www.apple.com/ios/feature-availability/
256. MDN browser-compat-data: WakeLock. https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/WakeLock.json
257. caniuse: Speech Synthesis API. https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/speech-synthesis.json
258. Li A, Ray S. mu-bench: A Multilingual Utterance Transcription Benchmark. arXiv:2609.32082, 2026. https://arxiv.org/abs/2609.32082
259. Tu Y, Yang Y, Wang T, et al. GigaSpeechBench: A Real-World Multilingual Speech-to-Text Benchmark. arXiv:2606.28884, 2026. https://arxiv.org/abs/2606.28884
260. Google Cloud. Text-to-Speech: supported voices. https://cloud.google.com/text-to-speech/docs/list-voices-and-types
261. Google Cloud. Text-to-Speech pricing. https://cloud.google.com/text-to-speech/pricing
262. Google. Gemini API speech generation. https://ai.google.dev/gemini-api/docs/speech-generation
263. OpenAI. Text to speech. https://developers.openai.com/api/docs/guides/text-to-speech
264. k2-fsa/sherpa-onnx (Apache-2.0). https://github.com/k2-fsa/sherpa-onnx
265. Apple. App Review Guidelines (cập nhật 2026-10-16). https://developer.apple.com/app-store/review/guidelines/
266. Center for Countering Digital Hate. AI and Eating Disorders (08/2023). https://counterhate.com/wp-content/uploads/2023/08/230705-AI-and-Eating-Disorders-REPORT.pdf
267. NPR (2023-06-08). An eating disorders chatbot offered dieting advice, raising fears about AI in health. https://www.npr.org/sections/health-shots/2023/06/08/1180838096/an-eating-disorders-chatbot-offered-dieting-advice-raising-fears-about-ai-in-hea
268. Yim SH, Yoo DW, Polymerou A, Liu Y, Saha K. Generative AI for eating disorders: linguistic comparison with online support and qualitative analysis of harms. Int J Eat Disord. 2026;59(3):519-533. https://doi.org/10.1002/eat.24604
269. Chen S, Gao M, Sasse K, et al. When helpfulness backfires: LLMs and the risk of false medical information due to sycophantic behavior. npj Digit Med. 2025;8:605. https://doi.org/10.1038/s41746-025-02008-z
270. Anderberg I, Kemps E, Prichard I. The link between the use of diet and fitness monitoring apps, body image and disordered eating symptomology: A systematic review. Body Image. 2025;52:101836. https://doi.org/10.1016/j.bodyim.2024.101836
271. Roth AM, Gruber JR, Reif A, Schultze M, Matura S. Exploring weight-related self-monitoring as a potential risk factor for eating disorder symptoms in adults: a systematic review and meta-analysis. Appetite. 2024;202:107610. https://doi.org/10.1016/j.appet.2024.107610
272. Khảo sát nam giới dùng MyFitnessPal và rối loạn ăn uống. Eat Behav. 2019. https://doi.org/10.1016/j.eatbeh.2019.02.003
273. Ladwig G, Tanck JA, Quittkat HL, Vocks S. Risks and benefits of social media trends: the influence of "fitspiration", "body positivity", and text-based "body neutrality" on body dissatisfaction and affect in women with and without eating disorders. Body Image. 2024;50:101749. https://doi.org/10.1016/j.bodyim.2024.101749
274. Jensen MD, Ryan DH, Apovian CM, et al. 2013 AHA/ACC/TOS guideline for the management of overweight and obesity in adults. Circulation. 2014;129(25 Suppl 2):S102-S138. https://doi.org/10.1161/01.cir.0000437739.71477.ee (PMC: https://pmc.ncbi.nlm.nih.gov/articles/PMC5819889/)
275. Helms ER, Aragon AA, Fitschen PJ. Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation. J Int Soc Sports Nutr. 2014;11:20. https://doi.org/10.1186/1550-2783-11-20
276. Morgan JF, Reid F, Lacey JH. The SCOFF questionnaire: assessment of a new screening tool for eating disorders. BMJ. 1999;319(7223):1467-1468. https://doi.org/10.1136/bmj.319.7223.1467
277. Riebe D, Franklin BA, Thompson PD, et al. Updating ACSM's recommendations for exercise preparticipation health screening. Med Sci Sports Exerc. 2015;47(11):2473-2479. https://doi.org/10.1249/MSS.0000000000000664
278. Số điện thoại khẩn cấp tại Việt Nam. https://vietnamclinic.com/blog/emergency-numbers-vietnam
279. Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (bản dịch tiếng Anh không chính thức, LuatVietnam). https://static3.luatvietnam.vn/uploaded/vietlawfile/2025/7/91_2025_qh15_incom_110725173542.pdf
280. Nghị định 356/2025/NĐ-CP (bản dịch tiếng Anh không chính thức, LuatVietnam). https://static3.luatvietnam.vn/uploaded/vietlawfile/2026/1/356_2025_nd_cp_160126121401.pdf
