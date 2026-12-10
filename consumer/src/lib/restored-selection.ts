import type {
  DataTableFilter,
  DataTableFilterState,
} from "@coding_doc/sveltedt";

type Categorical = Extract<DataTableFilter, { kind: "categorical" }>;

// A categorical filter's selection read back from the page's address or from storage, kept to what the filter offers
// now: a value that is no option shows the table's invalid-input alert. `''`, the option for no value, is kept only
// while `emptyOption` is true. `undefined` when nothing is kept, the options not loaded yet included: leave the
// column's entry out of `filters` then.
export function restoredSelection(
  restored: readonly string[],
  filter: Categorical,
): DataTableFilterState | undefined {
  const selected = restored.filter((value) =>
    value === ""
      ? filter.emptyOption === true
      : filter.options.some((option) => option.value === value),
  );
  return selected.length > 0 ? { kind: "categorical", selected } : undefined;
}
