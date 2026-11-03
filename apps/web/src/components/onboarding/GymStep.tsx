import { EQUIPMENT } from "@forge/content";
import { List, ListButton, ListItem, Toggle } from "konsta/react";
import { t } from "../../lib/i18n.ts";
import type { GymValue } from "../../lib/onboarding.ts";
import { CheckIcon } from "../icons.tsx";

const ALL_IDS = EQUIPMENT.map((q) => q.id);

/** Equipment at the gym and air conditioning. Shared by onboarding and Cài đặt. */
export function GymStep({
  value,
  onChange,
}: {
  value: GymValue;
  onChange: (value: GymValue) => void;
}) {
  const has = new Set(value.equipmentIds);
  // Keeps the catalog order, so the saved list does not depend on tap order.
  const toggle = (id: string) =>
    onChange({
      ...value,
      equipmentIds: ALL_IDS.filter((x) => (x === id ? !has.has(x) : has.has(x))),
    });

  return (
    <>
      <fieldset>
        <legend className="px-[calc(var(--margin)+16px)] pt-2 pb-1 t-head text-text-2">
          {t("Dụng cụ ở phòng tập")}
        </legend>
        <List strong inset className="mt-2">
          {EQUIPMENT.map((q) => (
            <ListItem
              key={q.id}
              label
              title={t(q.nameVi)}
              media={
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={has.has(q.id)}
                  onChange={() => toggle(q.id)}
                />
              }
              after={has.has(q.id) ? <CheckIcon className="size-5 text-ink" /> : undefined}
            />
          ))}
        </List>
        <List strong inset className="mt-4">
          <ListButton type="button" onClick={() => onChange({ ...value, equipmentIds: ALL_IDS })}>
            {t("Chọn tất cả (phòng gym đủ máy)")}
          </ListButton>
        </List>
      </fieldset>
      <List strong inset>
        <ListItem
          label
          title={t("Phòng tập có máy lạnh")}
          after={
            <Toggle
              component="div"
              checked={value.gymHasAc}
              onChange={() => onChange({ ...value, gymHasAc: !value.gymHasAc })}
            />
          }
        />
      </List>
    </>
  );
}
