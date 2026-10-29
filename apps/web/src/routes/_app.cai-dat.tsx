import type { WeighIn } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Block, Button, List } from "konsta/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  BookIcon,
  CalendarIcon,
  ChevronRightIcon,
  DumbbellIcon,
  GridIcon,
  LogoutIcon,
  TargetIcon,
  TimerIcon,
  UserIcon,
} from "../components/icons.tsx";
import { GoalStep } from "../components/onboarding/GoalStep.tsx";
import { GymStep } from "../components/onboarding/GymStep.tsx";
import { ScheduleStep } from "../components/onboarding/ScheduleStep.tsx";
import { IfThenForm } from "../components/settings/IfThenForm.tsx";
import {
  BIRTH_YEAR_ID,
  type BodyText,
  bodyText,
  HEIGHT_ID,
  ProfileFields,
  readBody,
  WeightRow,
} from "../components/settings/ProfileFields.tsx";
import { ReminderSettings } from "../components/settings/ReminderSettings.tsx";
import { SectionTitle } from "../components/settings/SectionTitle.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { targetsQueryOptions } from "../components/TargetCard.tsx";
import { WeighInSheet } from "../components/WeighInSheet.tsx";
import { deadLetterCount } from "../data/outbox.ts";
import { failureText, postJson, putJson } from "../lib/api.ts";
import { logout } from "../lib/auth.ts";
import {
  equipmentQueryOptions,
  type GoalValue,
  type GymValue,
  type Profile,
  profileQueryOptions,
  type ScheduleValue,
} from "../lib/onboarding.ts";

export const Route = createFileRoute("/_app/cai-dat")({ component: Settings });

/**
 * Sections, top to bottom: Hồ sơ, Mục tiêu, Lịch tập and Phòng tập (one form, one Lưu), then the
 * if-then plan, reminders, other screens and the account.
 */
function Settings() {
  const profile = useQuery(profileQueryOptions);
  const equipment = useQuery(equipmentQueryOptions);
  const saved = profile.data?.profile;
  const equipmentIds = equipment.data?.equipmentIds;
  // Hồ sơ's weight; asked only once a profile exists, as on Hôm nay.
  const targets = useQuery({ ...targetsQueryOptions, enabled: saved != null });
  const hash = useLocation({ select: (l) => l.hash });
  // The router scrolls to the hash once, while the form above #ke-hoach may still be loading and
  // later pushes it down. Scroll again once that form has its height. isLoading, not isPending, for
  // the targets: offline TanStack pauses them, and the weight row then shows the start weight.
  const settled =
    !profile.isPending && !equipment.isPending && (saved == null || !targets.isLoading);
  // Once per visit of the hash: a later refetch (the network coming back) toggles `settled` again
  // and must not pull someone editing Hồ sơ down to the plan.
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (hash !== "ke-hoach") scrolledFor.current = null;
    else if (settled && scrolledFor.current !== hash) {
      scrolledFor.current = hash;
      document.getElementById(hash)?.scrollIntoView();
    }
  }, [settled, hash]);

  return (
    <TabPage title="Cài đặt">
      <UnsyncedNotice />
      {saved && equipmentIds ? (
        <SettingsForm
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
      ) : profile.isError || equipment.isError ? (
        <Block>Không tải được cài đặt. Cần mạng để đổi cài đặt.</Block>
      ) : (
        <Block role="status">Đang tải…</Block>
      )}
      <IfThenForm />
      <ReminderSettings />
      <OtherScreens />
      <AccountSection />
    </TabPage>
  );
}

/** Screens with no tab of their own. */
function OtherScreens() {
  const rows = [
    { to: "/thu-vien", title: "Thư viện “Vì sao?”", Icon: BookIcon, tile: "bg-[#15803d]" },
    { to: "/thu-nghiem", title: "Đồng hồ nghỉ", Icon: TimerIcon, tile: "bg-[#b45309]" },
  ] as const;
  return (
    <section aria-labelledby="khac-title">
      <SectionTitle id="khac-title" Icon={GridIcon} tile="bg-[#57534e]">
        Khác
      </SectionTitle>
      <List strong inset>
        {rows.map(({ to, title, Icon, tile }) => (
          <li key={to}>
            {/* iOS rows: tile, title, chevron; the hairline starts after the tile. */}
            <Link to={to} className="flex items-center gap-3 ps-4 active:bg-black/5">
              <span
                className={`flex size-7 shrink-0 items-center justify-center rounded-[7px] text-white ${tile}`}
              >
                <Icon className="size-[1.125rem]" />
              </span>
              <span className="flex min-h-11 flex-1 items-center gap-2 py-2.5 pe-4 text-[17px] [li+li_&]:border-t [li+li_&]:border-separator">
                <span className="min-w-0 flex-1">{title}</span>
                <ChevronRightIcon className="size-4 shrink-0 text-text-2/60" />
              </span>
            </Link>
          </li>
        ))}
      </List>
    </section>
  );
}

/** Đăng xuất, shown whatever else on this screen failed to load. */
function AccountSection() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function onLogout() {
    setBusy(true);
    await logout();
    queryClient.clear();
    await navigate({ to: "/dang-nhap" });
  }

  return (
    <section aria-labelledby="tai-khoan-title">
      <SectionTitle id="tai-khoan-title" Icon={LogoutIcon} tile="bg-[#475569]">
        Tài khoản
      </SectionTitle>
      <Block>
        {user.displayName && (
          <p className="mb-4 text-text-2">{`Đang đăng nhập: ${user.displayName}`}</p>
        )}
        <Button large rounded outline onClick={onLogout} disabled={busy}>
          Đăng xuất
        </Button>
      </Block>
    </section>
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
  profile,
  equipmentIds,
  weight,
}: {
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
  const [gym, setGym] = useState<GymValue>({ equipmentIds, gymHasAc: profile.gymHasAc ?? false });
  const [status, setStatus] = useState<Status>("idle");
  // After the first change the Lưu bar sticks to the bottom: the form is four sections long.
  const [edited, setEdited] = useState(false);
  const [refused, setRefused] = useState(false);
  const [weighOpen, setWeighOpen] = useState(false);
  const { body: parsed, bad } = readBody(body);

  /** Every edit makes "Đã lưu." stale. */
  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setEdited(true);
      setStatus("idle");
    };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!parsed) {
      setRefused(true);
      setStatus({ error: `Chưa lưu. Kiểm tra lại ${bad.join(" và ")} ở mục Hồ sơ.` });
      // Lưu sits far below Hồ sơ: take the user to the first field in the way.
      const field = bad.includes("Năm sinh") ? BIRTH_YEAR_ID : HEIGHT_ID;
      if (bad.includes("Năm sinh") || bad.includes("Chiều cao"))
        document.getElementById(field)?.focus();
      return;
    }
    setStatus("busy");
    try {
      // PUT /api/profile replaces the whole row; the server strips userId/updatedAt. Weight, waist
      // and neck stay as they were: they follow the weigh-ins and the waist log.
      const saved = await putJson<{ profile: Profile }>("/api/profile", {
        ...profile,
        ...parsed,
        ...goal,
        ...schedule,
        gymHasAc: gym.gymHasAc,
      });
      const savedGym = await putJson<{ equipmentIds: string[] }>("/api/equipment", {
        equipmentIds: gym.equipmentIds,
      });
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

  const noEquipment = gym.equipmentIds.length === 0;
  return (
    <>
      <form onSubmit={onSubmit}>
        <section aria-labelledby="ho-so-title">
          <SectionTitle id="ho-so-title" Icon={UserIcon} tile="bg-[#c2410c]">
            Hồ sơ
          </SectionTitle>
          <ProfileFields value={body} onChange={edit(setBody)} flagEmpty={refused} />
          <WeightRow {...weight} startKg={profile.weightKg} onWeigh={() => setWeighOpen(true)} />
        </section>
        <section aria-labelledby="muc-tieu-title">
          <SectionTitle id="muc-tieu-title" Icon={TargetIcon} tile="bg-[#be123c]">
            Mục tiêu
          </SectionTitle>
          {/* The title already says "Mục tiêu": the goal group's own legend is for screen readers. */}
          <div className="pt-4 [&>fieldset:first-child>legend]:sr-only">
            <GoalStep value={goal} onChange={edit(setGoal)} />
          </div>
        </section>
        <section aria-labelledby="lich-tap-title">
          <SectionTitle id="lich-tap-title" Icon={CalendarIcon} tile="bg-[#1d4ed8]">
            Lịch tập
          </SectionTitle>
          <ScheduleStep value={schedule} onChange={edit(setSchedule)} />
        </section>
        <section aria-labelledby="phong-tap-title">
          <SectionTitle id="phong-tap-title" Icon={DumbbellIcon} tile="bg-[#0f766e]">
            Phòng tập
          </SectionTitle>
          <GymStep value={gym} onChange={edit(setGym)} />
        </section>
        <div
          // data-save-bar lifts the root notes above the sticky bar (styles.css).
          data-save-bar={edited || undefined}
          className={`mt-6 px-safe-4 py-3 ${edited ? "sticky bottom-[var(--tabbar-space)] z-10 border-t border-separator bg-bg/90 backdrop-blur-md" : ""}`}
        >
          <Button large rounded type="submit" disabled={status === "busy" || noEquipment}>
            Lưu
          </Button>
          <p role="status" className="mt-2 text-center text-[15px] empty:mt-0">
            {status === "saved" && "Đã lưu."}
            {typeof status === "object" && status.error}
            {status !== "saved" && noEquipment && "Chọn ít nhất một dụng cụ ở Phòng tập để lưu."}
          </p>
        </div>
      </form>
      {/* Outside the form (the sheet has its own) and outside any Konsta Block. */}
      {weighOpen && <WeighInSheet today={weight.weighIn} onClose={() => setWeighOpen(false)} />}
    </>
  );
}
