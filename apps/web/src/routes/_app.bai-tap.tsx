import {
  EXERCISES,
  exerciseById,
  GUIDE_FOOTER_VI,
  guideFor,
  imagesFor,
  MUSCLE_EN,
  MUSCLE_VI,
} from "@forge/content";
import { isLowerPlyo, type Muscle, normalizeVi } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "konsta/react";
import { type Dispatch, type SetStateAction, useId, useState } from "react";
import { ExerciseCover, ExerciseImages } from "../components/ExerciseImages.tsx";
import { ExerciseVideo } from "../components/ExerciseVideo.tsx";
import { ChevronRightIcon } from "../components/icons.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { Section, TextRows } from "../components/ui.tsx";
import { CHOICE } from "../lib/classes.ts";
import { exName, t } from "../lib/i18n.ts";
import { equipmentQueryOptions } from "../lib/onboarding.ts";

export const Route = createFileRoute("/_app/bai-tap")({
  // bai: one lift's page. nhom: the list opened on a muscle group's chip (the 3D body links here).
  validateSearch: (search: Record<string, unknown>): { bai?: string; nhom?: string } => ({
    ...(typeof search.bai === "string" ? { bai: search.bai } : {}),
    ...(typeof search.nhom === "string" ? { nhom: search.nhom } : {}),
  }),
  component: ExerciseLibrary,
});

type Chip = "plyometric" | "core" | Muscle;

/** Muscles some lift works first, in MUSCLE_VI's order: one chip each. */
const MUSCLE_CHIPS = (Object.keys(MUSCLE_VI) as Muscle[]).filter((m) =>
  EXERCISES.some((e) => e.primary.includes(m)),
);

const capital = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const muscles = (ms: readonly Muscle[]) => ms.map((m) => t(MUSCLE_VI[m])).join(", ");

const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * What a search reads for each lift, word by word: both names, the primary muscles in both
 * languages ("bụng" finds the abs lifts), and the block words, so "plyo" and "core" find theirs.
 */
const HAYSTACK = new Map(
  EXERCISES.map((e) => [
    e.id,
    wordsOf(
      [
        e.nameVi,
        e.nameEn,
        ...e.primary.flatMap((m) => [MUSCLE_VI[m], MUSCLE_EN[m]]),
        // "plyo" is a prefix of it, so it finds these too.
        e.pattern === "plyometric" ? "plyometrics" : "",
        isLowerPlyo(e) ? "bật nhảy" : "",
        e.pattern === "core" ? "core" : "",
      ].join(" "),
    ),
  ]),
);

/** A typed word starts a word of the lift, marks kept when typed: "gối" is not "ngồi", "goi" both. */
const found = (hay: readonly string[], w: string) => {
  const bare = normalizeVi(w) === w;
  return hay.some((h) => (bare ? normalizeVi(h) : h).startsWith(w));
};

const matchesChip = (chip: Chip) => (e: (typeof EXERCISES)[number]) =>
  chip === "plyometric" || chip === "core" ? e.pattern === chip : e.primary.includes(chip);

/** Kho bài tập (spec §4.9): every lift in the catalog, to read; adding one to a session is a swap. */
function ExerciseLibrary() {
  const { bai, nhom } = Route.useSearch();
  const ex = bai ? exerciseById(bai) : undefined;
  // Held here, not in the list: back from a lift finds the list as it was left. A group named in
  // the address (and known here) opens the list on its chip.
  const filter = useState<Filter>({
    text: "",
    chip: MUSCLE_CHIPS.find((m) => m === nhom) ?? null,
    mine: false,
  });
  return ex ? <ExerciseDetail ex={ex} /> : <ExerciseList filter={filter} />;
}

type Filter = { text: string; chip: Chip | null; mine: boolean };

function ExerciseList({
  filter: [{ text, chip, mine }, setFilter],
}: {
  filter: [Filter, Dispatch<SetStateAction<Filter>>];
}) {
  const set = (next: Partial<Filter>) => setFilter((f) => ({ ...f, ...next }));
  const inputId = useId();
  const chipsId = useId();
  // Offline the owned list is unknown, so the chip hides rather than filtering on nothing.
  const owned = useQuery(equipmentQueryOptions).data?.equipmentIds;
  // Bodyweight is never ticked: everyone has it, as the builder reads it (assemble.ts).
  const have = owned && new Set([...owned, "bodyweight"]);
  const words = wordsOf(text);
  const shown = EXERCISES.filter(
    (e) =>
      (chip === null || matchesChip(chip)(e)) &&
      (!mine || !have || e.equipment.every((q) => have.has(q))) &&
      words.every((w) => found(HAYSTACK.get(e.id) ?? [], w)),
  );
  const chips: Array<[Chip, string]> = [
    ["plyometric", t("Bật nhảy")],
    ["core", t("Core")],
    ...MUSCLE_CHIPS.map((m): [Chip, string] => [m, capital(t(MUSCLE_VI[m]))]),
  ];
  const pill = (pressed: boolean, label: string, onClick: () => void) => (
    <Button
      rounded
      tonal={!pressed}
      colors={pressed ? undefined : CHOICE}
      type="button"
      className="min-h-11 px-4 whitespace-nowrap"
      aria-pressed={pressed}
      onClick={onClick}
    >
      {label}
    </Button>
  );
  return (
    <TabPage title={t("Kho bài tập")} subtitle={t("Xem cách làm từng bài")} back>
      <div className="px-[var(--margin)] pt-2">
        <label htmlFor={inputId} className="sr-only">
          {t("Tìm bài tập")}
        </label>
        <input
          id={inputId}
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={60}
          placeholder={t("Tìm: plyo, core, bụng…")}
          value={text}
          onChange={(e) => set({ text: e.target.value })}
          className="min-h-11 w-full rounded-full bg-card px-4 t-body outline-none placeholder:text-text-2"
        />
      </div>
      <h2 id={chipsId} className="sr-only">
        {t("Lọc bài tập")}
      </h2>
      <ul
        aria-labelledby={chipsId}
        className="flex gap-2 overflow-x-auto px-[var(--margin)] pt-3 pb-1 [scrollbar-width:none]"
      >
        {have && <li>{pill(mine, t("Hợp dụng cụ của tôi"), () => set({ mine: !mine }))}</li>}
        {chips.map(([id, label]) => (
          <li key={id}>{pill(chip === id, label, () => set({ chip: chip === id ? null : id }))}</li>
        ))}
      </ul>
      <Section id="bai-tap-ket-qua" title={t("{n} bài", { n: shown.length })} list>
        {shown.length === 0 ? (
          <p className="mx-[var(--margin)] rounded-3xl bg-card p-4 t-sub text-text-2">
            {t("Không có bài nào khớp.")}
          </p>
        ) : (
          <ul aria-labelledby="bai-tap-ket-qua" className="rows">
            {shown.map((e) => (
              <li key={e.id}>
                <Link to="/bai-tap" search={{ bai: e.id }} className="row min-h-11">
                  {/* bg-card-2: a photo still loading is a quiet slot, not a hole in the row. */}
                  <ExerciseCover exerciseId={e.id} className="w-16 shrink-0 rounded-lg bg-card-2" />
                  <span className="min-w-0 flex-1">
                    <span className="block">{exName(e, e.id)}</span>
                    <span className="block t-sub text-text-2">{capital(muscles(e.primary))}</span>
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </TabPage>
  );
}

/** One lift, as its page in a session reads minus the sets: photos, video, cues and the guide. */
function ExerciseDetail({ ex }: { ex: (typeof EXERCISES)[number] }) {
  const { id } = ex;
  const guide = guideFor(id);
  const section = (sid: string, title: string, lines: string[], numbered = false) =>
    lines.length > 0 && (
      <Section id={sid} title={t(title)} list>
        <TextRows lines={lines} numbered={numbered} />
      </Section>
    );
  return (
    <TabPage title={exName(ex, id)} subtitle={capital(muscles(ex.primary))} back>
      {imagesFor(id).length > 0 && (
        <div className="mx-[var(--margin)] mt-2 overflow-hidden rounded-3xl bg-card">
          <ExerciseImages
            exerciseId={id}
            size="loop"
            className="[&_figcaption]:px-4 [&_figcaption]:pb-2"
          />
        </div>
      )}
      <div className="px-[calc(var(--margin)+16px)] pt-2">
        <ExerciseVideo exerciseId={id} />
      </div>
      {section("bai-tap-cach-lam", "Cách làm", ex.cuesVi, true)}
      {guide && (
        <>
          {section("bai-tap-chuan-bi", "Chuẩn bị", guide.setupVi)}
          {section("bai-tap-loi", "Lỗi hay gặp", guide.mistakesVi)}
          {section("bai-tap-tho", "Thở", [guide.breathingVi])}
          {section("bai-tap-an-toan", "An toàn", [guide.safetyVi])}
        </>
      )}
      <p className="px-[calc(var(--margin)+16px)] pt-6 t-foot text-text-2">{t(GUIDE_FOOTER_VI)}</p>
    </TabPage>
  );
}
