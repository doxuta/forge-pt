/** English lines for Cài đặt › Số bước từ iPhone (HealthLink.tsx), keyed by the Vietnamese they replace. */
export default {
  "Số bước từ iPhone": "Steps from iPhone",
  "Đã nối": "Linked",
  "Chưa nối": "Not linked",
  "Một phím tắt trên iPhone gửi số bước từ app Sức khoẻ sang Forge mỗi ngày, bạn không phải gõ.":
    "A Shortcut on your iPhone sends your step count from the Health app to Forge each day, so you never type it.",
  "Cần mạng để xem phần này.": "This needs a connection.",
  "Mã kết nối": "Link code",
  "Đã nhận số lần cuối lúc {when}.": "Last received a number at {when}.",
  "Đã có mã từ {when}, chưa nhận số nào.": "A code exists since {when}; no number received yet.",
  "{time} ngày {day}": "{time} on {day}",
  "Địa chỉ (URL)": "Address (URL)",
  "Giá trị của Authorization": "Value of Authorization",
  "Mã chỉ hiện lần này, hãy dán vào phím tắt ngay. Ai có mã này ghi được số bước, giấc ngủ và cân nặng vào tài khoản của bạn, nhưng không đọc được gì.":
    "The code is shown only this once: paste it into the Shortcut now. Whoever holds it can write steps, sleep and weight to your account, but can read nothing.",
  "Tạo mã mới (mã cũ hết dùng được)": "Make a new code (the old one stops working)",
  "Tạo mã kết nối": "Make a link code",
  "Ngắt kết nối": "Unlink",
  "Cách làm phím tắt": "Building the Shortcut",
  "Sao chép": "Copy",
  "Đã chép": "Copied",
  "Chưa làm được. Thử lại khi có mạng.": "That didn't work. Try again when you're online.",
  "Mở app Phím tắt (Shortcuts) trên iPhone, tạo một phím tắt mới.":
    "Open the Shortcuts app on your iPhone and make a new Shortcut.",
  "Thêm thao tác tìm mẫu sức khoẻ (Find Health Samples): loại Bước (Steps), ngày bắt đầu trong 7 ngày qua.":
    "Add Find Health Samples: type Steps, start date in the last 7 days.",
  "Thêm thao tác tính thống kê (Calculate Statistics): chọn Tổng (Sum) của các mẫu vừa tìm.":
    "Add Calculate Statistics: the Sum of those samples.",
  "Thêm thao tác lấy nội dung của URL (Get Contents of URL): dán địa chỉ bên dưới, phương thức POST.":
    "Add Get Contents of URL: paste the address below, method POST.",
  "Trong thao tác đó, thêm tiêu đề (Header) tên Authorization, giá trị là dòng “Bearer …” bên dưới.":
    "In that action add a Header named Authorization whose value is the “Bearer …” line below.",
  "Phần nội dung yêu cầu chọn JSON, thêm một trường tên stepsWeek, kiểu Số, giá trị là kết quả thống kê.":
    "Set the request body to JSON and add a field named stepsWeek, type Number, with the statistics result as its value.",
  "Chạy thử một lần và cho phép phím tắt đọc Sức khoẻ. Trang này sẽ báo đã nhận số.":
    "Run it once and let the Shortcut read Health. This page will say a number arrived.",
  "Sang tab Tự động hoá (Automation): tạo tự động hoá theo giờ trong ngày, chạy ngay không hỏi, chọn phím tắt này.":
    "On the Automation tab, make a Time of Day automation that runs immediately without asking, and pick this Shortcut.",
  // Server messages (routes/ingest.ts)
  "Số gửi lên chưa đúng": "The numbers sent aren't valid",
  "Chưa có số nào được gửi lên": "No number was sent",
} as const;
