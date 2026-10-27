# Forge — Lộ trình tổng

**Spec:** `docs/superpowers/specs/2026-10-28-forge-design.md`
**Nghiên cứu:** `docs/research/` (bắt đầu từ `00-tong-quan.md`)

Forge được làm thành 6 phần. Phần nào xong cũng là phần mềm chạy được và dùng ngay được. Mỗi phần có một plan chi tiết riêng. Plan của phần sau chỉ viết khi bắt đầu phần đó, để dùng được những gì học từ phần trước.

| Phần | Kết quả dùng được | Plan chi tiết |
|---|---|---|
| 0 — Nền móng | Mở `https://forge.tail165c5b.ts.net` trên iPhone, đăng nhập bằng passkey, cài ra màn hình chính, chạy offline phần khung | `2026-10-28-forge-part0-foundation.md` |
| 1 — PT cốt lõi | Onboarding, giáo án 4–5 buổi/tuần, "Buổi tiếp theo", màn tập offline có tự chỉnh tạ, đổi bài, báo đau, ghi thể thao, "Vì sao?" | `2026-10-28-forge-part1-core-pt.md` |
| 2 — Ăn uống | Chỉ tiêu ăn theo mục tiêu, kho ~200 món, ghi món nhanh (yêu thích, chữ, ảnh thử nghiệm, mã vạch, mâm cơm, đồ uống), cân nặng và vòng eo | viết khi bắt đầu |
| 3 — Hồi phục và bối cảnh | Check-in sáng, sRPE, đèn hồi phục, rượu bia, thời tiết/WBGT/AQI, kế hoạch ngoài trời, Phím tắt iOS gửi dữ liệu Health, bước chân | viết khi bắt đầu |
| 4 — Tự điều chỉnh và thói quen | Check-in tuần (TDEE thích nghi, chỉnh calo, phát hiện chững, nhận xét AI), thư viện bằng chứng đầy đủ, thông báo đẩy, kế hoạch "nếu… thì…" | viết khi bắt đầu |
| 5 — Mở cho người quen | Lời mời, đồng ý, xuất và xóa dữ liệu, trần chi phí AI cho mỗi người, mẫu 2/3/6 buổi, trang "Nguồn & giấy phép", bộ đánh giá AI | viết khi bắt đầu |

## Phần 2 — Ăn uống (danh sách việc, sẽ chi tiết hóa sau)
1. Engine dinh dưỡng: RMR (Mifflin-St Jeor kèm khoảng Henry/Ganpule), PAL, macro (đạm trước, sàn béo, carb là phần còn lại), sàn calo, giới hạn từ kết quả sàng lọc. Lưu ý: tổng quan nghiên cứu (`00-tong-quan.md` mục 1, ý 4) gợi ý hồ sơ VN-2026 với đạm tối đa 2.0 g/kg và béo 25%. Cần đối chiếu với mục 8.1 của spec khi viết plan.
2. Dữ liệu L0 (USDA, MEXT, CIQUAL, IFPRI) và L1 (khoảng 200 món theo công thức), kèm nguồn và nhãn kiểm chứng; L2 (lấy Open Food Facts theo mã vạch); L3 (món riêng).
3. Ghi món: yêu thích và gần đây, gõ chữ tiếng Việt (AI tách món, engine tính, người dùng xác nhận), ảnh (thử nghiệm), mã vạch (zxing-wasm), dầu và nước chấm, mâm cơm, đồ uống.
4. Bộ đánh giá tách món sinh từ kho món.
5. Cân nặng, vòng eo, xu hướng EMA, % mỡ dạng khoảng (Navy + RFM).
6. Màn đồng ý xử lý dữ liệu và AI (spec 7.1 bước 2), chạy trước khi bật tính năng AI đầu tiên. Công tắc `users.ai_enabled`. Khi 9router không trả lời, các nút AI hiện "AI đang nghỉ".
7. Trước khi chốt model cho từng việc: chạy thử khoảng 30 mục trên vài model Gemini qua 9router (tổng quan nghiên cứu, quyết định 6). Theo nghiên cứu, Gemini 3.8 Flash đứng đầu về ảnh món ăn trong Li 2026.

## Phần 3 — Hồi phục và bối cảnh
1. Check-in sáng (giấc ngủ, mỏi cơ, mệt, căng thẳng, rượu bia, cân nặng tùy chọn) và đèn hồi phục theo mức nền cá nhân.
2. Open-Meteo theo giờ, WBGT (Liljegren), AQI; ô "kế hoạch ngoài trời hôm nay"; bộ lọc bối cảnh đưa ra quyết định Bình thường / Nhẹ bớt / Nghỉ chủ động.
3. Phím tắt iOS: `/ingest/health` idempotent; khớp nhịp tim với buổi tập; bước chân.
4. Đưa đèn hồi phục vào `buildSession` (tham số `readiness` đã có sẵn từ Phần 1).
5. Trong màn tập: gợi ý mở một buổi tập trong app Fitness của Apple kèm AirPods để có nhịp tim; đèn đau đầy đủ khi có điểm đau sáng hôm sau (`painLight`).

## Phần 4 — Tự điều chỉnh và thói quen
1. TDEE thích nghi (≥ 14 ngày) và chỉnh calo tối đa ±150 kcal mỗi tuần, có nút hoàn tác.
2. Điều chỉnh khối lượng tập hằng tuần; phát hiện chững cân trong 21 ngày.
3. Nhận xét tuần do AI viết qua 9router (chỉ giải thích); viết bù khi AI vắng.
4. Thư viện 100–150 thẻ bằng chứng; Web Push (nhắc 7:00, tối đa 2 lần/ngày, có giờ im lặng); kế hoạch "nếu… thì…"; "không bỏ 2 lần liền".

## Phần 5 — Mở cho người quen
Chốt hướng đáp ứng Luật 91/2025 trước; lời mời cho thành viên; công tắc AI riêng từng người (đã có cột `users.ai_enabled` từ Phần 0); xuất và xóa dữ liệu; mẫu 2/3/6 buổi; trần chi phí AI; trang "Nguồn & giấy phép"; bộ golden khoảng 60 ca.

## Ghi chú cho chặng native sau này
Tổng quan nghiên cứu (quyết định 3) khuyên làm companion bằng SwiftUI, không phải Capacitor: plugin Capacitor thiếu background delivery, anchored query và RMSSD. Spec mục 10 nhắc tới Capacitor; khi tới chặng đó thì quyết lại.

## Việc chủ dự án tự làm (Claude không làm thay được)
- Tailscale admin: bật MagicDNS và HTTPS, cho phép Funnel, tạo auth key cho node `forge`, tắt key expiry cho node đó.
- 9router dashboard: tạo một API key riêng cho Forge. Nếu muốn, tạo thêm API key Gemini riêng bằng một tài khoản Google phụ.
- Docker Desktop: bật "Start Docker Desktop when you sign in".
- Amphetamine: giữ Mac thức liên tục.
- Cất khóa giải mã backup (`~/.config/forge/backup.key`) ở một nơi ngoài máy, ví dụ trình quản lý mật khẩu.
- Trên iPhone: bật Web Inspector (Cài đặt › Safari › Nâng cao) để gỡ lỗi.
