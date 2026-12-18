// Tests for screen-reader-tasks.ts: the real task table reads, and each rule that keeps a broken table from passing by
// checking nothing throws. The NVDA run itself is windows/nvda-tasks.ts, on a Windows runner only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  DRIVEN,
  oneAnnouncement,
  readTasks,
  words,
} from "./screen-reader-tasks.ts";

const DOC = readFileSync(
  new URL("../docs/screen-reader-tasks.md", import.meta.url),
  "utf8",
);
const IDS = Object.values(DRIVEN).flat();
/** A table of the driven rows, each `| Nn | p | t | k | `x` | s |  |`, with `bend` replacing the row of its id. */
const table = (bend: Record<string, string> = {}): string =>
  IDS.map((id) => bend[id] ?? `| ${id} | p | t | k | \`x\` | s |  |`).join(
    "\n",
  );

test("the task table of docs/screen-reader-tasks.md reads: every driven row, each with a phrase, N15 and N27 marked in Firefox only (#753, #1714)", () => {
  const tasks = readTasks(DOC);
  assert.deepEqual([...tasks.keys()], IDS);
  assert.deepEqual(tasks.get("N2"), {
    phrases: ["row 1", "column 1", "Name"],
    skip: null,
    browser: null,
  });
  const marked: Record<string, [string, string | null]> = {
    N15: ["not run in Firefox: #753", "firefox"],
    N27: ["not run in Firefox: #1714", "firefox"],
  };
  for (const [id, task] of tasks) {
    assert.ok(task.phrases.length, id);
    const [skip, browser] = marked[id] ?? [null, null];
    assert.equal(task.skip, skip, id);
    assert.equal(task.browser, browser, id);
  }
});
test("a row may be marked not run with its issue; every other mark, and every row marked, throws", () => {
  assert.equal(
    readTasks(
      table({ N3: "| N3 | p | t | k | `x` | s | not run: #414 |" }),
    ).get("N3")?.skip,
    "not run: #414",
  );
  // A mark may hold in one browser only: the row runs in the others. Its browser is the Playwright project's name
  for (const [name, project] of [
    ["Firefox", "firefox"],
    ["Chrome", "chrome"],
    ["Edge", "msedge"],
  ])
    assert.deepEqual(
      readTasks(
        table({
          N3: `| N3 | p | t | k | \`x\` | s | not run in ${name}: #414 |`,
        }),
      ).get("N3"),
      { phrases: ["x"], skip: `not run in ${name}: #414`, browser: project },
    );
  // A name the table does not list throws, also one every object answers to
  for (const name of ["Safari", "constructor", "toString"])
    assert.throws(
      () =>
        readTasks(
          table({
            N3: `| N3 | p | t | k | \`x\` | s | not run in ${name}: #414 |`,
          }),
        ),
      new RegExp(`N3: the mark "not run in ${name}: #414"`),
      name,
    );
  assert.throws(
    () => readTasks(table({ N3: "| N3 | p | t | k | `x` | s | skip |" })),
    /N3: the mark "skip"/,
  );
  assert.throws(
    () => readTasks(table({ N3: "| N3 | p | t | k | `x` | s | not run |" })),
    /N3: the mark/,
  );
  const allMarked = Object.fromEntries(
    IDS.map((id) => [id, `| ${id} | p | t | k | \`x\` | s | not run: #1 |`]),
  );
  assert.throws(() => readTasks(table(allMarked)), /every row is marked/);
  // So does every row marked in one browser, or marked in every browser in part and in that one for the rest
  const firefox = (id: string) =>
    `| ${id} | p | t | k | \`x\` | s | not run in Firefox: #1 |`;
  assert.throws(
    () =>
      readTasks(table(Object.fromEntries(IDS.map((id) => [id, firefox(id)])))),
    /every row is marked not run in firefox/,
  );
  assert.throws(
    () =>
      readTasks(
        table({
          ...Object.fromEntries(IDS.map((id) => [id, firefox(id)])),
          N1: "| N1 | p | t | k | `x` | s | not run: #1 |",
        }),
      ),
    /every row is marked not run in firefox/,
  );
  // One row left to run in each browser is enough
  assert.equal(
    readTasks(
      table({
        ...Object.fromEntries(IDS.map((id) => [id, firefox(id)])),
        N1: "| N1 | p | t | k | `x` | s |  |",
      }),
    ).size,
    IDS.length,
  );
});
test("a row without a phrase, with text outside backticks, with another cell count, a second row of an id, or ids other than the driven ones throws", () => {
  assert.throws(
    () => readTasks(table({ N5: "| N5 | p | t | k |  | s |  |" })),
    /N5: no phrase/,
  );
  // a phrase whose backticks a doc edit lost would otherwise stop being checked
  for (const cell of ["x", "`x` y", "`x`, `y`"])
    assert.throws(
      () => readTasks(table({ N5: `| N5 | p | t | k | ${cell} | s |  |` })),
      /N5: text outside backticks/,
      cell,
    );
  assert.throws(
    () => readTasks(table({ N5: "| N5 | p | t | k | `x` | s |" })),
    /N5: not 7 cells/,
  );
  assert.throws(
    () => readTasks(`${table()}\n| N5 | p | t | k | \`y\` | s |  |`),
    /N5: a second row/,
  );
  assert.throws(
    () => readTasks(`${table()}\n| N99 | p | t | k | \`y\` | s |  |`),
    /the table has N1,.*N99, the test drives/,
  );
  assert.throws(
    () => readTasks(table({ N19: "" })),
    /the table has N1,.*N18,N20,.*N51, the test drives/,
  );
});
test("a phrase matches on word boundaries only, with its punctuation as written", () => {
  assert.match("out of caption, row 1, column 1, Name", words("row 1"));
  assert.doesNotMatch("row 10, Item 09", words("row 1"));
  assert.doesNotMatch("Page 10, button", words("Page 1"));
  assert.doesNotMatch("Rename, button", words("Name"));
  assert.match(
    "Code, button, sorted ascending. Shift+click, Shift+Enter",
    words("sorted ascending. Shift+click"),
  );
  assert.doesNotMatch(
    "sorted ascending, Shift+click",
    words("sorted ascending. Shift+click"),
  );
  assert.match("Ein Bär", words("Bär"));
  assert.doesNotMatch("Bären", words("Bär"));
});

test("the focus step's Ctrl+Home is one announcement, unless the step's keys ran late after it (#738)", () => {
  // Each page's phrase as NVDA spoke it in all 269 green focus steps of the #730 proof runs (270 steps, one red), in
  // all three browsers
  assert.ok(oneAnnouncement("heading, level 1, Pager"));
  assert.ok(oneAnnouncement("button, Export"));
  assert.ok(
    oneAnnouncement("out of table, out of region, heading, level 1, Sort"),
  );
  // Firefox, run 48384785752: the late Tab's focus, 162 ms after Ctrl+Home's phrase, in the same capture
  assert.ok(
    !oneAnnouncement(
      "heading, level 1, Pager. Items pages, navigation landmark, First page, button, unavailable",
    ),
  );
  assert.ok(!oneAnnouncement(""));
});
