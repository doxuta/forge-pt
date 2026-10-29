import { EQUIPMENT } from "@forge/content";
import { Block, Button, Checkbox, List, ListItem, Toggle } from "konsta/react";
import type { GymValue } from "../../lib/onboarding.ts";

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
      <Block>
        <Button
          type="button"
          outline
          rounded
          className="min-h-11"
          onClick={() => onChange({ ...value, equipmentIds: ALL_IDS })}
        >
          Chọn tất cả (phòng gym đủ máy)
        </Button>
      </Block>
      <fieldset>
        <legend className="px-4 pt-2 pb-1 font-semibold">Dụng cụ ở phòng tập</legend>
        <List strong inset className="mt-2">
          {EQUIPMENT.map((q) => (
            <ListItem
              key={q.id}
              label
              title={q.nameVi}
              media={
                <Checkbox component="div" checked={has.has(q.id)} onChange={() => toggle(q.id)} />
              }
            />
          ))}
        </List>
      </fieldset>
      <List strong inset>
        <ListItem
          label
          title="Phòng tập có máy lạnh"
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
