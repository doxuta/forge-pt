import type { RuleId } from "@forge/engine";

export interface EvidenceCard {
  ruleId: RuleId;
  titleVi: string;
  /**
   * Plain sentences ending in ".", "!" or "?". A sentence holding `{param}` is dropped by `explain`
   * when that param is missing, so every sentence without one must hold for every producer.
   */
  bodyVi: string;
  sources: Array<{
    citation: string;
    doi?: string;
    pmid?: string;
    strength: "strong" | "moderate" | "weak" | "heuristic";
  }>;
}

type Source = EvidenceCard["sources"][number];

// Citations and DOIs copied from docs/research/02-thuat-toan-dua-tren-bang-chung.md (reference list);
// the only PMID comes from docs/research/raw/training-science.md. Strength follows those documents.
const PELLAND: Source = {
  citation: "Pelland JC et al. 2026, Sports Med",
  doi: "10.1007/s40279-025-02344-w",
  strength: "moderate",
};
const ROBINSON: Source = {
  citation: "Robinson ZP et al. 2024, Sports Med",
  doi: "10.1007/s40279-024-02069-2",
  strength: "moderate",
};
const HALPERIN: Source = {
  citation: "Halperin I et al. 2022, Sports Med",
  doi: "10.1007/s40279-021-01559-x",
  strength: "moderate",
};
const HELMS: Source = {
  citation: "Helms ER et al. 2018, Front Physiol",
  doi: "10.3389/fphys.2018.00247",
  strength: "weak",
};
const PLOTKIN: Source = {
  citation: "Plotkin D et al. 2022, PeerJ",
  doi: "10.7717/peerj.14142",
  strength: "moderate",
};
const REYNOLDS: Source = {
  citation: "Reynolds JM et al. 2006, J Strength Cond Res",
  doi: "10.1519/R-15304.1",
  strength: "moderate",
};
const BELL: Source = {
  citation: "Bell L et al. 2023, Sports Med Open (đồng thuận Delphi)",
  doi: "10.1186/s40798-023-00633-0",
  strength: "weak",
};
const BOSQUET: Source = {
  citation: "Bosquet L et al. 2013, Scand J Med Sci Sports",
  doi: "10.1111/sms.12047",
  strength: "moderate",
};
const HAUGEN: Source = {
  citation: "Haugen ME et al. 2023, BMC Sports Sci Med Rehabil",
  doi: "10.1186/s13102-023-00713-4",
  strength: "moderate",
};
const RIEBE: Source = {
  citation: "Riebe D et al. 2015, Med Sci Sports Exerc (sàng lọc ACSM)",
  doi: "10.1249/MSS.0000000000000664",
  strength: "strong",
};
const SILBERNAGEL: Source = {
  citation: "Silbernagel KG et al. 2007, Am J Sports Med",
  doi: "10.1177/0363546506298279",
  strength: "moderate",
};
const SCHUMANN: Source = {
  citation: "Schumann M et al. 2022, Sports Med",
  doi: "10.1007/s40279-021-01587-7",
  pmid: "34757594",
  strength: "moderate",
};
const GRGIC: Source = {
  citation: "Grgic J et al. 2020, Sports Med Open",
  doi: "10.1186/s40798-020-00260-z",
  pmid: "32681399",
  strength: "moderate",
};
const MURPHY: Source = {
  citation: "Murphy C, Koehler K 2022, Scand J Med Sci Sports",
  doi: "10.1111/sms.14075",
  pmid: "34623696",
  strength: "moderate",
};
const GARTHE_2011: Source = {
  citation: "Garthe I et al. 2011, Int J Sport Nutr Exerc Metab",
  doi: "10.1123/ijsnem.21.2.97",
  pmid: "21558571",
  strength: "moderate",
};
const forge = (what: string): Source => ({
  citation: `Ngưỡng tự đặt của Forge: ${what}`,
  strength: "heuristic",
});

const BY_RULE: Record<RuleId, Omit<EvidenceCard, "ruleId">> = {
  "calibration.first_set": {
    titleVi: "Hiệu chỉnh mức tạ",
    bodyVi:
      "Forge ước tính sức của bạn ở bài này bằng 1RM ước tính (e1RM), tức mức tạ tối đa bạn nâng được 1 lần. " +
      "e1RM tính theo công thức Epley từ mức tạ và số lần, cộng thêm số lần bạn ghi là còn dư (RIR). " +
      "Dữ liệu lấy từ mức tạ bạn khai báo hoặc từ hiệp hiệu chỉnh, là hiệp bạn tập với mức tạ tự chọn và dừng khi còn dư vài lần. " +
      "Công thức chỉ đáng tin với hiệp không quá 10–12 lần tính tới lúc hết sức. " +
      "Ước tính gần nhất của bạn: e1RM khoảng {e1rm} kg. " +
      "Người tập thường đoán RIR lệch khoảng 1 lần, nên Forge chỉnh dần mức tạ theo số liệu bạn ghi.",
    sources: [REYNOLDS, HALPERIN],
  },
  "progression.double": {
    titleVi: "Tăng tạ",
    bodyVi:
      "Lần trước mọi hiệp đều chạm đỉnh dải số lần mà vẫn còn dư đủ RIR mục tiêu. " +
      "Vì vậy buổi này tăng một bước tạ nhỏ nhất mà dụng cụ cho phép. " +
      "Mức tạ tăng từ {from} kg lên {to} kg. " +
      "Đây là tăng tải kép (double progression): tăng số lần trong dải trước, chạm đỉnh dải thì mới tăng tạ. " +
      "Tăng số lần và tăng tạ đều là cách tăng tải có bằng chứng.",
    sources: [PLOTKIN],
  },
  "progression.reps_first": {
    titleVi: "Tăng số lần trước",
    bodyVi:
      "Lần trước mọi hiệp đều chạm đỉnh dải số lần mà vẫn còn dư đủ RIR mục tiêu. " +
      "Bước tạ nhỏ nhất của bài này lớn hơn 10% mức tạ đang dùng, nên buổi này giữ tạ và tăng số lần trước. " +
      "Đỉnh dải mới là {reps} lần. " +
      "Khi đỉnh dải đã cao hơn dải gốc 3 lần, Forge mới tăng tạ. " +
      "Một thử nghiệm 8 tuần cho thấy tăng số lần giúp cơ phát triển tương đương tăng tạ.",
    sources: [PLOTKIN, forge("tăng số lần trước khi bước tạ lớn hơn 10%, tối đa 3 lần")],
  },
  "progression.decrease": {
    titleVi: "Giảm tạ",
    bodyVi:
      "Hai buổi liền, phần lớn hiệp của bài này chưa đạt đáy dải số lần. " +
      "Vì vậy buổi này giảm tạ khoảng 5% để bạn tập lại đủ số lần. " +
      "Mức tạ giảm từ {from} kg xuống {to} kg. " +
      "Khi lại chạm đỉnh dải, Forge tăng tạ trở lại như bình thường.",
    sources: [forge("giảm 5% sau 2 buổi liền hụt dải số lần")],
  },
  "autoreg.adjust": {
    titleVi: "Chỉnh tạ trong buổi",
    bodyVi:
      "RIR thực tế của hiệp vừa rồi lệch mục tiêu từ 2 lần trở lên, nên hiệp sau được chỉnh tạ. " +
      "Mỗi lần lệch tương ứng khoảng 2,5% mức tạ, tính tối đa 4 lần lệch. " +
      "Forge chỉ chỉnh với hiệp không quá 12 lần, vì ở hiệp dài RIR khó đoán đúng hơn. " +
      "Tự điều chỉnh tạ theo RIR cho kết quả không kém tập theo % 1RM cố định.",
    sources: [HELMS, forge("2,5% mỗi lần lệch RIR")],
  },
  "volume.band": {
    titleVi: "Khối lượng tập mỗi tuần",
    bodyVi:
      "Lần này nhóm cơ {muscle} bị bớt ít nhất 1 set vì buổi tập được cắt cho vừa thời gian. " +
      "Forge đếm khối lượng mỗi tuần bằng set phân số: bài tác động chính vào nhóm cơ tính 1 set, tác động phụ tính 0,5 set. " +
      "Mỗi nhóm cơ được giữ trong dải theo trình độ: người mới 6–10, trung cấp 10–16, nâng cao 12–20 set mỗi tuần. " +
      "Tập nhiều set hơn thường giúp cơ phát triển hơn, nhưng lợi ích giảm dần.",
    sources: [PELLAND],
  },
  "time.boxed": {
    titleVi: "Gọn theo thời gian",
    bodyVi:
      "Buổi tập dự kiến dài hơn số phút bạn có, nên Forge cắt bớt cho vừa. " +
      "Thứ tự cắt cố định: bớt bật nhảy, bớt set ở bài bổ trợ rồi bài phụ, bỏ bài bổ trợ, rồi mới bớt set bài chính, sau cùng bỏ hẳn bật nhảy. " +
      "Mỗi lần chỉ cắt một chỗ và dừng ngay khi vừa thời gian.",
    sources: [forge("thứ tự cắt buổi tập cho vừa thời gian")],
  },
  "plyo.block": {
    titleVi: "Bật nhảy đầu buổi",
    bodyVi:
      "Bài bật nhảy (plyometrics) đặt ở đầu buổi thân dưới, khi cơ còn khỏe, với liều thấp đến vừa: vài hiệp ngắn, mỗi hiệp 3–5 lần. " +
      "Forge xếp bật nhảy tối đa 2 buổi mỗi tuần. " +
      "Hiệp bật nhảy không có mức tạ và không tính RIR.",
    sources: [forge("liều bật nhảy và tối đa 2 buổi mỗi tuần")],
  },
  "plyo.skipped": {
    titleVi: "Hôm nay không bật nhảy",
    bodyVi:
      "Buổi thân dưới này không có bài bật nhảy. " +
      "Forge bỏ bật nhảy khi tuần này đã đủ 2 buổi có bật nhảy, khi đèn hồi phục đỏ, khi chưa qua 24 giờ sau một buổi thể thao nặng, khi bạn đang tập ở cường độ vừa theo kết quả sàng lọc, hoặc khi nhóm cơ liên quan đang được đánh dấu đau, hoặc khi không có bài bật nhảy phù hợp với dụng cụ. " +
      "Khi tập kết hợp với thể thao sức bền, sức bật là phần dễ bị ảnh hưởng nhất.",
    sources: [SCHUMANN, forge("tối đa 2 buổi bật nhảy mỗi tuần, nghỉ 24 giờ sau thể thao")],
  },
  "sport.no_heavy_lower": {
    titleVi: "Tránh buổi chân sau thể thao",
    bodyVi:
      "Buổi thể thao nặng gần nhất của bạn mới cách đây khoảng {hours} giờ. " +
      "Forge tránh buổi chân nặng trong 24 giờ sau một trận đấu hoặc một lần chạy dài, nên hôm nay tập buổi khác. " +
      "Buổi {skipped} vẫn giữ lượt và sẽ quay lại ở lần tập sau khi đã qua 24 giờ. " +
      "Tập sức bền cùng giai đoạn với tập tạ hầu như không làm giảm sức mạnh tối đa hay sự phát triển của cơ, nhưng làm giảm sức bật, rõ nhất khi hai buổi tập sát nhau.",
    sources: [SCHUMANN, forge("tránh buổi chân nặng 24 giờ sau thể thao")],
  },
  "deload.scheduled": {
    titleVi: "Tuần giảm tải theo lịch",
    bodyVi:
      "Đã đến tuần giảm tải theo lịch: người mới sau mỗi 8 tuần, trung cấp sau mỗi 6 tuần, nâng cao sau mỗi 5 tuần. " +
      "Tuần này giữ nguyên bài, không tăng tạ, bớt khoảng 40% số set và để dư thêm 2 RIR (ít nhất RIR 3). " +
      "Giảm tải giúp bớt mệt mỏi tích lũy cả về thể chất lẫn tinh thần, để các tuần sau tập tốt hơn.",
    sources: [BELL, forge("giảm tải sau 8, 6 hoặc 5 tuần theo trình độ")],
  },
  "deload.reactive": {
    titleVi: "Giảm tải sớm",
    bodyVi:
      "Ít nhất 2 bài chính của bạn đang chững lại, kèm đau khớp hoặc mệt nhiều, nên Forge cho giảm tải sớm hơn lịch. " +
      "Tuần này giữ nguyên bài, không tăng tạ, bớt khoảng 40% số set và để dư thêm 2 RIR (ít nhất RIR 3). " +
      "Giảm tải có thể lên lịch trước hoặc kích hoạt theo tình trạng của người tập.",
    sources: [BELL, forge("giảm tải sớm khi 2 bài chính chững kèm đau hoặc mệt")],
  },
  "stall.detected": {
    titleVi: "Bài này đang chững",
    bodyVi:
      "Bài này đang chững: e1RM không tăng được 1% qua ít nhất 3 lần tập gần nhất, trong 14 ngày trở lên, dù bạn tập đủ ít nhất 80% số buổi. " +
      "Khi bài bị chững, Forge trước tiên giảm tạ 10% rồi tập lên lại. Nếu bài vẫn chững, Forge đổi sang một biến thể khác của bài. " +
      "Khi bạn đang giảm cân, e1RM đi ngang được tính là giữ sức tốt, nên Forge không giảm tạ hay đổi bài vì lý do đó. " +
      "Forge chỉ giảm tạ 10% khi cả 3 lần tập gần nhất đều thấp hơn mức thường đạt trước đó (trung vị) ít nhất 5%, và không đổi bài. " +
      "1RM đo lại thường lệch khoảng 4%, nên mức giảm nhỏ hơn có thể chỉ là nhiễu. " +
      "Khi ít nhất 2 bài chính chững cùng lúc, kèm đau khớp hoặc mệt nhiều, Forge có thể cho giảm tải sớm hơn lịch. " +
      "Hãy để ý cả giấc ngủ và ăn uống, vì hồi phục kém cũng làm bài chững.",
    sources: [
      GRGIC,
      forge(
        "chững khi e1RM tăng dưới 1% qua 3 lần tập trong 14 ngày; khi giảm cân chỉ giảm tạ 10% khi 3 lần tập liền đều thấp hơn trung vị các lần tập trước đó từ 5%, không đổi bài",
      ),
    ],
  },
  "break.return": {
    titleVi: "Quay lại sau thời gian nghỉ",
    bodyVi:
      "Bạn đã nghỉ {days} ngày kể từ buổi tập trước. " +
      "Sức mạnh giảm dần theo thời gian nghỉ, nên Forge cho quay lại nhẹ hơn. " +
      "Nghỉ từ 14 ngày: giảm tạ 10% và để dư thêm 1 RIR trong 1 tuần. " +
      "Nghỉ từ 28 ngày: giảm tạ 20%, bớt 30% số set và để dư thêm 1 RIR trong 2 tuần. " +
      "Nghỉ từ 90 ngày: bắt đầu lại như người mới, với hiệp hiệu chỉnh. " +
      "Các bài còn mức tạ cũ được tập ở khoảng {loadFactor} mức đó.",
    sources: [BOSQUET, forge("mốc 14, 28, 90 ngày và mức giảm tạ, giảm set")],
  },
  "pain.light": {
    titleVi: "Đèn giao thông cho cơn đau",
    bodyVi:
      "Bạn đã ghi mức đau {pain}/10 ở bài này. " +
      "Nhóm cơ {muscle} đang được đánh dấu đau và không còn bài thay thế phù hợp, nên buổi này bỏ bài tác động chính vào nhóm cơ đó. " +
      "Forge đọc mức đau theo đèn giao thông: 0–2 là xanh, tập tiếp. " +
      "3–5 là vàng: vẫn tập nếu sáng hôm sau hết đau, nhưng giữ tạ, không tăng. " +
      "Trên 5, sáng hôm sau đau hơn, hoặc đau tăng dần qua các tuần là đỏ. " +
      "Sau một buổi có mức đau từ 3 trở lên, buổi kế tiếp Forge giữ nguyên tạ bài đó thay vì tăng. " +
      "Mức đau trên 5 còn đánh dấu nhóm cơ chính của bài trong 7 ngày, và các buổi sau chọn bài không tác động chính vào nhóm cơ đó. " +
      "Ngay trong buổi tập, Forge không tự giảm tạ hay đổi bài: khi đỏ, bạn nên giảm tạ (nút Giảm 10%) hoặc bấm Đổi bài, và đi khám chuyên môn nếu vẫn đau. " +
      "Trong một thử nghiệm về đau gân Achilles, tiếp tục vận động có theo dõi đau cho kết quả không kém nghỉ hẳn.",
    sources: [SILBERNAGEL],
  },
  "swap.ranked": {
    titleVi: "Bài thay thế",
    bodyVi:
      "Các bài thay thế được xếp theo độ giống bài gốc: cùng kiểu chuyển động, cùng nhóm cơ chính và cơ phụ, độ khó kỹ thuật tương đương. " +
      "Forge chỉ đề xuất bài có dụng cụ ở phòng tập của bạn và không tác động chính vào nhóm cơ đang đau. " +
      "Tạ tự do và máy giúp cơ phát triển tương đương, nhưng sức mạnh gắn với từng bài, nên khi đổi bài Forge tính lại mức tạ.",
    sources: [HAUGEN],
  },
  "readiness.adjusted": {
    titleVi: "Điều chỉnh theo hồi phục",
    bodyVi:
      "Đèn hồi phục hôm nay không xanh, nên buổi tập nhẹ hơn kế hoạch. " +
      "Đèn vàng: bớt khoảng 20% số set, bài chính giữ ít nhất 2 set. " +
      "Đèn đỏ: tập như tuần giảm tải, bớt khoảng 40% số set, để dư thêm 2 RIR và không bật nhảy. " +
      "Đèn được tính từ check-in sáng, so với mức thường ngày của chính bạn.",
    sources: [forge("mức giảm set theo đèn hồi phục")],
  },
  "equipment.missing": {
    titleVi: "Thiếu dụng cụ",
    bodyVi:
      "Không còn bài phù hợp với dụng cụ của bạn ở vị trí này, nên buổi này bỏ qua phần đó. " +
      "Nếu thiếu dụng cụ, bạn có thể cập nhật danh sách dụng cụ trong hồ sơ phòng tập. " +
      "Tạ tự do và máy giúp cơ phát triển tương đương, nên bài trên máy hay bài tạ tự do đều dùng được.",
    sources: [HAUGEN],
  },
  "screening.see_doctor": {
    titleVi: "Nên hỏi ý kiến bác sĩ",
    bodyVi:
      "Theo câu trả lời sàng lọc, bạn nên hỏi ý kiến bác sĩ trước khi tập. " +
      "Forge sàng lọc theo logic của ACSM 2015: có triệu chứng như đau ngực, khó thở bất thường, chóng mặt hoặc ngất, hoặc có bệnh tim mạch, chuyển hóa, thận mà chưa tập đều, thì cần bác sĩ đồng ý trước khi tập. " +
      "Người có bệnh đã biết, tập đều và không có triệu chứng thì tập ở cường độ vừa cho tới khi bác sĩ đồng ý tập nặng hơn. " +
      "Khi bác sĩ đã đồng ý, bạn xác nhận trong app để tập bình thường. " +
      "Forge hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế.",
    sources: [RIEBE],
  },
  "rir.target": {
    titleVi: "Mức gắng sức (RIR)",
    bodyVi:
      "Mục tiêu của bài này là RIR {rir}: dừng mỗi hiệp khi còn khoảng {rir} lần nữa mới hết sức. " +
      "Mặc định bài đa khớp nhắm RIR 2, bài đơn khớp RIR 1, và bài tạ tự do nặng giữ ít nhất RIR 2 cho an toàn. " +
      "RIR được để cao hơn khi giảm tải, khi mới quay lại sau nghỉ, ở hiệp hiệu chỉnh, hoặc khi bạn đang tập ở cường độ vừa. " +
      "Tập càng gần lúc hết sức thì cơ thường phát triển hơn, còn sức mạnh ít phụ thuộc RIR trong một dải rộng. " +
      "Với bài có tạ, Forge cần bạn chọn số lần còn lại ở mỗi hiệp, vì đó là số Forge dùng để chỉnh tạ cho hiệp sau và buổi sau.",
    sources: [ROBINSON],
  },
  "progress.cut_expectation": {
    titleVi: "Giảm cân mà vẫn giữ sức",
    bodyVi:
      "Murphy 2022: thâm hụt khoảng 500 kcal/ngày làm mất mức tăng khối nạc khi tập tạ, nhưng sức mạnh vẫn tăng tương đương. " +
      "Garthe 2011: nhóm giảm khoảng 0,7%/tuần tăng khối nạc khoảng 2%, nhóm giảm khoảng 1%/tuần thì không. " +
      "Giữ được mức tạ là kết quả tốt. " +
      "Vì vậy khi bạn đang giảm cân, Forge không giảm tạ hay đổi bài chỉ vì e1RM đi ngang. " +
      "Tốc độ giảm mục tiêu của bạn là {rate}% cân nặng mỗi tuần.",
    sources: [MURPHY, GARTHE_2011],
  },
};

/** One evidence card per rule id (the Record type makes a missing or extra rule a compile error). */
export const CARDS: readonly EvidenceCard[] = Object.entries(BY_RULE).map(([ruleId, card]) => ({
  ruleId: ruleId as RuleId,
  ...card,
}));
