// The records of the linked views' pages (#1803): ids "1" to "300", a third of each kind, in a fixed order that is neither
// ascending nor descending by name. Every fiftieth is locked: neither view may select it
export interface LinkedRecord {
  id: string;
  name: string;
  kind: "city" | "river" | "lake";
  locked: boolean;
}

const KINDS = ["city", "river", "lake"] as const;

export const records: readonly LinkedRecord[] = Array.from(
  { length: 300 },
  (_, index) => {
    const number = ((index * 7) % 300) + 1;
    const kind = KINDS[number % 3] ?? "city";
    return {
      id: String(number),
      name: `${kind} ${String(number).padStart(3, "0")}`,
      kind,
      locked: number % 50 === 0,
    };
  },
);

/** Whether a view may select the record with this id: one it does not know, or a locked one, it may not. */
const open = new Set(
  records.filter((record) => !record.locked).map((record) => record.id),
);
export const isSelectable = (id: string): boolean => open.has(id);
