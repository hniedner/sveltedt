// DOC-07 to DOC-09: the migration guide from DataTables gives every entry of the snapshot of
// DataTables' reference index (core and the extensions it holds) and every departure once, answered or listed as not
// answered yet, and the snapshot holds DataTables' licence notice with each extension's copyright line, its six core
// kinds and no empty or repeated kind.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface MigrationInput {
  /** docs/datatables-index.md */
  snapshot: string;
  /** docs/guides/migrate-from-datatables.md */
  guide: string;
  /** docs/departures.md */
  departures: string;
  /** docs/not-yet.md */
  notYet: string;
}

/** The core kinds every snapshot holds; each other `## ` section of the snapshot is an extension's kind. */
export const KINDS = [
  "Options",
  "Features",
  "Events",
  "Sent parameters",
  "Returned data",
  "API",
] as const;
const SORTS = ["equivalent", "departure", "open"];
const NOT_ANSWERED = "Not answered yet";
const NAME = /`([^`]+)`/g;
const DEP_ID = /\bDEP-\d+\b/g;
const ITEM = /^\s*[-*+] /;

/** The body of each section whose heading has `level` hashes, by its heading text; a repeated heading keeps its
 * first section and gives a finding, starting with `id`, about `where`. */
function sections(
  text: string,
  level: 2 | 3,
  id: string,
  where: string,
  findings: string[],
): Map<string, string> {
  const hashes = "#".repeat(level);
  const found = new Map<string, string>();
  for (const part of text.split(level === 2 ? /^## /m : /^### /m).slice(1)) {
    const end = part.indexOf("\n");
    const heading = (end < 0 ? part : part.slice(0, end)).trim();
    if (found.has(heading))
      findings.push(`${id}: ${where}: "${hashes} ${heading}" is repeated`);
    else found.set(heading, end < 0 ? "" : part.slice(end + 1));
  }
  return found;
}

/** The first cell of each table row of a text, trimmed. */
function firstCells(text: string): string[] {
  return text
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => (line.split("|")[1] ?? "").trim());
}

/** The names in the first cell of each table row of a section. */
function answered(section: string, pattern: RegExp): string[] {
  return firstCells(section)
    .flatMap((cell) => [...cell.matchAll(pattern)])
    .map((m) => m[1] ?? m[0]);
}

/** Each list item of a section, nested ones included, its continuation lines (indented, no marker) joined to it. */
function items(section: string): string[] {
  const found: string[] = [];
  let open = false;
  for (const line of section.split("\n"))
    if (ITEM.test(line)) {
      found.push(line);
      open = true;
    } else if (open && /^\s+\S/.test(line))
      found[found.length - 1] += ` ${line.trim()}`;
    else open = false;
  return found;
}

/**
 * A finding for each name listed more than once in `entries`, for each not given exactly once in `given`, and for each
 * given name that is no entry.
 */
function compare(
  label: string,
  entries: readonly string[],
  given: readonly string[],
  quote: (name: string) => string,
  unknown: string,
): string[] {
  const count = new Map<string, number>();
  for (const name of given) count.set(name, (count.get(name) ?? 0) + 1);
  const known = new Set(entries);
  const findings: string[] = [];
  const listed = new Map<string, number>();
  for (const name of entries) listed.set(name, (listed.get(name) ?? 0) + 1);
  for (const [name, n] of listed)
    if (n > 1) findings.push(`${label}: ${quote(name)} is listed ${n} times`);
  for (const name of known) {
    const n = count.get(name) ?? 0;
    if (n === 0)
      findings.push(
        `${label}: ${quote(name)} is given neither as an answer nor as not answered yet`,
      );
    else if (n > 1)
      findings.push(`${label}: ${quote(name)} is given ${n} times`);
  }
  for (const name of count.keys())
    if (!known.has(name)) findings.push(`${label}: ${quote(name)} ${unknown}`);
  return findings;
}

/**
 * The departure ids of the departure list: a row's first cell of DEP- and two or more digits. A first cell that starts
 * with DEP- and is no such id is a finding (DOC-08), so a typed id is not passed over in silence.
 */
function departuresOf(text: string, findings: string[]): string[] {
  const departures: string[] = [];
  for (const cell of firstCells(text))
    if (/^DEP-\d{2,}$/.test(cell)) departures.push(cell);
    else if (cell.startsWith("DEP-"))
      findings.push(
        `DOC-08: Departures: the row "${cell}" has no departure id (DEP- and two or more digits)`,
      );
  return departures;
}

/** The entries of a kind's snapshot section; a finding (DOC-09) for each of its list items that is no entry. */
function entriesOf(
  kind: string,
  section: string,
  findings: string[],
): string[] {
  const entries: string[] = [];
  for (const line of items(section)) {
    const name = /^- `([^`]+)`$/.exec(line.trimEnd())?.[1];
    if (name) entries.push(name);
    else
      findings.push(
        `DOC-09: ${kind}: the snapshot's line "${line.slice(0, 60)}" is no entry`,
      );
  }
  return entries;
}

/** The names of a kind's list not answered yet; a finding (DOC-07) for each item without a sort word. */
function unansweredOf(
  kind: string,
  list: string,
  findings: string[],
): string[] {
  const names: string[] = [];
  for (const item of items(list)) {
    const sort = /^\s*[-*+] (\w+):/.exec(item)?.[1];
    if (!sort || !SORTS.includes(sort))
      findings.push(
        `DOC-07: ${kind}: the item "${item.trim().slice(0, 60)}" starts with none of equivalent:, departure:, open:`,
      );
    names.push(...[...item.matchAll(NAME)].map((m) => m[1] ?? ""));
  }
  return names;
}

/** DOC-07 to DOC-09's findings; none means the guide, the snapshot and the departure list hold. */
export function migration(input: MigrationInput): string[] {
  const findings: string[] = [];
  const snapshot = sections(
    input.snapshot,
    2,
    "DOC-09",
    "docs/datatables-index.md",
    findings,
  );
  const guide = sections(input.guide, 2, "DOC-07", "migration guide", findings);
  const gaps = sections(
    guide.get(NOT_ANSWERED) ?? "",
    3,
    "DOC-07",
    `migration guide, under "## ${NOT_ANSWERED}"`,
    findings,
  );
  const kinds = [...new Set([...KINDS, ...snapshot.keys()])];
  for (const heading of gaps.keys())
    if (heading !== "Departures" && !kinds.includes(heading))
      findings.push(
        `DOC-07: migration guide: "### ${heading}" under "## ${NOT_ANSWERED}" is no kind of the snapshot`,
      );
  for (const phrase of ["Permission is hereby granted", "SpryMedia"])
    if (!input.snapshot.includes(phrase))
      findings.push(
        `DOC-09: docs/datatables-index.md: DataTables' MIT licence notice lacks "${phrase}"`,
      );
  const extensions = new Set(
    [...snapshot.keys()].flatMap((h) =>
      h.includes(": ") ? [h.slice(0, h.indexOf(": "))] : [],
    ),
  );
  for (const ext of extensions)
    if (!input.snapshot.includes(`${ext}: Copyright`))
      findings.push(
        `DOC-09: docs/datatables-index.md: the licence notice has no line "${ext}: Copyright"`,
      );
  let listed = 0;
  for (const kind of kinds) {
    const entries = entriesOf(kind, snapshot.get(kind) ?? "", findings);
    if (!entries.length) {
      findings.push(
        `DOC-09: docs/datatables-index.md: no "## ${kind}" section with an entry`,
      );
      continue;
    }
    const answers = guide.get(kind);
    const list = gaps.get(kind);
    if (answers === undefined)
      findings.push(`DOC-07: migration guide: no "## ${kind}" section`);
    if (list === undefined)
      findings.push(
        `DOC-07: migration guide: no "### ${kind}" under "## ${NOT_ANSWERED}"`,
      );
    const unanswered = unansweredOf(kind, list ?? "", findings);
    listed += unanswered.length;
    findings.push(
      ...compare(
        `DOC-07: ${kind}`,
        entries,
        [...answered(answers ?? "", NAME), ...unanswered],
        (n) => `\`${n}\``,
        `is no entry of the snapshot's ${kind}`,
      ),
    );
  }
  if (listed && !/\bPRD-D8\b/.test(input.notYet))
    findings.push(
      `DOC-07: docs/not-yet.md: names no PRD-D8 while ${listed} entries are not answered yet`,
    );
  const departures = departuresOf(input.departures, findings);
  findings.push(
    ...compare(
      "DOC-08: Departures",
      departures,
      [
        ...answered(guide.get("Departures") ?? "", DEP_ID),
        ...items(gaps.get("Departures") ?? "").flatMap(
          (item) => item.match(DEP_ID) ?? [],
        ),
      ],
      (id) => id,
      "is no departure of docs/departures.md",
    ),
  );
  return findings;
}

/** The real repository's four documents. */
export function repoInput(root: string): MigrationInput {
  const read = (file: string): string => readFileSync(join(root, file), "utf8");
  return {
    snapshot: read("docs/datatables-index.md"),
    guide: read("docs/guides/migrate-from-datatables.md"),
    departures: read("docs/departures.md"),
    notYet: read("docs/not-yet.md"),
  };
}
