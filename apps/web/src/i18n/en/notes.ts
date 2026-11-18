/** English lines for Hỏi Forge's notes (the chat card, Cài đặt's list), keyed by the Vietnamese they replace. */
export default {
  "Nhớ: “{text}”": "Remember: “{text}”",
  "Forge sẽ đọc lại điều này mỗi lần trả lời bạn.":
    "Forge will read this again each time it answers you.",
  "Forge đang nhớ": "What Forge remembers",
  "Những điều bạn dặn trong Hỏi Forge. Forge đọc lại mỗi lần trả lời bạn.":
    "Things you told Ask Forge. It reads them again each time it answers you.",
  "Xoá ghi chú “{text}”": "Delete the note “{text}”",
  "Chưa xoá được.": "Couldn't delete it.",
  // Server messages (routes/assistant.ts)
  "Ghi chú cần từ 1 đến 200 ký tự": "A note needs 1–200 characters",
  "Forge đang nhớ đủ 20 điều. Xoá bớt trong Cài đặt rồi thêm lại.":
    "Forge is already keeping 20 things. Delete some in Settings, then add it again.",
} as const;
