import { EQUIPMENT } from "@forge/content";
import { bmi, bodyPlausibility } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Actions, ActionsButton, ActionsGroup, ActionsLabel, Block, List } from "konsta/react";
import { type ComponentType, type FormEvent, useEffect, useState } from "react";
import { plansQueryOptions } from "../components/IfThenCard.tsx";
import {
  BookIcon,
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  DumbbellIcon,
  FirstAidIcon,
  ShoeIcon,
  SignpostIcon,
  TargetIcon,
  TimerIcon,
  UserIcon,
} from "../components/icons.tsx";
import { Choice } from "../components/onboarding/Choice.tsx";
import { GoalStep } from "../components/onboarding/GoalStep.tsx";
import { GymStep } from "../components/onboarding/GymStep.tsx";
import { ScheduleStep } from "../components/onboarding/ScheduleStep.tsx";
import { AssistantNotes } from "../components/settings/AssistantNotes.tsx";
import { FoodLogMode } from "../components/settings/FoodLogMode.tsx";
import { HealthForm } from "../components/settings/HealthForm.tsx";
import {
  HEALTH_LINK_TITLE,
  HealthLink,
  ingestTokenQueryOptions,
} from "../components/settings/HealthLink.tsx";
import { IfThenForm } from "../components/settings/IfThenForm.tsx";
import { MeasureRow } from "../components/settings/MeasureRow.tsx";
import {
  BIRTH_YEAR_ID,
  type BodyText,
  bodyText,
  HEIGHT_ID,
  ProfileFields,
  readBody,
  typedNumber,
  WEIGHT_ID,
} from "../components/settings/ProfileFields.tsx";
import { ReminderSettings } from "../components/settings/ReminderSettings.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { targetsQueryOptions } from "../components/TargetCard.tsx";
import { GlassButton, IconTile, Section, type TileColour } from "../components/ui.tsx";
import { deadLetterCount, stalledCount } from "../data/outbox.ts";
import { failureText, postJson, putJson } from "../lib/api.ts";
import { logout } from "../lib/auth.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { type Lang, lang, locale, setLang, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import {
  equipmentQueryOptions,
  type GoalValue,
  type GymValue,
  IMPOSSIBLE_BODY,
  type Profile,
  profileQueryOptions,
  type ScheduleValue,
  UNUSUAL_BODY,
} from "../lib/onboarding.ts";

export const Route = createFileRoute("/_app/cai-dat")({ component: Settings });

type Icon = ComponentType<{ className?: string }>;

// Each row of Cài đặt opens its own page at /cai-dat#…, as in iOS Settings: one short form and
// its own Lưu. Hôm nay's "Nếu… thì…" links straight to #ke-hoach. Titles are t() keys.
const PAGES = {
  "ho-so": { title: "Hồ sơ", Icon: UserIcon, tile: "gray" },
  "muc-tieu": { title: "Mục tiêu", Icon: TargetIcon, tile: "green" },
  "lich-tap": { title: "Lịch tập", Icon: CalendarIcon, tile: "blue" },
  "phong-tap": { title: "Phòng tập", Icon: DumbbellIcon, tile: "indigo" },
  "ke-hoach": { title: "Kế hoạch “nếu… thì…”", Icon: SignpostIcon, tile: "teal" },
  "suc-khoe": { title: "Sức khỏe", Icon: FirstAidIcon, tile: "red" },
  iphone: { title: HEALTH_LINK_TITLE, Icon: ShoeIcon, tile: "green" },
} as const satisfies Record<string, { title: string; Icon: Icon; tile: TileColour }>;
type PageId = keyof typeof PAGES;
export type FormPart = Exclude<PageId, "ke-hoach" | "suc-khoe" | "iphone">;

/** How often Hôm nay and Tiến độ ask for the tape measurements; labels are t() keys. */
const CADENCE_OPTIONS = [
  [7, "Mỗi tuần"],
  [3, "Mỗi 3 ngày"],
] as const;

const GOAL_SHORT: Record<Profile["goal"], string> = {
  gain: "Tăng cân",
  lose: "Giảm cân",
  recomp: "Thể trạng đẹp",
};

/** One iOS Settings row: a coloured icon tile, the name, its current value and a chevron. */
function Row({
  title,
  value,
  Icon,
  tile,
  ...link
}: {
  title: string;
  value?: string;
  Icon: Icon;
  tile: TileColour;
} & (
  | { to: "/thu-vien" | "/bai-tap" | "/thu-nghiem"; hash?: undefined }
  | { to: "/cai-dat"; hash: string }
)) {
  return (
    <li>
      {/* The hairline starts after the tile, as in iOS. */}
      <Link
        {...link}
        aria-label={value ? `${title}, ${value}` : undefined}
        className="flex items-center gap-3 ps-4 active:bg-fill-4"
      >
        <IconTile Icon={Icon} tile={tile} />
        <span className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2.5 pe-4 t-body [li+li_&]:border-t [li+li_&]:border-separator">
          <span className="min-w-0 flex-1">{title}</span>
          {value && <span className="shrink-0 text-text-2">{value}</span>}
          <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
        </span>
      </Link>
    </li>
  );
}

/** The top of Cài đặt: a row per page, reminders, other screens and the account. */
function Settings() {
  const hash = useLocation({ select: (l) => l.hash });
  const page = Object.hasOwn(PAGES, hash) ? (hash as PageId) : null;
  if (page === "ke-hoach") return <IfThenForm titled={false} />;
  if (page === "suc-khoe") return <HealthForm />;
  if (page === "iphone") return <HealthLink />;
  if (page) return <FormPage part={page} />;
  return (
    <TabPage title={t("Cài đặt")} back>
      <UnsyncedNotice />
      <MainRows />
      <ReminderSettings />
      <FoodLogMode />
      <AssistantNotes />
      <OtherScreens />
      <LanguageSection />
      <AccountSection />
    </TabPage>
  );
}

function MainRows() {
  const profile = useQuery(profileQueryOptions).data?.profile;
  const equipmentIds = useQuery(equipmentQueryOptions).data?.equipmentIds;
  const plans = useQuery(plansQueryOptions).data;
  const ingest = useQuery(ingestTokenQueryOptions).data;
  const link = ingest === undefined ? undefined : ingest.token !== null;
  const values: Record<PageId, string | undefined> = {
    "ho-so": profile
      ? `${t(profile.sex === "female" ? "Nữ" : "Nam")} · ${numberVi(profile.heightCm)} cm`
      : undefined,
    "muc-tieu": profile ? t(GOAL_SHORT[profile.goal]) : undefined,
    "lich-tap": profile
      ? t("{n} buổi · {min} phút", {
          n: profile.daysPerWeek,
          min: profile.minutesPerSession,
        })
      : undefined,
    "phong-tap": equipmentIds
      ? t("{n}/{total} dụng cụ", { n: equipmentIds.length, total: EQUIPMENT.length })
      : undefined,
    "ke-hoach": plans ? t(plans.action || plans.coping ? "Đã đặt" : "Chưa đặt") : undefined,
    "suc-khoe": undefined,
    iphone: link === undefined ? undefined : t(link ? "Đã nối" : "Chưa nối"),
  };
  return (
    <section aria-label={t("Cài đặt chính")}>
      <List strong inset>
        {(Object.keys(PAGES) as PageId[]).map((id) => (
          <Row
            key={id}
            to="/cai-dat"
            hash={id}
            value={values[id]}
            {...PAGES[id]}
            title={t(PAGES[id].title)}
          />
        ))}
      </List>
    </section>
  );
}

/** One of Hồ sơ, Mục tiêu, Lịch tập and Phòng tập, on a page of its own with its own Lưu. */
function FormPage({ part }: { part: FormPart }) {
  const profile = useQuery(profileQueryOptions);
  const equipment = useQuery(equipmentQueryOptions);
  const saved = profile.data?.profile;
  const equipmentIds = equipment.data?.equipmentIds;
  // Hồ sơ shows the weight now: the last weigh-in that counts once there is one, the start weight
  // before. A left-out typo counts nowhere else, so it is not "the weight now" here either.
  // Mục tiêu says a cut is held under BMI 20 from the server's own BMI (the weight its targets use).
  const needsTargets = part === "ho-so" || part === "muc-tieu";
  const targets = useQuery({ ...targetsQueryOptions, enabled: needsTargets && saved != null });
  const waiting = needsTargets && targets.isLoading;
  const last = targets.data?.lastWeighIn;
  const lastKg =
    last?.status === "excluded"
      ? (targets.data?.recentWeighIns?.at(-1)?.kg ?? targets.data?.trendKg ?? null)
      : (last?.kg ?? null);
  if (saved && equipmentIds && !waiting)
    return (
      <SettingsForm
        part={part}
        profile={saved}
        equipmentIds={equipmentIds}
        lastKg={lastKg}
        bmiNow={targets.data?.bmi ?? null}
      />
    );
  return (
    <TabPage title={t(PAGES[part].title)} back>
      <UnsyncedNotice />
      {profile.isError || equipment.isError ? (
        <Block>{t("Không tải được cài đặt. Cần có mạng mới đổi được.")}</Block>
      ) : (
        <Block role="status">{t("Đang tải…")}</Block>
      )}
    </TabPage>
  );
}

/**
 * Ngôn ngữ / Language: Vietnamese or English on this device. Each name is written in its own
 * language, so whoever reads either finds theirs; a pick reloads the app into it.
 */
function LanguageSection() {
  const now = lang();
  const pick = (next: Lang) => () => {
    if (next !== now) setLang(next);
  };
  return (
    <Section id="ngon-ngu-title" title="Ngôn ngữ · Language" list>
      {/* .rows, not a Konsta List: it draws the hairline between the two rows, as every other
          list on this screen has one. */}
      <div className="rows">
        {(
          [
            ["vi", "Tiếng Việt"],
            ["en", "English"],
          ] as const
        ).map(([id, name]) => (
          <div key={id}>
            <button type="button" aria-pressed={now === id} className="row" onClick={pick(id)}>
              <span className="min-w-0 flex-1">{name}</span>
              {now === id && <CheckIcon className="size-5 shrink-0 text-ink" />}
            </button>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Screens with no tab of their own. */
function OtherScreens() {
  return (
    <Section id="khac-title" title={t("Khác")} list>
      <List strong inset className="my-0!">
        <Row to="/thu-vien" title={t("Thư viện kiến thức")} Icon={BookIcon} tile="gray" />
        <Row to="/bai-tap" title={t("Kho bài tập")} Icon={DumbbellIcon} tile="gray" />
        <Row to="/thu-nghiem" title={t("Đồng hồ nghỉ")} Icon={TimerIcon} tile="gray" />
      </List>
    </Section>
  );
}

/** Đăng xuất, shown whatever else on this screen failed to load. */
function AccountSection() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  async function onLogout() {
    setAsking(false);
    setBusy(true);
    await logout();
    queryClient.clear();
    await navigate({ to: "/dang-nhap" });
  }

  return (
    <Section
      id="tai-khoan-title"
      title={t("Tài khoản")}
      list
      footer={user.displayName && t("Đang đăng nhập: {name}", { name: user.displayName })}
    >
      <div className="rows">
        <div>
          <button
            type="button"
            className="row justify-center text-destructive disabled:text-text-3"
            onClick={() => setAsking(true)}
            disabled={busy}
          >
            {t("Đăng xuất")}
          </button>
        </div>
      </div>
      {asking && (
        // Asked first: a stray tap must not drop a passkey-only account to the login screen.
        <Actions
          opened
          onBackdropClick={() => setAsking(false)}
          role="dialog"
          aria-modal="true"
          aria-label={t("Đăng xuất")}
        >
          <ActionsGroup>
            <ActionsLabel>{t("Đăng xuất khỏi Forge trên máy này?")}</ActionsLabel>
            <ActionsButton colors={{ textIos: "text-destructive" }} onClick={onLogout}>
              {t("Đăng xuất")}
            </ActionsButton>
          </ActionsGroup>
          <ActionsGroup>
            <ActionsButton bold onClick={() => setAsking(false)}>
              {t("Huỷ")}
            </ActionsButton>
          </ActionsGroup>
        </Actions>
      )}
    </Section>
  );
}

/** Ops the server refused stay on this device; say how many, so a lost set is never silent. */
function UnsyncedNotice() {
  const [count, setCount] = useState(0);
  const [stalled, setStalled] = useState(0);
  useEffect(() => {
    let live = true;
    deadLetterCount().then(
      (n) => live && setCount(n),
      () => {},
    );
    stalledCount().then(
      (n) => live && setStalled(n),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  if (count === 0 && stalled === 0) return null;
  return (
    <Block>
      {count > 0 && (
        <p role="alert">
          {t("{n} thao tác không đồng bộ được với máy chủ. Dữ liệu vẫn được giữ trên máy này.", {
            n: count,
          })}
        </p>
      )}
      {stalled > 0 && (
        <p role="alert">
          {t(
            "{n} thao tác chưa gửi được lên máy chủ. Forge vẫn tự thử lại, dữ liệu vẫn ở trên máy này.",
            {
              n: stalled,
            },
          )}
        </p>
      )}
    </Block>
  );
}

type Status = "idle" | "busy" | "saved" | { error: string };

function SettingsForm({
  part,
  profile,
  equipmentIds,
  lastKg,
  bmiNow,
}: {
  part: FormPart;
  profile: Profile;
  equipmentIds: string[];
  /** The last weigh-in that counts, which Hồ sơ's weight field shows and restarts from when changed. */
  lastKg: number | null;
  /** The server's BMI (its targets' weight: never an excluded typo); null before it loads. */
  bmiNow: number | null;
}) {
  const queryClient = useQueryClient();
  const [hidden] = useHiddenNumbers();
  const currentKg = lastKg ?? profile.weightKg;
  // Under Ẩn số the weight is not put in the field: left blank, it stays as it is.
  const [body, setBody] = useState<BodyText>(() => ({
    ...bodyText(profile),
    weight: hidden ? "" : typedNumber(currentKg),
  }));
  const [goal, setGoal] = useState<GoalValue>({
    goal: profile.goal,
    ratePctPerWeek: profile.ratePctPerWeek,
  });
  const [schedule, setSchedule] = useState<ScheduleValue>({
    daysPerWeek: profile.daysPerWeek,
    minutesPerSession: profile.minutesPerSession,
    preferredTime: profile.preferredTime,
  });
  const [cadence, setCadence] = useState<3 | 7>(profile.measureCadenceDays ?? 7);
  const [gym, setGym] = useState<GymValue>({ equipmentIds, gymHasAc: profile.gymHasAc ?? false });
  const [status, setStatus] = useState<Status>("idle");
  // Edits not saved yet: the back button asks before dropping them.
  const [dirty, setDirty] = useState(false);
  const [refused, setRefused] = useState(false);
  const weightKept = hidden && body.weight.trim() === "";
  const { body: parsed, bad } = readBody(
    weightKept ? { ...body, weight: typedNumber(currentKg) } : body,
  );
  // The pair the user was last asked about: a second Lưu on the same numbers means they are right.
  const [askedPair, setAskedPair] = useState<string | null>(null);

  /** Every edit makes "Đã lưu." stale. */
  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setDirty(true);
      setStatus("idle");
    };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    // PUT /api/profile replaces the whole row; the server strips userId/updatedAt. Each page sends
    // its own fields only, over the profile as it is now: another device's change to the rest
    // stands. Waist and neck stay as they were: they follow the waist log. The start weight is
    // Hồ sơ's; the weigh-ins are never touched.
    // One weight, as the user sees it. Before any weigh-in it is the profile's start weight (the
    // server restarts the target from it). After, the start weight stays history and a new number
    // becomes today's weigh-in that the average, BMI and target restart from.
    // ponytail: an open page's own fields win over another device's change to them; ceiling: two
    // devices on one person. Upgrade path: an updatedAt check that answers 409 on the PUT.
    const own =
      part === "ho-so"
        ? parsed && {
            ...parsed,
            ...(lastKg !== null ? { weightKg: profile.weightKg } : {}),
            measureCadenceDays: cadence,
          }
        : part === "muc-tieu"
          ? goal
          : part === "lich-tap"
            ? schedule
            : { gymHasAc: gym.gymHasAc };
    if (!own) {
      setRefused(true);
      // `bad` holds the Vietnamese labels (keys); each is shown in the reader's language.
      const fields = new Intl.ListFormat(locale(), { type: "conjunction" }).format(
        bad.map((label) => t(label).toLocaleLowerCase(locale())),
      );
      setStatus({ error: t("Chưa lưu. Xem lại {fields} ở Hồ sơ.", { fields }) });
      // Lưu sits far below Hồ sơ: take the user to the first field in the way.
      const field = (
        [
          ["Năm sinh", BIRTH_YEAR_ID],
          ["Chiều cao", HEIGHT_ID],
          ["Cân nặng hiện tại", WEIGHT_ID],
        ] as const
      ).find(([label]) => bad.includes(label));
      if (field) document.getElementById(field[1])?.focus();
      return;
    }
    if (part === "ho-so" && parsed) {
      const pair = `${parsed.heightCm}/${parsed.weightKg}`;
      const fit = bodyPlausibility(parsed.weightKg, parsed.heightCm);
      if (fit === "impossible" || (fit === "unusual" && askedPair !== pair)) {
        setAskedPair(pair);
        setStatus({ error: t(fit === "impossible" ? IMPOSSIBLE_BODY : UNUSUAL_BODY) });
        return;
      }
    }
    setStatus("busy");
    try {
      const restartKg =
        part === "ho-so" && parsed && lastKg !== null && parsed.weightKg !== lastKg
          ? parsed.weightKg
          : null;
      const saved = await putJson<{ profile: Profile }>("/api/profile", { ...profile, ...own });
      if (restartKg !== null) await postJson("/api/weigh-ins", { kg: restartKg, restart: true });
      const savedGym =
        part === "phong-tap"
          ? await putJson<{ equipmentIds: string[] }>("/api/equipment", {
              equipmentIds: gym.equipmentIds,
            })
          : { equipmentIds };
      queryClient.setQueryData(profileQueryOptions.queryKey, saved);
      queryClient.setQueryData(equipmentQueryOptions.queryKey, savedGym);
      // Minutes, equipment and template (the server switches it with the days) shape the next session.
      void queryClient.invalidateQueries({ queryKey: ["sessions", "next"] });
      // A new goal, rate or body (the server restarts a formula-only target) changes the target
      // and the projection.
      void queryClient.invalidateQueries({ queryKey: ["targets"] });
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
      setDirty(false);
      setStatus("saved");
    } catch (err) {
      setStatus({ error: failureText(err, t("Không lưu được.")) });
    }
  }

  const noEquipment = part === "phong-tap" && gym.equipmentIds.length === 0;
  return (
    <TabPage
      title={t(PAGES[part].title)}
      back
      unsaved={dirty}
      save={
        <GlassButton
          prominent
          type="submit"
          form="settings-form"
          aria-label={t("Lưu")}
          disabled={status === "busy" || noEquipment}
        >
          <CheckIcon />
        </GlassButton>
      }
    >
      <UnsyncedNotice />
      <form id="settings-form" onSubmit={onSubmit}>
        {/* Right under the title, by the ✓ that was just tapped: at the foot of a long form a
            "Đã lưu." or a refusal was never seen. */}
        <div className="px-[var(--margin)] pt-1">
          <p role="status" className="t-foot text-text-2 empty:hidden">
            {status === "saved" && t("Đã lưu.")}
            {typeof status === "object" && status.error}
            {status !== "saved" && noEquipment && t("Chọn ít nhất một dụng cụ để lưu.")}
          </p>
        </div>
        {/* The page title names the part; the region keeps that name for screen readers. */}
        <section aria-label={t(PAGES[part].title)}>
          {part === "ho-so" && (
            <>
              <ProfileFields
                value={body}
                onChange={edit(setBody)}
                flagEmpty={refused}
                weightOptional={hidden}
              />
              <MeasureRow />
              <Choice
                legend={t("Bao lâu đo một lần")}
                name="measure-cadence"
                options={CADENCE_OPTIONS.map(([v, label]) => [v, t(label)] as const)}
                value={cadence}
                onChange={edit(setCadence)}
              />
            </>
          )}
          {part === "muc-tieu" && (
            // The page title already says "Mục tiêu": the goal group's own legend is for screen readers.
            <div className="pt-2 [&>fieldset:first-child>legend]:sr-only">
              <GoalStep
                value={goal}
                onChange={edit(setGoal)}
                bmi={bmiNow ?? bmi(profile.weightKg, profile.heightCm)}
                level={profile.level}
              />
            </div>
          )}
          {part === "lich-tap" && (
            <ScheduleStep
              value={schedule}
              onChange={edit(setSchedule)}
              // The save answers only "Đã lưu.", while new days change every session of the week.
              daysNote={t(
                "Đổi số buổi là chuyển sang giáo án khác, nên các buổi trong tuần cũng đổi theo.",
              )}
            />
          )}
          {part === "phong-tap" && <GymStep value={gym} onChange={edit(setGym)} />}
        </section>
      </form>
      {/* Outside the form (the sheet has its own) and outside any Konsta Block. */}
    </TabPage>
  );
}
