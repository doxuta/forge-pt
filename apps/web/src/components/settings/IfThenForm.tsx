import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Block, Button, List, ListInput } from "konsta/react";
import { type FormEvent, useEffect, useState } from "react";
import { failureText, putJson } from "../../lib/api.ts";
import { type IfThen, type IfThenPlans, plansQueryOptions } from "../IfThenCard.tsx";
import { SignpostIcon } from "../icons.tsx";
import { WhySheet } from "../WhySheet.tsx";
import { SectionTitle } from "./SectionTitle.tsx";

type Pair = { ifText: string; thenText: string };
type Status = "idle" | "busy" | "saved" | { error: string };

const EMPTY: Pair = { ifText: "", thenText: "" };
const toPair = (p: IfThen | null): Pair => p ?? EMPTY;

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
  return (
    <section
      id="ke-hoach"
      aria-labelledby={titled ? "ke-hoach-title" : undefined}
      aria-label={titled ? undefined : "Kế hoạch “nếu… thì…”"}
    >
      {titled && (
        <SectionTitle id="ke-hoach-title" Icon={SignpostIcon} tone="streak">
          Kế hoạch “nếu… thì…”
        </SectionTitle>
      )}
      {data ? (
        <PlanFields saved={data} />
      ) : isError ? (
        <Block>Không tải được kế hoạch. Cần mạng để đổi kế hoạch.</Block>
      ) : (
        <Block role="status">Đang tải…</Block>
      )}
    </section>
  );
}

function PlanFields({ saved }: { saved: IfThenPlans }) {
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

  /** An edit makes the last message stale ("Đã lưu kế hoạch." no longer covers the fields). */
  const edit = (set: (p: Pair) => void) => (p: Pair) => {
    set(p);
    setDirty(true);
    setStatus("idle");
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = { action: toPlan(action), coping: toPlan(coping) };
    if (body.action === undefined || body.coping === undefined) {
      setStatus({ error: "Điền cả hai vế" });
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
      setStatus({ error: failureText(err, "Không lưu được.") });
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Pairs
        legend="Kế hoạch chính"
        id="action"
        value={action}
        onChange={edit(setAction)}
        placeholders={["6:30 gửi xe xong", "vào tập ngay"]}
      />
      <Pairs
        legend="Dự phòng"
        id="coping"
        value={coping}
        onChange={edit(setCoping)}
        placeholders={["tối đó phải làm muộn", "sáng hôm sau tập buổi ngắn 25 phút"]}
      />
      <Block>
        <Button large rounded type="submit" disabled={status === "busy"}>
          Lưu kế hoạch
        </Button>
        <p role="status" className="mt-4 text-center">
          {status === "saved" && "Đã lưu kế hoạch."}
          {typeof status === "object" && status.error}
        </p>
        <button
          type="button"
          className="mx-auto block min-h-11 py-2 text-ink underline"
          onClick={() => setWhyOpen(true)}
        >
          Tìm hiểu thêm về kế hoạch “nếu… thì…”
        </button>
      </Block>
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
      <legend className="px-4 pt-4 pb-1 font-semibold">{legend}</legend>
      <List strong inset className="mt-2">
        <ListInput
          inputId={`${id}-if`}
          label={<label htmlFor={`${id}-if`}>Nếu</label>}
          type="text"
          autoComplete="off"
          placeholder={placeholders[0]}
          maxLength={120}
          value={value.ifText}
          onChange={(e: { target: HTMLInputElement }) =>
            onChange({ ...value, ifText: e.target.value })
          }
        />
        <ListInput
          inputId={`${id}-then`}
          label={<label htmlFor={`${id}-then`}>thì</label>}
          type="text"
          autoComplete="off"
          placeholder={placeholders[1]}
          maxLength={120}
          value={value.thenText}
          onChange={(e: { target: HTMLInputElement }) =>
            onChange({ ...value, thenText: e.target.value })
          }
        />
      </List>
    </fieldset>
  );
}
