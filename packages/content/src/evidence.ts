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
  /**
   * English, shown when the app is in English: the same sentences one for one, with the same
   * `{param}` in each, so `explain` drops the same ones.
   */
  titleEn?: string;
  bodyEn?: string;
  detailEn?: string;
  sources: Array<{
    citation: string;
    /** The citation in English, where `citation` holds Vietnamese words. */
    citationEn?: string;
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
// Moved from topics/training.ts, where the edu.deload topics cite them too.
export const COLEMAN_2024: Source = {
  citation: "Coleman M et al. 2024, PeerJ",
  doi: "10.7717/peerj.16777",
  pmid: "38274324",
  strength: "weak",
};
export const ROGERSON_2024: Source = {
  citation: "Rogerson D et al. 2024, Sports Med Open",
  doi: "10.1186/s40798-024-00691-y",
  pmid: "38499934",
  strength: "weak",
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
  citationEn: "Bell L et al. 2023, Sports Med Open (Delphi consensus)",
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
  citationEn: "Riebe D et al. 2015, Med Sci Sports Exerc (pre-exercise health screening, ACSM)",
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
// The jump block card (spec §4.6), from plyometrics.txt §7 as plyometrics.verify.json corrected it;
// PMID and DOI read on PubMed on 2026-11-08.
export const OXFELDT_2019: Source = {
  citation: "Oxfeldt M et al. 2019, Scand J Med Sci Sports",
  doi: "10.1111/sms.13487",
  pmid: "31136014",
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
export const NASEM_2023: Source = {
  citation:
    "National Academies (NASEM) 2023, Dietary Reference Intakes for Energy, ch. 5, tables 5-13 and 5-14",
  doi: "10.17226/26818",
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
  citationEn: "Tran et al. 2026, J ASEAN Fed Endocr Soc (Vietnam Ministry of Health Decision 2892)",
  doi: "10.15605/jafes.041.02.5583",
  pmid: "42802762",
  strength: "moderate",
};
export const SATTAR_2026: Source = {
  citation: "Sattar et al. 2026, J Endocrinol Invest (khung WHtR của NICE)",
  citationEn: "Sattar et al. 2026, J Endocrinol Invest (NICE waist-to-height framework)",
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
/** A rule Forge chose itself; `whatEn` says the same in English (a generic line when absent). */
export const forge = (what: string, whatEn?: string): Source => ({
  citation: `Forge tự chọn mức này, chưa có nghiên cứu riêng: ${what}`,
  citationEn: whatEn
    ? `Forge's own rule, not yet tested in a study: ${whatEn}`
    : "Forge's own rule, not yet tested in a study",
  strength: "heuristic",
});

// Body-analysis addendum §9 (2026-11-04); each PMID checked on PubMed (esummary) the same day.
export const GRANT_1980: Source = {
  citation:
    "Grant JP, Handbook of Total Parenteral Nutrition, 1980 (bảng in lại trong bài của Vaziri Y và cộng sự, Iran J Public Health, 2015)",
  citationEn:
    "Grant JP, Handbook of Total Parenteral Nutrition, 1980 (table reprinted in Vaziri Y and colleagues, Iran J Public Health, 2015)",
  strength: "heuristic",
};
export const MEDLINEPLUS_FRAME: Source = {
  citation: "MedlinePlus, Calculating body frame size (US National Library of Medicine, 2024)",
  strength: "heuristic",
};
export const PETERS_ESTON_1993: Source = {
  citation: "Peters DM, Eston R 1993, J Sports Sci",
  pmid: "8450591",
  strength: "weak",
};
export const BUTT: Source = {
  citation:
    "Butt C, Your Maximum Muscular Bodyweight and Measurements (weightrainer.net, chưa bình duyệt)",
  citationEn:
    "Butt C, Your Maximum Muscular Bodyweight and Measurements (weightrainer.net, not peer reviewed)",
  strength: "heuristic",
};
export const KOURI_1995: Source = {
  citation: "Kouri EM et al. 1995, Clin J Sport Med",
  pmid: "7496846",
  strength: "moderate",
};
export const KIM_2026: Source = {
  citation: "Kim H et al. 2026, Nutrients (KNHANES, InBody 970)",
  pmid: "42074983",
  strength: "moderate",
};
export const CHEN_2020: Source = {
  citation: "Chen LK et al. 2020, J Am Med Dir Assoc (AWGS 2019)",
  pmid: "32033882",
  strength: "strong",
};
export const DO_2025: Source = {
  citation: "Do KT et al. 2025, J Cachexia Sarcopenia Muscle (Vietnam Osteoporosis Study)",
  pmid: "39790036",
  strength: "moderate",
};
export const LING_2011: Source = {
  citation: "Ling CH et al. 2011, Clin Nutr",
  pmid: "21555168",
  strength: "moderate",
};
export const SCHOENFELD_2020_BIA: Source = {
  citation: "Schoenfeld BJ et al. 2020, J Strength Cond Res",
  pmid: "29927888",
  strength: "moderate",
};
export const MCLESTER_2020: Source = {
  citation: "McLester CN et al. 2020, J Clin Densitom",
  pmid: "30472111",
  strength: "moderate",
};
export const BOSHNJAKU_2021: Source = {
  citation: "Boshnjaku A et al. 2021, Data Brief",
  pmid: "33889693",
  strength: "moderate",
};
export const TINSLEY_2017: Source = {
  citation: "Tinsley GM et al. 2017, Med Sci Sports Exerc",
  pmid: "27875499",
  strength: "moderate",
};
export const INBODY_270: Source = {
  citation: "InBody270 User's Manual và trang giải thích kết quả InBody 270 (tài liệu của hãng)",
  citationEn: "InBody270 User's Manual and InBody 270 result-sheet page (manufacturer documents)",
  strength: "heuristic",
};
export const ANSUR_FORGE = forge(
  "chênh lệch bình thường giữa các vòng, vai so với ngực và cổ chân ước tính, Forge tự tính trên số đo công khai của quân đội Mỹ (ANSUR II, 4.082 nam)",
  "normal gaps between sites, shoulders against chest and the ankle estimate, Forge's own analysis of public US Army measurements (ANSUR II, 4,082 men)",
);

export const STANDARDS_FORGE = forge(
  "chuẩn từng vòng đo là nửa giữa của nam eo gọn cùng chiều cao và cỡ xương, Forge tự tính trên số đo công khai của quân đội Mỹ (ANSUR II, 1.259 nam eo gọn) và khảo sát sức khỏe Mỹ (NHANES 1999–2006, 1.846 nam 18–45 tuổi, cho vòng đùi)",
  "each site's standard is the middle half of lean men of the same height and frame, Forge's own analysis of public US Army measurements (ANSUR II, 1,259 lean men) and the US health survey (NHANES 1999–2006, 1,846 men aged 18–45, for the thigh)",
);

export const MAEO_2023: Source = {
  citation: "Maeo S et al. 2023, Eur J Sport Sci",
  pmid: "35819335",
  strength: "moderate",
};

export const WATSON_2015: Source = {
  citation: "Watson NF et al. 2015, Sleep (AASM/SRS)",
  pmid: "26039963",
  strength: "strong",
};
export const HUBAL_2005: Source = {
  citation: "Hubal MJ et al. 2005, Med Sci Sports Exerc",
  pmid: "15947721",
  strength: "moderate",
};
// Addendum §2.5, the ladder's sources, each checked on Crossref and PubMed on 2026-11-04.
export const SCARPELLI_2022: Source = {
  citation: "Scarpelli MC et al. 2022, J Strength Cond Res",
  doi: "10.1519/JSC.0000000000003558",
  pmid: "32108724",
  strength: "weak",
};
export const ENES_2024: Source = {
  citation: "Enes A et al. 2024, Med Sci Sports Exerc",
  doi: "10.1249/MSS.0000000000003317",
  pmid: "37796222",
  strength: "moderate",
};
export const BARSUHN_2025: Source = {
  citation: "Barsuhn A et al. 2025, J Appl Physiol",
  doi: "10.1152/japplphysiol.00476.2024",
  pmid: "39665246",
  strength: "moderate",
};
export const RANTILA_2026: Source = {
  citation: "Räntilä A et al. 2026, J Sci Sport Exerc",
  doi: "10.1007/s42978-026-00387-7",
  strength: "weak",
};
export const DAMAS_2016: Source = {
  citation: "Damas F et al. 2016, Eur J Appl Physiol",
  pmid: "26280652",
  strength: "moderate",
};

const BY_RULE: Record<RuleId, Omit<EvidenceCard, "ruleId">> = {
  "calibration.first_set": {
    titleVi: "Thử tạ để tìm mức hợp",
    bodyVi:
      "Forge cần biết bạn khỏe tới đâu ở bài này thì mới chọn được mức tạ vừa sức. " +
      "Forge dùng sức nâng tối đa (ước tính): mức tạ bạn có thể nâng đúng 1 lần (e1RM), tính từ mức tạ, số lần và số lần bạn còn dư. " +
      "Số liệu lấy từ mức tạ bạn khai lúc đầu, hoặc từ hiệp thử tạ: bạn tự chọn mức tạ và dừng khi còn dư vài lần. " +
      "Cách tính này chỉ chuẩn khi số lần làm được cộng số lần còn dư không quá 10–12. " +
      "Lần gần nhất, sức nâng tối đa của bạn khoảng {e1rm} kg. " +
      "Ai cũng hay đoán lệch số lần còn dư khoảng 1 lần, nên Forge chỉnh tạ dần theo số bạn ghi.",
    titleEn: "Test sets to find your weight",
    bodyEn:
      "Forge needs to know how strong you are on this lift before it can pick a weight that suits you. " +
      "It uses your estimated one-rep max (e1RM): the most you could lift once, worked out from the weight, the reps and the reps you had left. " +
      "The numbers come from the weights you entered at the start, or from a test set: you pick a weight and stop with a few reps left. " +
      "This estimate only holds when the reps you did plus the reps you had left come to 10–12 or fewer. " +
      "Last time, your estimated max was about {e1rm} kg. " +
      "Most people misjudge their reps left by about 1, so Forge adjusts the weight gradually from what you log.",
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
    titleEn: "Adding weight",
    bodyEn:
      "The weight goes up one step this session, because you nailed every set last time. " +
      "Every set reached the top of the rep range with the reps left you were aiming for. " +
      "The weight goes from {from} kg to {to} kg, the smallest step your equipment allows. " +
      "Forge adds reps first, then adds weight once you reach the top of the range (double progression). " +
      "Adding reps and adding weight both make you stronger.",
    sources: [PLOTKIN],
  },
  "progression.reps_first": {
    titleVi: "Tăng số lần trước, tăng tạ sau",
    bodyVi:
      "Buổi này giữ nguyên tạ và tập thêm lần, vì nấc tạ kế tiếp của bài này nặng lên quá nhiều. " +
      "Lần trước, hiệp nào bạn cũng làm tới số lần cao nhất của bài mà vẫn còn dư như mục tiêu. " +
      "Nhưng nấc tạ nhỏ nhất nặng hơn 10% mức tạ đang dùng, nên Forge cho tăng số lần trước. " +
      "Số lần cao nhất mới là {reps} lần. " +
      "Khi đã làm hơn số lần ban đầu 3 lần, Forge mới tăng tạ, hoặc sớm hơn nếu hiệp nào cũng còn dư hơn mục tiêu từ 2 lần trở lên và số lần cho thấy mức tạ mới vẫn vừa sức. " +
      "Một thử nghiệm 8 tuần cho thấy tăng số lần giúp cơ to lên ngang với tăng tạ.",
    titleEn: "Reps first, then weight",
    bodyEn:
      "This session keeps the weight and adds reps, because the next weight step on this lift is too big a jump. " +
      "Last time, every set reached the top of the rep range with the reps left you were aiming for. " +
      "But the smallest step is more than 10% of your current weight, so Forge adds reps first. " +
      "Your new top of the range is {reps} reps. " +
      "Once you do 3 reps more than the original range, Forge adds weight, or sooner if every set left at least 2 more reps than the target and your reps show the new weight still fits. " +
      "An 8-week trial found that adding reps built muscle as well as adding weight.",
    sources: [
      PLOTKIN,
      forge(
        "tăng số lần trước khi nấc tạ nặng hơn 10%, thêm tối đa 3 lần",
        "add reps first when the next step is over 10% heavier, up to 3 more reps",
      ),
    ],
  },
  "progression.restore": {
    titleVi: "Quay lại mức tạ cũ",
    bodyVi:
      "Buổi này quay lại mức tạ bạn đã tập trước buổi nhẹ. " +
      "Buổi trước nhẹ hơn có chủ đích (sau ngày ốm, trong thời gian quay lại sau kỳ nghỉ, hoặc khi bạn chọn tập nhẹ hơn), và ít nhất một nửa số hiệp bạn vẫn làm đủ số lần thấp nhất. " +
      "Mức tạ trở lại từ {from} kg lên {to} kg như trước buổi nhẹ. " +
      "Đây là mức bạn đã quen, chưa phải tăng tạ mới; Forge tăng tạ tiếp khi bạn làm tới số lần cao nhất.",
    titleEn: "Back to your usual weight",
    bodyEn:
      "This session goes back to the weight you used before the lighter one. " +
      "The last session was lighter on purpose (after a sick day, while coming back from a break, or when you chose a lighter workout), and at least half the sets still reached the bottom of the rep range. " +
      "The weight goes from {from} kg back to {to} kg, as before the lighter session. " +
      "This is a weight you already know, not a new step; Forge adds weight again once you reach the top of the range.",
    sources: [
      forge(
        "sau buổi nhẹ có chủ đích, ít nhất một nửa số hiệp đủ số lần thấp nhất thì quay thẳng lại mức tạ cũ",
        "after a lighter session on purpose, go straight back to the previous weight when at least half the sets reached the bottom of the range",
      ),
    ],
  },
  "progression.decrease": {
    titleVi: "Giảm tạ hoặc số lần",
    bodyVi:
      "Buổi này nhẹ đi một chút để bạn làm lại được đủ số lần. " +
      "Hai buổi liền, phần lớn hiệp của bài này chưa làm đủ số lần thấp nhất, nên Forge giảm tạ khoảng 5%, hoặc hạ số lần thấp nhất khi bài không dùng tạ hay nấc tạ nhỏ nhất của bài bớt quá nhiều. " +
      "Mức tạ giảm từ {from} kg xuống {to} kg. " +
      "Buổi này giữ {from} kg, số lần thấp nhất còn {reps}. " +
      "Bài này tập bằng sức nặng cơ thể nên số lần thấp nhất còn {bottom}; nếu vẫn quá khó, bấm nút Đổi bài để chọn bài khác. " +
      "Khi bạn làm lại được đủ số lần, Forge tăng dần trở lại như bình thường.",
    titleEn: "Lowering the weight or reps",
    bodyEn:
      "This session is a little easier so you can hit your reps again. " +
      "Two sessions in a row, most sets of this lift fell short of the bottom of the rep range, so Forge lowers the weight by about 5%, or lowers the bottom of the range when the lift uses no weight or its smallest weight step would take off too much. " +
      "The weight goes from {from} kg down to {to} kg. " +
      "This session stays at {from} kg, with the bottom of the range at {reps}. " +
      "This lift uses your bodyweight, so the bottom of the range is now {bottom}; if it is still too hard, tap Swap exercise to pick another one. " +
      "Once you hit your reps again, Forge builds back up as usual.",
    sources: [
      forge(
        "giảm 5% sau 2 buổi liền không đủ số lần; khi nấc tạ nhỏ nhất bớt quá 1,5 lần mức đó, hoặc bài không dùng tạ, thì giữ tạ và hạ số lần thấp nhất đi 1",
        "lower by 5% after 2 sessions in a row short of reps; when the smallest step would take off over 1.5 times that, or the lift uses no weight, keep the weight and lower the bottom of the range by 1",
      ),
    ],
  },
  "autoreg.adjust": {
    titleVi: "Chỉnh tạ trong buổi",
    bodyVi:
      "Hiệp sau được chỉnh tạ vì hiệp vừa rồi nặng hơn hoặc nhẹ hơn dự tính. " +
      "Forge chỉnh khi số lần còn dư lệch mục tiêu từ 2 lần trở lên. " +
      "Mỗi lần lệch ứng với khoảng 2,5% mức tạ, tính tối đa 4 lần. " +
      "Forge chỉ chỉnh với hiệp không quá 12 lần, vì hiệp càng dài thì càng khó đoán đúng số lần còn dư. " +
      "Chỉnh tạ theo số lần còn dư cho kết quả không kém tập theo một mức tạ cố định.",
    titleEn: "Adjusting weight mid-workout",
    bodyEn:
      "The next set's weight changed because the last set felt heavier or lighter than planned. " +
      "Forge adjusts when your reps left differ from the target by 2 or more. " +
      "Each rep of difference is worth about 2.5% of the weight, counting up to 4 reps. " +
      "Forge only adjusts sets of 12 reps or fewer, because the longer the set, the harder it is to judge reps left. " +
      "Adjusting by reps left works at least as well as training with a fixed weight.",
    sources: [
      HELMS,
      forge(
        "2,5% mức tạ cho mỗi lần còn dư khác mục tiêu",
        "2.5% of the weight for each rep left off target",
      ),
    ],
  },
  "volume.band": {
    titleVi: "Số hiệp mỗi tuần",
    bodyVi:
      "Forge đếm số hiệp mỗi tuần của từng nhóm cơ, để bạn tập đủ mà không quá sức. " +
      "Lần này nhóm cơ {muscle} bị bớt ít nhất 1 hiệp, vì buổi tập được cắt cho vừa thời gian hoặc phòng tập thiếu dụng cụ. " +
      "Bài dùng chính nhóm cơ đó tính 1 hiệp, bài dùng phụ tính nửa hiệp. " +
      "Tập nhiều hiệp hơn mỗi tuần thì cơ to hơn, nhưng mỗi hiệp thêm lợi ít dần; một tổng hợp lớn thấy cơ phát triển nhiều hơn khi tập từ 10 hiệp mỗi tuần trở lên, ở cả người mới lẫn người đã tập. " +
      "Forge nhắm 10–16 hiệp mỗi tuần cho các nhóm cơ lớn (người tập lâu năm 12–20), và ít nhất 6 hiệp cho tay trước, tay sau, vai sau, bắp chân và bụng, vì các nhóm này còn được tập thêm qua các bài nhiều khớp. " +
      "Người mới chỉ khác ở mức tạ: bắt đầu nhẹ bằng hiệp thử tạ rồi tăng dần.",
    titleEn: "Sets per week",
    bodyEn:
      "Forge counts weekly sets for each muscle group, so you do enough without overdoing it. " +
      "This time your {muscle} lost at least 1 set, because the workout was trimmed to fit your time or your gym lacks the equipment. " +
      "A lift that works the muscle directly counts as 1 set; one that works it as a helper counts as half. " +
      "More weekly sets build more muscle, with smaller gains for each extra set; a large review found more growth from 10 or more sets a week, in beginners and trained lifters alike. " +
      "Forge aims for 10–16 sets a week for large muscles (long-time lifters 12–20), and at least 6 for biceps, triceps, rear delts, calves and abs, which also get work from compound lifts. " +
      "Beginners differ only in the weight: start light with test sets, then build up.",
    sources: [CURRIER_2026, PELLAND],
  },
  "time.boxed": {
    titleVi: "Gọn theo thời gian",
    bodyVi:
      "Buổi tập được cắt ngắn cho vừa số phút bạn có. " +
      "Trước tiên Forge bớt hiệp bật nhảy và bỏ bài tay thêm, nếu buổi có. " +
      "Sau đó Forge lấy từng hiệp ở chỗ cả tuần còn dư nhiều nhất so với mức tối thiểu của mỗi nhóm cơ, để phần bị cắt chia đều cho các nhóm cơ thay vì dồn vào một nhóm: bài bổ trợ xuống 1 hiệp rồi mới bỏ, bài phụ còn 2 hiệp hoặc bỏ hẳn, còn bài phụ đầu tiên và bài bụng luôn được giữ. " +
      "Phần bật nhảy được bỏ trước khi có bài bổ trợ nào xuống dưới 2 hiệp. " +
      "Chỉ khi vẫn chưa vừa, bài chính mới xuống 3 hiệp, rồi bài phụ còn 1 hiệp. " +
      "Mỗi lần chỉ cắt một chỗ, và dừng ngay khi vừa thời gian.",
    titleEn: "Fit to your time",
    bodyEn:
      "The workout was shortened to fit the minutes you have. " +
      "First Forge trims the jump sets and drops the extra arm exercise, if the workout has them. " +
      "Then it takes one set at a time from wherever your week has the most to spare over each muscle's minimum, so the cuts are spread across muscles instead of landing on one: accessories go down to 1 set before they go, secondary lifts keep 2 or go entirely, and the first secondary lift and core work always stay. " +
      "The jumps go before any accessory drops under 2 sets. " +
      "Only if it still doesn't fit do main lifts go down to 3 sets, then secondary lifts to 1. " +
      "Forge trims one thing at a time and stops as soon as it fits.",
    sources: [
      forge(
        "thứ tự cắt buổi tập cho vừa thời gian",
        "the order for trimming a workout to fit your time",
      ),
    ],
  },
  "plyo.block": {
    titleVi: "Bật nhảy đầu buổi",
    bodyVi:
      "Phần bật nhảy làm đầu buổi, lúc cơ còn khỏe và đáp đất còn chuẩn. " +
      "Mục tiêu là sức bật, nên các hiệp này không tính vào khối lượng tăng cơ, không có mức tạ và không hỏi số lần còn dư. " +
      "Bài khởi động như nhảy dây hay bật nảy cổ chân thì làm nhẹ, nhịp đều; bài nhảy thật thì mỗi lần làm hết sức và đáp đất thật khẽ. " +
      "Đáp nặng dần hoặc bật thấp đi thì dừng hiệp, dù chưa đủ số lần. " +
      "Tối đa 2 buổi bật nhảy mỗi tuần, cách nhau ít nhất 48 giờ, và bài nhảy đổi sau mỗi 4 tuần.",
    titleEn: "Jumps first",
    bodyEn:
      "Jumps come first, while your muscles are fresh and your landings are clean. " +
      "They train explosiveness, so these sets don't count toward muscle-building volume, have no weight and don't ask for reps left. " +
      "Warm-up drills like rope jumping or pogo hops stay light and steady; on real jumps give each rep everything and land as softly as you can. " +
      "If landings get heavier or jumps get lower, stop the set, even short of the reps. " +
      "At most 2 jump workouts a week, at least 48 hours apart, and the jumps change every 4 weeks.",
    sources: [
      OXFELDT_2019,
      forge(
        "bật nhảy đầu buổi, lượng bật nhảy, tối đa 2 buổi mỗi tuần và đổi bài sau 4 tuần",
        "jumps first, the jump dose, at most 2 workouts a week, and new jumps every 4 weeks",
      ),
    ],
  },
  "plyo.upper": {
    titleVi: "Đẩy, ném nhanh đầu buổi",
    bodyVi:
      "Buổi hôm nay còn dư phút nên Forge thêm một bài đẩy hoặc ném nhanh cho thân trên, vài hiệp ngắn, làm đầu buổi lúc cơ còn khỏe. " +
      "Mỗi lần đẩy hoặc ném hết tốc độ; thấy chậm đi thì dừng hiệp, dù chưa đủ số lần. " +
      "Các hiệp này không tính vào khối lượng tăng cơ, không có mức tạ và không hỏi số lần còn dư. " +
      "Lượng này ít hơn các nghiên cứu đã thử, nên Forge không hứa một kết quả cụ thể: bài có mặt để buổi tập đa dạng hơn. " +
      "Bài đổi sau mỗi 4 tuần, và không tính vào 2 buổi bật nhảy chân mỗi tuần.",
    titleEn: "Fast pushes and throws first",
    bodyEn:
      "Today's workout has minutes to spare, so Forge adds one fast upper-body push or throw, a few short sets, first while your muscles are fresh. " +
      "Push or throw each rep as fast as you can; when it slows down, stop the set, even short of the reps. " +
      "These sets don't count toward muscle-building volume, have no weight and don't ask for reps left. " +
      "This is less than studies have tested, so Forge promises no specific result: it's here to vary your training. " +
      "The drill changes every 4 weeks, and doesn't count toward the 2 leg jump workouts a week.",
    sources: [
      forge(
        "một bài đẩy hoặc ném nhanh 3 hiệp ở buổi đẩy và kéo khi còn dư phút, đổi bài sau 4 tuần",
        "one fast push or throw for 3 sets on push and pull days with minutes to spare, a new drill every 4 weeks",
      ),
    ],
  },
  "plyo.skipped": {
    titleVi: "Hôm nay không bật nhảy",
    bodyVi:
      "Buổi hôm nay không có bài bật nhảy. " +
      "Forge bỏ bật nhảy khi tuần này đã đủ 2 buổi có bật nhảy, khi chưa qua 24 giờ sau một buổi thể thao nặng, khi bạn đang tập ở mức vừa theo câu hỏi sức khỏe, khi chỗ liên quan đang đau, hoặc khi phòng tập không có dụng cụ cho bài bật nhảy. " +
      "Forge cũng bỏ bật nhảy khi mới có buổi bật nhảy chân trong 48 giờ qua, hoặc khi bạn đang mang thai hay cho con bú. " +
      "Khi tập cùng lúc với thể thao sức bền như chạy hay đá bóng, sức bật là phần dễ bị ảnh hưởng nhất. " +
      "Loãng xương đã gãy xẹp đốt sống hoặc thoái hóa khớp nặng thì hỏi bác sĩ trước khi bật nhảy.",
    titleEn: "No jumps today",
    bodyEn:
      "Today's workout has no jumps. " +
      "Forge drops jumps when you've already had 2 jump workouts this week, when it's been under 24 hours since a hard sports session, when your health answers put you on moderate training, when the area involved hurts, or when your gym has no gear for the jump. " +
      "Forge also skips jumps if you had a leg jump workout in the last 48 hours, or while you're pregnant or breastfeeding. " +
      "When you also do endurance sport like running or football, explosiveness is what suffers most. " +
      "With osteoporosis and a vertebral fracture, or severe arthritis, ask your doctor before jumping.",
    sources: [
      SCHUMANN,
      forge(
        "tối đa 2 buổi bật nhảy mỗi tuần, nghỉ 24 giờ sau thể thao, 48 giờ giữa hai buổi bật nhảy",
        "at most 2 jump workouts a week, 24 hours of rest after sport, 48 hours between jump workouts",
      ),
    ],
  },
  "sport.no_heavy_lower": {
    titleVi: "Nghỉ chân sau thể thao",
    bodyVi:
      "Hôm nay Forge không xếp bài chân nặng, để chân được nghỉ sau buổi thể thao nặng. " +
      "Buổi thể thao nặng gần nhất của bạn mới cách đây khoảng {hours} giờ. " +
      "Forge tránh bài chân nặng trong 24 giờ sau một trận bóng hay một lần chạy dài: giáo án chia thân trên, thân dưới thì đổi sang buổi khác, giáo án toàn thân thì bỏ các bài chân của buổi. " +
      "Buổi {skipped} vẫn giữ lượt và sẽ quay lại ở lần tập sau, khi đã qua 24 giờ. " +
      "Tập sức bền cùng giai đoạn với tập tạ hầu như không làm giảm sức mạnh hay độ to của cơ, nhưng làm giảm sức bật, rõ nhất khi hai buổi sát nhau.",
    titleEn: "Legs rest right after sport",
    bodyEn:
      "Forge plans no heavy leg work today, so your legs can recover from a hard sports session. " +
      "Your last hard sports session was only about {hours} h ago. " +
      "Forge avoids heavy leg work for 24 hours after a match or a long run: a split program moves to another workout, a full-body one leaves out the workout's leg exercises. " +
      "The {skipped} workout keeps its turn and comes back next time, once 24 hours have passed. " +
      "Endurance training alongside lifting barely affects strength or muscle size, but it does reduce explosiveness, most of all when the two sessions are close together.",
    sources: [
      SCHUMANN,
      forge(
        "tránh buổi chân nặng 24 giờ sau thể thao",
        "no heavy leg workout for 24 hours after sport",
      ),
    ],
  },
  "deload.scheduled": {
    titleVi: "Tuần tập nhẹ theo lịch",
    bodyVi:
      "Tuần này tập nhẹ hơn để bớt mệt mỏi dồn lại sau nhiều tuần tập nặng. " +
      "Đây là tuần tập nhẹ (deload) theo lịch Forge chọn: người mới sau mỗi 8 tuần có tập, người đã tập đều sau mỗi 6 tuần, người tập lâu năm sau mỗi 5 tuần. " +
      "Forge chỉ đếm tuần bạn tập ít nhất nửa số buổi theo lịch (từ 2 buổi); nghỉ từ 7 ngày liền thì coi như đã có tuần nhẹ, và Forge đếm lại từ đầu. " +
      "Tuần này giữ nguyên bài, không tăng tạ, bớt khoảng 40% số hiệp, và dừng mỗi hiệp sớm hơn 2 lần (còn dư ít nhất 3 lần). " +
      "Huấn luyện viên hay dùng tuần tập nhẹ để kiểm soát mệt mỏi, nhưng nghiên cứu chưa cho thấy nó làm kết quả tốt hơn; nghỉ hẳn một tuần còn làm giảm một phần sức mạnh thân dưới, nên tuần nhẹ của Forge vẫn tập.",
    titleEn: "Scheduled lighter week",
    bodyEn:
      "This week is lighter to ease the fatigue built up over weeks of hard training. " +
      "It's a lighter week (deload) on Forge's schedule: every 8 trained weeks for beginners, every 6 for regular lifters, every 5 for long-time lifters. " +
      "Forge only counts a week in which you did at least half your planned workouts (2 or more); 7 days off in a row count as the lighter week, and Forge starts counting again. " +
      "This week keeps the same lifts, adds no weight, cuts about 40% of sets, and ends each set 2 reps earlier (at least 3 reps left). " +
      "Coaches use lighter weeks to manage fatigue, but studies have not yet shown they improve results; stopping completely for a week cost some lower-body strength, so Forge's lighter week keeps training.",
    // Rogerson 2024 (practice survey: a lighter week every 5.6 +/- 2.3 weeks, training kept) and
    // Coleman 2024 (the one trial: a week off kept growth, cost lower-body strength). Bell 2023 (a
    // Delphi definition) only named what a deload is meant to do.
    // What counts as a trained week, and 7 days off as the lighter week, are Forge's own choices
    // (the card keeps its two sources: the 1-2 rule).
    sources: [ROGERSON_2024, COLEMAN_2024],
  },
  "deload.reactive": {
    titleVi: "Tập nhẹ sớm hơn lịch",
    bodyVi:
      "Forge cho tập nhẹ sớm hơn lịch, vì cơ thể bạn đang có dấu hiệu cần nghỉ. " +
      "Ít nhất 2 bài chính của bạn đang chững lại, kèm đau khớp hoặc mệt nhiều. " +
      "Tuần này giữ nguyên bài, không tăng tạ, bớt khoảng 40% số hiệp, và dừng mỗi hiệp sớm hơn 2 lần (còn dư ít nhất 3 lần). " +
      "Tuần tập nhẹ có thể theo lịch, hoặc tới sớm hơn khi cơ thể cần.",
    titleEn: "Lighter week, earlier than planned",
    bodyEn:
      "Forge moved your lighter week up because your body is showing signs it needs a break. " +
      "At least 2 of your main lifts have stalled, along with joint pain or heavy fatigue. " +
      "This week keeps the same lifts, adds no weight, cuts about 40% of sets, and ends each set 2 reps earlier (at least 3 reps left). " +
      "A lighter week can come on schedule, or earlier when your body needs it.",
    sources: [
      BELL,
      forge(
        "tập nhẹ sớm khi 2 bài chính chững kèm đau hoặc mệt",
        "an early lighter week when 2 main lifts stall with pain or fatigue",
      ),
    ],
  },
  "stall.detected": {
    titleVi: "Bài này đang chững",
    bodyVi:
      "Bài bị chững là bài mấy lần gần đây không mạnh lên, nên Forge đổi cách tập để bạn tiến lên lại. " +
      "Cụ thể, dù bạn tập đủ ít nhất 80% số buổi: với người mới, sức nâng tối đa (ước tính) tăng chưa tới 1% qua ít nhất 3 lần tập, trong 14 ngày trở lên; với người đã tập đều, tăng chưa tới 0,5% qua ít nhất 4 lần tập, trong 28 ngày trở lên. " +
      "Người tập lâu năm vốn tiến rất chậm, nên Forge chỉ coi là chững khi sức nâng giảm quá 1% qua ít nhất 5 lần tập, trong 28 ngày trở lên. " +
      "Trước tiên Forge giảm tạ 10% (người tập lâu năm 5%) rồi tập lên lại; nếu vẫn chững, Forge đổi sang một bài tương tự. " +
      "Lần này bước tạ của bài quá lớn để giảm nhẹ như vậy, nên Forge giữ {held} kg. " +
      "Khi bạn đang giảm cân, sức nâng đi ngang có thể xảy ra, nhất là ở người đã tập lâu, nên Forge coi đó là chấp nhận được và không giảm tạ hay đổi bài vì chuyện đó. " +
      "Lúc giảm cân, Forge chỉ giảm tạ khi cả 3 lần tập gần nhất đều thấp hơn mức bạn thường đạt ít nhất 5%, và không đổi bài. " +
      "Đo lại sức nâng tối đa thường lệch khoảng 4%, nên mức giảm nhỏ hơn có thể chỉ là một ngày yếu. " +
      "Khi ít nhất 2 bài chính chững cùng lúc, kèm đau khớp hoặc mệt nhiều, Forge có thể cho tập nhẹ sớm hơn lịch. " +
      "Hãy để ý cả giấc ngủ và ăn uống, vì hồi phục kém cũng làm bài chững.",
    titleEn: "This lift has stalled",
    bodyEn:
      "A stalled lift hasn't gotten stronger in recent sessions, so Forge changes the approach to get you moving again. " +
      "Specifically, while you did at least 80% of your workouts: for a beginner, your estimated max rose less than 1% over at least 3 sessions, across 14 days or more; for a regular lifter, less than 0.5% over at least 4 sessions, across 28 days or more. " +
      "Long-time lifters progress very slowly, so Forge only calls it a stall when the estimated max falls more than 1% over at least 5 sessions, across 28 days or more. " +
      "First Forge drops the weight 10% (5% for long-time lifters) and builds back up; if it still stalls, Forge swaps in a similar lift. " +
      "This time the lift's weight steps are too big for that small a drop, so Forge keeps it at {held} kg. " +
      "While you're losing weight, flat strength can happen, especially in trained lifters, so Forge treats it as acceptable and doesn't lower the weight or swap lifts for that. " +
      "While losing weight, Forge only lowers the weight when all 3 recent sessions are at least 5% below your usual, and it doesn't swap the lift. " +
      "Retesting a max usually varies by about 4%, so a smaller drop may just be an off day. " +
      "When at least 2 main lifts stall at once, with joint pain or heavy fatigue, Forge may bring your lighter week forward. " +
      "Keep an eye on sleep and food too, since poor recovery also stalls lifts.",
    sources: [
      GRGIC,
      forge(
        "chững theo trình độ: người mới tăng dưới 1% qua 3 lần tập trong 14 ngày, người đã tập đều dưới 0,5% qua 4 lần trong 28 ngày, người tập lâu năm giảm quá 1% qua 5 lần trong 28 ngày; giảm tạ 10%, người tập lâu năm 5%; khi giảm cân chỉ giảm tạ khi 3 lần tập liền đều thấp hơn mức giữa của các lần trước từ 5%, không đổi bài",
        "stalled by level: beginners under +1% over 3 sessions in 14 days, regular lifters under +0.5% over 4 sessions in 28 days, long-time lifters a fall of over 1% over 5 sessions in 28 days; the weight drops 10%, 5% for long-time lifters; while losing weight, lower it only when 3 sessions in a row are 5% below the median of the earlier ones, no swap",
      ),
    ],
  },
  "break.return": {
    titleVi: "Quay lại sau thời gian nghỉ",
    bodyVi:
      "Sau một thời gian không tập, Forge chưa tăng tạ ngay và có thể cho nhẹ hơn để cơ thể bắt nhịp lại. " +
      "Đã {days} ngày kể từ lần tập gần nhất. " +
      "Forge tính riêng từng bài, theo số ngày kể từ lần gần nhất bạn tập bài đó. " +
      "Sau một tuần không tập buổi nào: lần đầu tập lại, mỗi bài giữ mức tạ lần trước, chưa tăng. " +
      "Bài này giữ ở {held} kg. " +
      "Nghỉ càng lâu thì sức càng giảm. " +
      "Nghỉ từ 14 ngày: giảm tạ 10% và dừng mỗi hiệp sớm hơn 1 lần trong 1 tuần. " +
      "Nghỉ từ 28 ngày: giảm tạ 20%, bớt 30% số hiệp, dừng sớm hơn 1 lần và chỉ bật nhảy các bài dễ nhất trong 2 tuần. " +
      "Nghỉ từ 90 ngày: bắt đầu lại như người mới, với hiệp thử tạ, và các bài bật nhảy khó nhất chỉ mở lại sau 12 buổi có bật nhảy kể từ khi quay lại. " +
      "Bài chỉ vắng khỏi giáo án trong lúc bạn vẫn tập đều thì dưới 28 ngày vẫn tập như thường; từ 28 ngày chỉ giảm tạ và dừng sớm hơn, không bớt hiệp và không thử tạ lại. " +
      "Mức tạ tính từ mức bạn đã tập lần gần nhất, ở khoảng {loadFactor} mức đó. " +
      "Hết thời gian này, Forge quay lại mức tạ cũ bạn đã tập trước kỳ nghỉ nếu bạn tập đủ số lần.",
    titleEn: "Coming back after a break",
    bodyEn:
      "After time away, Forge doesn't add weight right away and may go lighter to help your body get back into it. " +
      "It's been {days} days since the last time. " +
      "Forge counts each lift separately, from the last time you trained that lift. " +
      "After a week with no workout at all: the first time back, each lift keeps its last weight, with no increase yet. " +
      "This lift stays at {held} kg. " +
      "The longer the break, the more strength drops. " +
      "Off 14 days or more: weight down 10%, and stop each set 1 rep earlier for 1 week. " +
      "Off 28 days or more: weight down 20%, 30% fewer sets, stop 1 rep earlier, and only the easiest jumps for 2 weeks. " +
      "Off 90 days or more: start over like a beginner, with test sets, and the hardest jumps open again only after 12 jump workouts since you came back. " +
      "A lift that was only out of your plan while you kept training is planned as usual under 28 days; from 28 days it just gets the lighter weight and the earlier stop, with no sets cut and no new test set. " +
      "The weight is counted from the one you last lifted, at about {loadFactor} of it. " +
      "After that, Forge goes back to the weight you lifted before the break if you hit your reps.",
    sources: [
      BOSQUET,
      forge(
        "mốc 7, 14, 28, 90 ngày, tính riêng từng bài, và mức giảm tạ, giảm hiệp; bật nhảy dễ nhất khi nghỉ từ 28 ngày, mở lại bài khó sau 12 buổi khi nghỉ từ 90 ngày",
        "the 7, 14, 28 and 90-day marks, counted per lift, and the weight and set cuts; easiest jumps after 28 days off, the hardest again after 12 jump workouts after 90",
      ),
    ],
  },
  "illness.return": {
    titleVi: "Quay lại sau khi ốm",
    bodyVi:
      "Bạn đã đánh dấu ốm sau buổi tập trước, nên buổi này nhẹ hơn một chút để cơ thể bắt nhịp lại. " +
      "Các bài chính tập ở khoảng 90% mức tạ cũ, mỗi hiệp dừng sớm hơn 1 lần. " +
      "Từ buổi sau, Forge quay lại mức tạ cũ nếu bạn tập đủ số lần. " +
      "Nếu còn sốt, đau mỏi khắp người hay mệt nhiều, hãy nghỉ cho tới khi hết.",
    titleEn: "Coming back after being sick",
    bodyEn:
      "You marked yourself sick after your last workout, so this one is a bit lighter to ease you back in. " +
      "Main lifts use about 90% of your previous weight, and each set stops 1 rep earlier. " +
      "From the next workout, Forge goes back to your usual weight if you hit your reps. " +
      "If you still have a fever, body aches or heavy fatigue, rest until they pass.",
    sources: [
      forge(
        "buổi đầu sau ngày ốm: 90% mức tạ, dừng sớm hơn 1 lần, chỉ 1 buổi",
        "the first workout after a sick day: 90% of the weight, stop 1 rep earlier, one workout only",
      ),
    ],
  },
  "readiness.easy": {
    titleVi: "Buổi nhẹ hơn hôm nay",
    bodyVi:
      "Bạn đã chọn tập nhẹ hơn vì đêm qua ngủ ít hoặc hôm nay đang ốm. " +
      "Các bài chính và bài phụ tập ở khoảng 90% mức tạ, mỗi hiệp dừng sớm hơn 1 lần, và bài nào có từ 3 hiệp trở lên thì bớt 1 hiệp. " +
      "Nếu bạn đã đánh dấu ốm, mức tạ đã được giảm sẵn, nên buổi nhẹ hơn chỉ bớt thêm 1 hiệp. " +
      "Từ buổi sau, Forge quay lại mức tạ cũ nếu bạn tập đủ số lần. " +
      "Ngủ ít nhiều đêm liền có thể làm giảm sức ở các bài nhiều khớp như đẩy ngực, gánh đùi; sau một đêm ngủ ít thì ảnh hưởng nhỏ, nên tập nhẹ hơn là do bạn chọn.",
    detailVi:
      "Forge chỉ gợi ý khi đêm qua bạn ghi ngủ dưới 6 giờ, hoặc hôm nay bạn đánh dấu ốm. " +
      "Trong tuần tập nhẹ hoặc lúc đang tập lại sau một thời gian nghỉ, buổi tập đã nhẹ hơn mức này, nên Forge không gợi ý thêm.",
    titleEn: "A lighter workout today",
    bodyEn:
      "You chose a lighter workout because you slept little last night or you're sick today. " +
      "Main and secondary lifts use about 90% of the weight, each set stops 1 rep earlier, and any lift with 3 or more sets loses 1 set. " +
      "If you marked yourself sick, the weight is already lower, so the lighter workout only takes off 1 more set. " +
      "From the next workout, Forge goes back to your usual weight if you hit your reps. " +
      "Several short nights in a row can sap strength on multi-joint lifts like the bench press and squat; after a single short night the effect is small, so the lighter workout is your choice.",
    detailEn:
      "Forge only suggests it when you logged under 6 hours of sleep last night, or marked yourself sick today. " +
      "During a lighter week, or while easing back in after a break, the workout is already lighter than this, so Forge doesn't suggest it.",
    sources: [
      KNOWLES,
      forge(
        "mốc ngủ dưới 6 giờ; 90% mức tạ, dừng sớm hơn 1 lần, bớt 1 hiệp",
        "under 6 hours of sleep; 90% of the weight, stop 1 rep earlier, one set fewer",
      ),
    ],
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
      "Với đau mới (mới chấn thương, sưng, đau tăng dần, tê hay yếu, đau nhói), đau trên 5 mà chưa chọn loại đau, hoặc đau từ 3 trở lên đã chỉ khớp mà chưa chọn loại đau, Forge tránh chỗ đó trong 7 ngày: các buổi sau không xếp bài đè lên khớp bạn chỉ, hoặc bài dùng nhóm cơ chính và phụ của bài này khi chưa rõ chỗ đau. " +
      "Đau đã lâu và không nặng thêm thì Forge giữ bài và chỉnh nhẹ đi, không bỏ bài. " +
      "Trong buổi tập, Forge không tự giảm tạ hay đổi bài: khi đỏ, bạn nên bấm Giảm 10% hoặc Đổi bài, và đi khám nếu vẫn đau. " +
      "Trong một thử nghiệm về đau gân Achilles, vẫn vận động nhưng theo dõi mức đau cho kết quả không kém nghỉ hẳn.",
    titleEn: "Traffic lights for pain",
    bodyEn:
      "Forge reads pain like a traffic light, so you know when to keep going and when to stop. " +
      "You logged pain at {pain}/10 on this lift. " +
      "Green, 0 to 2: keep going. " +
      "Yellow, 3 to 5: keep training if it's gone by the next morning, but hold the weight, don't add. " +
      "Red: pain above 5, worse the next morning, or rising over the weeks. " +
      "After a workout with pain of 3 or more, Forge holds that lift's weight next time instead of adding. " +
      "With new pain (a fresh injury, swelling, rising pain, numbness or weakness, sharp pain), pain above 5 with no type chosen, or pain of 3 or more at a joint you named with no type chosen, Forge keeps away from it for 7 days: later workouts pick no lift that loads the joint you named, or, if the spot isn't clear, no lift that relies on this lift's main and supporting muscles. " +
      "Long-standing pain that isn't getting worse keeps the lift, just made lighter, not dropped. " +
      "During a workout, Forge doesn't lower the weight or swap lifts on its own: on red, tap Lower by 10% or Swap exercise, and see a doctor if it still hurts. " +
      "In a trial on Achilles tendon pain, staying active while tracking pain worked as well as full rest.",
    sources: [SILBERNAGEL],
  },
  "pain.skip_muscle": {
    titleVi: "Bỏ phần đang đau",
    bodyVi:
      "Forge bỏ phần đụng tới chỗ đang đau, các bài còn lại của buổi vẫn tập như thường. " +
      "Nhóm cơ {muscle} đang được đánh dấu đau, nên bài đang dùng tới nhóm này được đổi hoặc bỏ. " +
      "Khi chưa rõ chỗ đau, Forge đánh dấu nhóm cơ chính và phụ của bài đó trong 7 ngày kể từ lần bạn báo đau mới ở một hiệp (hoặc đau trên 5/10 mà chưa chọn loại đau). " +
      "Với đau mới, nên đi khám bác sĩ hoặc chuyên viên vật lý trị liệu trước khi tập lại phần đó. " +
      "Đây không phải lệnh nghỉ hẳn: hết 7 ngày kể từ lần báo đau, bài quay lại. " +
      "Trong một thử nghiệm về đau gân Achilles, vẫn vận động nhưng theo dõi mức đau cho kết quả không kém nghỉ hẳn.",
    titleEn: "Skipping the painful part",
    bodyEn:
      "Forge skips the part that involves the painful area; the rest of the workout goes ahead as usual. " +
      "Your {muscle} is flagged as painful, so lifts relying on it are swapped or skipped. " +
      "When the spot isn't clear, Forge flags that lift's main and supporting muscles for 7 days from when you report new pain on a set (or pain above 5/10 with no type chosen). " +
      "With new pain, see a doctor or physiotherapist before training that area again. " +
      "This isn't an order to rest completely: 7 days after you report the pain, the lift comes back. " +
      "In a trial on Achilles tendon pain, staying active while tracking pain worked as well as full rest.",
    sources: [
      SILBERNAGEL,
      forge(
        "chưa rõ chỗ đau: nhóm cơ chính và phụ của bài được đánh dấu 7 ngày khi báo đau mới ở bất kỳ mức nào, hoặc đau trên 5 mà chưa chọn loại đau; đau đã lâu không đánh dấu; không còn bài thay không đụng nhóm đó thì bỏ phần đó của buổi",
        "spot not clear: a lift's main and supporting muscles are flagged for 7 days on new pain at any level, or pain above 5 with no type chosen; long-standing pain is not flagged; with no replacement that avoids them, that part of the workout is skipped",
      ),
    ],
  },
  "pain.return": {
    titleVi: "Buổi đầu quay lại sau đau",
    bodyVi:
      "Buổi đầu bài này quay lại, Forge giữ nguyên tạ, chưa tăng. " +
      "Bài đã nghỉ vì bạn báo đau ở {joint}, nên lần tập trước không cho biết khớp đã chịu được thêm hay chưa. " +
      "Tập xong buổi này mà không đau thì các buổi sau tăng tạ như thường.",
    titleEn: "First workout back after pain",
    bodyEn:
      "The first time this lift is back, Forge keeps the weight the same and doesn't add. " +
      "It rested because you reported pain in your {joint}, so the last workout can't say whether the joint is ready for more. " +
      "Get through this one without pain and the weight goes up as usual from then on.",
    sources: [
      forge(
        "giữ tạ một buổi khi bài quay lại sau 7 ngày tránh khớp là quy tắc thực hành của Forge, không có nguồn",
        "holding the load for one workout when a lift returns from a joint's 7 days off is Forge's practical rule, with no source",
      ),
    ],
  },
  "pain.skip_joint": {
    titleVi: "Tránh khớp đang đau",
    bodyVi:
      "Forge bỏ phần đè lên chỗ đang đau, các bài còn lại của buổi vẫn tập như thường. " +
      "Bạn báo đau ở {joint}, nên trong 7 ngày kể từ lần báo đó, Forge không xếp bài nào đè lên {joint}, dù bài đó tập nhóm cơ nào, và cả bài bạn vừa thấy đau. " +
      "Ví dụ đau vai khi đẩy ngực thì đẩy vai cũng nghỉ, vì hai bài cùng đè lên vai. " +
      "Buổi không còn bài nào thì Forge chuyển sang buổi kế tiếp còn tập được. " +
      "Bấm nhầm hoặc đã hết đau thì bỏ tránh được ngay trên thẻ buổi tiếp theo. " +
      "Với đau mới, nên đi khám bác sĩ hoặc chuyên viên vật lý trị liệu trước khi tập lại phần đó. " +
      "Đây không phải lệnh nghỉ hẳn: hết 7 ngày kể từ lần báo đau, bài quay lại. " +
      "Trong một thử nghiệm về đau gân Achilles, vẫn vận động nhưng theo dõi mức đau cho kết quả không kém nghỉ hẳn.",
    titleEn: "Sparing the sore joint",
    bodyEn:
      "Forge skips the part that loads the painful area; the rest of the workout goes ahead as usual. " +
      "You reported pain in your {joint}, so for 7 days from that report, Forge plans no lift that loads your {joint}, whichever muscle the lift trains, nor the lift that hurt. " +
      "For example, shoulder pain on the bench press also rests the overhead press, because both load the shoulder. " +
      "A workout with nothing left gives way to the next one you can do. " +
      "If you tapped by mistake or the pain is gone, you can stop this right on the next workout's card. " +
      "With new pain, see a doctor or physiotherapist before training that area again. " +
      "This isn't an order to rest completely: 7 days after you report the pain, the lift comes back. " +
      "In a trial on Achilles tendon pain, staying active while tracking pain worked as well as full rest.",
    sources: [
      SILBERNAGEL,
      forge(
        "bảng kiểu chuyển động nào đè lên khớp nào là phán đoán của Forge, nghiêng về phía an toàn, không có nguồn; 7 ngày là quy tắc thực hành; đau đã lâu dưới 8 không đánh dấu",
        "which movement pattern loads which joint is Forge's judgment, leaning to the safe side, with no source; the 7 days are a practical rule; long-standing pain under 8 is not flagged",
      ),
    ],
  },
  "pain.chronic": {
    titleVi: "Đau đã lâu: chỉnh bài, không bỏ bài",
    bodyVi:
      "Với cơn đau đã có từ lâu và không nặng thêm, Forge giữ bài và chỉnh cho nhẹ đi thay vì bỏ hẳn. " +
      "Lần trước bạn ghi đau {pain}/10 ở bài này và chọn “Đau đã lâu”. " +
      "Đau từ 3 tới 5: buổi sau giữ nguyên tạ. Trên 5: buổi sau giảm tạ khoảng 10%, rồi tăng lại dần từng bước nhỏ như thường lệ. " +
      "Trên 5 ở chỗ bài bật nhảy đè lên (như gối, hông, cổ chân): trong 7 ngày Forge không xếp bài bật nhảy đè lên chỗ đó. " +
      "Bài này không giảm được khoảng 10% tạ, nên buổi này giữ tạ và hạ số lần thấp nhất còn {reps}. " +
      "Từ 8 trở lên thì không còn là đau ổn định chịu được: Forge xem như đau mới, tránh chỗ đau đó 7 ngày và khuyên bạn đi khám. " +
      "Trong buổi, bạn có thể làm biên độ ngắn hơn hoặc đổi sang kiểu bài nhẹ cho chỗ đau, miễn đau ở mức chịu được. " +
      "Một tổng hợp 7 thử nghiệm với 385 người đau cơ xương lâu ngày thấy: tập có cho phép đau một chút giảm đau ngắn hạn nhỉnh hơn tập tránh hẳn đau; về lâu dài hai cách như nhau.",
    detailVi:
      "Cách tự kiểm tra: sau buổi tập, đau nên về mức thường ngày trong khoảng 24 giờ; nếu chưa về, lần sau giảm thêm. " +
      "Mốc 24 giờ này là kinh nghiệm thực hành, nghiên cứu trên không kiểm tra nó. " +
      "Nếu đau đổi khác (mới chấn thương, sưng, đau tăng dần, tê hay yếu, đau nhói), hãy chọn “Đau mới” khi báo đau và đi khám.",
    titleEn: "Long-standing pain: adjust, don't drop",
    bodyEn:
      "For pain you've had a long time that isn't getting worse, Forge keeps the lift and makes it lighter instead of dropping it. " +
      "Last time you logged pain at {pain}/10 on this lift and chose long-standing pain. " +
      "Pain of 3 to 5: hold the weight next time. " +
      "Above 5: lower the weight about 10% next time, then build back up in small steps as usual. " +
      "Above 5 where jumps land (such as a knee, hip or ankle): for 7 days Forge plans no jumps that load that spot. " +
      "This lift can't go about 10% lighter, so this session keeps the weight and lowers the bottom of the range to {reps}. " +
      "From 8 up it's no longer steady, bearable pain: Forge treats it as new pain, keeps away from the sore spot for 7 days and advises you to see a doctor. " +
      "During the workout, you can shorten the range of motion or switch to a gentler variation for the sore spot, as long as the pain stays bearable. " +
      "A review of 7 trials with 385 people with long-term muscle and joint pain found that training through a little pain eased pain slightly more in the short term than avoiding pain entirely; in the long run the two were the same.",
    detailEn:
      "How to check: after a workout, the pain should settle back to its usual level within about 24 hours; if it doesn't, go lighter next time. " +
      "This 24-hour mark comes from practice; the research above didn't test it. " +
      "If the pain changes (a fresh injury, swelling, rising pain, numbness or weakness, sharp pain), choose new pain when you report it, and see a doctor.",
    sources: [
      SMITH_2017,
      forge(
        "đau đã lâu: 3–5 giữ tạ, trên 5 giảm khoảng 10% rồi tăng lại dần (không giảm được chừng đó thì giữ tạ, hạ số lần thấp nhất đi 1), không đánh dấu nhóm cơ; từ 8 trở lên xem như đau mới; ngưỡng 8 và mốc về mức thường trong khoảng 24 giờ là quy tắc thực hành, không có nguồn",
        "long-standing pain: 3–5 holds the weight, above 5 lowers it about 10% then builds back (where it can't, it holds and lowers the bottom of the range by 1), no muscle flag; 8 or more counts as new pain; the 8 threshold and the 24-hour return are practical rules with no source",
      ),
    ],
  },
  "swap.ranked": {
    titleVi: "Bài thay thế",
    bodyVi:
      "Bài đứng đầu danh sách là bài giống bài gốc nhất. " +
      "Forge xếp theo kiểu chuyển động, nhóm cơ chính và cơ phụ, rồi tới độ khó. " +
      "Forge chỉ gợi ý bài có dụng cụ ở phòng tập của bạn và không đụng chỗ đang đau. " +
      "Tạ tự do và máy giúp cơ to lên như nhau, nhưng sức mạnh gắn với từng bài, nên khi đổi bài Forge tính lại mức tạ.",
    titleEn: "Replacement lifts",
    bodyEn:
      "The lift at the top of the list is the closest match to the original. " +
      "Forge ranks by movement pattern, main and helper muscles, then difficulty. " +
      "Forge only suggests lifts your gym has the equipment for and that spare the sore spot. " +
      "Free weights and machines build muscle equally, but strength is specific to each lift, so Forge works out the weight again when you swap.",
    sources: [HAUGEN],
  },
  "equipment.missing": {
    titleVi: "Thiếu dụng cụ",
    bodyVi:
      "Buổi này bỏ qua một phần, vì phòng tập của bạn không có dụng cụ cho phần đó. " +
      "Không còn bài nào hợp với dụng cụ bạn có ở chỗ này. " +
      "Nếu phòng tập có thêm dụng cụ, bạn cập nhật ở mục Phòng tập trong Cài đặt. " +
      "Tạ tự do và máy giúp cơ to lên như nhau, nên bài trên máy hay bài tạ tự do đều dùng được.",
    titleEn: "Missing equipment",
    bodyEn:
      "Part of this workout is skipped because your gym doesn't have the equipment for it. " +
      "No lift here fits the equipment you have. " +
      "If your gym gets more equipment, update it under Gym in Settings. " +
      "Free weights and machines build muscle equally, so machine and free-weight lifts both work.",
    sources: [HAUGEN],
  },
  "screening.see_doctor": {
    titleVi: "Nên hỏi ý kiến bác sĩ",
    bodyVi:
      "Theo câu trả lời của bạn ở phần câu hỏi sức khỏe, bạn nên hỏi ý kiến bác sĩ trước khi tập. " +
      "Cần bác sĩ đồng ý trước khi tập khi bạn có triệu chứng như đau ngực, khó thở bất thường, chóng mặt hoặc ngất, hoặc có bệnh tim mạch, chuyển hóa, thận mà chưa tập đều. " +
      "Người có bệnh đã biết, tập đều và không có triệu chứng thì tập ở mức vừa cho tới khi bác sĩ đồng ý cho tập nặng hơn. " +
      "Khi bác sĩ đã đồng ý, bạn xác nhận trong app để tập bình thường; nếu chưa tập đều, bạn tập ở mức vừa cho tới khi đã tập đều (ít nhất 8 trong 12 tuần gần nhất có từ 2 buổi trở lên) và 14 ngày gần nhất không báo đau mới. " +
      "Forge hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế.",
    detailVi: "Các câu hỏi theo hướng dẫn của Hội Y học Thể thao Mỹ.",
    titleEn: "Check with a doctor first",
    bodyEn:
      "Based on your answers to the health questions, check with a doctor before training. " +
      "You need a doctor's OK before training if you have symptoms like chest pain, unusual shortness of breath, dizziness or fainting, or heart, metabolic or kidney disease and don't train regularly yet. " +
      "People with a known condition who train regularly and have no symptoms train at a moderate level until a doctor clears harder training. " +
      "Once your doctor agrees, confirm it in the app to train normally; if you don't train regularly yet, you train at a moderate level until you do (at least 8 of the last 12 weeks with 2 or more workouts) and have reported no new pain for 14 days. " +
      "Forge supports training and nutrition; it doesn't replace medical advice.",
    detailEn: "The questions follow the American College of Sports Medicine's guidance.",
    sources: [RIEBE],
  },
  "screening.moderate_lifted": {
    titleVi: "Hết giới hạn tập mức vừa",
    bodyVi:
      "Bác sĩ đã đồng ý cho bạn tập, và bạn đã tập đều: ít nhất 8 trong 12 tuần gần nhất có từ 2 buổi trở lên, và 14 ngày gần nhất không báo đau mới. " +
      "Vì vậy từ buổi này Forge bỏ giới hạn mức vừa: mỗi hiệp không còn phải dừng khi còn làm thêm được 3 lần, và giáo án có thể có bài bật nhảy. " +
      "Nếu bạn báo đau mới hoặc không còn tập đều, Forge quay lại mức vừa cho tới khi đủ điều kiện trở lại. " +
      "Nếu đau ngực, khó thở bất thường, chóng mặt hay ngất, hãy dừng tập và hỏi bác sĩ.",
    titleEn: "Your moderate-effort limit has ended",
    bodyEn:
      "Your doctor agreed to you training, and you've trained regularly: at least 8 of the last 12 weeks with 2 or more workouts, and no new pain reported for 14 days. " +
      "So from this workout Forge drops the moderate limit: sets no longer have to stop with 3 reps left, and your plan can include jumping exercises. " +
      "If you report new pain or stop training regularly, Forge goes back to moderate until you qualify again. " +
      "If you get chest pain, unusual shortness of breath, dizziness or fainting, stop and check with your doctor.",
    sources: [
      RIEBE,
      forge(
        "mốc 8 trong 12 tuần, 2 buổi một tuần và 14 ngày không đau mới (chủ dự án 04/11/2026)",
        "the marks of 8 of 12 weeks, 2 workouts a week and 14 days without new pain (owner, 2026-11-04)",
      ),
    ],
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
    titleEn: "Reps in reserve (RIR)",
    bodyEn:
      "Reps in reserve means ending a set while you could still do a few more, before you hit failure. " +
      "The target for this lift is RIR {rir}: stop each set when you could do about {rir} more. " +
      "Usually multi-joint lifts aim for 2 reps left, single-joint lifts for 1, and heavy free-weight lifts always keep at least 2 for safety. " +
      "Forge leaves more in reserve during a lighter week, when you've just come back from a break, on test sets, or when you're training at a moderate level. " +
      "Training closer to failure usually builds a bit more muscle, while strength depends less on reps left. " +
      "On weighted lifts, Forge needs you to pick your reps left on each set, because that's the number it uses to set the weight for the next set and the next workout.",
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
    titleEn: "Maintenance calories",
    bodyEn:
      "Maintenance calories are what you can eat each day to keep your weight steady: eat this much and your weight neither rises nor falls. " +
      "Forge is using {kcal} kcal. " +
      "At rest you burn about {rmr} kcal, based on your age, height, weight and sex. " +
      "Across a whole day, with walking, work and workouts, you burn about {pal} times that, so the starting estimate is {prior} kcal. " +
      "This is only a starting point: each week Forge adjusts it from your average weight.",
    detailEn:
      "The more hours you train a week, the higher this multiplier gets. " +
      "Three different formulas give {low}–{high} kcal. " +
      "A person's real needs can differ from the formula by about 480 kcal a day, so Forge doesn't stop at the formula. " +
      "Forge doesn't add the exercise calories your watch or phone counts to your food target.",
    sources: [MIFFLIN, NNR_2023],
  },
  "energy.rate": {
    titleVi: "Tốc độ thay đổi cân",
    bodyVi:
      "Chỉ tiêu ăn được đặt để cân thay đổi từ từ, đủ chậm để bạn giữ được cơ. " +
      "Mục tiêu của bạn là {direction} khoảng {ratePct}% cân nặng mỗi tuần, tức khoảng {kgPerWeek} kg. " +
      "Muốn vậy, mỗi ngày bạn ăn {eat} lượng calo giữ cân khoảng {balance} kcal. " +
      "Với mục tiêu Thể trạng đẹp, hoặc khi chọn giảm cân mà BMI dưới 20, chỉ tiêu bằng lượng calo giữ cân. " +
      "Khi đang mang thai hay cho con bú, Forge không đặt chỉ tiêu calo, vì nhu cầu cao hơn mức giữ cân.",
    detailVi:
      "Mỗi kg cân tăng hay giảm được tính khoảng 7.700 kcal. " +
      "Giảm 0,5–1% cân nặng mỗi tuần giúp người tập tạ giữ được cơ. " +
      "Forge giảm tối đa 1% cân nặng mỗi tuần, hoặc 0,7% khi BMI dưới 23 và vòng eo dưới 0,5 lần chiều cao; tăng tối đa 0,5% mỗi tuần, hoặc 0,25% khi bạn đã tập trên 3 năm.",
    titleEn: "Rate of weight change",
    bodyEn:
      "Your food target is set so your weight changes gradually, slowly enough to keep your muscle. " +
      "Your goal is to move your weight {direction} about {ratePct}% a week, roughly {kgPerWeek} kg. " +
      "To do that, you eat about {balance} kcal {eat} maintenance each day. " +
      "With the Recomp goal, or when you choose to lose weight with a BMI under 20, the target equals maintenance. " +
      "While pregnant or breastfeeding, Forge sets no calorie target, because you need more than maintenance.",
    detailEn:
      "Each kg gained or lost counts as about 7,700 kcal. " +
      "Losing 0.5–1% of body weight a week helps lifters keep their muscle. " +
      "Forge has you lose at most 1% of body weight a week, or 0.7% when your BMI is under 23 and your waist is under half your height; gain at most 0.5% a week, or 0.25% once you've trained for over 3 years.",
    sources: [
      HELMS_2014,
      forge(
        "giảm tối đa 1% cân nặng/tuần, 0,7% khi BMI dưới 23 và eo dưới 0,5 lần chiều cao; BMI dưới 20 thì không giảm; tăng tối đa 0,5%/tuần, 0,25% khi tập trên 3 năm; 7.700 kcal mỗi kg",
        "lose at most 1% of body weight a week, 0.7% when BMI is under 23 and waist under half of height; no loss under BMI 20; gain at most 0.5% a week, 0.25% after 3 years of training; 7,700 kcal per kg",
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
    titleEn: "Safety limits",
    bodyEn:
      "Forge has limits so your food target is never unsafely low or high. " +
      "Your floor is {floor} kcal: the target never goes below it. " +
      "After the safety limits, today's target is {gap} kcal away from maintenance. " +
      "Each day, Forge has you eat at most 25% below maintenance and no more than 750 kcal below (at most 500 kcal when your BMI is under 23 and your waist is under half your height, or when you haven't set a weight-loss goal). " +
      "The extra food when gaining comes only from the gain rate, at most 0.5% of body weight a week.",
    detailEn:
      "The floor uses the lowest level US heart and obesity guidelines give for overweight people losing weight: 1,200–1,500 kcal (women) and 1,500–1,800 kcal (men) a day. " +
      "The floor beats every other limit. " +
      "If your weigh-ins show you need fewer calories than the formula, the eat-less limit is still based on the formula, so eating to target never leaves you too short. " +
      "If your weigh-ins show you need more than the formula, the target follows your weigh-ins (up to 115% of the formula until you've answered “About right”), with no separate cap on eating more. " +
      "Forge warns you when your weight drops faster than 1.5% a week (1.0% with a BMI under 20) two weeks in a row, or when the target sits at the floor for over 2 weeks. " +
      "With a BMI under 20, Forge won't set you below maintenance even if you choose to lose weight, and it tells you why. " +
      "Under 18.5 is underweight by the World Health Organization's bands; 18.5 to under 20 is still normal, Forge just calls it low BMI and keeps the same safety level.",
    sources: [
      JENSEN_2014,
      forge(
        "ăn ít hơn mức giữ cân tối đa 25% và 750 kcal, tính trên số lớn hơn giữa lượng calo giữ cân đang dùng và ước tính theo công thức; 500 kcal khi BMI dưới 23 và eo dưới 0,5 lần chiều cao, hoặc không giảm cân; không có trần ăn thêm riêng, phần dư chỉ theo tốc độ tăng cân (tối đa 0,5%/tuần, 0,25% khi tập trên 3 năm); sàn 1.500 kcal (nam), 1.200 kcal (nữ); nhắc khi giảm nhanh hơn 1,5%/tuần (1,0%/tuần khi BMI dưới 20) hai tuần liền, hoặc ở mức sàn quá 2 tuần; BMI dưới 20 (dưới 18,5 thiếu cân, 18,5 tới dưới 20 BMI thấp) thì không cho ăn ít hơn mức giữ cân dù chọn giảm cân",
        "eat at most 25% and 750 kcal below maintenance, based on the higher of the maintenance in use and the formula estimate; 500 kcal when BMI is under 23 and waist under half of height, or without a loss goal; no separate surplus cap, extra only from the gain rate (at most 0.5% a week, 0.25% after 3 years of training); floor 1,500 kcal (men), 1,200 kcal (women); warn when losing faster than 1.5% a week (1.0% under BMI 20) two weeks running, or at the floor over 2 weeks; under BMI 20 (under 18.5 underweight, 18.5 to under 20 low BMI) no deficit even with a loss goal",
      ),
    ],
  },
  "protein.target": {
    titleVi: "Đạm mỗi ngày",
    bodyVi:
      "Đạm giúp giữ và xây cơ, nên Forge đặt mức đạm mỗi ngày theo cân nặng của bạn. " +
      "Hôm nay bạn cần khoảng {grams} g đạm ({gPerKg} g cho mỗi kg cân nặng). " +
      "Đạm tối đa hôm nay khoảng {ceiling} g ({gPerKg} g cho mỗi kg cân nặng). " +
      "Chia ít nhất 3–4 bữa, mỗi bữa khoảng {perMeal} g. " +
      "Khi có bệnh thận, mức đạm Forge đưa ra là mức tối đa, không phải mức phải ăn đủ.",
    detailVi:
      "Mức của Forge: 1,6 g mỗi kg khi ăn ở mức giữ cân; 2,0 g mỗi kg khi đang tăng cân, để bù những bữa nhật ký ăn ghi thiếu; 2,0 g mỗi kg khi ăn ít hơn mức giữ cân; 2,4 g mỗi kg khi đang giảm cân với BMI dưới 23 và vòng eo dưới 0,5 lần chiều cao. " +
      "Khi tập tạ, ăn thêm đạm có lợi cho cơ tới khoảng 1,6 g mỗi kg, sau đó lợi thêm rất nhỏ; mức 2,0 g khi tăng cân là để bù phần ghi thiếu, không phải vì ăn nhiều đạm hơn thì lên cơ nhiều hơn. " +
      "Khi ăn ít hơn mức giữ cân nhiều, 2,4 g mỗi kg giữ và tăng cơ tốt hơn 1,2 g mỗi kg. " +
      "Mức 2,4 g mỗi kg cao hơn mức tối đa 2 g mỗi kg mà Viện Dinh dưỡng khuyên cho lâu dài, nên Forge chỉ dùng nó trong trường hợp đó.",
    titleEn: "Daily protein",
    bodyEn:
      "Protein helps keep and build muscle, so Forge sets your daily protein from your body weight. " +
      "Today you need about {grams} g of protein ({gPerKg} g per kg of body weight). " +
      "Today's protein ceiling is about {ceiling} g ({gPerKg} g per kg of body weight). " +
      "Spread it over at least 3–4 meals, about {perMeal} g each. " +
      "With kidney disease, Forge's protein figure is a ceiling, not an amount you must reach.",
    detailEn:
      "Forge's levels: 1.6 g per kg when eating at maintenance; 2.0 g per kg while gaining, to cover meals your food log misses; 2.0 g per kg when eating below maintenance; 2.4 g per kg when losing weight with a BMI under 23 and a waist under half your height. " +
      "When lifting, extra protein helps muscle up to about 1.6 g per kg, and past that the added benefit is small; the 2.0 g on a gain covers what the log misses, not because more protein builds more muscle. " +
      "When eating well below maintenance, 2.4 g per kg keeps and builds muscle better than 1.2 g per kg. " +
      "2.4 g per kg is above the 2 g per kg long-term maximum Vietnam's National Institute of Nutrition advises, so Forge only uses it in that case.",
    sources: [
      MORTON_2018,
      LONGLAND_2016,
      BURROWS_2019,
      forge(
        "chỉ tiêu đạm 2,0 g mỗi kg khi tăng cân, để bù phần nhật ký ăn ghi thiếu: quyết định của chủ dự án ngày 2026-11-04",
        "a protein target of 2.0 g per kg on a gain, to cover what food logs miss: the owner's decision of 2026-11-04",
      ),
    ],
  },
  "macros.split": {
    titleVi: "Béo, tinh bột, chất xơ",
    bodyVi:
      "Ngoài đạm, phần năng lượng còn lại chia cho chất béo và tinh bột; chất xơ có mức riêng. " +
      "Hôm nay: béo {fat} g, tinh bột {carb} g. " +
      "Chất xơ hôm nay ít nhất {fiberMin} g, tốt nhất {fiber} g. " +
      "Tinh bột là nguồn năng lượng chính cho buổi tập, còn chất béo theo khuyến nghị sức khỏe chung.",
    detailVi:
      "Forge đặt béo khoảng 27% năng lượng và ít nhất 0,5 g mỗi kg cân nặng; tinh bột là phần còn lại. " +
      "Chất xơ khoảng 14 g mỗi 1.000 kcal, ít nhất 21 g với nam và 18 g với nữ, hoặc 20 g và 17 g từ 50 tuổi. " +
      "Viện Dinh dưỡng khuyên tinh bột chiếm 50–65% năng lượng; khi ăn nhiều đạm để giảm cân thì phần này thường thấp hơn. " +
      "Mức béo 27% của Forge cao hơn mức 25% năng lượng mà Viện Dinh dưỡng khuyên.",
    titleEn: "Fat, carbs and fiber",
    bodyEn:
      "After protein, the rest of your energy is split between fat and carbs; fiber has its own target. " +
      "Today: fat {fat} g, carbs {carb} g. " +
      "Fiber today: at least {fiberMin} g, ideally {fiber} g. " +
      "Carbs are the main fuel for your workouts, while fat follows general health advice.",
    detailEn:
      "Forge sets fat at about 27% of energy and at least 0.5 g per kg of body weight; carbs are the rest. " +
      "Fiber is about 14 g per 1,000 kcal, at least 21 g for men and 18 g for women, or 20 g and 17 g from age 50. " +
      "Vietnam's National Institute of Nutrition advises carbs at 50–65% of energy; when eating lots of protein to lose weight, this share is usually lower. " +
      "Forge's 27% fat is above the 25% of energy the National Institute of Nutrition advises.",
    sources: [
      THOMAS_2016,
      forge(
        "béo 27% năng lượng, tối thiểu 0,5 g/kg; tinh bột là phần còn lại; chất xơ 14 g mỗi 1.000 kcal, tối thiểu 21 g (nam), 18 g (nữ), 20/17 g từ 50 tuổi",
        "fat 27% of energy, at least 0.5 g/kg; carbs are the rest; fiber 14 g per 1,000 kcal, at least 21 g (men), 18 g (women), 20/17 g from age 50",
      ),
    ],
  },
  "safety.limits": {
    titleVi: "Giới hạn theo sức khỏe",
    bodyVi:
      "Vì một số câu trả lời ở phần câu hỏi sức khỏe, Forge đặt giới hạn chặt hơn cho chỉ tiêu ăn. Khi có gì thay đổi, trả lời lại ở Cài đặt › Sức khỏe. " +
      "Đang mang thai hoặc cho con bú: Forge không đặt chỉ tiêu calo, vì nhu cầu cao hơn mức giữ cân vài trăm kcal mỗi ngày (từ quý 2 của thai kỳ, và khoảng 350–460 kcal mỗi ngày khi cho con bú hoàn toàn) và đổi theo từng tuần; đạm và chất xơ vẫn có mức hằng ngày. " +
      "Đang dùng insulin hoặc thuốc nhóm sulfonylurea: Forge giảm cân tối đa 0,25% cân nặng mỗi tuần. " +
      "Có bệnh thận: Forge giữ đạm tối đa 0,8 g mỗi kg cân nặng; nếu đang lọc máu, hãy theo mức đạm bác sĩ dặn. " +
      "Mức phù hợp do bác sĩ quyết định.",
    detailVi:
      "Hướng dẫn quốc tế về bệnh thận (2024) khuyên người lớn bệnh thận mạn giai đoạn 3–5 chưa lọc máu giữ khoảng 0,8 g đạm mỗi kg. " +
      "Xác nhận “Bác sĩ đã đồng ý” chỉ dành cho tập luyện, không gỡ giới hạn khi dùng insulin hoặc sulfonylurea. " +
      "Forge hỗ trợ tập luyện và dinh dưỡng, không thay tư vấn y tế.",
    titleEn: "Health-based limits",
    bodyEn:
      "Because of some of your answers to the health questions, Forge sets tighter limits on your food target. If something changes, answer them again in Settings › Health. " +
      "Pregnant or breastfeeding: Forge sets no calorie target, because you need a few hundred kcal a day more than maintenance (from the second trimester, and about 350–460 kcal a day when breastfeeding exclusively), and it changes week by week; protein and fiber still have daily levels. " +
      "On insulin or a sulfonylurea: Forge has you lose at most 0.25% of body weight a week. " +
      "Kidney disease: Forge keeps protein at most 0.8 g per kg of body weight; if you're on dialysis, follow the protein level your doctor gives you. " +
      "The right level is your doctor's call.",
    detailEn:
      "International kidney guidelines (2024) advise adults with stage 3–5 chronic kidney disease not on dialysis to keep to about 0.8 g of protein per kg. " +
      "Confirming “My doctor cleared me” only covers training; it doesn't lift the limits for insulin or sulfonylureas. " +
      "Forge supports training and nutrition; it doesn't replace medical advice.",
    sources: [
      KDIGO_2024,
      NASEM_2023,
      forge(
        "mang thai hoặc cho con bú: không đặt chỉ tiêu calo; insulin/sulfonylurea: giảm tối đa 0,25%/tuần; bệnh thận: đạm tối đa 0,8 g/kg",
        "pregnant or breastfeeding: no calorie target; insulin/sulfonylurea: lose at most 0.25% a week; kidney disease: protein at most 0.8 g/kg",
      ),
    ],
  },
  "weight.trend": {
    titleVi: "Cân nặng trung bình",
    bodyVi:
      "Cân nặng trung bình gộp nhiều lần cân lại, nên nó cho biết bạn đang thật sự lên hay xuống cân và thường không nhảy theo từng lần cân. " +
      "Cân nặng trung bình của bạn hiện là {trendKg} kg. " +
      "Forge tính lại trung bình từ {restartKg} kg vì bạn đã xác nhận số này ngày {restartDay}; từ giờ trung bình sẽ đi chậm theo các lần cân mới. " +
      "Lần cân gần nhất là {lastKg} kg, khác số trung bình vì số trên cân lên xuống theo nước, muối và bữa ăn mỗi ngày. " +
      "Lần cân {excludedKg} kg chưa được tính vào trung bình vì nó khác xa các lần cân trước; nếu số đó đúng, hãy xác nhận để Forge tính trung bình lại từ số đó. " +
      "Hai tuần qua, cân nặng trung bình {direction} khoảng {rateKg} kg mỗi tuần.",
    detailVi:
      "Khi bạn nhập một số khác xa trung bình, Forge hỏi lại; nếu bạn xác nhận số đó là thật, Forge tính trung bình lại từ chính số đó. " +
      "Cân nặng lên xuống khoảng 0,35% trong tuần: thường tăng cuối tuần và giảm vào ngày thường. " +
      "Vì vậy Forge nhìn trung bình và tốc độ của 14 ngày gần nhất, không nhìn từng lần cân. " +
      "Cách cân: sau khi dậy, sau khi đi vệ sinh, trước khi ăn, ít nhất 4 ngày mỗi tuần.",
    titleEn: "Average weight",
    bodyEn:
      "Your average weight blends many weigh-ins, so it shows whether you're really gaining or losing and usually doesn't jump around with each weigh-in. " +
      "Your average weight is now {trendKg} kg. " +
      "Forge restarted the average from {restartKg} kg because you confirmed that number on {restartDay}; from here the average follows new weigh-ins slowly. " +
      "Your latest weigh-in was {lastKg} kg, different from the average because the scale moves with water, salt and meals every day. " +
      "The {excludedKg} kg weigh-in isn't in the average yet because it's far from your earlier ones; if it's right, confirm it so Forge restarts the average from it. " +
      "Over the last two weeks, your average weight went {direction} about {rateKg} kg a week.",
    detailEn:
      "When you enter a number far from your average, Forge asks again; if you confirm it's real, Forge restarts the average from that number. " +
      "Weight moves about 0.35% within a week: usually up at the weekend and down on weekdays. " +
      "That's why Forge looks at the average and the rate over the last 14 days, not at single weigh-ins. " +
      "How to weigh: after you wake up, after the toilet, before eating, at least 4 days a week.",
    sources: [
      TURICCHI,
      forge(
        "mỗi lần cân mới chỉ kéo trung bình đi một chút (một phần mười khoảng chênh mỗi ngày), bắt đầu từ lần cân thứ 3; tốc độ theo 14 ngày; hỏi lại số lệch quá 2,5 kg hoặc 3%, lấy số lớn hơn; số đã xác nhận thì tính trung bình lại từ đó",
        "each new weigh-in moves the average only a little (a tenth of the gap per day), starting from the 3rd weigh-in; rate over 14 days; asks again on a number off by more than 2.5 kg or 3%, whichever is larger; a confirmed number restarts the average",
      ),
    ],
  },
  "checkin.calibrating": {
    titleVi: "Forge đang làm quen với cơ thể bạn",
    bodyVi:
      "Forge chưa chỉnh chỉ tiêu, vì chưa đủ số cân để biết cơ thể bạn cần bao nhiêu calo. " +
      "Bạn báo tuần từ thứ Hai {offWeek} ăn lệch chỉ tiêu, nên Forge không tính các lần cân của tuần đó và 3 ngày sau đó, khi cơ thể còn đang xả phần nước giữ lại. " +
      "Forge bắt đầu chỉnh sớm nhất từ thứ Hai {readyFrom}. " +
      "7 ngày qua Forge dùng được {last7} lần cân của bạn (không tính số khác xa trung bình mà bạn chưa xác nhận, hay ngày khác thường); Forge cần ít nhất 4. " +
      "Forge đang có {points} lần cân để tính; cần ít nhất 8. " +
      "Các lần cân đó mới kéo dài {spanDays} ngày; Forge cần ít nhất 14 ngày.",
    detailVi:
      "Khi ăn uống ổn định, cân sau 2 tuần vẫn có thể lệch khoảng 1,2 kg, phần lớn là nước và cơ, nên Forge cần đủ số liệu mới chỉnh. " +
      "Sau khi chỉ tiêu đổi nhiều, Forge bỏ qua 7 ngày cân đầu; nếu bạn ngừng cân, hoặc đánh dấu ngày khác thường, quá 7 ngày liền, Forge đếm lại từ đầu. " +
      "Khi bạn đổi mục tiêu, hoặc xác nhận một số cân khác xa thường lệ, Forge cũng làm quen lại từ đầu.",
    titleEn: "Forge is getting to know your body",
    bodyEn:
      "Forge hasn't adjusted your target yet, because it doesn't have enough weigh-ins to know how many calories your body needs. " +
      "You said you ate off target in the week from Monday, {offWeek}, so Forge leaves out that week's weigh-ins and the 3 days after it, while your body sheds the extra water. " +
      "Forge starts adjusting from Monday, {readyFrom} at the earliest. " +
      "Weigh-ins Forge could use in the last 7 days: {last7} (not counting a far-off number you haven't confirmed, or off days); Forge needs at least 4. " +
      "Weigh-ins Forge can use: {points}; it needs at least 8. " +
      "Days those weigh-ins cover: {spanDays}; Forge needs at least 14.",
    detailEn:
      "Even with steady eating, your weight after 2 weeks can be off by about 1.2 kg, mostly water and muscle, so Forge needs enough data before adjusting. " +
      "After a big target change, Forge skips the first 7 days of weigh-ins; if you stop weighing, or mark off days, for over 7 days in a row, Forge starts counting again. " +
      "When you change your goal, or confirm a weigh-in far from usual, Forge also starts getting to know you again.",
    sources: [
      BHUTANI,
      forge(
        "chờ đủ 14 ngày cân, ít nhất 4 lần cân trong 7 ngày gần nhất và 8 lần trong các tuần Forge dùng để tính; bỏ 7 ngày sau khi chỉ tiêu đổi nhiều; nghỉ cân (hoặc đánh dấu ngày khác thường) quá 7 ngày liền, hoặc xác nhận một số cân khác xa, thì bắt đầu lại; số khác xa chưa xác nhận và ngày khác thường không được tính",
        "wait for 14 days of weigh-ins, at least 4 in the last 7 days and 8 across the weeks Forge uses; skip 7 days after a big target change; a gap of over 7 days in a row (or off days marked), or a confirmed weigh-in far off, starts it over; an unconfirmed far-off number and off days do not count",
      ),
    ],
  },
  "checkin.weekly_adjust": {
    titleVi: "Chỉnh calo hằng tuần",
    bodyVi:
      "Mỗi thứ Hai, Forge xem cân nặng của bạn đổi thế nào để quyết định có chỉnh chỉ tiêu calo hay không. " +
      "Từ thứ Hai, chỉ tiêu đổi từ {from} kcal thành {to} kcal. " +
      "Tính lại thì chỉ tiêu chỉ khác số cũ chưa tới 50 kcal, nên Forge giữ nguyên {kept} kcal. " +
      "Tính lại thì Forge muốn hạ chỉ tiêu xuống {wanted} kcal, nhưng giới hạn an toàn không cho xuống thấp như vậy. " +
      "Mục tiêu là tăng cân, nên Forge không hạ calo và giữ {gainHeld} kcal. " +
      "Theo đường thẳng Forge vẽ qua các lần cân gần đây, cân đang {direction} khoảng {observedKg} kg mỗi tuần (số ước tính, vì cân hằng ngày lẫn nước). " +
      "Qua {points} lần cân gần nhất, Forge tính lượng calo giữ cân của bạn là {maintenance} kcal.",
    detailVi:
      "Mỗi tuần chỉ tiêu đổi tối đa 150 kcal mỗi ngày, và Forge bỏ qua thay đổi dưới 50 kcal, trừ khi cân lệch cùng chiều hai tuần liền. " +
      "Khi mục tiêu là tăng cân mà cân đứng yên, giảm hoặc tăng chưa tới nửa mức mục tiêu mỗi tuần, Forge không hạ calo. " +
      "Khi BMI dưới 20, Forge cũng không hạ calo, dù mục tiêu là gì; chỉ tiêu vẫn có thể tăng. " +
      "Phải cân hằng ngày hơn 28 ngày mới biết chắc bạn ăn dư hay thiếu bao nhiêu calo, nên Forge chỉnh từng bước nhỏ.",
    titleEn: "Weekly calorie check",
    bodyEn:
      "Every Monday, Forge looks at how your weight changed to decide whether to adjust your calorie target. " +
      "From Monday, your target changes from {from} kcal to {to} kcal. " +
      "Recalculated, the target differs from the old one by under 50 kcal, so Forge keeps it at {kept} kcal. " +
      "Recalculated, Forge wanted to lower your target to {wanted} kcal, but the safety limits don't allow it that low. " +
      "Your goal is to gain, so Forge won't lower your calories and keeps {gainHeld} kcal. " +
      "By the straight line Forge fits through your recent weigh-ins, your weight is going {direction} about {observedKg} kg a week (an estimate: daily weigh-ins carry water). " +
      "From your last {points} weigh-ins, Forge puts your maintenance at {maintenance} kcal.",
    detailEn:
      "Each week the target moves at most 150 kcal a day, and Forge ignores changes under 50 kcal unless your weight is off in the same direction two weeks running. " +
      "On a gain goal, while your weight is flat, falling or rising at under half your weekly goal, Forge doesn't lower your calories. " +
      "While your BMI is under 20, Forge doesn't lower your calories either, whatever your goal; the target can still go up. " +
      "It takes over 28 days of daily weigh-ins to know for sure how much you're over- or under-eating, so Forge adjusts in small steps.",
    sources: [
      HALL_CHOW,
      forge(
        "đường thẳng qua các lần cân 14–28 ngày, ít bị một số lạ kéo lệch; mỗi lần chỉnh 40% phần chênh; tối đa ±150 kcal/ngày mỗi tuần; bỏ qua thay đổi dưới 50 kcal, trừ khi lệch cùng chiều hai tuần liền; mục tiêu tăng cân: không hạ calo khi cân tăng không quá nửa mức mục tiêu mỗi tuần; BMI dưới 20: không hạ calo",
        "a straight line through 14–28 days of weigh-ins, little swayed by an odd number; each adjustment closes 40% of the gap; at most ±150 kcal a day per week; changes under 50 kcal are ignored unless off in the same direction two weeks running; on a gain goal, no cut while weight rises at no more than half the weekly goal; under BMI 20, no cut",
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
    titleEn: "Eating vs your target",
    bodyEn:
      "Forge asks how you ate compared with your target, because your weight only tells the truth when Forge knows how you ate. " +
      "Last week you said you ate {intake} your target, so that week's weigh-ins don't show your real maintenance; Forge keeps your target and doesn't use that week's weigh-ins to adjust it. " +
      "If you don't answer, Forge assumes you ate about on target. " +
      "Honest answers help Forge adjust better; there's no wrong answer.",
    detailEn:
      "When the number from your weigh-ins is above the formula estimate, Forge won't raise maintenance more than 15% above the estimate until you answer “About right”. " +
      "When you haven't answered and have logged food on at least 4 of the last 7 days, Forge compares your average logged calories with the target. " +
      "Studies comparing food logs with a gold-standard method (doubly labeled water) find people usually under-log calories, so Forge only fills in the answer when your logs are over 10% above target: then you definitely ate more. " +
      "Logs at or below target may just mean forgotten meals, so Forge only shows them to you and doesn't use them. " +
      "That's why your answer is still the main source.",
    sources: [
      BURROWS_2019,
      forge(
        "tự điền “Nhiều hơn” khi 4/7 ngày ghi món trung bình vượt chỉ tiêu quá 10%; hỏi một chạm mỗi tuần; ăn ít hơn hoặc nhiều hơn chỉ tiêu thì giữ chỉ tiêu và không dùng các lần cân của tuần đó cho các lần chỉnh sau; không trả lời thì coi là gần đúng, trừ giới hạn trên (115% ước tính): vượt mức đó cần câu trả lời “Gần đúng”",
        "fill in “More” when the logged average on 4 of 7 days is over 10% above target; one tap a week; eating less or more than target keeps the target and leaves that week's weigh-ins out of later adjustments; no answer counts as about right, except for the upper limit (115% of the estimate): going past it needs “About right”",
      ),
    ],
  },
  "checkin.recheck": {
    titleVi: "Xem lại cách ăn và cách cân",
    bodyVi:
      "Số Forge tính từ cân của bạn khác xa công thức, nên Forge dừng ở một giới hạn và nhờ bạn xem lại cách ăn, cách cân. " +
      "Theo công thức, lượng calo giữ cân của bạn khoảng {prior} kcal, và Forge chỉ dùng số tính từ cân trong khoảng {low}–{high} kcal. " +
      "Số của bạn đang chạm giới hạn {edge} của khoảng này, nên Forge dừng ở đó và không hạ chỉ tiêu thêm. " +
      "Hãy xem lại: bạn có ăn gần đúng chỉ tiêu không, và có cân sau khi dậy ít nhất 4 ngày mỗi tuần không?",
    detailVi:
      "Khoảng Forge cho phép là 85–115% ước tính theo công thức; giới hạn trên được nâng tới số bạn đã xác nhận bằng “Gần đúng” nếu số đó cao hơn. " +
      "Giới hạn dưới luôn giữ, để bạn không ăn quá ít. " +
      "Giới hạn trên thì khác: tuần nào bạn trả lời “Gần đúng”, Forge tin số cân của bạn và cho vượt giới hạn trên. " +
      "Nhu cầu của từng người có thể lệch khoảng 480 kcal mỗi ngày so với công thức, nhưng số tính từ cân chỉ đúng khi bạn ăn gần đúng chỉ tiêu và cân đều. " +
      "Lệch xa như vậy có thể do lượng ăn khác chỉ tiêu, do cân không đều, hoặc do cơ thể bạn khác công thức.",
    titleEn: "Check how you eat and weigh",
    bodyEn:
      "The number Forge gets from your weigh-ins is far from the formula, so Forge stops at a limit and asks you to check how you eat and weigh. " +
      "By the formula, your maintenance is about {prior} kcal, and Forge only uses numbers from your weigh-ins within {low}–{high} kcal. " +
      "Your number has hit the {edge} limit of this range, so Forge stops there and won't lower your target further. " +
      "Please check: are you eating close to your target, and weighing in after you wake up at least 4 days a week?",
    detailEn:
      "The allowed range is 85–115% of the formula estimate; the upper limit rises to a number you've confirmed with “About right” if that's higher. " +
      "The lower limit always holds, so you never eat too little. " +
      "The upper limit is different: in a week you answer “About right”, Forge trusts your weigh-ins and lets the number go past it. " +
      "A person's needs can differ from the formula by about 480 kcal a day, but the number from weigh-ins is only right when you eat close to target and weigh in regularly. " +
      "A gap this big may come from eating off target, irregular weigh-ins, or your body differing from the formula.",
    sources: [
      NNR_2023,
      forge(
        "số tính từ cân không dưới 85% ước tính theo công thức; không vượt 115% ước tính, hoặc số bạn đã xác nhận bằng “Gần đúng” nếu cao hơn, trừ tuần bạn trả lời “Gần đúng”; chạm giới hạn thì dừng ở đó, không hạ chỉ tiêu và nhờ bạn xem lại",
        "the number from weigh-ins stays at least 85% of the formula estimate; at most 115% of it, or a number confirmed with “About right” if higher, except in a week answered “About right”; at a limit it stops there, doesn't lower the target and asks you to check",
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
    titleEn: "The forecast is a range",
    bodyEn:
      "Forge can only forecast a range, not an exact number, because weight changes slowly and differently for everyone. " +
      "If you stick to your current target, in {weeks} weeks your average weight may land around {low}–{high} kg. " +
      "Weight reacts slowly to changes in eating: it takes about 1 year to get halfway to its new steady level. " +
      "The range widens over time: about 1 kg plus 0.16 kg per week on each side, and Forge only forecasts up to 12 weeks. " +
      "It's a range for reference, not a promise.",
    sources: [
      HALL_2011,
      forge(
        "khoảng ±(1 kg + 0,16 kg mỗi tuần), chỉ tới 12 tuần",
        "a range of ±(1 kg + 0.16 kg per week), up to 12 weeks only",
      ),
    ],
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
    titleEn: "How fast does strength grow?",
    bodyEn:
      "Strength rises fast when you start, then slows, so Forge compares you with people at your level. " +
      "At your level ({level}), strength usually rises about {range} every 4 weeks with steady training. " +
      "Forge's ranges for estimated max every 4 weeks: beginners 2–8%, 1–3 years of steady training 1–4%, over 3 years 0–1.5%. " +
      "In studies lasting 4 weeks to 2 years, strength rose about 40% in untrained people, 16–20% in trained people, 10% in long-time lifters and 2% in elite athletes. " +
      "In 11–16 week studies, most of the gain came in the first 4–8 weeks. " +
      "Gains vary a lot from person to person.",
    sources: [
      KRAEMER,
      forge(
        "sức nâng tối đa (ước tính) mỗi 4 tuần: mới tập 2–8%, đã tập đều 1–3 năm 1–4%, trên 3 năm 0–1,5%",
        "estimated max every 4 weeks: beginners 2–8%, 1–3 years of steady training 1–4%, over 3 years 0–1.5%",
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
    titleEn: "Estimated one-rep max",
    bodyEn:
      "Your estimated one-rep max (e1RM) is the most you could lift once; Forge works it out from the sets you log, so you never need to test a heavy single. " +
      "Last time, your estimated max on {exercise} was about {e1rm} kg. " +
      "Forge uses the weight, the reps and the reps left; leave reps left blank and it counts as none left. " +
      "Retesting a max usually varies by about 4%, while powerlifters gain only about 1% a month. " +
      "So look at your strength over several weeks, not one workout.",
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
    titleEn: "How fast can you build muscle?",
    bodyEn:
      "Forge can't measure muscle, so it only tells you how fast people usually gain it. " +
      "Lifting programs averaging about 10 weeks added about 1.5 kg of muscle mass in men (1.3–1.8). " +
      "In trained lifters, eating more mostly adds fat. " +
      "Your target gain rate is {rate}% of body weight a week. " +
      "Track both your waist and your estimated max.",
    sources: [BENITO, HELMS_2023],
  },
  "progress.cut_expectation": {
    titleVi: "Giảm cân mà vẫn giữ sức",
    bodyVi:
      "Khi đang giảm cân, giữ được mức tạ đã là kết quả tốt. " +
      "Ăn ít hơn mức giữ cân khoảng 500 kcal mỗi ngày làm mất phần cơ tăng thêm khi tập tạ; sức mạnh thì vẫn tăng trong các nghiên cứu khi giảm cân từ từ, nhưng có người đã tập lâu và ít mỡ đi ngang khi giảm cân. " +
      "Trong một nghiên cứu, nhóm giảm khoảng 0,7% cân mỗi tuần vẫn tăng khoảng 2% khối nạc, nhóm giảm khoảng 1% mỗi tuần thì không. " +
      "Tốc độ giảm mục tiêu của bạn là {rate}% cân nặng mỗi tuần. " +
      "Vì vậy khi bạn đang giảm cân, Forge không giảm tạ hay đổi bài chỉ vì sức nâng đi ngang.",
    titleEn: "Losing weight, keeping strength",
    bodyEn:
      "While losing weight, holding your weights is already a good result. " +
      "Eating about 500 kcal a day below maintenance cancels the extra muscle from lifting; strength still rose in those studies when the weight came off slowly, but some trained, lean lifters stall while cutting. " +
      "In one study, the group losing about 0.7% of body weight a week still gained about 2% lean mass, while the group losing about 1% a week didn't. " +
      "Your target loss rate is {rate}% of body weight a week. " +
      "So while you're losing weight, Forge doesn't lower the weight or swap lifts just because your strength is flat.",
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
    titleEn: "BMI and waist",
    bodyEn:
      "BMI and waist-to-height ratio help you track your body; they're not a score for your looks. " +
      "Your BMI is {bmi}. " +
      "Your waist-to-height ratio is {whtr}. " +
      "BMI bands from Vietnam's Ministry of Health (2022): under 18.5 underweight, 18.5–22.9 normal, 23–24.9 overweight, 25 and up obese. " +
      "Within normal, Forge treats 18.5–19.9 as low BMI: if you choose to lose weight there, Forge keeps your target at maintenance. " +
      "Waist-to-height ratio should be under 0.5, per UK health guidance.",
    sources: [TRAN_2026, SATTAR_2026],
  },
  "body.waist": {
    titleVi: "Đo vòng eo",
    bodyVi:
      "Vòng eo cho biết mỡ bụng thay đổi thế nào, nên mỗi lần cần đo cùng cách và cùng chỗ. " +
      "Vòng eo gần nhất của bạn là {cm} cm. " +
      "Cách đo: ở giữa xương sườn dưới cùng và mào chậu (xương hông), sau khi dậy, sau khi thở ra bình thường; đo 2 lần rồi lấy trung bình. " +
      "Luôn đo ở cùng một chỗ, vì đổi chỗ đo làm số đo lệch. " +
      "Vòng eo đổi chậm, nên Forge nhắc đo theo lịch bạn chọn và chỉ so sánh qua nhiều tuần. " +
      "Số đo lệch nhiều so với lần đo gần đây thì Forge hỏi lại trước khi lưu. " +
      "Vòng eo dùng cho tỉ lệ eo/chiều cao, và cùng BMI quyết định Forge có giảm cân chậm hơn cho bạn hay không (khi BMI dưới 23 và vòng eo dưới 0,5 lần chiều cao).",
    titleEn: "Measuring your waist",
    bodyEn:
      "Your waist shows how belly fat is changing, so measure the same way and in the same spot each time. " +
      "Your latest waist measurement is {cm} cm. " +
      "How: midway between your lowest rib and the top of your hip bone, after you wake up, after a normal breath out; measure twice and take the average. " +
      "Always measure in the same spot, because moving it skews the number. " +
      "Your waist changes slowly, so Forge reminds you on the schedule you pick and only compares over several weeks. " +
      "If a measurement is far off your recent ones, Forge asks again before saving. " +
      "Your waist feeds the waist-to-height ratio, and together with BMI decides whether Forge slows your weight loss (when BMI is under 23 and your waist is under half your height).",
    sources: [
      BROWNING_2010,
      forge(
        "đo mỗi tuần (hoặc mỗi 3 ngày); so trung bình 14 ngày gần nhất với 14 ngày cách đó 4 tuần, chỉ báo thay đổi từ 2,5 cm trở lên; hỏi lại khi lệch quá 3 cm so với lần đo trong 35 ngày trước (chưa đo lần nào thì so với số đo lúc bắt đầu)",
        "measure weekly (or every 3 days); compare the last 14 days' average with the 14 days 4 weeks earlier, reporting only changes of 2.5 cm or more; ask again when off by over 3 cm from a measurement in the previous 35 days (or from the starting one if there is none)",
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
    titleEn: "AI weekly note",
    bodyEn:
      "The AI only puts things into words; every number in your weekly note is worked out by Forge. " +
      "Forge calculates the calorie numbers with carefully tested rules; any AI sentence with an unexpected number is dropped. " +
      "Self-tracking with goals and feedback helps more than self-tracking alone. " +
      "Automated daily feedback messages didn't add weight loss beyond self-tracking alone, so Forge writes just one note a week. " +
      "No trial has yet shown that AI-written notes help people train or eat better. " +
      "If the AI fails, the week's changes still apply; only the note is missing.",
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
    titleEn: "“If… then…” plans",
    bodyEn:
      "An “if… then…” plan helps you remember to train by tying it to a specific moment in your day. " +
      "For example: “if I leave work, then I go straight to the gym”. " +
      "For exercise, this helps a small to moderate amount, according to two research reviews. " +
      "A plan for setbacks helps more, and so does being reminded of the plan. " +
      "That's why Forge shows your plan every day on Today.",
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
    titleEn: "Missed a workout: no problem",
    bodyEn:
      "Missing one workout is fine: just train again on your next training day. " +
      "Missing once doesn't noticeably affect building a habit. " +
      "Pressure to hit goals and guilt from food and fitness tracking apps are linked to signs of disordered eating. " +
      "That's why Forge doesn't punish you, has no red days, and keeps your weekly streak. " +
      "Forge just invites you back on your next training day.",
    sources: [LALLY_2010, ANDERBERG_2025],
  },
  "habit.never_miss_twice": {
    titleVi: "Đừng bỏ hai lần liền",
    bodyVi:
      "Sau một buổi lỡ, điều quan trọng nhất là đừng lỡ thêm buổi nữa. " +
      "Trong một nghiên cứu với 61.293 hội viên phòng gym suốt 4 tuần, cách hiệu quả nhất là thưởng nhỏ để khuyến khích quay lại sau một buổi lỡ. " +
      "Quy tắc “không bỏ hai lần liền” là cách Forge tự chọn, chưa có thử nghiệm so sánh trực tiếp. " +
      "Không cần tập bù; tập lại là đủ.",
    titleEn: "Don't miss twice in a row",
    bodyEn:
      "After a missed workout, what matters most is not missing the next one. " +
      "In a study of 61,293 gym members over 4 weeks, the most effective approach was a small reward for coming back after a missed workout. " +
      "The “never miss twice” rule is Forge's own choice; no trial has compared it directly. " +
      "No need to make up the workout; coming back is enough.",
    sources: [
      MILKMAN_2021,
      forge(
        "ngày tập dự kiến: ngày mà nếu không tập thì tuần đó chậm hơn nhịp đều; tuần đã đủ số buổi trừ 1 thì không còn ngày lỡ; lỡ hai ngày dự kiến liền thì mời quay lại bằng buổi ngắn, không bù buổi, không phạt",
        "a planned day: a day that, if skipped, puts the week behind a steady pace; once the week has all its workouts but 1, no day counts as missed; two planned days missed in a row bring an invite back with a short workout, no make-up, no penalty",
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
    titleEn: "Short workouts still count",
    bodyEn:
      "On busy days, a short 25-minute workout still counts and beats skipping. " +
      "Time-efficient lifting still builds strength and muscle, if you favor multi-joint lifts and give each muscle group at least about 4 sets a week. " +
      "Short workouts help you keep your rhythm. " +
      "Forge shortens workouts in order of lift priority (see the “Fit to your time” card).",
    sources: [
      IVERSEN_2021,
      forge(
        "buổi ngắn 25 phút tính như một buổi tập trong chuỗi tuần và nhịp tập",
        "a short 25-minute workout counts as a workout for the weekly streak and training rhythm",
      ),
    ],
  },
  "body.frame": {
    titleVi: "Khung xương",
    bodyVi:
      "Forge ước tính khung xương từ cổ tay so với chiều cao: cổ tay nhỏ so với chiều cao là khung nhỏ. " +
      "Chiều cao của bạn chia cho cổ tay được {ratio}. " +
      "Với nam, trên 10,4 là khung nhỏ, từ 9,6 đến 10,4 là vừa, dưới 9,6 là lớn; với nữ là trên 11 và dưới 10,1. " +
      "Forge chỉ gọi tên khung khi bảng cổ tay của Thư viện Y khoa Mỹ cũng xếp như vậy. " +
      "Khung xương chỉ để mô tả: Forge không dùng nó để đổi calo, đạm hay cân nặng nên có.",
    detailVi:
      "Cách tính này dựa trên kinh nghiệm lâm sàng, chưa được kiểm chứng bằng kết quả sức khỏe. " +
      "Trong các nghiên cứu, nó xếp nhiều người vào khung nhỏ hơn cách đo bề ngang khuỷu tay. " +
      "Cách đo cổ tay: thước sát dưới cục xương nhô ở cổ tay, phía bàn tay.",
    titleEn: "Body frame",
    bodyEn:
      "Forge estimates your frame from your wrist against your height: a small wrist for your height means a small frame. " +
      "Your height divided by your wrist is {ratio}. " +
      "For men, above 10.4 is a small frame, 9.6 to 10.4 medium and under 9.6 large; for women the marks are 11 and 10.1. " +
      "Forge only names your frame when the US National Library of Medicine wrist chart agrees. " +
      "Frame size only describes you: Forge never uses it to change calories, protein or a weight you should be.",
    detailEn:
      "This method comes from clinical practice and hasn't been checked against health outcomes. " +
      "In studies it rates more people as small-framed than measuring elbow width does. " +
      "How to measure your wrist: tape just below the bony bump on the hand side.",
    sources: [GRANT_1980, MEDLINEPLUS_FRAME, PETERS_ESTON_1993],
  },
  "body.standards": {
    titleVi: "Chuẩn số đo",
    bodyVi:
      "Forge so từng vòng đo của bạn với nam giới eo gọn (eo dưới nửa chiều cao), cùng chiều cao và cùng cỡ xương với bạn. " +
      "Chuẩn là khoảng mà một nửa số người đó nằm trong: dưới khoảng này là nhỏ hơn ba phần tư số người đó, trên khoảng này là lớn hơn ba phần tư. " +
      "Cổ, vai, ngực và bắp tay tính theo chiều cao và cổ tay; mông và bắp chân theo chiều cao và cổ chân; đùi chỉ theo chiều cao. " +
      "Vòng eo thì ngược lại: chuẩn là dưới nửa chiều cao. " +
      "Cân nặng chuẩn là khoảng có BMI 18,5–22,9 theo Bộ Y tế 2022. " +
      "Chuẩn chỉ để bạn biết mình đang ở đâu: Forge không dùng nó để đổi calo hay giáo án.",
    detailVi:
      "Số liệu gốc là số đo công khai của quân nhân Mỹ và, cho vòng đùi, của nam 18–45 tuổi trong khảo sát sức khỏe Mỹ. Đây là người Mỹ khỏe mạnh, không phải người Việt; lấy mốc một phần tư và ba phần tư làm ranh giới là lựa chọn của Forge. " +
      "Cẳng tay chưa có chuẩn, vì số liệu gốc đo khi nắm tay gồng còn Forge đo khi thả lỏng. Cổ tay và cổ chân là xương nên không xếp mức. " +
      "Số liệu gốc đo ngực lúc hít vào, Forge đo sau khi thở ra, nên vòng ngực nằm gần đáy khoảng chuẩn có thể bị xếp thấp hơn thật khoảng 1 cm. " +
      "Mỡ cũng làm vòng đo to lên: khi vòng eo vượt ngưỡng, Forge ghi “Trên chuẩn” thay cho “Tốt”.",
    titleEn: "Measurement standards",
    bodyEn:
      "Forge compares each of your tape measurements with lean men (waist under half their height) of your height and frame. " +
      "The standard is the range half of them fall in: under it you are smaller than three quarters of them, above it larger than three quarters. " +
      "Neck, shoulders, chest and upper arm go by height and wrist; hips and calf by height and ankle; the thigh by height alone. " +
      "The waist works the other way: the standard is under half your height. " +
      "The standard weight is the range with a BMI of 18.5–22.9, per Vietnam's Ministry of Health (2022). " +
      "The standards only show where you stand: Forge never uses them to change your calories or your program.",
    detailEn:
      "The data are public measurements of US soldiers and, for the thigh, of men aged 18–45 in the US health survey. They are healthy Americans, not Vietnamese; using the quarter and three-quarter marks as the edges is Forge's choice. " +
      "The forearm has no standard yet, because the source measured it flexed with a fist and Forge measures it relaxed. Wrist and ankle are bone, so they get no grade. " +
      "The source took the chest on a breath in, Forge after a breath out, so a chest near the lower edge may be graded about 1 cm too low. " +
      "Fat makes a girth bigger too: when your waist is over its limit, Forge writes “Above standard” instead of “Good”.",
    sources: [STANDARDS_FORGE, TRAN_2026, SATTAR_2026],
  },
  "body.potential": {
    titleVi: "Mức tối đa theo khung xương",
    bodyVi:
      "Forge ước tính vòng bắp tay, ngực, cổ, đùi và bắp chân lớn nhất mà người tập tự nhiên có khung xương như bạn thường đạt khi đã rất săn chắc. " +
      "Công thức lấy từ số đo của khoảng 300 người tập thể hình không dùng chất cấm, dựa trên chiều cao, cổ tay và cổ chân. " +
      "Đây là mức của những người giỏi nhất, không phải mức ai cũng đạt: đạt 90% đã đẹp như người mẫu thể hình, 95% là mục tiêu cả đời. " +
      "Con số chỉ đúng khi mỡ thấp, dưới khoảng 15%; mỡ cao hơn làm phần trăm cao lên. " +
      "Khung nhỏ không cản việc tăng cơ: nó chỉ làm mức tối đa thấp hơn người khung to cùng chiều cao.",
    detailVi:
      "Công thức chưa được đăng trên tạp chí khoa học và kém chính xác nhất ở người có cổ tay rất nhỏ hay rất lớn so với chiều cao. " +
      "Cẳng tay không được so, vì Forge đo cẳng tay khi thả lỏng còn công thức đo khi nắm chặt tay. " +
      "Khi chưa có số đo cổ chân, Forge ước tính cổ chân từ cổ tay và chiều cao theo số đo của quân đội Mỹ và ghi rõ là ước tính. " +
      "Người tập tự nhiên giỏi nhất hiếm khi vượt chỉ số khối nạc khoảng 25 (đã quy về chiều cao 1,8 m), và công thức này cho mức gần như vậy.",
    titleEn: "Your ceiling for your frame",
    bodyEn:
      "Forge estimates the largest arm, chest, neck, thigh and calf that a drug-free lifter with your frame usually reaches when very lean. " +
      "The formula comes from about 300 drug-free bodybuilders and uses your height, wrist and ankle. " +
      "It's the level of the very best, not what everyone reaches: 90% already looks like a fitness model and 95% is a lifetime goal. " +
      "The numbers only hold when body fat is low, under about 15%; more fat pushes the percentages up. " +
      "A small frame doesn't stop you building muscle: it only puts your ceiling below that of a bigger-boned man of the same height.",
    detailEn:
      "The formula hasn't been published in a scientific journal and is least accurate for wrists very small or very large for one's height. " +
      "The forearm isn't compared, because Forge measures it relaxed while the formula measures it with a clenched fist. " +
      "Until you measure your ankle, Forge estimates it from your wrist and height using US Army measurements and marks it as an estimate. " +
      "The best drug-free lifters rarely go past a lean-mass index of about 25 (adjusted to 1.8 m), and this formula lands close to that.",
    sources: [BUTT, KOURI_1995, ANSUR_FORGE],
  },
  "body.balance": {
    titleVi: "Nhóm cơ nào đang kém",
    bodyVi:
      "Forge so từng vòng với mức tối đa theo khung xương của chính bạn, rồi trừ đi chênh lệch mà hầu hết đàn ông đều có, ví dụ bắp tay thường thấp hơn cổ. " +
      "Vòng nào thấp hơn trung bình các vòng khác từ 6 điểm trở lên là đang kém rõ, từ 3 đến 6 điểm là có thể đang kém. " +
      "Cần đo ít nhất 3 trong 4 vòng: bắp tay, cổ, ngực, bắp chân; nếu mới có bắp tay và ngực thì Forge so riêng hai vòng này. " +
      "Nếu bạn đo cả vòng vai (không bắt buộc), Forge chia vai cho ngực rồi so với 336 đàn ông săn chắc trong số đo của quân đội Mỹ: đây là phép so với số đông, không phải một chuẩn đẹp. " +
      "Trên máy InBody, cơ tay thấp hơn cơ chân từ 10 điểm trở lên cũng là dấu hiệu tay kém, nhưng chỉ dùng để xác nhận. " +
      "Số từng vùng của InBody so với cân nặng hiện tại chứ không so với mức tốt nhất, và đo buổi tối thì nước dồn xuống chân nên chân đọc cao hơn.",
    titleEn: "Which muscles lag",
    bodyEn:
      "Forge compares each site with the ceiling for your own frame, then removes the gaps almost every man has, such as arms usually reading lower than the neck. " +
      "A site 6 or more points below the average of the others clearly lags; 3 to 6 points means it may lag. " +
      "It needs at least 3 of 4 sites: arm, neck, chest, calf; with only arm and chest, Forge compares those two directly. " +
      "If you also measure your shoulders (optional), Forge divides them by your chest and compares that with 336 lean men in US Army measurements: a comparison with other men, not a beauty target. " +
      "On the InBody scale, arm muscle 10 or more points below leg muscle is also a sign that the arms lag, but it only confirms. " +
      "InBody's per-part numbers compare with your current weight, not with a best level, and in the evening body water settles in the legs, so they read higher.",
    sources: [ANSUR_FORGE, INBODY_270, LING_2011, SCHOENFELD_2020_BIA],
  },
  "body.muscle_mass": {
    titleVi: "Lượng cơ so với người cùng tuổi",
    bodyVi:
      "Chỉ số khối nạc (FFMI) là phần không phải mỡ chia cho bình phương chiều cao, để so người cao thấp khác nhau. " +
      "Của bạn là {ffmi}, cao hơn khoảng {pct}% người cùng giới và tuổi đo bằng máy InBody trong một nghiên cứu toàn quốc ở Hàn Quốc. " +
      "Chỉ số cơ tay chân (SMI) của bạn là {smi} kg/m²; các bác sĩ châu Á dùng mức 7,0 ở nam và 5,7 ở nữ để báo thiếu cơ ở người lớn tuổi, nên với người trẻ đây chỉ là mức sàn. " +
      "Bảng của người Việt đo bằng máy khác, nên Forge chỉ so gần đúng.",
    titleEn: "Muscle compared with people your age",
    bodyEn:
      "The lean-mass index (FFMI) is everything that isn't fat divided by height squared, so people of different heights can be compared. " +
      "Yours is {ffmi}, above about {pct}% of people of your sex and age measured on InBody scales in a national Korean study. " +
      "Your limb muscle index (SMI) is {smi} kg/m²; Asian doctors use 7.0 in men and 5.7 in women to flag low muscle in older adults, so for a young adult it's only a floor. " +
      "The Vietnamese table was measured on a different machine, so Forge compares only roughly.",
    sources: [KOURI_1995, KIM_2026, CHEN_2020, DO_2025],
  },
  "body.scan_change": {
    titleVi: "So hai lần đo InBody",
    bodyVi:
      "Máy InBody đo bằng dòng điện qua nước trong cơ thể, nên một bữa ăn, một buổi tập hay giờ đo cũng làm số cơ và mỡ đổi. " +
      "Forge chỉ coi một thay đổi là thật khi nó lớn hơn sai số của máy: cơ xương trên 1,4 kg, khối nạc và mỡ trên 2 kg, tỉ lệ mỡ trên 2,8 điểm. " +
      "Không vượt mức đó nhưng hơn khoảng hai phần ba của nó thì là có thể. " +
      "Muốn so cho đúng, đo buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, trên cùng một máy, và cách nhau khoảng 12 tuần. " +
      "Kết quả InBody không bao giờ tự đổi calo hay số hiệp: Forge dùng cân, thước dây và sức nâng cho việc đó.",
    titleEn: "Comparing two InBody scans",
    bodyEn:
      "The InBody scale measures with a current through your body water, so a meal, a workout or the time of day moves the muscle and fat numbers. " +
      "Forge only counts a change as real when it's bigger than the scale's error: skeletal muscle more than 1.4 kg, lean mass and fat more than 2 kg, body fat more than 2.8 points. " +
      "Up to that but more than about two thirds of it counts as possible. " +
      "For a fair comparison, scan in the morning before 10, before eating or training, after using the toilet, on the same device, about 12 weeks apart. " +
      "An InBody result never changes calories or sets by itself: Forge uses your weight, tape and strength for that.",
    sources: [BOSHNJAKU_2021, MCLESTER_2020, TINSLEY_2017, INBODY_270],
  },
  "focus.extra": {
    titleVi: "Thêm hiệp cho nhóm ưu tiên",
    bodyVi:
      "Bài này được thêm vì {muscle} đang là nhóm ưu tiên của bạn. " +
      "Tuần này {muscle} có {sets} hiệp, mục tiêu là {target} hiệp mỗi tuần. " +
      "Hiệp thêm chỉ nằm trong phần thời gian còn trống của buổi; các nhóm cơ khác giữ nguyên số hiệp. " +
      "Tuần đầu chỉ thêm khoảng 2 hiệp, tuần sau mới thêm đủ, để cơ quen dần. " +
      "Tập nhiều hiệp hơn thường giúp cơ to hơn, nhưng mỗi hiệp thêm giúp ít hơn hiệp trước.",
    detailVi:
      "Mục tiêu ban đầu của nhóm ưu tiên là số hiệp đang có cộng 4, ít nhất 14 và nhiều nhất 20 hiệp mỗi tuần (người tập lâu năm: 16 đến 25). " +
      "Nếu sau 8 tuần đủ điều kiện mà nhóm đó vẫn chưa lên, mục tiêu có thể tăng thêm 2 hiệp mỗi 4 tuần, không quá mức nhiều nhất đó. " +
      "Một buổi không quá 10 hiệp cho một nhóm cơ và không quá 22 hiệp tất cả. " +
      "Bài thêm là bài một khớp, ưu tiên bài kéo giãn cơ khi hạ tạ, như duỗi tay sau qua đầu. " +
      "Khi bạn ốm trong 7 ngày qua, ngủ dưới 6 tiếng hoặc mấy buổi gần đây rất mệt, Forge chỉ thêm 2 hiệp. " +
      "Buổi ngắn bạn tự chọn thì không thêm bài, nhưng bài có sẵn của nhóm ưu tiên vẫn được giữ ít nhất 1 hiệp.",
    titleEn: "Extra sets for a priority muscle",
    bodyEn:
      "This exercise was added because your {muscle} is a priority right now. " +
      "This week your {muscle} gets {sets} sets, against a goal of {target} sets a week. " +
      "Extra sets only go into the spare time in a workout; every other muscle keeps its sets. " +
      "The first week adds only about 2 sets and the next week adds the rest, so the muscle gets used to it. " +
      "More sets usually mean more growth, but each extra set adds less than the one before.",
    detailEn:
      "A priority muscle's first goal is its current sets plus 4, at least 14 and at most 20 sets a week (long-time lifters: 16 to 25). " +
      "If after 8 weeks with everything in place the muscle still isn't growing, the goal can rise by 2 sets every 4 weeks, up to that most. " +
      "One workout gives a muscle no more than 10 sets and no more than 22 sets in all. " +
      "The extra exercise works one joint and favors a stretch at the bottom, like an overhead triceps extension. " +
      "If you were ill in the last 7 days, slept under 6 hours or recent workouts felt very hard, Forge adds only 2 sets. " +
      "A short workout you choose adds no exercise, but the priority muscle's usual exercise keeps at least 1 set.",
    sources: [
      PELLAND,
      CURRIER_2026,
      MAEO_2023,
      forge(
        "nhóm ưu tiên: số hiệp đang có cộng 4, trong khoảng 14 đến 20 mỗi tuần (16 đến 25 với người tập lâu năm); tuần đầu cộng 2; tối đa 10 hiệp mỗi nhóm và 22 hiệp mỗi buổi",
        "priority muscle: current sets plus 4, within 14 to 20 a week (16 to 25 for long-time lifters); plus 2 in the first week; at most 10 sets per muscle and 22 sets per workout",
      ),
    ],
  },
  "focus.no_time": {
    titleVi: "Chưa đủ thời gian cho nhóm ưu tiên",
    bodyVi:
      "Các buổi tuần này đã kín thời gian, nên nhóm ưu tiên chưa được thêm đủ hiệp. " +
      "Nhóm {muscle} còn thiếu {sets} hiệp so với mục tiêu. " +
      "Forge không bớt hiệp của nhóm cơ khác để lấy chỗ. " +
      "Muốn đủ, chọn buổi dài hơn trong Cài đặt.",
    titleEn: "Not enough time for a priority muscle",
    bodyEn:
      "This week's workouts are full, so the priority muscle didn't get all its extra sets. " +
      "Your {muscle} is {sets} sets short of its goal. " +
      "Forge doesn't take sets from other muscles to make room. " +
      "To get the full amount, pick longer workouts in Settings.",
    sources: [
      forge(
        "không bớt hiệp của nhóm khác để lấy chỗ cho nhóm ưu tiên",
        "never take sets from other muscles to make room for a priority muscle",
      ),
    ],
  },
  "focus.choose": {
    titleVi: "Forge chọn nhóm ưu tiên thế nào",
    bodyVi:
      "Nhóm ưu tiên là nhóm cơ đang kém hơn phần còn lại của cơ thể bạn, nên được thêm hiệp. " +
      "Forge xét hai nguồn: số đo thước dây so với khung xương, và phần cơ tay, chân trên máy InBody. " +
      "Máy InBody một mình không đủ để thêm hiệp, vì số của từng vùng lệch nhiều và đổi theo giờ đo. " +
      "Một nhóm được ưu tiên khi thước dây cho thấy rõ nhóm đó kém, hoặc khi cả thước dây và InBody cùng cho thấy. " +
      "Bạn cũng có thể tự chọn tối đa 3 nhóm; khi đó Forge làm theo lựa chọn của bạn. " +
      "Nhóm Forge tự chọn được giữ ít nhất 4 tuần và chỉ thôi ưu tiên khi số đo mới cho thấy đã bắt kịp.",
    titleEn: "How Forge picks priority muscles",
    bodyEn:
      "A priority muscle is one that lags the rest of your body, so it gets extra sets. " +
      "Forge looks at two sources: your tape measurements against your frame, and arm and leg muscle on the InBody scale. " +
      "The InBody scale alone isn't enough to add sets, because its per-part numbers vary a lot and change with the time of day. " +
      "A muscle becomes a priority when the tape clearly shows it lagging, or when the tape and the InBody both point to it. " +
      "You can also pick up to 3 muscles yourself; Forge then follows your choice. " +
      "A muscle Forge picks stays a priority for at least 4 weeks and only stops when new measurements show it has caught up.",
    sources: [
      SCHOENFELD_2020_BIA,
      LING_2011,
      ANSUR_FORGE,
      forge(
        "cần 2 điểm để vào ưu tiên: thước dây rõ 2, thước dây có thể 1, InBody 1; tối đa 3 nhóm; giữ ít nhất 4 tuần",
        "2 points to become a priority: clear tape 2, possible tape 1, InBody 1; at most 3 muscles; kept at least 4 weeks",
      ),
    ],
  },
  "focus.ladder": {
    titleVi: "Khi nhóm ưu tiên chưa lên, Forge làm gì",
    bodyVi:
      "Sau 8 tuần của khối ưu tiên, Forge xem nhóm cơ đó có lớn hoặc mạnh lên không. " +
      "Forge chỉ đổi giáo án khi đã đủ cả: cân tăng đúng nhịp, đủ đạm, ngủ đủ, đi tập đủ buổi, hiệp ưu tiên đủ nặng. " +
      "Còn thiếu điều nào thì Forge nêu đúng điều đó và giữ nguyên giáo án, vì thêm hiệp không bù được phần thiếu. " +
      "Đủ cả mà vòng đo không lớn và sức nâng đứng yên, mỗi 4 tuần Forge thêm 2 hiệp một tuần cho nhóm đó. " +
      "Tới số hiệp nhiều nhất mà vẫn đứng yên thì Forge giữ số hiệp và đổi sang bài khác, bắt đầu bằng hiệp thử tạ. " +
      "Thêm hiệp không chắc giúp ở mọi người, nên Forge chỉ thêm từng bước nhỏ rồi xem lại.",
    detailVi:
      "Mỗi bước thêm không quá 30% số hiệp đang có, và tổng không quá 20 hiệp mỗi tuần (người tập lâu năm: 25). " +
      "Trong 3 tuần đầu của khối và sau mỗi bước thêm hiệp, Forge không tính vòng đo, vì cơ còn giữ nước khi mới tập nhiều hơn. " +
      "Đủ đạm là từ 1,6 g/kg, ít nhất 5 ngày mỗi tuần (khi câu hỏi sức khỏe đặt mức đạm tối đa, Forge không xét đạm); ngủ đủ là từ 7 giờ; đi tập đủ là từ 80% số buổi; đủ nặng là từ 80% số hiệp ưu tiên dừng khi còn dư 1 đến 3 lần. " +
      "Khi cân tăng chậm hoặc đang giảm, Forge không bao giờ thêm hiệp.",
    titleEn: "What Forge does when a priority muscle isn't growing",
    bodyEn:
      "After 8 weeks of a priority block, Forge checks whether the muscle is growing or getting stronger. " +
      "Forge changes the plan only with everything in place: weight on pace, enough protein, enough sleep, every workout, priority sets hard enough. " +
      "If anything is missing, Forge names exactly that and leaves the plan alone, because extra sets can't make up for it. " +
      "With everything in place, if the tape doesn't grow and the lifts have stalled, Forge adds 2 sets a week for that muscle every 4 weeks. " +
      "If it's still stuck at the most sets, Forge keeps the sets and switches the exercise, starting with a set to find the weight. " +
      "Extra sets don't help everyone, so Forge adds them in small steps and checks again.",
    detailEn:
      "Each step adds no more than 30% of the current sets, and the total stays at 20 sets a week at most (long-time lifters: 25). " +
      "For the first 3 weeks of a block and after each added step, Forge doesn't count the tape, because a muscle holds water when it starts doing more. " +
      "Enough protein means 1.6 g/kg or more at least 5 days a week (when your health answers set a protein ceiling, Forge doesn't count protein); enough sleep, 7 hours or more; every workout, 80% of sessions or more; hard enough, 80% of priority sets or more stopped 1 to 3 reps short. " +
      "While your weight is rising too slowly or dropping, Forge never adds sets.",
    sources: [
      SCARPELLI_2022,
      ENES_2024,
      BARSUHN_2025,
      RANTILA_2026,
      DAMAS_2016,
      HUBAL_2005,
      forge(
        "đánh giá sau 8 tuần; mỗi 4 tuần thêm 2 hiệp, không quá 30% và không quá trần; tới trần thì đổi bài",
        "judged after 8 weeks; 2 more sets every 4 weeks, at most 30% and never past the cap; at the cap, a new exercise",
      ),
    ],
  },
  "body.gain_cause": {
    titleVi: "Vì sao chưa lên cơ",
    bodyVi:
      "Để tăng cơ cần đủ bốn thứ: cân tăng đều mỗi tuần, đủ đạm, ngủ đủ, và đi tập đủ buổi với mức tạ tăng dần. " +
      "Forge xét theo đúng thứ tự đó, vì ăn thiếu ảnh hưởng nhiều nhất: ăn ít hơn mức giữ cân khoảng 500 kcal mỗi ngày đủ xóa phần cơ tăng thêm khi tập. " +
      "Nhật ký ăn thường ghi thiếu, nên Forge chỉ nói do ăn thiếu khi cân cũng cho thấy như vậy. " +
      "Mỗi lý do chờ đủ dữ liệu của riêng nó: chuyện ăn cần ít nhất 4 ngày ghi ăn mỗi tuần trong 2 tuần, chuyện ngủ cần 4 đêm ghi ngủ mỗi tuần trong 2 tuần, chuyện cân cần 16 lần cân trong 4 tuần. " +
      "Trên một khoảng dài, hai lần đo InBody có thể thay cho các lần cân. " +
      "Forge không hứa tăng bao nhiêu kg cơ, vì cùng một cách tập, người này tăng nhiều hơn người kia gấp nhiều lần. " +
      "Forge bảo đảm phần làm được: đủ hiệp, đủ buổi, tạ tăng dần, calo chỉnh theo cân mỗi tuần, và kiểm tra lại sau 8 đến 12 tuần.",
    titleEn: "Why you're not gaining muscle yet",
    bodyEn:
      "Building muscle takes four things: weight going up steadily each week, enough protein, enough sleep, and showing up to every workout with the weights going up. " +
      "Forge checks them in that order, because eating too little matters most: about 500 kcal a day under maintenance is enough to cancel the muscle lifting would add. " +
      "Food logs usually miss things, so Forge only blames eating too little when your weight agrees. " +
      "Each reason waits for its own data: food needs at least 4 days of logs a week for 2 weeks, sleep 4 nights of logs a week for 2 weeks, weight 16 weigh-ins in 4 weeks. " +
      "Over a long stretch, two InBody scans can stand in for the weigh-ins. " +
      "Forge doesn't promise a number of kilograms, because on the same program one person gains many times more than another. " +
      "Forge guarantees what it can control: enough sets, every session, weights going up, calories steered by your weight each week, and a check after 8 to 12 weeks.",
    sources: [MURPHY, MORTON_2018, WATSON_2015, HUBAL_2005, BURROWS_2019, HALL_CHOW],
  },
  // The sets a week named here are what buildSession plans at 60 minutes with a full gym (fb2:
  // 5–6 per major muscle, fb3: 7–9; packages/content/test/builder.test.ts holds them to it).
  "programme.full_body": {
    titleVi: "Giáo án 2 hoặc 3 buổi mỗi tuần",
    bodyVi:
      "Giáo án 2 hoặc 3 buổi tập toàn thân mỗi buổi, để tuần ít buổi thì mọi nhóm cơ lớn vẫn được tập. " +
      "Giáo án 4 hoặc 5 buổi chia thân trên và thân dưới ra từng buổi, nên tuần chỉ tập được 1 hay 2 buổi thì có nhóm cơ phải chờ tới tuần sau. " +
      "Một tổng hợp lớn năm 2026 thấy số hiệp mỗi tuần là điều chính: nhiều hiệp hơn thì cơ to hơn, mỗi hiệp thêm lợi ít dần, còn chia số hiệp đó ra mấy buổi thì gần như không đổi mức tăng cơ. " +
      "Khuyến nghị năm 2026 của Hội Y học Thể thao Mỹ: cơ to hơn khi mỗi nhóm cơ có từ 10 hiệp mỗi tuần, và sức mạnh tăng hơn khi tập từ 2 buổi mỗi tuần. " +
      "Giáo án 2 buổi cho mỗi nhóm cơ lớn khoảng 5–6 hiệp mỗi tuần, giáo án 3 buổi khoảng 7–9 hiệp. " +
      "Số đó thấp hơn mức 10 hiệp, nên cơ lên chậm hơn so với tập đủ 4 buổi. " +
      "Nhưng nếu thực tế mỗi tuần chỉ tập được 2 buổi, giáo án 4 buổi cũng chỉ cho chừng đó hiệp, lại dồn mỗi nhóm cơ vào 1 lần tập. " +
      "Forge chỉ gợi ý đổi khi hai tuần liền bạn tập không quá một nửa số buổi của kế hoạch, và chỉ đổi khi bạn bấm. " +
      "Khi tập đều trở lại, bạn chọn lại 4 hoặc 5 buổi ở Cài đặt, mục Lịch tập.",
    detailVi:
      "Tuần có từ 3 ngày được đánh dấu ốm hoặc đi vắng thì Forge không xét, và khi đó không gợi ý gì. " +
      "Bấm Giữ thì 4 tuần sau Forge mới hỏi lại. " +
      "Forge không bao giờ gợi ý tăng số buổi. " +
      "Khoảng số hiệp nên tập vẫn là 10–16 mỗi tuần; ở giáo án 2 hoặc 3 buổi, thấp hơn khoảng đó là đúng kế hoạch, không phải bạn tập thiếu. " +
      "Buổi toàn thân không có bài riêng cho bắp chân và tay; nhóm cơ ưu tiên vẫn được thêm hiệp khi buổi còn phút. " +
      "Một tuần của giáo án 2 buổi tính là đạt khi tập 1 buổi, của giáo án 3 buổi khi tập 2 buổi.",
    titleEn: "The 2- or 3-day program",
    bodyEn:
      "The 2- and 3-day programs train your whole body every workout, so a week with few workouts still reaches every major muscle. " +
      "The 4- and 5-day programs split upper and lower body across workouts, so in a week with only 1 or 2 workouts some muscles wait until the next week. " +
      "A large 2026 review found weekly sets are what matter most: more sets build more muscle, each extra set adds less, and how many workouts those sets are spread over barely changes muscle growth. " +
      "The American College of Sports Medicine's 2026 guidance: muscles grow more with 10 or more sets per muscle group a week, and strength rises more with 2 or more workouts a week. " +
      "The 2-day program gives each major muscle about 5–6 sets a week, the 3-day program about 7–9. " +
      "That is under 10 sets, so muscle comes more slowly than on all 4 workouts. " +
      "But if 2 workouts a week is what really happens, the 4-day program gives about the same sets, all in 1 workout per muscle. " +
      "Forge suggests the switch only after two weeks in a row at half your planned workouts or fewer, and switches only when you tap. " +
      "When you're training regularly again, choose 4 or 5 days in Settings, under Schedule.",
    detailEn:
      "A week with 3 or more days marked sick or away isn't counted, and then nothing is suggested. " +
      "If you tap Keep, Forge asks again 4 weeks later. " +
      "Forge never suggests more days. " +
      "The set range to aim for is still 10–16 a week; on the 2- or 3-day program, being under it is the plan, not you falling short. " +
      "A full-body workout has no exercise just for calves or arms; priority muscles still get extra sets when a workout has minutes to spare. " +
      "A week on the 2-day program counts as done with 1 workout, on the 3-day program with 2.",
    sources: [
      PELLAND,
      CURRIER_2026,
      forge(
        "giáo án 2 và 3 buổi tập toàn thân; gợi ý đổi khi hai tuần liền tập không quá nửa số buổi, ẩn 4 tuần khi bấm Giữ",
        "full-body 2- and 3-day programs; the switch is suggested after two weeks at half the planned workouts or fewer, and hidden for 4 weeks after Keep",
      ),
    ],
  },
};

/** One evidence card per rule id (the Record type makes a missing or extra rule a compile error). */
export const CARDS: readonly EvidenceCard[] = Object.entries(BY_RULE).map(([ruleId, card]) => ({
  ruleId: ruleId as RuleId,
  ...card,
}));
