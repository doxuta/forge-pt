/** English lines for the "week" screens, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // Tuần này: page, sessions
  "Tuần này": "This week",
  "Hiện số": "Show numbers",
  "Ẩn số": "Hide numbers",
  "Đang tải…": "Loading…",
  "Cần có mạng để xem kế hoạch tuần.": "Go online to see this week's plan.",
  "Chưa có giáo án nên chưa có kế hoạch tuần. Vào Hôm nay để tạo giáo án.":
    "No program yet, so there's no plan for the week. Create one on Today.",
  "Không tải được kế hoạch tuần.": "Couldn't load this week's plan.",
  // Shared with Hôm nay, Tiến độ and the one-workout navbar (t("Buổi tập", { n: 1 })): a plain
  // t("Buổi tập") reads plural. session.ts, spread last, must carry the same line.
  "Buổi tập": "Workout|Workouts",
  "Tập đủ {target} trong {slots} buổi là giữ được chuỗi tuần.":
    "Do {target} of {slots} sessions to keep your weekly streak.",
  "thứ Hai": "Monday",
  "thứ Ba": "Tuesday",
  "thứ Tư": "Wednesday",
  "thứ Năm": "Thursday",
  "thứ Sáu": "Friday",
  "thứ Bảy": "Saturday",
  "Chủ nhật": "Sunday",
  "Đã tập {day} · {minutes}": "Done {day} · {minutes}",
  "Đã dừng {day}": "Stopped {day}",
  "Plyometrics cả tuần: {count} lần bật nhảy":
    "Plyometrics this week: {count} jump|Plyometrics this week: {count} jumps",
  "Sắp tới · khoảng {minutes}": "Up next · about {minutes}",
  // Choosing a session: the rows of Tuần này, their sheet, the skip (also on Hôm nay's card)
  "Tiếp theo": "Next",
  "Bắt đầu buổi này": "Start this workout",
  "Bỏ qua buổi này": "Skip this workout",
  "Đã bỏ qua {names}.": "Skipped {names}.",
  "Hoàn tác bỏ qua": "Undo the skip",
  "Tập buổi này trước thì Forge xếp tiếp từ đây, {names} quay lại ở vòng sau.":
    "Do this one first and Forge carries on from here; {names} comes back next round.",
  "Bạn đang tập dở buổi {name}. Kết thúc buổi đó ở Hôm nay rồi mới bắt đầu buổi này.":
    "{name} is still in progress. End it on Today before starting this one.",
  "Không mở được buổi này.": "Couldn't open this workout.",
  "Tuần tập nhẹ": "Deload week",
  "Bớt tạ, bớt hiệp để cơ thể hồi lại.": "Lighter weights and fewer sets so your body can recover.",
  "Tìm hiểu thêm về tuần tập nhẹ": "Learn more about deload weeks",

  // Stalled lifts
  "Bài chính đang chững": "Stalled main lifts",
  "{name}: đang chững. Nếu đến buổi chính của bài này vẫn vậy, Forge giảm 10% tạ (người tập lâu năm 5%) rồi tăng lại từ từ.":
    "{name}: stalled. If it still is by its main session, Forge drops the weight 10% (5% for long-time lifters), then builds back up.",
  "{name}: vẫn chững sau khi giảm tạ. Nếu đến buổi chính của bài này vẫn vậy, Forge đổi sang bài tương tự.":
    "{name}: still stalled after the drop. If it still is by its main session, Forge swaps in a similar lift.",
  "Tìm hiểu thêm về bài đang chững": "Learn more about stalls",
  "Giảm cân mà vẫn giữ sức": "Losing weight, keeping strength",
  "{name}: khi đang giảm cân, Forge không giảm tạ hay đổi bài vì sức nâng đi ngang.":
    "{name}: while you're losing weight, Forge doesn't lower the weight or swap the lift because strength is flat.",
  "Tìm hiểu thêm về giữ sức khi giảm cân": "Learn more about keeping strength on a cut",

  // Sets per muscle
  "Số hiệp mỗi nhóm cơ": "Sets per muscle",
  "Đậm: đã tập · Nhạt: còn lại · Nền mờ: khoảng nên tập.":
    "Dark: done · Light: still planned · Shaded: range to aim for.",
  "{n} hiệp": "{n} set|{n} sets",
  "{sets} (đã tập {done}) · nên {min}–{max}": "{sets} ({done} done) · aim for {min}–{max}",
  "{sets} (đã tập {done})": "{sets} ({done} done)",
  "Cách Forge đếm số hiệp": "How Forge counts sets",

  // Extra activity
  "Vận động thêm": "Extra activity",
  "Ngoài buổi tạ, mỗi tuần nên có thêm 150–300 phút vận động vừa, đi bộ nhanh cũng tính.":
    "On top of lifting, aim for 150–300 minutes of moderate activity a week. Brisk walking counts.",
  "Tìm hiểu thêm về vận động thêm": "Learn more about extra activity",

  // Calorie check-in
  "Calo tuần này": "This week's calories",
  "Mỗi thứ Hai Forge xem lại.": "Forge reviews it every Monday.",
  "kcal mỗi ngày": "kcal a day",
  "Đã giữ chỉ tiêu cũ: {kcal}.": "Kept the old target: {kcal}.",
  "Chỉ tiêu calo tuần này: {to} (trước {from}).": "This week's calorie target: {to} (was {from}).",
  "Hoàn tác": "Undo",
  "Không hoàn tác được.": "Couldn't undo.",
  "Không còn thay đổi nào để hoàn tác.": "Nothing left to undo.",
  "Chỉ tiêu tính lại gần như không đổi, nên Forge giữ {kcal}.":
    "Your recalculated target barely changed, so Forge keeps {kcal}.",
  "Forge đang làm quen với cơ thể bạn. Cân thêm vài ngày nữa rồi Forge mới chỉnh calo.":
    "Forge is still getting to know your body. Weigh in a few more days before it adjusts calories.",
  "Cảm ơn bạn đã cho biết.": "Thanks for letting Forge know.",
  "Forge giữ chỉ tiêu {kcal} tuần này.": "Forge keeps your target at {kcal} this week.",
  "Ăn đủ chỉ tiêu giúp tăng cơ và sức tập.":
    "Eating to target helps you build muscle and train hard.",
  "Ăn đủ chỉ tiêu giúp giữ cơ và sức tập.":
    "Eating to target helps you keep muscle and train hard.",
  "Tuần nào bạn ăn gần đúng chỉ tiêu, Forge sẽ chỉnh tiếp.":
    "Forge resumes adjusting once you eat close to target for a week.",
  "Xem lại cách ăn và cách cân": "Check your eating and weigh-ins",
  "Mức calo giữ cân Forge ước từ số cân của bạn đã chạm giới hạn, nên chỉ tiêu dừng ở {kcal}. Tuần qua bạn có ăn gần đúng chỉ tiêu và cân đều sau khi dậy không?":
    "Your maintenance estimate from your weigh-ins hit Forge's limit, so the target stays at {kcal}. Last week, did you eat close to target and weigh in most days after waking up?",
  'Có thể bạn cần nhiều calo hơn. Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng": chỉ khi đó Forge mới tăng chỉ tiêu quá giới hạn.':
    'You may need more calories. If you ate close to target last week, pick "About right": only then can Forge raise the target past its limit.',
  "Tuần qua bạn ăn thế nào so với chỉ tiêu?":
    "How did you eat last week compared with your target?",
  "Ít hơn": "Less",
  "Gần đúng": "About right",
  "Nhiều hơn": "More",
  "Không lưu được câu trả lời.": "Couldn't save your answer.",
  "Đã lưu câu trả lời. Tuần này vẫn giữ chỉ tiêu cũ, tuần sau Forge mới dùng tới.":
    "Answer saved. This week keeps the old target; Forge will use it next week.",
  "Món bạn ghi ({days}/7 ngày): trung bình {avg} kcal mỗi ngày, chỉ tiêu {target} kcal.":
    "Your food log ({days}/7 days): {avg} kcal a day on average, target {target} kcal.",
  "Forge đã điền sẵn “Nhiều hơn”; ghi nhầm thì bạn chọn lại nhé.":
    "Forge picked “More” for you; change it if your log was off.",
  "Món bạn ghi thường thiếu so với thực tế, nên Forge không tự điền. Bạn tự chọn nhé.":
    "Food logs usually miss some of what you ate, so Forge won't pick for you. Choose one.",
  "Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu.": "No answer counts as about right.",
  "Calo giữ cân (Forge ước từ số cân của bạn): {kcal}.":
    "Maintenance calories (Forge's estimate from your weigh-ins): {kcal}.",
  "Tìm hiểu thêm về calo tuần này": "Learn more about this week's calories",

  // Weekly note (the AI's note itself is written in Vietnamese on the server and shown as is)
  "Nhận xét tuần": "Weekly note",
  "Tìm hiểu thêm về nhận xét tuần": "Learn more about the weekly note",
  "Nhận xét có số của bạn nên đang ẩn.": "This note has your numbers, so it's hidden.",
  "Chưa có nhận xét cho tuần này. Bấm “Tìm hiểu thêm về calo tuần này” để xem chỉ tiêu tuần này và lý do.":
    "No note for this week yet. Tap “Learn more about this week's calories” to see this week's target and why.",
} satisfies Record<string, string>;
