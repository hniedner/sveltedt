// @vitest-environment node
import { createLocalQuery } from "@coding_doc/sveltedt/query";
import { beforeAll, describe, expect, it } from "vitest";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { COLUMNS, P, peopleQuery } from "../../test/people-request.ts";
import { syntheticRows, type Person } from "./dataset.ts";
import { answerPeople, type PeopleRow } from "./people.ts";
import { LAST, OFFICES, POSITIONS } from "./staff.ts";

// The people handler's tests (API-06 to API-09). The expected answer of a search is the query function's over the same
// rows and the six columns, so a test is about what the handler hands it. The request is P of test/people-request.ts,
// written out and checked against the package's own request builder below.

// The 50,000 rows, built once for the file's tests, and the query function over them; the handler builds its own when
// it is imported
let rows: readonly Person[];
let query: ReturnType<typeof createLocalQuery<Person>>;
beforeAll(() => {
  rows = syntheticRows(50_000);
  query = createLocalQuery({
    rows,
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
});

// P, written out, is the request the package's builder gives for the six columns and `{ limit: 10 }`
it("P equals createConnectionRequest's request for the people columns", () => {
  const columns = COLUMNS.map((name) => ({ data: name, name, id: name }));
  expect([...createConnectionRequest({ columns }, { limit: 10 })]).toEqual(P);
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
    ["P as is", {}, idsFrom(1, 10), 1],
    ["length=1", { length: "1" }, idsFrom(1, 1), 1],
    [
      "start=49000, length=1000: page 50 at 1000 rows per page",
      { start: "49000", length: "1000" },
      idsFrom(49_001, 50_000),
      1,
    ],
    ["start=50000", { start: "50000" }, [], 1],
    ["start=9007199254740991", { start: "9007199254740991" }, [], 1],
    ["draw=7", { draw: "7" }, idsFrom(1, 10), 7],
  ])(
    "answers %s with 200, the counts and its rows",
    (_row, changes, ids, draw) => {
      const body = bodyOf(peopleQuery(changes));
      expect(body.draw).toBe(draw);
      expect(body.recordsTotal).toBe(50_000);
      expect(body.recordsFiltered).toBe(50_000);
      expect(body.data.map((row) => row.id)).toEqual(ids);
    },
  );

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
    [
      "the dataset's order, age's orderable sent as True, not the exact text",
      { ...order(0, 3, "asc"), "columns[3][orderable]": "True" },
      () => rows.slice(0, 10),
    ],
    [
      "the dataset's order, age's orderable key absent",
      { ...order(0, 3, "asc"), "columns[3][orderable]": null },
      () => rows.slice(0, 10),
    ],
    [
      "name ascending, ties in the dataset's order, a descending first entry skipped",
      {
        ...order(0, 3, "desc"),
        "columns[3][orderable]": "false",
        ...order(1, 0, "asc"),
      },
      () => orderedBy([[0, "asc"]]).slice(0, 10),
    ],
    [
      "age ascending, the column by its index and not by its data",
      { ...order(0, 3, "asc"), "columns[3][data]": "salary" },
      () => orderedBy([[3, "asc"]]).slice(0, 10),
    ],
    [
      "the dataset's order, order[01] being no key the handler reads",
      { "order[01][column]": "3", "order[01][dir]": "asc" },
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

const OFFICE = OFFICES[5];
const POSITION = POSITIONS[1];
// The words of the plain-filter rows: a salary's and an age's digits, a last name, a start month, an office, a position
const PLAIN = ["48000", "70", LAST[0], "2019-03", OFFICES[0], POSITIONS[0]];
const holds = (row: Person, key: (typeof KEYS)[number], word: string) =>
  String(row[key]).toLowerCase().includes(word.toLowerCase());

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

  // Computed without the query function: the rows any of whose six columns, as text in lower case, holds the word in
  // lower case. The words are ASCII with no space, so this plain test is the search's own rule for them (each word
  // occurs in a column's text, ignoring case and diacritics). Each column holds one of the words alone in some row
  // (the precondition below), so a search that leaves out any column keeps a different set.
  it.each(PLAIN)(
    "keeps the rows whose six columns hold %s, as a plain filter finds them",
    (word) => {
      const held = rows.filter((row) =>
        KEYS.some((key) => holds(row, key, word)),
      );
      const body = bodyOf(
        peopleQuery({ "search[value]": word, length: "1000" }),
      );
      expect(body.recordsFiltered).toBe(held.length);
      expect(body.data).toEqual(held.slice(0, 1000).map(shown));
    },
  );

  // The precondition of the rows above: for each column, some row holds one of the words in that column and in no other
  it.each(KEYS)("has a word some row holds in %s alone", (key) => {
    expect(
      PLAIN.some((word) =>
        rows.some(
          (row) =>
            holds(row, key, word) &&
            KEYS.every((other) => other === key || !holds(row, other, word)),
        ),
      ),
    ).toBe(true);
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
    ["start removed", peopleQuery({ start: null }), peopleQuery()],
    ["length removed", peopleQuery({ length: null }), peopleQuery()],
    ...(
      [
        ["draw", ""],
        ["draw", "1a"],
        ["draw", "0x1"],
        ["start", "-1"],
        ["start", "1.0"],
        ["start", "1.5"],
        ["start", " 1"],
        ["start", "+1"],
        ["start", "9007199254740992"],
        ["length", "0"],
        ["length", "1001"],
        ["length", "-1"],
        ["length", "1e1"],
      ] as const
    ).map(([key, value]): [string, URLSearchParams, URLSearchParams] => [
      `${key}=${JSON.stringify(value)}`,
      peopleQuery({ [key]: value }),
      peopleQuery(),
    ]),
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
    ...[0, 1, 2, 3, 4, 5].map(
      (c): [string, URLSearchParams, URLSearchParams] => [
        `columns[${String(c)}][search][value]=Tokyo`,
        peopleQuery({ [`columns[${String(c)}][search][value]`]: "Tokyo" }),
        peopleQuery(),
      ],
    ),
    ...(
      [
        ["draw", "2"],
        ["start", "0"],
        ["length", "0"],
        ["search[value]", "a"],
        ["search[regex]", "false"],
        ["columns[0][orderable]", "true"],
        ["columns[5][orderable]", "true"],
        ["columns[5][search][value]", ""],
      ] as const
    ).map(([key, value]): [string, URLSearchParams, URLSearchParams] => [
      `${key} sent twice`,
      peopleQuery({}, [[key, value]]),
      peopleQuery(),
    ]),
    [
      "order[0][column] sent twice",
      peopleQuery(one, [["order[0][column]", "0"]]),
      peopleQuery(one),
    ],
    [
      "order[0][dir] sent twice",
      peopleQuery(one, [["order[0][dir]", "asc"]]),
      peopleQuery(one),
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
