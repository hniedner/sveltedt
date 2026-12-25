// The column map and the query the first-page page and its server load share, so the server fetches the page the
// helper would ask for. Entry i is the server's column i; `id` names the table column it serves.
import type {
  ConnectionColumn,
  ConnectionQuery,
} from "@coding_doc/sveltedt/connection";

export const map: ConnectionColumn[] = [
  { data: "id", name: "id" },
  { data: "name", name: "name", id: "name" },
];
export const query: ConnectionQuery = { limit: 5 };
// The fields of a row that go into the page
export const fields = ["id", "name"];
