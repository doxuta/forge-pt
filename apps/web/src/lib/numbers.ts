import { locale } from "./i18n.ts";

const FORMAT = new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 });

/**
 * A number as the reader writes it: "1.240", "56,2" in Vietnamese; "1,240", "56.2" in English (at
 * most one decimal). The language is fixed for the life of the page (a switch reloads it).
 */
export const numberVi = (n: number): string => FORMAT.format(n);

/** A change with its sign: "+0,6", "-1,2", "0". */
export const formatSigned = (n: number): string => `${n > 0 ? "+" : ""}${numberVi(n)}`;
