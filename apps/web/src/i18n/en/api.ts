import { rangeText, SITE_EXAMPLE } from "@forge/content";
import { GIRTH, SITES, type Site } from "@forge/engine";

/** A tape reading out of range (routes/body.ts sends rangeText): keyed by what it sends, so the
 * keys follow any change to that wording. */
const SITE_EN: Record<Site, string> = {
  chest: "Chest",
  waist: "Waist",
  hip: "Hips",
  shoulder: "Shoulders",
  arm: "Upper arm",
  forearm: "Forearm",
  wrist: "Wrist",
  neck: "Neck",
  thigh: "Thigh",
  calf: "Calf",
  ankle: "Ankle",
};
const RANGES = Object.fromEntries(
  SITES.map((s) => [
    rangeText(s),
    `${SITE_EN[s]} must be ${GIRTH[s].minCm}–${GIRTH[s].maxCm} cm, e.g. ${SITE_EXAMPLE[s]}.`,
  ]),
);

/**
 * English lines for the API's messages (the `message` of a 4xx/5xx body), keyed by the exact
 * Vietnamese the server sends (see lib/i18n.ts). Hỏi Forge's replies are not here: the request
 * carries the app's language and the server answers in it.
 */
export default {
  // Every route
  "Không tìm thấy": "Not found",
  "Lỗi máy chủ": "Server error",
  "Thông tin chưa hợp lệ": "Some details aren't valid",
  "Cần điền hồ sơ trước": "Fill in your profile first",
  "Chưa có giáo án": "No program yet",
  // Targets and the week
  "Không có thay đổi nào để hoàn tác": "Nothing to undo",
  "Chưa có tuần nào để hỏi": "No week to ask about yet",
  // Weigh-in, waist, sleep, steps, day marks
  "Cân nặng phải từ 30 đến 250 kg": "Weight must be 30–250 kg",
  "Vòng eo phải từ 40 đến 200 cm": "Waist must be 40–200 cm",
  "Chỉ xoá được số đo hôm nay hoặc tối đa 6 ngày trước":
    "You can only delete a measurement from today or the 6 days before",
  "Không có số đo nào ngày này": "No measurement on that day",
  "Nhập giờ dạng 23:30": "Enter a time like 23:30",
  "Giấc ngủ phải dài từ 30 phút đến 18 tiếng": "Sleep must be between 30 minutes and 18 hours",
  "Giờ dậy chưa tới. Kiểm tra lại giờ dậy.": "That wake-up time hasn't come yet. Check it again.",
  "Số bước phải từ 0 đến 100.000": "Steps must be 0–100,000",
  // The day sheet's labels (sheets.ts).
  "Chọn ốm, đi xa hoặc nghỉ vì việc khác": "Choose Sick, Away or Off for another reason",
  "Ngày không hợp lệ": "That date isn't valid",
  "Chỉ đánh dấu được hôm nay hoặc tối đa 6 ngày trước": "You can mark today or up to 6 days back",
  // Body measurements
  "Mỗi vòng chỉ nhập một lần": "Enter each measurement only once",
  ...RANGES,
  // Priority muscles
  "Nhóm cơ không có trong danh sách": "That muscle isn't on the list",
  "Chọn tối đa 3 nhóm ưu tiên": "Choose at most 3 priority muscles",
  "Mỗi nhóm chỉ chọn một lần": "Choose each muscle only once",
  // Profile, equipment, starting weights
  "Forge hiện chỉ có giáo án 4 hoặc 5 buổi mỗi tuần":
    "Forge only has programs for 4 or 5 days a week for now",
  "Có dụng cụ không nằm trong danh sách": "Some equipment isn't on the list",
  "Bài tập không có trong danh sách": "That exercise isn't on the list",
  "Mức tạ phải lớn hơn 0 kg": "Weight must be more than 0 kg",
  "Mức tạ tối đa 500 kg": "Weight can be at most 500 kg",
  "Số lần phải từ 1 đến 10": "Reps must be 1–10",
  "Mỗi bài chỉ nhập một lần": "Enter each exercise only once",
  // Workouts and progress
  "Số phút phải từ 15 đến 240": "Minutes must be 15–240",
  "easy chỉ nhận 1": "easy can only be 1",
  "Giáo án không có buổi này": "Your programme has no such session",
  "Tháng phải có dạng YYYY-MM": "Month must look like YYYY-MM",
  // Food and Hỏi Forge
  "Gõ món đã ăn, tối đa 200 ký tự": "Type what you ate, up to 200 characters",
  "Gõ câu hỏi, tối đa 1.000 ký tự": "Type a question, up to 1,000 characters",
  "Câu cuối phải là của bạn": "The last message must be yours",
  "AI đang tắt cho tài khoản này.": "AI is off for this account.",
  // Habits
  "Mỗi ô dài 1–120 ký tự": "Each field must be 1–120 characters",
  // Reminders
  "Đăng ký thông báo không hợp lệ": "That notification subscription isn't valid",
  "Thông báo đẩy chưa bật trên máy chủ": "Push notifications aren't set up on the server",
  "Chọn giờ nhắc từ 04:00 tới 14:00": "Pick a reminder time from 04:00 to 14:00",
  // InBody photo reading.
  "Chọn ảnh phiếu InBody dạng JPEG, PNG hoặc WebP":
    "Choose a JPEG, PNG or WebP photo of the InBody sheet",
  "Không đọc được phiếu InBody trong ảnh này. Chụp lại cả tờ phiếu cho rõ, hoặc nhập tay.":
    "Couldn't read an InBody sheet in this photo. Take a clear photo of the whole sheet, or type it in.",
  "AI chưa đọc được ảnh lúc này. Thử lại sau, hoặc nhập tay.":
    "AI can't read the photo right now. Try again later, or type it in.",
  "Lần đo này đã có trong Forge": "This scan is already in Forge",
  "Ngày đo không được sau hôm nay": "The scan date can't be after today",
  "Ngày đo phải từ năm 2000 trở đi": "The scan date must be in 2000 or later",
  "Các số của lần đo không khớp nhau, kiểm tra lại":
    "The scan's numbers don't add up; check them again",
} satisfies Record<string, string>;
