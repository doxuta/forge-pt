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
  shoulder: "Vòng vai",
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
  shoulder: "Vai",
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
  shoulder:
    "Đứng thẳng, buông lỏng hai tay. Quấn thước nằm ngang qua chỗ nhô nhất của hai bắp vai, thở ra bình thường rồi đọc số. Dễ nhất là nhờ người đo giúp; đo một mình thì nhìn gương để giữ thước ngang ở sau lưng.",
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
  shoulder: 110,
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

/**
 * How the app speaks, passed in by a screen that can show English: its `t()` (apps/web/src/lib/
 * i18n.ts, the English lines live in apps/web/src/i18n/en/content.ts), its number format and its
 * date format. A date is required: "03/11" reads as March 11 to an English reader, so a screen must
 * hand in one that follows its language. Left out (the API, tests), the text is Vietnamese.
 */
export type Say = {
  t: (vi: string, vars?: Record<string, string | number>) => string;
  num: (n: number) => string;
  day: (isoDay: string) => string;
};

const fillVi = (vi: string, vars?: Record<string, string | number>): string =>
  vars ? vi.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all)) : vi;
const VI: Say = { t: fillVi, num: formatNumberVi, day: ddmm };

/** A length in cm, one decimal, unsigned: the number only, the unit is in the line. */
const cm = (x: number, say: Say) => say.num(Math.round(Math.abs(x) * 10) / 10);
// ponytail: `day` is required, so tsc makes every screen pass one; the ddmm fallback only keeps a
// screen built before that rule from crashing. Drop it once every caller passes `day`.
const dayOf = (isoDay: string, say: Say) => (say.day ?? ddmm)(isoDay);

/** The change over 4 weeks in a few words, for a row under the site's latest value. */
export function girthChange(r: GirthReading, hidden: boolean, say: Say = VI): string {
  switch (r.state) {
    case "up":
      return hidden || r.d4w === null
        ? say.t("Tăng rõ so với 4 tuần trước")
        : say.t("Tăng {cm} cm so với 4 tuần trước", { cm: cm(r.d4w, say) });
    case "down":
      return hidden || r.d4w === null
        ? say.t("Giảm rõ so với 4 tuần trước")
        : say.t("Giảm {cm} cm so với 4 tuần trước", { cm: cm(r.d4w, say) });
    case "same":
      return say.t("Gần như giữ nguyên so với 4 tuần trước");
    case "new":
      return say.t("Mới đo, cần thêm vài tuần để so");
    case "skipped":
      return say.t("Lần trước bỏ qua, chưa có số mới để so");
    case "never":
      return say.t("Chưa đo");
  }
}

/** The same in full, with why: a change counts only past the tape's error. */
export function girthDetail(r: GirthReading, hidden: boolean, say: Say = VI): string {
  const name = say.t(SITE_VI[r.site]);
  const error = cm(GIRTH[r.site].mdcCm, say);
  // The latest value after the name (" 78 cm"), as the row shows it, or nothing.
  const now = r.last === null ? "" : ` ${cm(r.last.cm, say)} cm`;
  switch (r.state) {
    case "up":
      return hidden || r.d4w === null
        ? say.t("{name} tăng rõ so với 4 tuần trước, nhiều hơn sai số của thước dây.", { name })
        : say.t(
            "{name}{now}, tăng {cm} cm so với 4 tuần trước. Mức này lớn hơn sai số của thước dây ({error} cm), nên nhiều khả năng là thay đổi thật.",
            { name, now, cm: cm(r.d4w, say), error },
          );
    case "down":
      return hidden || r.d4w === null
        ? say.t("{name} giảm rõ so với 4 tuần trước, nhiều hơn sai số của thước dây.", { name })
        : say.t(
            "{name}{now}, giảm {cm} cm so với 4 tuần trước. Mức này lớn hơn sai số của thước dây ({error} cm), nên nhiều khả năng là thay đổi thật.",
            { name, now, cm: cm(r.d4w, say), error },
          );
    case "same":
      return hidden || r.d4w === null
        ? say.t("{name} gần như giữ nguyên so với 4 tuần trước.", { name })
        : say.t(
            "{name}{now}, gần như giữ nguyên: chênh {cm} cm, chưa vượt sai số của thước dây ({error} cm).",
            { name, now, cm: cm(r.d4w, say), error },
          );
    case "new":
      return hidden || !r.last
        ? say.t("{name}: mới đo gần đây, cần thêm vài tuần để so sánh.", { name })
        : say.t("{name}: mới đo từ {date}, cần thêm vài tuần để so sánh.", {
            name,
            date: dayOf(r.last.day, say),
          });
    case "skipped":
      return hidden || !r.last
        ? say.t("{name}: chưa có số mới để so sánh.", { name })
        : say.t("{name}: lần đo gần nhất {date}, chưa có số mới để so sánh.", {
            name,
            date: dayOf(r.last.day, say),
          });
    case "never":
      return say.t("{name}: chưa đo.", { name });
  }
}

/** The number typed is out of the site's range. */
export function rangeText(site: Site, say: Say = VI): string {
  const { minCm, maxCm } = GIRTH[site];
  return say.t("Nhập {site} từ {min} đến {max} cm, ví dụ {example}.", {
    site: say.t(SITE_VI[site]),
    min: minCm,
    max: maxCm,
    example: say.num(SITE_EXAMPLE[site]),
  });
}

/** Two readings too far apart: a third one settles it. */
export function repeatText(site: Site, readings: readonly number[], say: Say = VI): string {
  const [a = 0, b = 0] = readings;
  return say.t(
    "Hai lần đo lệch {gap} cm, nhiều hơn {limit} cm. Đo thêm lần 3, Forge sẽ lấy số ở giữa.",
    { gap: cm(a - b, say), limit: cm(GIRTH[site].thirdCm, say) },
  );
}

/** The number is far from the last one: measure again, or confirm it. */
export function jumpText(
  site: Site,
  previous: { day: string | null; cm: number },
  hidden: boolean,
  say: Say = VI,
): string {
  const vars = {
    limit: cm(GIRTH[site].confirmCm, say),
    prev: cm(previous.cm, say),
    date: previous.day === null ? "" : dayOf(previous.day, say),
  };
  if (previous.day === null)
    return hidden
      ? say.t(
          "Số này lệch hơn {limit} cm so với số đo lúc bắt đầu. Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.",
          vars,
        )
      : say.t(
          "Số này lệch hơn {limit} cm so với số đo lúc bắt đầu ({prev} cm). Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.",
          vars,
        );
  return hidden
    ? say.t(
        "Số này lệch hơn {limit} cm so với lần đo ngày {date}. Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.",
        vars,
      )
    : say.t(
        "Số này lệch hơn {limit} cm so với lần đo ngày {date} ({prev} cm). Hãy đo lại theo hướng dẫn; nếu đúng là số trên thước, hãy xác nhận.",
        vars,
      );
}

/** The measuring day has come. */
export function dueText(cadenceDays: 3 | 7, say: Say = VI): string {
  return cadenceDays === 7
    ? say.t("Đến lịch đo số đo (mỗi tuần). Mất khoảng 5 phút.")
    : say.t("Đến lịch đo số đo (mỗi 3 ngày). Mất khoảng 5 phút.");
}
