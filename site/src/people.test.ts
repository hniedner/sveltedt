// @vitest-environment node
import { createLocalQuery } from "@coding_doc/sveltedt/query";
import { beforeAll, describe, expect, it } from "vitest";
import { peopleQuery } from "../../test/people-request.ts";
import { syntheticRows, type Person } from "./dataset.ts";
import { answerPeople, type PeopleRow } from "./people.ts";
import { OFFICES, POSITIONS } from "./staff.ts";

// The people handler's tests (spec/site.md, section 7, API-06 to API-09). The 50,000 rows are built once for the file;
// the request is P of test/people-request.ts, written out because the helper's request builder is not exported.
let rows: readonly Person[];
beforeAll(() => {
  rows = syntheticRows(50_000);
});

// The seven keys of a row of the answer, with the dataset row's values
const shown = (row: Person): PeopleRow => ({
  id: row.id,
  name: row.name,
  position: row.position,
  office: row.office,
  age: row.age,
  start: row.start,
  salary: row.salary,
});

// The answer's body, failing the test when the handler refused
function bodyOf(query: URLSearchParams) {
  const answer = answerPeople(query);
  expect(answer.status).toBe(200);
  if (answer.status !== 200) throw new Error("unreachable: status is 200");
  return answer.body;
}

const idsFrom = (first: number, last: number): string[] =>
  Array.from(
    { length: last - first + 1 },
    (_, i) => `p${String(first + i).padStart(6, "0")}`,
  );

// @spec("API-06")
describe("API-06", () => {
  it.each([
    ["P as is", {}, idsFrom(1, 10)],
    [
      "start=49000, length=1000: page 50 at 1000 rows per page",
      { start: "49000", length: "1000" },
      idsFrom(49_001, 50_000),
    ],
    ["start=50000", { start: "50000" }, []],
  ])("answers %s with 200, the counts and its rows", (_row, changes, ids) => {
    const body = bodyOf(peopleQuery(changes));
    expect(body.draw).toBe(1);
    expect(body.recordsTotal).toBe(50_000);
    expect(body.recordsFiltered).toBe(50_000);
    expect(body.data.map((row) => row.id)).toEqual(ids);
  });

  // Exactly the seven keys, with the dataset row's values (toEqual would pass a row with extra keys that are undefined,
  // so the keys are compared too)
  it("answers each row as exactly the seven keys of the dataset row", () => {
    const { data } = bodyOf(peopleQuery({ length: "1000" }));
    expect(data).toEqual(rows.slice(0, 1000).map(shown));
    for (const row of data)
      expect(Object.keys(row).sort()).toEqual([
        "age",
        "id",
        "name",
        "office",
        "position",
        "salary",
        "start",
      ]);
  });
});

// The expected order, computed here and not by the query function: text by Intl.Collator("en"), numbers by value, ISO
// dates as text, a descending key by the reversed comparison; rows equal on every key in the dataset's order, reversed
// when the first entry is descending (LOCAL-13, LOCAL-14), told by their ids, which are the dataset's order padded
const collator = new Intl.Collator("en");
const KEYS = ["name", "position", "office", "age", "start", "salary"] as const;
function compareOn(column: number, a: Person, b: Person): number {
  const key = KEYS[column];
  if (key === "age" || key === "salary") return a[key] - b[key];
  if (key === "start")
    return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
  return collator.compare(a[key], b[key]);
}
const orderedBy = (entries: readonly (readonly [number, "asc" | "desc"])[]) =>
  rows.toSorted((a, b) => {
    for (const [column, dir] of entries) {
      const result = compareOn(column, a, b);
      if (result !== 0) return dir === "asc" ? result : -result;
    }
    const tie = a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    return entries[0]?.[1] === "desc" ? -tie : tie;
  });
const order = (i: number, column: number, dir: string) => ({
  [`order[${String(i)}][column]`]: String(column),
  [`order[${String(i)}][dir]`]: dir,
});

// @spec("API-07")
describe("API-07", () => {
  // Each row names its expected page as a function, so the sort runs when the test does, after the rows are built
  const byOffice = () =>
    orderedBy([
      [2, "asc"],
      [5, "desc"],
    ]);
  it.each([
    [
      "name ascending",
      order(0, 0, "asc"),
      () => orderedBy([[0, "asc"]]).slice(0, 10),
    ],
    [
      "age descending (70 first)",
      order(0, 3, "desc"),
      () => orderedBy([[3, "desc"]]).slice(0, 10),
    ],
    [
      "office, then salary descending",
      { ...order(0, 2, "asc"), ...order(1, 5, "desc") },
      () => byOffice().slice(0, 10),
    ],
    [
      "start date ascending, the last 10 rows",
      { ...order(0, 4, "asc"), start: "49990" },
      () => orderedBy([[4, "asc"]]).slice(49_990),
    ],
    [
      "the dataset's order, age sent as not orderable",
      { ...order(0, 3, "asc"), "columns[3][orderable]": "false" },
      () => rows.slice(0, 10),
    ],
  ])("orders by %s", (_row, changes, expected) => {
    const { data } = bodyOf(peopleQuery(changes));
    expect(data).toEqual(expected().map(shown));
  });

  // The precondition that makes the third row able to fail: without its second entry the first rows differ
  it("has a first page that the second entry of the office row changes", () => {
    const officeOnly = orderedBy([[2, "asc"]]).slice(0, 10);
    expect(officeOnly.map((row) => row.id)).not.toEqual(
      byOffice()
        .slice(0, 10)
        .map((row) => row.id),
    );
  });
});

// The expected answer of a search: the query function over the same rows and the six columns, so the test is about what
// the handler hands it
const query = createLocalQuery({
  rows: syntheticRows(50_000),
  columns: {
    name: {},
    position: {},
    office: {},
    age: { type: "number" },
    start: { type: "date" },
    salary: { type: "number" },
  },
  locale: "en",
});
const OFFICE = OFFICES[5];
const POSITION = POSITIONS[1];

// @spec("API-08")
describe("API-08", () => {
  it.each([
    ["an office name", OFFICE],
    [
      "that office in upper case, a space and a position name",
      `${OFFICE.toUpperCase()} ${POSITION}`,
    ],
    ["a word no row holds", "zzzqqq"],
    ["an empty search", ""],
  ])("keeps the rows the query function keeps for %s", (_row, search) => {
    const expected = query({ search, limit: 10 });
    const body = bodyOf(peopleQuery({ "search[value]": search }));
    expect(body.recordsTotal).toBe(50_000);
    expect(body.recordsFiltered).toBe(expected.total);
    expect(body.data).toEqual(expected.rows.map(shown));
  });

  // The precondition that makes the rows above meaningful: a word that keeps some rows but not all
  it("has an office word and a pair of words that keep some rows and not all", () => {
    for (const search of [OFFICE, `${OFFICE.toUpperCase()} ${POSITION}`]) {
      const { total } = query({ search, limit: 10 });
      expect(total).toBeGreaterThan(0);
      expect(total).toBeLessThan(50_000);
    }
  });
});

const letters = (count: number): string => "q".repeat(count);

// @spec("API-09")
describe("API-09", () => {
  const one = { ...order(0, 0, "asc") };
  // Each row: the refused request, and the request beside it that differs only in the refused part and gets 200 (P
  // itself unless the row needs an order entry), so a handler that refuses everything fails every row
  it.each([
    ["draw removed", peopleQuery({ draw: null }), peopleQuery()],
    ["start=-1", peopleQuery({ start: "-1" }), peopleQuery()],
    ["length=0", peopleQuery({ length: "0" }), peopleQuery()],
    ["length=1001", peopleQuery({ length: "1001" }), peopleQuery()],
    ["length=-1", peopleQuery({ length: "-1" }), peopleQuery()],
    [
      "order[0] column 6 asc",
      peopleQuery(order(0, 6, "asc")),
      peopleQuery(order(0, 5, "asc")),
    ],
    [
      "order[0] dir ASC on column 0",
      peopleQuery(order(0, 0, "ASC")),
      peopleQuery(one),
    ],
    [
      "order[0][column]=0 alone",
      peopleQuery({ "order[0][column]": "0" }),
      peopleQuery(one),
    ],
    [
      "order[0] and order[1] both on column 3",
      peopleQuery({ ...order(0, 3, "asc"), ...order(1, 3, "desc") }),
      peopleQuery({ ...order(0, 3, "asc"), ...order(1, 4, "desc") }),
    ],
    [
      "order[1] and no order[0]",
      peopleQuery(order(1, 0, "asc")),
      peopleQuery({ ...one, ...order(1, 1, "asc") }),
    ],
    [
      "order[6] and no order[5]",
      peopleQuery(order(6, 0, "asc")),
      peopleQuery(one),
    ],
    [
      "search[regex]=true",
      peopleQuery({ "search[regex]": "true" }),
      peopleQuery(),
    ],
    [
      "search[value] of 256 letters",
      peopleQuery({ "search[value]": letters(256) }),
      peopleQuery({ "search[value]": letters(255) }),
    ],
    [
      "search[value] of 256 code points outside the BMP",
      peopleQuery({ "search[value]": "\u{1F600}".repeat(256) }),
      peopleQuery({ "search[value]": "\u{1F600}".repeat(255) }),
    ],
    [
      "columns[2][search][value]=Tokyo",
      peopleQuery({ "columns[2][search][value]": "Tokyo" }),
      peopleQuery(),
    ],
    [
      "search[value] sent twice",
      peopleQuery({}, [["search[value]", "a"]]),
      peopleQuery(),
    ],
    [
      "columns[0][orderable] sent twice",
      peopleQuery({}, [["columns[0][orderable]", "true"]]),
      peopleQuery(),
    ],
  ])("refuses %s with 400 and no body", (_row, refused, allowed) => {
    expect(answerPeople(allowed).status).toBe(200);
    expect(answerPeople(refused)).toEqual({ status: 400 });
  });

  it.each([
    ["255 letters no row holds", letters(255)],
    ["255 code points outside the BMP no row holds", "\u{1F600}".repeat(255)],
  ])("answers a search[value] of %s with 200 and no rows", (_row, search) => {
    const body = bodyOf(peopleQuery({ "search[value]": search }));
    expect(body.recordsFiltered).toBe(0);
    expect(body.data).toEqual([]);
  });
});
