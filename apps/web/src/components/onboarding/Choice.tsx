import { List, ListItem, Radio } from "konsta/react";

type Props<T extends string | number> = {
  legend: string;
  name: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T | null | undefined;
  onChange: (value: T) => void;
};

/**
 * A radio group named by its legend, so every question keeps its own "Có"/"Không" apart.
 * Radio renders as a div inside ListItem's <label>, which gives each input its accessible name.
 */
export function Choice<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
}: Props<T>) {
  return (
    <fieldset>
      <legend className="px-4 pt-6 pb-1 font-semibold">{legend}</legend>
      <List strong inset className="mt-2">
        {options.map(([v, label]) => (
          <ListItem
            key={v}
            label
            title={label}
            media={
              <Radio
                component="div"
                name={name}
                value={String(v)}
                checked={value === v}
                onChange={() => onChange(v)}
              />
            }
          />
        ))}
      </List>
    </fieldset>
  );
}
