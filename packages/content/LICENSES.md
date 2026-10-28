# Nguồn dữ liệu và giấy phép

## free-exercise-db

- Nguồn: https://github.com/yuhonas/free-exercise-db, file `dist/exercises.json`
- Commit ghim: `f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5` (2026-09-27)
- Giấy phép phần JSON: The Unlicense (tương đương public domain, không bắt buộc ghi công).
- Phần đã dùng: chỉ `id` (để tra) và `name` (thành trường `nameEn`), lấy qua `scripts/import-free-exercise-db.ts`. Upstream chỉ là danh sách ứng viên.
- Phần KHÔNG dùng:
  - Ảnh (`images`): không rõ chủ sở hữu (issue #2, #13 của free-exercise-db; README của wrkout/exercises.json nói ảnh cào từ web). Không tải, không phân phối.
  - `instructions`: nguồn gốc văn bản chưa được ghi rõ, nên không dịch và không chép.
  - `primaryMuscles`, `secondaryMuscles`, `equipment`, `force`, `level`, `mechanic`, `category`: không map. Cơ, dụng cụ và thông số tập được ghi tay theo từng id.

Một số bài không có trong free-exercise-db (ví dụ `pogo-hops`, `bulgarian-split-squat`, `cable-lateral-raise`). Các bài này tự viết cả `nameEn`.

## Nội dung tự viết

Tên tiếng Việt (`nameVi`), gợi ý kỹ thuật (`cuesVi`), nhóm cơ, dụng cụ, kiểu chuyển động, loại rủi ro, dải số lần, bước tạ, `defaultRank` và mọi bài plyometrics do dự án tự viết, không dịch từ wger hay nguồn có share-alike. Mọi bài đang để `reviewed: false` cho tới khi có người duyệt.
