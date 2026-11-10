import { afterEach, describe, expect, it } from "vitest";
import { type DayState, todayHeadline } from "../src/components/TodayChecklist.tsx";
import { setLangForTest } from "../src/lib/i18n.ts";

afterEach(() => setLangForTest("vi"));

const DAY: DayState = {
  sick: false,
  trained: false,
  training: false,
  expected: true,
  sleepMinutes: 450,
  easyOffered: false,
  proteinCeiling: false,
  foodLogged: true,
  proteinLeft: 88,
  kcalLeft: 2580,
  todo: 4,
  hidden: false,
};
const line = (d: Partial<DayState>) => todayHeadline({ ...DAY, ...d });

describe("the line over Việc cần làm", () => {
  it("asks nothing of a sick day, even with everything still open", () => {
    expect(line({ sick: true })).toBe("Hôm nay nghỉ cho khoẻ. Chỉ cần ăn đủ và ngủ sớm.");
    // Trained in the morning, ill by the evening: the session is not forgotten.
    expect(line({ sick: true, trained: true })).toBe(
      "Đã tập xong. Giờ nghỉ cho khoẻ, ăn đủ và ngủ sớm.",
    );
  });

  it("closes the day once every thing is ticked", () => {
    expect(line({ trained: true, proteinLeft: null, kcalLeft: null, todo: 0 })).toBe(
      "Xong hết việc hôm nay. Ngủ đủ 7 tiếng để mai cơ thể hồi phục.",
    );
  });

  it("points back to a session left open", () => {
    expect(line({ training: true })).toBe("Buổi tập đang dở. Vào tiếp khi bạn sẵn sàng.");
  });

  it("joins last night's sleep to today's session", () => {
    // Under 6 hours: the session card below offers the lighter session.
    expect(line({ sleepMinutes: 330, easyOffered: true })).toBe(
      "Đêm qua bạn ngủ 5 giờ 30. Buổi hôm nay có bản nhẹ hơn nếu thấy mệt.",
    );
    // A break ramp or a deload offers none (nor does offline): the line promises none either.
    expect(line({ sleepMinutes: 270 })).toBe(
      "Đêm qua bạn ngủ 4 giờ 30. Hôm nay tập theo kế hoạch.",
    );
    expect(line({ sleepMinutes: 390 })).toBe(
      "Đêm qua bạn ngủ 6 giờ 30. Hôm nay tập theo kế hoạch.",
    );
    // Six hours exactly is no short night.
    expect(line({ sleepMinutes: 360 })).toBe(
      "Đêm qua bạn ngủ 6 giờ 00. Hôm nay tập theo kế hoạch.",
    );
    expect(line({ sleepMinutes: 420 })).toBe(
      "Đêm qua bạn ngủ 7 giờ 00, đủ sức cho buổi tập hôm nay.",
    );
    expect(line({ sleepMinutes: null })).toBe(
      "Hôm nay có buổi tập. Ghi giấc ngủ đêm qua để Forge biết bạn đủ sức chưa.",
    );
  });

  it("joins a finished session to the protein and calories still to eat", () => {
    expect(line({ trained: true })).toBe("Đã tập xong. Còn 88 g đạm để cơ phục hồi.");
    expect(line({ trained: true, proteinLeft: null })).toBe(
      "Đã tập xong, đủ đạm. Còn 2.580 kcal để có sức cho buổi sau.",
    );
    expect(line({ trained: true, proteinLeft: null, kcalLeft: null, todo: 1 })).toBe(
      "Đã tập xong và ăn đủ. Còn 1 việc nữa là trọn ngày.",
    );
  });

  it("gives a rest day its own reason", () => {
    expect(line({ expected: false })).toBe(
      "Hôm nay nghỉ tập. Còn 88 g đạm để cơ phục hồi sau các buổi trước.",
    );
    expect(line({ expected: false, proteinLeft: null })).toBe(
      "Hôm nay nghỉ tập. Ngày nghỉ là lúc cơ phục hồi và lớn lên.",
    );
  });

  it("never asks for more protein when protein is a ceiling (kidney disease)", () => {
    const kidney = { proteinCeiling: true, proteinLeft: null };
    expect(line({ ...kidney, trained: true })).toBe(
      "Đã tập xong. Còn 2.580 kcal để có sức cho buổi sau.",
    );
    for (const d of [
      { trained: true },
      { trained: true, kcalLeft: null, todo: 1 },
      { expected: false },
      { sleepMinutes: 330 },
      { hidden: true, trained: true },
    ] satisfies Partial<DayState>[])
      expect(line({ ...kidney, ...d })).not.toMatch(/đạm/);
  });

  it("says nothing of food before the first meal is logged: no log is not 'ate nothing'", () => {
    // What TodayChecklist passes on a day with no food line yet.
    const unlogged = { foodLogged: false, proteinLeft: null, kcalLeft: null };
    expect(line({ ...unlogged, trained: true })).toBe(
      "Đã tập xong. Đêm nay ngủ sớm để cơ phục hồi.",
    );
    for (const d of [
      { trained: true },
      { trained: true, hidden: true },
      { trained: true, proteinCeiling: true },
      { training: true },
      { expected: false },
      { sleepMinutes: 330 },
      { sleepMinutes: null },
    ] satisfies Partial<DayState>[])
      expect(line({ ...unlogged, ...d }), JSON.stringify(d)).not.toMatch(
        /\d+ (g|kcal)\b|ăn đủ|đạm/i,
      );
  });

  it("says no food figure under Ẩn số", () => {
    for (const d of [
      { trained: true },
      { trained: true, proteinLeft: null },
      { expected: false },
    ] satisfies Partial<DayState>[])
      expect(line({ ...d, hidden: true })).not.toMatch(/\d/);
  });
});

describe("the line over Việc cần làm in English", () => {
  it("has an English sentence for every shape, the numbers filled in", () => {
    setLangForTest("en");
    expect(line({ trained: true })).toBe("Workout done. 88 g of protein left to help you recover.");
    expect(line({ trained: true, proteinLeft: null, kcalLeft: null, todo: 1 })).toBe(
      "Workout done and well fed. 1 more thing to round off the day.",
    );
    expect(line({ trained: true, proteinLeft: null, kcalLeft: null, todo: 2 })).toBe(
      "Workout done and well fed. 2 more things to round off the day.",
    );
    const shapes: Partial<DayState>[] = [
      { sick: true },
      { trained: true, proteinLeft: null, kcalLeft: null, todo: 0 },
      { training: true },
      { trained: true },
      { trained: true, hidden: true },
      { trained: true, proteinLeft: null },
      { trained: true, proteinLeft: null, hidden: true },
      { trained: true, proteinCeiling: true, proteinLeft: null },
      { trained: true, proteinCeiling: true, proteinLeft: null, hidden: true },
      { sleepMinutes: null },
      { expected: false },
      { expected: false, hidden: true },
      { expected: false, proteinLeft: null },
      { trained: true, foodLogged: false, proteinLeft: null, kcalLeft: null },
    ];
    // Sleep lines carry the hours from SleepSheet, which is not this area's: their frame only.
    for (const d of shapes)
      expect(line(d), JSON.stringify(d)).not.toMatch(
        /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i,
      );
    expect(line({ sleepMinutes: 420 })).toMatch(
      /^You slept .+ last night, plenty for today's workout\.$/,
    );
  });
});
