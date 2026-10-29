import { ddmm, formatNumberVi, GIRTH, type GirthReading, type Site } from "@forge/engine";

/**
 * What a user reads about tape measurements (measure research §2.2 and §6, with the owner's wrist
 * and ankle added). Every sentence about their body has a version for "Ẩn số" with none of their
 * numbers in it; durations like "4 tuần" stay.
 */

export const SITE_VI: Record<Site, string> = {
  chest: "Vòng 1 – ngực",
  waist: "Vòng 2 – eo",
  hip: "Vòng 3 – mông",
  arm: "Bắp tay (gồng)",
  forearm: "Cẳng tay",
  wrist: "Cổ tay",
  neck: "Cổ",
  thigh: "Đùi",
  calf: "Bắp chân",
  ankle: "Cổ chân",
};

/** One word or two, for a one-line summary ("Ngực 92 · Eo 78 · …"). */
export const SITE_SHORT_VI: Record<Site, string> = {
  chest: "Ngực",
  waist: "Eo",
  hip: "Mông",
  arm: "Bắp tay",
  forearm: "Cẳng tay",
  wrist: "Cổ tay",
  neck: "Cổ",
  thigh: "Đùi",
  calf: "Bắp chân",
  ankle: "Cổ chân",
};

/** Where to put the tape and how to stand, one short line per site. Limbs are measured on the right. */
export const SITE_HOW_VI: Record<Site, string> = {
  chest:
    "Quấn thước ngang đầu ngực, vòng dưới nách, thước nằm ngang. Buông tay, thở ra bình thường rồi đọc số, đừng ưỡn ngực.",
  waist:
    "Quấn thước ở giữa xương sườn dưới cùng và xương hông (thường ngay trên rốn). Bụng thả lỏng, thở ra bình thường rồi đọc số.",
  hip: "Đứng khép chân, quấn thước ngang chỗ mông nhô ra nhiều nhất (nhìn nghiêng trong gương). Thước nằm ngang, sát nhưng không lún.",
  arm: "Giơ tay phải ra trước ngang vai, gập khuỷu vuông góc, gồng hết sức. Quấn thước quanh chỗ to nhất.",
  forearm:
    "Thả tay phải dọc thân, bàn tay mở, không nắm. Quấn thước ở chỗ to nhất của cẳng tay, gần khuỷu.",
  wrist: "Thả lỏng tay phải, bàn tay mở. Quấn thước sát dưới cục xương nhô ở cổ tay, phía bàn tay.",
  neck: "Nhìn thẳng, vai thả lỏng. Quấn thước ngay dưới yết hầu, hơi dốc xuống phía trước.",
  thigh: "Đứng, dồn đều hai chân. Quấn thước ở giữa nếp bẹn và bờ trên xương bánh chè chân phải.",
  calf: "Đứng, dồn đều hai chân. Quấn thước ở chỗ to nhất của bắp chân phải.",
  ankle: "Đứng, dồn đều hai chân. Quấn thước ở chỗ nhỏ nhất của cổ chân phải, ngay trên mắt cá.",
};

/** A typical value, for "ví dụ …" in a range message and as an input's placeholder. */
export const SITE_EXAMPLE: Record<Site, number> = {
  chest: 92,
  waist: 82.5,
  hip: 95,
  arm: 33.5,
  forearm: 28,
  wrist: 16.5,
  neck: 37,
  thigh: 55,
  calf: 37,
  ankle: 22,
};

/** The line at the top of the measuring page. */
export const MEASURE_LEAD =
  "Đo buổi sáng, sau khi đi vệ sinh, trước khi ăn và trước khi tập. Đứng trước gương, đo trên da, dùng thước dây không giãn. Mỗi vòng đo 2 lần; vòng nào chưa đo thì để trống.";

const cm = (x: number) => `${formatNumberVi(Math.round(Math.abs(x) * 10) / 10)} cm`;

/** The change over 4 weeks in a few words, for a row under the site's latest value. */
export function girthChange(r: GirthReading, hidden: boolean): string {
  switch (r.state) {
    case "up":
    case "down": {
      const verb = r.state === "up" ? "Tăng" : "Giảm";
      return hidden || r.d4w === null
        ? `${verb} rõ so với 4 tuần trước`
        : `${verb} ${cm(r.d4w)} so với 4 tuần trước`;
    }
    case "same":
      return "Gần như giữ nguyên so với 4 tuần trước";
    case "new":
      return "Mới đo, cần thêm vài tuần để so";
    case "skipped":
      return "Lần trước bỏ qua, chưa có số mới để so";
    case "never":
      return "Chưa đo";
  }
}

/** The same in full, with why: a change counts only past the tape's error. */
export function girthDetail(r: GirthReading, hidden: boolean): string {
  const name = SITE_VI[r.site];
  const error = cm(GIRTH[r.site].mdcCm);
  const now = r.now === null ? "" : ` ${cm(r.now)}`;
  switch (r.state) {
    case "up":
    case "down": {
      const verb = r.state === "up" ? "tăng" : "giảm";
      return hidden || r.d4w === null
        ? `${name} ${verb} rõ so với 4 tuần trước, nhiều hơn sai số của thước dây.`
        : `${name}${now}, ${verb} ${cm(r.d4w)} so với 4 tuần trước. Mức này lớn hơn sai số của thước dây (${error}), nên nhiều khả năng là thay đổi thật.`;
    }
    case "same":
      return hidden || r.d4w === null
        ? `${name} gần như giữ nguyên so với 4 tuần trước.`
        : `${name}${now}, gần như giữ nguyên: chênh ${cm(r.d4w)}, chưa vượt sai số của thước dây (${error}).`;
    case "new":
      return hidden || !r.last
        ? `${name}: mới đo gần đây, cần thêm vài tuần để so sánh.`
        : `${name}: mới đo từ ${ddmm(r.last.day)}, cần thêm vài tuần để so sánh.`;
    case "skipped":
      return hidden || !r.last
        ? `${name}: chưa có số mới để so sánh.`
        : `${name}: lần đo gần nhất ${ddmm(r.last.day)}, chưa có số mới để so sánh.`;
    case "never":
      return `${name}: chưa đo.`;
  }
}

/** The number typed is out of the site's range. */
export function rangeText(site: Site): string {
  const { minCm, maxCm } = GIRTH[site];
  return `Nhập ${SITE_VI[site]} từ ${minCm} đến ${maxCm} cm, ví dụ ${formatNumberVi(SITE_EXAMPLE[site])}.`;
}

/** Two readings too far apart: a third one settles it. */
export function repeatText(site: Site, readings: readonly number[]): string {
  const [a = 0, b = 0] = readings;
  return `Hai lần đo lệch ${cm(a - b)}, nhiều hơn ${cm(GIRTH[site].thirdCm)}. Đo thêm lần 3, Forge sẽ lấy số ở giữa.`;
}

/** The number is far from the last one: measure again, or confirm it. */
export function jumpText(
  site: Site,
  previous: { day: string | null; cm: number },
  hidden: boolean,
): string {
  const when = previous.day === null ? "số đo lúc bắt đầu" : `lần đo ngày ${ddmm(previous.day)}`;
  return `Số này lệch hơn ${cm(GIRTH[site].confirmCm)} so với ${when}${hidden ? "" : ` (${cm(previous.cm)})`}. Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.`;
}

/** The measuring day has come. */
export function dueText(cadenceDays: 3 | 7): string {
  return `Đến lịch đo số đo (${cadenceDays === 7 ? "mỗi tuần" : "mỗi 3 ngày"}). Mất khoảng 5 phút.`;
}
