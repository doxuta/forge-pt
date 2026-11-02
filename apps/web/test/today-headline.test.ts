import { describe, expect, it } from "vitest";
import { type DayState, todayHeadline } from "../src/components/TodayChecklist.tsx";

const DAY: DayState = {
  sick: false,
  trained: false,
  training: false,
  expected: true,
  sleepMinutes: 450,
  proteinCeiling: false,
  proteinLeft: 88,
  kcalLeft: 2580,
  todo: 4,
  hidden: false,
};
const line = (d: Partial<DayState>) => todayHeadline({ ...DAY, ...d });

describe("the line over Việc hôm nay", () => {
  it("asks nothing of a sick day, even with everything still open", () => {
    expect(line({ sick: true })).toBe("Hôm nay nghỉ cho khoẻ. Chỉ cần ăn đủ và ngủ sớm.");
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
    expect(line({ sleepMinutes: 330 })).toBe(
      "Đêm qua bạn ngủ 5 giờ 30. Buổi hôm nay có bản nhẹ hơn nếu thấy mệt.",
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

  it("says no food figure under Ẩn số", () => {
    for (const d of [
      { trained: true },
      { trained: true, proteinLeft: null },
      { expected: false },
    ] satisfies Partial<DayState>[])
      expect(line({ ...d, hidden: true })).not.toMatch(/\d/);
  });
});
