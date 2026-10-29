# Bài thử 30 phút ở phòng gym

Mục đích: biết trên iPhone thật thì màn hình, tiếng bíp và đồng hồ nghỉ cư xử ra sao, để Phần 1 chọn cách báo hết giờ nghỉ. Kết quả điền vào chính file này.

## Chuẩn bị

1. Làm xong phần nghiệm thu iPhone trong [../ops.md](../ops.md) (app đã cài ra màn hình chính).
2. Đăng nhập, rồi mở thẳng địa chỉ `/thu-nghiem?chan-doan=1` (thêm `?chan-doan=1` vào sau địa chỉ của màn "Đồng hồ nghỉ"). Mở từ ô "Đồng hồ nghỉ" ở mục "Lối tắt" của Hôm nay hay từ Cài đặt › Khác thì không có mục Chẩn đoán: mục này chỉ để thử, người dùng không thấy.
3. Chế độ im lặng (công tắc bên hông máy, hoặc Nút tác vụ tuỳ đời máy) sẽ đổi theo từng hàng của ma trận bíp. Âm lượng nhạc/media đặt ở mức nghe được.
4. Mỗi lần thử: bấm **Bắt đầu** (lần đầu) hoặc **Xong hiệp** (các lần sau) để chạy đồng hồ 90 giây. Hai nút này tạo và bật AudioContext trong lúc chạm, và xin giữ sáng màn hình. Ô "Nghỉ ngắn 10 giây" (trong mục Chẩn đoán) chỉ để thử bíp nhanh ở nhà; ở phòng gym dùng 90 giây.
5. Bấm dòng **Chẩn đoán (cho bài thử ở phòng gym)** ở cuối trang để mở ra (mặc định đóng). Mục này cho bạn đọc: giữ sáng màn hình, âm thanh (AudioContext), kiểu âm thanh (audioSession), mạng ("đang có mạng" hoặc "mất mạng"), trang đang hiện hay ẩn và số lần đổi hiển thị, bíp gần nhất. Trạng thái âm thanh hiện bằng tiếng Việt kèm tên gốc trong ngoặc, ví dụ "đang chạy (running)", "tạm dừng (suspended)", "bị ngắt (interrupted)". Chép các giá trị đó vào bảng dưới.

Bíp "đã phát" trên trang chỉ nghĩa là code đã gọi phát. Nghe được hay không là việc của tai bạn, ghi vào cột "Nghe thấy?".

## Bốn câu hỏi chính

| # | Câu hỏi | Cách thử | Kết quả (điền) |
|---|---|---|---|
| 1 | Màn hình có giữ sáng suốt buổi không? | Để trang mở, không chạm màn hình, chạy vài hiệp trong 30 phút. Cuối buổi xem "Giữ sáng màn hình". | Trạng thái giữ sáng: ______  Màn hình tự tắt lần nào? ______ |
| 2 | Tiếng bíp có kêu khi màn hình đang sáng không? | Chạy hết 90 giây khi màn hình sáng, đừng chạm vào. Bíp là do giờ hết, không phải do chạm. | Nghe thấy? ______  AudioContext lúc đó: ______ |
| 3 | Khóa máy giữa lúc đang nghỉ rồi mở lại, đồng hồ có đúng không? | Bấm Xong hiệp, khóa máy (nút nguồn) ở giây 30, mở lại sau khoảng 40 giây. Đồng hồ phải hiện khoảng 20 giây. Thử hai lần khóa quá giờ nghỉ: lần 1 mở khóa xong **không chạm gì**, lần 2 mở khóa xong **chạm vào màn hình** (bất kỳ đâu, không bấm Xong hiệp, vì nút đó chạy lại đồng hồ). | Hiện lúc mở: ______ (đúng là ______)  Giữ sáng sau mở khóa: ______  AudioContext sau mở khóa: ______  Bíp lúc 0 sau khi mở khóa: không chạm ______ / có chạm lại ______ (ô "Bíp gần nhất" ghi cả kết quả thử resume ngoài chạm) |
| 4 | Sóng yếu thì có ảnh hưởng gì không? | Bật chế độ máy bay hoặc đứng chỗ sóng yếu trong lúc chạy đồng hồ. | Đồng hồ/bíp/giữ sáng có khác không? ______  "Mạng" hiện: ______ |

## Ma trận tiếng bíp

Với mỗi hàng, chạy một hiệp đầy đủ và để bíp tự kêu khi hết giờ. Ô `audioSession = playback` trong mục Chẩn đoán bật/tắt `navigator.audioSession.type`. Mặc định tắt (dòng "Kiểu âm thanh" ghi "tự động (auto)"; bật thì ghi "phát nhạc (playback)").

| Hoàn cảnh | audioSession | AudioContext lúc bíp | Nghe thấy? | Nhạc có bị dừng? |
|---|---|---|---|---|
| Im lặng BẬT, không nhạc | auto (mặc định) | ______ | ______ | không áp dụng |
| Im lặng BẬT, không nhạc | playback | ______ | ______ | không áp dụng |
| Im lặng TẮT, không nhạc | auto (mặc định) | ______ | ______ | không áp dụng |
| Im lặng TẮT, không nhạc | playback | ______ | ______ | không áp dụng |
| Đang nghe nhạc qua AirPods | auto (mặc định) | ______ | ______ | ______ |
| Đang nghe nhạc qua AirPods | playback | ______ | ______ | ______ |

Ghi chú để đọc kết quả:

- AudioContext chưa chạy (`suspended` hoặc `interrupted`) lúc hết giờ nghĩa là bíp không phát được. Sau khi khóa rồi mở máy, chạm vào màn hình bất kỳ đâu (không bấm Xong hiệp, vì nút đó chạy lại đồng hồ) để bật lại âm thanh. Khi hết giờ mà âm thanh đang tắt, trang cũng tự thử `resume()` không cần chạm và ghi kết quả vào "Bíp gần nhất".
- Đặt ô `audioSession = playback` **trước** khi bấm Bắt đầu. Nhạc dừng khi âm thanh của trang bắt đầu, không phải lúc bạn tích ô. Nếu máy không hỗ trợ `audioSession`, ô bị khoá và dòng "Kiểu âm thanh (audioSession)" ghi "không hỗ trợ".
- `playback` giúp bíp kêu cả khi Im lặng BẬT, nhưng theo MDN loại này dừng nhạc đang phát. Cột "Nhạc có bị dừng?" cho biết điều đó có thật trên máy bạn không.
- iOS không có rung (Vibration API), nên không có phương án rung thay bíp.
- Chỉ đặt `audioSession.type = "playback"` làm mặc định ở Phần 1 nếu bíp nhất thiết phải kêu khi Im lặng BẬT và bạn chấp nhận nhạc bị dừng.

## Giữ sáng khi bật Chế độ nguồn điện thấp

| Hoàn cảnh | Giữ sáng màn hình hiện | Màn hình có tắt trong 2 phút không? |
|---|---|---|
| Chế độ nguồn điện thấp BẬT | ______ | ______ |
| Chế độ nguồn điện thấp TẮT | ______ | ______ |

## Kết luận cho Phần 1

- Cách báo hết giờ nghỉ nên dùng (bíp, bíp + `playback`, hiện chữ lớn, khác): ______
- Có cần nhắc người dùng để màn hình sáng / tắt Im lặng không: ______
- Ghi chú khác (model máy, bản iOS, ngày thử): ______
