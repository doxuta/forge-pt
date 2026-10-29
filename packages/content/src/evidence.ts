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

export type Source = EvidenceCard["sources"][number];

// Citations and DOIs copied from docs/research/02-thuat-toan-dua-tren-bang-chung.md (reference list);
// the only Part 1 PMID comes from docs/research/raw/training-science.md. Part 2 sources come from the
// research 02 reference list and from docs/research/raw/part2-evidence.md, each DOI checked against
// Crossref (title, first author, year) and PubMed (PMID) on 2026-10-28. Strength follows those documents.
export const PELLAND: Source = {
  citation: "Pelland JC et al. 2026, Sports Med",
  doi: "10.1007/s40279-025-02344-w",
  pmid: "41343037",
  strength: "moderate",
};
export const ROBINSON: Source = {
  citation: "Robinson ZP et al. 2024, Sports Med",
  doi: "10.1007/s40279-024-02069-2",
  pmid: "38970765",
  strength: "moderate",
};
export const HALPERIN: Source = {
  citation: "Halperin I et al. 2022, Sports Med",
  doi: "10.1007/s40279-021-01559-x",
  pmid: "34542869",
  strength: "moderate",
};
export const HELMS: Source = {
  citation: "Helms ER et al. 2018, Front Physiol",
  doi: "10.3389/fphys.2018.00247",
  pmid: "29628895",
  strength: "weak",
};
export const PLOTKIN: Source = {
  citation: "Plotkin D et al. 2022, PeerJ",
  doi: "10.7717/peerj.14142",
  pmid: "36199287",
  strength: "moderate",
};
export const REYNOLDS: Source = {
  citation: "Reynolds JM et al. 2006, J Strength Cond Res",
  doi: "10.1519/R-15304.1",
  pmid: "16937972",
  strength: "moderate",
};
export const BELL: Source = {
  citation: "Bell L et al. 2023, Sports Med Open (đồng thuận Delphi)",
  doi: "10.1186/s40798-023-00633-0",
  pmid: "37730925",
  strength: "weak",
};
export const BOSQUET: Source = {
  citation: "Bosquet L et al. 2013, Scand J Med Sci Sports",
  doi: "10.1111/sms.12047",
  pmid: "23347054",
  strength: "moderate",
};
export const HAUGEN: Source = {
  citation: "Haugen ME et al. 2023, BMC Sports Sci Med Rehabil",
  doi: "10.1186/s13102-023-00713-4",
  pmid: "37582807",
  strength: "moderate",
};
export const RIEBE: Source = {
  citation: "Riebe D et al. 2015, Med Sci Sports Exerc (sàng lọc ACSM)",
  doi: "10.1249/MSS.0000000000000664",
  pmid: "26473759",
  strength: "strong",
};
export const SILBERNAGEL: Source = {
  citation: "Silbernagel KG et al. 2007, Am J Sports Med",
  doi: "10.1177/0363546506298279",
  pmid: "17307888",
  strength: "moderate",
};
export const SCHUMANN: Source = {
  citation: "Schumann M et al. 2022, Sports Med",
  doi: "10.1007/s40279-021-01587-7",
  pmid: "34757594",
  strength: "moderate",
};
export const MIFFLIN: Source = {
  citation: "Mifflin MD et al. 1990, Am J Clin Nutr",
  doi: "10.1093/ajcn/51.2.241",
  pmid: "2305711",
  strength: "strong",
};
export const NNR_2023: Source = {
  citation: "Cloetens L, Ellegård L 2023, Food Nutr Res (NNR 2023)",
  doi: "10.29219/fnr.v67.10233",
  pmid: "38084151",
  strength: "moderate",
};
export const HELMS_2014: Source = {
  citation: "Helms ER et al. 2014, J Int Soc Sports Nutr",
  doi: "10.1186/1550-2783-11-20",
  pmid: "24864135",
  strength: "moderate",
};
export const JENSEN_2014: Source = {
  citation: "Jensen MD et al. 2014, Circulation (AHA/ACC/TOS 2013)",
  doi: "10.1161/01.cir.0000437739.71477.ee",
  pmid: "24222017",
  strength: "strong",
};
export const MORTON_2018: Source = {
  citation: "Morton RW et al. 2018, Br J Sports Med",
  doi: "10.1136/bjsports-2017-097608",
  pmid: "28698222",
  strength: "strong",
};
export const LONGLAND_2016: Source = {
  citation: "Longland TM et al. 2016, Am J Clin Nutr",
  doi: "10.3945/ajcn.115.119339",
  pmid: "26817506",
  strength: "moderate",
};
export const THOMAS_2016: Source = {
  citation: "Thomas DT et al. 2016, Med Sci Sports Exerc (ACSM/AND/DC)",
  doi: "10.1249/MSS.0000000000000852",
  pmid: "26891166",
  strength: "strong",
};
export const KDIGO_2024: Source = {
  citation: "KDIGO 2024 CKD guideline, Kidney Int",
  doi: "10.1016/j.kint.2023.10.018",
  pmid: "38490803",
  strength: "strong",
};
export const TURICCHI: Source = {
  citation: "Turicchi J et al. 2020, PLoS One",
  doi: "10.1371/journal.pone.0232152",
  pmid: "32353079",
  strength: "moderate",
};
export const BHUTANI: Source = {
  citation: "Bhutani S et al. 2017, Physiol Rep",
  doi: "10.14814/phy2.13336",
  pmid: "28676555",
  strength: "weak",
};
export const HALL_CHOW: Source = {
  citation: "Hall KD, Chow CC 2011, Am J Clin Nutr",
  doi: "10.3945/ajcn.111.014399",
  pmid: "21562087",
  strength: "moderate",
};
export const THOMAS_2014: Source = {
  citation: "Thomas DM et al. 2014, Am J Clin Nutr",
  doi: "10.3945/ajcn.113.079822",
  pmid: "25080458",
  strength: "weak",
};
export const HALL_2011: Source = {
  citation: "Hall KD et al. 2011, Lancet",
  doi: "10.1016/S0140-6736(11)60812-X",
  pmid: "21872751",
  strength: "moderate",
};
export const KRAEMER: Source = {
  citation: "Kraemer WJ, Ratamess NA 2004, Med Sci Sports Exerc",
  doi: "10.1249/01.MSS.0000121945.36635.61",
  pmid: "15064596",
  strength: "weak",
};
export const GRGIC: Source = {
  citation: "Grgic J et al. 2020, Sports Med Open",
  doi: "10.1186/s40798-020-00260-z",
  pmid: "32681399",
  strength: "moderate",
};
export const LATELLA: Source = {
  citation: "Latella C et al. 2020, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000003657",
  pmid: "32865942",
  strength: "weak",
};
export const BENITO: Source = {
  citation: "Benito PJ et al. 2020, Int J Environ Res Public Health",
  doi: "10.3390/ijerph17041285",
  pmid: "32079265",
  strength: "moderate",
};
export const HELMS_2023: Source = {
  citation: "Helms ER et al. 2023, Sports Med Open",
  doi: "10.1186/s40798-023-00651-y",
  pmid: "37914977",
  strength: "weak",
};
export const MURPHY: Source = {
  citation: "Murphy C, Koehler K 2022, Scand J Med Sci Sports",
  doi: "10.1111/sms.14075",
  pmid: "34623696",
  strength: "moderate",
};
export const GARTHE_2011: Source = {
  citation: "Garthe I et al. 2011, Int J Sport Nutr Exerc Metab",
  doi: "10.1123/ijsnem.21.2.97",
  pmid: "21558571",
  strength: "moderate",
};
export const TRAN_2026: Source = {
  citation: "Tran et al. 2026, J ASEAN Fed Endocr Soc (QĐ 2892/QĐ-BYT)",
  doi: "10.15605/jafes.041.02.5583",
  pmid: "42802762",
  strength: "moderate",
};
export const SATTAR_2026: Source = {
  citation: "Sattar et al. 2026, J Endocrinol Invest (khung WHtR của NICE)",
  doi: "10.1007/s40618-026-02883-7",
  pmid: "42082865",
  strength: "moderate",
};
// Part 4 sources: docs/research/raw/part4-habit-evidence.md and part4-evidence-library.md. Each DOI
// re-checked on Crossref (first author, year, journal, title) and each PMID on PubMed (esearch by
// DOI) on 2026-10-29; "no PMID" means PubMed has no record for that DOI.
export const MICHIE_2009: Source = {
  citation: "Michie S et al. 2009, Health Psychol",
  doi: "10.1037/a0016136",
  pmid: "19916637",
  strength: "moderate",
};
export const BURKE_2022: Source = {
  citation: "Burke LE et al. 2022, Obesity (SMARTER)",
  doi: "10.1002/oby.23321",
  pmid: "34898011",
  strength: "moderate",
};
export const SILVA_2018: Source = {
  citation: "Silva MAV da et al. 2018, PLoS One",
  doi: "10.1371/journal.pone.0206294",
  pmid: "30427874",
  strength: "moderate",
};
export const BELANGER_GRAVEL_2013: Source = {
  citation: "Bélanger-Gravel A et al. 2013, Health Psychol Rev",
  doi: "10.1080/17437199.2011.560095",
  strength: "moderate",
};
export const LALLY_2010: Source = {
  citation: "Lally P et al. 2010, Eur J Soc Psychol",
  doi: "10.1002/ejsp.674",
  strength: "moderate",
};
export const ANDERBERG_2025: Source = {
  citation: "Anderberg I et al. 2025, Body Image",
  doi: "10.1016/j.bodyim.2024.101836",
  pmid: "39671845",
  strength: "weak",
};
export const MILKMAN_2021: Source = {
  citation: "Milkman KL et al. 2021, Nature",
  doi: "10.1038/s41586-021-04128-4",
  pmid: "34880497",
  strength: "moderate",
};
export const IVERSEN_2021: Source = {
  citation: "Iversen VM et al. 2021, Sports Med",
  doi: "10.1007/s40279-021-01490-1",
  pmid: "34125411",
  strength: "moderate",
};
export const SINGH_2024: Source = {
  citation: "Singh B et al. 2024, Healthcare (Basel)",
  doi: "10.3390/healthcare12232488",
  pmid: "39685110",
  strength: "weak",
};
export const KAUSHAL_2015: Source = {
  citation: "Kaushal N, Rhodes RE 2015, J Behav Med",
  doi: "10.1007/s10865-015-9640-7",
  pmid: "25851609",
  strength: "weak",
};
export const SILVERMAN_2023: Source = {
  citation: "Silverman J, Barasch A 2023, J Consum Res",
  doi: "10.1093/jcr/ucac029",
  strength: "weak",
};
export const SNIEHOTTA_2005: Source = {
  citation: "Sniehotta FF et al. 2005, Eur J Soc Psychol",
  doi: "10.1002/ejsp.258",
  strength: "weak",
};
export const PENG_2022: Source = {
  citation: "Peng S et al. 2022, Int J Environ Res Public Health",
  doi: "10.3390/ijerph19127337",
  pmid: "35742582",
  strength: "moderate",
};
export const PATEL_2021: Source = {
  citation: "Patel ML et al. 2021, Obesity",
  doi: "10.1002/oby.23088",
  pmid: "33624440",
  strength: "moderate",
};
export const KLASNJA_2019: Source = {
  citation: "Klasnja P et al. 2019, Ann Behav Med (HeartSteps)",
  doi: "10.1093/abm/kay067",
  pmid: "30192907",
  strength: "moderate",
};
export const HEAD_2013: Source = {
  citation: "Head KJ et al. 2013, Soc Sci Med",
  doi: "10.1016/j.socscimed.2013.08.003",
  pmid: "24161087",
  strength: "moderate",
};
export const SMITH_2020: Source = {
  citation: "Smith DM et al. 2020, Am J Prev Med",
  doi: "10.1016/j.amepre.2019.08.014",
  pmid: "31759805",
  strength: "moderate",
};
export const BIDARGADDI_2018: Source = {
  citation: "Bidargaddi N et al. 2018, JMIR mHealth uHealth",
  doi: "10.2196/10123",
  pmid: "30497999",
  strength: "moderate",
};
export const ZHENG_2015: Source = {
  citation: "Zheng Y et al. 2015, Obesity",
  doi: "10.1002/oby.20946",
  pmid: "25521523",
  strength: "moderate",
};
export const VUORINEN_2021: Source = {
  citation: "Vuorinen AL et al. 2021, J Med Internet Res",
  doi: "10.2196/25529",
  pmid: "34075879",
  strength: "weak",
};
export const MERRILL_2026: Source = {
  citation: "Merrill et al. 2026, Nat Commun",
  doi: "10.1038/s41467-025-67922-y",
  pmid: "41526380",
  strength: "moderate",
};
export const LARANJO_2021: Source = {
  citation: "Laranjo L et al. 2021, Br J Sports Med",
  doi: "10.1136/bjsports-2020-102892",
  pmid: "33355160",
  strength: "moderate",
};
// Not used by a Part 4 habit card; declared here so the technique and training topic batches share it.
export const BULL_2020: Source = {
  citation: "Bull FC et al. 2020, Br J Sports Med (WHO 2020)",
  doi: "10.1136/bjsports-2020-102955",
  pmid: "33239350",
  strength: "strong",
};
export const forge = (what: string): Source => ({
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
      "Forge bỏ bật nhảy khi tuần này đã đủ 2 buổi có bật nhảy, khi chưa qua 24 giờ sau một buổi thể thao nặng, khi bạn đang tập ở cường độ vừa theo kết quả sàng lọc, hoặc khi nhóm cơ liên quan đang được đánh dấu đau, hoặc khi không có bài bật nhảy phù hợp với dụng cụ. " +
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
      "Forge đọc mức đau theo đèn giao thông: 0–2 là xanh, tập tiếp. " +
      "3–5 là vàng: vẫn tập nếu sáng hôm sau hết đau, nhưng giữ tạ, không tăng. " +
      "Trên 5, sáng hôm sau đau hơn, hoặc đau tăng dần qua các tuần là đỏ. " +
      "Sau một buổi có mức đau từ 3 trở lên, buổi kế tiếp Forge giữ nguyên tạ bài đó thay vì tăng. " +
      "Mức đau trên 5 còn đánh dấu nhóm cơ chính của bài trong 7 ngày, và các buổi sau chọn bài không tác động chính vào nhóm cơ đó. " +
      "Ngay trong buổi tập, Forge không tự giảm tạ hay đổi bài: khi đỏ, bạn nên giảm tạ (nút Giảm 10%) hoặc bấm Đổi bài, và đi khám chuyên môn nếu vẫn đau. " +
      "Trong một thử nghiệm về đau gân Achilles, tiếp tục vận động có theo dõi đau cho kết quả không kém nghỉ hẳn.",
    sources: [SILBERNAGEL],
  },
  "pain.skip_muscle": {
    titleVi: "Bỏ phần đang đau",
    bodyVi:
      "Nhóm cơ {muscle} đang được đánh dấu đau, và không còn bài thay thế không dùng tới nhóm này, nên Forge bỏ phần đó của buổi. " +
      "Nhóm cơ được đánh dấu trong 7 ngày kể từ lần bạn báo đau trên 5/10 ở một hiệp. " +
      "Đây không phải lệnh nghỉ hẳn: hết 7 ngày kể từ lần báo đau, bài quay lại. " +
      "Forge chỉ bỏ đúng phần đụng tới chỗ đau, các bài còn lại của buổi vẫn tập như thường. " +
      "Trong một thử nghiệm về đau gân Achilles, tiếp tục vận động có theo dõi đau cho kết quả không kém nghỉ hẳn.",
    sources: [
      SILBERNAGEL,
      forge(
        "nhóm cơ được đánh dấu 7 ngày khi báo đau trên 5; không còn bài thay không đụng nhóm đó thì bỏ phần đó của buổi",
      ),
    ],
  },
  "swap.ranked": {
    titleVi: "Bài thay thế",
    bodyVi:
      "Các bài thay thế được xếp theo độ giống bài gốc: cùng kiểu chuyển động, cùng nhóm cơ chính và cơ phụ, độ khó kỹ thuật tương đương. " +
      "Forge chỉ đề xuất bài có dụng cụ ở phòng tập của bạn và không tác động chính vào nhóm cơ đang đau. " +
      "Tạ tự do và máy giúp cơ phát triển tương đương, nhưng sức mạnh gắn với từng bài, nên khi đổi bài Forge tính lại mức tạ.",
    sources: [HAUGEN],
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
  "energy.maintenance": {
    titleVi: "Mức duy trì",
    bodyVi:
      "Mức duy trì là lượng calo giữ cân của bạn đứng yên. " +
      "Forge ước tính nó bằng mức tiêu hao lúc nghỉ (RMR) theo công thức Mifflin-St Jeor, nhân với hệ số vận động (PAL). " +
      "NNR 2023 cộng 0,025 vào PAL cho mỗi giờ vận động vừa mỗi tuần; Forge tính giờ tập tạ là vận động vừa và giữ PAL trong khoảng 1,4–2,1. " +
      "RMR của bạn khoảng {rmr} kcal, PAL {pal}, nên ước tính ban đầu là {prior} kcal. " +
      "Ba phương trình Mifflin, Henry và Ganpule cho khoảng {low}–{high} kcal. " +
      "Mức duy trì Forge đang dùng là {kcal} kcal. " +
      "Theo NNR 2023, nhu cầu của từng người có thể lệch ít nhất 2 MJ, khoảng 480 kcal mỗi ngày. " +
      "Công thức chỉ đúng trung bình, nên Forge chỉnh lại theo xu hướng cân mỗi tuần. " +
      "Forge không cộng calo hoạt động của đồng hồ hay Apple vào chỉ tiêu ăn.",
    sources: [MIFFLIN, NNR_2023],
  },
  "energy.rate": {
    titleVi: "Tốc độ thay đổi cân",
    bodyVi:
      "Mục tiêu của bạn là {direction} khoảng {ratePct}% cân nặng mỗi tuần, tức khoảng {kgPerWeek} kg. " +
      "Tốc độ này cần chênh khoảng {balance} kcal mỗi ngày so với mức duy trì. " +
      "Helms 2014: giảm 0,5–1% cân nặng mỗi tuần giúp người tập tạ giữ cơ. " +
      "Forge giảm tối đa 1% cân nặng mỗi tuần, hoặc 0,7% khi bạn gầy; tăng tối đa 0,5% mỗi tuần, hoặc 0,25% khi bạn đã tập trên 3 năm. " +
      "Mỗi kg cân tăng hay giảm được tính khoảng 7.700 kcal. " +
      "Với mục tiêu thể trạng đẹp, chỉ tiêu bằng mức duy trì.",
    sources: [
      HELMS_2014,
      forge(
        "giảm tối đa 1% cân nặng/tuần, 0,7% khi gầy; tăng tối đa 0,5%/tuần, 0,25% khi tập trên 3 năm; 7.700 kcal mỗi kg",
      ),
    ],
  },
  "energy.caps": {
    titleVi: "Giới hạn an toàn",
    bodyVi:
      "Hướng dẫn AHA/ACC/TOS 2013 kê 1.200–1.500 kcal (nữ) và 1.500–1.800 kcal (nam) mỗi ngày cho người thừa cân đang giảm cân; Forge lấy đầu dưới làm sàn. " +
      "Sàn của bạn là {floor} kcal. " +
      "Sau các giới hạn an toàn, chỉ tiêu hôm nay chênh {gap} kcal so với mức duy trì. " +
      "Sàn luôn thắng mọi giới hạn khác. " +
      "Thâm hụt tối đa là 25% mức duy trì và không quá 750 kcal; khi bạn gầy hoặc không đặt mục tiêu giảm cân thì tối đa 500 kcal. " +
      "Ăn dư tối đa 10% mức duy trì. " +
      "Khi mức duy trì Forge học được thấp hơn ước tính theo công thức, trần thâm hụt vẫn tính theo ước tính theo công thức, để khi bạn ăn đúng chỉ tiêu thì thâm hụt không vượt trần. " +
      'Khi mức duy trì học được cao hơn ước tính, phần ăn dư cũng tính theo ước tính, trừ khi bạn đã xác nhận mức đó bằng câu trả lời "Gần đúng": khi đó phần ăn dư tính theo chính mức duy trì đó. ' +
      "Khi tăng cân, ước tính dùng cho trần ăn dư không thấp hơn ước tính ở cân lúc bắt đầu mục tiêu, nên sụt cân không kéo trần xuống. " +
      "Forge nhắc bạn khi cân giảm nhanh hơn 1,5% mỗi tuần (1,0% khi BMI dưới 20) hai tuần liền, khi chỉ tiêu nằm ở mức sàn quá 2 tuần, hoặc khi BMI dưới 20 mà vẫn giảm cân. " +
      "Với BMI dưới 18,5, Forge không đặt thâm hụt.",
    sources: [
      JENSEN_2014,
      forge(
        "thâm hụt tối đa min(25% mức duy trì; 750 kcal), đo trên mức lớn hơn giữa mức duy trì đang dùng và ước tính theo công thức; 500 kcal khi gầy hoặc không giảm cân; ăn dư tối đa 10%, đo trên mức nhỏ hơn giữa mức duy trì đang dùng và ước tính theo công thức, trừ phần mức duy trì đã được xác nhận bằng câu trả lời 'Gần đúng'; khi tăng cân, ước tính đó không thấp hơn ước tính ở cân lúc bắt đầu mục tiêu; sàn 1.500 kcal (nam), 1.200 kcal (nữ); nhắc khi giảm nhanh hơn 1,5%/tuần (1,0%/tuần khi BMI dưới 20) hai tuần liền, ở mức sàn quá 2 tuần, hoặc BMI dưới 20 mà vẫn giảm cân; BMI dưới 18,5 thì không đặt thâm hụt",
      ),
    ],
  },
  "protein.target": {
    titleVi: "Đạm mỗi ngày",
    bodyVi:
      "Hôm nay bạn cần khoảng {grams} g đạm ({gPerKg} g/kg). " +
      "Chia ít nhất 3–4 bữa, mỗi bữa khoảng {perMeal} g. " +
      "Morton 2018: lợi ích của đạm với cơ khi tập tạ chững lại ở khoảng 1,6 g/kg. " +
      "Longland 2016: khi thâm hụt nhiều, 2,4 g/kg giữ và tăng khối nạc tốt hơn 1,2 g/kg. " +
      "Mức của Forge: 1,6 g/kg khi ăn duy trì hoặc dư; 2,0 g/kg khi thâm hụt; 2,4 g/kg khi gầy và đang giảm cân. " +
      "Mức 2,4 g/kg vượt khuyến nghị dài hạn tối đa 2 g/kg của Viện Dinh dưỡng, nên Forge chỉ dùng nó khi bạn gầy và đang giảm cân. " +
      "Khi có bệnh thận, mức đạm Forge đưa ra là mức tối đa, không phải mức bắt buộc.",
    sources: [MORTON_2018, LONGLAND_2016],
  },
  "macros.split": {
    titleVi: "Béo, tinh bột, chất xơ",
    bodyVi:
      "Hôm nay: béo {fat} g, tinh bột {carb} g, chất xơ ít nhất {fiberMin} g, tốt nhất {fiber} g. " +
      "Theo đồng thuận ACSM/AND/DC (Thomas 2016), tinh bột là nhiên liệu chính cho buổi tập, còn chất béo theo khuyến nghị sức khỏe chung. " +
      "Forge đặt béo khoảng 27% năng lượng và ít nhất 0,5 g mỗi kg cân nặng; tinh bột là phần còn lại. " +
      "Chất xơ khoảng 14 g mỗi 1.000 kcal, ít nhất 21 g với nam và 18 g với nữ, hoặc 20 g và 17 g từ 50 tuổi. " +
      "Viện Dinh dưỡng khuyên tinh bột chiếm 50–65% năng lượng; khi ăn nhiều đạm để giảm cân thì phần này thường thấp hơn. " +
      "Mức béo 27% của Forge cao hơn trần 25% năng lượng mà Viện Dinh dưỡng khuyên.",
    sources: [
      THOMAS_2016,
      forge(
        "béo 27% năng lượng, tối thiểu 0,5 g/kg; tinh bột là phần còn lại; chất xơ 14 g mỗi 1.000 kcal, tối thiểu 21 g (nam), 18 g (nữ), 20/17 g từ 50 tuổi",
      ),
    ],
  },
  "safety.limits": {
    titleVi: "Giới hạn theo sức khỏe",
    bodyVi:
      "Một số câu trả lời sàng lọc làm Forge đặt giới hạn chặt hơn cho chỉ tiêu ăn. " +
      "Đang mang thai hoặc cho con bú: Forge không đặt thâm hụt calo. " +
      "Đang dùng insulin hoặc sulfonylurea: Forge giảm cân tối đa 0,25% cân nặng mỗi tuần. " +
      "Có bệnh thận: Forge giữ đạm tối đa 0,8 g mỗi kg cân nặng. " +
      "KDIGO 2024: người lớn bệnh thận mạn giai đoạn 3–5 chưa lọc máu nên giữ khoảng 0,8 g đạm mỗi kg. " +
      "Nếu đang lọc máu, hãy theo mức đạm bác sĩ dặn. " +
      'Xác nhận "Bác sĩ đã đồng ý" lúc sàng lọc chỉ dành cho tập luyện, không gỡ giới hạn khi dùng insulin hoặc sulfonylurea. ' +
      "Mức phù hợp do bác sĩ quyết định. " +
      "Forge hỗ trợ tập luyện và dinh dưỡng, không thay tư vấn y tế.",
    sources: [
      KDIGO_2024,
      forge(
        "mang thai hoặc cho con bú: không thâm hụt; insulin/sulfonylurea: giảm tối đa 0,25%/tuần; bệnh thận: đạm tối đa 0,8 g/kg",
      ),
    ],
  },
  "weight.trend": {
    titleVi: "Cân nặng xu hướng",
    bodyVi:
      "Cân xu hướng của bạn là {trendKg} kg. " +
      "Hai tuần qua bạn {direction} khoảng {rateKg} kg mỗi tuần. " +
      "Turicchi 2020: cân dao động khoảng 0,35% trong tuần, tăng cuối tuần và giảm vào ngày thường. " +
      "Vì vậy Forge làm mượt các lần cân thành cân xu hướng và tính tốc độ theo 14 ngày gần nhất, thay vì nhìn từng lần cân. " +
      "Số cân lệch nhiều so với xu hướng thì Forge hỏi lại trước khi lưu. " +
      "Cách cân: buổi sáng, sau khi đi vệ sinh, trước khi ăn, ít nhất 4 ngày mỗi tuần.",
    sources: [
      TURICCHI,
      forge(
        "làm mượt EMA α = 0,1 từ lần cân thứ 3; tốc độ theo độ dốc 14 ngày; hỏi lại số lệch quá max(2,5 kg; 3%)",
      ),
    ],
  },
  "checkin.calibrating": {
    titleVi: "Đang hiệu chỉnh",
    bodyVi:
      "Forge chưa chỉnh chỉ tiêu vì chưa đủ dữ liệu cân. " +
      "Forge bắt đầu chỉnh sớm nhất từ thứ Hai {readyFrom}. " +
      "7 ngày qua có {last7} lần cân; Forge cần ít nhất 4. " +
      "Cửa sổ có {points} lần cân; Forge cần ít nhất 8. " +
      "Dữ liệu cân mới trải {spanDays} ngày; Forge cần ít nhất 14. " +
      "Bhutani 2017: khi ăn uống ổn định, thay đổi cân sau 2 tuần có độ lệch chuẩn khoảng 1,2 kg, và phần lớn là nước và khối nạc. " +
      "Sau khi chỉ tiêu đổi lớn, Forge bỏ qua 7 ngày cân đầu; nếu bạn ngừng cân quá 7 ngày, Forge đếm lại từ đầu. " +
      "Đổi mục tiêu thì Forge hiệu chỉnh lại từ đầu.",
    sources: [
      BHUTANI,
      forge(
        "chờ đủ 14 ngày cân, ≥ 4 lần cân trong 7 ngày gần nhất và ≥ 8 lần trong cửa sổ; bỏ 7 ngày sau khi chỉ tiêu đổi lớn; khoảng trống > 7 ngày thì bắt đầu lại",
      ),
    ],
  },
  "checkin.weekly_adjust": {
    titleVi: "Chỉnh calo hằng tuần",
    bodyVi:
      "Từ thứ Hai, chỉ tiêu đổi từ {from} kcal thành {to} kcal. " +
      "Chỉ tiêu tính lại lệch dưới 50 kcal so với chỉ tiêu cũ nên Forge giữ {kept} kcal. " +
      "Qua {points} lần cân gần nhất, cân của bạn {direction} khoảng {observedKg} kg mỗi tuần; mức duy trì Forge ước tính là {maintenance} kcal. " +
      "Hall & Chow 2011: muốn ước chênh lệch năng lượng với khoảng tin cậy 95% dưới 300 kcal/ngày thì phải cân hằng ngày hơn 28 ngày, nên Forge chỉnh từng bước nhỏ. " +
      "Mỗi tuần chỉ tiêu đổi tối đa 150 kcal mỗi ngày, và Forge bỏ qua thay đổi dưới 50 kcal, trừ khi cân lệch cùng chiều hai tuần liền.",
    sources: [
      HALL_CHOW,
      forge(
        "độ dốc Huber trên cân thô 14–28 ngày; hệ số 0,4; bước tối đa ±150 kcal/ngày mỗi tuần; bỏ qua thay đổi dưới 50 kcal, trừ khi lệch cùng chiều hai tuần liền",
      ),
    ],
  },
  "checkin.intake": {
    titleVi: "Ăn so với chỉ tiêu",
    bodyVi:
      "Forge không có nhật ký ăn, nên khi chỉnh calo Forge coi như bạn ăn gần đúng chỉ tiêu. " +
      "Thomas 2014 (mô hình): cân thường chững sớm khi lượng ăn thực tế dao động quanh kế hoạch, kể cả khi đã theo khá sát. " +
      // One sentence, so it drops with {intake} on an unanswered (surplus-held) week.
      "Tuần qua bạn báo đã ăn {intake} chỉ tiêu, nên cân của tuần đó không cho biết mức duy trì thật; Forge giữ chỉ tiêu và không dùng các lần cân của tuần đó để chỉnh. " +
      'Không trả lời thì Forge coi như gần đúng, trừ một việc: khi mức duy trì học được cao hơn ước tính theo công thức, Forge chỉ cho ăn dư tối đa 10% trên ước tính đó và không nâng mức duy trì quá 15% trên ước tính, cho tới khi bạn trả lời "Gần đúng". ' +
      "Khi bạn đang tăng cân mà chỉ tiêu dừng ở trần đó, Forge không hạ chỉ tiêu và mời bạn trả lời. " +
      "Trả lời thật giúp Forge chỉnh đúng hơn; không có câu trả lời nào là sai.",
    sources: [
      THOMAS_2014,
      forge(
        "hỏi một chạm mỗi tuần; ăn ít hơn hoặc nhiều hơn chỉ tiêu thì giữ chỉ tiêu và không dùng các lần cân của tuần đó cho các lần chỉnh sau; không trả lời thì coi là gần đúng, trừ trần ăn dư (10% trên ước tính theo công thức, không theo mức duy trì học được) và mép trên (115% ước tính): vượt hai mức đó cần câu trả lời 'Gần đúng'; khi tăng cân mà chỉ tiêu dừng ở trần đó thì không hạ chỉ tiêu và mời trả lời",
      ),
    ],
  },
  "checkin.recheck": {
    titleVi: "Kiểm tra lại",
    bodyVi:
      "Ước tính theo công thức của bạn là {prior} kcal; hiện Forge giữ mức duy trì học được trong khoảng {low}–{high} kcal. " +
      "Mức duy trì học được đang dừng ở mép {edge} của khoảng này. " +
      "NNR 2023: nhu cầu của từng người có thể lệch ít nhất 2 MJ, khoảng 480 kcal mỗi ngày, so với công thức. " +
      "Mức duy trì Forge học từ xu hướng cân chỉ đúng khi bạn ăn gần đúng chỉ tiêu và cân đều. " +
      'Khoảng Forge cho phép là 85–115% ước tính theo công thức; mép trên được nâng tới mức bạn đã xác nhận bằng "Gần đúng" nếu mức đó cao hơn. ' +
      "Khi mức học được chạm mép khoảng này, Forge dừng ở mép đó, và chỉ tiêu không bị hạ thêm. " +
      "Mép dưới luôn giữ, để thâm hụt không quá tay. " +
      'Mép trên thì khác: tuần nào bạn trả lời "Gần đúng", Forge tin cân của bạn và để mức duy trì vượt mép trên. ' +
      "Lệch xa như vậy có thể do lượng ăn khác chỉ tiêu, do cân không đều, hoặc do cơ thể bạn khác công thức. " +
      "Hãy kiểm tra lại: bạn có ăn gần đúng chỉ tiêu không, và có cân buổi sáng ít nhất 4 ngày mỗi tuần không?",
    sources: [
      NNR_2023,
      forge(
        "mức duy trì học từ cân không dưới 85% ước tính theo công thức; không vượt 115% ước tính, hoặc mức bạn đã xác nhận bằng 'Gần đúng' nếu cao hơn, trừ tuần bạn trả lời 'Gần đúng'; chạm mép thì dừng ở mép, không hạ chỉ tiêu và nhờ kiểm tra lại",
      ),
    ],
  },
  "progress.weight_band": {
    titleVi: "Dự báo là một dải",
    bodyVi:
      "Theo chỉ tiêu hiện tại, sau {weeks} tuần cân xu hướng có thể nằm trong khoảng {low}–{high} kg. " +
      "Hall 2011: cân phản ứng chậm với thay đổi năng lượng, khoảng 1 năm mới đi được nửa chặng tới mức ổn định mới. " +
      "Forge không đưa con số vào một ngày cụ thể. " +
      "Dải rộng thêm theo thời gian: khoảng 1 kg cộng 0,16 kg mỗi tuần về mỗi phía, và chỉ dự báo tới 12 tuần. " +
      "Đây là khoảng tham khảo, không phải lời hứa.",
    sources: [HALL_2011, forge("dải ±(1 kg + 0,16 kg mỗi tuần), chỉ tới 12 tuần")],
  },
  "progress.strength_range": {
    titleVi: "Sức mạnh tăng nhanh cỡ nào?",
    bodyVi:
      "Với trình độ {level}, dải tham khảo của Forge là {range} mỗi 4 tuần nếu tập đều. " +
      "Kraemer & Ratamess 2004: sức mạnh tăng khoảng 40% ở người chưa tập, 16–20% ở người đã tập, 10% ở người tập lâu và 2% ở vận động viên ưu tú, trong các nghiên cứu dài từ 4 tuần tới 2 năm; ở các nghiên cứu 11–16 tuần, phần lớn mức tăng nằm trong 4–8 tuần đầu. " +
      "Dải e1RM mỗi 4 tuần của Forge: mới tập 2–8%, đã tập đều 1–3 năm 1–4%, trên 3 năm 0–1,5%. " +
      "Mức tăng khác nhau nhiều giữa người với người.",
    sources: [
      KRAEMER,
      forge("dải e1RM mỗi 4 tuần: mới tập 2–8%, đã tập đều 1–3 năm 1–4%, trên 3 năm 0–1,5%"),
    ],
  },
  "progress.e1rm_trend": {
    titleVi: "Xu hướng e1RM",
    bodyVi:
      "e1RM là mức tạ tối đa ước tính cho 1 lần, tính từ tạ, số lần và RIR (RIR bỏ trống tính như 0). " +
      "e1RM gần nhất của bạn ở bài {exercise} là khoảng {e1rm} kg. " +
      "Grgic 2020: 1RM đo lại thường lệch khoảng 4%. " +
      "Latella 2020: VĐV powerlifting chỉ tăng khoảng 1% mỗi tháng. " +
      "Vì vậy nên nhìn xu hướng qua nhiều tuần.",
    sources: [GRGIC, LATELLA],
  },
  "progress.lean_gain_range": {
    titleVi: "Tăng cơ nhanh cỡ nào?",
    bodyVi:
      "App không đo được cơ. " +
      "Benito 2020: các chương trình tập tạ dài trung bình khoảng 10 tuần làm khối cơ nam giới tăng trung bình khoảng 1,5 kg (1,3–1,8). " +
      "Helms 2023: ở người đã tập, ăn dư nhiều hơn chủ yếu thêm mỡ. " +
      "Tốc độ tăng cân mục tiêu của bạn là {rate}% cân nặng mỗi tuần. " +
      "Theo dõi cả vòng eo và e1RM.",
    sources: [BENITO, HELMS_2023],
  },
  "progress.cut_expectation": {
    titleVi: "Giảm cân mà vẫn giữ sức",
    bodyVi:
      "Murphy 2022: thâm hụt khoảng 500 kcal/ngày làm mất mức tăng khối nạc khi tập tạ, nhưng sức mạnh vẫn tăng tương đương. " +
      "Garthe 2011: nhóm giảm khoảng 0,7%/tuần tăng khối nạc khoảng 2%, nhóm giảm khoảng 1%/tuần thì không. " +
      "Tốc độ giảm mục tiêu của bạn là {rate}% cân nặng mỗi tuần. " +
      "Giữ được mức tạ là kết quả tốt. " +
      "Vì vậy khi bạn đang giảm cân, Forge không giảm tạ hay đổi bài chỉ vì e1RM đi ngang.",
    sources: [MURPHY, GARTHE_2011],
  },
  "body.measures": {
    titleVi: "BMI và vòng eo",
    bodyVi:
      "BMI của bạn là {bmi}. " +
      "Tỉ lệ eo/chiều cao của bạn là {whtr}. " +
      "Ngưỡng BMI của Bộ Y tế 2022: dưới 18,5 thiếu cân, 18,5–22,9 bình thường, 23–24,9 thừa cân, từ 25 béo phì. " +
      "NICE: tỉ lệ eo/chiều cao nên dưới 0,5. " +
      "Chỉ số chỉ để theo dõi, không chấm điểm ngoại hình.",
    sources: [TRAN_2026, SATTAR_2026],
  },
  "body.waist": {
    titleVi: "Đo vòng eo",
    bodyVi:
      "Cách đo: ở giữa xương sườn dưới cùng và mào chậu (xương hông), buổi sáng, sau khi thở ra bình thường; đo 2 lần rồi lấy trung bình. " +
      "Luôn đo ở cùng một chỗ, vì đổi chỗ đo làm số đo lệch. " +
      "Vòng eo đổi chậm, nên Forge nhắc đo lại sau vài tuần và chỉ so sánh qua nhiều tuần. " +
      "Số đo lệch nhiều so với lần đo gần đây thì Forge hỏi lại trước khi lưu. " +
      "Vòng eo gần nhất của bạn là {cm} cm. " +
      "Vòng eo dùng cho tỉ lệ eo/chiều cao, và cùng BMI quyết định Forge có coi bạn là người gầy khi giảm cân hay không.",
    sources: [
      forge(
        "đo 2–4 tuần một lần, so sánh qua ít nhất 8–12 tuần; hỏi lại khi lệch quá 3 cm so với lần đo trong 35 ngày trước (chưa có lần đo nào thì so với số lúc đăng ký)",
      ),
    ],
  },
  "checkin.ai_comment": {
    titleVi: "Nhận xét tuần do AI viết",
    bodyVi:
      "Mọi con số trong check-in tuần do engine của Forge tính, và engine có test. " +
      "AI chỉ diễn đạt lại các con số đó bằng lời; câu nào có số lạ thì bị bỏ. " +
      "Michie 2009: tự theo dõi đi cùng mục tiêu và phản hồi cho hiệu quả 0,42, so với 0,26 khi không kết hợp. " +
      "Burke 2022: tin phản hồi tự động gửi hằng ngày không làm giảm cân thêm so với chỉ tự theo dõi, nên Forge chỉ viết một nhận xét mỗi tuần. " +
      "Chưa có thử nghiệm nào cho thấy nhận xét do AI viết giúp tập hay ăn tốt hơn. " +
      "AI hỏng thì thay đổi của tuần vẫn được áp dụng, chỉ thiếu phần nhận xét.",
    sources: [MICHIE_2009, BURKE_2022],
  },
  "habit.if_then": {
    titleVi: 'Kế hoạch "nếu… thì…"',
    bodyVi:
      'Kế hoạch "nếu… thì…" gắn một việc cụ thể với một tình huống cụ thể, ví dụ "nếu tan làm thì đi thẳng tới phòng tập". ' +
      "Với vận động, hiệu quả nhỏ đến vừa: d khoảng 0,24–0,31 (Bélanger-Gravel 2013), SMD 0,25 ở nhóm được củng cố kế hoạch (Silva 2018). " +
      "Có thêm kế hoạch cho trở ngại thì giúp hơn, và kế hoạch được nhắc lại thì giúp hơn. " +
      "Vì vậy Forge hiện kế hoạch của bạn mỗi ngày trên Hôm nay.",
    sources: [SILVA_2018, BELANGER_GRAVEL_2013],
  },
  "habit.missed_once": {
    titleVi: "Lỡ một buổi: không sao",
    bodyVi:
      "Lally 2010: bỏ lỡ một lần không ảnh hưởng đáng kể tới việc hình thành thói quen. " +
      "Anderberg 2025: áp lực đạt mục tiêu và cảm giác tội lỗi từ app theo dõi ăn uống và tập luyện gắn với triệu chứng rối loạn ăn uống. " +
      "Vì vậy Forge không phạt, không có ngày đỏ, và chuỗi tuần giữ nguyên. " +
      "Forge chỉ mời bạn tập lại ở ngày tập kế tiếp.",
    sources: [LALLY_2010, ANDERBERG_2025],
  },
  "habit.never_miss_twice": {
    titleVi: "Đừng bỏ hai lần liền",
    bodyVi:
      "Milkman 2021 (61.293 hội viên phòng gym, chương trình 4 tuần): cách hiệu quả nhất là thưởng nhỏ để khuyến khích quay lại sau một buổi lỡ. " +
      'Quy tắc "không bỏ hai lần liền" là quy ước của Forge, chưa có thử nghiệm so sánh trực tiếp. ' +
      "Không cần tập bù; tập lại là đủ.",
    sources: [
      MILKMAN_2021,
      forge(
        "ngày tập dự kiến: ngày mà nếu không tập thì tụt sau nhịp đều, tức tới hết ngày đó cần min(⌊số buổi mỗi tuần × thứ trong tuần / 7⌋, số buổi − 1) buổi; tuần đạt số buổi − 1 thì không còn ngày lỡ; lỡ hai ngày dự kiến liền thì mời quay lại bằng buổi ngắn, không bù buổi, không phạt",
      ),
    ],
  },
  "habit.minimum_session": {
    titleVi: "Buổi ngắn vẫn được tính",
    bodyVi:
      "Iversen 2021: tập tạ gọn thời gian vẫn tăng được sức mạnh và cơ, nếu ưu tiên bài nhiều khớp và mỗi nhóm cơ có tối thiểu khoảng 4 set mỗi tuần. " +
      "Hôm bận, một buổi 25 phút tốt hơn bỏ hẳn, và vẫn giữ được nhịp. " +
      'Forge rút gọn buổi theo thứ tự ưu tiên bài (xem thẻ "Gọn theo thời gian").',
    sources: [
      IVERSEN_2021,
      forge("buổi ngắn 25 phút tính như một buổi tập trong chuỗi tuần và nhịp tập"),
    ],
  },
};

/** One evidence card per rule id (the Record type makes a missing or extra rule a compile error). */
export const CARDS: readonly EvidenceCard[] = Object.entries(BY_RULE).map(([ruleId, card]) => ({
  ruleId: ruleId as RuleId,
  ...card,
}));
