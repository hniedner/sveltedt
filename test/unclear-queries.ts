// Fields of a query that a plain JavaScript page can pass and that would count as none
type Row = [
  row: string,
  query: Readonly<Record<string, unknown>>,
  field: string,
];
const rows = (list: [string, object, string][]): Row[] =>
  list.map(([row, query, field]) => [row, { ...query, limit: 10 }, field]);

// Filters that cannot be read: read as none they show more rows, so createLocalQuery, createLocalSource,
// createConnectionRequest and createConnection alike refuse them. The first value is a valid filter's record in the
// wrong container
const valid = { id: { kind: "text", text: "a" } };
class Filters {
  id = valid.id;
}
export const UNCLEAR = rows([
  ["filters in a Map", { filters: new Map(Object.entries(valid)) }, "filters"],
  ["filters in a Set", { filters: new Set([valid.id]) }, "filters"],
  // A forgotten `await`
  ["a promise of filters", { filters: Promise.resolve(valid) }, "filters"],
  [
    "the address's parameters as filters",
    { filters: new URLSearchParams("id=a") },
    "filters",
  ],
  ["a date as filters", { filters: new Date(0) }, "filters"],
  ["inherited filters", { filters: Object.create(valid) as object }, "filters"],
  [
    "filters inherited from an object without a prototype",
    {
      filters: Object.create(
        Object.assign(Object.create(null) as object, valid),
      ) as object,
    },
    "filters",
  ],
  ["filters of a class", { filters: new Filters() }, "filters"],
  // "Unknown" or "failed to load", from a database or a JSON text
  ["null filters", { filters: null }, "filters"],
]);

// None by a null, as a database or a parsed address gives it: the helpers read it as left out, as they always did;
// createLocalQuery, which answers what a client sent, never did
export const NULLS = rows([
  ["a null search", { search: null }, "search"],
  ["a null sort", { sort: null }, "sort"],
  ["a null offset", { offset: null }, "offset"],
]);
