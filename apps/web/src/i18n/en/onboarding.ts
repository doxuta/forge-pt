/** English lines for the "onboarding" screens, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // Frame
  "Bước {step}/{total}": "Step {step} of {total}",
  "Tiếp tục": "Continue",
  "Hoàn tất": "Finish",

  // Step 1: safety
  "An toàn trước khi tập": "Safety check",
  "Vài câu hỏi để Forge biết bạn tập mức nào thì an toàn.":
    "A few questions so Forge knows how hard you can safely train.",
  "Bạn bao nhiêu tuổi?": "How old are you?",
  "Nhập tuổi bằng số, từ 0 đến 130": "Enter your age as a number from 0 to 130",
  "3 tháng qua, bạn có tập đều ít nhất 3 buổi/tuần, mỗi buổi từ 30 phút ở mức vừa trở lên không?":
    "In the last 3 months, have you exercised at least 3 times a week, for 30 minutes or more each time, at moderate effort or harder?",
  "Bạn có được bác sĩ chẩn đoán bệnh tim mạch, chuyển hóa (như tiểu đường) hoặc bệnh thận không?":
    "Has a doctor diagnosed you with heart, metabolic (such as diabetes) or kidney disease?",
  "Gần đây bạn có bị đau tức ngực, khó thở bất thường, chóng mặt hoặc ngất khi gắng sức không?":
    "Lately, have you had chest pain or tightness, unusual shortness of breath, dizziness or fainting during exertion?",
  "Bạn có đang mang thai hoặc cho con bú không?": "Are you pregnant or breastfeeding?",
  "Bạn có đang dùng insulin hoặc thuốc tiểu đường nhóm sulfonylurea không?":
    "Do you take insulin or a sulfonylurea diabetes drug?",
  "Bạn có bệnh thận mạn hoặc được bác sĩ dặn hạn chế đạm không?":
    "Do you have chronic kidney disease, or has a doctor told you to limit protein?",
  Có: "Yes",
  Không: "No",
  "Xem kết quả": "See result",
  "Không gửi được câu trả lời.": "Couldn't send your answers.",
  "Nếu bạn đang mang thai, hãy hỏi bác sĩ hoặc nữ hộ sinh khám thai trước khi tập, và hỏi lại khi có gì thay đổi. Khi bạn mang thai hoặc cho con bú, Forge không xếp bài bật nhảy, và không tự xếp bài bụng nằm ngửa, treo xà hay lăn bánh xe tập bụng (vẫn chọn được khi đổi bài). Thấy chóng mặt hay buồn nôn khi nằm ngửa thì đổi tư thế.":
    "If you're pregnant, ask your prenatal doctor or midwife before training, and again whenever something changes. While you're pregnant or breastfeeding, Forge plans no jumps, and doesn't schedule core exercises lying on your back, hanging, or ab-wheel rollouts by itself (you can still pick them when swapping). If you feel dizzy or sick lying on your back, change position.",
  "Bạn nên hỏi bác sĩ trước khi bắt đầu tập. Khi bác sĩ đồng ý, bấm “Bác sĩ đã đồng ý” để đi tiếp.":
    "Talk to your doctor before you start training. Once they clear you, tap “My doctor cleared me” to continue.",
  "Bác sĩ đã đồng ý": "My doctor cleared me",
  "Bạn đã tập đều và không có đau mới, nên Forge đã bỏ giới hạn mức vừa. Bỏ tập hoặc có đau mới thì giới hạn quay lại.":
    "You've trained regularly with no new pain, so Forge has lifted the moderate limit. It comes back if you stop training or report new pain.",
  "Xem phiếu PAR-Q+ tiếng Việt": "View the PAR-Q+ form",
  "Bạn có bệnh đã được bác sĩ chẩn đoán, nên Forge chỉ cho tập mức vừa tới khi bác sĩ đồng ý. Mỗi hiệp dừng khi còn làm thêm được ít nhất 3 lần, và không có bài bật nhảy.":
    "Since a doctor has diagnosed you with a condition, Forge keeps you at moderate effort until your doctor clears you. Stop each set with at least 3 reps left, and skip jumping exercises.",
  "Bác sĩ đã đồng ý, nhưng 3 tháng qua bạn chưa tập đều, nên Forge cho bạn tập ở mức vừa. Mỗi hiệp dừng khi còn làm thêm được ít nhất 3 lần, và không có bài bật nhảy. Giới hạn này tự hết khi ít nhất 8 trong 12 tuần gần nhất bạn tập từ 2 buổi trở lên và 14 ngày gần nhất không báo đau mới.":
    "Your doctor cleared you, but you haven't trained regularly these past 3 months, so Forge keeps you at moderate effort. Stop each set with at least 3 reps left, and there are no jumping exercises. The limit ends by itself once at least 8 of the last 12 weeks have 2 or more workouts and you've reported no new pain for 14 days.",

  // Step 2: profile (the options and errors are shared with Cài đặt › Hồ sơ)
  "Hồ sơ": "Profile",
  "Giới tính": "Sex",
  Nam: "Male",
  Nữ: "Female",
  "Chiều cao (cm)": "Height (cm)",
  "Cân nặng (kg)": "Weight (kg)",
  "Vòng eo (cm)": "Waist (cm)",
  "Vòng cổ (cm, không bắt buộc)": "Neck (cm, optional)",
  "Công việc hằng ngày": "Daily activity",
  "Ngồi nhiều": "Mostly sitting",
  "Đi lại nhẹ": "Lightly active",
  "Vận động vừa": "Moderately active",
  "Lao động nặng": "Heavy physical work",
  "Nhập số từ 40 đến 200": "Enter a number from 40 to 200",
  "Nhập số từ 20 đến 70": "Enter a number from 20 to 70",
  "Nhập số từ 100 đến 250": "Enter a number from 100 to 250",
  "Nhập số kg từ 30 đến 250, ví dụ 62,5": "Enter a weight from 30 to 250 kg, e.g. 62.5",

  // Step 3: goal (GoalStep is shared with Cài đặt)
  "Mục tiêu": "Goal",
  "Tăng cân (lên cơ)": "Gain weight (build muscle)",
  "Giảm cân (giảm mỡ)": "Lose weight (burn fat)",
  "Thể trạng đẹp (tập như lên cơ, ăn đủ giữ cân)": "Recomp (train for muscle, eat at maintenance)",
  "Tốc độ giảm cân": "Weight loss pace",
  "Tốc độ tăng cân": "Weight gain pace",
  "0,25%/tuần": "0.25%/week",
  "0,5%/tuần": "0.5%/week",
  "0,5%/tuần (khuyên dùng)": "0.5%/week (recommended)",
  "0,7%/tuần": "0.7%/week",
  "1,0%/tuần": "1.0%/week",
  "BMI của bạn là {bmi}, dưới 20, nên Forge không cắt calo. Muốn bớt mỡ mà vẫn lên cơ, chọn “Thể trạng đẹp”.":
    "Your BMI is {bmi}, under 20, so Forge won't cut calories. To lose fat and still build muscle, pick “Recomp”.",

  // Step 4: schedule (ScheduleStep is shared with Cài đặt)
  "Lịch tập": "Schedule",
  "Số buổi mỗi tuần": "Sessions per week",
  "Thời lượng mỗi buổi": "Session length",
  // "{n} phút" is shared: its English comes from the session and week catalogs.
  "Buổi 45 phút không đủ số hiệp mỗi tuần cho mọi nhóm cơ, nên Forge sẽ bớt bài phụ và bật nhảy. Chọn 60 phút hoặc thêm một buổi nếu được.":
    "A 45-minute session can't fit every muscle's weekly sets, so Forge will drop some accessory and jump exercises. Pick 60 minutes or add a session if you can.",
  "Giờ hay tập": "Usual workout time",

  // Step 5: gym (GymStep is shared with Cài đặt)
  "Phòng tập": "Gym",
  "Dụng cụ ở phòng tập": "Equipment at your gym",
  "Chọn tất cả (phòng gym đủ máy)": "Select all (full gym)",
  "Phòng tập có máy lạnh": "Gym has air conditioning",

  // Step 6: experience
  "Kinh nghiệm": "Experience",
  "Còn thiếu câu trả lời ở các bước trước.": "Some answers from earlier steps are missing.",
  "Làm lại từ đầu": "Start over",
  "Không lưu được.": "Couldn't save.",
  "Bạn tập tạ bao lâu rồi?": "How long have you been lifting?",
  "Mới tập (dưới 1 năm)": "Beginner (under 1 year)",
  "Tập đều 1–3 năm": "1–3 years, consistently",
  "Tập trên 3 năm": "More than 3 years",
  "Mức tạ hiện tại (không bắt buộc)": "Current weights (optional)",
  "Điền mức tạ và số lần gần đây bạn làm được mà vẫn còn dư khoảng 2 lần. Bỏ trống thì Forge cho thử tạ ở buổi đầu.":
    "Enter a weight and reps you've done lately with about 2 reps still in the tank. Leave it blank and Forge will test your weights in the first session.",
  "Mức tạ (kg)": "Weight (kg)",
  "Số lần": "Reps",
  "Nhập số kg, ví dụ 62,5": "Enter kg, e.g. 62.5",
  "Chỉ từ 1 đến 10 lần": "1 to 10 reps only",
} satisfies Record<string, string>;
