/** English lines for the "shell" screens, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  "{n} buổi": "{n} session|{n} sessions",

  // Tab bar and top bar
  "Các màn chính": "Main screens",
  "Hôm nay": "Today",
  Tuần: "Week",
  "Tiến độ": "Progress",
  "Thư viện": "Library",
  "Cài đặt": "Settings",
  "Quay lại": "Back",
  Đóng: "Close",

  // Log menu (Hôm nay's "+")
  Ghi: "Log",
  "Đóng menu": "Close menu",
  "Ghi bữa ăn": "Log meal",
  "Sửa cân nặng": "Edit weight",
  "Nhập cân nặng": "Log weight",
  "Ghi giấc ngủ": "Log sleep",
  "Ghi thể thao": "Log sport",
  "Nhập số đo": "Log measurements",
  "Ghi bước chân": "Log steps",
  "Hôm nay: {flag}": "Today: {flag}",

  // App updates and install
  "Forge đã dùng được khi không có mạng": "Forge now works offline",
  "Có bản mới": "Update available",
  "Để sau": "Later",
  "Cập nhật": "Update",
  "Cài Forge: bấm ••• hoặc Chia sẻ, chọn “Thêm vào MH chính” và giữ bật chế độ mở dạng ứng dụng web.":
    "Install Forge: tap ••• or Share, choose “Add to Home Screen” and keep “Open as Web App” on.",
  "Đang tải…": "Loading…",

  // Emergency stop
  "Dừng khẩn cấp": "Emergency stop",
  "Dừng tập ngay. Nếu đau ngực, khó thở hoặc chóng mặt, gọi 115.":
    "Stop now. If you have chest pain, trouble breathing or dizziness, call 115.",
  "Gọi 115": "Call 115",
  "Dừng buổi tập": "End workout",
  "Không dừng được buổi tập. Thử lại.": "Couldn't end the workout. Try again.",

  // Failed requests (lib/api.ts)
  "{failed} Kiểm tra kết nối mạng rồi thử lại.": "{failed} Check your connection and try again.",
  "{failed} Thông tin chưa hợp lệ, kiểm tra lại rồi thử lại.":
    "{failed} Something doesn't look right. Check it and try again.",
  "{failed} Máy chủ đang lỗi, thử lại sau.":
    "{failed} The server is having trouble. Try again later.",
  "Forge hiện chỉ dành cho người từ 18 tuổi.": "Forge is for people 18 and over.",

  // Not found and error pages
  "Không tìm thấy trang": "Page not found",
  "Trang này không tồn tại.": "This page doesn't exist.",
  "Về màn Hôm nay": "Back to Today",
  "Có lỗi xảy ra": "Something went wrong",
  "Không tải được trang. Kiểm tra kết nối mạng rồi thử lại.":
    "Couldn't load the page. Check your connection and try again.",
  "Thử lại": "Try again",

  // Sign in and invites
  "Đăng nhập Forge": "Sign in to Forge",
  "Tập và ăn theo kế hoạch của riêng bạn. Đăng nhập bằng passkey trên máy này.":
    "Train and eat to a plan made for you. Sign in with a passkey on this device.",
  "Đăng nhập bằng passkey": "Sign in with passkey",
  "Chưa đăng nhập được. Thử lại nhé.": "Couldn't sign in. Try again.",
  "Forge hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế.":
    "Forge supports training and nutrition. It doesn't replace medical advice.",
  "Bạn được mời dùng Forge": "You're invited to Forge",
  "Đặt tên cho tài khoản rồi tạo passkey.": "Name your account, then create a passkey.",
  "Tên hiển thị": "Display name",
  Tài: "Alex",
  "Tạo passkey và bắt đầu": "Create passkey and start",
  "Lời mời không hợp lệ hoặc đã hết hạn.": "This invite isn't valid or has expired.",
  "Chưa tạo được passkey. Thử lại nhé.": "Couldn't create a passkey. Try again.",

  // Rest timer (/thu-nghiem)
  "Đồng hồ nghỉ": "Rest timer",
  "Xong hiệp thì bấm. Hết giờ nghỉ sẽ bíp.": "Tap when you finish a set. It beeps when rest is up.",
  "Chưa bắt đầu": "Not started",
  "Đang nghỉ": "Resting",
  "Hết giờ nghỉ": "Rest is up",
  "Bắt đầu": "Start",
  // Bắt đầu's next label. Must match session.ts, which is spread later and wins.
  "Xong hiệp": "Log set",

  // Rest timer diagnostics (?chan-doan=1, the gym test)
  "Chẩn đoán (cho bài thử ở phòng gym)": "Diagnostics (for the gym test)",
  "Đặt audioSession = playback (có thể làm nhạc đang phát bị dừng)":
    "Set audioSession = playback (may stop music that is playing)",
  "Nghỉ ngắn 10 giây (chỉ để thử bíp nhanh, áp dụng từ lần nghỉ sau)":
    "Short 10 s rest (to test the beep quickly; applies from the next rest)",
  "Giữ sáng màn hình": "Keep screen on",
  "Âm thanh (AudioContext)": "Audio (AudioContext)",
  "Kiểu âm thanh (audioSession)": "Audio type (audioSession)",
  Mạng: "Network",
  "đang có mạng": "online",
  "mất mạng": "offline",
  Trang: "Page",
  "{state}, {n} lần đổi hiển thị": "{state}, {n} visibility change|{state}, {n} visibility changes",
  "đang hiện": "visible",
  "đang ẩn": "hidden",
  "Bíp gần nhất": "Last beep",
  "chưa xin": "not requested",
  "chưa tạo": "not created",
  "chưa có": "none yet",
  "đang giữ sáng": "keeping the screen on",
  "đã nhả (hệ thống nhả hoặc ẩn trang)": "released (by the system or a hidden page)",
  "không hỗ trợ": "not supported",
  "bị từ chối: {reason}": "refused: {reason}",
  "lỗi tạo: {error}": "couldn't create: {error}",
  "đang chạy": "running",
  "tạm dừng": "suspended",
  "bị ngắt": "interrupted",
  "đã đóng": "closed",
  "tự động": "automatic",
  "phát nhạc": "playback",
  "đã phát (AudioContext = running). Có nghe thấy không?":
    "played (AudioContext = running). Did you hear it?",
  "đã phát (resume ngoài chạm: OK). Có nghe thấy không?":
    "played (resume outside a tap: OK). Did you hear it?",
  "KHÔNG phát, chưa có AudioContext": "NOT played, no AudioContext yet",
  "KHÔNG phát, resume ngoài chạm thất bại, state = {state}":
    "NOT played, resume outside a tap failed, state = {state}",
  "KHÔNG phát, resume ngoài chạm lỗi {error}": "NOT played, resume outside a tap threw {error}",
} satisfies Record<string, string>;
