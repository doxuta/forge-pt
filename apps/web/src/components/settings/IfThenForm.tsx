import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Block, List } from "konsta/react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { failureText, putJson } from "../../lib/api.ts";
import { t } from "../../lib/i18n.ts";
import { type IfThen, type IfThenPlans, plansQueryOptions } from "../IfThenCard.tsx";
import { CheckIcon } from "../icons.tsx";
import { TabPage } from "../TabPage.tsx";
import { FieldRow, GlassButton, LinkRow, Section } from "../ui.tsx";
import { WhySheet } from "../WhySheet.tsx";

type Pair = { ifText: string; thenText: string };
type Status = "idle" | "busy" | "saved" | { error: string };

const EMPTY: Pair = { ifText: "", thenText: "" };
const toPair = (p: IfThen | null): Pair => p ?? EMPTY;

const TITLE = "Kế hoạch “nếu… thì…”";

/** A blank pair clears the plan (null), a half-filled one is refused (undefined), else trimmed text. */
function toPlan(p: Pair): IfThen | null | undefined {
  const ifText = p.ifText.trim();
  const thenText = p.thenText.trim();
  if (!ifText && !thenText) return null;
  return ifText && thenText ? { ifText, thenText } : undefined;
}

/**
 * The "nếu… thì…" plan: Cài đặt's #ke-hoach page, the target of the link on Hôm nay. `titled`
 * false when the page title already names it.
 */
export function IfThenForm({ titled = true }: { titled?: boolean }) {
  const { data, isError } = useQuery(plansQueryOptions);
  // The ✓ of the page's bar belongs to the form below it, which hands it up.
  const [save, setSave] = useState<ReactNode>(null);
  // And its unsaved edits, for the bar's back button to ask about.
  const [unsaved, setUnsaved] = useState(false);
  const body = data ? (
    <PlanFields saved={data} onSave={titled ? undefined : setSave} onDirty={setUnsaved} />
  ) : isError ? (
    <Block>{t("Không tải được kế hoạch. Cần có mạng mới đổi được.")}</Block>
  ) : (
    <Block role="status">{t("Đang tải…")}</Block>
  );
  if (!titled)
    return (
      <TabPage title={t(TITLE)} back unsaved={unsaved} save={save ?? undefined}>
        <section id="ke-hoach" aria-label={t(TITLE)}>
          {body}
        </section>
      </TabPage>
    );
  return (
    <Section id="ke-hoach-title" title={t(TITLE)} list>
      {body}
    </Section>
  );
}

function PlanFields({
  saved,
  onSave,
  onDirty,
}: {
  saved: IfThenPlans;
  /** Hears whether the fields hold edits not saved yet. */
  onDirty?: (dirty: boolean) => void;
  /** Receives the page's ✓ button; absent when the form has no bar of its own. */
  onSave?: (button: ReactNode) => void;
}) {
  const queryClient = useQueryClient();
  const [action, setAction] = useState(toPair(saved.action));
  const [coping, setCoping] = useState(toPair(saved.coping));
  const [status, setStatus] = useState<Status>("idle");
  const [whyOpen, setWhyOpen] = useState(false);
  const [dirty, setDirty] = useState(false);

  // A newer copy from the server (e.g. saved on another device) replaces untouched fields only.
  useEffect(() => {
    if (dirty) return;
    setAction(toPair(saved.action));
    setCoping(toPair(saved.coping));
  }, [saved, dirty]);
  useEffect(() => onDirty?.(dirty), [onDirty, dirty]);

  /** An edit makes the last message stale ("Đã lưu kế hoạch." no longer covers the fields). */
  const edit = (set: (p: Pair) => void) => (p: Pair) => {
    set(p);
    setDirty(true);
    setStatus("idle");
  };

  useEffect(() => {
    onSave?.(
      <GlassButton
        prominent
        type="submit"
        form="ke-hoach-form"
        aria-label={t("Lưu kế hoạch")}
        disabled={status === "busy"}
      >
        <CheckIcon />
      </GlassButton>,
    );
  }, [onSave, status]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = { action: toPlan(action), coping: toPlan(coping) };
    if (body.action === undefined || body.coping === undefined) {
      setStatus({ error: t("Điền đủ cả hai ô.") });
      return;
    }
    setStatus("busy");
    try {
      const next = await putJson<IfThenPlans>("/api/plans", body);
      // Show the text the server kept (it strips a leading "nếu"/"thì" and a final dot).
      setAction(toPair(next.action));
      setCoping(toPair(next.coping));
      queryClient.setQueryData(plansQueryOptions.queryKey, next);
      setDirty(false);
      void queryClient.invalidateQueries({ queryKey: ["plans"] });
      setStatus("saved");
    } catch (err) {
      setStatus({ error: failureText(err, t("Không lưu được.")) });
    }
  }

  return (
    <form id="ke-hoach-form" onSubmit={onSubmit}>
      <Pairs
        legend={t("Kế hoạch chính")}
        id="action"
        value={action}
        onChange={edit(setAction)}
        placeholders={[t("6:30 gửi xe xong"), t("vào tập ngay")]}
      />
      <Pairs
        legend={t("Dự phòng")}
        id="coping"
        value={coping}
        onChange={edit(setCoping)}
        placeholders={[t("tối đó phải làm muộn"), t("sáng hôm sau tập buổi ngắn 25 phút")]}
      />
      <Block className="mt-4">
        <p role="status" className="text-center">
          {status === "saved" && t("Đã lưu kế hoạch.")}
          {typeof status === "object" && status.error}
        </p>
      </Block>
      <LinkRow onClick={() => setWhyOpen(true)}>
        {t("Tìm hiểu thêm về kế hoạch “nếu… thì…”")}
      </LinkRow>
      {whyOpen && (
        <WhySheet reasons={[{ ruleId: "habit.if_then" }]} onClose={() => setWhyOpen(false)} />
      )}
    </form>
  );
}

function Pairs({
  legend,
  id,
  value,
  onChange,
  placeholders,
}: {
  legend: string;
  id: string;
  value: Pair;
  onChange: (value: Pair) => void;
  placeholders: readonly [string, string];
}) {
  return (
    <fieldset>
      <legend className="px-[calc(var(--margin)+16px)] pt-8 pb-1 t-head text-text-2">
        {legend}
      </legend>
      <List strong inset className="mt-2">
        <FieldRow
          id={`${id}-if`}
          label={t("Nếu")}
          type="text"
          autoComplete="off"
          placeholder={placeholders[0]}
          maxLength={120}
          value={value.ifText}
          onChange={(e) => onChange({ ...value, ifText: e.target.value })}
        />
        <FieldRow
          id={`${id}-then`}
          label={t("thì")}
          type="text"
          autoComplete="off"
          placeholder={placeholders[1]}
          maxLength={120}
          value={value.thenText}
          onChange={(e) => onChange({ ...value, thenText: e.target.value })}
        />
      </List>
    </fieldset>
  );
}
