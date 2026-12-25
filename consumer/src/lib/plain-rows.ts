// The rows a load may return: each with only the fields the page shows, and each field a text, a number, a boolean or
// null. SvelteKit writes what a load returns into the page, and refuses an object that has a key `__proto__` or is
// nested some thousand deep: one stored value would then take the page from every reader. A list or an object becomes
// its text, which is what a cell shows of it
export function plainRows(
  rows: readonly unknown[],
  fields: readonly string[],
): (Record<string, unknown> | null)[] {
  return rows.map((row) =>
    typeof row === "object" && row !== null
      ? Object.fromEntries(
          fields.map((field) => [
            field,
            plain((row as Record<string, unknown>)[field]),
          ]),
        )
      : null,
  );
}

function plain(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  try {
    // A date as a database driver gives one: the form a column of `type: "date"` reads, the same in every time zone
    if (value instanceof Date) return value.toISOString();
    return `${value as unknown as string}`;
  } catch {
    // Such as {"toString": 1}, a list nested too deep to be written out, or an invalid date
    return "";
  }
}
