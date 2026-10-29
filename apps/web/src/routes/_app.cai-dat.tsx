import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Block, BlockTitle, Button } from "konsta/react";
import { type FormEvent, useEffect, useState } from "react";
import { GoalStep } from "../components/onboarding/GoalStep.tsx";
import { GymStep } from "../components/onboarding/GymStep.tsx";
import { ScheduleStep } from "../components/onboarding/ScheduleStep.tsx";
import { IfThenForm } from "../components/settings/IfThenForm.tsx";
import { ReminderSettings } from "../components/settings/ReminderSettings.tsx";
import { TabPage } from "../components/TabPage.tsx";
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

function Settings() {
  const profile = useQuery(profileQueryOptions);
  const equipment = useQuery(equipmentQueryOptions);
  const saved = profile.data?.profile;
  const equipmentIds = equipment.data?.equipmentIds;
  const hash = useLocation({ select: (l) => l.hash });
  // The router scrolls to the hash once, while the form above #ke-hoach may still be loading and
  // later pushes it down. Scroll again once that form has its height.
  const settled = !profile.isPending && !equipment.isPending;
  useEffect(() => {
    if (settled && hash === "ke-hoach") document.getElementById(hash)?.scrollIntoView();
  }, [settled, hash]);

  return (
    <TabPage title="Cài đặt">
      <UnsyncedNotice />
      {saved && equipmentIds ? (
        <SettingsForm profile={saved} equipmentIds={equipmentIds} />
      ) : profile.isError || equipment.isError ? (
        <Block>Không tải được cài đặt. Cần mạng để đổi cài đặt.</Block>
      ) : (
        <Block role="status">Đang tải…</Block>
      )}
      <IfThenForm />
      <ReminderSettings />
      <Block>
        <Link to="/thu-vien" className="block min-h-11 py-2 text-center text-accent underline">
          Thư viện “Vì sao?”
        </Link>
      </Block>
      <AccountBlock />
    </TabPage>
  );
}

/** Đăng xuất, shown whatever else on this screen failed to load. */
function AccountBlock() {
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
    <>
      <BlockTitle>Tài khoản</BlockTitle>
      <Block>
        <Button large outline onClick={onLogout} disabled={busy}>
          Đăng xuất
        </Button>
      </Block>
    </>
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

function SettingsForm({ profile, equipmentIds }: { profile: Profile; equipmentIds: string[] }) {
  const queryClient = useQueryClient();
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
  const [status, setStatus] = useState<"idle" | "busy" | "saved" | { error: string }>("idle");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus("busy");
    try {
      // PUT /api/profile replaces the whole row; the server strips userId/updatedAt.
      const saved = await putJson<{ profile: Profile }>("/api/profile", {
        ...profile,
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
      // A new goal or rate changes the target and the projection.
      void queryClient.invalidateQueries({ queryKey: ["targets"] });
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
      setStatus("saved");
    } catch (err) {
      setStatus({ error: failureText(err, "Không lưu được.") });
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <GoalStep value={goal} onChange={setGoal} />
      <ScheduleStep value={schedule} onChange={setSchedule} />
      <GymStep value={gym} onChange={setGym} />
      <Block>
        <Button large type="submit" disabled={status === "busy" || gym.equipmentIds.length === 0}>
          Lưu
        </Button>
        <p role="status" className="mt-4 text-center">
          {status === "saved" && "Đã lưu."}
          {typeof status === "object" && status.error}
        </p>
      </Block>
    </form>
  );
}
