import type { RecentFood } from "@forge/engine";
import { expect, it } from "vitest";
import { dishNear } from "../src/components/WeighOnlyCard.tsx";

const dish = (name: string, kcal: number): RecentFood => ({
  foodId: null,
  name,
  size: null,
  quantity: 1,
  kcal,
  proteinG: 0,
  fatG: null,
  carbG: null,
  estimate: true,
});

it("picks the usual dish nearest the calories, the more usual one on a tie, none when far", () => {
  const usual = [dish("Bún bò", 550), dish("Bánh mì", 130), dish("Chuối", 110), dish("Cà phê", 20)];
  expect(dishNear(usual, 120)?.name).toBe("Bánh mì");
  expect(dishNear(usual, 100)?.name).toBe("Chuối");
  expect(dishNear(usual, 400)?.name).toBe("Bún bò");
  // 0.6 to 1.5 times: a coffee is not 60 kcal's worth, nothing is 2,000.
  expect(dishNear(usual, 60)).toBeNull();
  expect(dishNear(usual, 2000)).toBeNull();
  expect(dishNear([], 120)).toBeNull();
});
