import { EQUIPMENT } from "@forge/content";
import type { WeighIn } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Actions, ActionsButton, ActionsGroup, ActionsLabel, Block, List } from "konsta/react";
import { type ComponentType, type FormEvent, useEffect, useState } from "react";
import { plansQueryOptions } from "../components/IfThenCard.tsx";
import {
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  DumbbellIcon,
  SignpostIcon,
  TargetIcon,
  TimerIcon,
  UserIcon,
} from "../components/icons.tsx";
import { Choice } from "../components/onboarding/Choice.tsx";
import { GoalStep } from "../components/onboarding/GoalStep.tsx";
import { GymStep } from "../components/onboarding/GymStep.tsx";
import { ScheduleStep } from "../components/onboarding/ScheduleStep.tsx";
import { IfThenForm } from "../components/settings/IfThenForm.tsx";
import { MeasureRow } from "../components/settings/MeasureRow.tsx";
import {
  BIRTH_YEAR_ID,
  type BodyText,
  bodyText,
  HEIGHT_ID,
  ProfileFields,
  readBody,
  WEIGHT_ID,
  WeightRow,
} from "../components/settings/ProfileFields.tsx";
import { ReminderSettings } from "../components/settings/ReminderSettings.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { targetsQueryOptions } from "../components/TargetCard.tsx";
import { GlassButton, IconTile, Section, type TileColour } from "../components/ui.tsx";
import { WeighInSheet } from "../components/WeighInSheet.tsx";
import { deadLetterCount } from "../data/outbox.ts";
import { failureText, postJson, putJson } from "../lib/api.ts";
import { logout } from "../lib/auth.ts";
import { numberVi } from "../lib/numbers.ts";
import {
  equipmentQueryOptions,
  type GoalValue,
  type GymValue,
  type Profile,
  profileQueryOptions,
  type ScheduleValue,
} from "../lib/onboarding.ts";

export const Route = createFileRoute("/_app/cai-dat")({ component: Settings });

type Icon = ComponentType<{ className?: string }>;

// Each row of Cài đặt opens its own page at /cai-dat#…, as in iOS Settings: one short form and
// its own Lưu. Hôm nay's "Nếu… thì…" links straight to #ke-hoach.
const PAGES = {
  "ho-so": { title: "Hồ sơ", Icon: UserIcon, tile: "gray" },
  "muc-tieu": { title: "Mục tiêu", Icon: TargetIcon, tile: "green" },
  "lich-tap": { title: "Lịch tập", Icon: CalendarIcon, tile: "blue" },
  "phong-tap": { title: "Phòng tập", Icon: DumbbellIcon, tile: "indigo" },
  "ke-hoach": { title: "Kế hoạch “nếu… thì…”", Icon: SignpostIcon, tile: "teal" },
} as const satisfies Record<string, { title: string; Icon: Icon; tile: TileColour }>;
type PageId = keyof typeof PAGES;
export type FormPart = Exclude<PageId, "ke-hoach">;

/** How often Hôm nay and Tiến độ ask for the tape measurements. */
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
} & ({ to: "/thu-vien" | "/thu-nghiem"; hash?: undefined } | { to: "/cai-dat"; hash: string })) {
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
  if (page) return <FormPage part={page} />;
  return (
    <TabPage title="Cài đặt" back>
      <UnsyncedNotice />
      <MainRows />
      <ReminderSettings />
      <OtherScreens />
      <AccountSection />
    </TabPage>
  );
}

function MainRows() {
  const profile = useQuery(profileQueryOptions).data?.profile;
  const equipmentIds = useQuery(equipmentQueryOptions).data?.equipmentIds;
  const plans = useQuery(plansQueryOptions).data;
  const values: Record<PageId, string | undefined> = {
    "ho-so": profile
      ? `${profile.sex === "female" ? "Nữ" : "Nam"} · ${numberVi(profile.heightCm)} cm`
      : undefined,
    "muc-tieu": profile ? GOAL_SHORT[profile.goal] : undefined,
    "lich-tap": profile
      ? `${profile.daysPerWeek} buổi · ${profile.minutesPerSession} phút`
      : undefined,
    "phong-tap": equipmentIds ? `${equipmentIds.length}/${EQUIPMENT.length} dụng cụ` : undefined,
    "ke-hoach": plans ? (plans.action || plans.coping ? "Đã đặt" : "Chưa đặt") : undefined,
  };
  return (
    <section aria-label="Cài đặt chính">
      <List strong inset>
        {(Object.keys(PAGES) as PageId[]).map((id) => (
          <Row key={id} to="/cai-dat" hash={id} value={values[id]} {...PAGES[id]} />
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
  // Hồ sơ's weight; asked only once a profile exists, as on Hôm nay.
  const targets = useQuery({ ...targetsQueryOptions, enabled: part === "ho-so" && saved != null });
  if (saved && equipmentIds)
    return (
      <SettingsForm
        part={part}
        profile={saved}
        equipmentIds={equipmentIds}
        weight={{
          loading: targets.isLoading,
          today: targets.data?.day ?? null,
          // A cached copy without these fields reads as "nothing yet", never "undefined kg".
          lastWeighIn: targets.data?.lastWeighIn ?? null,
          trendKg: targets.data?.trendKg ?? null,
          weighIn: targets.data?.weighIn ?? null,
        }}
      />
    );
  return (
    <TabPage title={PAGES[part].title} back>
      <UnsyncedNotice />
      {profile.isError || equipment.isError ? (
        <Block>Không tải được cài đặt. Cần mạng để đổi cài đặt.</Block>
      ) : (
        <Block role="status">Đang tải…</Block>
      )}
    </TabPage>
  );
}

/** Screens with no tab of their own. */
function OtherScreens() {
  return (
    <Section id="khac-title" title="Khác" list>
      <List strong inset className="my-0!">
        <Row to="/thu-nghiem" title="Đồng hồ nghỉ" Icon={TimerIcon} tile="gray" />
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
      title="Tài khoản"
      list
      footer={user.displayName && `Đang đăng nhập: ${user.displayName}`}
    >
      <div className="rows">
        <div>
          <button
            type="button"
            className="row justify-center text-destructive disabled:text-text-3"
            onClick={() => setAsking(true)}
            disabled={busy}
          >
            Đăng xuất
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
          aria-label="Đăng xuất"
        >
          <ActionsGroup>
            <ActionsLabel>Đăng xuất khỏi Forge trên máy này?</ActionsLabel>
            <ActionsButton colors={{ textIos: "text-destructive" }} onClick={onLogout}>
              Đăng xuất
            </ActionsButton>
          </ActionsGroup>
          <ActionsGroup>
            <ActionsButton bold onClick={() => setAsking(false)}>
              Huỷ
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
  useEffect(() => {
    let live = true;
    deadLetterCount().then(
      (n) => live && setCount(n),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  if (count === 0) return null;
  return (
    <Block>
      <p role="alert">{`${count} thao tác không đồng bộ được với máy chủ. Dữ liệu vẫn được giữ trên máy này.`}</p>
    </Block>
  );
}

type Status = "idle" | "busy" | "saved" | { error: string };
type Weight = {
  loading: boolean;
  today: string | null;
  lastWeighIn: WeighIn | null;
  trendKg: number | null;
  weighIn: WeighIn | null;
};

function SettingsForm({
  part,
  profile,
  equipmentIds,
  weight,
}: {
  part: FormPart;
  profile: Profile;
  equipmentIds: string[];
  weight: Weight;
}) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState<BodyText>(() => bodyText(profile));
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
  const [refused, setRefused] = useState(false);
  const [weighOpen, setWeighOpen] = useState(false);
  const { body: parsed, bad } = readBody(body);

  /** Every edit makes "Đã lưu." stale. */
  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setStatus("idle");
    };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!parsed) {
      setRefused(true);
      setStatus({ error: `Chưa lưu. Kiểm tra lại ${bad.join(" và ")} ở mục Hồ sơ.` });
      // Lưu sits far below Hồ sơ: take the user to the first field in the way.
      const field = (
        [
          ["Năm sinh", BIRTH_YEAR_ID],
          ["Chiều cao", HEIGHT_ID],
          ["Cân nặng lúc bắt đầu", WEIGHT_ID],
        ] as const
      ).find(([label]) => bad.includes(label));
      if (field) document.getElementById(field[1])?.focus();
      return;
    }
    setStatus("busy");
    try {
      // PUT /api/profile replaces the whole row; the server strips userId/updatedAt. Each page
      // edits its own fields only; the rest go back as saved. Waist and neck stay as they were:
      // they follow the waist log. The start weight is Hồ sơ's; the weigh-ins are never touched.
      const saved = await putJson<{ profile: Profile }>("/api/profile", {
        ...profile,
        ...parsed,
        ...goal,
        ...schedule,
        gymHasAc: gym.gymHasAc,
        measureCadenceDays: cadence,
      });
      const savedGym =
        part === "phong-tap"
          ? await putJson<{ equipmentIds: string[] }>("/api/equipment", {
              equipmentIds: gym.equipmentIds,
            })
          : { equipmentIds };
      // The template follows the training days (ul4 / ulppl5): a new count needs a new program.
      if (schedule.daysPerWeek !== profile.daysPerWeek) await postJson("/api/program", {});
      queryClient.setQueryData(profileQueryOptions.queryKey, saved);
      queryClient.setQueryData(equipmentQueryOptions.queryKey, savedGym);
      // Minutes, equipment and template all shape the next session.
      void queryClient.invalidateQueries({ queryKey: ["sessions", "next"] });
      // A new goal, rate or body (the server restarts a formula-only target) changes the target
      // and the projection.
      void queryClient.invalidateQueries({ queryKey: ["targets"] });
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
      setStatus("saved");
    } catch (err) {
      setStatus({ error: failureText(err, "Không lưu được.") });
    }
  }

  const noEquipment = part === "phong-tap" && gym.equipmentIds.length === 0;
  return (
    <TabPage
      title={PAGES[part].title}
      back
      save={
        <GlassButton
          prominent
          type="submit"
          form="settings-form"
          aria-label="Lưu"
          disabled={status === "busy" || noEquipment}
        >
          <CheckIcon />
        </GlassButton>
      }
    >
      <UnsyncedNotice />
      <form id="settings-form" onSubmit={onSubmit}>
        {/* The page title names the part; the region keeps that name for screen readers. */}
        <section aria-label={PAGES[part].title}>
          {part === "ho-so" && (
            <>
              <ProfileFields value={body} onChange={edit(setBody)} flagEmpty={refused} />
              <WeightRow {...weight} onWeigh={() => setWeighOpen(true)} />
              <MeasureRow />
              <Choice
                legend="Nhắc đo số đo"
                name="measure-cadence"
                options={CADENCE_OPTIONS}
                value={cadence}
                onChange={edit(setCadence)}
              />
            </>
          )}
          {part === "muc-tieu" && (
            // The page title already says "Mục tiêu": the goal group's own legend is for screen readers.
            <div className="pt-2 [&>fieldset:first-child>legend]:sr-only">
              <GoalStep value={goal} onChange={edit(setGoal)} />
            </div>
          )}
          {part === "lich-tap" && <ScheduleStep value={schedule} onChange={edit(setSchedule)} />}
          {part === "phong-tap" && <GymStep value={gym} onChange={edit(setGym)} />}
        </section>
        <div className="mt-6 px-[var(--margin)]">
          <p role="status" className="text-center t-foot text-text-2">
            {status === "saved" && "Đã lưu."}
            {typeof status === "object" && status.error}
            {status !== "saved" && noEquipment && "Chọn ít nhất một dụng cụ ở Phòng tập để lưu."}
          </p>
        </div>
      </form>
      {/* Outside the form (the sheet has its own) and outside any Konsta Block. */}
      {weighOpen && <WeighInSheet today={weight.weighIn} onClose={() => setWeighOpen(false)} />}
    </TabPage>
  );
}
