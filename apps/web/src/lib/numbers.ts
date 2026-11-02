const VI = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

/** A number as Vietnamese write it: "1.240", "56,2" (at most one decimal). */
export const numberVi = (n: number): string => VI.format(n);

/** A change with its sign: "+0,6", "-1,2", "0". */
export const formatSigned = (n: number): string => `${n > 0 ? "+" : ""}${numberVi(n)}`;
