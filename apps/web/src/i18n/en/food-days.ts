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
} satisfies Record<string, string>;
