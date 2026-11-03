import { List, ListItem } from "konsta/react";
import { t } from "../../lib/i18n.ts";
import { CheckIcon } from "../icons.tsx";
import { SHEET_LIST, useInSheet } from "../ModalSheet.tsx";

type Props<T extends string | number> = {
  legend: string;
  name: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T | null | undefined;
  onChange: (value: T) => void;
};

/**
 * A radio group named by its legend, so every question keeps its own "Có"/"Không" apart. As an
 * iOS selection list: the whole row is the label, the radio itself is visually hidden, and the
 * picked row carries a tint checkmark on the right. The legend and labels are written in
 * Vietnamese and go through t() here, so every caller's options follow the language; a line the
 * caller already translated passes through unchanged.
 */
export function Choice<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
}: Props<T>) {
  const inSheet = useInSheet();
  return (
    <fieldset>
      <legend className="px-[calc(var(--margin)+16px)] pt-8 t-head text-text-2">{t(legend)}</legend>
      <List strong inset dividers className="mt-2 mb-0!" colors={inSheet ? SHEET_LIST : undefined}>
        {options.map(([v, label]) => (
          <ListItem
            key={v}
            label
            // The radio rides in the title, not `media`: Konsta's media slot keeps its width and
            // margin even for an sr-only input, pushing the labels in past other lists' text.
            title={
              <>
                {t(label)}
                <input
                  type="radio"
                  className="sr-only"
                  name={name}
                  value={String(v)}
                  checked={value === v}
                  onChange={() => onChange(v)}
                />
              </>
            }
            after={value === v ? <CheckIcon className="size-5 text-ink" /> : undefined}
          />
        ))}
      </List>
    </fieldset>
  );
}
