import type {
  DataTableFilter,
  DataTableFilterState,
} from "@coding_doc/sveltedt";

type Categorical = Extract<DataTableFilter, { kind: "categorical" }>;

// A categorical filter's selection read back from the page's address or from storage, kept to what the filter offers
// now, each value once: a value that is no option, or a value twice, shows the table's invalid-input alert. `''`, the
// option for no value, is kept only while `emptyOption` is true. `undefined` when nothing is kept or the options are
// not loaded yet (an empty list is no filter): leave the column's entry out of `filters` then.
export function restoredSelection(
  restored: readonly string[],
  filter: Categorical,
): DataTableFilterState | undefined {
  if (filter.options.length === 0) return undefined;
  const selected = [...new Set(restored)].filter((value) =>
    value === ""
      ? filter.emptyOption === true
      : filter.options.some((option) => option.value === value),
  );
  return selected.length > 0 ? { kind: "categorical", selected } : undefined;
}
