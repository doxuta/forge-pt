import { describe, expect, it } from "vitest";
import { EXERCISES, exerciseById, imagesFor, photoNoteFor, videoFor } from "../src/index.ts";
import videos from "../src/videos.json" with { type: "json" };

const IDS = new Set(EXERCISES.map((e) => e.id));
const COMMIT = "f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5";

describe("videos.json", () => {
  it("only keys exercises that exist in the catalog", () => {
    for (const id of Object.keys(videos)) expect(IDS.has(id), id).toBe(true);
  });

  it("holds well-formed YouTube ids", () => {
    for (const [id, v] of Object.entries(videos)) {
      expect(v.youtubeId, id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(v.title, id).toBeTruthy();
      expect(v.channel, id).toBeTruthy();
      expect(["vi", "en", "other"]).toContain(v.lang);
    }
  });
});

describe("videoFor", () => {
  it("returns a YouTube url for every catalog exercise", () => {
    for (const e of EXERCISES) {
      expect(videoFor(e.id).url, e.id).toMatch(/^https:\/\/www\.youtube\.com\//);
    }
  });

  it("links the exact video when one is curated, with a privacy-enhanced embed", () => {
    const { url, video, embedUrl } = videoFor("pec-deck");
    expect(video?.youtubeId).toBe("Dbly77Jgbo8");
    expect(url).toBe("https://www.youtube.com/watch?v=Dbly77Jgbo8");
    expect(embedUrl).toBe("https://www.youtube-nocookie.com/embed/Dbly77Jgbo8?playsinline=1");
  });

  it("uses the reviewed replacements for the five flagged videos", () => {
    expect(
      Object.fromEntries(
        [
          "kettlebell-goblet-squat",
          "bodyweight-walking-lunge",
          "ez-bar-skull-crusher",
          "smith-machine-split-squat",
          "close-grip-lat-pulldown",
        ].map((id) => [id, videoFor(id).video?.youtubeId]),
      ),
    ).toEqual({
      "kettlebell-goblet-squat": "MWHIs0zxkCU",
      "bodyweight-walking-lunge": "YYWhkctnP2o",
      "ez-bar-skull-crusher": "eluOhtYkm-0",
      "smith-machine-split-squat": "xGTQxrcCuEo",
      "close-grip-lat-pulldown": "jk7IL_yYucg",
    });
  });

  it("falls back to an encoded search on the English name", () => {
    const { url, video, embedUrl } = videoFor("pec-deck", {});
    expect(video).toBeNull();
    expect(embedUrl).toBeNull();
    expect(url).toBe(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exerciseById("pec-deck")?.nameEn} form`)}`,
    );
  });

  it("throws on an exercise id outside the catalog", () => {
    expect(() => videoFor("no-such-exercise")).toThrow();
  });
});

describe("imagesFor", () => {
  it("returns two commit-pinned jsDelivr urls for every exercise with an upstream id", () => {
    const withImages = EXERCISES.filter((e) => e.upstreamId);
    expect(withImages.length).toBeGreaterThan(0);
    for (const e of withImages) {
      const base = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${COMMIT}/exercises/${e.upstreamId}`;
      expect(imagesFor(e.id), e.id).toEqual([`${base}/0.jpg`, `${base}/1.jpg`]);
    }
  });

  it("borrows a near photo for some exercises without their own, captioned when it is a variant", () => {
    const base = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${COMMIT}/exercises`;
    // Same exercise, another upstream name: no caption.
    expect(imagesFor("cable-curl")).toEqual([
      `${base}/Standing_Biceps_Cable_Curl/0.jpg`,
      `${base}/Standing_Biceps_Cable_Curl/1.jpg`,
    ]);
    expect(photoNoteFor("cable-curl")).toBeNull();
    // A close variant: captioned.
    expect(imagesFor("dumbbell-romanian-deadlift")[0]).toBe(
      `${base}/Stiff-Legged_Dumbbell_Deadlift/0.jpg`,
    );
    expect(photoNoteFor("dumbbell-romanian-deadlift")).toBe("ảnh biến thể gần giống");
    expect(photoNoteFor("barbell-bench-press")).toBeNull();
  });

  it("returns nothing for exercises without an upstream id or a near photo", () => {
    const without = EXERCISES.filter((e) => !e.upstreamId && imagesFor(e.id).length === 0);
    expect(without.map((e) => e.id).sort()).toEqual([
      "bird-dog",
      "bodyweight-lateral-raise",
      "bodyweight-rear-delt-fly",
      "cable-lateral-raise",
      "cone-hops",
      "dumbbell-hip-thrust",
      "hanging-knee-raise",
      "hollow-hold",
      "kettlebell-romanian-deadlift",
      "lean-away-cable-lateral-raise",
      "line-hops",
      "med-ball-rotational-throw",
      "pike-push-up",
      "plank-shoulder-tap",
      "pogo-hops",
      "power-skip",
      "single-leg-calf-raise",
      "single-leg-dumbbell-calf-raise",
      "sliding-leg-curl",
      "snap-down",
      "sphinx-push-up",
      "towel-biceps-curl",
      "towel-row",
    ]);
  });
});
