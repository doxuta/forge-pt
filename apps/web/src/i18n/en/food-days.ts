/** English lines for Hôm nay's meals on past days and Ghi bữa ăn's day choice, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // Bữa hôm nay's day switch (MealsCard)
  "Bữa ăn": "Meals",
  "Chưa ghi món nào ngày này.": "Nothing logged that day.",
  "Cần mạng để xem các món của ngày này.": "You need a connection to see that day's meals.",
  "Xóa món này": "Remove this dish",
  // Hỏi Forge's card for a meal or a match left open past the week the server keeps, or a meal
  // whose time this phone has not reached yet (AssistantSheet)
  "Đã quá một tuần nên không ghi được nữa.": "That was over a week ago, so it can't be logged.",
  "Giờ ăn này chưa tới.": "That meal time hasn't come yet.",
  // Ghi bữa ăn opened in the small hours, and the one-tap switch between today and yesterday
  // under Giờ ăn (EatenAt)
  "Đã qua nửa đêm nên Forge ghi cho tối hôm qua.":
    "It's past midnight, so Forge logs this for last night.",
  "Chuyển sang hôm qua": "Switch to yesterday",
  "Chuyển sang hôm nay": "Switch to today",
  // A day inside a sentence (dayInSentence)
  "hôm qua": "yesterday",
  "hôm nay": "today",
  "Đã thêm {name} cho {day}.": "Added {name} to {day}.",
  "Đã thêm {n} món cho {day}.": "Added {n} dishes to {day}.",
  // A logged dish moved to another day (FoodLineSheet)
  "Đã chuyển {name} sang {day}.": "Moved {name} to {day}.",
  // Dishes the server refused (MealsCard)
  "Chưa lưu được": "Not saved",
  "Ghi lại": "Send again",
  "Ghi lại {name}": "Send {name} again",
  Bỏ: "Drop",
  "Bỏ {name}": "Drop {name}",
  "Máy chủ không nhận nên các món này chưa được tính. Bấm Ghi lại để gửi lần nữa. Nếu vẫn không được, xem lại ngày giờ trên điện thoại.":
    "The server didn't take these dishes, so they aren't counted yet. Tap Send again to retry. If that fails too, check the date and time on your phone.",
  "Chưa lưu được {name}. Món này chưa được tính.": "Couldn't save {name}. It isn't counted yet.",
  "Chưa lưu được {n} món. Các món này chưa được tính.":
    "Couldn't save {n} dishes. They aren't counted yet.",
} satisfies Record<string, string>;
