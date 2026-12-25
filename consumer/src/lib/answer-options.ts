// A column's choices from an answer of datatables-backend: its `columnControl` list, which holds an entry for each
// column declared with `options=True`, by the name the request gives the column. The value is the choice's label too, as
// the answer's own label is escaped for HTML and the table shows text. Each value is given once, as text: 1 and "1" are
// one choice. The entry for rows without a value is left out: give the column's filter `emptyOption: true` for it.
// `undefined` when the answer has no list for the column, as one over the backend's `max_options`
import type { DataTableFilterOption } from "@coding_doc/sveltedt";

export function answerOptions(
  answer: unknown,
  name: string,
): DataTableFilterOption[] | undefined {
  const lists = (answer as { columnControl?: Record<string, unknown> } | null)
    ?.columnControl;
  const list = lists?.[name];
  if (!Array.isArray(list)) return undefined;
  const values = (list as ({ value?: unknown } | null)[])
    .map((entry) => entry?.value)
    .filter((value) => ["string", "number", "boolean"].includes(typeof value))
    .map(String);
  return [...new Set(values)]
    .filter((value) => value !== "")
    .map((value) => ({ value, label: value }));
}
