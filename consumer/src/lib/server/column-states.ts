// The saved column states, by visitor: the value of a cookie the column-state page's load sets. Your application keys
// them by its signed-in user instead (from your authentication, `locals.user` after your hook, for example) and keeps
// them in its own database; a map in memory is lost when the server restarts.
import type { DataTableColumnState } from "@coding_doc/sveltedt";

export const VISITOR = "sdt-visitor";
export const states = new Map<string, DataTableColumnState>();
