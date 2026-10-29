# Forge — Lộ trình tổng

**Spec:** `docs/superpowers/specs/2026-10-28-forge-design.md`
**Nghiên cứu:** `docs/research/` (bắt đầu từ `00-tong-quan.md`)

Forge được làm thành 6 phần. Phần nào xong cũng là phần mềm chạy được và dùng ngay được. Mỗi phần có một plan chi tiết riêng. Plan của phần sau chỉ viết khi bắt đầu phần đó, để dùng được những gì học từ phần trước.

| Phần | Kết quả dùng được | Plan chi tiết |
|---|---|---|
| 0 — Nền móng | Mở `https://forge.tail165c5b.ts.net` trên iPhone, đăng nhập bằng passkey, cài ra màn hình chính, chạy offline phần khung | `2026-10-28-forge-part0-foundation.md` |
| 1 — PT cốt lõi | Onboarding, giáo án 4–5 buổi/tuần, "Buổi tiếp theo", màn tập offline có tự chỉnh tạ, đổi bài, báo đau, ghi thể thao, "Vì sao?" | `2026-10-28-forge-part1-core-pt.md` |
| 2 — Mục tiêu và tiến độ | Chỉ tiêu calo/đạm mỗi ngày, cân buổi sáng, check-in tuần tự chỉnh calo theo xu hướng cân, nhật ký vòng eo, màn Tuần này, màn Tiến độ, RIR bắt buộc cho bài có tạ | `2026-10-28-forge-part2-targets-progress.md` |
| 3 — Hồi phục và bối cảnh | **Đã bỏ (2026-10-29)**. Trước đó: check-in sáng, sRPE, đèn hồi phục, rượu bia, thời tiết/WBGT/AQI, kế hoạch ngoài trời, Phím tắt iOS gửi dữ liệu Health, bước chân | — |
| 4 — Tự điều chỉnh và thói quen | Nhận xét AI cho check-in tuần, thư viện 102 thẻ và màn thư viện, ba thông báo đẩy, kế hoạch "nếu… thì…", "không bỏ 2 lần liền" | `2026-10-29-forge-part4-habits.md` |
| 5 — Mở cho người quen | **Đã bỏ (2026-10-29)**. Trước đó: lời mời, đồng ý, xuất và xóa dữ liệu, trần chi phí AI cho mỗi người, mẫu 2/3/6 buổi, trang "Nguồn & giấy phép", bộ đánh giá AI | — |

## Phần 2 — Mục tiêu và tiến độ (danh sách việc, chi tiết trong plan Phần 2)
1. Chỉ tiêu calo và đạm mỗi ngày: RMR (Mifflin-St Jeor kèm khoảng Henry/Ganpule), PAL, macro, sàn calo, giới hạn từ kết quả sàng lọc.
2. Cân buổi sáng và xu hướng cân.
3. Check-in tuần tự chỉnh calo theo xu hướng cân (tối đa ±150 kcal, có Hoàn tác).
4. Màn "Tuần này": tuần này tập buổi nào, bao lâu, mỗi nhóm cơ bao nhiêu set.
5. Kỳ vọng tăng tiến: màn "Tiến độ" (xu hướng cân kèm dải dự báo, BMI, eo/chiều cao, e1RM).

Để sau (chưa gán phần): ghi món, kho ~200 món, ảnh và mã vạch, màn đồng ý AI cho ghi món, bộ đánh giá tách món, % mỡ dạng khoảng (Navy + RFM), chạy thử model cho ảnh món.

## Phần 3 — Hồi phục và bối cảnh
Đã bỏ theo quyết định ngày 2026-10-29; các mục nằm trong spec §16.

## Phần 4 — Tự điều chỉnh và thói quen
1. Đã làm ở Phần 2 (chỉnh theo xu hướng cân, không cần ghi ăn).
2. Điều chỉnh khối lượng tập hằng tuần: để sau [Claude 2026-10-29] (engine đang dùng dải cố định theo trình độ và deload; lý do ở spec §22).
3. Nhận xét tuần do AI viết qua 9router, viết bù khi AI có lại.
4. Thư viện 102 thẻ; Web Push (cân 07:00, check-in thứ Hai, ngày tập; tối đa 2 lần/ngày, giờ im lặng 21:00–06:00); kế hoạch "nếu… thì…"; "không bỏ 2 lần liền".
5. Dọn phần còn sót của Phần 3 (`readiness.adjusted`).

## Phần 5 — Mở cho người quen
Đã bỏ [Chủ dự án 2026-10-29]; xem spec §22. Danh sách cũ (nay nằm trong spec §16): chốt hướng đáp ứng Luật 91/2025 trước; lời mời cho thành viên; công tắc AI riêng từng người (đã có cột `users.ai_enabled` từ Phần 0); xuất và xóa dữ liệu; mẫu 2/3/6 buổi; trần chi phí AI; trang "Nguồn & giấy phép"; bộ golden khoảng 60 ca.

## Ghi chú cho chặng native sau này
Tổng quan nghiên cứu (quyết định 3) khuyên làm companion bằng SwiftUI, không phải Capacitor: plugin Capacitor thiếu background delivery, anchored query và RMSSD. Spec mục 10 nhắc tới Capacitor; khi tới chặng đó thì quyết lại.

## Việc chủ dự án tự làm (Claude không làm thay được)
- Tailscale admin: bật MagicDNS và HTTPS, cho phép Funnel, tạo auth key cho node `forge`, tắt key expiry cho node đó.
- 9router dashboard: tạo một API key riêng cho Forge. Nếu muốn, tạo thêm API key Gemini riêng bằng một tài khoản Google phụ.
- Docker Desktop: bật "Start Docker Desktop when you sign in".
- Amphetamine: giữ Mac thức liên tục.
- Cất khóa giải mã backup (`~/.config/forge/backup.key`) ở một nơi ngoài máy, ví dụ trình quản lý mật khẩu.
- Trên iPhone: bật Web Inspector (Cài đặt › Safari › Nâng cao) để gỡ lỗi.
- Tạo khóa VAPID và thêm vào `~/.config/forge/forge.env` (`docs/ops.md`, mục Thông báo đẩy).
- Bật thông báo trên iPhone (`docs/ops.md`, mục Bật nhắc nhở trên iPhone).
