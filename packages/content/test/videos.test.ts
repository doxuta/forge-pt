import { describe, expect, it } from "vitest";
import { EXERCISES, exerciseById, imagesFor, videoFor } from "../src/index.ts";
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

  it("links the exact video when one is curated", () => {
    const { url, video } = videoFor("pec-deck");
    expect(video?.youtubeId).toBe("Dbly77Jgbo8");
    expect(url).toBe("https://www.youtube.com/watch?v=Dbly77Jgbo8");
  });

  it("falls back to an encoded search on the English name", () => {
    const { url, video } = videoFor("pec-deck", {});
    expect(video).toBeNull();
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

  it("returns nothing for exercises without an upstream id", () => {
    const without = EXERCISES.filter((e) => !e.upstreamId);
    expect(without.length).toBeGreaterThan(0);
    for (const e of without) expect(imagesFor(e.id), e.id).toEqual([]);
  });
});
