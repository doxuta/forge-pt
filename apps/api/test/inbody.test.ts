import { bodyMeasurements, inbodyScans, users } from "@forge/db";
import { addDays, type InBodyDraft, type InBodyExtract } from "@forge/engine";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiUnavailableError, type ChatMessage } from "../src/ai/gateway.ts";
import { INBODY_READ } from "../src/ai/inbody-read.ts";
import { INBODY_MESSAGES, type InBodyView } from "../src/routes/inbody.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

// The clock: 4 Nov 2026, 10:00 in Vietnam, the day after the owner's scan.
const NOW = new Date("2026-11-04T03:00:00Z");
const OWNER = { ...USER_A, birthYear: 2003, heightCm: 172, weightKg: 56.1, goal: "gain" };
const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
const UPPER = ["chest", "lats", "upper_back", "side_delts", "triceps", "biceps", "front_delts"];

/** The owner's sheet as the AI copies it (InBody270, printed 11.03.2026 20:19); no ID. */
const SHEET = {
  isInBodySheet: true,
  device: "InBody270",
  testDate: "11. 03. 2026 20:19",
  weightKg: 56.1,
  smmKg: 28.5,
  pbf: 9.9,
  bodyFatKg: 5.6,
  totalBodyWaterL: 37.1,
  proteinKg: 10.1,
  mineralKg: 3.3,
  fatFreeKg: 50.5,
  bmrKcal: 1462,
  visceralLevel: 1,
  waistHip: 0.8,
  score: 71,
  smi: 7.4,
  lean: {
    rightArm: { kg: 2.63, pct: 98.4 },
    leftArm: { kg: 2.71, pct: 101.5 },
    trunk: { kg: 22.6, pct: 106.3 },
    rightLeg: { kg: 8.32, pct: 112.1 },
    leftLeg: { kg: 8.21, pct: 110.7 },
  },
  fat: {
    rightArm: { kg: 0.2, pct: 41.9 },
    leftArm: { kg: 0.2, pct: 35.7 },
    trunk: { kg: 1.9, pct: 46.5 },
    rightLeg: { kg: 1.1, pct: 67 },
    leftLeg: { kg: 1.1, pct: 66 },
  },
  history: [
    { date: "04.22.26 16:14", weightKg: 57, smmKg: 29.9, pbf: 7.2 },
    { date: "11.03.26 20:19", weightKg: 56.1, smmKg: 28.5, pbf: 9.9 },
  ],
  unsure: [],
};

const { isInBodySheet: _, testDate: __, history: ___, unsure: ____, ...figures } = SHEET;
const DRAFT: InBodyDraft = { measuredAt: "2026-11-03T20:19:00+07:00", ...figures };
const APRIL = { measuredAt: "2026-04-22T16:14:00+07:00", weightKg: 57, smmKg: 29.9, pbf: 7.2 };

async function setup(profile: object | null = OWNER) {
  const env = await setupApp(NOW);
  const u = await authed(env.app, env.db, env.clock);
  if (profile) expect((await u.put("/api/profile", profile)).status).toBe(200);
  const chat = vi.spyOn(env.deps.ai, "chat");
  /** The AI answers each call with the next reply (an object is sent as JSON). */
  const replies = (...rs: unknown[]) => {
    for (const r of rs)
      chat.mockImplementationOnce(async () => (typeof r === "string" ? r : JSON.stringify(r)));
  };
  const extract = async (image = PHOTO) => {
    const res = await u.post("/api/inbody/extract", { image });
    return { status: res.status, body: (await res.json()) as InBodyExtract & { error?: string } };
  };
  const view = async (who = u) => {
    const res = await who.get("/api/inbody");
    expect(res.status).toBe(200);
    return (await res.json()) as InBodyView;
  };
  return { ...env, u, chat, replies, extract, view };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/inbody/extract", () => {
  it("reads the owner's sheet into a draft and the April column, with nothing to check", async () => {
    const { db, chat, replies, extract } = await setup();
    replies(SHEET);
    const { status, body } = await extract();
    expect(status).toBe(200);
    expect(body).toEqual({ draft: DRAFT, history: [APRIL], unsure: [] });
    // Person's left on the sheet's Left column, never mirrored.
    expect(body.draft.lean?.leftArm).toEqual({ kg: 2.71, pct: 101.5 });

    expect(chat).toHaveBeenCalledTimes(1);
    const [route, messages, opts] = chat.mock.calls[0] ?? [];
    expect(route).toBe("inbody");
    expect(messages?.[1]?.content).toContainEqual({ type: "image_url", image_url: { url: PHOTO } });
    expect(String(messages?.[0]?.content)).toContain("month.day.year");
    expect(opts?.jsonSchema).toBeDefined();
    expect(opts?.timeoutMs).toBeLessThanOrEqual(INBODY_READ.budgetMs);
    // Read, never stored.
    expect(await db.select().from(inbodyScans)).toEqual([]);
  });

  it("takes a photo past the 64 KB cap of other routes, up to its own", async () => {
    const { u, replies, extract } = await setup();
    replies(SHEET);
    const photo = `data:image/jpeg;base64,${"A".repeat(1_000_000)}`;
    expect((await extract(photo)).status).toBe(200);
    const huge = `data:image/jpeg;base64,${"A".repeat(INBODY_READ.maxBodyBytes)}`;
    expect(await extract(huge)).toEqual({ status: 413, body: { error: "payload_too_large" } });
    // The other routes keep the 64 KB cap, the InBody ones included.
    const big = "x".repeat(70 * 1024);
    expect((await u.post("/api/inbody", { ...DRAFT, device: big })).status).toBe(413);
    expect((await u.post("/api/measurements", { entries: [], pad: big })).status).toBe(413);
  });

  it("works out the date order from the sheet, and flags a date it cannot settle", async () => {
    const { replies, extract } = await setup();
    const read = async (testDate: string, history: object[] = []) => {
      replies({ ...SHEET, testDate, history });
      const { body } = await extract();
      return { at: body.draft.measuredAt, history: body.history, unsure: body.unsure };
    };
    // A day above 12 in the strip settles day first.
    expect(
      await read("03.11.2026 20:19", [
        { date: "22.04.26 16:14", weightKg: 57, smmKg: 29.9, pbf: 7.2 },
      ]),
    ).toEqual({ at: DRAFT.measuredAt, history: [APRIL], unsure: [] });
    // Year first: the strip's 26.04.22 is 22 Apr 2026 too, and its last column is this test.
    expect(
      await read("2026.11.03 20:19", [
        { date: "26.04.22 16:14", weightKg: 57, smmKg: 29.9, pbf: 7.2 },
        { date: "26.11.03 20:19", weightKg: 56.1, smmKg: 28.5, pbf: 9.9 },
      ]),
    ).toEqual({ at: DRAFT.measuredAt, history: [APRIL], unsure: [] });
    // 3 Nov or 11 Mar: month first, as InBody's English sheets, but checked by the owner.
    expect(await read("11.03.2026 20:19")).toMatchObject({
      at: DRAFT.measuredAt,
      unsure: ["measuredAt"],
    });
    // 6 Dec would be in the future, so only 12 Jun fits.
    expect(await read("06.12.2026 09:00")).toMatchObject({
      at: "2026-06-12T09:00:00+07:00",
      unsure: [],
    });
    expect(await read("12.06.2026 09:00")).toMatchObject({
      at: "2026-06-12T09:00:00+07:00",
      unsure: ["measuredAt"],
    });
    // Unreadable: now, to be checked.
    expect(await read("")).toEqual({
      at: "2026-11-04T03:00:00.000Z",
      history: [],
      unsure: ["measuredAt"],
    });
  });

  it("doubts the older scans the test date does not pin down", async () => {
    const { replies, extract } = await setup();
    const read = async (testDate: string | null, history: object[]) => {
      replies({ ...SHEET, testDate, history });
      const { body } = await extract();
      return { at: body.draft.measuredAt, history: body.history, unsure: body.unsure };
    };
    const column = (date: string) => ({ date, weightKg: 57, smmKg: 29.9, pbf: 7.2 });
    const thisTest = { measuredAt: DRAFT.measuredAt, weightKg: 56.1, smmKg: 28.5, pbf: 9.9 };
    // Every part 12 or under: 3 Feb or 2 Mar, the sheet cannot say.
    expect(await read("10.05.2026 08:00", [column("02.03.26 08:00")])).toEqual({
      at: "2026-10-05T08:00:00+07:00",
      history: [{ ...APRIL, measuredAt: "2026-02-03T08:00:00+07:00" }],
      unsure: ["measuredAt", "history"],
    });
    // No test date, or one that is no real day (31 Nov): this test's own column comes back as an
    // older scan.
    for (const testDate of [null, "11.31.2026 20:19"])
      expect(await read(testDate, SHEET.history)).toEqual({
        at: NOW.toISOString(),
        history: [APRIL, thisTest],
        unsure: ["measuredAt", "history"],
      });
    // A column with no time: 00:00 would let the real April test in as a second one.
    expect(await read(SHEET.testDate, [column("04.22.26"), SHEET.history[1]])).toEqual({
      at: DRAFT.measuredAt,
      history: [{ ...APRIL, measuredAt: "2026-04-22T00:00:00+07:00" }],
      unsure: ["history"],
    });
    // 6 Dec is still to come, so the test is 12 Jun and the strip reads in the same order.
    expect(await read("12.06.2026 09:00", [column("02.03.26 08:00")])).toEqual({
      at: "2026-06-12T09:00:00+07:00",
      history: [{ ...APRIL, measuredAt: "2026-03-02T08:00:00+07:00" }],
      unsure: ["measuredAt"],
    });
    expect(await read("06.12.2026 09:00", [column("02.03.26 08:00")])).toEqual({
      at: "2026-06-12T09:00:00+07:00",
      history: [{ ...APRIL, measuredAt: "2026-02-03T08:00:00+07:00" }],
      unsure: [],
    });
  });

  it("keeps an earlier scan of the same day apart from this test, and doubts it", async () => {
    const { replies, extract } = await setup();
    replies({
      ...SHEET,
      history: [
        SHEET.history[0],
        { date: "11.03.26 07:30", weightKg: 55.4, smmKg: 28.2, pbf: 9.4 },
        SHEET.history[1],
      ],
    });
    const { body } = await extract();
    expect(body.draft).toEqual(DRAFT);
    expect(body.history).toEqual([
      APRIL,
      { measuredAt: "2026-11-03T07:30:00+07:00", weightKg: 55.4, smmKg: 28.2, pbf: 9.4 },
    ]);
    // The morning's figures cast no doubt on this test's; a misread minute would store it twice.
    expect(body.unsure).toEqual(["history"]);
  });

  it("takes the AI's doubts by any name, and the model without its brackets", async () => {
    const { replies, extract } = await setup();
    replies({
      ...SHEET,
      device: "[InBody270]",
      unsure: ["lean.leftArm.kg", "weight", "Skeletal Muscle Mass", "FAT.Trunk", "", "nonsense"],
    });
    const { body } = await extract();
    expect(body.draft.device).toBe("InBody270");
    expect(body.unsure).toEqual(["weightKg", "smmKg", "lean.leftArm", "fat.trunk"]);
  });

  it("lists what to check: sums that miss, a side out of line, its own doubts", async () => {
    const { replies, extract } = await setup();
    replies({
      ...SHEET,
      totalBodyWaterL: 39.1,
      bmrKcal: 50_000,
      lean: { ...SHEET.lean, leftArm: { kg: 3.71, pct: 101.5 } },
      history: [
        SHEET.history[0],
        { date: "11.03.26 20:19", weightKg: 56.4, smmKg: 28.5, pbf: 9.9 },
        { date: "13.13.26 10:00", weightKg: 57, smmKg: 29, pbf: 8 },
      ],
      unsure: ["smi", "testDate", "nonsense"],
    });
    const { status, body } = await extract();
    expect(status).toBe(200);
    expect(body.unsure).toEqual([
      "measuredAt",
      "weightKg",
      "bodyFatKg",
      "totalBodyWaterL",
      "proteinKg",
      "mineralKg",
      "bmrKcal",
      "smi",
      "lean.rightArm",
      "lean.leftArm",
      "history",
    ]);
    expect(body.draft.bmrKcal).toBeNull();
    expect(body.draft.totalBodyWaterL).toBe(39.1);
    expect(body.history).toEqual([APRIL]);
  });

  it("drops a segment set it cannot read whole, and lists the segment", async () => {
    const { replies, extract } = await setup();
    replies({ ...SHEET, fat: { ...SHEET.fat, trunk: { kg: null, pct: 46.5 } } });
    const { body } = await extract();
    expect(body.draft.fat).toBeNull();
    expect(body.draft.lean).toEqual(SHEET.lean);
    expect(body.unsure).toEqual(["fat.trunk"]);
  });

  it("answers 422 for a photo that is not a sheet, and when the main figures stay missing", async () => {
    const { chat, replies, extract } = await setup();
    replies({ ...SHEET, isInBodySheet: false });
    expect(await extract()).toEqual({
      status: 422,
      body: { error: "invalid", message: INBODY_MESSAGES.unreadable },
    });
    expect(chat).toHaveBeenCalledTimes(1);

    chat.mockClear();
    replies({ ...SHEET, weightKg: null }, { ...SHEET, weightKg: 900 });
    expect((await extract()).status).toBe(422);
    expect(chat).toHaveBeenCalledTimes(2);
    const repair = chat.mock.calls[1]?.[1].at(-1) as ChatMessage;
    expect(repair).toMatchObject({ role: "user" });
    expect(String(repair.content)).toContain("weightKg");
  });

  it("repairs a broken reply once, then calls it AI trouble", async () => {
    const { chat, replies, extract } = await setup();
    replies("Here is the sheet:", SHEET);
    expect((await extract()).status).toBe(200);
    expect(chat).toHaveBeenCalledTimes(2);

    chat.mockClear();
    replies("nope", "[1, 2]");
    expect(await extract()).toEqual({
      status: 503,
      body: { error: "ai_unavailable", message: INBODY_MESSAGES.aiDown },
    });
    expect(chat).toHaveBeenCalledTimes(2);
  });

  it("answers 503 when the AI is down or off for the user", async () => {
    const { db, u, chat, extract } = await setup();
    chat.mockRejectedValueOnce(new AiUnavailableError("9router unreachable"));
    expect(await extract()).toEqual({
      status: 503,
      body: { error: "ai_unavailable", message: INBODY_MESSAGES.aiDown },
    });

    chat.mockClear();
    await db.update(users).set({ aiEnabled: false }).where(eq(users.id, u.userId));
    expect(await extract()).toEqual({
      status: 503,
      body: { error: "ai_unavailable", message: INBODY_MESSAGES.aiOff },
    });
    expect(chat).not.toHaveBeenCalled();
  });

  it("refuses anything but a JPEG, PNG or WebP data URL", async () => {
    const { chat, extract } = await setup();
    for (const image of [
      "https://x/sheet.jpg",
      "data:image/gif;base64,R0lGOD==",
      "data:text/plain;base64,aGk=",
    ])
      expect(await extract(image)).toEqual({
        status: 422,
        body: { error: "invalid", message: INBODY_MESSAGES.image },
      });
    expect(chat).not.toHaveBeenCalled();
  });
});

describe("InBody and the weigh-ins", () => {
  const TODAY = { ...DRAFT, measuredAt: "2026-11-04T08:30:00+07:00", weightKg: 56.4 };
  const weighInsOf = async (u: Awaited<ReturnType<typeof setup>>["u"]) =>
    ((await (await u.get("/api/progress")).json()) as { weighIns: unknown[] }).weighIns;

  it("makes a scan from today today's weigh-in when nothing was weighed yet", async () => {
    const { u } = await setup();
    const res = await u.post("/api/inbody", TODAY);
    expect(res.status).toBe(201);
    const weighIn = { day: "2026-11-04", kg: 56.4, status: "ok" };
    expect(((await res.json()) as { weighIn?: unknown }).weighIn).toEqual(weighIn);
    expect(await weighInsOf(u)).toEqual([weighIn]);
  });

  it("keeps a weigh-in already typed today, and never writes one for an older scan", async () => {
    const { u } = await setup();
    expect((await u.post("/api/weigh-ins", { kg: 56.8 })).status).toBe(200);
    const res = await u.post("/api/inbody", TODAY);
    expect((await res.json()) as object).not.toHaveProperty("weighIn");
    expect(await weighInsOf(u)).toEqual([{ day: "2026-11-04", kg: 56.8, status: "ok" }]);

    const other = await setup();
    const old = await other.u.post("/api/inbody", DRAFT);
    expect((await old.json()) as object).not.toHaveProperty("weighIn");
    expect(await weighInsOf(other.u)).toEqual([]);
  });

  it("judges a far-off scan weight like any weigh-in: left out of the average", async () => {
    const { u } = await setup();
    // A sheet that adds up: 70 kg with 56 kg of parts is refused as impossible.
    const res = await u.post("/api/inbody", {
      ...TODAY,
      weightKg: 70,
      smmKg: 35,
      pbf: 10,
      bodyFatKg: 7,
      totalBodyWaterL: 46.3,
      proteinKg: 12.6,
      mineralKg: 4.1,
      fatFreeKg: 63,
    });
    expect(((await res.json()) as { weighIn?: unknown }).weighIn).toEqual({
      day: "2026-11-04",
      kg: 70,
      status: "excluded",
    });
  });
});

describe("InBody scans", () => {
  it("saves a checked draft once, adds the history strip, and reads them with advice", async () => {
    const { u, view } = await setup();
    const res = await u.post("/api/inbody", DRAFT);
    expect(res.status).toBe(201);
    const { scan } = (await res.json()) as { scan: InBodyView["scans"][number] };
    expect(scan).toEqual({
      ...DRAFT,
      id: expect.any(String),
      measuredAt: "2026-11-03T13:19:00.000Z",
    });

    // The same instant written another way is the same test.
    expect(
      await (await u.post("/api/inbody", { ...DRAFT, measuredAt: "2026-11-03T13:19:00Z" })).json(),
    ).toEqual({
      error: "duplicate",
      message: INBODY_MESSAGES.duplicate,
    });

    const history = { entries: [APRIL, APRIL, { ...APRIL, measuredAt: DRAFT.measuredAt }] };
    const added = await u.post("/api/inbody/history", history);
    expect([added.status, await added.json()]).toEqual([201, { added: 1 }]);
    expect(await (await u.post("/api/inbody/history", history)).json()).toEqual({ added: 0 });

    const { scans, advice } = await view();
    expect(scans.map((s) => [s.measuredAt, s.smmKg, s.lean === null])).toEqual([
      ["2026-11-03T13:19:00.000Z", 28.5, false],
      ["2026-04-22T09:14:00.000Z", 29.9, true],
    ]);
    expect(advice?.focus).toEqual(UPPER);
    // Past the device's error on lean, but 16:14 against 20:19: only a maybe, no headline.
    expect(advice?.lines.find((l) => l.area === "trend")?.titleVi).toBe(
      "Có thể đã giảm một ít cơ, chưa chắc",
    );
    // SMI 7.4 at the profile's age, against Vietnamese peers: no "near the low mark".
    expect(advice?.lines.find((l) => l.area === "muscle")).toMatchObject({
      tone: "good",
      titleVi: "Cơ tay chân ở mức trung bình",
    });
    // The scan was at 20:19: the arm gap is a maybe too, and a maybe stays out of the headline.
    expect(advice?.lines.find((l) => l.area === "balance")).toMatchObject({
      tone: "watch",
      titleVi: "Có thể tay đang kém chân",
    });
    expect(advice?.headlineVi).toBe("Vài chỉ số nên theo dõi thêm.");
  });

  it("is sure of a change on two standard scans only with the tape behind it, as the analysis", async () => {
    const { db, u, view } = await setup();
    const day0 = { ...DRAFT, measuredAt: "2026-08-01T07:00:00+07:00", smmKg: 30 };
    const day1 = { ...DRAFT, measuredAt: "2026-11-03T07:30:00+07:00" };
    for (const draft of [day0, day1]) expect((await u.post("/api/inbody", draft)).status).toBe(201);
    const verdict = async () => {
      const analysis = await u.get("/api/body/analysis");
      const { analysis: read } = (await analysis.json()) as {
        analysis: { change: { verdict: string } };
      };
      const { advice } = await view();
      return [read.change.verdict, advice?.lines.find((l) => l.area === "trend")?.titleVi];
    };
    expect(await verdict()).toEqual(["suspected", "Có thể đã giảm một ít cơ, chưa chắc"]);
    const [{ id: userId }] = await db.select({ id: users.id }).from(users);
    await db.insert(bodyMeasurements).values(
      [
        ["arm", "2026-08-01", 32],
        ["chest", "2026-08-01", 86],
        ["arm", "2026-11-03", 30],
        ["chest", "2026-11-03", 82],
      ].map(([site, day, cm]) => ({ userId, site, day, cm })) as never,
    );
    expect(await verdict()).toEqual(["confirmed", "Cơ giảm"]);
    expect((await view()).advice?.headlineVi).toMatch(/cơ giảm so với lần đo trước/i);
  });

  it("reads scans 21 days apart as too close, on both screens", async () => {
    const { u, view } = await setup();
    const day0 = { ...DRAFT, measuredAt: "2026-10-13T20:19:00+07:00", smmKg: 30 };
    for (const draft of [day0, DRAFT])
      expect((await u.post("/api/inbody", draft)).status).toBe(201);
    const { advice } = await view();
    expect(advice?.lines.find((l) => l.area === "trend")).toMatchObject({
      tone: "good",
      titleVi: "Hai lần đo InBody còn quá gần nhau",
    });
    expect(advice?.lines.some((l) => l.area === "water")).toBe(false);
  });

  it("fills in a scan saved from a history strip when its own sheet comes", async () => {
    const { u, view } = await setup();
    const strip = await u.post("/api/inbody/history", { entries: [APRIL] });
    expect(await strip.json()).toEqual({ added: 1 });
    // Only the strip's figures: the same three numbers saved again at that instant are the same
    // scan (typed too), other numbers are another scan typed at a taken minute.
    const thin = {
      ...APRIL,
      device: null,
      bodyFatKg: null,
      totalBodyWaterL: null,
      proteinKg: null,
      mineralKg: null,
      fatFreeKg: null,
      bmrKcal: null,
      visceralLevel: null,
      waistHip: null,
      score: null,
      smi: null,
      lean: null,
      fat: null,
    } satisfies InBodyDraft;
    const other = await u.post("/api/inbody", { ...thin, smmKg: 30 });
    expect(other.status).toBe(409);
    const typed = await u.post("/api/inbody", thin);
    expect(typed.status).toBe(201);
    expect(((await typed.json()) as { scan: object }).scan).toMatchObject({
      smmKg: 29.9,
      lean: null,
    });

    // April's own sheet, photographed later: every figure (adding up to its 57 kg), one scan.
    const sheet = {
      ...DRAFT,
      ...APRIL,
      bodyFatKg: 4.1,
      fatFreeKg: 52.9,
      totalBodyWaterL: 38.8,
      proteinKg: 10.6,
      mineralKg: 3.5,
    };
    const res = await u.post("/api/inbody", sheet);
    expect(res.status).toBe(201);
    const { scan } = (await res.json()) as { scan: InBodyView["scans"][number] };
    expect(scan).toEqual({
      ...sheet,
      id: expect.any(String),
      measuredAt: "2026-04-22T09:14:00.000Z",
    });

    // A full scan is never replaced: by the same sheet, a typed draft or the strip.
    expect((await u.post("/api/inbody", sheet)).status).toBe(409);
    expect((await u.post("/api/inbody", thin)).status).toBe(409);
    expect(await (await u.post("/api/inbody/history", { entries: [APRIL] })).json()).toEqual({
      added: 0,
    });
    expect((await view()).scans).toEqual([scan]);
  });

  it("refuses a bad draft, a date in the future and a bad history list", async () => {
    const { u } = await setup();
    const status = async (path: string, body: object) => (await u.post(path, body)).status;
    expect(await status("/api/inbody", { ...DRAFT, weightKg: 5 })).toBe(422);
    expect(await status("/api/inbody", { ...DRAFT, lean: { trunk: { kg: 1, pct: 1 } } })).toBe(422);
    // "Not after today": 05:00 tomorrow too, while a device on Korean time late tonight saves.
    for (const measuredAt of ["2026-11-06T08:00:00+07:00", "2026-11-05T05:00:00+07:00"]) {
      const future = await u.post("/api/inbody", { ...DRAFT, measuredAt });
      expect(await future.json()).toEqual({ error: "invalid", message: INBODY_MESSAGES.future });
    }
    expect(await status("/api/inbody", { ...DRAFT, measuredAt: "2026-11-05T01:30:00+07:00" })).toBe(
      201,
    );
    // A year before any InBody sheet: 1900, or 0026 that no client could read back.
    for (const measuredAt of ["1900-01-01T08:00:00+07:00", "0026-11-03T08:00:00+07:00"]) {
      const old = await u.post("/api/inbody", { ...DRAFT, measuredAt });
      expect(await old.json()).toEqual({
        error: "invalid",
        message: "Ngày đo phải từ năm 2000 trở đi",
      });
    }
    expect((await u.get("/api/inbody")).status).toBe(200);
    expect(await status("/api/inbody/history", { entries: [] })).toBe(422);
    expect(await status("/api/inbody/history", { entries: Array(21).fill(APRIL) })).toBe(422);
    expect(
      await status("/api/inbody/history", {
        entries: [{ ...APRIL, measuredAt: "2027-01-01T00:00:00+07:00" }],
      }),
    ).toBe(422);
    expect(await status("/api/inbody/history", { entries: [{ ...APRIL, pbf: 0 }] })).toBe(422);
  });

  it("quotes the protein target in force, and none at all under a kidney limit", async () => {
    const { u, view } = await setup();
    expect((await u.post("/api/inbody", DRAFT)).status).toBe(201);
    expect((await u.post("/api/inbody/history", { entries: [APRIL] })).status).toBe(201);
    const trend = async () =>
      (await view()).advice?.lines.find((l) => l.area === "trend")?.bodyVi ?? "";
    expect(await trend()).toContain("2 g đạm mỗi kg");
    await u.post("/api/screening", {
      answers: {
        age: 30,
        exercisesRegularly: true,
        knownDisease: false,
        symptoms: false,
        pregnantOrBreastfeeding: false,
        insulinOrSulfonylurea: false,
        kidneyDisease: true,
      },
      attestedClearance: false,
    });
    const kidney = await trend();
    expect(kidney).toContain("Forge không khuyên ăn thêm đạm");
    expect(kidney).not.toMatch(/g đạm mỗi kg|chưa đủ đạm|nhất là đạm/);
  });

  it("refuses figures that cannot be one body, and keeps a bare scan typed at a taken minute", async () => {
    const { u, view } = await setup();
    const refused = async (body: object) => {
      const res = await u.post("/api/inbody", body);
      expect(res.status).toBe(422);
      return (await res.json()) as { message: string; fields?: string[] };
    };
    // Muscle 69 of 70 kg at 20 % fat, fat 40 kg, 150 L of water: nothing adds up.
    const absurd = await refused({
      ...DRAFT,
      weightKg: 70,
      smmKg: 69,
      pbf: 20,
      bodyFatKg: 40,
      totalBodyWaterL: 150,
      proteinKg: 11,
      mineralKg: 4,
      fatFreeKg: 10,
    });
    expect(absurd.message).toBe(INBODY_MESSAGES.mismatch);
    expect(absurd.fields).toEqual(
      expect.arrayContaining(["smmKg", "bodyFatKg", "pbf", "totalBodyWaterL", "fatFreeKg"]),
    );
    // Muscle over the fat-free mass with only the three numbers; none at all; an SMI of 0.
    expect(
      (await refused({ ...DRAFT, weightKg: 70, smmKg: 31, pbf: 70, bodyFatKg: null })).fields,
    ).toEqual(["smmKg"]);
    await refused({ ...DRAFT, smmKg: 0 });
    await refused({ ...DRAFT, smi: 0 });
    expect(
      (await u.post("/api/inbody/history", { entries: [{ ...APRIL, smmKg: 57 }] })).status,
    ).toBe(422);
    expect((await view()).scans).toEqual([]);

    // Two bare sheets typed at the same minute: the second is another scan, never a silent swap.
    const bare = {
      ...DRAFT,
      measuredAt: "2026-11-04T08:00:00+07:00",
      ...Object.fromEntries(
        Object.keys(DRAFT)
          .filter((k) => !["measuredAt", "weightKg", "smmKg", "pbf"].includes(k))
          .map((k) => [k, null]),
      ),
      weightKg: 70,
      smmKg: 31,
      pbf: 20,
    };
    expect((await u.post("/api/inbody", bare)).status).toBe(201);
    const again = await u.post("/api/inbody", { ...bare, weightKg: 74 });
    expect(await again.json()).toEqual({ error: "duplicate", message: INBODY_MESSAGES.duplicate });
    expect((await view()).scans.map((x) => x.weightKg)).toEqual([70]);
  });

  it("gives no advice without a scan or without a profile", async () => {
    const { u, view } = await setup(null);
    expect(await view()).toEqual({ scans: [], advice: null });
    expect((await u.post("/api/inbody", DRAFT)).status).toBe(201);
    const { scans, advice } = await view();
    expect(scans).toHaveLength(1);
    expect(advice).toBeNull();
  });

  it("keeps each user's scans to them, and deletes only one's own", async () => {
    const { app, db, clock, u, view } = await setup();
    const other = await authed(app, db, clock, "Lan");
    const { scan } = (await (await u.post("/api/inbody", DRAFT)).json()) as {
      scan: { id: string };
    };
    expect((await view(other)).scans).toEqual([]);
    expect((await other.del(`/api/inbody/${scan.id}`, {})).status).toBe(404);
    expect((await u.del("/api/inbody/not-a-uuid", {})).status).toBe(404);
    expect((await view()).scans).toHaveLength(1);

    const gone = await u.del(`/api/inbody/${scan.id}`, {});
    expect(gone.status).toBe(204);
    expect((await view()).scans).toEqual([]);
    expect(await (await u.del(`/api/inbody/${scan.id}`, {})).json()).toEqual({
      error: "not_found",
      message: INBODY_MESSAGES.notFound,
    });
  });

  it("asks for a session on every route", async () => {
    const { app } = await setup();
    const id = "00000000-0000-4000-8000-000000000000";
    const calls: Array<[string, string]> = [
      ["GET", "/api/inbody"],
      ["POST", "/api/inbody"],
      ["POST", "/api/inbody/history"],
      ["POST", "/api/inbody/extract"],
      ["DELETE", `/api/inbody/${id}`],
    ];
    for (const [method, path] of calls) {
      const res = await app.request(path, {
        method,
        headers: { "content-type": "application/json" },
        ...(method === "POST" && { body: "{}" }),
      });
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });
});

describe("the InBody reading of a user limited by kidney disease", () => {
  const scan = (measuredAt: string, smmKg: number) => ({
    measuredAt,
    weightKg: 70,
    smmKg,
    pbf: 18,
  });
  const reading = async (kidneyDisease: boolean, goal: string) => {
    const env = await setupApp(NOW);
    const u = await authed(env.app, env.db, env.clock);
    const answers = {
      age: 30,
      exercisesRegularly: true,
      knownDisease: false,
      symptoms: false,
      pregnantOrBreastfeeding: false,
      insulinOrSulfonylurea: false,
      kidneyDisease,
    };
    expect((await u.post("/api/screening", { answers, attestedClearance: false })).status).toBe(
      200,
    );
    expect((await u.put("/api/profile", { ...OWNER, weightKg: 70, goal })).status).toBe(200);
    const entries = [scan("2026-09-01T07:00:00+07:00", 33), scan("2026-11-01T07:00:00+07:00", 31)];
    expect((await u.post("/api/inbody/history", { entries })).status).toBe(201);
    const view = (await (await u.get("/api/inbody")).json()) as InBodyView;
    return view.advice?.lines.find((l) => l.area === "trend")?.bodyVi;
  };

  it("takes the limit from the screening", { timeout: 60_000 }, async () => {
    expect(await reading(false, "gain")).toContain("2 g đạm mỗi kg");
    expect(await reading(false, "lose")).toContain("2 g đạm mỗi kg");
    for (const goal of ["gain", "lose", "recomp"]) {
      const body = await reading(true, goal);
      expect(body).toContain("Forge không khuyên ăn thêm đạm");
      expect(body).not.toContain("g đạm mỗi kg");
    }
  });
});

describe("the InBody muscle line against the meal log", () => {
  const FIRST = "2026-09-15";
  const at = (day: string, hhmm = "08:00") => new Date(`${day}T${hhmm}:00+07:00`);
  /** Muscle down and fat up from `older` to the owner's scan; meals of `proteinG` on `mealDays`. */
  const trend = async (older: string, mealDays: string[], proteinG: number) => {
    const env = await setupApp(at(mealDays[0] ?? "2026-11-03"));
    const u = await authed(env.app, env.db, env.clock);
    expect((await u.put("/api/profile", OWNER)).status).toBe(200);
    await u.get("/api/targets/today");
    for (const day of mealDays) {
      env.clock.now = at(day, "21:00");
      const op = {
        op: "food.log",
        id: crypto.randomUUID(),
        loggedAt: at(day, "19:00").toISOString(),
        day,
        foodId: null,
        name: "Cơm gà",
        size: null,
        quantity: 1,
        kcal: 2500,
        proteinG,
      };
      const res = await u.post("/api/sync", { ops: [op] });
      expect(((await res.json()) as { rejected: unknown[] }).rejected).toEqual([]);
    }
    env.clock.now = at("2026-11-03", "21:00");
    const entries = [{ ...APRIL, measuredAt: `${older}T07:00:00+07:00` }];
    expect((await u.post("/api/inbody/history", { entries })).status).toBe(201);
    expect((await u.post("/api/inbody", DRAFT)).status).toBe(201);
    const view = (await (await u.get("/api/inbody")).json()) as InBodyView;
    return view.advice?.lines.find((l) => l.area === "trend")?.bodyVi;
  };
  const daysFrom = (start: string, n: number) =>
    Array.from({ length: n }, (_, i) => addDays(start, i));

  it("drops the protein blame when the log shows enough", { timeout: 60_000 }, async () => {
    const body = await trend(FIRST, daysFrom(FIRST, 50), 115);
    expect(body).toContain("Nhật ký ăn cho thấy bạn ăn đủ đạm trong khoảng này.");
    expect(body).not.toContain("g đạm mỗi kg");
  });

  it("keeps it when the log shows too little", { timeout: 60_000 }, async () => {
    expect(await trend(FIRST, daysFrom(FIRST, 50), 40)).toContain(
      "nhiều khả năng do ăn chưa đủ đạm",
    );
  });

  it("says when the older scan predates the log", { timeout: 60_000 }, async () => {
    const body = await trend("2026-04-22", daysFrom("2026-08-12", 84), 115);
    expect(body).toContain("Nhật ký ăn của Forge bắt đầu từ 12/08, sau lần đo 22/04");
  });

  it("does not guess with no meals logged", { timeout: 60_000 }, async () => {
    const body = await trend(FIRST, [], 0);
    expect(body).toContain("Forge chưa có đủ nhật ký ăn của khoảng này");
    expect(body).not.toContain("Nhiều khả năng");
  });
});
