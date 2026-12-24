// A column's choices from an answer of datatables-backend: its `columnControl` list, which holds an entry for each
// column declared with `options=True`, by the name the request gives the column. The value is the choice's label too, as
// the answer's own label is escaped for HTML and the table shows text. The entry for rows without a value is left out:
// give the column's filter `emptyOption: true` for it. The table takes no two choices whose labels differ in white space
// around them alone, so the second of two such values gets quotation marks. `undefined` when the answer has no list for the column, as one
// over the backend's `max_options`
import type { DataTableFilterOption } from "@coding_doc/sveltedt";

export function answerOptions(
  answer: unknown,
  name: string,
): DataTableFilterOption[] | undefined {
  const lists = (answer as { columnControl?: Record<string, unknown> } | null)
    ?.columnControl;
  const list = lists?.[name];
  if (!Array.isArray(list)) return undefined;
  const labels = new Set<string>();
  return (list as { value: string | number }[])
    .map((entry) => String(entry.value))
    .filter((value) => value.trim() !== "")
    .map((value) => {
      const label = labels.has(value.trim()) ? JSON.stringify(value) : value;
      labels.add(value.trim());
      return { value, label };
    });
}
