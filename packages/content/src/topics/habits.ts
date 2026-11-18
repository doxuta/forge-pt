import {
  BIDARGADDI_2018,
  forge,
  HEAD_2013,
  KAUSHAL_2015,
  KLASNJA_2019,
  LALLY_2010,
  LARANJO_2021,
  MERRILL_2026,
  MICHIE_2009,
  PATEL_2021,
  PENG_2022,
  SILVERMAN_2023,
  SINGH_2024,
  SMITH_2020,
  SNIEHOTTA_2005,
  VUORINEN_2021,
  ZHENG_2015,
} from "../evidence.ts";
import type { TopicCard } from "./types.ts";

// Every figure below is read from the PubMed abstract of the card's own source (or from Crossref and
// OpenAlex when PubMed has no record); reminder hours and caps are Forge's REMINDERS constants.
export const HABIT_TOPICS: TopicCard[] = [
  {
    topicId: "edu.habit.time_to_form",
    titleVi: "Bao lâu thì thành thói quen",
    bodyVi:
      "Đi tập thường cần khoảng 2 tháng mới thành thói quen, và mỗi người nhanh chậm khác nhau. " +
      "Để một việc hằng ngày thành gần như tự động, mỗi người cần thời gian rất khác nhau: từ 18 tới 254 ngày. " +
      "Gộp các nghiên cứu về thói quen sức khỏe lại, mức giữa là khoảng 59–66 ngày. " +
      "Vì vậy sau vài tuần mà việc đi tập vẫn chưa thấy tự nhiên là bình thường; cứ tập đều là được.",
    titleEn: "How long a habit takes",
    bodyEn:
      "Going to the gym usually takes about 2 months to become a habit, and some people get there faster than others. " +
      "The time for a daily action to become almost automatic varies hugely between people, from 18 to 254 days. " +
      "Reviews of studies on health habits put the middle at about 59–66 days. " +
      "So if training still doesn't feel natural after a few weeks, that's normal; just keep showing up.",
    sources: [LALLY_2010, SINGH_2024],
    readFrom: ["habit.never_miss_twice"],
  },
  {
    topicId: "edu.habit.weekly_streak",
    titleVi: "Chuỗi tuần đạt mục tiêu",
    bodyVi:
      "Chuỗi của Forge đếm theo tuần và tha một buổi, vì chuỗi bị đứt làm người ta dễ bỏ cuộc. " +
      "Một nghiên cứu thấy người mới vào phòng gym tập ít nhất 4 buổi mỗi tuần trong 6 tuần thì hình thành thói quen tập. " +
      "Một nghiên cứu khác thấy nhìn chuỗi bị đứt làm người ta dễ bỏ cuộc hơn so với nhìn chuỗi còn nguyên. " +
      "Vì vậy chuỗi của Forge đếm theo tuần, tha một buổi mỗi tuần, và không bao giờ nhắc tới chuỗi đứt.",
    titleEn: "Weekly goal streak",
    bodyEn:
      "Forge's streak counts in weeks and forgives one workout, because a broken streak makes people more likely to quit. " +
      "One study found that new gym members who trained at least 4 times a week for 6 weeks formed a training habit. " +
      "Another found that seeing a broken streak makes people more likely to give up than seeing an unbroken one. " +
      "So Forge's streak counts in weeks, forgives one workout a week, and never mentions a broken streak.",
    sources: [KAUSHAL_2015, SILVERMAN_2023],
    readFrom: ["habit.missed_once"],
  },
  {
    topicId: "edu.habit.coping_plan",
    titleVi: "Kế hoạch dự phòng khi bận",
    bodyVi:
      "Nên có sẵn một kế hoạch cho ngày bận, ví dụ tập buổi ngắn thay vì bỏ hẳn. " +
      "Ngoài kế hoạch hành động (tập lúc nào, ở đâu), nên có kế hoạch cho trở ngại, ví dụ “nếu tan làm muộn thì tập buổi ngắn 25 phút”. " +
      "Kế hoạch cho trở ngại càng quan trọng khi đã tập được một thời gian. " +
      "Lập kế hoạch giúp vận động nhiều hơn ở mức nhỏ đến vừa, rõ hơn ở nam và khi kế hoạch được nhắc lại.",
    titleEn: "A backup plan for busy days",
    bodyEn:
      "Have a plan ready for busy days, like doing a short workout instead of skipping. " +
      "Besides an action plan (when and where you train), make a plan for obstacles, such as “if I leave work late, I do the 25-minute short workout”. " +
      "Obstacle plans matter even more once you've been training for a while. " +
      "Planning increases activity by a small to moderate amount, more so in men and when the plan is repeated.",
    sources: [SNIEHOTTA_2005, PENG_2022],
    readFrom: ["habit.if_then"],
  },
  {
    topicId: "edu.habit.tracking_feedback",
    titleVi: "Cân, ghi buổi tập và xem calo mỗi tuần để làm gì",
    bodyVi:
      "Tự theo dõi giúp nhiều nhất khi có mục tiêu và có phản hồi, nên Forge gộp cả ba vào một vòng mỗi tuần. " +
      "Tự theo dõi đi cùng mục tiêu và phản hồi hiệu quả hơn tự theo dõi một mình. " +
      "Trong các chương trình giảm cân, ai tự theo dõi qua app, web hay cân điện tử càng đều thì thường giảm cân càng nhiều. " +
      "Đó là vòng của Forge: cân, ghi buổi tập, rồi mỗi thứ Hai xem lại calo của tuần để nhận phản hồi.",
    titleEn: "Why weigh in, log workouts and check calories weekly",
    bodyEn:
      "Self-tracking helps most with a goal and feedback, so Forge combines all three into one weekly loop. " +
      "Self-tracking paired with goals and feedback works better than self-tracking alone. " +
      "In weight-loss programs, people who track more consistently through an app, website or smart scale usually lose more. " +
      "That's Forge's loop: weigh in, log workouts, then every Monday review the week's calories to get feedback.",
    sources: [MICHIE_2009, PATEL_2021],
    readFrom: ["checkin.ai_comment"],
  },
  {
    topicId: "edu.reminder.budget",
    titleVi: "Forge chỉ nhắc khi cần",
    bodyVi:
      "Forge nhắc ít, vì lời nhắc dày đặc sẽ nhanh mất tác dụng. " +
      "Tác dụng của lời gợi ý vận động lớn nhất lúc đầu rồi giảm dần theo thời gian. " +
      "Tin nhắn có tần suất giảm dần hoặc theo từng người hiệu quả hơn tần suất cố định. " +
      "Vì vậy Forge chỉ có 3 loại nhắc, tối đa 2 lần mỗi ngày, và không nhắc từ 22:00 tới 06:00, trừ khi bạn tự đặt giờ nhắc sau khi dậy sớm hơn 06:00.",
    titleEn: "Forge only reminds you when needed",
    bodyEn:
      "Forge reminds you sparingly, because frequent reminders quickly stop working. " +
      "Activity prompts work best at first and fade over time. " +
      "Messages that taper off or adapt to the person work better than a fixed schedule. " +
      "So Forge has only 3 kinds of reminder, at most 2 a day, and none from 22:00 to 06:00, unless you set a wake-up reminder time earlier than 06:00 yourself.",
    sources: [KLASNJA_2019, HEAD_2013],
  },
  {
    topicId: "edu.reminder.prompts_work",
    titleVi: "App nhắc vận động có tác dụng không",
    bodyVi:
      "Có, lời nhắc giúp vận động nhiều hơn một chút, nhất là khi nhắc đúng việc của bạn. " +
      "Một tổng hợp 28 thử nghiệm ngẫu nhiên với 7.454 người lớn dùng app hoặc thiết bị đeo có tự theo dõi và phản hồi: vận động tăng ở mức nhỏ tới vừa, tương đương khoảng 1.850 bước mỗi ngày. " +
      "Nhóm có tin nhắn và có cá nhân hóa hiệu quả hơn. " +
      "Vì vậy lời nhắc của Forge dựa trên việc của chính bạn: chỉ nhắc khi hôm đó còn việc chưa làm (chưa cân, ngày tập chưa có buổi, câu hỏi tuần chưa trả lời), và nhắc tập theo giờ bạn hay tập.",
    titleEn: "Do activity reminders work?",
    bodyEn:
      "Yes, reminders nudge activity up a little, especially when they're about what you actually need to do. " +
      "A review of 28 randomized trials with 7,454 adults using apps or wearables with self-tracking and feedback: activity rose by a small to moderate amount, about 1,850 steps a day. " +
      "Groups with messages and personalization did better. " +
      "So Forge's reminders are based on your own tasks: it only reminds you when something is still undone that day (no weigh-in, no workout on a training day, the weekly question unanswered), and reminds you to train around the time you usually do.",
    sources: [LARANJO_2021],
  },
  {
    topicId: "edu.reminder.ios_install",
    titleVi: "Muốn nhận thông báo phải thêm vào Màn hình chính",
    bodyVi:
      "Trên iPhone, Forge chỉ gửi được thông báo khi bạn mở nó từ biểu tượng trên Màn hình chính. " +
      "Từ iOS 16.4, iPhone chỉ gửi thông báo cho web app đã được thêm ra Màn hình chính, và chỉ sau khi bạn bấm cho phép. " +
      "Muốn nhận nhắc nhở, hãy mở Forge từ biểu tượng trên Màn hình chính rồi bật trong Cài đặt.",
    titleEn: "Add to Home Screen to get notifications",
    bodyEn:
      "On iPhone, Forge can only send notifications when you open it from its Home Screen icon. " +
      "Since iOS 16.4, iPhone only sends notifications to web apps added to the Home Screen, and only after you allow them. " +
      "To get reminders, open Forge from its Home Screen icon, then turn them on in Settings.",
    sources: [
      forge(
        "thông báo đẩy trên iPhone chỉ chạy khi web app đã thêm ra Màn hình chính, iOS 16.4 trở lên (theo WebKit blog 2023)",
        "push notifications on iPhone only work once the web app is added to the Home Screen, iOS 16.4 and up (per the WebKit blog, 2023)",
      ),
    ],
  },
  {
    topicId: "edu.ai.why_engine",
    titleVi: "AI không tự tính số",
    bodyVi:
      "AI dễ tính sai số, nên ở Forge mọi con số do quy tắc tính, AI chỉ viết lời. " +
      "Rút ra nhận xét từ số liệu sức khỏe đòi hỏi tính toán phức tạp, việc mà AI trò chuyện thông thường hay làm sai, nên cần thêm công cụ như viết code. " +
      "Một hệ thống AI biết viết và chạy code trả lời đúng 84% câu hỏi có đáp án là con số. " +
      "Vì vậy ở Forge, mọi con số do các quy tắc đã được kiểm tra kỹ tính ra, còn AI chỉ viết lời.",
    titleEn: "The AI doesn't do the math",
    bodyEn:
      "AI easily gets numbers wrong, so in Forge every number comes from rules and the AI only writes the words. " +
      "Drawing insights from health data takes complex number reasoning, which ordinary chat AI often gets wrong, so it needs tools like writing code. " +
      "An AI system that writes and runs code got 84% of questions with numeric answers right. " +
      "So in Forge, every number is worked out by carefully tested rules, and the AI only writes the words.",
    sources: [MERRILL_2026],
    readFrom: ["checkin.ai_comment"],
  },
  {
    topicId: "edu.ai.data_sent",
    titleVi: "AI nhận dữ liệu gì",
    bodyVi:
      "Forge chỉ gửi cho AI các con số của tuần, không gửi tên hay ảnh của bạn. " +
      "Khi viết nhận xét tuần, Forge gửi: mục tiêu, trạng thái, chỉ tiêu calo, lượng calo giữ cân, thay đổi calo, cân nặng và tốc độ thay đổi cân của tuần, câu trả lời ăn so với chỉ tiêu, và số buổi tập tuần trước. " +
      "Forge cũng không gửi mã người dùng hay kế hoạch “nếu… thì…” của bạn. " +
      "Đây là chính sách của Forge, không phải bằng chứng khoa học. " +
      "Dữ liệu đi qua máy chủ trung gian của Forge tới nhà cung cấp AI. " +
      "AI hỏng hay tắt thì phần calo của tuần vẫn đủ, chỉ thiếu phần nhận xét.",
    titleEn: "What the AI receives",
    bodyEn:
      "Forge only sends the AI your numbers for the week, never your name or photos. " +
      "For the weekly note, Forge sends: your goal, status, calorie target, maintenance calories, calorie change, the week's weight and rate of change, your answer on eating vs target, and last week's workout count. " +
      "Forge also doesn't send your user ID or your “if… then…” plan. " +
      "This is Forge's policy, not scientific evidence. " +
      "Data goes through Forge's own relay server to the AI provider. " +
      "If the AI breaks or is off, the week's calories are still complete; only the note is missing.",
    sources: [
      forge(
        "chỉ gửi các con số của tuần: mục tiêu, trạng thái, chỉ tiêu, lượng calo giữ cân, thay đổi calo, cân nặng và tốc độ thay đổi cân của tuần, câu trả lời ăn so với chỉ tiêu, số buổi tập tuần trước; không gửi tên, mã người dùng, kế hoạch nếu… thì… hay ảnh",
        "only the week's numbers are sent: goal, status, target, maintenance calories, calorie change, the week's weight and rate of change, the eating-vs-target answer, last week's workout count; never your name, user ID, if… then… plan or photos",
      ),
    ],
    readFrom: ["checkin.ai_comment"],
  },
  {
    topicId: "edu.reminder.weigh_in",
    titleVi: "Nhắc cân sau khi dậy",
    bodyVi:
      "Forge chỉ nhắc cân trong 3 giờ kể từ giờ nhắc sau khi dậy (07:00 nếu bạn chưa đặt, đổi được ở Cài đặt › Nhắc nhở), và chỉ khi hôm đó bạn chưa cân. " +
      "Giờ nhắc đặt được từ 04:00 tới 20:00; Forge không nhắc sau 22:00, nên đặt sau 19:00 thì khoảng nhắc ngắn hơn 3 giờ. " +
      "Ở người đang giảm cân, ai cân đều thường giảm được nhiều hơn, và việc cân đều không gắn với trầm cảm hay lo âu. " +
      "Ai ngừng cân từ 30 ngày trở lên thì cân nặng thường tăng. " +
      "Các nghiên cứu này đều làm ở người đang giảm cân. " +
      "Khi bạn tăng cân, Forge nhắc cân để cân nặng trung bình có đủ số liệu.",
    titleEn: "Weigh-in reminder after waking",
    bodyEn:
      "Forge only reminds you to weigh in during the 3 hours from your wake-up reminder time (07:00 unless you set one, in Settings › Reminders), and only if you haven't weighed in that day. " +
      "You can set it from 04:00 to 20:00; Forge sends nothing after 22:00, so a time later than 19:00 leaves less than 3 hours. " +
      "In people losing weight, those who weigh in regularly tend to lose more, and regular weighing isn't linked to depression or anxiety. " +
      "When people stop weighing for 30 days or more, their weight usually goes up. " +
      "These studies were all in people losing weight. " +
      "When you're gaining, Forge reminds you so your average weight has enough data.",
    sources: [ZHENG_2015, VUORINEN_2021],
    readFrom: ["weight.trend"],
  },
  {
    topicId: "edu.reminder.training_day",
    titleVi: "Nhắc ngày tập",
    bodyVi:
      "Forge nhắc vào ngày tập chưa có buổi, khoảng một giờ trước giờ bạn hay tập. " +
      "Tin nhắn nhắc vận động giúp số bước mỗi ngày tăng ở mức vừa. " +
      "Forge chỉ nhắc vào ngày tập dự kiến chưa có buổi, trong 60 phút trước giờ bạn hay tập. " +
      "Sau một buổi lỡ, lời nhắc là lời mời quay lại, không trách. " +
      "Buổi tập xong khi offline mà chưa đồng bộ thì Forge chưa thấy, nên bạn có thể vẫn nhận lời nhắc.",
    titleEn: "Training day reminder",
    bodyEn:
      "Forge reminds you on a training day with no workout yet, about an hour before you usually train. " +
      "Text reminders to move raised daily steps by a moderate amount. " +
      "Forge only reminds you on a planned training day with no workout yet, within 60 minutes before your usual time. " +
      "After a missed workout, the reminder is an invitation back, not a telling-off. " +
      "A workout finished offline and not yet synced isn't visible to Forge, so you may still get the reminder.",
    sources: [
      SMITH_2020,
      forge(
        "nhắc trong 60 phút trước giờ hay tập, chỉ vào ngày tập dự kiến chưa có buổi; buổi tập offline chưa đồng bộ thì có thể vẫn được nhắc",
        "reminds within 60 minutes before your usual time, only on a planned training day with no workout yet; a workout done offline and not yet synced may still trigger it",
      ),
    ],
    readFrom: ["habit.never_miss_twice"],
  },
  {
    topicId: "edu.reminder.weekly_checkin",
    titleVi: "Nhắc xem calo tuần mới",
    bodyVi:
      "Mỗi thứ Hai, Forge nhắc bạn xem calo tuần mới một lần, trong 4 giờ kể từ giờ nhắc sau khi dậy, nếu bạn chưa trả lời câu hỏi ăn so với chỉ tiêu. " +
      "Hôm đó lời nhắc này thay cho nhắc cân, để bạn không nhận hai thông báo; như mọi lời nhắc, nó không tới sau 22:00. " +
      "Thông báo làm khả năng tự ghi trong 24 giờ tăng khoảng 4%, một mức tăng nhỏ. " +
      "Số này đo ở app cài từ kho ứng dụng; chưa có nghiên cứu về thông báo của web app trên iOS.",
    titleEn: "Weekly calorie check reminder",
    bodyEn:
      "Every Monday, Forge reminds you once to check the new week's calories, during the 4 hours from your wake-up reminder time, if you haven't answered the eating question yet. " +
      "That day it replaces the weigh-in reminder, so you don't get two notifications; like every reminder, it never comes after 22:00. " +
      "Notifications raise the chance of logging within 24 hours by about 4%, a small increase. " +
      "That figure comes from apps installed from an app store; there's no research yet on web app notifications on iOS.",
    sources: [
      BIDARGADDI_2018,
      forge(
        "thứ Hai, 4 giờ từ giờ nhắc sau khi dậy (mặc định 07:00), không sau 22:00, khi câu hỏi ăn so với chỉ tiêu chưa trả lời; thay nhắc cân của hôm đó",
        "Monday, the 4 hours from the wake-up reminder time (07:00 by default), never after 22:00, while the eating-vs-target question is unanswered; replaces that day's weigh-in reminder",
      ),
    ],
    readFrom: ["checkin.intake"],
  },
];
