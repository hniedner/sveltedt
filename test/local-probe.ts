import type {
  LocalSource,
  LocalSourceOptions,
} from "../src/lib/local/source.svelte.ts";
import type { DataTableQuery } from "../src/lib/types.ts";

// The types of test/LocalSourceProbe.svelte, in a .ts file so the typed lint rules can see them

export interface ProbeRow {
  id: unknown;
}
export interface ProbeOptions {
  query?: DataTableQuery;
  locale?: string;
  // Not given: the source writes the failure to console.error
  onerror?: LocalSourceOptions<ProbeRow>["onerror"];
  // What `rows` returns of the probe's list; it runs again whenever the list or `touch` changes
  rows?: (list: readonly ProbeRow[]) => readonly ProbeRow[];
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
