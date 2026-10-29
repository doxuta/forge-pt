# Nguồn dữ liệu và giấy phép

## free-exercise-db

- Nguồn: https://github.com/yuhonas/free-exercise-db, file `dist/exercises.json`
- Commit ghim: `f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5` (2026-09-27)
- Giấy phép phần JSON: The Unlicense (tương đương public domain, không bắt buộc ghi công).
- Phần đã dùng: `id` (để tra, lưu thành `upstreamId` nếu bài có trong upstream) và `name` (thành trường `nameEn`), lấy qua `scripts/import-free-exercise-db.ts`. Upstream chỉ là danh sách ứng viên.
- Ảnh (`images`): nay có dùng, theo quyết định của chủ dự án (ledger M1) cho mục đích cá nhân. Chủ sở hữu ảnh vẫn không rõ (issue #2, #13 của free-exercise-db; README của wrkout/exercises.json nói ảnh cào từ web). Ảnh không được chép vào repo và không phân phối lại: app chỉ dẫn link jsDelivr ghim commit (`https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5/exercises/<UpstreamId>/0.jpg` và `1.jpg`, qua `src/images.ts`) và trình duyệt của người dùng tự tải và cache. Cần xem lại quyết định này trước khi mở app cho người quen (Phần 5).
- Phần KHÔNG dùng:
  - `instructions`: nguồn gốc văn bản chưa được ghi rõ, nên không dịch và không chép.
  - `primaryMuscles`, `secondaryMuscles`, `equipment`, `force`, `level`, `mechanic`, `category`: không map. Cơ, dụng cụ và thông số tập được ghi tay theo từng id.

Một số bài không có trong free-exercise-db (ví dụ `pogo-hops`, `bulgarian-split-squat`, `cable-lateral-raise`). Các bài này tự viết cả `nameEn`.

## Video mẫu YouTube

- Chỉ lưu link: với mỗi bài, `src/videos.json` giữ mã video YouTube (`youtubeId`), tiêu đề, tên kênh và ngôn ngữ để hiển thị. Không nhúng, không tải, không lưu bản sao video hay ảnh thu nhỏ.
- App mở video bằng liên kết ra ngoài (`target="_blank"`, `rel="noopener noreferrer"`); nội dung và quyền thuộc về chủ kênh.
- Mã video đã được kiểm qua YouTube oEmbed khi chọn. Video có thể bị gỡ về sau; bài nào không có mã thì dùng link tìm kiếm YouTube theo tên tiếng Anh + " form".

## Nội dung tự viết

Tên tiếng Việt (`nameVi`), gợi ý kỹ thuật (`cuesVi`), nhóm cơ, dụng cụ, kiểu chuyển động, loại rủi ro, dải số lần, bước tạ, `defaultRank` và mọi bài plyometrics do dự án tự viết, không dịch từ wger hay nguồn có share-alike. Mọi bài đang để `reviewed: false` cho tới khi có người duyệt.

## Kho món (`src/foods.json`)

- Mọi con số (gram, kcal, đạm, béo, tinh bột, cồn, hệ số cỡ S/M/L) là ước tính do Claude tự soạn từ khẩu phần thường gặp (bánh phở, bún, cơm, thịt, nước dùng, nước chấm), rồi tính kcal theo hệ số Atwater (4/4/9, cồn 7). Không chép từ bảng nào.
- Món chưa đối chiếu với nguồn mở có ghi gram thì `source` đúng bằng `"Ước tính (Claude), chưa kiểm chứng"` và `verified: false`. Hiện mọi món đều như vậy.
- Chỉ đặt `verified: true` khi người xây đã thật sự mở một nguồn mở có ghi gram (ví dụ USDA FoodData Central, CC0, hoặc một công thức có gram) và ghi URL vào `source`. Không bao giờ bịa trích dẫn.
- Không đưa số liệu của Viện Dinh dưỡng vào repo (giấy phép không cho phân phối lại).
- Tên món và từ đồng nghĩa (`aliases`) do dự án tự viết. Một vài alias là tên gọi thường ngày của đồ uống đóng lon (ví dụ "coca"), chỉ để tìm món, không phải số liệu của nhãn hàng.
