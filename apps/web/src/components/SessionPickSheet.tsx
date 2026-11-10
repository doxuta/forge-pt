import { exerciseById } from "@forge/content";
import type { PlannedExercise } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Block, Button } from "konsta/react";
import { useState } from "react";
import { useActiveSession } from "../data/activeSession.ts";
import { api, failureText } from "../lib/api.ts";
import { exName, t } from "../lib/i18n.ts";
import { inSeconds, kgText } from "../lib/sessionView.ts";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { type NextResponse, startSession } from "./NextSessionCard.tsx";

/** "3 hiệp · 6–10 lần · 40 kg": what one planned exercise asks. */
function asks(e: PlannedExercise): string {
  const first = e.sets[0];
  if (!first) return "";
  const [lo, hi] = first.targetReps;
  const parts = [
    t("{n} hiệp", { n: e.sets.length }),
    inSeconds(exerciseById(e.exerciseId))
      ? lo === hi
        ? t("{n} giây", { n: lo })
        : t("{lo}–{hi} giây", { lo, hi })
      : lo === hi
        ? t("{n} lần", { n: lo })
        : t("{lo}–{hi} lần", { lo, hi }),
  ];
  if (first.loadKg !== null) parts.push(`${kgText(first.loadKg)} kg`);
  return parts.join(" · ");
}

/**
 * One planned session of Tuần này, opened from its row: what it holds and "Bắt đầu buổi này". A
 * session ahead of the next one says what starting it does to those it passes over; the next one
 * can be skipped instead (`onSkip`). Render only while open.
 */
export function SessionPickSheet({
  slotKey,
  name,
  passedOver,
  onSkip,
  onClose,
}: {
  slotKey: string;
  name: string;
  /** The names of the sessions the queue offers before this one; none for the next session. */
  passedOver: string[];
  /** "Bỏ qua buổi này", for the next session only. */
  onSkip?: () => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [active] = useActiveSession();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // The plan of this very slot, whatever the queue offers.
  const pick = useQuery({
    queryKey: ["sessions", "next", { slot: slotKey }],
    queryFn: () =>
      api<NextResponse>(`/api/sessions/next?${new URLSearchParams({ slot: slotKey })}`),
    networkMode: "always",
    retry: false,
  });
  const plan = pick.data?.plan;
  // In progress on this phone, or on the server with no copy here: that one is settled first.
  const inProgress = active ? t(active.plan.nameVi) : pick.data?.open && t(pick.data.open.nameVi);

  async function onStart() {
    if (!plan) return;
    setBusy(true);
    setFailed(false);
    try {
      const sessionId = await startSession(slotKey, plan);
      await navigate({ to: "/tap/$sessionId", params: { sessionId } });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <ModalSheet label={name} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto">
        <SheetTitle onClose={onClose}>{name}</SheetTitle>
        {plan ? (
          <>
            <p className="px-[calc(var(--margin)+16px)] pt-3 t-sub text-text-2">
              {t("{n} bài · khoảng {minutes} phút", {
                n: plan.exercises.length,
                minutes: plan.estimatedMinutes,
              })}
            </p>
            <ul className="mx-[var(--margin)] mt-3 overflow-hidden rounded-3xl bg-sheet-card">
              {plan.exercises.map((e) => (
                <li key={e.itemKey} className="px-4 py-3 [&+&]:border-t [&+&]:border-separator">
                  <span className="block t-body">
                    {exName(exerciseById(e.exerciseId), e.exerciseId)}
                  </span>
                  <span className="block t-sub text-text-2 num">{asks(e)}</span>
                </li>
              ))}
            </ul>
            {/* The page margin, as the list above (Konsta's Block is 16 px whatever the screen). */}
            <div className="mx-[var(--margin)] mt-4 mb-[max(24px,env(safe-area-inset-bottom))] space-y-3">
              {inProgress ? (
                <p className="px-4 t-sub">
                  {t(
                    "Bạn đang tập dở buổi {name}. Kết thúc buổi đó ở Hôm nay rồi mới bắt đầu buổi này.",
                    { name: inProgress },
                  )}
                </p>
              ) : (
                <>
                  {passedOver.length > 0 && (
                    <p className="px-4 t-sub text-text-2">
                      {t(
                        "Tập buổi này trước thì Forge xếp tiếp từ đây, {names} quay lại ở vòng sau.",
                        { names: passedOver.join(", ") },
                      )}
                    </p>
                  )}
                  <Button large rounded disabled={busy || active === undefined} onClick={onStart}>
                    {t("Bắt đầu buổi này")}
                  </Button>
                  {onSkip && (
                    <Button large rounded clear onClick={onSkip}>
                      {t("Bỏ qua buổi này")}
                    </Button>
                  )}
                </>
              )}
              {failed && (
                <p role="alert" className="text-center t-sub">
                  {t("Không bắt đầu được buổi tập. Thử lại nhé.")}
                </p>
              )}
            </div>
          </>
        ) : (
          <Block>
            {pick.error ? (
              <p role="alert">{failureText(pick.error, t("Không mở được buổi này."))}</p>
            ) : (
              <p role="status">{t("Đang tải…")}</p>
            )}
          </Block>
        )}
      </div>
    </ModalSheet>
  );
}
