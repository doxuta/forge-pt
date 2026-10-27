# 3. Dữ liệu bài tập, dữ liệu thực phẩm Việt Nam và mã nguồn mở tái sử dụng

> **Phạm vi.** Dataset bài tập và giấy phép của media minh họa; component bản đồ cơ (muscle map); các app fitness mã nguồn mở đáng học hỏi; cơ sở dữ liệu (CSDL) thực phẩm Việt Nam và quốc tế; quét mã vạch trong iOS Safari; quy trình seed món ăn Việt; nghĩa vụ giấy phép (AGPL, GPL, CC BY-SA, ODbL…) khi dùng cá nhân và khi thương mại hóa. Mục tiêu dinh dưỡng (năng lượng, protein), độ chính xác của AI và khoa học huấn luyện được bàn kỹ ở các mục khác; ở đây chỉ nhắc tới khi chúng quyết định cách tổ chức dữ liệu.
>
> **Mốc thời gian.** Số liệu về repo, API, giá và giấy phép được kiểm tra ngày 2026-10-27, trừ khi ghi khác. Các nhận định đã qua một vòng kiểm định đối kháng; chỗ nào bị hiệu đính, tài liệu nói rõ đã sửa gì. Phần pháp lý là phân tích kỹ thuật để hỗ trợ ra quyết định, **không phải tư vấn pháp lý**.

## Tóm tắt nhanh

- **Không có nguồn bài tập nào vừa mở, vừa minh họa tốt, vừa có tiếng Việt.** wger là nền mở tốt nhất (937 bài, giấy phép Creative Commons ghi theo từng mục, API công khai) nhưng không có tiếng Việt và chỉ khoảng 30% số bài có ảnh. free-exercise-db (876 bài, JSON theo Unlicense) có metadata miễn phí phong phú nhất, nhưng bộ ảnh đi kèm không rõ chủ sở hữu nên không được đưa vào app.
- **API thương mại (ExerciseDB/AscendAPI, MuscleWiki) có media tốt nhưng cấm lưu trữ lâu dài, cấm tác phẩm phái sinh hoặc dataset cạnh tranh.** Chúng chỉ có thể là lớp hiển thị trực tiếp (live) có trả phí, không thể là nguồn gốc cho một thư viện bài tập tiếng Việt do bạn sở hữu.
- **Thư viện bài tập nên là catalogue riêng trong Postgres:** slug ID cố định, cơ chính/phụ, movement pattern, tag chống chỉ định và sổ cái giấy phép (licence ledger) cho từng trường văn bản và từng asset. Đây cũng là điều kiện để Claude chỉ được chọn bài trong một tập ID đóng thay vì sinh tên tự do.
- **Món ăn Việt:** công cụ tra cứu món ăn của Viện Dinh dưỡng Quốc gia (NIN) — 1.024 bản ghi, nhiều bản ghi có định lượng từng nguyên liệu — là tham chiếu tốt nhất hiện có, nhưng thuộc bản quyền NIN, không có giấy phép hay API công khai, lệch về miền Bắc và chưa có mì Quảng, cao lầu, cơm tấm, trà sữa.
- **Nguồn thực phẩm mở dùng lại được:** USDA FoodData Central (CC0), bảng MEXT 2023 của Nhật (tương thích CC BY 4.0), CIQUAL (Licence Ouverte), Open Food Facts (ODbL) và atlas khẩu phần IFPRI Thái Nguyên (CC BY 4.0).
- **iOS Safari vẫn không bật BarcodeDetector và không cho trang web truy cập dữ liệu độ sâu hay WebXR trên iPhone.** Web app phải tự giải mã mã vạch; lựa chọn tốt nhất là zxing-wasm chạy qua ponyfill barcode-detector.
- **Món Việt nên được seed theo phương pháp công thức (ingredient method)** với khẩu phần tự nhiên (tô, bát, ổ, ly…), bộ giá trị min–điển hình–max và bộ kiểm tra chất lượng tự động theo hướng dẫn FAO/INFOODS.
- **Giấy phép:** khi app chỉ phục vụ riêng bạn, gần như mọi nguồn đều dùng được; khi mở cho người khác, AGPL/GPL (code), CC BY-SA và ODbL (dữ liệu, share-alike), các điều khoản độc quyền và nhãn hiệu (STARTING STRENGTH, STRONGLIFTS, JIM WENDLER 5/3/1) mới thật sự ràng buộc.

## 3.1 Dữ liệu bài tập: nguồn, chất lượng và giấy phép

### 3.1.1 Bức tranh chung

Tính đến 2026-10-27, nguồn dữ liệu bài tập chia thành ba nhóm. Nhóm thứ nhất là nguồn mở có giấy phép sạch nhưng minh họa hạn chế (wger, Everkinetic, Open Exercise Art). Nhóm thứ hai là nguồn "miễn phí" có metadata tốt nhưng media không rõ nguồn gốc (free-exercise-db, exercises.json và các dự án dùng lại bộ ảnh của chúng). Nhóm thứ ba là nguồn thương mại có media rất tốt nhưng điều khoản cấm lưu trữ và cấm phái sinh (ExerciseDB/AscendAPI, MuscleWiki, Gym visual). Không nhóm nào có nội dung tiếng Việt vừa được duy trì vừa cấp phép rõ ràng (xem 3.1.7). Vì vậy hướng khả thi là tự sở hữu catalogue: lấy text và metadata từ nguồn có giấy phép dễ dãi, nối chéo (crosswalk) với wger, rồi tự bản địa hóa và tự chọn media theo giấy phép.

### 3.1.2 wger — nền mở tốt nhất, nhưng taxonomy thô và thiếu ảnh

Số liệu lấy trực tiếp từ API công khai của wger ngày 2026-10-27 [1][2][3][4][5][6]:

| Hạng mục | Số liệu |
|---|---|
| Số bài tập | 937 |
| Giấy phép cấp bài tập | CC-BY-SA 4.0: 779; CC-BY-SA 3.0: 132; CC0: 26 |
| Giấy phép cấp bản dịch (translation) | CC-BY-SA 4.0: 3.479; CC-BY-SA 3.0: 333; CC0: 85 |
| Bài có cơ chính / có dụng cụ | 770 / 713 |
| Bài có mô tả tiếng Anh dài hơn 50 ký tự | 885 |
| Bài thuộc một `variation_group` | 244 |
| Ảnh | 383 ảnh trên 279 bài (≈30%): 295 ảnh CC-BY-SA 4.0, 88 ảnh CC-BY-SA 3.0; 46 ảnh gắn cờ `is_ai_generated`; 83 ảnh ghi công Everkinetic; 104 ảnh để trống tên tác giả |
| Video | 78 video trên 46 bài, CC-BY-SA 4.0 theo dữ liệu nghiên cứu (vòng kiểm định chưa đối chiếu lại giấy phép từng video); 54 video HEVC, 24 video H.264 |
| Taxonomy | 15 cơ (có SVG overlay mặt trước/sau), 12 loại dụng cụ, 8 category |
| Ngôn ngữ nội dung | 33, không có `vi`; số bài có bản dịch: en 937, es 645, de 636, fr 584, pt 435, it 140, uk 121 |

Về mô hình dữ liệu, mỗi bài tập có các bản dịch theo ngôn ngữ (name, description, aliases, notes) và mỗi bản dịch mang trường giấy phép và tác giả riêng. Thiết kế này đáng chép vì nó giải quyết sẵn bài toán ghi công theo từng mục. Các endpoint bài tập công khai không cần xác thực; endpoint `exerciseinfo` trả đủ 937 bài trong một lần gọi với `limit` lớn. Nhận định rằng các endpoint này "không bị giới hạn tốc độ" chưa được kiểm thử; theo tài liệu, chỉ endpoint ingredient có giới hạn (120 request/phút cho list, 300 request/phút cho detail) [7]. Người tự host có sẵn các lệnh `sync-exercises`, `download-exercise-images` và `download-exercise-videos` [8]. Dự án hoạt động mạnh: release 2.7 ngày 2026-09-03, push gần nhất 2026-10-26, app Flutter 2.1.1 ngày 2026-10-03, khoảng 7,2 nghìn sao, repo có từ năm 2013. Code theo AGPL-3.0-or-later, tài liệu theo CC-BY-SA-4.0 (theo README), dữ liệu theo giấy phép Creative Commons của từng mục [9].

Hệ quả cho dự án: kéo dữ liệu wger **một lần** qua API vào Postgres của bạn, không cần chạy Django; giữ UUID của wger để đồng bộ lại về sau; dùng `variation_group` làm hạt giống cho đồ thị thay thế bài tập; chỉ nhận ảnh và video có giấy phép nằm trong allow-list và lưu `license_author` (nếu trống thì ghi "wger.de contributors" kèm link). Taxonomy 15 cơ quá thô để vẽ heatmap, nên ánh xạ sang taxonomy riêng khoảng 20–25 cơ.

### 3.1.3 free-exercise-db và exercises.json: dùng text, bỏ toàn bộ ảnh

File `dist/exercises.json` của free-exercise-db có 876 bài với các trường `name`, `force`, `level` (beginner 525 / intermediate 294 / expert 57), `mechanic` (compound 491 / isolation 298), `equipment` (13 loại), `primaryMuscles` và `secondaryMuscles` (17 nhóm cơ), `instructions`, `category` (7 loại), `images` và `id` [10]. Phần JSON theo Unlicense, tương đương public domain. Repo có khoảng 2,0 nghìn sao, commit gần nhất ngày 2026-09-27 [11].

Vấn đề nằm ở ảnh. File JSON tham chiếu 1.746 ảnh JPG; 3 bài không có ảnh, nên thực tế là 873 bài × 2 khung hình (bắt đầu và kết thúc). Chuỗi bằng chứng về nguồn gốc ảnh, theo thứ tự thời gian (ngày tháng đã được hiệu đính sau kiểm định):

1. Repo upstream wrkout/exercises.json tự nói hai ảnh của mỗi bài được "scrapped off the internet", maintainer không sở hữu bản quyền và khuyên không dùng cho mục đích thương mại [12][13]. Hai lượt kiểm định ghi nhận câu này trong `CONTRIBUTING.md`; một lượt audit khác lại thấy nó ở mục "Exercise Images" của `README.md`. Dù nằm ở file nào, nội dung cảnh báo là như nhau.
2. Issue #2 của free-exercise-db (2023-06-27, đã đóng): maintainer yuhonas nói không biết ảnh từ đâu ra và người dùng tự chịu rủi ro. Anh hứa thêm ghi chú vào README, nhưng đến nay README vẫn chưa có cảnh báo bản quyền nào [14].
3. Issue #305 của exercises.json (mở ngày 2024-03-31): ngày 2024-06-05, một người bình luận bên thứ ba, không phải maintainer, chạy reverse image search và chỉ ra bodybuilding.com là "một nguồn" của ảnh; điều khoản của bodybuilding.com (bản lưu trữ năm 2022) cấm tái sử dụng [15].
4. Issue #13 của free-exercise-db (mở ngày 2024-08-26, vẫn mở): ngày 2026-06-14 và 2026-08-01 có người yêu cầu gỡ ảnh. Một người cho rằng một số ảnh "appear to be from ExRx.net" nhưng tự thừa nhận có thể sai; người khác thấy phần mô tả khác với ExRx. Ngày 2026-08-02 maintainer đề xuất thay bằng ảnh placeholder [16].
5. Commit ngày 2026-08-30 (#30) chỉ xử lý êm trường hợp thiếu ảnh ở frontend demo. Không ảnh nào bị gỡ; 1.746 file JPG vẫn nằm trong cây git [11].

Nguồn gốc của phần text cũng không được ghi lại, nên vẫn còn một rủi ro nhỏ nhưng khác 0. Vấn đề lan sang hạ nguồn: GymCoach (MIT) đóng gói 82 nhóm ảnh (164 JPG) lấy từ free-exercise-db và gắn nhãn "Public domain (Unlicense)" [17]. Upstream wrkout/exercises.json (873 bài, text theo Unlicense) ngừng cập nhật từ 2025-02-16, có 645 sao, và maintainer hiện bán bộ dữ liệu trả phí wrkout.xyz [13].

**Kết luận:** chỉ dùng free-exercise-db làm dữ liệu seed — tên, force, level, mechanic, equipment, ánh xạ 17 cơ, instructions — và xóa trường `images` cùng thư mục ảnh. Coi mọi dự án tái phân phối bộ ảnh này (ví dụ media trong GymCoach) là "nhiễm" rủi ro bản quyền.

### 3.1.4 API thương mại: chỉ là lớp live, không phải nguồn gốc

**ExerciseDB / AscendAPI.** Điều khoản sử dụng trên Notion (ghi "Last Updated: July 2025", trang được sửa lần cuối ngày 2026-01-13) [18] quy định: AscendAPI giữ mọi quyền với text, metadata, ảnh, GIF và video; cấm lưu trên thiết bị, máy chủ hay CSDL, ngoại trừ bộ nhớ đệm cho "temporary operational needs (not exceeding 1 hour)"; mỗi lần dùng phải gọi API mới; quyền chấm dứt ngay khi hết subscription và cache phải xóa trong 24 giờ; cấm tác phẩm phái sinh vượt quá thời hạn subscription. ToS được viết cho "subscribers", nên chưa rõ áp dụng ra sao với gói V1 miễn phí không cần key. Hướng dẫn Caching mới hơn của AscendAPI lại nói việc cache tùy theo gói: gói nào cho phép thì nên đặt TTL từ 7 ngày trở lên; URL media xoay vòng mỗi thứ Hai lúc 00:00 UTC; lưu trữ lâu dài hoặc tải hàng loạt cần thỏa thuận riêng [19]. Nghĩa là có đường thương lượng giấy phép, nhưng điều khoản mặc định không đổi. (Một lượt audit không đọc được trang ToS dạng JavaScript trên ascendapi.com nên không thấy mốc 1 giờ; hai lượt kiểm định khác đọc trực tiếp bản Notion và xác nhận mốc này.)

| Sản phẩm | Quy mô | Media | Truy cập |
|---|---|---|---|
| V1 miễn phí | 1.500 bài (API trả `total=1500`) | GIF 180p | Không xác thực, tại oss.exercisedb.dev [20] |
| V1 trả phí | 2.000+ bài | 360p–1080p | RapidAPI [20] |
| V2 | 11.000+ bài; thêm overview, tips, variations, `relatedExerciseIds`, keywords | 15.000+ video, 20.000+ ảnh; tier miễn phí có watermark | RapidAPI [21] |

Gói miễn phí giới hạn 1.000 request/giờ cho mỗi API key, không tính lượt gọi media; gói trả phí không có giới hạn cứng [22]. Tiếng Việt chỉ ở trạng thái "Planned": chỉ en-GB "Available", de và es "In Progress" [23]. Repo GitHub ExerciseDB/exercisedb-api có 731 sao nhưng chỉ chứa README và file LICENSE AGPL-3.0, cả 3 commit đều ngày 2025-11-25; giấy phép AGPL của repo không áp dụng cho dữ liệu [24].

**MuscleWiki API** (điều khoản cập nhật ngày 2026-10-08) [25][26] có 1.900+ bài, 7.700+ video (góc trước và bên, nam và nữ), text 14 ngôn ngữ (không có tiếng Việt) và một MCP server. Các gói, tính theo tháng (tính đến 2026-10-27):

| Gói | Giá | Lượt gọi/tháng | Ghi chú |
|---|---|---|---|
| BASIC | Miễn phí | 500 | Tạo được key nhưng key chỉ chạy trong Playground, bị từ chối khi gọi từ app |
| TESTING | $10 | 1.000 | Chỉ tiếng Anh; không có routines và bodymap |
| GROWTH | $39,99 | 30.000 | Thêm 13 ngôn ngữ; vẫn chưa có routines, bodymap, cơ phụ/cơ thứ ba |
| PROFESSIONAL | $99,99 | 100.000 | Thêm routines/workouts, bodymap, cơ phụ và cơ thứ ba |
| ENTERPRISE | $199,99 | 300.000 | — |

Có thể mua thêm $10 cho 5.000 lượt (từ GROWTH trở lên); trả theo năm được giảm 25%. Quy tắc cache: metadata dạng text tối đa 30 ngày; thumbnail và bodymap tối đa 24 giờ theo terms, nhưng FAQ chặt hơn (thumbnail chỉ được cache ở client của người dùng cuối, bodymap được gửi kèm no-store); video chỉ được giữ trong buffer tạm. Được phép dùng proxy phía server "trong suốt" hoặc token media (`POST /media/token`). Bị cấm: tải về, xuất hoặc host lại media; scraping; bán lại hoặc phân phối lại; để lộ dữ liệu API cho bên thứ ba; xây API hay dataset bắt chước hoặc cạnh tranh với MuscleWiki; huấn luyện AI khi chưa có văn bản cho phép. Bắt buộc: câu công bố nguyên văn "Exercise data and videos provided by MuscleWiki.com" trong điều khoản sử dụng hoặc chính sách quyền riêng tư của app, và giữ nguyên branding trong video. Về ghi công trong giao diện, các lượt kiểm tra ghi nhận khác nhau (khuyến khích hay bắt buộc), nên cứ hiển thị cho chắc.

Hai điểm hiệu đính quan trọng sau kiểm định. Thứ nhất, không điều khoản nào cấm "dịch" một cách đích danh; kết luận "không được giữ bản dịch" là suy luận từ giới hạn lưu trữ, lệnh cấm phái sinh và dataset cạnh tranh, cùng nguyên tắc "quyền nào không cấp rõ thì được bảo lưu". Đây là suy luận chặt, nhưng vẫn là suy luận. Thứ hai, đưa dữ liệu MuscleWiki vào prompt của một LLM bên ngoài (như Claude) **nhiều khả năng vi phạm** điều khoản cấm để lộ dữ liệu cho bên thứ ba và điều khoản về AI, chứ không chỉ là "vùng xám". Chỉ làm việc này khi đã có văn bản cho phép.

Tiền lệ: workout.lol từng có script scrape musclewiki.com/directory; ghi chú phát hành ngày 2023-08-27 cho biết do thỏa thuận với MuscleWiki kết thúc nên video và hướng dẫn đã bị gỡ hoặc thay thế, và issue #64 cho thấy người dùng phát hiện video biến mất [27][28]. Thứ tự "scrape trước, có thỏa thuận sau" chưa có bằng chứng trực tiếp.

**Kết luận:** không dùng ExerciseDB hay MuscleWiki làm nguồn gốc dữ liệu, không dịch rồi lưu text của họ. Nếu sau này cần video, MuscleWiki GROWTH ($39,99/tháng) là gói rẻ nhất có đủ 14 ngôn ngữ; khi đó gọi trực tiếp và tuân thủ quy tắc ghi công và cache.

### 3.1.5 Những nguồn "phổ biến" nhưng có vấn đề ẩn

- **hasaneyldrm/exercises-dataset.** Tạo ngày 2026-03-18, đã có 23.269 sao và 2.971 fork; số sao này không phải tín hiệu chất lượng. Dataset có 1.324 bài với hướng dẫn 10 ngôn ngữ theo README (mô tả ngắn của repo lại ghi "6 languages"). Text và dữ liệu theo MIT (GitHub hiển thị NOASSERTION vì có thêm thông báo về media). 1.324 GIF và thumbnail 180×180 thuộc bản quyền Gym visual, được phân phối trong repo này nhờ một sự cho phép riêng. NOTICE.md nói rõ việc clone repo không phải là giấy phép: người dùng cần giấy phép riêng từ Gym visual, phải giữ trường ghi công trên từng bản ghi và giới hạn 180×180 [29][30]. Các GIF mang ID của ExerciseDB V1 (ví dụ `EIeI8Vf` cũng xuất hiện trong `gifUrl` mẫu của tài liệu AscendAPI [20]), nên nhiều khả năng dữ liệu phái sinh từ ExerciseDB V1. Điều này hợp lý nhưng chưa được xác minh; nếu đúng, quyền MIT cấp cho phần text cũng đáng ngờ. Điều khoản của Gym visual (chủ sở hữu Aliaksandr Makatserchyk) bán "Non-Exclusive Commercial Royalty-Free Licence" cho phép dùng trong app iOS/Android nhưng cấm phân phối lại và cấm crawling [31], trong khi AscendAPI tuyên bố giữ mọi quyền với GIF trong API của mình [18]; nếu đúng là cùng một bộ GIF thì hai tuyên bố quyền này chồng lấn nhau. Bản fork tự host bootstrapping-lab/exercisedb-api (code AGPL, push cuối ngày 2025-08-01) đóng gói 1.500 GIF nên vướng y hệt [32].
- **RepDB (gói miễn phí).** 650 bài, ảnh WebP 512 px do AI tạo theo đặt hàng của RepDB. "RepDB Free Tier License v1.0" cho phép dùng trong app, cá nhân hoặc thương mại, kèm dòng ghi công "Exercise data by RepDB (repdb.co)"; cấm phân phối lại dataset hoặc dựng API/dataset phái sinh; cấm dùng ảnh làm đầu vào cho mô hình sinh (generative). Thư mục `premium-samples/` chỉ để đánh giá. RepDB còn tuyên bố quyền CSDL sui generis theo luật Đức (§§87a ff. UrhG). Code theo MIT; repo tạo ngày 2026-06-29, có 117 sao [33].
- **Open Exercise Art.** 562 SVG và 562 PNG (SVG dùng `currentColor`, hợp dark mode); artwork và catalogue theo CC BY-SA 4.0, công cụ theo GPL-3.0-or-later. Theo PROVENANCE.md, ảnh gốc được sinh bằng công cụ tạo ảnh của Codex rồi duyệt từng ảnh, phong cách lấy cảm hứng từ Everkinetic và Workout Guide; dự án đã phải sửa vài lỗi giải phẫu (ví dụ hình thiếu chân). Repo tạo ngày 2026-10-14, 0 sao, một maintainer, nên còn rất non [34].
- **exercemus/exercises.** Repo gắn MIT nhưng gộp text wger (CC-BY-SA) và exercises.json (Unlicense); chỉ 1/872 bài có trường `license`, và nhãn MIT không thể cấp lại giấy phép cho nội dung ShareAlike. 75 bài có `variation_on` (và 1 bài dùng khóa `variations_on`), 4 bài có aliases, 1 bài có tempo; repo có 51 sao. Không đủ sạch để làm nền [35].
- **Lỗi ghi công do AI.** GymCoach (phần lớn do Claude Code duy trì) ghi GZCLP là của "Cody Lemon" (`lib/programs/templates.ts`, dòng 205), trong khi tác giả GZCL là Cody LeFever [36][37]. Bài học: mọi text chương trình và ghi công do AI sinh phải qua người duyệt.
- **Khác.** wger có 104 ảnh để trống tác giả. "ExerciseDB Pro"/Vital Animations bán gói thương mại trả một lần $49/$149/$299; đây là tuyên bố của nhà bán, phải đọc giấy phép trước khi mua [38].

**Hệ quả:** chạy kiểm tra nguồn gốc (provenance check) trước khi nhập bất kỳ dataset nào, và giữ sổ cái giấy phép cho từng asset.

### 3.1.6 Bảng so sánh các nguồn bài tập

| Nguồn | Số bài | Trường chính | Media (giấy phép) | Giấy phép text/data | Hoạt động | Tiếng Việt |
|---|---|---|---|---|---|---|
| wger API [1] | 937 | 8 category; 15 cơ chính/phụ; 12 dụng cụ; `variation_group` (244); tên, mô tả, alias đa ngữ | 383 ảnh/279 bài (CC-BY-SA 3.0/4.0; 46 gắn cờ AI); 78 video/46 bài (CC-BY-SA 4.0) | Theo từng mục: CC-BY-SA 4.0 (779), 3.0 (132), CC0 (26); code AGPL-3.0 | v2.7 (2026-09-03); commit gần như hằng ngày | Không (33 ngôn ngữ) |
| free-exercise-db [10] | 876 | force, level, mechanic, 13 dụng cụ, 17 cơ chính/phụ, instructions, 7 category | 1.746 JPG cào từ web — **không dùng** | Unlicense | Commit 2026-09-27; khoảng 2,0 nghìn sao | Không (có bản pt-BR CC0) |
| wrkout/exercises.json [13] | 873 | Tương tự, thêm `measure.json` | 2 ảnh cào/bài; maintainer khuyên không dùng thương mại | Unlicense | 2025-02-16 | Không |
| everkinetic/data [39] | 293 bản ghi (291 tên duy nhất) | type, cơ chính/phụ, dụng cụ, steps, tips | Line art SVG+PNG 2 khung (relaxation/tension); bản trên Wikimedia Commons ghi CC BY-SA 3.0 [40] | CC BY-SA 4.0 (toàn repo) | Dữ liệu đứng yên từ 2022-02-20 | Không |
| exercemus/exercises [35] | 872 | aliases, tips, tempo, `variation_on` (75), YouTube URL (24) | Không kèm | Code MIT; thiếu giấy phép từng mục ở 871/872 bài | 2025-07-31 | Không |
| ExerciseDB V1 [20] | 1.500 (miễn phí) / 2.000+ (trả phí) | body part, equipment, target và secondary muscles, các bước | GIF 180p (miễn phí), 360–1080p (trả phí) | Độc quyền; ToS không cho lưu quá 1 giờ | Live | "Planned" |
| ExerciseDB V2 [21] | 11.000+ | Thêm overview, tips, variations, related IDs, keywords | 15 nghìn video, 20 nghìn ảnh; watermark ở tier miễn phí | Độc quyền | Live | "Planned" |
| MuscleWiki API [25] | 1.900+ | Cơ phụ/thứ ba, force, level, routines, workouts | 7.700+ video, bodymap; chỉ dùng tạm thời | Độc quyền; cache metadata ≤30 ngày | Terms 2026-10-08 | Không (14 ngôn ngữ) |
| hasaneyldrm/exercises-dataset [29] | 1.324 | category, body part, equipment, target, muscle group, instructions | GIF 180×180 © Gym visual, chỉ được phép trong repo đó | Text MIT | 2026-07-16 | Không (PR tiếng Việt chưa merge) |
| RepDB, gói miễn phí [33] | 650 | Cơ, dụng cụ, hướng dẫn EN/DE/ES | WebP 512 px do AI tạo; dùng trong app kèm ghi công; cấm phân phối lại và đưa vào AI sinh | Độc quyền (free tier) | 2026-10-18 | Không |
| Open Exercise Art [34] | 562 hình | slug, tên, alias | 1 ảnh tĩnh PNG+SVG mỗi bài; AI tạo rồi người duyệt | Artwork CC BY-SA 4.0; tool GPL-3.0 | 2026-10-24 | Không áp dụng |

Cách kết hợp hợp lý: free-exercise-db cho schema và text (Unlicense); wger cho biến thể, tên đa ngữ và media CC; Everkinetic và Open Exercise Art cho line art CC. Nguồn độc quyền chỉ dùng qua giấy phép trả phí và không bao giờ làm kho lưu trữ gốc.

### 3.1.7 Nội dung tiếng Việt hiện có và hệ quả giấy phép khi dịch

Kết luận ban đầu "không dataset nào có tiếng Việt" đã bị hiệu đính. Đúng là không CSDL hay API lớn nào đang được duy trì có tiếng Việt (wger, AscendAPI, MuscleWiki, nhánh chính của hasaneyldrm/exercises-dataset, free-exercise-db, GymMane). Tuy vậy, có ba nguồn cộng đồng nhỏ, và mỗi nguồn vướng một kiểu giấy phép:

| Nguồn | Nội dung tiếng Việt | Giấy phép và vướng mắc |
|---|---|---|
| vn886252/FitMan [41] | `lib/l10n/catalog_vi.dart` (khoảng 298 KB): 552 tên bài (`kExerciseNameVi`), 374 danh sách bước (`kExerciseStepsVi`), cộng UI tiếng Việt (`app_vi.arb`) | GPL-3.0. Đây là bản sao đổi tên của GymMane [42] chứ không phải fork trên GitHub, có lẽ vì thế mà một lượt audit (tìm trong 132 fork của GymMane và tìm repo trên GitHub) đã không thấy nó. 0 sao, push cuối ngày 2026-10-11. Một số bản dịch đọc như máy dịch thô, ví dụ "Đòn tạ (Dumbbell Lunge)" |
| PR #53 và #72 của hasaneyldrm/exercises-dataset [43][44] | Hướng dẫn tiếng Việt cho cả 1.324 bài (#53 ngày 2026-07-14, +13.028 dòng; #72 ngày 2026-07-31); một PR sớm hơn (#18) đã bị đóng | Chưa merge; text MIT, GIF © Gym visual |
| truongdinh018/exercises-web (BaiTap.vn) [45] | `exercises.slim.json` với 1.324 bài có `name_vi` và `instructions.vi` | Không có file giấy phép, nên mặc định bảo lưu mọi quyền |

Vì vậy bản địa hóa vẫn phải tự xây hoặc tự tuyển chọn. Giấy phép của văn bản gốc quyết định bản tiếng Việt có bị ràng buộc ShareAlike hay không:

- **Dịch text wger theo CC-BY-SA** (phần lớn mô tả) tạo ra một tác phẩm phái sinh (adaptation), nên bản tiếng Việt phải phát hành theo CC-BY-SA và ghi công tác giả. 85 bản dịch CC0 thì không bị ràng buộc này [1][2].
- **Dịch text free-exercise-db (Unlicense)** thì tự do. Tiền lệ: gugeldev/exercicios-bd-ptbr (CC0, 210 sao) đã dịch hơn 800 bài sang tiếng Bồ Đào Nha (Brazil) thành ba biến thể minimal/partial/full và giữ nguyên `id` gốc (ví dụ `3_4_Sit-Up`) [46]. Đây đúng là khuôn mẫu cho một bản tiếng Việt.
- Trạng thái dịch UI của wger trên Weblate chưa kiểm tra được vì trang chặn bot.

**Quy trình bản địa hóa đề xuất.** (1) Duyệt một lần glossary khoảng 150 thuật ngữ (cơ, dụng cụ, động từ chuyển động, câu nhắc kỹ thuật). (2) Cho Claude dịch theo lô qua một tool schema trả về `name_vi`, `aliases_vi[]`, 3–6 câu `steps_vi` ngắn, `cues_vi`, `mistakes_vi`, giữ tên tiếng Anh làm alias. (3) Người duyệt bộ bài lõi, có cờ `reviewed`, phần còn lại hiển thị badge "chưa duyệt". (4) Hiển thị song ngữ: tên tiếng Việt, phụ đề tiếng Anh. (5) Ghi `text_source`, `text_license`, `translator`, `reviewed_at` cho từng trường. Chi phí không phải ràng buộc: theo bảng giá ngày 2026-10-27 (Haiku 5.5: $0,10/$0,50 cho mỗi triệu token vào/ra với prompt dưới 100 nghìn token; Sonnet 5.5: $2/$10; xử lý batch giảm 50%) [47], dịch cả 876 bài với giả định khoảng 1.500 token vào và 600 token ra mỗi bài tốn chừng $7,9 trên Sonnet 5.5 hoặc chừng $0,4 trên Haiku 5.5, và giảm một nửa nếu chạy batch (ước tính tự tính). Nên chọn model theo chất lượng dịch trên một mẫu đã duyệt chứ không theo giá.

### 3.1.8 Media minh họa hợp pháp: bốn tầng

| Tầng | Nguồn | Giấy phép và điều kiện | Ghi chú |
|---|---|---|---|
| 1. Line art CC | Everkinetic [39][40]; ảnh wger [3]; Open Exercise Art [34] | CC BY-SA 4.0 (repo Everkinetic) và CC BY-SA 3.0 (bản trên Commons, khoảng 1.089 kết quả tìm kiếm); CC-BY-SA 3.0/4.0 (wger); CC BY-SA 4.0 (Open Exercise Art) | Everkinetic có 2 khung (thả lỏng/gắng sức), có thể làm hoạt ảnh bằng cách đổi khung; Open Exercise Art do AI tạo nên có thể sai giải phẫu |
| 2. Clip tự quay | Chủ dự án hoặc bạn tập | Sở hữu hoàn toàn | 5–10 giây cho mỗi bài chính; hợp bối cảnh phòng tập Việt Nam |
| 3. YouTube nhúng | Video hướng dẫn dài | Điều khoản YouTube (hiệu lực từ 2023-12-15) cho phép hiển thị qua trình phát nhúng, cấm tải về; chế độ privacy-enhanced dùng youtube-nocookie.com [48][49] | App native nên dùng WebView của trình phát nhúng |
| 4. 3D và chuyển động | Mesh2Motion [50][51]; mocap CMU [52]; Mixamo [53]; pipeline OpenGym3D [54] | Mesh2Motion: code MIT, model/rig/animation CC0. CMU: miễn phí cho mọi mục đích, được đưa vào sản phẩm thương mại. Mixamo: royalty-free cho dự án cá nhân và thương mại nhưng không được phân phối lại dưới dạng file rời | Để sau v1 |

Chi tiết tầng 4. Mesh2Motion có code MIT (`LICENSE-MIT.MD`, © 2025 Scott Petrovic; GitHub hiển thị NOASSERTION vì repo có hai file giấy phép) và asset CC0 trong repo mesh2motion-assets (CC0-1.0); app có khoảng 3.600 sao và một clip Pushup CC0, nhưng ít clip chuyên cho phòng gym [50][51]. Dữ liệu mocap của CMU Graphics Lab có squat, jumping jack và các động tác giãn cơ [52]. FAQ của Mixamo được cập nhật ngày 2021-09-14 [53]. OpenGym3D (MIT) dựng sẵn pipeline: video điện thoại → MediaPipe Pose → rig MakeHuman → Blender headless → file GLB phát bằng Three.js, có kiểm tra khớp tự động. Asset được theo dõi theo từng "làn" trong `assets/ASSET_LIBRARY.json` (CC0 từ Mesh2Motion, tự quay, Mixamo chỉ dùng trong app, CMU). Repo push lần cuối ngày 2026-09-15, có 19 sao, README nhắc tới một "sold pack"; điều khoản asset của MakeHuman/MPFB2 chưa được kiểm tra [54].

Về media do AI tạo: theo báo cáo về AI (Phần 2, ngày 2025-01-29) của US Copyright Office, đầu ra thuần AI chỉ được bảo hộ ở phần mà con người quyết định đủ yếu tố biểu đạt [55]. Mọi asset do AI tạo nên mang cờ `ai_generated=true` và phải được kiểm tra giải phẫu trước khi dùng.

**Bộ phân giải media theo giấy phép (licence-gated media resolver).** Mỗi dòng media lưu `license`, `author`, `source_url`, `ai_generated`, `attribution`. Chỉ hiển thị khi `license` thuộc allow-list {own, CC0, CC-BY-4.0, CC-BY-SA-3.0, CC-BY-SA-4.0, paid-licensed-with-contract-id} và có đủ trường ghi công (với wger, thiếu tác giả thì ghi "wger.de contributors" kèm link). Thứ tự ưu tiên: clip tự quay > hoạt ảnh CC hoặc line art 2 khung > ảnh tĩnh CC > YouTube nocookie > không hiển thị. Block-list gồm ảnh của free-exercise-db và exercises.json, GIF của ExerciseDB và Gym visual khi chưa có hợp đồng, và mọi file của MuscleWiki. Màn hình "Nguồn & giấy phép" được sinh tự động từ chính bảng này.

### 3.1.9 Thay thế bài tập và đếm volume theo cơ

Catalogue cần trường cơ chính/phụ và movement pattern vì hai tính năng cốt lõi — thay bài và đếm volume tuần theo cơ — dựa trên chúng. Bằng chứng chi tiết thuộc mục khoa học huấn luyện; ở đây chỉ nêu phần quyết định thiết kế dữ liệu:

- **ACSM 2026** (Currier và cộng sự, *Med Sci Sports Exerc* 2026;58(4):851–872; tổng quan 137 systematic review với hơn 30.000 người, tìm kiếm đến tháng 10/2024, thay thế position stand năm 2009): sức mạnh tăng với tải ≥80% 1RM, biên độ đầy đủ, 2–3 set, bài đặt sớm trong buổi và ≥2 buổi/tuần; phì đại cơ tăng với ≥10 set/tuần và eccentric overload. Tập tới "momentary muscle fatigue", loại dụng cụ, độ phức tạp của bài, cấu trúc set, time under tension, BFR và periodisation **không** ảnh hưởng nhất quán tới kết quả [56]. Vì vậy app có thể cho đổi máy sang tạ tự do (và ngược lại) mà không "phạt".
- **Pelland 2026** (*Sports Med* 2026;56(2):481–505, online ngày 2025-12-04; meta-regression Bayes trên 67 nghiên cứu, 2.058 người, 79,1% là nam): cách đếm phân số (set gián tiếp = 0,5) có bằng chứng tương đối mạnh nhất. Volume tăng cả phì đại lẫn sức mạnh với lợi ích giảm dần, rõ hơn ở sức mạnh; tần suất có tác động không đáng kể tới phì đại nhưng dương tính với sức mạnh. Các tác giả là huấn luyện viên và người viết trong ngành fitness, đã công bố xung đột lợi ích; dữ liệu và code để trên OSF [57].
- **Schoenfeld 2017** (15 nghiên cứu, 34 nhóm can thiệp): mỗi set/tuần tăng thêm nâng effect size 0,023 (+0,37%); chênh lệch giữa volume cao và thấp là 0,241 ES (3,9%); có xu hướng theo các dải <5, 5–9 và 10+ set/cơ/tuần (p=0,074) [58].
- **Kassiano 2022** (systematic review, 8 nghiên cứu, 241 nam trẻ): biến đổi bài tập có hệ thống, có lý do giải phẫu, có thể cải thiện phì đại vùng và sức mạnh; xoay vòng ngẫu nhiên quá mức hoặc chọn bài trùng lặp có thể cản trở kết quả [59].
- **Kassiano 2025** (RCT, 70 nữ trẻ, 10 tuần, 3 buổi/tuần, 2 set 10–15RM): bài cố định và bài biến đổi cho kết quả tương đương (độ dày cơ +7,8–17,7% so với +7,5–19,3%; 1RM +24,4–32,1% so với +29,0–30,1%). Lưu ý hiệu đính: nghiên cứu chỉ dùng bài máy thân dưới (leg press, hack squat, Smith squat, leg curl, SLDL), nên khái quát cho mọi kiểu thay thế là ngoại suy [60].

Nguồn quan hệ thay thế mở hiện có rất mỏng: `variation_group` của wger (244/937 bài) [1], `variation_on` của exercemus (75/872 bài) [35], cơ chế thay theo cơ tương tự của Liftosaur (AGPL) [61] và từ vựng chuẩn của WPL (giai đoạn rất sớm) [62]. Các ontology chính thức đều hướng lâm sàng hoặc hành vi, không phải catalogue phòng gym:

| Ontology | Quy mô | Giấy phép | Dùng được gì |
|---|---|---|---|
| EXMO [63][64] | 449 term (đếm `owl:Class`, có thể gồm cả class BFO được nhập vào); versionIRI 2025-06-05 | CC BY 4.0 khai báo trong `exmo.owl`; repo không có file LICENSE nên code và tool trong repo mặc định bảo lưu quyền | Từ vựng cho chỉ số lâm sàng và tag bệnh mạn tính |
| PACO, JMIR 2019 [65] | 225 class (9 defined), 20 object property, 1 data property, 23 instance; 268 khái niệm rút từ 1.140 câu; phân loại 36 phát biểu bằng reasoner FaCT++ | Không ghi nhận | Phân loại hoạt động và cardio, mức độ hoạt động |
| COPPER, IJBNPA 2025 [66] | 288 class, 9 data property, 64 object property; các module hồ sơ, kế hoạch, hoạt động, bối cảnh, rào cản, cách ứng phó | Không ghi nhận | Luật "rào cản → kế hoạch ứng phó" (ví dụ trời mưa hoặc nóng ở Đà Nẵng → giáo án trong nhà); lưu ý ontology được thiết kế cho phòng ngừa tiên phát ở người lớn Tây Âu |
| 2024 Adult Compendium [67] | 1.114 hoạt động (912 có MET đo, 202 ước tính), 22 nhóm, tuổi 19–59 | Bài báo theo CC BY-NC-ND 4.0; riêng bảng MET trên pacompendium.com được dùng thương mại nếu trích dẫn, không sửa giá trị MET và không gộp các hoạt động khác MET | MET cho hoạt động mà điện thoại không theo dõi (cầu lông, bơi, đạp xe) |

Vì không có ontology gym trưởng thành, dự án cần tự xây đồ thị thay thế. Hai thuật toán đề xuất:

**Volume tuần theo cơ (đếm phân số).**

```text
weekly_sets[m] = sum over logged working sets s of w(exercise(s), m)
w = 1.0 if m is a primary muscle, 0.5 if secondary, else 0
compare with bands: <5, 5-9, >=10 sets/week, and with per-user [min, max]
```

Không tính set khởi động. Ánh xạ cơ chính/phụ của từng dataset chỉ là heuristic, còn bằng chứng là ở cấp nhóm (Pelland 2026, Schoenfeld 2017, ACSM 2026). Giá trị này dùng để tô màu heatmap và làm ràng buộc khi kiểm tra giáo án do AI đề xuất.

**Điểm thay thế bài tập.**

```text
hard filters: equipment(b) available; no contraindication tag of b matches user flags; b not hidden
score(a, b) = 0.40 * [pattern(a) == pattern(b)]
            + 0.35 * Jaccard(primary(a), primary(b))
            + 0.10 * Jaccard(secondary(a), secondary(b))
            + 0.10 * [same wger variation_group]
            + 0.05 * (1 - |level(a) - level(b)| / 2)
return top 5 with a Vietnamese reason code
```

Đây là heuristic chưa được kiểm chứng, chỉ được ủng hộ gián tiếp bởi ACSM 2026 và Kassiano 2022/2025; trọng số cần tinh chỉnh theo phản hồi của người dùng. Nên giữ cố định bài chính trong một khối 4–6 tuần (không tự xoay quá một lần mỗi mesocycle), nhưng cho phép đổi dụng cụ thoải mái từng ngày, ví dụ khi máy đang có người dùng.

### 3.1.10 Tìm kiếm tiếng Việt không dấu ngay trong Postgres

File `contrib/unaccent/unaccent.rules` của PostgreSQL (2.662 quy tắc) đã ánh xạ sẵn chữ Việt: Đ→D, đ→d, ơ→o, ư→u, ạ→a, ặ→a, ữ→u, ỹ→y… [68]. Kết hợp `unaccent` với `pg_trgm` [69][70] cho phép tìm kiếm mờ không dấu, nên "day nguc" tìm ra "Đẩy ngực" và tên tiếng Anh vẫn khớp qua alias, không cần thêm search engine. Cách làm hợp với stack Hono + Drizzle + Postgres: bọc `unaccent` trong một hàm SQL IMMUTABLE để có thể đánh index.

```sql
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- IMMUTABLE wrapper so the expression can be used in an index
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent', $1) $$;

-- search_doc = name_vi + aliases + name_en, assembled by the app on write
CREATE INDEX exercise_i18n_search_trgm
  ON exercise_i18n USING gin (f_unaccent(lower(search_doc)) gin_trgm_ops);

-- Fuzzy, accent-insensitive lookup; boost exact alias hits in the app layer.
-- word similarity (<%) behaves better than % when search_doc is much longer than the query.
SELECT exercise_id, name_vi
FROM exercise_i18n
WHERE f_unaccent(lower($1)) <% f_unaccent(lower(search_doc))
ORDER BY word_similarity(f_unaccent(lower($1)), f_unaccent(lower(search_doc))) DESC
LIMIT 20;
```

Thiết kế gốc trong tài liệu nghiên cứu dùng toán tử `%` và `similarity()`; với cột `search_doc` ghép nhiều tên, toán tử word-similarity `<%` thường ổn định hơn vì so câu truy vấn với đoạn khớp nhất thay vì cả chuỗi dài.

## 3.2 Component bản đồ cơ (muscle map)

| Component | Nền tảng | Giấy phép | Phiên bản và hoạt động | Độ chi tiết | Ghi chú |
|---|---|---|---|---|---|
| react-body-highlighter [71] | React web | MIT | npm 2.0.5 (phát hành cuối ngày 2021-07-17); repo GitHub (theo audit là GV79/react-body-highlighter) vẫn có commit lẻ, push ngày 2026-09-20 | Khoảng 19 slug (trapezius, upper/lower back, chest, biceps, triceps, forearm, deltoid trước/sau, abs, obliques, adductor, hamstring, quadriceps, abductors, calves, gluteal, head, neck); mặt trước và sau | Phổ biến nhất (khoảng 41,9 nghìn lượt tải/tháng theo số liệu nghiên cứu, chưa kiểm lại) nhưng bản npm đã cũ 5 năm; polygon SVG lấy từ bản React Native |
| react-native-body-highlighter [72] | React Native | MIT | v3.2.0 (2026-04-13), push ngày 2026-10-18 | Nam/nữ, trước/sau, cường độ, tô riêng bên trái/phải | Khoảng 34,5 nghìn lượt tải/tháng (số liệu nghiên cứu) |
| react-muscle-highlighter [73] | React web | MIT (file LICENSE không ghi tên chủ bản quyền) | npm 1.2.0 (2026-01-06), push ngày 2026-01-07 | Tô màu và cường độ theo cơ | npm báo 19.359 lượt tải trong khoảng 2026-06-02 đến 2026-07-01; chỉ 49 sao; nguồn gốc hình SVG không được nêu |
| body-muscles [74] | Không phụ thuộc framework, 0 dependency | Apache-2.0 kèm NOTICE | npm 1.0.0 (2026-04-14; không có GitHub release), push cuối ngày 2026-04-16 | Hơn 70 vùng | 36 sao, khoảng 4,2 nghìn lượt tải/tháng (số liệu nghiên cứu); một tác giả, đã im lặng khoảng 6 tháng |
| MuscleMap [75] | SwiftUI (iOS native) | MIT | tag `1.9.0` (2026-10-08), push ngày 2026-10-24 | Heatmap, gesture, VoiceOver; 11 bản địa hóa (không có tiếng Việt) | 288 sao |

Các lựa chọn khác: bản Compose (binarybeastt/musclemap, MIT), mẫu Flutter Rive (MIT), 15 SVG overlay cơ của wger (nằm trong repo AGPL nên giấy phép asset chưa rõ) và SVG cơ của Liftosaur (AGPL). Tham chiếu giải phẫu public domain: hình "Muscles anterior labeled.png" của Mikael Häggström trên Wikimedia Commons [76]. ExerciseDB Muscle Visualizer API là sản phẩm độc quyền.

**Khuyến nghị theo nền tảng:** PWA dùng react-muscle-highlighter, hoặc body-muscles nếu cần vùng chi tiết hơn; nếu chọn native iOS thì dùng MuscleMap. Giữ một bảng ánh xạ từ taxonomy khoảng 20 cơ của bạn sang slug của component, tự thêm nhãn tiếng Việt, và tô màu theo số set phân số trong tuần (3.1.9).

## 3.3 App fitness mã nguồn mở đáng học

### 3.3.1 Bảng tổng hợp

| App | Giấy phép | Stack | Hoạt động gần nhất | Đáng học |
|---|---|---|---|---|
| wger [9] | AGPL-3.0; dữ liệu CC theo từng mục | Django, React, app Flutter, Postgres | 2.7 (2026-09-03) | Tách exercise/translation; variation group; config tiến độ theo iteration có điều kiện; log lưu cả mục tiêu lẫn thực tế |
| Liftosaur [61] | AGPL-3.0 | PWA Preact/TypeScript (khoảng 200 kB) + vỏ Swift/Kotlin mỏng; AWS Lambda + DynamoDB | Commit 2026-10-25; không dùng GitHub release; 761 sao | Liftoscript (lp/dp/sum/custom); 61 chương trình dựng sẵn có ghi công (con số chưa kiểm lại); 374 tài liệu bài tập; muscle map; thay bài theo cơ tương tự; MCP có `run_playground` |
| LiftLog [77] | AGPL-3.0 | React Native/Expo; API .NET | 4.24.1 (2026-10-19); 599 sao | Planner Anthropic tool-use (chạy ở backend .NET, không chạy trên máy); dữ liệu lưu trên thiết bị; feed mã hóa đầu-cuối; i18n qua Weblate (kèm Tolgee); đã bỏ hỗ trợ web |
| Flex (trước là Flexify) [78] | MIT | Flutter | 2.2.37 (2026-10-25); 451 sao | Log offline-first, đồng hồ nghỉ, biểu đồ; thiên về Android/Windows, không có media bài tập |
| workout.lol [79] | MIT | Next.js, MongoDB, Mantine | Commit cuối 2024-09-27 (ngủ đông, chưa archive); 1,57 nghìn sao | UX chọn dụng cụ và cơ để sinh buổi tập; bài học về phụ thuộc nội dung MuscleWiki |
| jovandeginste/workout-tracker [80] | MIT, trừ `assets/dist/` và `vendor/` (GitHub hiển thị NOASSERTION) | Go 1.26, Echo v5, templ, GORM, SQLite/Postgres | v2.10.1 (2026-10-15); khoảng 1,25 nghìn sao | Code Go nhập FIT/TCX/GPX (muktihari/fit v0.28.4), heatmap, đoạn đường, API key; khớp kỹ năng Go của bạn |
| FitTrackee [81] | AGPL-3.0 | Flask 3.1, Vue 3.5, Postgres + PostGIS | v1.3.6 (2026-10-11); repo chính trên Codeberg | Mô hình bài tập ngoài trời, xử lý GPX |
| Endurain [82] | AGPL-3.0 | FastAPI, Vue 3, Postgres | v0.20.2 (2026-10-27); 2.344 sao; tạm "feature freeze" từ bài blog ngày 2026-05-23 nhưng dự án không dừng | Thiết kế nhập Strava/Garmin; thư viện gpxpy, tcxreader, fitdecode |
| OpenTracks [83] | Apache-2.0 | Android Java | v4.29.0 (2026-09-28) trên Codeberg; mirror GitHub đã archive | Chỉ có Android; tham khảo mô hình track và sensor |
| GymCoach [84] | MIT (code) | Next.js 15.5.28, Prisma, Postgres 16, `@anthropic-ai/sdk` ^0.98.0 hoặc OpenRouter, zod | v1.0.0 (2026-10-05), push ngày 2026-10-27; tạo ngày 2026-05-27; 134 sao | Stack gần với bạn nhất; thay đổi giáo án do AI đề xuất được validate bằng Zod; weekly debrief; heatmap cơ MEV/MRV; nhập FIT/TCX/GPX; connector ChatGPT/MCP. Lưu ý: ảnh free-exercise-db "nhiễm" rủi ro; lỗi ghi công GZCLP; không có tiếng Việt (`messages/` có de, en, es, fr, it, pt, ru) |
| Coach Watts [85] | Apache-2.0 | TypeScript, Gemini | 2026-10-23 | CTL/ATL/TSB, độ sẵn sàng từ HRV và giấc ngủ, nhiều tích hợp |
| AI Fitness OS [86] | Apache-2.0 | Node/TypeScript, DeepSeek Harness | 2026-10-07 (tạo ngày 2026-09-14, bản preview) | 3D body explorer; bản nháp AI được kiểm tra trước khi lưu |
| GymMane [42] | GPL-3.0-only + điều khoản bổ sung 7(b) | Flutter (Android) | v1.7.0 (2026-10-24); 1.194 sao, 132 fork | UX lấy body map làm trung tâm; art Everkinetic CC BY-SA 4.0 (qua bryllim/workout-guide); 17 ngôn ngữ UI, không có tiếng Việt |

**Bằng chứng liên quan tới câu hỏi nền tảng.** Tài liệu Liftosaur (ngày 2026-09-27) ghi rằng đồng bộ Apple Health cần bản app trên App Store, bản web không có health sync; app iOS đọc và ghi HealthKit từ iOS 15 [87]. LiftLog đã bỏ hỗ trợ web [77]. Mô hình "PWA + vỏ native mỏng" của Liftosaur là cách đã được kiểm chứng để thêm HealthKit mà không phải viết lại UI.

**Quy tắc tái sử dụng.** Đọc các dự án AGPL/GPL (wger, Liftosaur, LiftLog, FitTrackee, Endurain, GymMane) để học mô hình dữ liệu và UX, nhưng không chép code trừ khi app của bạn cũng mở nguồn theo giấy phép tương ứng (xem 3.7). Code MIT/Apache (GymCoach, workout-tracker, Flex, Coach Watts, AI Fitness OS, các component muscle map) dùng lại được, miễn là giữ thông báo bản quyền.

### 3.3.2 Mẫu tích hợp AI: nối đất dữ liệu, ép schema, kiểm tra tất định

Mẫu lặp lại trong các AI coach mã nguồn mở gồm ba bước: (1) nối đất (ground) LLM vào dữ liệu có cấu trúc của chính app; (2) ép đầu ra theo schema (tool hoặc JSON Schema); (3) chạy kiểm tra tất định hoặc theo luật trước khi lưu. Chỉ một số dự án thêm bước thứ tư là **từ vựng bài tập đóng**. Chi tiết dưới đây đã được hiệu đính sau kiểm định:

- **LiftLog.** `AnthropicChatPlannerV2` stream Messages API với một tool duy nhất là `create_workout_plan`. Input schema của tool là `docs/schemas/ai-plan/AiPlan.json`: hằng `version` = 3; các trường bắt buộc `version`, `name`, `description`, `blueprint`; blueprint chứa sessions, mỗi session chứa exercises dạng `WeightedExerciseBlueprint` hoặc `CardioExerciseBlueprint`, với `plannedSets` (dải rep min/max), `restBetweenSets` (`minRest`/`maxRest`/`failureRest`), danh sách `ProgressionRule` (axis, step, scope, trigger, ceiling tùy chọn), `resistance` và `supersetWithNext`. `MaxOutputTokens` là 16.000; model mặc định là `claude-sonnet-4-6`, đổi được qua biến `AiPlanner__AnthropicModelId` [88][89][90]. File `AiWorkoutPlan.json` (Sets, RepsPerSet, WeightIncreaseOnSuccess, RestBetweenSets) mà nhiều mô tả trích dẫn thực ra thuộc planner cũ `GenericAiChatWorkoutPlanner`, và còn tự mâu thuẫn: bắt buộc `Rest` nhưng định nghĩa `RestBetweenSets`, bắt buộc `MinRest` nhưng định nghĩa `MinRestSeconds` [91]. Quan trọng nhất, tên bài trong LiftLog là text tự do, và system prompt phải dặn model giữ đúng tên vì lịch sử tập được khớp bằng so sánh chuỗi. LiftLog vì thế là **phản ví dụ**, cho thấy đúng vấn đề mà từ vựng đóng giải quyết.
- **GymCoach.** Gửi một payload gọn (hồ sơ, các buổi gần đây, chương trình đang chạy, tiến độ từng bài); thay đổi do weekly debrief đề xuất được validate bằng Zod trước khi chạm vào chương trình; chương trình do AI sinh được validate và cho xem trước khi lưu [84].
- **Liftosaur MCP.** LLM viết Liftoscript và mô phỏng bằng `run_playground`; `get_program_stats` báo volume tuần theo nhóm cơ, thời lượng buổi và tỉ lệ sức mạnh/phì đại. Tài liệu mô tả `get_program_stats` là công cụ người dùng chủ động yêu cầu, không phải bước kiểm tra tự động [92].
- **AI Fitness OS.** Bản nháp của AI đi qua kiểm tra cục bộ và tính toán theo luật trước khi trở thành bản ghi chính thức [86].
- **WPL (Wellness Plan Language).** Tạo tháng 5/2026, 2 sao. `spec/` và `examples/` theo CC-BY-4.0; `schema/` và `conformance/` theo Apache-2.0; thư mục `data/` (từ vựng chuẩn dạng tên snake_case trong `data/exercises.json` và `matcher-vocab.json`) không được file giấy phép nào nhắc tới nên chưa rõ giấy phép. Dự án có rule engine loại bỏ bài chống chỉ định. Benchmark do dự án tự chạy, chưa qua bình duyệt: đợt v0.6 (560 lượt, 7 model OpenAI/Anthropic) báo 32–51% giáo án "thô" chứa bài chống chỉ định, so với 8–17% khi đi qua WPL; đợt v0.8 (2026-10-26, 240 lượt, các model Claude 5.5) báo 43% so với 11%. Dự án từng tự đính chính số liệu (2026-06-12), và repo đánh giá wpl-eval có 0 sao, nên các con số này chỉ là tuyên bố của nhà cung cấp. "WPL" và "Wellness Plan Language" là nhãn hiệu của Gymbile: sản phẩm khác chỉ được nói "WPL-compatible", fork phải đổi tên [62][93].

**Thuật toán đề xuất: sinh giáo án với từ vựng đóng và kiểm tra tất định.**

1. Lọc catalogue theo dụng cụ, trình độ và chống chỉ định của người dùng, được N ≤ 150 ứng viên (`id`, `vi_name`, `en_name`, pattern, cơ).
2. Gọi Claude với một tool `propose_plan` mà schema ràng buộc `exercise_id` vào enum các ứng viên, cùng số set, dải rep, RIR và mã luật tiến độ.
3. Kiểm tra phía server bằng Zod/JSON Schema: ID tồn tại; người dùng có dụng cụ; không chạm tag chống chỉ định; set phân số mỗi cơ mỗi tuần nằm trong [min, max]; thời lượng ước tính không vượt giới hạn của người dùng.
4. Nếu có lỗi, trả danh sách vi phạm dưới dạng `tool_result` cho tối đa 2 lượt sửa.
5. Cho người dùng xem trước, rồi chỉ lưu ID, không bao giờ lưu tên tự do.

Các dự án LiftLog, GymCoach, Liftosaur MCP, AI Fitness OS và WPL dùng mẫu này ở các mức độ khác nhau; số liệu hiệu quả duy nhất hiện có là benchmark tự công bố của WPL.

### 3.3.3 Engine tiến độ: mô hình dữ liệu nên mượn

**wger 2.7** [94]. Cấu trúc Routine → Day → Slot → SlotEntry, rồi các config riêng cho Weight, Repetitions, Sets, RiR và Rest (mỗi loại có biến thể `max-` để biểu diễn dải). Một routine dài tối đa 120 ngày. Mỗi bản ghi config có hiệu lực từ một iteration (một lượt đi qua tất cả các ngày) và hoặc thay giá trị, hoặc cộng/trừ (tuyệt đối hay theo %). Cờ `repeat` cho phép luật tiếp tục áp ở các iteration sau; `requirements` (weight, repetitions, rir, rest) chỉ cho áp luật khi iteration trước đã đạt các mục tiêu đó; `need_logs_to_advance` và `fit_in_week` điều khiển cách xếp ngày. Log lưu cả giá trị thực tế lẫn mục tiêu.

```text
value_n = fold over config records r of a field with r.iteration <= n, in order:
  op 'r'      : value = r.value
  op '+' / '-': value = value +/- (step == abs ? r.value : value * r.value / 100)
  repeat      : r keeps applying in later iterations until another record takes over
  requirements: apply r only if some log in iteration n-1 met all listed targets;
                otherwise carry the previous value
```

**Liftosaur** [95]. `lp(5lb, 2, 0, 10lb, 3)` cộng tải sau N buổi thành công liên tiếp và giảm tải sau M buổi thất bại; `dp(5lb, 8, 12)` là double progression trong dải rep; `sum(30, 5lb)` tăng tải khi tổng số rep đạt mục tiêu; `custom()` là script có biến trạng thái. Ở Việt Nam nên đổi sang kg: +2,5 kg cho thân trên, +5 kg cho thân dưới, làm tròn theo bộ đĩa thực có.

**Ví dụ template phân tầng kiểu GZCL (đặt tên chung).** T1 là bài chính: giai đoạn 1 là 5×3 với set cuối AMRAP; hoàn thành đủ thì tăng khoảng 2,5 kg (thân trên) hoặc 5 kg (thân dưới) — Liftosaur dùng 5 lb và 10 lb; không đủ thì giữ tải và chuyển sang giai đoạn 2 (6×2+), rồi giai đoạn 3 (10×1+); trượt giai đoạn 3 thì test lại 5RM hoặc giảm 10% và quay về giai đoạn 1. T2: 3×10 → 3×8 → 3×6 với cùng luật, không có AMRAP. T3: 3×15+, tăng tải khi set cuối đạt khoảng 25 rep. Đây là phương pháp của Cody LeFever theo tài liệu của Liftosaur [96][37]; được tự do cài đặt, nhưng phải tự viết mô tả và ghi công tác giả.

**Đề xuất:** mô tả template chương trình bằng dữ liệu JSON với config theo từng trường kiểu wger, cộng vài hàm tiến độ có tên (lp, dp, sum); chỉ tăng tải khi log xác nhận thành công; lưu mục tiêu và thực tế để AI phân tích mức tuân thủ.

### 3.3.4 Tên chương trình: phương pháp không có bản quyền, nhưng tên có thể là nhãn hiệu

Phương pháp tập (GZCLP, 5/3/1, linear progression, Basic Beginner Routine của r/Fitness, PHUL, nSuns…) không được bảo hộ bản quyền; văn bản mô tả chúng thì có, và một số tên là nhãn hiệu đã đăng ký cho app.

- 17 U.S.C. §102(b) loại trừ ý tưởng, quy trình, hệ thống và phương pháp vận hành khỏi bảo hộ bản quyền [97]. Compendium của US Copyright Office (ấn bản 3, chương 800, bản sửa ngày 2021-01-28, §§805.5(B)(3) và 806.5(B)) liệt kê bài tập thể dục, aerobic dance và tư thế yoga là không đăng ký được [98], dẫn vụ Bikram's Yoga College v. Evolation Yoga, 803 F.3d 1032 (9th Cir. 2015): chuỗi tư thế yoga là một "hệ thống" nằm ngoài bản quyền [99]. TRIPS Điều 9(2) bảo hộ cách diễn đạt, không bảo hộ phương pháp [100]. Luật Sở hữu trí tuệ Việt Nam 50/2005/QH11, Điều 15(3) loại trừ quy trình, hệ thống, phương pháp hoạt động, khái niệm, nguyên lý và số liệu [101].
- Tra cứu USPTO ngày 2026-10-27 [102]: JIM WENDLER 5/3/1 còn hiệu lực (serial 90752575, nhóm 9 và 16, tức e-book tải về và ấn phẩm in; đơn cũ 85738319 cho phần mềm app đã bị hủy). STARTING STRENGTH còn hiệu lực ở nhiều nhóm, trong đó serial 85760005 thuộc nhóm 9 là phần mềm ứng dụng cho điện thoại di động (Asgaard Funding LLC). STRONGLIFTS còn hiệu lực, serial 86670397, nhóm 9 (phần mềm ứng dụng di động) và nhóm 41 (Mehdi Hadim); website cũng dùng ký hiệu ™ [103]. Không tìm thấy nhãn hiệu Mỹ cho GZCL hay nSuns; PHUL chỉ khớp nhãn mỹ phẩm PHUL-NANA đã hủy, không liên quan. Cơ sở dữ liệu nhãn hiệu của Cục Sở hữu trí tuệ Việt Nam (NOIP) **chưa được tra cứu**.

**Đề xuất:** mã hóa sơ đồ set/rep/% thoải mái dưới dạng dữ liệu; tự viết toàn bộ mô tả bằng tiếng Việt; dùng tên chung như "Toàn thân 3 buổi – tăng tạ tuyến tính" hay "Sóng training max 3 tuần"; ghi công người khởi xướng trong một trang thông tin, theo cách Liftosaur ghi "GZCLP by Cody LeFever" [96]. Không dùng STARTING STRENGTH, STRONGLIFTS hay "Jim Wendler 5/3/1" làm tên tính năng hoặc tên sản phẩm.

## 3.4 Cơ sở dữ liệu thực phẩm: Việt Nam và quốc tế

### 3.4.1 CSDL món ăn của Viện Dinh dưỡng Quốc gia (NIN)

Công cụ "Tra cứu giá trị dinh dưỡng của món ăn" trên viendinhduong.vn (xây dựng trong 2025–2026) là nguồn chính thức chi tiết nhất cho món hỗn hợp của Việt Nam [104]. Các số liệu dưới đây đã được kiểm định bằng cách đếm toàn bộ dữ liệu mà trang tải về từ endpoint nội bộ ngày 2026-10-27 [105]:

- **1.024 bản ghi** chia theo vùng: VPF (Chung toàn quốc) 432, SFF (Miền Bắc) 226, HAN (Hà Nội) 193, HAP (Hải Phòng) 173.
- Bản ghi được tạo từ 2025-03-26 đến 2026-01-09. Phần lớn được cập nhật đến 2026-03-27, nhưng một bản ghi (VPF-000018) được cập nhật ngày 2026-06-23, tức dữ liệu vẫn đang được chỉnh sửa.
- Tỷ lệ bản ghi có giá trị: năng lượng 99,7%, protein 99,7%, chất béo khoảng 96%, carbohydrate khoảng 97%, natri 91,7%, kali 57,5% (nằm rải ở hai key `kali` 34% và `potassium` 23,5%), chất xơ 30,3%. **Không có trường đường.**
- Key dinh dưỡng không nhất quán: có cặp trùng nghĩa (`calcium`/`canxi`, `magie`/`magnesium`, Fat/Lipid, Fiber/Xơ) và key rác (`28-8g`, `182-6-g`), nên bắt buộc chuẩn hóa khi nhập.
- Ảnh của các bản ghi SFF, HAN, HAP liệt kê khối lượng và kcal của từng nguyên liệu; ảnh của bản ghi VPF chỉ có món và tổng kcal. Quy luật này rút ra từ một mẫu 3 bản ghi.

| Mã | Món | kcal/khẩu phần | Ghi chú |
|---|---|---|---|
| SFF-113090 | Phở bò tái chín | 503,6 | Bánh phở 190 g + nạm luộc 56 g + nạm sống 58 g + rau mùi 7 g + chanh 12,5 g + hành tây 5 g + nước dùng 504 g = 832,5 g; P 36,4 / F 11,9 / C 62,6 g; Na 2.657,3 mg (≈6,6 g muối) [106] |
| HAN-113016 | Bún chả | 1.230,6 | Bún 397 g, chả viên nướng 163 g, nước chấm 250 g [107] |
| VPF-000223 | Bún chả | 518 | Ảnh chỉ có món và kcal |
| VPF-000219 | Bún bò giò heo (Huế) | 524 | |
| HAN-112048 | Bánh mì thập cẩm | 678,8 | |
| VPF-000013 | Cơm sườn | 616 | Na chỉ 63 mg, nghi bị thiếu |
| SFF-213034 | Cơm suất (sườn, đậu, chả lá lốt) | 664,6 | Na 3.098 mg (≈7,7 g muối) |
| 5 bản ghi | Xôi xéo | 420,2–723,9 | 8 bản ghi nếu tính cả biến thể, cao nhất 789,9 |
| 15 bản ghi | Bánh cuốn | 353–762,7 | HAN-113009 bánh cuốn nhân thịt chỉ ghi Na 5,7 mg (không tính nước chấm) |

Cùng một tên món, giá trị có thể chênh 2–3 lần: bún chả là 518 kcal (VPF), 746,5 kcal (HAP) và 1.230,6 kcal (HAN). Vì vậy một con số duy nhất cho mỗi món là không bảo vệ được; cần lưu bộ min–điển hình–max (xem 3.6).

Khoảng trống: tìm "mì Quảng", "cao lầu", "cơm tấm", "trà sữa" đều ra 0 bản ghi; tìm "bia" (không dấu) chỉ ra "Bò bía". Dữ liệu lệch về miền Bắc, nên người dùng ở Đà Nẵng phải tự bổ sung món miền Trung.

**Pháp lý.** Chân trang ghi "Copyright @ 2025 Bản Quyền Thuộc Viện Dinh Dưỡng Quốc Gia" [108]; không có giấy phép hay điều khoản API nào được công bố. Trang tải dữ liệu từ endpoint JSON nội bộ `/api/fe/tool/getPageFoodData` [105]. Endpoint này không có tài liệu nhưng trả lời request ẩn danh và chấp nhận `pageSize` tới ít nhất 2000, nghĩa là một lần gọi lấy đủ 1.024 bản ghi. Về kỹ thuật thì dữ liệu "mở", nhưng đó **không phải API công khai được cho phép**, nên quyền tái sử dụng chưa rõ. Dùng để tra cứu cho MVP riêng của bạn là rủi ro thấp. Trước khi mở cho người khác, cần văn bản cho phép của NIN (ninvietnam@viendinhduong.vn), hoặc tự tính lại giá trị từ dữ liệu nguyên liệu mở cộng công thức của bạn. Không scrape hàng loạt vào một CSDL đem phân phối lại.

### 3.4.2 Bảng thành phần thực phẩm của NIN: bản online thay bản PDF 2007, nhưng vẫn còn lỗi

Bảng online có 853 thực phẩm, tính trên 100 g phần ăn được, khoảng 60 thành phần [109]. Bảng này thay thế bản PDF năm 2007 do FAO lưu trữ (526 thực phẩm × 86 chất dinh dưỡng; 567 trang, 4,7 MB; file bị mã hóa nhưng cho phép sao chép) [110]. Bản PDF dùng bảng mã phông cũ TCVN3/ABC (ví dụ "Tªn thùc phÈm") nên phải chuyển mã trước khi parse; chất xơ ở đây là "celluloza" đo bằng phương pháp trọng lượng (crude fibre, không phải dietary fibre); năng lượng dùng hệ số 4/9/4/7 kcal/g và glucid được tính theo hiệu số.

Các lỗi đã phát hiện: bia là 43 kcal/100 g ở bản online nhưng chỉ 11 kcal ở bản 2007, vì bản cũ bỏ sót năng lượng từ cồn (USDA ghi bia thường 43 kcal và 3,9 g cồn) [111]. Natri của sữa bò tươi vẫn là 380 mg (bản 2007) và 352,5 mg (bản online) mỗi 100 g, trong khi USDA ghi sữa nguyên kem 43 mg. Tìm "trứng gà" còn trả về cả "Quả trứng gà" (lucuma). Cả hai bản đều thuộc bản quyền NIN (bản 2007 kèm Nhà xuất bản Y học). FAO INFOODS còn liệt kê bảng SMILING Vietnam (2013, 162 thực phẩm), nhưng tên miền của nó đã hết hạn [112].

**Hệ quả:** ưu tiên giá trị online; chạy kiểm tra tự động trên từng dòng (3.6.2); dùng bảng alias tự tuyển thay cho tìm chuỗi con; không hiển thị "celluloza" của bản 2007 như chất xơ thực phẩm.

### 3.4.3 Atlas khẩu phần IFPRI Thái Nguyên (CC BY 4.0)

Atlas ảnh thực phẩm của IFPRI (Nguyen PH và cộng sự, phát hành ngày 2021-12-08; 126 trang; 24,96 MB; `dcterms.license` là CC-BY-4.0) được xây cùng NIN, Đại học Y Dược Thái Nguyên, Đại học Emory và các đơn vị khác [113][114]. Atlas gồm 360 món ăn phổ biến nhất của nữ vị thành niên 15–17 tuổi ở Thái Nguyên, kèm công thức, khẩu phần và khối lượng. Món do đầu bếp chuyên nghiệp nấu; mọi nguyên liệu được cân trước khi nấu và trước khi dọn bằng cân Tanita KD-160 (độ phân giải 0,1 g); công thức lấy từ các tuyển tập dựa trên dữ liệu NIN và từ người bán hàng rong. Theo mô tả của tài liệu nghiên cứu, mỗi món có bốn cỡ khẩu phần (S/M/L/XL); chi tiết này không có trong abstract và chưa được kiểm định lại. Bảng khối lượng thành phần nằm dưới dạng ảnh nhúng, nên cần OCR hoặc nhập tay.

**Hệ quả:** đây là thư viện khẩu phần tự nhiên và hệ số cỡ khẩu phần dùng lại hợp pháp được. Ghi công "Portion data: IFPRI (CC BY 4.0)" và ghi chú các thay đổi (ví dụ đã OCR bảng khối lượng).

### 3.4.4 Nguồn mở quốc tế để lấp khoảng trống và đối chiếu

- **USDA FoodData Central** [111][115]. Public domain theo CC0 1.0 (khuyến khích trích dẫn, không bắt buộc). API giới hạn 1.000 request/giờ/IP với key data.gov miễn phí (vượt sẽ bị chặn 1 giờ); `DEMO_KEY` chỉ được 30 request/giờ và 50 request/ngày. Bản tải mới nhất: Foundation 04/2026, SR Legacy 04/2018 (bản cuối cùng), FNDDS 2021–2023 (phát hành 10/2024), Branded 04/2026 (lấy từ GDSN; Label Insight ngừng cung cấp sau 2023-11-16). Gói CSV đầy đủ nặng 460 MB khi nén và 3,1 GB khi giải nén. Có vài món Việt: FNDDS "Soup, pho, with meat" 77 kcal/100 g, Na 365 mg (fdcId 2707124), một mốc đối chiếu hợp lý với phở của NIN (khoảng 60 kcal/100 g), cùng vài sản phẩm "banh mi" có thương hiệu ở Mỹ. Nên import hàng loạt SR Legacy, Foundation và FNDDS vào Postgres, không cần gọi API khi chạy.
- **MEXT, Standard Tables of Food Composition in Japan, ấn bản 8, bản mở rộng 2023** [116][117]. Bảng chính dạng Excel 1,9 MB, bản đính chính ngày 2026-03-27. Điều khoản website MEXT theo Public Data License v1.0, tương thích CC BY 4.0 (ghi nguồn và nêu các chỉnh sửa). Hợp cho nguyên liệu châu Á: sản phẩm từ gạo, đậu phụ, cá, rong biển. Tên tiếng Nhật cần ánh xạ sang tiếng Việt, và công thức món Nhật khác món Việt.
- **CIQUAL 2020 (Pháp)** [118]. 3.484 thực phẩm theo Licence Ouverte/Open Licence (Etalab); metadata trên data.gouv sửa lần cuối ngày 2025-11-20; trang ciqual.anses.fr đang bảo trì vào ngày 2026-10-27 nên chưa biết có bản mới hơn không. Dùng cho nguyên liệu phương Tây và chi tiết về đường.
- **ASEAN FCD v1 (INMU, tháng 02/2014)** [119]. PDF 87 trang tổng hợp từ 6 bảng quốc gia, trong đó có Việt Nam (nhận định "số liệu từ thập niên 1990" chưa được kiểm định lại). © 2014 ASEANFOODS, bảo lưu mọi quyền: dùng phi thương mại thì miễn phí kèm ghi nhận nguồn; dùng thương mại (kể cả bán lại hay giáo dục) có thể bị tính phí và phải xin phép INMU. Tránh dùng trong bất cứ thứ gì có thể thương mại hóa.
- **OpenNutrition Foods 2025.1** [120][121]. File TSV theo ODbL cộng một bản DbCL sửa đổi; phải ghi công "OpenNutrition" kèm link ở mọi giao diện hiển thị dữ liệu, trên trang app store và website. Nhà sáng lập cho biết giá trị được các mô hình suy luận (o1-pro, o3-mini…) sinh ra từ nguồn công khai và được mô hình kiểm tra lại; đây là tuyên bố của nhà cung cấp. Món Việt không nhất quán: "Pho" 213 kcal/cup (237 g), "Pho Bo Beef" 940 kcal/tô 1.000 ml, "Pho Tai Rare Beef" 470 kcal/470 g, "Bun Bo Hue" 213 kcal/cup (250 g), không có "com tam". Chỉ dùng làm phương án cuối cùng và gắn nhãn "AI ước tính".
- **INDDEX24 / Global Food Matters** [122]. Có dữ liệu tham chiếu khẩu phần Việt Nam năm 2019, giấy phép chưa rõ, truy cập theo yêu cầu. Nghiên cứu kiểm định INDDEX24 tại Việt Nam (so với cân thực phẩm có người quan sát, 234 phụ nữ miền Bắc) cho thấy hỏi ghi 24 giờ bản số và bản giấy tương đương nhau ở cấp nhóm, nhưng chỉ 26–32% cá nhân nằm trong khoảng ±10% năng lượng đã cân [123]. Ngay cả quy trình có chuyên gia hướng dẫn cũng không chính xác ở cấp cá nhân, nên app nên đề cao xu hướng theo tuần hơn con số từng ngày.

### 3.4.5 Thực phẩm đóng gói: Open Food Facts và Thông tư 29/2023/TT-BYT

**Open Food Facts (OFF).** Giấy phép: ODbL cho CSDL, DbCL cho nội dung từng mục, CC BY-SA 3.0 cho ảnh, kèm nghĩa vụ ghi công và share-alike [124]. Tài liệu API hiện hành đặt giới hạn 15 lượt đọc sản phẩm/phút/IP và 10 lượt tìm kiếm/phút/IP; không được dùng search cho tìm-khi-gõ; với app di động gọi trực tiếp thì giới hạn tính theo từng người dùng; giới hạn toàn cục trả về HTTP 503; bắt buộc User-Agent riêng dạng `AppName/Version (ContactEmail)`; API v2 đã deprecated để chuyển sang v3; nếu cần hơn vài trăm sản phẩm thì nên tải dump [125]. OFF có dump hằng đêm (MongoDB, JSONL, CSV, Parquet) và file delta hằng ngày [126]. Code server (Product Opener) theo AGPL-3.0, bản v2.116.1 phát hành ngày 2026-10-21; AGPL chỉ ràng buộc khi bạn chạy hoặc sửa server, không áp dụng khi chỉ dùng API hay dump [127].

Độ phủ Việt Nam (đã hiệu đính: không ghép số của hai nguồn đếm khác nhau):

| Nguồn đếm | Chỉ số | Giá trị |
|---|---|---|
| API v2 live, ngày 2026-10-27 (thỉnh thoảng lỗi 503) [128] | Sản phẩm gắn tag Vietnam | 1.664 |
| API v2 live | … trong đó có `nutrition-facts-completed` | 1.263 |
| Search-a-licious (index cũ, lần index cuối khoảng 10–12/2024) [129] | Gắn tag Vietnam (trong ngoặc: có dinh dưỡng đầy đủ) | 1.017 (705) |
| Search-a-licious | Mã vạch đầu 893 (trong ngoặc: có dinh dưỡng đầy đủ) | 4.514 (3.026) |

Đầu mã 893 được cấp cho GS1 Vietnam, nhưng GS1 nói rõ đầu mã không xác định nước xuất xứ của sản phẩm [130].

**Thông tư 29/2023/TT-BYT** [131] có hiệu lực từ 15/02/2024. Thực phẩm bao gói sẵn sản xuất, kinh doanh hoặc nhập khẩu để lưu thông tại Việt Nam phải ghi năng lượng (kcal), protein, carbohydrate, chất béo (g) và natri (mg); thêm đường tổng số với nước giải khát, sữa chế biến có đường và thực phẩm có thêm đường; thêm chất béo bão hòa với thực phẩm chiên rán. Giá trị tính trên 100 g hoặc 100 ml, hoặc trên khẩu phần công bố. Chất dinh dưỡng dưới ngưỡng ở Phụ lục I không bắt buộc phải ghi. Hạn tuân thủ là 31/12/2025; từ 01/01/2026, nhãn không đạt không được sản xuất, in, nhập khẩu hay sử dụng. (Toàn văn thông tư chưa đọc được để liệt kê các trường hợp miễn trừ khác.) Bài của NIN ngày 23/10/2026 dẫn một khảo sát NIN/WHO, không ghi thời điểm thực hiện, rằng gần 40% thực phẩm bao gói ghi natri đúng quy định; một khảo sát ban đầu khác của NIN trên khoảng 1.950 sản phẩm thấy việc ghi nhãn chưa đồng đều [132]. Vì vậy nhãn thật vẫn có thể thiếu thông tin.

Trích xuất nhãn bằng LLM là khả thi: một nghiên cứu năm 2025 trên 294 nhãn tiếng Ả Rập và tiếng Anh (588 phần tử được chép lại) cho thấy nhãn tiếng Anh cho kết quả tốt hơn tiếng Ả Rập, hậu xử lý cải thiện đáng kể độ chính xác, và GPT-4o vượt GPT-4V cùng Gemini [133]. Coi ảnh nhãn là phương án dự phòng chính khi không tìm thấy mã vạch là một lựa chọn thiết kế hợp lý, không phải kết luận rút từ nguồn.

### 3.4.6 API dinh dưỡng thương mại

| Dịch vụ | Gói và giá (tính đến 2026-10-27) | Dữ liệu Việt Nam | Ghi chú |
|---|---|---|---|
| FatSecret [134][135] | Basic miễn phí: 5.000 lượt/ngày, chỉ dataset Mỹ, tiếng Anh. Premier Free (startup và tổ chức phi lợi nhuận, cần xác minh): không giới hạn nhưng chỉ dataset Mỹ. Premier trả phí: theo báo giá | Chỉ có ở Premier trả phí (62+ quốc gia, có vùng VN và ngôn ngữ vi; bản địa hóa là tính năng premium) | Bắt buộc ghi công trong app, trên website và trang app store |
| Nutritionix (Syndigo) [136] | Dùng thử tối đa 2 MAU; $499/tháng (200 MAU), $999/tháng (1.000 MAU), từ $1.850/tháng | Thiên về Mỹ | Website đang "tạm offline" để nâng cấp |
| Edamam Nutrition Analysis [137] | $29/tháng (Enterprise Basic, không được dùng thương mại) hoặc $299/tháng | Thiên về Mỹ, có dịch máy | Bắt buộc ghi công |

**Hệ quả:** bỏ qua cho MVP cá nhân. Chỉ hỏi báo giá FatSecret Premier nếu sau này thương mại hóa và cần phủ rộng sản phẩm có thương hiệu tại Việt Nam.

### 3.4.7 Dataset ảnh món Việt: chỉ dùng để đánh giá

| Dataset | Quy mô | Kết quả công bố | Giấy phép |
|---|---|---|---|
| VinaFood21 [138] | 13.950 ảnh, 21 món | EfficientNet-B0 đạt 74,81% | Không tìm thấy giấy phép; lưu hành qua các môn học đại học |
| 30VNFoods [139] | 25.136 ảnh, 30 món | top-1 77,54%, top-5 96,07% | Code MIT; dữ liệu trên Kaggle gắn CC BY-NC-SA 4.0 nhưng ảnh được cào từ web, nên bản quyền gốc của bên thứ ba vẫn chưa rõ |
| VietFood67 / FoodDetector [140][141] | Khoảng 33.000 ảnh, 68 lớp (67 món + 1 lớp khuôn mặt), có bounding box | YOLOv10 mAP50 0,92 | Dữ liệu CC BY-NC-SA 4.0 trên Kaggle; README cấm dùng thương mại và phân phối lại, mâu thuẫn với file LICENSE MIT; repo nhúng mã nguồn `ultralytics/` (upstream theo AGPL-3.0) |

**Hệ quả:** không cần tự train classifier, vì các vision LLM tổng quát đã nhận diện được những món này. Vài chục ảnh bữa ăn tự chụp và đã cân là bộ đánh giá tốt hơn, lại không vướng giấy phép.

### 3.4.8 Bảng tổng hợp nguồn dữ liệu thực phẩm

| Nguồn | Độ phủ Việt Nam | Giấy phép | Truy cập | Chi phí (tính đến 2026-10-27) |
|---|---|---|---|---|
| NIN – món ăn [104] | 1.024 món, lệch miền Bắc, theo khẩu phần, nhiều món có định lượng nguyên liệu | © NIN, không có giấy phép | Web + JSON nội bộ, không có API công khai | Xem miễn phí; phân phối lại cần xin phép |
| NIN – thành phần thực phẩm online [109] | 853 thực phẩm/100 g, khoảng 60 thành phần | © NIN | Web + JSON nội bộ | Xem miễn phí |
| Bảng thành phần thực phẩm Việt Nam 2007 (PDF) [110] | 526 thực phẩm × 86 chất | © NIN / NXB Y học | PDF trên site FAO (mã TCVN3) | Tải miễn phí |
| Atlas IFPRI Thái Nguyên [113] | 360 món, khối lượng theo cỡ khẩu phần | CC BY 4.0 | PDF (bảng dạng ảnh) | Miễn phí |
| ASEAN FCD v1 2014 [119] | Nguyên liệu Việt Nam (số liệu cũ), ít món | © ASEANFOODS; phi thương mại miễn phí, thương mại có thể tính phí | PDF | Miễn phí cho phi thương mại |
| USDA FDC [115] | Vài món Việt (phở trong FNDDS), nhiều nguyên liệu | CC0 | REST 1.000 request/giờ/IP + dump | Miễn phí |
| Open Food Facts [125] | Khoảng 1,7 nghìn sản phẩm tag Vietnam (live); khoảng 4,5 nghìn mã đầu 893 (index cũ) | ODbL/DbCL; ảnh CC BY-SA 3.0 | API 15 lượt đọc/phút, 10 lượt tìm/phút + dump hằng đêm | Miễn phí |
| OpenNutrition 2025.1 [120] | Thưa, do AI sinh | ODbL + DbCL sửa đổi; ghi công ở mọi nơi hiển thị | TSV + web | Miễn phí |
| FatSecret [134] | Chỉ ở Premier trả phí | Độc quyền, bắt buộc ghi công | REST | Basic miễn phí (chỉ Mỹ); Premier theo báo giá |
| Nutritionix [136] | Thiên về Mỹ | Độc quyền, bắt buộc ghi công | REST | $499 đến hơn $1.850/tháng |
| Edamam [137] | Thiên về Mỹ, có dịch máy | Độc quyền, bắt buộc ghi công | REST | $29 (phi thương mại) hoặc $299/tháng |
| MEXT 2023 [116] | Nguyên liệu châu Á | Public Data License v1.0 (tương thích CC BY 4.0) | Excel | Miễn phí |
| CIQUAL 2020 [118] | Không có món Việt; nguyên liệu phương Tây | Licence Ouverte | CSV/XLS | Miễn phí |
| INDDEX24 / Global Food Matters [122] | Dữ liệu tham chiếu Việt Nam 2019 | Chưa rõ, truy cập theo yêu cầu | Liên hệ Intake/FHI Solutions | Thu hồi chi phí |

## 3.5 Quét mã vạch trong iOS Safari

### 3.5.1 Hiện trạng nền tảng (ngày 2026-10-27)

- **Chưa có BarcodeDetector bật sẵn.** Trên nhánh main của WebKit, preference `ShapeDetection` có `status: testable` và `defaultValue: false` [142]. Dữ liệu tương thích của MDN ghi BarcodeDetector trên Safari 17 chỉ chạy sau cờ "Shape Detection API", và `safari_ios`, `webview_ios` đi theo Safari [143]. Ghi chú phát hành của Safari 26.0–26.6, Safari 27.0 (phát hành ngày 2026-09-14) và Safari 27.2 beta (ngày 2026-10-13) không nhắc gì tới barcode hay shape detection [144][145].
- **Không có WebXR hay dữ liệu độ sâu cho trang web trên iPhone.** `ENABLE_WEBXR` chỉ được định nghĩa cho `PLATFORM(VISION)` trong `PlatformEnableCocoa.h`, nghĩa là WebXR chỉ có trên visionOS [146]; MDN ghi XRSystem không được Safari hỗ trợ, và iOS đi theo [147]. iOS vẫn có AR Quick Look (để xem file USDZ), và Safari 27 đã thêm phần tử `<model>` trên iOS, iPadOS và macOS [144]. Tuy vậy, không tính năng nào cho JavaScript của trang truy cập dữ liệu độ sâu từ camera hay đo thể tích.
- **Hệ quả:** web app phải tự giải mã mã vạch bằng JavaScript hoặc WebAssembly, và không thể bắt chước cách ước lượng thể tích bằng cảm biến độ sâu mà Cal AI quảng cáo ("your phone's depth sensor calculates food volume", tuyên bố của nhà cung cấp) [148]. Chưa có bằng chứng cho thấy dùng độ sâu tốt hơn cách "tra CSDL + người dùng xác nhận". Nếu sau này thật sự cần ước lượng khẩu phần bằng độ sâu (ARKit/LiDAR), phải làm app native.

### 3.5.2 Thư viện giải mã

| Thư viện | Phiên bản (ngày) | Giấy phép | Trạng thái | Nhận xét |
|---|---|---|---|---|
| zxing-wasm [149] | 3.1.6 (2026-10-19); commit 2026-10-25 | MIT (bên trong là ZXing-C++ theo Apache-2.0) | Hoạt động, 288 sao | Subpath `zxing-wasm/reader`: file wasm đo trong tarball npm là 946.860 byte (khoảng 0,90 MiB, khoảng 0,4 MB khi gzip); README ghi khoảng 1,04 MiB; bản đầy đủ khoảng 1,46–1,47 MiB. Đọc được cả mã 1D và 2D |
| barcode-detector [150] | 3.2.3 (2026-10-19) | MIT | Hoạt động, 238 sao | Ponyfill/polyfill cho API `BarcodeDetector` chuẩn, chạy trên zxing-wasm; mặc định tải wasm từ jsDelivr, có thể ghi đè bằng `prepareZXingModule`/`locateFile` |
| @zxing/library, @zxing/browser [151] | 0.23.0 (2026-04-29); 0.2.1 (2026-07-06) | Apache-2.0; MIT | "Maintenance Mode Only" | JavaScript thuần, chậm hơn WASM; chỉ nên làm phương án dự phòng |
| html5-qrcode [152] | 2.3.8 (2023-04-15) | Apache-2.0 | Chế độ bảo trì; PR không được merge; tác giả đang tìm người tiếp quản | Không khuyến nghị, vì lỗi camera trên iOS sẽ không được sửa |
| Quagga2 (`@ericblade/quagga2`) [153] | 1.13.0 (2026-10-21) | MIT | Hoạt động, 911 sao | Đọc sẵn mã 1D (EAN/UPC); QR cần module ngoài `quagga2-reader-qr` |
| STRICH [154] | — | Thương mại | — | Basic €99/tháng (tới 10 nghìn lượt quét/tháng, giới hạn mềm); Professional €249/tháng (tới 100 nghìn); Business từ €4.000/năm (+€1.500 cho mỗi app thêm); Enterprise từ €7.500/năm; giá chưa gồm VAT |
| Scandit [155] | — | Thương mại | — | Chỉ báo giá, thường tính theo năm |
| Dynamsoft [156] | — | Thương mại | — | Dùng thử miễn phí 30 ngày |

Hiệu đính sau kiểm định: WebAssembly là lựa chọn mạnh nhất chứ không phải lựa chọn duy nhất, vì các bộ giải mã JavaScript thuần vẫn chạy được trên iOS Safari.

### 3.5.3 Quy trình đề xuất cho PWA

1. Mở camera qua `getUserMedia`, dùng `BarcodeDetector` từ `barcode-detector/ponyfill` và chỉ bật các định dạng `ean_13`, `ean_8`, `upc_a`.
2. Tự host file `.wasm` để chạy offline, đáp ứng CSP chặt và tránh request tới bên thứ ba (jsDelivr). Thêm NOTICE của ZXing-C++ (Apache-2.0) vào màn hình giấy phép.
3. Tra bảng OFF cục bộ (lọc từ dump hằng đêm theo đầu mã 893 hoặc tag Vietnam). Nếu không có, đọc sản phẩm qua API live (User-Agent riêng, tối đa 15 lượt/phút). Nếu vẫn không có, chụp nhãn dinh dưỡng để LLM trích xuất thành dữ liệu có cấu trúc. Sau đó người dùng xác nhận và sản phẩm được lưu vào bảng sản phẩm cá nhân.
4. Không mua STRICH, Scandit hay Dynamsoft cho app cá nhân. Lúc đầu, nhiều khả năng phần lớn sản phẩm Việt sẽ không có trong bảng cục bộ.

```ts
import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill";

// Serve the reader wasm from our own origin (offline PWA, strict CSP).
// Check the README of the installed version: option names can change between majors.
prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) =>
      path.endsWith(".wasm") ? `/wasm/${path}` : prefix + path,
  },
});

const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a"] });
const [hit] = await detector.detect(videoElement); // hit?.rawValue, e.g. "893..."
```

## 3.6 Seed món ăn Việt: quy trình và thuật toán

### 3.6.1 Vì sao CSDL phải lưu khẩu phần tự nhiên

Bằng chứng về độ chính xác của AI (phân tích đầy đủ nằm ở mục AI coach) quyết định cách tổ chức dữ liệu món ăn:

- **Ước lượng từ ảnh.** Vision LLM nhận diện món tốt nhưng ước lượng từng bữa sai nhiều, và càng đánh giá thấp khi khẩu phần càng lớn. Trên 52 ảnh chuẩn hóa trong phòng thí nghiệm (16 thành phần đơn, 36 bữa), ChatGPT-4o và Claude 3.5 Sonnet có MAPE năng lượng 35,8%; Gemini 1.5 Pro có MAPE năng lượng 64,2% và 64,2–109,9% trên các chất; hệ số dốc của sai lệch từ −0,23 đến −0,50 [157]. ChatGPT-4 (không phải 4o) trên 114 ảnh bữa ăn nhận diện món với độ chính xác 93,0%, ước lượng khối lượng tốt cho bữa nhỏ nhưng kém cho bữa vừa và lớn, và sai hơn 10% ở 13/16 chất [158]. Preprint SeeFood (1.680 ảnh đời thực, chưa bình duyệt) báo MAPE 52–90% tùy chỉ số, calo bữa trưa và tối khoảng 55%, riêng ảnh chỉ có đồ uống là 312% vì đường hòa tan không nhìn thấy; vật tham chiếu kích thước không giúp ích [159]. Vedovelli 2026 (40 VLM) thấy kiến trúc model giải thích 99,6% phương sai, chụp nhiều góc không cải thiện (RMSLE 0,627 so với 0,623), chuyên gia dinh dưỡng đạt RMSLE 0,176 so với 0,443 của AI tốt nhất; tác giả vẫn đánh giá VLM đủ dùng cho theo dõi calo ở mức tiêu dùng, nhưng chưa đủ cho phân tích macro lâm sàng [160]. Preprint Sterling 2026 (3.229 ảnh phòng thí nghiệm của Nutrition5k) xếp Gemini 3.0 Flash tốt nhất (CCC 0,767, MAE 80,7 kcal) [161]. Diabot-GPT-4o (714 ảnh ăn uống tự do của 57 học viên dinh dưỡng trẻ ở Đài Loan) cho thấy mọi cấu hình đều ước lượng năng lượng trong khoảng ±10–20% ở cấp nhóm, và gõ thêm tên món giúp tăng độ khớp [162]. Một systematic review năm 2023 (52 nghiên cứu, chủ yếu mô hình CNN chứ không phải LLM) ghi nhận sai số calo 0,10–38,3%, thấp nhất với món đơn giản [163].
- **Ước lượng từ văn bản.** Trong NutriBench (Hua, Dhaliwal, Pullela, Burke, Qin; ICLR 2025), kết quả tốt nhất — 66,82% Acc@7.5 g carbohydrate — thuộc về GPT-4o + chain-of-thought **không dùng truy xuất**, trên bộ v1 (11.857 bữa, 11 nước). RAG chỉ được thử với GPT-4o-mini và Llama 3.1, trên một CSDL USDA phần lớn tính theo 100 g; với câu mô tả khẩu phần tự nhiên, chain-of-thought đơn thuần luôn thắng RAG kết hợp chain-of-thought. Nguyên nhân (lệch đơn vị giữa CSDL và câu hỏi, truy xuất nhiễu) mới chỉ là giả thuyết của tác giả, nhưng bài học thực dụng là CSDL phải khớp cách người dùng mô tả khẩu phần [164]. Bộ v2 (15.617 mẫu, 24 nước, khoảng 71% là Mỹ) không có Việt Nam và theo giấy phép CC BY-NC-SA 4.0 [165]. FoodScribe (preprint) để LLM tách nguyên liệu rồi tra USDA FDC, đạt F1 0,79–0,89 cho từng macro [166]. Cao 2026 (9 LLM × 299 thực phẩm Trung Quốc, tính theo 100 g) thấy độ khớp tốt ở mức tổng hợp cho năng lượng và macro, nhưng từng món có thể sai lớn; vitamin A, kẽm, sắt và kali kém nhất quán [167]. DietAI24 (dựa trên ảnh, nối đất vào FNDDS — một CSDL có sẵn mô tả khẩu phần) giảm 63% MAE cho khối lượng và 4 chất so với các phương pháp hiện có, trên dữ liệu Mỹ [168].
- **App thương mại cũng đánh giá thấp.** Một tóm tắt hội nghị thử 30 bữa trong phòng thí nghiệm cho thấy LoseIt, SnapCalorie, MyFitnessPal và MacroFactor đều đánh giá thấp carbohydrate (sai lệch trung bình từ −5,6 đến −20,9 g) [169]. Trên 246 bữa ăn bệnh viện, ChatGPT-5 có MAE carbohydrate 18,0 g (73% bữa nằm trong ±20 g), ngang các app chuyên dụng (13,0–20,6 g) [170].

**Hệ quả thiết kế.** Điểm khác biệt của dự án nằm ở CSDL món Việt có khẩu phần tự nhiên cộng bước xác nhận nhanh, không nằm ở model nhận diện tốt hơn. CSDL phải mô hình hóa khẩu phần tự nhiên (tô nhỏ/vừa/lớn, bát cơm, ổ, đĩa, ly 500 ml, lon 330 ml), alias và bộ biến đổi ("thêm trứng", "không nước béo"). LLM chỉ trả về món, khẩu phần và biến đổi có cấu trúc qua tool schema; code tính dinh dưỡng một cách tất định; người dùng xác nhận; app hiển thị khoảng giá trị thay vì một con số. Vì các benchmark công khai không có dữ liệu Việt Nam, cần tự xây bộ đánh giá 100–200 câu mô tả tiếng Việt cùng vài chục ảnh bữa ăn đã cân.

### 3.6.2 Thuật toán tính và kiểm tra

**(a) Thành phần món theo công thức (ingredient method)**, phương pháp được FAO/INFOODS chấp nhận [171]:

```text
N_serving = sum_i [ w_i * N_i_per100g / 100 * RF_i_n ]
  w_i  = edible weight of ingredient i (g) = raw weight * (1 - refuse%)
  RF   = nutrient retention factor (optional for macros)
W (cooked weight, g) = sum_i w_i * YF   (or weigh the dish)
N_per100g = N_serving / W * 100
```

Đưa nước, nước dùng, dầu và muối vào như nguyên liệu tường minh; với món tăng khối lượng nhiều khi nấu (như cơm), thêm nước như một nguyên liệu. Không dùng phương pháp cộng nguyên liệu sống cho món đã nấu chín.

**(b) Tính lại năng lượng theo Atwater và đánh dấu sai lệch:**

```text
E_calc (kcal) = 4*protein + 4*available_carb + 9*fat + 7*alcohol (+ 2*fibre if carb excludes fibre)
flag the row if |E_reported - E_calc| / E_calc > 0.10; the app always uses E_calc
```

Bước kiểm tra này bắt được giá trị bia 11 kcal/100 g trong bảng 2007 (giá trị đúng khoảng 43 kcal).

**(c) Tổng thành phần chính, chỉ áp dụng cho dòng nguyên liệu:** S = nước + protein + chất béo + carbohydrate khả dụng + chất xơ + cồn + tro, tính trên 100 g. Khoảng tốt nhất là 97–103 g, chấp nhận được là 95–105 g; ngoài khoảng đó thì đánh dấu để xem lại [171][172].

**(d) Sàng lọc chéo nguồn:** với mỗi nguyên liệu Việt khớp được với USDA hoặc MEXT, tính r = giá trị Việt Nam / giá trị tham chiếu. Đánh dấu macro nếu r nằm ngoài 0,67–1,5, và natri hoặc khoáng chất nếu r nằm ngoài 0,33–3. Các ngưỡng này là lựa chọn thiết kế của dự án, chưa được công bố ở đâu. Ví dụ: natri sữa tươi của NIN là 352,5 mg so với 43 mg của USDA, cho r ≈ 8,2, nên bị đánh dấu.

**(e) Natri sang muối:** muối (g) = Na (mg) × 2,5 / 1000; so với ngưỡng dưới 5 g muối/ngày (Na dưới 2.000 mg) của WHO [173].

**(f) Khẩu phần tự nhiên:** grams = base_serving_g(món, đơn vị) × size_multiplier, với cỡ thuộc {S, M, L, XL}. Hệ số lấy từ atlas IFPRI (tỉ số trung vị so với cỡ M) hoặc từ việc tự cân. Bộ biến đổi cộng hoặc trừ nguyên liệu: "thêm trứng" là +1 quả (khoảng 50 g); "không ăn nước" bỏ một phần natri của nước dùng.

**(g) Đường trong đồ uống:** sugar_g = base_sugar_g(đồ uống, cỡ) × mức_đường% / 100 + đường nội tại (sữa, topping). Mốc tham chiếu: một ly trà sữa trân châu khoảng 500 ml ở mức 100% đường chứa 35–60 g đường [132]. Ảnh không thấy được đường hòa tan, nên app bắt buộc hỏi mức đường (0/30/50/70/100%).

**(h) Mâm cơm gia đình:** chưa có phương pháp nào được kiểm chứng để ước lượng phần ăn của một người từ đĩa chung [174]. Dùng heuristic minh bạch: intake = số_bát_cơm × w_bát + Σ_j W_j × f_j, trong đó W_j là khối lượng cả đĩa của món j và f_j mặc định bằng 1/N số người ăn, chỉnh được bằng thanh trượt (ít/vừa/nhiều). Kết quả gắn `confidence='low'`.

**Ví dụ kiểm tra chéo bằng số liệu thật.** Phở NIN SFF-113090 có 503,6 kcal / 832,5 g ≈ 60,5 kcal/100 g, so với 77 kcal/100 g của USDA FNDDS, cho r ≈ 0,79, nằm trong khoảng 0,67–1,5. Natri là 2.657,3 / 832,5 ≈ 319 mg/100 g so với 365 mg/100 g, cho r ≈ 0,87. Hai nguồn nhất quán ở mức chấp nhận được.

### 3.6.3 Kế hoạch seed khoảng 200 món

1. **Chọn món theo tần suất ăn:** khoảng 60 món nước, bún, phở (phở, bún bò Huế, bún chả, bún riêu, hủ tiếu, mì Quảng, cao lầu, bún chả cá Đà Nẵng, bánh canh…); khoảng 40 món cơm và thành phần cơm bình dân; khoảng 25 món bánh, xôi, cháo; khoảng 25 đồ uống (cà phê đen, cà phê sữa, bạc xỉu, trà sữa theo cỡ × mức đường, nước mía, sinh tố, bia lon/chai/hơi); khoảng 20 món chè và ăn vặt; khoảng 30 thực phẩm quen thuộc của người tập (trứng, ức gà, whey, sữa, yến mạch, khoai lang, chuối, đậu phụ).
2. **Mỗi món có ít nhất 2 nguồn:** bản ghi NIN (lấy định lượng nguyên liệu nếu có), khối lượng khẩu phần từ atlas IFPRI, đối chiếu với USDA FNDDS, hoặc tự cân.
3. **Tính bằng phương pháp công thức,** ghi tường minh nước dùng, dầu và đường.
4. **Chấp nhận khi các nguồn lệch nhau không quá ±15% về năng lượng;** nếu lệch hơn, lưu bộ min/điển hình/max kèm ghi chú. Với món Đà Nẵng mà NIN chưa có, tự cân 2–3 suất ở các quán quen.
5. Cho Claude soạn nháp danh sách nguyên liệu từ tài liệu atlas hoặc NIN, nhưng người phải duyệt từng dòng.

**Mô hình dữ liệu đề xuất.** Bốn lớp, mỗi dòng có `source`, `method` (một trong analysed, calculated, user, ai_estimate), `license` và `as_of`:

| Lớp | Nội dung | Nguồn chính |
|---|---|---|
| L0 – nguyên liệu/100 g | Thành phần dinh dưỡng đã chuẩn hóa | NIN online (chỉ dùng riêng, xin phép trước khi mở), USDA (CC0), MEXT (tương thích CC BY 4.0), CIQUAL (Etalab) |
| L1 – món ăn | Công thức, khẩu phần tự nhiên, hệ số cỡ, bộ biến đổi, min/điển hình/max | NIN, IFPRI, tự cân |
| L2 – sản phẩm đóng gói | Bảng con OFF cộng nhãn tự quét | OFF (ODbL), ảnh nhãn |
| L3 – cá nhân | Món, công thức, sản phẩm của riêng người dùng | Người dùng |

Các bước kiểm tra (b)–(d), cùng việc phát hiện thiếu natri ở món có nước chấm và tên trùng hoặc mơ hồ ("trứng gà" so với "quả trứng gà"), nên chạy trong CI mỗi khi dữ liệu seed thay đổi.

## 3.7 Nghĩa vụ giấy phép: dùng cá nhân và thương mại hóa

"Dùng cá nhân" ở đây nghĩa là chỉ mình bạn sử dụng bản triển khai. Khi người khác truy cập được URL hoặc tạo được tài khoản, hãy coi như đã sang cột "mở cho người khác / thương mại". Bảng dưới là phân tích kỹ thuật, không phải tư vấn pháp lý.

| Giấy phép hoặc điều khoản | Áp dụng cho (trong mục này) | Dùng cá nhân | Mở cho người khác / thương mại |
|---|---|---|---|
| AGPL-3.0 | Code wger, Liftosaur, LiftLog, FitTrackee, Endurain, server OFF; SVG cơ của Liftosaur; mã `ultralytics/` nhúng trong FoodDetector | Không phát sinh nghĩa vụ | Nếu chép hoặc sửa code đưa vào app chạy qua mạng, §13 buộc bạn cung cấp toàn bộ mã nguồn bản đã sửa cho người dùng qua mạng. Cách an toàn: chỉ học thiết kế rồi tự viết code. Dùng API hay dump dữ liệu không kích hoạt AGPL của server |
| GPL-3.0 | GymMane (GPL-3.0-only + điều khoản 7(b)), FitMan, công cụ của Open Exercise Art | Không phát sinh nghĩa vụ | GPL thường không bị kích hoạt khi chỉ phục vụ qua mạng, nhưng gửi bundle JavaScript tới trình duyệt là phân phối; chép code thì toàn app phải theo GPL. GymMane thêm điều khoản 7(b): mọi bản phái sinh phải hiện dòng "Based on GymMane by InlitX" ở chỗ hiển thị thông báo pháp lý. GPL khó đi cùng App Store |
| CC BY-SA 3.0/4.0 | Dữ liệu và ảnh wger, Everkinetic, Open Exercise Art, art của GymMane, ảnh OFF | Nên ghi công | Được dùng thương mại; phải ghi tác giả, link giấy phép, ghi chú thay đổi. Bản dịch mô tả hoặc SVG đã sửa (đổi màu, cắt, vẽ lại) phải phát hành theo CC BY-SA. Code của bạn không bị ảnh hưởng, nhưng không được khóa phần phái sinh sau điều khoản độc quyền. Nhãn MIT của bryllim/workout-guide không áp dụng cho art phái sinh từ Everkinetic |
| ODbL 1.0 (+ DbCL) | Open Food Facts, OpenNutrition | Ghi công | Nếu dùng công khai một CSDL phái sinh (ví dụ bảng con Việt Nam đã lọc cộng trường riêng), phải cung cấp CSDL phái sinh đó theo ODbL. Giữ dữ liệu NIN và công thức của bạn ở bảng riêng, không trộn vào bảng phái sinh từ OFF, để share-alike không lan sang. Ghi "Contains data from Open Food Facts, available under the ODbL" |
| CC BY 4.0 và tương thích | Atlas IFPRI, MEXT (Public Data License v1.0), ontology EXMO, spec WPL, dữ liệu Nutrition5k | Ghi công | Được dùng thương mại; ghi công và nêu thay đổi |
| Licence Ouverte (Etalab) | CIQUAL | Ghi nguồn | Được dùng thương mại, kèm ghi nguồn |
| CC0 / Unlicense | USDA FDC, JSON của free-exercise-db, exercicios-bd-ptbr, asset Mesh2Motion | Không có nghĩa vụ | Không có nghĩa vụ (vẫn nên trích dẫn USDA) |
| CC BY-NC-SA 4.0 | NutriBench, dữ liệu 30VNFoods, VietFood67 | Được dùng để đánh giá cá nhân hoặc nghiên cứu | Không dùng thương mại, kể cả làm bộ đánh giá hay dữ liệu huấn luyện phía sau một app thu phí; phái sinh phải giữ NC-SA. Chỉ dùng lại định dạng thì không sao |
| CC BY-NC-ND 4.0 | Bài báo Compendium 2024 | Đọc và trích số liệu | Không sao chép văn bản hay hình; riêng bảng MET trên pacompendium.com được dùng thương mại theo điều kiện riêng |
| MIT / Apache-2.0 | Code GymCoach, workout-tracker (trừ `assets/dist/` và `vendor/`), Flex, các component muscle map, MuscleMap, zxing-wasm, barcode-detector, Quagga2, @zxing/* | Giữ thông báo | Giữ copyright và văn bản giấy phép. Với Apache-2.0: giữ file NOTICE và đánh dấu file đã sửa (gồm NOTICE của ZXing-C++ trong zxing-wasm và NOTICE của body-muscles) |
| Điều khoản độc quyền | ExerciseDB/AscendAPI, MuscleWiki, Gym visual, RepDB, FatSecret, Nutritionix, Edamam | Vẫn phải tuân thủ ToS | Không lưu trữ, không phái sinh theo ToS; trả phí; ghi công bắt buộc; không đưa dữ liệu MuscleWiki vào LLM khi chưa có văn bản cho phép |
| Bảo lưu mọi quyền hoặc không có giấy phép | NIN (món ăn, thành phần thực phẩm), ASEAN FCD (khi dùng thương mại), truongdinh018/exercises-web, VinaFood21, ảnh của free-exercise-db | Tra cứu thủ công cho bản thân: rủi ro thấp; riêng ảnh free-exercise-db thì không dùng | Cần văn bản cho phép; không scrape, không phân phối lại |
| Nhãn hiệu | STARTING STRENGTH, STRONGLIFTS, JIM WENDLER 5/3/1, WPL | Không áp dụng | Không dùng làm tên tính năng hay tên sản phẩm; với WPL chỉ được nói "WPL-compatible" |

## Khuyến nghị

Xếp theo mức độ quan trọng, cao nhất trước.

1. **Tự sở hữu catalogue bài tập trong Postgres (Drizzle) và không bao giờ coi API bên thứ ba là nguồn gốc dữ liệu.** Bảng tối thiểu: `exercise` (slug id, movement_pattern, mechanic, force, level, laterality, equipment[], primary_muscles[], secondary_muscles[], contraindication_tags[], source_refs {fedb_id, wger_uuid}); `exercise_i18n` (locale, name, aliases[], steps[], cues[], mistakes[], text_source, text_license, translator, reviewed_at); `media` (kind, url, license, author, source_url, ai_generated, attribution); `substitution` (from_id, to_id, score, reason_code).
2. **Seed từ JSON của free-exercise-db (876 bài, Unlicense) và bỏ toàn bộ ảnh.** Crosswalk sang wger theo tên và alias để lấy `variation_group`, tên đa ngữ, và chỉ những ảnh/video CC0, CC-BY, CC-BY-SA có ghi tác giả. Sau đó tuyển một bộ lõi 120–200 bài khớp với dụng cụ bạn thật sự có và ẩn phần còn lại.
3. **Để AI chỉ chọn trong tập ID đóng:** tool schema với enum `exercise_id`; kiểm tra phía server (ID, dụng cụ, chống chỉ định, set phân số theo cơ, thời lượng buổi); tối đa 2 lượt sửa; chỉ lưu ID.
4. **Tổ chức dữ liệu thực phẩm thành 4 lớp L0–L3** với `source`, `method`, `license`, `as_of` trên từng dòng. Giá trị của NIN chỉ nằm trong bản dùng riêng cho tới khi NIN cho phép bằng văn bản; nên gửi thư xin phép sớm, nói rõ mục đích cá nhân, phi thương mại và cách ghi công.
5. **Seed khoảng 200 món theo phương pháp công thức** với khẩu phần tự nhiên và bộ min/điển hình/max; tự cân các món Đà Nẵng; chạy bộ kiểm tra theo FAO/INFOODS (Atwater, tổng thành phần chính, tỉ số chéo nguồn) trong CI.
6. **Bản địa hóa bài tập theo quy trình:** glossary khoảng 150 thuật ngữ → Claude dịch theo lô → người duyệt bộ lõi → hiển thị song ngữ. Dịch từ text Unlicense/CC0 để bản tiếng Việt không bị ràng buộc; phần chuyển thể từ wger thì phát hành CC-BY-SA 4.0 kèm ghi công. Không dùng nội dung tiếng Việt của FitMan (GPL) hay exercises-web (không có giấy phép).
7. **Tìm kiếm không dấu bằng chính Postgres:** `unaccent` bọc trong hàm IMMUTABLE cộng chỉ mục GIN `pg_trgm` trên tên tiếng Việt, alias và tên tiếng Anh.
8. **Media cho v1:** line art CC (Everkinetic, wger, Open Exercise Art), clip tự quay 5–10 giây cho bài chính, và YouTube nocookie cho video dài; bộ phân giải media theo giấy phép có block-list; màn hình "Nguồn & giấy phép" sinh tự động.
9. **Quét mã vạch:** ponyfill barcode-detector cộng zxing-wasm tự host (EAN-13, EAN-8, UPC-A) → bảng OFF cục bộ → API live → ảnh nhãn → người dùng xác nhận. Không mua SDK.
10. **Chọn muscle map theo nền tảng:** PWA dùng react-muscle-highlighter (MIT) hoặc body-muscles (Apache-2.0, hơn 70 vùng); native dùng MuscleMap (MIT). Giữ bảng ánh xạ cơ sang slug, nhãn tiếng Việt, và tô màu theo set phân số.
11. **Engine chương trình là dữ liệu:** config theo iteration kiểu wger cộng các hàm lp/dp/sum kiểu Liftosaur, tính bằng kg và làm tròn theo bộ đĩa. Khoảng 5 template có tên chung (toàn thân 3 buổi tăng tạ tuyến tính, upper/lower 4 buổi, PPL, phân tầng T1/T2/T3, sóng training max 3 tuần) với mô tả tiếng Việt tự viết và trang ghi công; tránh các tên là nhãn hiệu.
12. **Nội dung trả phí chỉ là lớp live tùy chọn.** Nếu cần video, dùng MuscleWiki GROWTH ($39,99/tháng) gọi trực tiếp, có câu công bố bắt buộc, cache metadata tối đa 30 ngày, không lưu media; hỏi MuscleWiki bằng văn bản trước khi gửi dữ liệu của họ vào LLM. Bỏ hẳn ExerciseDB.
13. **Chỉ dùng lại code MIT/Apache** (GymCoach, phần Go nhập FIT/GPX của workout-tracker, Flex, body-muscles, react-muscle-highlighter, Mesh2Motion). Các dự án AGPL/GPL chỉ đọc để học thiết kế, trừ khi app của bạn cũng mở nguồn theo giấy phép đó.

## Câu hỏi mở cho chủ dự án

1. App sẽ chỉ dùng cho riêng bạn, hay có thể mở cho người khác hoặc kiếm tiền sau này? Câu trả lời quyết định nghĩa vụ AGPL/GPL/ShareAlike/ODbL, việc có cần xin phép NIN, có đáng trả phí media (MuscleWiki, Gym visual) hay không, và mức thận trọng về nhãn hiệu.
2. Bạn tập ở đâu và với dụng cụ gì tại Đà Nẵng (phòng gym có tạ đòn và máy, tạ đơn hoặc dây kháng lực ở nhà, chỉ trọng lượng cơ thể, chạy ngoài trời)? Bạn có thể liệt kê 15–30 bài đang tập thật để tuyển bộ lõi v1 không?
3. Về tên bài: để tên tiếng Việt đứng trước ("Đẩy ngực với tạ đòn"), hay để thuật ngữ gym tiếng Anh ("Bench Press", như phần lớn phòng gym ở Việt Nam đang dùng) đứng trước và tiếng Việt làm phụ đề?
4. Bạn có sẵn sàng tự quay (hoặc nhờ bạn tập quay) các clip mẫu ngắn cho bài chính không? Đó là nguồn media sạch giấy phép nhất và có thể dùng cho pipeline 3D sau này.
5. Ngân sách cho media là bao nhiêu: chỉ line art CC miễn phí, thuê bao (MuscleWiki $10–$99,99/tháng), hay mua một lần (giấy phép Gym visual theo từng mục, Vital Animations $49–$299)?
6. Bạn nghiêng về PWA thuần (muscle map React, không đọc HealthKit trực tiếp), PWA bọc trong vỏ native mỏng (kiểu Liftosaur), hay native/Flutter? Lựa chọn này quyết định component muscle map, cách quét mã vạch và cách lấy dữ liệu nhịp tim, quãng đường.
7. Bạn có chấn thương hay bệnh lý nào (vai, gối, thắt lưng, huyết áp) cần mã hóa thành tag chống chỉ định ngay từ đầu không?
8. 20–30 món ăn và đồ uống bạn dùng thường xuyên nhất ở Đà Nẵng là gì (ví dụ mì Quảng, bún chả cá, bánh xèo, cơm gà, cà phê sữa đá, trà sữa, bia)? Đây là nhóm cần seed trước, bằng khẩu phần tự cân.
9. Bạn có sẵn lòng cân các bữa thường ăn bằng cân nhà bếp trong 1–2 tuần (cân giá khoảng 100–200 nghìn đồng) để hiệu chỉnh khẩu phần và tạo bộ đánh giá cá nhân không?
10. Bạn ăn mâm cơm gia đình (món chung) thường xuyên đến mức nào so với suất ăn riêng (quán, cơm văn phòng)?
11. Bạn có đồng ý gửi ảnh bữa ăn tới Anthropic API (vấn đề quyền riêng tư) không, và ngân sách LLM hằng tháng chấp nhận được là bao nhiêu (ví dụ không quá US$5)?
12. Bạn có muốn gửi thư xin phép NIN (ninvietnam@viendinhduong.vn) ngay từ giai đoạn MVP để dùng dữ liệu món ăn có ghi nguồn không?
13. Bạn có muốn đóng góp ngược bản dịch bài tập tiếng Việt cho wger theo CC-BY-SA không? Việc này cần wger thêm ngôn ngữ nội dung `vi`.

## Tài liệu tham khảo

1. wger REST API – `exerciseinfo` (truy cập 2026-10-27). https://wger.de/api/v2/exerciseinfo/?format=json&limit=1000
2. wger REST API – `license`. https://wger.de/api/v2/license/?format=json
3. wger REST API – `exerciseimage`. https://wger.de/api/v2/exerciseimage/?format=json&limit=500
4. wger REST API – `video`. https://wger.de/api/v2/video/?format=json&limit=200
5. wger REST API – `muscle`. https://wger.de/api/v2/muscle/?format=json
6. wger REST API – `language`. https://wger.de/api/v2/language/?format=json&limit=100
7. wger documentation – REST API. https://wger.readthedocs.io/en/latest/api/api.html
8. wger documentation – Administration commands. https://wger.readthedocs.io/en/latest/administration/commands.html
9. wger-project/wger. https://github.com/wger-project/wger
10. yuhonas/free-exercise-db – `dist/exercises.json`. https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json
11. yuhonas/free-exercise-db – lịch sử commit. https://github.com/yuhonas/free-exercise-db/commits/main
12. wrkout/exercises.json – CONTRIBUTING.md. https://github.com/wrkout/exercises.json/blob/master/CONTRIBUTING.md
13. wrkout/exercises.json. https://github.com/wrkout/exercises.json
14. yuhonas/free-exercise-db – issue #2. https://github.com/yuhonas/free-exercise-db/issues/2
15. wrkout/exercises.json – issue #305. https://github.com/wrkout/exercises.json/issues/305
16. yuhonas/free-exercise-db – issue #13. https://github.com/yuhonas/free-exercise-db/issues/13
17. gymcoach-app/gymcoach – `data/exercise-media.json`. https://github.com/gymcoach-app/gymcoach/blob/main/data/exercise-media.json
18. ExerciseDB API Terms of Use (Notion). https://exercisedb.notion.site/ExerciseDB-API-Terms-of-Use-226983b728ca8090bf7be79564e4b356
19. AscendAPI – Caching guide. https://docs.ascendapi.com/guides/caching.md
20. AscendAPI – ExerciseDB V1 overview. https://docs.ascendapi.com/products/edb-v1/overview.md
21. AscendAPI – ExerciseDB V2 overview. https://docs.ascendapi.com/products/edb-v2/overview.md
22. AscendAPI – Rate limiting. https://docs.ascendapi.com/guides/ratelimiting.md
23. AscendAPI – Translations. https://docs.ascendapi.com/guides/translations.md
24. ExerciseDB/exercisedb-api. https://github.com/ExerciseDB/exercisedb-api
25. MuscleWiki API – trang sản phẩm và bảng giá. https://api.musclewiki.com/
26. MuscleWiki API Terms. https://api.musclewiki.com/api-terms
27. workout-lol/workout-lol – `ReleaseNotes.js`. https://github.com/workout-lol/workout-lol/blob/main/components/Header/ReleaseNotes.js
28. workout-lol/workout-lol – issue #64. https://github.com/workout-lol/workout-lol/issues/64
29. hasaneyldrm/exercises-dataset. https://github.com/hasaneyldrm/exercises-dataset
30. hasaneyldrm/exercises-dataset – NOTICE.md. https://github.com/hasaneyldrm/exercises-dataset/blob/main/NOTICE.md
31. Gym visual – Terms and conditions of use. https://gymvisual.com/content/3-terms-and-conditions-of-use
32. bootstrapping-lab/exercisedb-api. https://github.com/bootstrapping-lab/exercisedb-api
33. RepDB/exercise-dataset – LICENSE-DATA.md. https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md
34. AlexMollard/Open-Exercise-Art. https://github.com/AlexMollard/Open-Exercise-Art
35. exercemus/exercises. https://github.com/exercemus/exercises
36. gymcoach-app/gymcoach – `lib/programs/templates.ts`. https://github.com/gymcoach-app/gymcoach/blob/main/lib/programs/templates.ts
37. GZCL – gainzfever.com (Cody LeFever). https://www.gainzfever.com/
38. exercisedb-pro/exercisedb-dataset. https://github.com/exercisedb-pro/exercisedb-dataset
39. everkinetic/data. https://github.com/everkinetic/data
40. Wikimedia Commons – File:Bicep-curl-2.png (Everkinetic). https://commons.wikimedia.org/wiki/File:Bicep-curl-2.png
41. vn886252/FitMan – `lib/l10n/catalog_vi.dart`. https://github.com/vn886252/FitMan/blob/HEAD/lib/l10n/catalog_vi.dart
42. InlitX/GymMane. https://github.com/InlitX/GymMane
43. hasaneyldrm/exercises-dataset – PR #53. https://github.com/hasaneyldrm/exercises-dataset/pull/53
44. hasaneyldrm/exercises-dataset – PR #72. https://github.com/hasaneyldrm/exercises-dataset/pull/72
45. truongdinh018/exercises-web. https://github.com/truongdinh018/exercises-web
46. gugeldev/exercicios-bd-ptbr. https://github.com/gugeldev/exercicios-bd-ptbr
47. Claude API – Pricing. https://platform.claude.com/docs/en/about-claude/pricing.md
48. YouTube Terms of Service. https://www.youtube.com/static?template=terms
49. YouTube Help – privacy-enhanced mode khi nhúng video. https://support.google.com/youtube/answer/171780
50. Mesh2Motion/mesh2motion-app. https://github.com/Mesh2Motion/mesh2motion-app
51. Mesh2Motion/mesh2motion-assets. https://github.com/Mesh2Motion/mesh2motion-assets
52. CMU Graphics Lab Motion Capture Database – FAQ. http://mocap.cs.cmu.edu/faqs.php
53. Adobe – Mixamo FAQ. https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html
54. AssiamahS/opengym3d. https://github.com/AssiamahS/opengym3d
55. US Copyright Office – báo cáo Copyright and Artificial Intelligence, Phần 2 (2025-01-29). https://www.copyright.gov/newsnet/2025/1060.html
56. Currier BS, D'Souza AC, Fiatarone Singh MA, et al., Phillips SM. ACSM Position Stand. Resistance Training Prescription for Muscle Function, Hypertrophy, and Physical Performance in Healthy Adults: An Overview of Reviews. Med Sci Sports Exerc 2026;58(4):851–872. https://doi.org/10.1249/MSS.0000000000003897
57. Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC. The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains. Sports Med 2026;56(2):481–505. https://doi.org/10.1007/s40279-025-02344-w
58. Schoenfeld BJ, Ogborn D, Krieger JW. Dose-response relationship between weekly resistance training volume and increases in muscle mass: A systematic review and meta-analysis. J Sports Sci 2017;35(11):1073–1082. https://doi.org/10.1080/02640414.2016.1210197
59. Kassiano W, Nunes JP, Costa B, Ribeiro AS, Schoenfeld BJ, Cyrino ES. Does Varying Resistance Exercises Promote Superior Muscle Hypertrophy and Strength Gains? A Systematic Review. J Strength Cond Res 2022;36(6):1753–1762. https://doi.org/10.1519/JSC.0000000000004258
60. Kassiano W, Costa B, Kunevaliki G, et al., Cyrino ES. Muscle Hypertrophy and Strength Adaptations to Systematically Varying Resistance Exercises. Res Q Exerc Sport 2025;96(2):371–381. https://doi.org/10.1080/02701367.2024.2409961
61. astashov/liftosaur. https://github.com/astashov/liftosaur
62. gymbile/wpl (Wellness Plan Language). https://github.com/gymbile/wpl
63. Exercise-Medicine-Ontology/EXMO. https://github.com/Exercise-Medicine-Ontology/EXMO
64. EMBL-EBI Ontology Lookup Service – EXMO. https://www.ebi.ac.uk/ols4/api/ontologies/exmo
65. Kim H, Mentzer J, Taira R. Developing a Physical Activity Ontology to Support the Interoperability of Physical Activity Data. J Med Internet Res 2019;21(4):e12776. https://doi.org/10.2196/12776
66. Braun M, Carlier S, De Paepe A, De Backere F, De Turck F, Crombez G. Development and evaluation of the COntextualised and Personalised Physical activity and Exercise Recommendations (COPPER) Ontology. Int J Behav Nutr Phys Act 2025;22:52. https://doi.org/10.1186/s12966-025-01744-5
67. Herrmann SD, Willis EA, Ainsworth BE, et al., Jacobs DR. 2024 Adult Compendium of Physical Activities: A third update of the energy costs of human activities. J Sport Health Sci 2024;13(1):6–12. https://doi.org/10.1016/j.jshs.2023.10.010
68. PostgreSQL – `contrib/unaccent/unaccent.rules`. https://github.com/postgres/postgres/blob/master/contrib/unaccent/unaccent.rules
69. PostgreSQL Documentation – unaccent. https://www.postgresql.org/docs/current/unaccent.html
70. PostgreSQL Documentation – pg_trgm. https://www.postgresql.org/docs/current/pgtrgm.html
71. npm registry – react-body-highlighter. https://registry.npmjs.org/react-body-highlighter
72. HichamELBSI/react-native-body-highlighter. https://github.com/HichamELBSI/react-native-body-highlighter
73. soroojshehryar/react-muscle-highlighter. https://github.com/soroojshehryar/react-muscle-highlighter
74. vulovix/body-muscles. https://github.com/vulovix/body-muscles
75. melihcolpan/MuscleMap. https://github.com/melihcolpan/MuscleMap
76. Wikimedia Commons – File:Muscles anterior labeled.png (Mikael Häggström). https://commons.wikimedia.org/wiki/File:Muscles_anterior_labeled.png
77. LiamMorrow/LiftLog. https://github.com/LiamMorrow/LiftLog
78. brandonp2412/Flex. https://github.com/brandonp2412/Flex
79. workout-lol/workout-lol. https://github.com/workout-lol/workout-lol
80. jovandeginste/workout-tracker. https://github.com/jovandeginste/workout-tracker
81. FitTrackee (Codeberg). https://codeberg.org/FitTrackee/FitTrackee
82. endurain-project/endurain. https://github.com/endurain-project/endurain
83. OpenTracks (Codeberg). https://codeberg.org/OpenTracksApp/OpenTracks
84. gymcoach-app/gymcoach. https://github.com/gymcoach-app/gymcoach
85. watt-mind/coach (Coach Watts). https://github.com/watt-mind/coach
86. liuchuan01/Fitness-OS (AI Fitness OS). https://github.com/liuchuan01/Fitness-OS
87. Liftosaur docs – Health sync. https://github.com/astashov/liftosaur/blob/master/docs/features/health-sync.md
88. LiftLog – `AnthropicChatPlannerV2.cs`. https://github.com/LiamMorrow/LiftLog/blob/main/backend/LiftLog.Api/Service/AnthropicChatPlannerV2.cs
89. LiftLog – `docs/schemas/ai-plan/AiPlan.json`. https://github.com/LiamMorrow/LiftLog/blob/main/docs/schemas/ai-plan/AiPlan.json
90. LiftLog – `docs/SelfHosting.md`. https://github.com/LiamMorrow/LiftLog/blob/main/docs/SelfHosting.md
91. LiftLog – `AiWorkoutPlan.json` (schema của planner cũ). https://github.com/LiamMorrow/LiftLog/blob/main/backend/LiftLog.Api/AiWorkoutPlan.json
92. Liftosaur docs – ChatGPT, Claude and AI. https://github.com/astashov/liftosaur/blob/master/docs/features/chatgpt-claude-and-ai.md
93. gymbile/wpl-eval. https://github.com/gymbile/wpl-eval
94. wger documentation – Routines. https://wger.readthedocs.io/en/latest/api/routines.html
95. Liftosaur docs – Progressions. https://github.com/astashov/liftosaur/blob/master/docs/features/progressions.md
96. Liftosaur – chương trình dựng sẵn GZCLP. https://github.com/astashov/liftosaur/blob/master/programs/builtin/gzclp.md
97. 17 U.S. Code §102 (Cornell LII). https://www.law.cornell.edu/uscode/text/17/102
98. US Copyright Office – Compendium of U.S. Copyright Office Practices (3rd ed.), Chapter 800. https://www.copyright.gov/comp3/chap800/ch800-performing-arts.pdf
99. Bikram's Yoga College of India v. Evolation Yoga, 803 F.3d 1032 (9th Cir. 2015). https://cdn.ca9.uscourts.gov/datastore/opinions/2015/10/08/13-55763.pdf
100. WTO – Hiệp định TRIPS, Phần II (Điều 9). https://www.wto.org/english/docs_e/legal_e/27-trips_04_e.htm
101. WIPO Lex – Luật Sở hữu trí tuệ Việt Nam số 50/2005/QH11. https://www.wipo.int/wipolex/en/text/449011
102. USPTO Trademark Search (tra cứu ngày 2026-10-27). https://tmsearch.uspto.gov/
103. StrongLifts 5×5. https://stronglifts.com/stronglifts-5x5/
104. Viện Dinh dưỡng Quốc gia – Tra cứu giá trị dinh dưỡng của món ăn. https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an
105. Viện Dinh dưỡng Quốc gia – endpoint JSON nội bộ `getPageFoodData`. https://viendinhduong.vn/api/fe/tool/getPageFoodData?page=1&pageSize=15
106. Viện Dinh dưỡng Quốc gia – ảnh định lượng SFF-113090 (Phở bò tái chín). https://viendinhduong.vn/storage/app/uploads/public/2025/03/26/40-1742980475.PNG
107. Viện Dinh dưỡng Quốc gia – ảnh định lượng HAN-113016 (Bún chả). https://viendinhduong.vn/storage/app/uploads/public/2025/07/17/screenshot_11.png
108. Viện Dinh dưỡng Quốc gia – trang chủ (chân trang bản quyền). https://viendinhduong.vn/
109. Viện Dinh dưỡng Quốc gia – Tra cứu giá trị dinh dưỡng thực phẩm. https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-thuc-pham
110. Bảng thành phần thực phẩm Việt Nam 2007 (PDF lưu trên site FAO). https://www.fao.org/fileadmin/templates/food_composition/documents/pdf/VTN_FCT_2007.pdf
111. USDA FoodData Central – API Guide. https://fdc.nal.usda.gov/api-guide/
112. FAO INFOODS – Tables and databases: Asia. https://www.fao.org/infoods/infoods/tables-and-databases/asia/en/
113. Nguyen PH, et al. A photographic food atlas with portion sizes of commonly consumed foods in Thai Nguyen, Viet Nam. IFPRI, 2021. https://doi.org/10.2499/p15738coll2.134869
114. CGSpace – bản ghi atlas IFPRI Thái Nguyên. https://cgspace.cgiar.org/items/a3246fc5-fc1d-4e0f-88e9-aab721d74505
115. USDA FoodData Central – Download Datasets. https://fdc.nal.usda.gov/download-datasets/
116. MEXT – Standard Tables of Food Composition in Japan. https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html
117. MEXT – điều khoản sử dụng nội dung website. https://www.mext.go.jp/b_menu/1351168.htm
118. data.gouv.fr – Table de composition nutritionnelle des aliments Ciqual 2020. https://www.data.gouv.fr/datasets/table-de-composition-nutritionnelle-des-aliments-ciqual-2020
119. INMU – ASEAN Food Composition Database, Terms of use. https://inmu.mahidol.ac.th/aseanfoods/terms_of_use.php
120. OpenNutrition – Download. https://www.opennutrition.app/download
121. OpenNutrition – About. https://www.opennutrition.app/about
122. Tufts INDDEX Project – Global Food Matters Database. https://sites.tufts.edu/inddex/global-food-matters-database/
123. Coates J, et al. Accuracy and cost-effectiveness of the INDDEX24 Dietary Assessment Platform in Viet Nam. Br J Nutr 2023;129(10):1751–1764. https://doi.org/10.1017/s0007114522001507
124. Open Food Facts – Terms of use. https://world.openfoodfacts.org/terms-of-use
125. Open Food Facts – API documentation. https://openfoodfacts.github.io/openfoodfacts-server/api/
126. Open Food Facts – Data (dump). https://world.openfoodfacts.org/data
127. openfoodfacts/openfoodfacts-server. https://github.com/openfoodfacts/openfoodfacts-server
128. Open Food Facts API v2 – tìm theo tag Vietnam. https://world.openfoodfacts.org/api/v2/search?countries_tags_en=vietnam&page_size=1&fields=code
129. Open Food Facts Search-a-licious – mã vạch đầu 893. https://search.openfoodfacts.org/search?q=code:893*&page_size=1
130. GS1 – GS1 Company Prefix. https://www.gs1.org/standards/id-keys/company-prefix
131. NIFC – bài về quy định ghi thành phần dinh dưỡng trên nhãn thực phẩm (Thông tư 29/2023/TT-BYT). https://nifc.gov.vn/tin-tong-hop/quy-dinh-moi-ve-ghi-thanh-phan-dinh-duong-tren-nhan-thuc-pham-post2073.html
132. Viện Dinh dưỡng Quốc gia – bài viết về tình trạng quá tải đường và muối trong khẩu phần đô thị (23/10/2026). https://viendinhduong.vn/vi/article/tin-tuc/sang-pho-trua-com-rang-chieu-tra-sua-khien-co-the-qua-tai-duong-muoi-6adacce2781b1fb85d062af3
133. J Imaging 2025;11(8):271 – trích xuất thông tin nhãn dinh dưỡng bằng LLM (294 nhãn tiếng Ả Rập và tiếng Anh). https://doi.org/10.3390/jimaging11080271
134. FatSecret Platform – API editions. https://platform.fatsecret.com/api-editions
135. FatSecret Platform – Localization guide. https://platform.fatsecret.com/docs/guides/localization
136. Nutritionix API. https://www.nutritionix.com/api
137. Edamam – Nutrition Analysis API. https://developer.edamam.com/edamam-nutrition-api
138. VinaFood21 (RIVF 2021). https://doi.org/10.1109/rivf51545.2021.9642151
139. ds4v/30VNFoods. https://github.com/ds4v/30VNFoods
140. nvhnam/FoodDetector (VietFood67). https://github.com/nvhnam/FoodDetector
141. Kaggle – VietFood68 dataset. https://www.kaggle.com/datasets/thomasnguyen6868/vietfood68
142. WebKit – `UnifiedWebPreferences.yaml`. https://raw.githubusercontent.com/WebKit/WebKit/main/Source/WTF/Scripts/Preferences/UnifiedWebPreferences.yaml
143. MDN browser-compat-data – `api/BarcodeDetector.json`. https://github.com/mdn/browser-compat-data/blob/main/api/BarcodeDetector.json
144. Apple – Safari 27 Release Notes. https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes
145. Apple – Safari 27.2 Release Notes (beta). https://developer.apple.com/documentation/safari-release-notes/safari-27_2-release-notes
146. WebKit – `PlatformEnableCocoa.h`. https://raw.githubusercontent.com/WebKit/WebKit/main/Source/WTF/wtf/PlatformEnableCocoa.h
147. MDN browser-compat-data – `api/XRSystem.json`. https://github.com/mdn/browser-compat-data/blob/main/api/XRSystem.json
148. Cal AI – trang sản phẩm. https://www.calai.app/
149. Sec-ant/zxing-wasm. https://github.com/Sec-ant/zxing-wasm
150. Sec-ant/barcode-detector. https://github.com/Sec-ant/barcode-detector
151. zxing-js/library. https://github.com/zxing-js/library
152. mebjas/html5-qrcode. https://github.com/mebjas/html5-qrcode
153. ericblade/quagga2. https://github.com/ericblade/quagga2
154. STRICH – trang sản phẩm và bảng giá. https://strich.io/
155. Scandit – Pricing. https://www.scandit.com/pricing/
156. Dynamsoft Barcode Reader – Pricing. https://www.dynamsoft.com/barcode-reader/pricing/
157. Fridolfsson J, Sjöberg E, Thiwång M, Pettersson S. Performance Evaluation of 3 Large Language Models for Nutritional Content Estimation from Food Images. Curr Dev Nutr 2025;9(10):107556. https://doi.org/10.1016/j.cdnut.2025.107556
158. O'Hara C, Kent G, Flynn AC, Gibney ER, Timon C. An Evaluation of ChatGPT for Nutrient Content Estimation from Meal Photographs. Nutrients 2025;17(4):607. https://doi.org/10.3390/nu17040607
159. Gravellier L, et al. Image-Based Dietary Assessment Using Multimodal LLMs: Performance, Limitations, and Clinical Applicability in Diabetes (SeeFood). medRxiv, 2026-10-24 (preprint). https://doi.org/10.64898/2026.10.21.26365949
160. Vedovelli L, et al. Model architecture dominates nutritional estimation accuracy in vision-language systems. Sci Rep 2026;16:29227. https://doi.org/10.1038/s41598-026-58755-w
161. Sterling S, et al. Vision-Language Models for Image-Based Dietary Assessment: A Benchmark of Accuracy, Cost, and Prompt Strategies Across Ten Models. bioRxiv, 2026-07-29 (preprint). https://doi.org/10.64898/2026.07.26.740845
162. Chen YJ, et al. Customized multimodal Diabot-GPT-4o enhances accuracy of image-based dietary assessments in dietetic trainees in Taiwan: validation against weighed food records. Am J Clin Nutr 2025;122(6):1836–1849. https://doi.org/10.1016/j.ajcnut.2025.10.013
163. Shonkoff E, et al. AI-based digital image dietary assessment methods compared to humans and ground truth: a systematic review. Ann Med 2023;55(2):2273497. https://doi.org/10.1080/07853890.2023.2273497
164. Hua A, Dhaliwal MP, Pullela L, Burke R, Qin Y. NutriBench: A Dataset for Evaluating Large Language Models on Nutrition Estimation from Meal Descriptions. ICLR 2025 (arXiv 2407.12843 v6). https://arxiv.org/abs/2407.12843
165. NutriBench dataset (Hugging Face). https://huggingface.co/datasets/dongx1997/NutriBench
166. Gouda H, et al. FoodScribe: an open-source semantic framework for nutrient estimation from free-text dietary records. medRxiv, 2026-07-17 (preprint). https://doi.org/10.64898/2026.07.15.26358181
167. Cao Y, et al. Text-based nutrient estimation by large language models: a comparative evaluation against the Chinese Food Composition Table. Front Nutr 2026;13:1952757. https://doi.org/10.3389/fnut.2026.1952757
168. Yan R, et al. DietAI24 as a framework for comprehensive nutrition estimation using multimodal large language models. Commun Med 2025;5:458. https://doi.org/10.1038/s43856-025-01159-0
169. Nurdin N, Murgia C, Larsen R. Are diet apps accurate enough for type 1 diabetes? Assessing the accuracy of commercial nutrition apps for carbohydrate estimation. Proc Nutr Soc 2026;85(OCE2):E121 (tóm tắt hội nghị). https://doi.org/10.1017/S0029665126103619
170. Joubert M, et al. Comparative accuracy of smartphone apps and a generative AI tool for carbohydrate counting: An independent bicentric study. Diabetes Obes Metab 2026;28(3):2105–2112. https://doi.org/10.1111/dom.70396
171. FAO/INFOODS – Guidelines for Checking Food Composition Data prior to the Publication of a User Table/Database (2012). https://www.fao.org/docrep/017/ap810e/ap810e.pdf
172. FAO/INFOODS – Standards and guidelines. https://www.fao.org/infoods/infoods/standards-guidelines/en/
173. WHO – Sodium reduction (fact sheet). https://www.who.int/news-room/fact-sheets/detail/sodium-reduction
174. Burrows TL, Collins CE, Adam MTP, Duncanson K, Rollo ME. Dietary Assessment of Shared Plate Eating: A Missing Link. Nutrients 2019;11(4):789. https://doi.org/10.3390/nu11040789
