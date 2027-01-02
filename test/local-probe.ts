import type {
  LocalSource,
  LocalSourceOptions,
} from "../src/lib/local/index.ts";
import type { LocalTableColumn } from "../src/lib/local/query.ts";
import type { DataTableQuery } from "../src/lib/types.ts";

// The types of test/LocalSourceProbe.svelte, in a .ts file so the typed lint rules can see them

export interface ProbeRow {
  id: unknown;
}
export interface ProbeOptions {
  query?: DataTableQuery;
  locale?: string;
  // The column map the source is created with, kept by the test (LOCAL-62); not given: `id` and the unsearchable `obj`
  columns?: LocalSourceOptions<ProbeRow>["columns"];
  // Not given: the source writes the failure to console.error
  onerror?: LocalSourceOptions<ProbeRow>["onerror"];
  // What `rows` returns of the probe's list; it runs again whenever the list or `touch` changes
  rows?: (list: readonly ProbeRow[]) => readonly ProbeRow[];
  // The table columns the source's query reads for the search (LOCAL-61)
  tableColumns?: readonly LocalTableColumn<ProbeRow>[];
  // The source's time limit; not given: none in a browser
  maxTime?: number;
  // Called with the source in the probe's script, right after createLocalSource returns
  oncreate?: (source: LocalSource<ProbeRow>) => void;
  // An `$effect` of the probe writes the query it returns to `source.query`
  follow?: () => DataTableQuery;
  /** Called by an `$effect` with the source, as an application's effect that calls an intent does */
  inEffect?: (source: LocalSource<ProbeRow>) => void;
  // Called with the query by an `$effect` of the probe that reads it
  watch?: (query: Required<DataTableQuery>) => void;
}
// What the probe exports: the test's handoff
export interface ProbeHandoff {
  source(): LocalSource<ProbeRow>;
  // How many times `onerror` ran by the time the source was returned
  afterCreation(): number;
  setRows(list: readonly ProbeRow[]): void;
  touch(): void;
  push(row: ProbeRow): void;
}
