import type { RuleId } from "@forge/engine";

export interface EvidenceCard {
  ruleId: RuleId;
  titleVi: string;
  /**
   * Plain sentences ending in ".", "!" or "?". A sentence holding `{param}` is dropped by `explain`
   * when that param is missing, so every sentence without one must hold for every producer.
   */
  bodyVi: string;
  /**
   * The policy edge cases (caps, bands, skips) behind the short body, same sentence rules; shown
   * folded under "Xem chi tiết" so the body stays a plain answer plus the user's own numbers.
   */
  detailVi?: string;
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
export const CURRIER_2026: Source = {
  citation: "Currier BS et al. 2026, Med Sci Sports Exerc (ACSM)",
  doi: "10.1249/MSS.0000000000003897",
  pmid: "41843416",
  strength: "strong",
};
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
  citation: "Riebe D et al. 2015, Med Sci Sports Exerc (câu hỏi sức khỏe trước khi tập, ACSM)",
  doi: "10.1249/MSS.0000000000000664",
  pmid: "26473759",
  strength: "strong",
};
// A narrative review, so "weak" (as HELMS). DOI checked on Crossref and PMID on PubMed, 2026-11-02.
export const KNOWLES: Source = {
  citation: "Knowles OE et al. 2018, J Sci Med Sport",
  doi: "10.1016/j.jsams.2018.01.012",
  pmid: "29422383",
  strength: "weak",
};
export const SILBERNAGEL: Source = {
  citation: "Silbernagel KG et al. 2007, Am J Sports Med",
  doi: "10.1177/0363546506298279",
  pmid: "17307888",
  strength: "moderate",
};
export const SMITH_2017: Source = {
  citation: "Smith BE et al. 2017, Br J Sports Med",
  doi: "10.1136/bjsports-2016-097383",
  pmid: "28596288",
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
export const BURROWS_2019: Source = {
  citation: "Burrows TL et al. 2019, Front Endocrinol",
  doi: "10.3389/fendo.2019.00850",
  strength: "moderate",
};
export const BROWNING_2010: Source = {
  citation: "Browning LM, Hsieh SD, Ashwell M 2010, Nutr Res Rev",
  doi: "10.1017/S0954422410000144",
  strength: "moderate",
};
export const forge = (what: string): Source => ({
  citation: `Forge tự chọn mức này, chưa có nghiên cứu riêng: ${what}`,
  strength: "heuristic",
});

const BY_RULE: Record<RuleId, Omit<EvidenceCard, "ruleId">> = {
  "calibration.first_set": {
    titleVi: "Thử tạ để tìm mức hợp",
    bodyVi:
      "Forge cần biết bạn khỏe tới đâu ở bài này thì mới chọn được mức tạ vừa sức. " +
      "Forge dùng sức nâng tối đa (ước tính): mức tạ bạn có thể nâng đúng 1 lần (e1RM), tính từ mức tạ, số lần và số lần bạn còn dư. " +
      "Số liệu lấy từ mức tạ bạn khai lúc đầu, hoặc từ hiệp thử tạ: bạn tự chọn mức tạ và dừng khi còn dư vài lần. " +
      "Cách tính này chỉ đúng với hiệp không quá 10–12 lần tính tới lúc hết sức. " +
      "Lần gần nhất, sức nâng tối đa của bạn khoảng {e1rm} kg. " +
      "Ai cũng hay đoán lệch số lần còn dư khoảng 1 lần, nên Forge chỉnh tạ dần theo số bạn ghi.",
    sources: [REYNOLDS, HALPERIN],
  },
  "progression.double": {
    titleVi: "Tăng tạ",
    bodyVi:
      "Buổi này tạ nặng hơn một nấc, vì lần trước bạn đã làm tốt mọi hiệp. " +
      "Hiệp nào bạn cũng làm tới số lần cao nhất của bài mà vẫn còn dư như mục tiêu. " +
      "Mức tạ tăng từ {from} kg lên {to} kg, đúng một nấc nhỏ nhất mà dụng cụ cho phép. " +
      "Forge tăng số lần trước, làm tới số lần cao nhất rồi mới tăng tạ (gọi là tăng kép). " +
      "Tăng số lần hay tăng tạ đều giúp cơ khỏe lên.",
    sources: [PLOTKIN],
  },
  "progression.reps_first": {
    titleVi: "Tăng số lần trước, tăng tạ sau",
    bodyVi:
      "Buổi này giữ nguyên tạ và làm thêm lần, vì nấc tạ kế tiếp của bài này là một bước quá lớn. " +
      "Lần trước, hiệp nào bạn cũng làm tới số lần cao nhất của bài mà vẫn còn dư như mục tiêu. " +
      "Nhưng nấc tạ nhỏ nhất nặng hơn 10% mức tạ đang dùng, nên Forge cho tăng số lần trước. " +
      "Số lần cao nhất mới là {reps} lần. " +
      "Khi đã làm hơn số lần ban đầu 3 lần, Forge mới tăng tạ. " +
      "Một thử nghiệm 8 tuần cho thấy tăng số lần giúp cơ to lên ngang với tăng tạ.",
    sources: [PLOTKIN, forge("tăng số lần trước khi nấc tạ nặng hơn 10%, thêm tối đa 3 lần")],
  },
  "progression.decrease": {
    titleVi: "Giảm tạ",
    bodyVi:
      "Buổi này tạ nhẹ đi một chút để bạn làm lại được đủ số lần. " +
      "Hai buổi liền, phần lớn hiệp của bài này chưa làm đủ số lần thấp nhất, nên Forge giảm tạ khoảng 5%. " +
      "Mức tạ giảm từ {from} kg xuống {to} kg. " +
      "Khi làm lại được tới số lần cao nhất, Forge tăng tạ như bình thường.",
    sources: [forge("giảm 5% sau 2 buổi liền không đủ số lần")],
  },
  "autoreg.adjust": {
    titleVi: "Chỉnh tạ trong buổi",
    bodyVi:
      "Hiệp sau được chỉnh tạ vì hiệp vừa rồi nặng hơn hoặc nhẹ hơn dự tính. " +
      "Forge chỉnh khi số lần bạn còn dư khác mục tiêu từ 2 lần trở lên. " +
      "Mỗi lần khác tương ứng khoảng 2,5% mức tạ, tính tối đa 4 lần. " +
      "Forge chỉ chỉnh với hiệp không quá 12 lần, vì hiệp càng dài thì càng khó đoán đúng số lần còn dư. " +
      "Chỉnh tạ theo số lần còn dư cho kết quả không kém tập theo một mức tạ cố định.",
    sources: [HELMS, forge("2,5% mức tạ cho mỗi lần còn dư khác mục tiêu")],
  },
  "volume.band": {
    titleVi: "Số hiệp mỗi tuần",
    bodyVi:
      "Forge đếm số hiệp mỗi tuần của từng nhóm cơ, để bạn tập đủ mà không quá sức. " +
      "Lần này nhóm cơ {muscle} bị bớt ít nhất 1 hiệp, vì buổi tập được cắt cho vừa thời gian. " +
      "Bài dùng chính nhóm cơ đó tính 1 hiệp, bài dùng phụ tính nửa hiệp. " +
      "Khoảng nên tập mỗi tuần cho một nhóm cơ: người mới và người đã tập đều 10–16 hiệp, người tập lâu năm 12–20. " +
      "Từ 10 hiệp mỗi tuần cơ to hơn, ở cả người mới lẫn người đã tập; người mới chỉ khác ở mức tạ: bắt đầu nhẹ bằng hiệp thử tạ rồi tăng dần. " +
      "Tập nhiều hiệp hơn thường giúp cơ to hơn, nhưng càng nhiều thì phần lợi thêm càng ít.",
    sources: [CURRIER_2026, PELLAND],
  },
  "time.boxed": {
    titleVi: "Gọn theo thời gian",
    bodyVi:
      "Buổi tập được cắt ngắn cho vừa số phút bạn có. " +
      "Thứ tự cắt luôn như nhau: bớt bật nhảy, bớt hiệp ở bài bổ trợ rồi bài phụ, bỏ bài bổ trợ, rồi mới bớt hiệp bài chính, sau cùng bỏ hẳn bật nhảy. " +
      "Mỗi lần chỉ cắt một chỗ, và dừng ngay khi vừa thời gian.",
    sources: [forge("thứ tự cắt buổi tập cho vừa thời gian")],
  },
  "plyo.block": {
    titleVi: "Bật nhảy đầu buổi",
    bodyVi:
      "Bài bật nhảy nằm ở đầu buổi thân dưới, lúc cơ còn khỏe nhất. " +
      "Lượng vừa phải: vài hiệp ngắn, mỗi hiệp 3–5 lần, và tối đa 2 buổi có bật nhảy mỗi tuần. " +
      "Hiệp bật nhảy không có mức tạ và không hỏi số lần còn dư.",
    sources: [forge("lượng bật nhảy và tối đa 2 buổi mỗi tuần")],
  },
  "plyo.skipped": {
    titleVi: "Hôm nay không bật nhảy",
    bodyVi:
      "Buổi thân dưới hôm nay không có bài bật nhảy. " +
      "Forge bỏ bật nhảy khi tuần này đã đủ 2 buổi có bật nhảy, khi chưa qua 24 giờ sau một buổi thể thao nặng, khi bạn đang tập ở mức vừa theo câu hỏi sức khỏe lúc đầu, khi nhóm cơ liên quan đang đau, hoặc khi phòng tập không có dụng cụ cho bài bật nhảy. " +
      "Khi tập cùng lúc với thể thao sức bền như chạy hay đá bóng, sức bật là phần dễ bị ảnh hưởng nhất.",
    sources: [SCHUMANN, forge("tối đa 2 buổi bật nhảy mỗi tuần, nghỉ 24 giờ sau thể thao")],
  },
  "sport.no_heavy_lower": {
    titleVi: "Tránh buổi chân sau thể thao",
    bodyVi:
      "Hôm nay Forge cho tập buổi khác, để chân được nghỉ sau buổi thể thao nặng. " +
      "Buổi thể thao nặng gần nhất của bạn mới cách đây khoảng {hours} giờ. " +
      "Forge tránh buổi chân nặng trong 24 giờ sau một trận bóng hay một lần chạy dài. " +
      "Buổi {skipped} vẫn giữ lượt và sẽ quay lại ở lần tập sau, khi đã qua 24 giờ. " +
      "Tập sức bền cùng giai đoạn với tập tạ hầu như không làm giảm sức mạnh hay độ to của cơ, nhưng làm giảm sức bật, rõ nhất khi hai buổi sát nhau.",
    sources: [SCHUMANN, forge("tránh buổi chân nặng 24 giờ sau thể thao")],
  },
  "deload.scheduled": {
    titleVi: "Tuần tập nhẹ theo lịch",
    bodyVi:
      "Tuần này tập nhẹ hơn để cơ thể và đầu óc bớt mệt dồn lại, rồi các tuần sau tập tốt hơn. " +
      "Đây là tuần tập nhẹ (deload) theo lịch: người mới sau mỗi 8 tuần, người đã tập đều sau mỗi 6 tuần, người tập lâu năm sau mỗi 5 tuần. " +
      "Tuần này giữ nguyên bài, không tăng tạ, bớt khoảng 40% số hiệp, và dừng mỗi hiệp sớm hơn 2 lần (còn dư ít nhất 3 lần).",
    sources: [BELL, forge("tuần tập nhẹ sau 8, 6 hoặc 5 tuần theo trình độ")],
  },
  "deload.reactive": {
    titleVi: "Tập nhẹ sớm hơn lịch",
    bodyVi:
      "Forge cho tập nhẹ sớm hơn lịch, vì cơ thể bạn đang có dấu hiệu cần nghỉ. " +
      "Ít nhất 2 bài chính của bạn đang chững lại, kèm đau khớp hoặc mệt nhiều. " +
      "Tuần này giữ nguyên bài, không tăng tạ, bớt khoảng 40% số hiệp, và dừng mỗi hiệp sớm hơn 2 lần (còn dư ít nhất 3 lần). " +
      "Tuần tập nhẹ có thể theo lịch, hoặc tới sớm hơn khi cơ thể cần.",
    sources: [BELL, forge("tập nhẹ sớm khi 2 bài chính chững kèm đau hoặc mệt")],
  },
  "stall.detected": {
    titleVi: "Bài này đang chững",
    bodyVi:
      "Bài bị chững là bài mấy lần gần đây không mạnh lên, nên Forge đổi cách tập để bạn tiến lên lại. " +
      "Cụ thể: sức nâng tối đa (ước tính) không tăng được 1% qua ít nhất 3 lần tập gần nhất, trong 14 ngày trở lên, dù bạn tập đủ ít nhất 80% số buổi. " +
      "Trước tiên Forge giảm tạ 10% rồi tập lên lại; nếu vẫn chững, Forge đổi sang một bài tương tự. " +
      "Khi bạn đang giảm cân, sức nâng đi ngang là giữ sức tốt, nên Forge không giảm tạ hay đổi bài vì chuyện đó. " +
      "Lúc giảm cân, Forge chỉ giảm tạ 10% khi cả 3 lần tập gần nhất đều thấp hơn mức bạn thường đạt ít nhất 5%, và không đổi bài. " +
      "Đo lại sức nâng tối đa thường lệch khoảng 4%, nên mức giảm nhỏ hơn có thể chỉ là một ngày yếu. " +
      "Khi ít nhất 2 bài chính chững cùng lúc, kèm đau khớp hoặc mệt nhiều, Forge có thể cho tập nhẹ sớm hơn lịch. " +
      "Hãy để ý cả giấc ngủ và ăn uống, vì hồi phục kém cũng làm bài chững.",
    sources: [
      GRGIC,
      forge(
        "chững khi sức nâng tối đa (ước tính) tăng dưới 1% qua 3 lần tập trong 14 ngày; khi giảm cân chỉ giảm tạ 10% khi 3 lần tập liền đều thấp hơn mức giữa của các lần trước từ 5%, không đổi bài",
      ),
    ],
  },
  "break.return": {
    titleVi: "Quay lại sau thời gian nghỉ",
    bodyVi:
      "Bạn quay lại sau một thời gian nghỉ, nên các buổi đầu nhẹ hơn để cơ thể bắt nhịp lại. " +
      "Bạn đã nghỉ {days} ngày kể từ buổi tập trước. " +
      "Nghỉ càng lâu thì sức càng giảm. " +
      "Nghỉ từ 14 ngày: giảm tạ 10% và dừng mỗi hiệp sớm hơn 1 lần trong 1 tuần. " +
      "Nghỉ từ 28 ngày: giảm tạ 20%, bớt 30% số hiệp và dừng sớm hơn 1 lần trong 2 tuần. " +
      "Nghỉ từ 90 ngày: bắt đầu lại như người mới, với hiệp thử tạ. " +
      "Các bài còn mức tạ cũ được tập ở khoảng {loadFactor} mức đó.",
    sources: [BOSQUET, forge("mốc 14, 28, 90 ngày và mức giảm tạ, giảm hiệp")],
  },
  "illness.return": {
    titleVi: "Quay lại sau khi ốm",
    bodyVi:
      "Bạn đã đánh dấu ốm sau buổi tập trước, nên buổi này nhẹ hơn một chút để cơ thể bắt nhịp lại. " +
      "Các bài chính tập ở khoảng 90% mức tạ cũ, mỗi hiệp dừng sớm hơn 1 lần. " +
      "Từ buổi sau, Forge tăng tạ lại như thường nếu bạn tập đủ số lần. " +
      "Nếu còn sốt, đau người hay mệt nhiều, hãy nghỉ thêm: tập khi đang sốt không giúp gì cho cơ.",
    sources: [forge("buổi đầu sau ngày ốm: 90% mức tạ, dừng sớm hơn 1 lần, chỉ 1 buổi")],
  },
  "readiness.easy": {
    titleVi: "Buổi nhẹ hơn hôm nay",
    bodyVi:
      "Bạn đã chọn tập nhẹ hơn vì đêm qua ngủ ít hoặc hôm nay đang ốm. " +
      "Các bài chính và bài phụ tập ở khoảng 90% mức tạ, mỗi hiệp dừng sớm hơn 1 lần, và bài nào có từ 3 hiệp trở lên thì bớt 1 hiệp. " +
      "Nếu bạn đã đánh dấu ốm, mức tạ đã được giảm sẵn, nên buổi nhẹ hơn chỉ bớt thêm 1 hiệp. " +
      "Từ buổi sau, Forge quay lại mức tạ cũ nếu bạn tập đủ số lần. " +
      "Thiếu ngủ một đêm thường làm sức ở các bài nhiều khớp như đẩy ngực, gánh đùi giảm đi, nên tập nhẹ hơn một chút vẫn giữ được nhịp mà không cố quá sức.",
    detailVi:
      "Forge chỉ gợi ý khi đêm qua bạn ghi ngủ dưới 6 giờ, hoặc hôm nay bạn đánh dấu ốm. " +
      "Trong tuần tập nhẹ hoặc lúc đang tập lại sau một thời gian nghỉ, buổi tập đã nhẹ hơn mức này, nên Forge không gợi ý thêm.",
    sources: [KNOWLES, forge("mốc ngủ dưới 6 giờ; 90% mức tạ, dừng sớm hơn 1 lần, bớt 1 hiệp")],
  },
  "pain.light": {
    titleVi: "Đèn giao thông cho cơn đau",
    bodyVi:
      "Forge đọc mức đau như đèn giao thông, để bạn biết lúc nào tập tiếp được và lúc nào nên dừng. " +
      "Bạn đã ghi mức đau {pain}/10 ở bài này. " +
      "Xanh, từ 0 tới 2: tập tiếp. " +
      "Vàng, từ 3 tới 5: vẫn tập nếu sáng hôm sau hết đau, nhưng giữ tạ, không tăng. " +
      "Đỏ: đau trên 5, sáng hôm sau đau hơn, hoặc đau tăng dần qua các tuần. " +
      "Sau một buổi có mức đau từ 3 trở lên, buổi kế tiếp Forge giữ nguyên tạ bài đó thay vì tăng. " +
      "Đau mới (mới chấn thương, sưng, đau tăng dần, tê hay yếu, đau nhói), hoặc đau trên 5 mà chưa chọn loại đau, đánh dấu nhóm cơ chính của bài trong 7 ngày, và các buổi sau chọn bài không dùng chính nhóm cơ đó. " +
      "Đau đã lâu và không nặng thêm thì Forge giữ bài và chỉnh nhẹ đi, không bỏ bài. " +
      "Trong buổi tập, Forge không tự giảm tạ hay đổi bài: khi đỏ, bạn nên bấm Giảm 10% hoặc Đổi bài, và đi khám nếu vẫn đau. " +
      "Trong một thử nghiệm về đau gân Achilles, vẫn vận động nhưng theo dõi mức đau cho kết quả không kém nghỉ hẳn.",
    sources: [SILBERNAGEL],
  },
  "pain.skip_muscle": {
    titleVi: "Bỏ phần đang đau",
    bodyVi:
      "Forge bỏ phần đụng tới chỗ đang đau, các bài còn lại của buổi vẫn tập như thường. " +
      "Nhóm cơ {muscle} đang được đánh dấu đau, và không còn bài thay nào không dùng tới nhóm này. " +
      "Nhóm cơ được đánh dấu trong 7 ngày kể từ lần bạn báo đau mới ở một hiệp (hoặc đau trên 5/10 mà chưa chọn loại đau). " +
      "Với đau mới, nên đi khám bác sĩ hoặc chuyên viên vật lý trị liệu trước khi tập lại phần đó. " +
      "Đây không phải lệnh nghỉ hẳn: hết 7 ngày kể từ lần báo đau, bài quay lại. " +
      "Trong một thử nghiệm về đau gân Achilles, vẫn vận động nhưng theo dõi mức đau cho kết quả không kém nghỉ hẳn.",
    sources: [
      SILBERNAGEL,
      forge(
        "nhóm cơ được đánh dấu 7 ngày khi báo đau mới ở bất kỳ mức nào, hoặc đau trên 5 mà chưa chọn loại đau; đau đã lâu không đánh dấu; không còn bài thay không đụng nhóm đó thì bỏ phần đó của buổi",
      ),
    ],
  },
  "pain.chronic": {
    titleVi: "Đau đã lâu: chỉnh bài, không bỏ bài",
    bodyVi:
      "Với cơn đau đã có từ lâu và không nặng thêm, Forge giữ bài và chỉnh cho nhẹ đi thay vì bỏ hẳn. " +
      "Lần trước bạn ghi đau {pain}/10 ở bài này và chọn “Đau đã lâu”. " +
      "Đau từ 3 tới 5: buổi sau giữ nguyên tạ. Trên 5: buổi sau giảm tạ khoảng 10%, rồi tăng lại dần từng bước nhỏ như thường lệ. " +
      "Từ 8 trở lên thì không còn là đau ổn định chịu được: Forge xem như đau mới, tránh bài dùng nhóm cơ đó 7 ngày và khuyên bạn đi khám. " +
      "Trong buổi, bạn có thể làm biên độ ngắn hơn hoặc đổi sang kiểu bài nhẹ cho chỗ đau, miễn đau ở mức chịu được. " +
      "Một tổng hợp 7 thử nghiệm với 385 người đau cơ xương lâu ngày thấy: tập có cho phép đau một chút giảm đau ngắn hạn nhỉnh hơn tập tránh hẳn đau; về lâu dài hai cách như nhau.",
    detailVi:
      "Cách tự kiểm tra: sau buổi tập, đau nên về mức thường ngày trong khoảng 24 giờ; nếu chưa về, lần sau giảm thêm. " +
      "Mốc 24 giờ này là kinh nghiệm thực hành, nghiên cứu trên không kiểm tra nó. " +
      "Nếu đau đổi khác (mới chấn thương, sưng, đau tăng dần, tê hay yếu, đau nhói), hãy chọn “Đau mới” khi báo đau và đi khám.",
    sources: [
      SMITH_2017,
      forge(
        "đau đã lâu: 3–5 giữ tạ, trên 5 giảm khoảng 10% rồi tăng lại dần, không đánh dấu nhóm cơ; từ 8 trở lên xem như đau mới; ngưỡng 8 và mốc về mức thường trong khoảng 24 giờ là quy tắc thực hành, không có nguồn",
      ),
    ],
  },
  "swap.ranked": {
    titleVi: "Bài thay thế",
    bodyVi:
      "Bài đứng đầu danh sách là bài giống bài gốc nhất. " +
      "Forge xếp theo kiểu chuyển động, nhóm cơ chính và cơ phụ, rồi tới độ khó. " +
      "Forge chỉ gợi ý bài có dụng cụ ở phòng tập của bạn và không dùng chính nhóm cơ đang đau. " +
      "Tạ tự do và máy giúp cơ to lên như nhau, nhưng sức mạnh gắn với từng bài, nên khi đổi bài Forge tính lại mức tạ.",
    sources: [HAUGEN],
  },
  "equipment.missing": {
    titleVi: "Thiếu dụng cụ",
    bodyVi:
      "Buổi này bỏ qua một phần, vì phòng tập của bạn không có dụng cụ cho phần đó. " +
      "Không còn bài nào hợp với dụng cụ bạn có ở chỗ này. " +
      "Nếu phòng tập có thêm dụng cụ, bạn cập nhật ở mục Phòng tập trong Cài đặt. " +
      "Tạ tự do và máy giúp cơ to lên như nhau, nên bài trên máy hay bài tạ tự do đều dùng được.",
    sources: [HAUGEN],
  },
  "screening.see_doctor": {
    titleVi: "Nên hỏi ý kiến bác sĩ",
    bodyVi:
      "Theo câu trả lời của bạn ở phần câu hỏi sức khỏe lúc đầu, bạn nên hỏi ý kiến bác sĩ trước khi tập. " +
      "Cần bác sĩ đồng ý trước khi tập khi bạn có triệu chứng như đau ngực, khó thở bất thường, chóng mặt hoặc ngất, hoặc có bệnh tim mạch, chuyển hóa, thận mà chưa tập đều. " +
      "Người có bệnh đã biết, tập đều và không có triệu chứng thì tập ở mức vừa cho tới khi bác sĩ đồng ý cho tập nặng hơn. " +
      "Khi bác sĩ đã đồng ý, bạn xác nhận trong app để tập bình thường. " +
      "Forge hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế.",
    detailVi: "Các câu hỏi theo hướng dẫn của Hội Y học Thể thao Mỹ.",
    sources: [RIEBE],
  },
  "rir.target": {
    titleVi: "Còn dư mấy lần (RIR)",
    bodyVi:
      "Còn dư mấy lần là dừng hiệp khi bạn vẫn làm thêm được vài lần nữa, chưa tới lúc hết sức. " +
      "Mục tiêu của bài này là còn dư {rir} lần: dừng mỗi hiệp khi bạn còn làm thêm được khoảng {rir} lần nữa. " +
      "Thường thì bài nhiều khớp nhắm còn dư 2 lần, bài một khớp còn dư 1 lần, và bài tạ tự do nặng luôn còn dư ít nhất 2 lần cho an toàn. " +
      "Forge để dư nhiều hơn trong tuần tập nhẹ, khi bạn mới quay lại sau thời gian nghỉ, ở hiệp thử tạ, hoặc khi bạn đang tập ở mức vừa. " +
      "Tập càng gần lúc hết sức thì cơ thường to lên nhiều hơn, còn sức mạnh thì ít phụ thuộc vào số lần còn dư. " +
      "Với bài có tạ, Forge cần bạn chọn số lần còn lại ở mỗi hiệp, vì đó là số Forge dùng để chỉnh tạ cho hiệp sau và buổi sau.",
    sources: [ROBINSON],
  },
  "energy.maintenance": {
    titleVi: "Lượng calo giữ cân",
    bodyVi:
      "Lượng calo giữ cân là số calo mỗi ngày giúp cân nặng của bạn đứng yên: ăn đúng số này thì cân không lên, không xuống. " +
      "Forge đang dùng {kcal} kcal. " +
      "Lúc nằm nghỉ bạn đốt khoảng {rmr} kcal, tính từ tuổi, chiều cao, cân nặng và giới tính. " +
      "Cả ngày, tính thêm đi lại, công việc và buổi tập, bạn đốt khoảng {pal} lần số đó, nên ước tính ban đầu là {prior} kcal. " +
      "Đây chỉ là điểm xuất phát: mỗi tuần Forge chỉnh lại theo cân nặng trung bình của bạn.",
    detailVi:
      "Tập càng nhiều giờ mỗi tuần thì số lần này càng cao một chút. " +
      "Ba công thức khác nhau cho khoảng {low}–{high} kcal. " +
      "Nhu cầu thật của từng người có thể lệch khoảng 480 kcal mỗi ngày so với công thức, nên Forge không dừng ở công thức. " +
      "Forge không cộng số calo vận động mà đồng hồ hay điện thoại đếm vào chỉ tiêu ăn.",
    sources: [MIFFLIN, NNR_2023],
  },
  "energy.rate": {
    titleVi: "Tốc độ thay đổi cân",
    bodyVi:
      "Chỉ tiêu ăn được đặt để cân thay đổi từ từ, đủ chậm để bạn giữ được cơ. " +
      "Mục tiêu của bạn là {direction} khoảng {ratePct}% cân nặng mỗi tuần, tức khoảng {kgPerWeek} kg. " +
      "Muốn vậy, mỗi ngày bạn ăn {eat} lượng calo giữ cân khoảng {balance} kcal. " +
      "Với mục tiêu Thể trạng đẹp, hoặc khi chọn giảm cân mà BMI dưới 20, chỉ tiêu bằng lượng calo giữ cân.",
    detailVi:
      "Mỗi kg cân tăng hay giảm được tính khoảng 7.700 kcal. " +
      "Giảm 0,5–1% cân nặng mỗi tuần giúp người tập tạ giữ được cơ. " +
      "Forge giảm tối đa 1% cân nặng mỗi tuần, hoặc 0,7% khi BMI dưới 23 và vòng eo dưới 0,5 lần chiều cao; tăng tối đa 0,5% mỗi tuần, hoặc 0,25% khi bạn đã tập trên 3 năm.",
    sources: [
      HELMS_2014,
      forge(
        "giảm tối đa 1% cân nặng/tuần, 0,7% khi BMI dưới 23 và eo dưới 0,5 lần chiều cao; BMI dưới 20 thì không giảm; tăng tối đa 0,5%/tuần, 0,25% khi tập trên 3 năm; 7.700 kcal mỗi kg",
      ),
    ],
  },
  "energy.caps": {
    titleVi: "Giới hạn an toàn",
    bodyVi:
      "Forge có các giới hạn để chỉ tiêu ăn không bao giờ thấp hay cao tới mức thiếu an toàn. " +
      "Sàn của bạn là {floor} kcal: chỉ tiêu không bao giờ thấp hơn số này. " +
      "Sau các giới hạn an toàn, chỉ tiêu hôm nay cách lượng calo giữ cân {gap} kcal. " +
      "Mỗi ngày, Forge cho ăn ít hơn mức giữ cân tối đa 25% và không quá 750 kcal (tối đa 500 kcal khi BMI dưới 23 và vòng eo dưới 0,5 lần chiều cao, hoặc khi không đặt mục tiêu giảm cân). Phần ăn thêm khi tăng cân chỉ đến từ tốc độ tăng cân, tối đa 0,5% cân nặng mỗi tuần.",
    detailVi:
      "Sàn lấy mức thấp nhất mà hướng dẫn của các hội tim mạch và béo phì Mỹ đưa ra cho người thừa cân đang giảm cân: 1.200–1.500 kcal (nữ) và 1.500–1.800 kcal (nam) mỗi ngày. " +
      "Sàn luôn thắng mọi giới hạn khác. " +
      "Nếu cân của bạn cho thấy bạn cần ít calo hơn công thức, giới hạn ăn ít vẫn tính trên số của công thức, để khi ăn đúng chỉ tiêu bạn không thiếu quá tay. " +
      "Nếu cân cho thấy bạn cần nhiều hơn công thức, chỉ tiêu theo số từ cân (tới 115% công thức khi bạn chưa trả lời “Gần đúng”), không theo một trần ăn thêm riêng. " +
      "Forge nhắc bạn khi cân giảm nhanh hơn 1,5% mỗi tuần (1,0% khi BMI dưới 20) hai tuần liền, hoặc khi chỉ tiêu nằm ở mức sàn quá 2 tuần. " +
      "Với BMI dưới 20, Forge không cho ăn ít hơn mức giữ cân dù bạn chọn giảm cân, và nói rõ lý do. " +
      "Dưới 18,5 là thiếu cân theo Tổ chức Y tế Thế giới; từ 18,5 tới dưới 20 vẫn là bình thường, Forge chỉ gọi là BMI thấp và giữ cùng mức an toàn.",
    sources: [
      JENSEN_2014,
      forge(
        "ăn ít hơn mức giữ cân tối đa 25% và 750 kcal, tính trên số lớn hơn giữa lượng calo giữ cân đang dùng và ước tính theo công thức; 500 kcal khi BMI dưới 23 và eo dưới 0,5 lần chiều cao, hoặc không giảm cân; không có trần ăn thêm riêng, phần dư chỉ theo tốc độ tăng cân (tối đa 0,5%/tuần, 0,25% khi tập trên 3 năm); sàn 1.500 kcal (nam), 1.200 kcal (nữ); nhắc khi giảm nhanh hơn 1,5%/tuần (1,0%/tuần khi BMI dưới 20) hai tuần liền, hoặc ở mức sàn quá 2 tuần; BMI dưới 20 (dưới 18,5 thiếu cân, 18,5 tới dưới 20 BMI thấp) thì không cho ăn ít hơn mức giữ cân dù chọn giảm cân",
      ),
    ],
  },
  "protein.target": {
    titleVi: "Đạm mỗi ngày",
    bodyVi:
      "Đạm giúp giữ và xây cơ, nên Forge đặt mức đạm mỗi ngày theo cân nặng của bạn. " +
      "Hôm nay bạn cần khoảng {grams} g đạm ({gPerKg} g cho mỗi kg cân nặng). " +
      "Chia ít nhất 3–4 bữa, mỗi bữa khoảng {perMeal} g. " +
      "Khi có bệnh thận, mức đạm Forge đưa ra là mức tối đa, không phải mức phải ăn đủ.",
    detailVi:
      "Mức của Forge: 1,6 g mỗi kg khi ăn đủ hoặc ăn thêm; 2,0 g mỗi kg khi ăn ít hơn mức giữ cân; 2,4 g mỗi kg khi đang giảm cân với BMI dưới 23 và vòng eo dưới 0,5 lần chiều cao. " +
      "Khi tập tạ, ăn thêm đạm có lợi cho cơ tới khoảng 1,6 g mỗi kg, sau đó gần như không thêm. " +
      "Khi ăn ít hơn mức giữ cân nhiều, 2,4 g mỗi kg giữ và tăng cơ tốt hơn 1,2 g mỗi kg. " +
      "Mức 2,4 g mỗi kg cao hơn mức tối đa 2 g mỗi kg mà Viện Dinh dưỡng khuyên cho lâu dài, nên Forge chỉ dùng nó trong trường hợp đó.",
    sources: [MORTON_2018, LONGLAND_2016],
  },
  "macros.split": {
    titleVi: "Béo, tinh bột, chất xơ",
    bodyVi:
      "Ngoài đạm, phần năng lượng còn lại chia cho chất béo và tinh bột; chất xơ có mức riêng. " +
      "Hôm nay: béo {fat} g, tinh bột {carb} g, chất xơ ít nhất {fiberMin} g, tốt nhất {fiber} g. " +
      "Tinh bột là nguồn năng lượng chính cho buổi tập, còn chất béo theo khuyến nghị sức khỏe chung.",
    detailVi:
      "Forge đặt béo khoảng 27% năng lượng và ít nhất 0,5 g mỗi kg cân nặng; tinh bột là phần còn lại. " +
      "Chất xơ khoảng 14 g mỗi 1.000 kcal, ít nhất 21 g với nam và 18 g với nữ, hoặc 20 g và 17 g từ 50 tuổi. " +
      "Viện Dinh dưỡng khuyên tinh bột chiếm 50–65% năng lượng; khi ăn nhiều đạm để giảm cân thì phần này thường thấp hơn. " +
      "Mức béo 27% của Forge cao hơn mức 25% năng lượng mà Viện Dinh dưỡng khuyên.",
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
      "Vì một số câu trả lời ở phần câu hỏi sức khỏe lúc đầu, Forge đặt giới hạn chặt hơn cho chỉ tiêu ăn. " +
      "Đang mang thai hoặc cho con bú: Forge không cho ăn ít hơn mức giữ cân. " +
      "Đang dùng insulin hoặc thuốc nhóm sulfonylurea: Forge giảm cân tối đa 0,25% cân nặng mỗi tuần. " +
      "Có bệnh thận: Forge giữ đạm tối đa 0,8 g mỗi kg cân nặng; nếu đang lọc máu, hãy theo mức đạm bác sĩ dặn. " +
      "Mức phù hợp do bác sĩ quyết định.",
    detailVi:
      "Hướng dẫn quốc tế về bệnh thận (2024) khuyên người lớn bệnh thận mạn giai đoạn 3–5 chưa lọc máu giữ khoảng 0,8 g đạm mỗi kg. " +
      "Xác nhận “Bác sĩ đã đồng ý” lúc đầu chỉ dành cho tập luyện, không gỡ giới hạn khi dùng insulin hoặc sulfonylurea. " +
      "Forge hỗ trợ tập luyện và dinh dưỡng, không thay tư vấn y tế.",
    sources: [
      KDIGO_2024,
      forge(
        "mang thai hoặc cho con bú: không ăn ít hơn mức giữ cân; insulin/sulfonylurea: giảm tối đa 0,25%/tuần; bệnh thận: đạm tối đa 0,8 g/kg",
      ),
    ],
  },
  "weight.trend": {
    titleVi: "Cân nặng trung bình",
    bodyVi:
      "Cân nặng trung bình gộp nhiều lần cân lại, nên nó cho biết bạn đang thật sự lên hay xuống cân và thường không nhảy theo từng buổi sáng. " +
      "Cân nặng trung bình của bạn hiện là {trendKg} kg. " +
      "Forge tính lại trung bình từ {restartKg} kg vì bạn đã xác nhận số này ngày {restartDay}; từ giờ trung bình sẽ đi chậm theo các lần cân mới. " +
      "Lần cân gần nhất là {lastKg} kg, khác số trung bình vì số trên cân lên xuống theo nước, muối và bữa ăn mỗi ngày. " +
      "Lần cân {excludedKg} kg chưa được tính vào trung bình vì nó khác xa các lần cân trước; nếu số đó đúng, hãy xác nhận để Forge tính trung bình lại từ số đó. " +
      "Hai tuần qua, cân nặng trung bình {direction} khoảng {rateKg} kg mỗi tuần.",
    detailVi:
      "Khi bạn nhập một số khác xa trung bình, Forge hỏi lại; nếu bạn xác nhận số đó là thật, Forge tính trung bình lại từ chính số đó. " +
      "Cân nặng lên xuống khoảng 0,35% trong tuần: thường tăng cuối tuần và giảm vào ngày thường. " +
      "Vì vậy Forge nhìn trung bình và tốc độ của 14 ngày gần nhất, không nhìn từng lần cân. " +
      "Cách cân: buổi sáng, sau khi đi vệ sinh, trước khi ăn, ít nhất 4 ngày mỗi tuần.",
    sources: [
      TURICCHI,
      forge(
        "mỗi lần cân mới chỉ kéo trung bình đi một chút (một phần mười khoảng chênh mỗi ngày), bắt đầu từ lần cân thứ 3; tốc độ theo 14 ngày; hỏi lại số lệch quá 2,5 kg hoặc 3%, lấy số lớn hơn; số đã xác nhận thì tính trung bình lại từ đó",
      ),
    ],
  },
  "checkin.calibrating": {
    titleVi: "Forge đang làm quen với cơ thể bạn",
    bodyVi:
      "Forge chưa chỉnh chỉ tiêu, vì chưa đủ số cân để biết cơ thể bạn cần bao nhiêu calo. " +
      "Forge bắt đầu chỉnh sớm nhất từ thứ Hai {readyFrom}. " +
      "7 ngày qua bạn cân {last7} lần; Forge cần ít nhất 4. " +
      "Forge đang có {points} lần cân để tính; cần ít nhất 8. " +
      "Các lần cân đó mới kéo dài {spanDays} ngày; Forge cần ít nhất 14 ngày.",
    detailVi:
      "Khi ăn uống ổn định, cân sau 2 tuần vẫn có thể lệch khoảng 1,2 kg, phần lớn là nước và cơ, nên Forge cần đủ số liệu mới chỉnh. " +
      "Sau khi chỉ tiêu đổi nhiều, Forge bỏ qua 7 ngày cân đầu; nếu bạn ngừng cân quá 7 ngày, Forge đếm lại từ đầu. " +
      "Khi bạn đổi mục tiêu, hoặc xác nhận một số cân khác xa thường lệ, Forge cũng làm quen lại từ đầu.",
    sources: [
      BHUTANI,
      forge(
        "chờ đủ 14 ngày cân, ít nhất 4 lần cân trong 7 ngày gần nhất và 8 lần trong các tuần Forge dùng để tính; bỏ 7 ngày sau khi chỉ tiêu đổi nhiều; nghỉ cân quá 7 ngày, hoặc xác nhận một số cân khác xa, thì bắt đầu lại",
      ),
    ],
  },
  "checkin.weekly_adjust": {
    titleVi: "Chỉnh calo hằng tuần",
    bodyVi:
      "Mỗi thứ Hai, Forge xem cân nặng của bạn đổi thế nào để quyết định có chỉnh chỉ tiêu calo hay không. " +
      "Từ thứ Hai, chỉ tiêu đổi từ {from} kcal thành {to} kcal. " +
      "Tính lại thì chỉ tiêu chỉ khác số cũ chưa tới 50 kcal, nên Forge giữ nguyên {kept} kcal. " +
      "Qua {points} lần cân gần nhất, cân của bạn {direction} khoảng {observedKg} kg mỗi tuần, nên Forge tính lượng calo giữ cân của bạn là {maintenance} kcal.",
    detailVi:
      "Mỗi tuần chỉ tiêu đổi tối đa 150 kcal mỗi ngày, và Forge bỏ qua thay đổi dưới 50 kcal, trừ khi cân lệch cùng chiều hai tuần liền. " +
      "Phải cân hằng ngày hơn 28 ngày mới biết chắc bạn ăn dư hay thiếu bao nhiêu calo, nên Forge chỉnh từng bước nhỏ.",
    sources: [
      HALL_CHOW,
      forge(
        "đường thẳng qua các lần cân 14–28 ngày, ít bị một số lạ kéo lệch; mỗi lần chỉnh 40% phần chênh; tối đa ±150 kcal/ngày mỗi tuần; bỏ qua thay đổi dưới 50 kcal, trừ khi lệch cùng chiều hai tuần liền",
      ),
    ],
  },
  "checkin.intake": {
    titleVi: "Ăn so với chỉ tiêu",
    bodyVi:
      "Forge hỏi bạn ăn so với chỉ tiêu thế nào, vì cân nặng chỉ nói đúng khi biết bạn đã ăn ra sao. " +
      "Tuần qua bạn báo đã ăn {intake} chỉ tiêu, nên cân của tuần đó không cho biết lượng calo giữ cân thật; Forge giữ chỉ tiêu và không dùng các lần cân của tuần đó để chỉnh. " +
      "Không trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu. " +
      "Trả lời thật giúp Forge chỉnh đúng hơn; không có câu trả lời nào là sai.",
    detailVi:
      "Khi số Forge tính từ cân cao hơn ước tính theo công thức, Forge không nâng lượng calo giữ cân quá 15% trên ước tính cho tới khi bạn trả lời “Gần đúng”. " +
      "Khi bạn chưa trả lời và đã ghi món ít nhất 4 trong 7 ngày, Forge so trung bình calo ghi được với chỉ tiêu. " +
      "Nghiên cứu so cách ghi món với cách đo chuẩn (nước đánh dấu kép) thấy người ta thường ghi thiếu calo, nên Forge chỉ tự điền khi số ghi đã cao hơn chỉ tiêu quá 10%: khi đó bạn chắc chắn đã ăn nhiều hơn. " +
      "Số ghi bằng hoặc thấp hơn chỉ tiêu có thể do quên ghi món, nên Forge chỉ cho bạn xem, không tự dùng. " +
      "Vì vậy câu trả lời của bạn vẫn là nguồn chính.",
    sources: [
      BURROWS_2019,
      forge(
        "tự điền “Nhiều hơn” khi 4/7 ngày ghi món trung bình vượt chỉ tiêu quá 10%; hỏi một chạm mỗi tuần; ăn ít hơn hoặc nhiều hơn chỉ tiêu thì giữ chỉ tiêu và không dùng các lần cân của tuần đó cho các lần chỉnh sau; không trả lời thì coi là gần đúng, trừ giới hạn trên (115% ước tính): vượt mức đó cần câu trả lời “Gần đúng”",
      ),
    ],
  },
  "checkin.recheck": {
    titleVi: "Xem lại cách ăn và cách cân",
    bodyVi:
      "Số Forge tính từ cân của bạn khác xa công thức, nên Forge dừng ở một giới hạn và nhờ bạn xem lại cách ăn, cách cân. " +
      "Theo công thức, lượng calo giữ cân của bạn khoảng {prior} kcal, và Forge chỉ dùng số tính từ cân trong khoảng {low}–{high} kcal. " +
      "Số của bạn đang chạm giới hạn {edge} của khoảng này, nên Forge dừng ở đó và không hạ chỉ tiêu thêm. " +
      "Hãy xem lại: bạn có ăn gần đúng chỉ tiêu không, và có cân buổi sáng ít nhất 4 ngày mỗi tuần không?",
    detailVi:
      "Khoảng Forge cho phép là 85–115% ước tính theo công thức; giới hạn trên được nâng tới số bạn đã xác nhận bằng “Gần đúng” nếu số đó cao hơn. " +
      "Giới hạn dưới luôn giữ, để bạn không ăn quá ít. " +
      "Giới hạn trên thì khác: tuần nào bạn trả lời “Gần đúng”, Forge tin số cân của bạn và cho vượt giới hạn trên. " +
      "Nhu cầu của từng người có thể lệch khoảng 480 kcal mỗi ngày so với công thức, nhưng số tính từ cân chỉ đúng khi bạn ăn gần đúng chỉ tiêu và cân đều. " +
      "Lệch xa như vậy có thể do lượng ăn khác chỉ tiêu, do cân không đều, hoặc do cơ thể bạn khác công thức.",
    sources: [
      NNR_2023,
      forge(
        "số tính từ cân không dưới 85% ước tính theo công thức; không vượt 115% ước tính, hoặc số bạn đã xác nhận bằng “Gần đúng” nếu cao hơn, trừ tuần bạn trả lời “Gần đúng”; chạm giới hạn thì dừng ở đó, không hạ chỉ tiêu và nhờ bạn xem lại",
      ),
    ],
  },
  "progress.weight_band": {
    titleVi: "Ước đoán là một khoảng",
    bodyVi:
      "Forge chỉ đoán được một khoảng, không phải một con số chắc chắn, vì cân thay đổi chậm và khác nhau ở mỗi người. " +
      "Nếu bám chỉ tiêu hiện tại, sau {weeks} tuần cân nặng trung bình có thể nằm trong khoảng {low}–{high} kg. " +
      "Cân phản ứng chậm với thay đổi ăn uống: khoảng 1 năm mới đi được nửa đường tới mức ổn định mới. " +
      "Khoảng này rộng dần theo thời gian: thêm khoảng 1 kg cộng 0,16 kg mỗi tuần về mỗi phía, và Forge chỉ đoán tới 12 tuần. " +
      "Đây là khoảng để tham khảo, không phải lời hứa.",
    sources: [HALL_2011, forge("khoảng ±(1 kg + 0,16 kg mỗi tuần), chỉ tới 12 tuần")],
  },
  "progress.strength_range": {
    titleVi: "Sức mạnh tăng nhanh cỡ nào?",
    bodyVi:
      "Sức mạnh tăng nhanh lúc mới tập rồi chậm dần, nên Forge so bạn với người cùng trình độ. " +
      "Với trình độ {level}, sức nâng thường tăng khoảng {range} mỗi 4 tuần nếu tập đều. " +
      "Khoảng của Forge cho sức nâng tối đa (ước tính) mỗi 4 tuần: mới tập 2–8%, đã tập đều 1–3 năm 1–4%, trên 3 năm 0–1,5%. " +
      "Trong các nghiên cứu dài từ 4 tuần tới 2 năm, sức mạnh tăng khoảng 40% ở người chưa tập, 16–20% ở người đã tập, 10% ở người tập lâu và 2% ở vận động viên giỏi. " +
      "Ở các nghiên cứu 11–16 tuần, phần lớn mức tăng nằm trong 4–8 tuần đầu. " +
      "Mức tăng khác nhau nhiều giữa người với người.",
    sources: [
      KRAEMER,
      forge(
        "sức nâng tối đa (ước tính) mỗi 4 tuần: mới tập 2–8%, đã tập đều 1–3 năm 1–4%, trên 3 năm 0–1,5%",
      ),
    ],
  },
  "progress.e1rm_trend": {
    titleVi: "Sức nâng tối đa (ước tính)",
    bodyVi:
      "Sức nâng tối đa (ước tính) là mức tạ bạn có thể nâng đúng 1 lần (e1RM), Forge tính từ các hiệp bạn ghi nên bạn không cần thử tạ nặng. " +
      "Lần gần nhất, sức nâng tối đa của bạn ở bài {exercise} khoảng {e1rm} kg. " +
      "Forge tính từ mức tạ, số lần và số lần còn dư; bỏ trống số lần còn dư thì tính như không còn dư. " +
      "Đo lại sức nâng tối đa thường lệch khoảng 4%, còn vận động viên cử tạ sức mạnh chỉ tăng khoảng 1% mỗi tháng. " +
      "Vì vậy hãy nhìn sức nâng qua nhiều tuần, đừng nhìn một buổi.",
    sources: [GRGIC, LATELLA],
  },
  "progress.lean_gain_range": {
    titleVi: "Tăng cơ nhanh cỡ nào?",
    bodyVi:
      "Forge không đo được cơ, nên chỉ cho bạn biết người ta thường tăng cơ nhanh cỡ nào. " +
      "Các chương trình tập tạ dài trung bình khoảng 10 tuần làm khối cơ của nam tăng trung bình khoảng 1,5 kg (1,3–1,8). " +
      "Ở người đã tập, ăn thêm nhiều hơn chủ yếu là thêm mỡ. " +
      "Tốc độ tăng cân mục tiêu của bạn là {rate}% cân nặng mỗi tuần. " +
      "Hãy theo dõi cả vòng eo và sức nâng tối đa.",
    sources: [BENITO, HELMS_2023],
  },
  "progress.cut_expectation": {
    titleVi: "Giảm cân mà vẫn giữ sức",
    bodyVi:
      "Khi đang giảm cân, giữ được mức tạ đã là kết quả tốt. " +
      "Ăn ít hơn mức giữ cân khoảng 500 kcal mỗi ngày làm mất phần cơ tăng thêm khi tập tạ, nhưng sức mạnh vẫn tăng tương đương. " +
      "Trong một nghiên cứu, nhóm giảm khoảng 0,7% cân mỗi tuần vẫn tăng khoảng 2% khối nạc, nhóm giảm khoảng 1% mỗi tuần thì không. " +
      "Tốc độ giảm mục tiêu của bạn là {rate}% cân nặng mỗi tuần. " +
      "Vì vậy khi bạn đang giảm cân, Forge không giảm tạ hay đổi bài chỉ vì sức nâng đi ngang.",
    sources: [MURPHY, GARTHE_2011],
  },
  "body.measures": {
    titleVi: "BMI và vòng eo",
    bodyVi:
      "BMI và tỉ lệ eo/chiều cao giúp bạn theo dõi cơ thể, không dùng để chấm điểm ngoại hình. " +
      "BMI của bạn là {bmi}. " +
      "Tỉ lệ eo/chiều cao của bạn là {whtr}. " +
      "Ngưỡng BMI của Bộ Y tế 2022: dưới 18,5 thiếu cân, 18,5–22,9 bình thường, 23–24,9 thừa cân, từ 25 béo phì. " +
      "Trong khoảng bình thường, Forge tách riêng 18,5–19,9 là BMI thấp: khi bạn chọn giảm cân ở mức này, Forge giữ chỉ tiêu ở mức giữ cân. " +
      "Tỉ lệ eo/chiều cao nên dưới 0,5, theo hướng dẫn y tế của Anh.",
    sources: [TRAN_2026, SATTAR_2026],
  },
  "body.waist": {
    titleVi: "Đo vòng eo",
    bodyVi:
      "Vòng eo cho biết mỡ bụng thay đổi thế nào, nên mỗi lần cần đo cùng cách và cùng chỗ. " +
      "Vòng eo gần nhất của bạn là {cm} cm. " +
      "Cách đo: ở giữa xương sườn dưới cùng và mào chậu (xương hông), buổi sáng, sau khi thở ra bình thường; đo 2 lần rồi lấy trung bình. " +
      "Luôn đo ở cùng một chỗ, vì đổi chỗ đo làm số đo lệch. " +
      "Vòng eo đổi chậm, nên Forge nhắc đo theo lịch bạn chọn và chỉ so sánh qua nhiều tuần. " +
      "Số đo lệch nhiều so với lần đo gần đây thì Forge hỏi lại trước khi lưu. " +
      "Vòng eo dùng cho tỉ lệ eo/chiều cao, và cùng BMI quyết định Forge có giảm cân chậm hơn cho bạn hay không (khi BMI dưới 23 và vòng eo dưới 0,5 lần chiều cao).",
    sources: [
      BROWNING_2010,
      forge(
        "đo mỗi tuần (hoặc mỗi 3 ngày); so trung bình 14 ngày gần nhất với 14 ngày cách đó 4 tuần, chỉ báo thay đổi từ 2,5 cm trở lên; hỏi lại khi lệch quá 3 cm so với lần đo trong 35 ngày trước (chưa đo lần nào thì so với số đo lúc bắt đầu)",
      ),
    ],
  },
  "checkin.ai_comment": {
    titleVi: "Nhận xét tuần do AI viết",
    bodyVi:
      "AI chỉ viết lại bằng lời, còn mọi con số trong nhận xét tuần đều do Forge tự tính. " +
      "Forge tính các con số về calo bằng các quy tắc đã được kiểm tra kỹ; câu nào của AI có số lạ thì bị bỏ. " +
      "Tự theo dõi đi kèm mục tiêu và phản hồi giúp nhiều hơn tự theo dõi một mình. " +
      "Tin nhắn phản hồi tự động mỗi ngày không giúp giảm cân thêm so với chỉ tự theo dõi, nên Forge chỉ viết một nhận xét mỗi tuần. " +
      "Chưa có thử nghiệm nào cho thấy nhận xét do AI viết giúp tập hay ăn tốt hơn. " +
      "Nếu AI hỏng, thay đổi của tuần vẫn được áp dụng, chỉ thiếu phần nhận xét.",
    sources: [MICHIE_2009, BURKE_2022],
  },
  "habit.if_then": {
    titleVi: "Kế hoạch “nếu… thì…”",
    bodyVi:
      "Kế hoạch “nếu… thì…” giúp bạn nhớ đi tập, bằng cách gắn việc tập với một tình huống cụ thể trong ngày. " +
      "Ví dụ: “nếu tan làm thì đi thẳng tới phòng tập”. " +
      "Với việc vận động, cách này giúp ở mức nhỏ đến vừa, theo hai tổng quan nghiên cứu. " +
      "Có thêm kế hoạch cho lúc gặp trở ngại thì giúp hơn, và kế hoạch được nhắc lại thì giúp hơn. " +
      "Vì vậy Forge hiện kế hoạch của bạn mỗi ngày trên Hôm nay.",
    sources: [SILVA_2018, BELANGER_GRAVEL_2013],
  },
  "habit.missed_once": {
    titleVi: "Lỡ một buổi: không sao",
    bodyVi:
      "Lỡ một buổi không sao: chỉ cần tập lại ở ngày tập kế tiếp. " +
      "Lỡ một lần không ảnh hưởng đáng kể tới việc tạo thói quen. " +
      "Áp lực đạt mục tiêu và cảm giác tội lỗi từ app theo dõi ăn uống, tập luyện gắn với dấu hiệu rối loạn ăn uống. " +
      "Vì vậy Forge không phạt, không có ngày đỏ, và chuỗi tuần giữ nguyên. " +
      "Forge chỉ mời bạn tập lại ở ngày tập kế tiếp.",
    sources: [LALLY_2010, ANDERBERG_2025],
  },
  "habit.never_miss_twice": {
    titleVi: "Đừng bỏ hai lần liền",
    bodyVi:
      "Sau một buổi lỡ, điều quan trọng nhất là đừng lỡ thêm buổi nữa. " +
      "Trong một nghiên cứu với 61.293 hội viên phòng gym suốt 4 tuần, cách hiệu quả nhất là thưởng nhỏ để khuyến khích quay lại sau một buổi lỡ. " +
      "Quy tắc “không bỏ hai lần liền” là cách Forge tự chọn, chưa có thử nghiệm so sánh trực tiếp. " +
      "Không cần tập bù; tập lại là đủ.",
    sources: [
      MILKMAN_2021,
      forge(
        "ngày tập dự kiến: ngày mà nếu không tập thì tuần đó chậm hơn nhịp đều; tuần đã đủ số buổi trừ 1 thì không còn ngày lỡ; lỡ hai ngày dự kiến liền thì mời quay lại bằng buổi ngắn, không bù buổi, không phạt",
      ),
    ],
  },
  "habit.minimum_session": {
    titleVi: "Buổi ngắn vẫn được tính",
    bodyVi:
      "Hôm bận, một buổi ngắn 25 phút vẫn được tính và tốt hơn bỏ hẳn. " +
      "Tập tạ gọn thời gian vẫn tăng được sức mạnh và cơ, nếu ưu tiên bài nhiều khớp và mỗi nhóm cơ có ít nhất khoảng 4 hiệp mỗi tuần. " +
      "Buổi ngắn giúp bạn giữ được nhịp tập. " +
      "Forge rút gọn buổi theo thứ tự ưu tiên bài (xem thẻ “Gọn theo thời gian”).",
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
