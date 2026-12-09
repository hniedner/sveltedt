import type {
  DataTableFilterState,
  DataTableSortEntry,
} from "@coding_doc/sveltedt";
import type { LocalSource } from "@coding_doc/sveltedt/local";
import { syntheticRows, type Person } from "./dataset.ts";

// PRD-P4's memory page (spec/local.md section 9, LOCAL-49, LOCAL-50): 10,000 rows of the site's dataset (`?rows=<n>`,
// 0 to 100,000), held from the load. MemorySource.svelte, mounted when the test starts it, creates the local data
// source over them with all 16 fields as columns and pages of 1000 rows, and no table, so the heap holds the rows, the
// source and nothing that draws them. `ask` passes a sort and filters to the source as the table would and returns
// how many rows pass; `errors` holds what the source refused, which it would otherwise only log.
const params = new URLSearchParams(location.search);
export const rows = syntheticRows(Number(params.get("rows") ?? 10_000));
export const KEYS: readonly (keyof Person)[] = [
  "id",
  "name",
  "position",
  "office",
  "age",
  "start",
  "salary",
  "email",
  "department",
  "status",
  "team",
  "region",
  "rating",
  "extension",
  "note",
  "label",
];

// A name as the source's search reads it, its fold steps written out: line breaks to spaces, decomposed, without
// combining marks, the dotless i as i. For this dataset's text that is the name itself
const fold = (text: string): string =>
  text
    .replace(/\r\n|[\r\n\u2028\u2029]/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0131/g, "i");
// `?plant=order|fold`, kept beside the source as the source would keep it (LOCAL-50): one more order of all rows, or
// each name as the search reads it, a list of references to the rows' own texts
const plant = (): unknown => {
  switch (params.get("plant")) {
    case "order":
      return Int32Array.from(rows, (_, index) => index);
    case "fold":
      return rows.map((row) => fold(row.name));
    default:
      return undefined;
  }
};

const errors: unknown[] = [];
export const onerror = (error: unknown): void => {
  errors.push(error);
};
let source: LocalSource<Person> | undefined;
// The test's handle on `window`, which keeps the source and the plant alive while the page is open
export const memory: Record<string, unknown> = {
  ask: (
    sort: DataTableSortEntry[],
    filters: Record<string, DataTableFilterState>,
  ): number | undefined => {
    source?.table.onsort?.(sort);
    source?.table.onfilters?.(filters);
    return source?.pager?.total;
  },
  errors,
  json: () => new TextEncoder().encode(JSON.stringify(rows)).length,
};
// Called by MemorySource.svelte with the source it created
export const hold = (created: LocalSource<Person>): void => {
  source = created;
  memory.planted = plant();
};
