/** The SQLSTATE of a Postgres error, looking through drizzle's `cause`; undefined for any other. */
export function sqlState(err: unknown): string | undefined {
  for (let e = err; e instanceof Object; e = (e as { cause?: unknown }).cause) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}
