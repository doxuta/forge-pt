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
      "Thời gian để một việc làm hằng ngày trở nên gần như tự động khác nhau nhiều giữa người với người, từ 18 tới 254 ngày. " +
      "Tổng hợp các nghiên cứu về thói quen sức khỏe cho mức giữa khoảng 59–66 ngày. " +
      "Vì vậy sau vài tuần mà việc đi tập vẫn chưa thấy tự nhiên là bình thường; cứ tập đều là được.",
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
      "Vì vậy Forge chỉ có 3 loại nhắc, tối đa 2 lần mỗi ngày, và không nhắc từ 21:00 tới 06:00.",
    sources: [KLASNJA_2019, HEAD_2013],
  },
  {
    topicId: "edu.reminder.prompts_work",
    titleVi: "App nhắc vận động có tác dụng không",
    bodyVi:
      "Có, lời nhắc giúp vận động nhiều hơn một chút, nhất là khi nhắc đúng việc của bạn. " +
      "Một tổng hợp 28 thử nghiệm ngẫu nhiên với 7.454 người lớn dùng app hoặc thiết bị đeo có tự theo dõi và phản hồi: vận động tăng ở mức nhỏ tới vừa (hệ số 0,35), tương đương khoảng 1.850 bước mỗi ngày. " +
      "Nhóm có tin nhắn và có cá nhân hóa hiệu quả hơn. " +
      "Vì vậy lời nhắc của Forge dựa trên việc của chính bạn: chỉ nhắc khi hôm đó còn việc chưa làm (chưa cân, ngày tập chưa có buổi, câu hỏi tuần chưa trả lời), và nhắc tập theo giờ bạn hay tập.",
    sources: [LARANJO_2021],
  },
  {
    topicId: "edu.reminder.ios_install",
    titleVi: "Muốn nhận thông báo phải thêm vào Màn hình chính",
    bodyVi:
      "Trên iPhone, Forge chỉ gửi được thông báo khi bạn mở nó từ biểu tượng trên Màn hình chính. " +
      "Từ iOS 16.4, iPhone chỉ gửi thông báo cho web app đã được thêm ra Màn hình chính, và chỉ sau khi bạn bấm cho phép. " +
      "Muốn nhận nhắc nhở, hãy mở Forge từ biểu tượng trên Màn hình chính rồi bật trong Cài đặt.",
    sources: [
      forge(
        "thông báo đẩy trên iPhone chỉ chạy khi web app đã thêm ra Màn hình chính, iOS 16.4 trở lên (theo WebKit blog 2023)",
      ),
    ],
  },
  {
    topicId: "edu.ai.why_engine",
    titleVi: "AI không tự tính số",
    bodyVi:
      "AI dễ tính sai số, nên ở Forge mọi con số do quy tắc tính, AI chỉ viết lời. " +
      "Rút ra nhận xét từ số liệu sức khỏe cần suy luận số phức tạp, việc khó với AI trò chuyện thông thường nên cần công cụ như viết code. " +
      "Một hệ thống có viết và chạy code đạt 84% đúng ở câu hỏi có đáp án số. " +
      "Vì vậy ở Forge, mọi con số do các quy tắc đã được kiểm tra kỹ tính ra, còn AI chỉ viết lời.",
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
    sources: [
      forge(
        "chỉ gửi các con số của tuần: mục tiêu, trạng thái, chỉ tiêu, lượng calo giữ cân, thay đổi calo, cân nặng và tốc độ thay đổi cân của tuần, câu trả lời ăn so với chỉ tiêu, số buổi tập tuần trước; không gửi tên, mã người dùng, kế hoạch nếu… thì… hay ảnh",
      ),
    ],
    readFrom: ["checkin.ai_comment"],
  },
  {
    topicId: "edu.reminder.weigh_in",
    titleVi: "Nhắc cân buổi sáng",
    bodyVi:
      "Forge chỉ nhắc cân từ 07:00 tới 10:00, và chỉ khi hôm đó bạn chưa cân. " +
      "Ở người đang giảm cân, cân đều đi kèm giảm cân nhiều hơn và không đi kèm trầm cảm hay lo âu. " +
      "Trong những đợt ngừng cân từ 30 ngày trở lên, cân thường tăng. " +
      "Các bằng chứng này đều ở người giảm cân. " +
      "Khi bạn tăng cân, Forge nhắc cân để cân nặng trung bình có đủ số liệu.",
    sources: [ZHENG_2015, VUORINEN_2021],
    readFrom: ["weight.trend"],
  },
  {
    topicId: "edu.reminder.training_day",
    titleVi: "Nhắc ngày tập",
    bodyVi:
      "Forge nhắc vào ngày tập chưa có buổi, khoảng một giờ trước giờ bạn hay tập. " +
      "Tin nhắn nhắc vận động làm số bước mỗi ngày tăng ở mức vừa (d = 0,38). " +
      "Forge chỉ nhắc vào ngày tập dự kiến chưa có buổi, trong 60 phút trước giờ bạn hay tập. " +
      "Sau một buổi lỡ, lời nhắc là lời mời quay lại, không trách. " +
      "Buổi tập xong khi offline mà chưa đồng bộ thì Forge chưa thấy, nên bạn có thể vẫn nhận lời nhắc.",
    sources: [
      SMITH_2020,
      forge(
        "nhắc trong 60 phút trước giờ hay tập, chỉ vào ngày tập dự kiến chưa có buổi; buổi tập offline chưa đồng bộ thì có thể vẫn được nhắc",
      ),
    ],
    readFrom: ["habit.never_miss_twice"],
  },
  {
    topicId: "edu.reminder.weekly_checkin",
    titleVi: "Nhắc xem calo tuần mới",
    bodyVi:
      "Mỗi thứ Hai, Forge nhắc bạn xem calo tuần mới một lần, từ 07:00 tới 11:00, nếu bạn chưa trả lời câu hỏi ăn so với chỉ tiêu. " +
      "Hôm đó lời nhắc này thay cho nhắc cân, để bạn không nhận hai thông báo. " +
      "Thông báo làm khả năng tự ghi trong 24 giờ tăng khoảng 4%, một mức tăng nhỏ. " +
      "Số này đo ở app cài từ kho ứng dụng; chưa có nghiên cứu về thông báo của web app trên iOS.",
    sources: [
      BIDARGADDI_2018,
      forge(
        "thứ Hai 07:00–11:00 khi câu hỏi ăn so với chỉ tiêu chưa trả lời; thay nhắc cân của hôm đó",
      ),
    ],
    readFrom: ["checkin.intake"],
  },
];
