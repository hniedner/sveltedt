// The rows a load may return: each with only the fields the page shows, and each field a text, a number, a boolean or
// null. SvelteKit writes what a load returns into the page, and refuses an object that has a key `__proto__` or is
// nested some thousand deep: one stored value would then take the page from every reader. A list or an object becomes
// its text, which is what a cell shows of it: none for lists more than 100 deep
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

// Whether the list holds lists more than 100 deep, which are slow to read: 100 rows of 8 KB, 4,000 deep, took a second.
// `open` are the lists being read, as one can hold itself
function isDeep(list: readonly unknown[], open: unknown[] = []): boolean {
  open.push(list);
  const deep =
    open.length > 100 ||
    list.some(
      (item) =>
        Array.isArray(item) && !open.includes(item) && isDeep(item, open),
    );
  open.pop();
  return deep;
}

function plain(value: unknown): unknown {
  // A whole number beyond JavaScript's own, as a database driver gives a large id: JSON cannot hold one
  if (typeof value === "bigint") return String(value);
  if (typeof value !== "object" || value === null) return value;
  try {
    // Bytes, as a driver gives a binary column: an id or a checksum in hexadecimal, as text different ones can come out
    // the same. More than 64 are a file, which is no text for a cell and could take all of the server's memory
    if (value instanceof Uint8Array || value instanceof ArrayBuffer)
      return value.byteLength > 64
        ? ""
        : Array.from(new Uint8Array(value), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
    // A moment, in UTC. A day without a time (a DATE) must come from the query as its text: as a Date it is midnight in
    // the server's time zone, which can be the day before in UTC
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value) && isDeep(value)) return "";
    return `${value as unknown as string}`;
  } catch {
    // Such as {"toString": 1}, an invalid date, or bytes handed to another thread
    return "";
  }
}
