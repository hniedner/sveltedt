// The task table of docs/screen-reader-tasks.md (PRD-A5), read for windows/nvda-tasks.ts, which runs it with NVDA on a
// Windows runner only. Pure, with no screen-reader import, so its rules are tested on every machine
// (screen-reader-tasks.test.ts): a table it cannot read throws, so a broken table never passes by checking nothing.

/** The rows each test of windows/nvda-tasks.ts drives, in table order: each test ends by proving it handled exactly
 * these, so a dropped check cannot pass unseen. */
export const DRIVEN = {
  table: ["N1", "N2", "N3", "N4"],
  sort: ["N5", "N6", "N7"],
  pager: ["N8", "N9", "N10", "N11"],
  filters: ["N12", "N13", "N14", "N15", "N16", "N17", "N18", "N19"],
  local: ["N20", "N21"],
  slow: ["N22", "N23", "N24", "N25", "N26", "N27", "N28", "N29"],
  select: ["N30", "N31", "N32", "N33", "N34"],
  columns: ["N35", "N36", "N37", "N38", "N39", "N40"],
  rank: ["N41", "N42", "N43"],
  filterSpeech: ["N44", "N45", "N46", "N47", "N48", "N49", "N50"],
  columnFind: ["N51"],
} as const;

export interface Task {
  /** The phrases of the row's Phrases cell, each in backticks there. */
  phrases: string[];
  /** The row's mark, `not run: #N` or `not run in <browser>: #N`, or null when the row is checked. */
  skip: string | null;
  /** The Playwright project of the one browser the mark holds in, or null when it holds in every browser. */
  browser: string | null;
}

// The browsers a mark may name, as the table writes them, and their Playwright projects (windows/nvda-tasks.ts)
const BROWSERS = new Map([
  ["Firefox", "firefox"],
  ["Chrome", "chrome"],
  ["Edge", "msedge"],
]);

/** Row `id`'s Mark cell as the task's `skip` and `browser`; any other text than a mark throws. */
function readMark(id: string, mark: string): Pick<Task, "skip" | "browser"> {
  if (!mark) return { skip: null, browser: null };
  const parts = /^not run(?: in (\w+))?: #\d+$/.exec(mark);
  const named = parts?.[1];
  const browser = named === undefined ? null : BROWSERS.get(named);
  if (!parts || browser === undefined)
    throw new Error(
      `${id}: the mark "${mark}" is not "not run: #N" or "not run in Firefox|Chrome|Edge: #N"`,
    );
  return { skip: mark, browser };
}

/** The rows of the task table by id; the ids must be those of DRIVEN, in its order. */
export function readTasks(text: string): Map<string, Task> {
  const driven = Object.values(DRIVEN).flat();
  const tasks = new Map<string, Task>();
  for (const line of text.split("\n")) {
    // | Id | Page | Task | Keys | Phrases | Source | Mark |
    const cells = line.split("|").map((cell) => cell.trim());
    const id = cells[1] ?? "";
    if (!/^N\d+$/.test(id)) continue;
    if (cells.length !== 9) throw new Error(`${id}: not 7 cells`);
    if (tasks.has(id)) throw new Error(`${id}: a second row`);
    const cell = cells[5] ?? "";
    // a phrase whose backticks a doc edit lost would otherwise stop being checked
    if (cell.replace(/`[^`]+`/g, "").trim())
      throw new Error(`${id}: text outside backticks in the Phrases cell`);
    const phrases = [...cell.matchAll(/`([^`]+)`/g)].map(
      (match) => match[1] ?? "",
    );
    if (!phrases.length) throw new Error(`${id}: no phrase`);
    tasks.set(id, { phrases, ...readMark(id, cells[7] ?? "") });
  }
  const ids = [...tasks.keys()].join();
  if (ids !== driven.join())
    throw new Error(`the table has ${ids}, the test drives ${driven.join()}`);
  // Each browser must check a row: a run that skips every row would pass by checking nothing
  for (const project of [null, ...BROWSERS.values()])
    if (
      [...tasks.values()].every(
        (task) =>
          task.skip && (task.browser === null || task.browser === project),
      )
    )
      throw new Error(
        `every row is marked not run${project ? ` in ${project}` : ""}`,
      );
  return tasks;
}

/** A phrase on word boundaries: "row 1" does not match "row 10", "Name" not "Rename". */
export const words = (phrase: string): RegExp =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
    "u",
  );

/** Whether a capture heard one announcement: Guidepup joins the phrases of one capture with ". " (NVDA's own pieces of
 * a phrase are joined with ", "). Not for every phrase: a description NVDA speaks as sentences holds ". " too, as the
 * sort button's does; the focus step's Ctrl+Home reads a heading or a button, which never did (#738). */
export const oneAnnouncement = (said: string): boolean =>
  said.length > 0 && !said.includes(". ");
