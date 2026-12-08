// DOC-07 to DOC-09 of spec/package.md: the real repo passes, and each canary row gives its finding.
// Every row breaks the passing plant by one line (the `edit`); a finding is matched by the words it must hold.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { HERE } from "./gate-step.ts";
import { migration, repoInput } from "./check-migration.ts";
import type { MigrationInput } from "./check-migration.ts";

const ROOT = join(HERE, "..");

// @spec("DOC-07")
test("DOC-07: the real guide gives every entry of the snapshot once", () => {
  assert.deepEqual(migration(repoInput(ROOT)), []);
});

// @spec("DOC-08")
test("DOC-08: the real guide gives every departure once", () => {
  assert.deepEqual(migration(repoInput(ROOT)), []);
});

// @spec("DOC-09")
test("DOC-09: the real snapshot holds the notice and the five sections", () => {
  assert.deepEqual(migration(repoInput(ROOT)), []);
});

const KINDS = [
  "Options",
  "Features",
  "Events",
  "Sent parameters",
  "Returned data",
] as const;
type Kind = (typeof KINDS)[number];
type ByKind = Record<Kind, string[]>;

interface Plant {
  /** snapshot entries per kind */
  entries: ByKind;
  notice: string;
  /** first cells of the guide's answer rows per kind */
  answers: ByKind;
  /** list items (first lines, continuation lines after "\n  ") not answered yet per kind */
  open: ByKind;
  /** departures.md ids; the guide's first cells of `## Departures`; its `### Departures` items */
  departures: string[];
  depAnswers: string[];
  depOpen: string[];
  notYet: string;
  /** a kind's `## ` section left out of the guide, and its `### ` subsection heading */
  noSection?: Kind;
  noSubsection?: Kind;
  /** a kind's `## ` section left out of the snapshot */
  noSnapshotSection?: Kind;
}

const none = (): ByKind => ({
  Options: [],
  Features: [],
  Events: [],
  "Sent parameters": [],
  "Returned data": [],
});
const BASE: Plant = {
  entries: {
    Options: [
      "info",
      "paging",
      "language.info",
      "language.infoEmpty",
      "pageLength",
    ],
    Features: ["info", "paging"],
    Events: ["info"],
    "Sent parameters": ["draw", "columns[i][data]"],
    "Returned data": ["draw", "recordsTotal"],
  },
  notice:
    "Copyright SpryMedia. Permission is hereby granted, free of charge, to any person.",
  answers: {
    Options: [
      "`info`",
      "`paging`",
      "`language.info`, `language.infoEmpty`",
      "`pageLength`",
    ],
    Features: ["`info`", "`paging`"],
    Events: ["`info`"],
    "Sent parameters": ["`draw`", "`columns[i][data]`"],
    "Returned data": ["`draw`", "`recordsTotal`"],
  },
  open: none(),
  departures: ["DEP-01", "DEP-02", "DEP-03"],
  depAnswers: ["DEP-01", "DEP-02"],
  depOpen: ["- DEP-03: reason"],
  notYet: "# Not yet\n\n- PRD-D1: later\n",
};

const list = (items: string[]): string =>
  items.length ? `${items.join("\n")}\n` : "None.\n";
const table = (cells: string[]): string =>
  `| DataTables | SvelteDT |\n|---|---|\n${cells.map((c) => `| ${c} | answer |\n`).join("")}`;

/** The four documents of a plant. */
function render(p: Plant): MigrationInput {
  const snapshot =
    `# Index\n\n${p.notice}\n\n` +
    KINDS.filter((k) => k !== p.noSnapshotSection)
      .map(
        (k) =>
          `## ${k}\n\n${p.entries[k].map((n) => `- \`${n}\`\n`).join("")}\n`,
      )
      .join("");
  const guide =
    `# Migrate\n\n` +
    KINDS.filter((k) => k !== p.noSection)
      .map((k) => `## ${k}\n\n${table(p.answers[k])}\n`)
      .join("") +
    `## Departures\n\n${table(p.depAnswers)}\n## Not answered yet\n\n` +
    [...KINDS, "Departures" as const]
      .filter((k) => k !== p.noSubsection)
      .map(
        (k) =>
          `### ${k}\n\n${list(k === "Departures" ? p.depOpen : p.open[k])}\n`,
      )
      .join("");
  const departures =
    `# Departures\n\n| ID | Departure |\n|---|---|\n` +
    p.departures.map((id) => `| ${id} | text |\n`).join("") +
    `\nDEP-04 was withdrawn.\n`;
  return { snapshot, guide, departures, notYet: p.notYet };
}

const without = (items: string[], item: string): string[] =>
  items.filter((i) => i !== item);
const PRD_D8 = "# Not yet\n\n- PRD-D8: the guide is partial\n";

/** `want`: one group of words per finding; each finding holds its whole group. */
function check(p: Plant, want: string[][]): void {
  const findings = migration(render(p));
  assert.equal(findings.length, want.length, findings.join("\n"));
  for (const words of want) {
    assert.ok(
      findings.some((f) => words.every((w) => f.includes(w))),
      `no finding holds ${words.join(" + ")} in:\n${findings.join("\n")}`,
    );
  }
}

interface Row {
  row: string;
  edit: (p: Plant) => void;
  want: string[][];
}

const DOC07: Row[] = [
  { row: "none", edit: () => {}, want: [] },
  {
    row: "an option's answer row removed",
    edit: (p) =>
      (p.answers.Options = without(p.answers.Options, "`pageLength`")),
    want: [["pageLength", "Options"]],
  },
  {
    row: "an answered option also listed as not answered yet",
    edit: (p) => {
      p.open.Options = ["- open: `info`"];
      p.notYet = PRD_D8;
    },
    want: [["info", "Options"]],
  },
  {
    row: "the same name in two answer rows of one kind",
    edit: (p) => p.answers.Options.push("`pageLength`"),
    want: [["pageLength", "Options"]],
  },
  {
    row: "an answer row naming pagingg, no entry of Options, added",
    edit: (p) => p.answers.Options.push("`pagingg`"),
    want: [["pagingg", "Options"]],
  },
  {
    row: "info answered under Options only, its Features and Events rows removed",
    edit: (p) => {
      p.answers.Features = ["`paging`"];
      p.answers.Events = [];
    },
    want: [
      ["info", "Features"],
      ["info", "Events"],
    ],
  },
  {
    row: "paging given under Features only, its Options row removed",
    edit: (p) => (p.answers.Options = without(p.answers.Options, "`paging`")),
    want: [["paging", "Options"]],
  },
  {
    row: "draw answered under Sent parameters only",
    edit: (p) =>
      (p.answers["Returned data"] = without(
        p.answers["Returned data"],
        "`draw`",
      )),
    want: [["draw", "Returned data"]],
  },
  {
    row: "a first cell holding two answered options, their two rows removed",
    edit: (p) =>
      (p.answers.Options = [
        "`info`, `paging`",
        "`language.info`, `language.infoEmpty`",
        "`pageLength`",
      ]),
    want: [],
  },
  {
    row: "an option's name moved from the first cell to the second",
    edit: (p) =>
      (p.answers.Options = p.answers.Options.map((c) =>
        c === "`paging`" ? "answer | `paging`" : c,
      )),
    want: [["paging", "Options"]],
  },
  {
    row: "a list item starting `- maybe:`",
    edit: (p) => (p.open.Options = ["- maybe: later"]),
    want: [["maybe"]],
  },
  {
    row: "the guide's `## Events` section removed, its names listed as not answered yet",
    edit: (p) => {
      p.noSection = "Events";
      p.open.Events = ["- open: `info`"];
      p.notYet = PRD_D8;
    },
    want: [["## Events"]],
  },
  {
    row: "the guide's `### Features` heading removed, no feature left in its list",
    edit: (p) => (p.noSubsection = "Features"),
    want: [["### Features"]],
  },
  {
    row: "a name listed as not answered yet, and the page does not name PRD-D8",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`pageLength`");
      p.open.Options = ["- open: `pageLength`"];
    },
    want: [["PRD-D8"]],
  },
  {
    row: "a name listed, the page naming PRD-D80 and XPRD-D8, not PRD-D8 as a whole word",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`pageLength`");
      p.open.Options = ["- open: `pageLength`"];
      p.notYet = "PRD-D80 and XPRD-D8\n";
    },
    want: [["PRD-D8"]],
  },
  {
    row: "nothing listed as not answered yet, and the page does not name PRD-D8",
    edit: (p) => (p.notYet = "# Not yet\n"),
    want: [],
  },
  {
    row: "names listed with each of the three sort words, the page naming PRD-D8",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`pageLength`");
      p.answers.Events = [];
      p.answers["Returned data"] = ["`recordsTotal`"];
      p.open.Options = ["- equivalent: `pageLength`"];
      p.open.Events = ["- departure: `info`"];
      p.open["Returned data"] = ["- open: `draw`"];
      p.notYet = PRD_D8;
    },
    want: [],
  },
  {
    row: "a name in a list item's continuation line, the item's first line holding none",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`pageLength`");
      p.open.Options = ["- open:\n  `pageLength`"];
      p.notYet = PRD_D8;
    },
    want: [],
  },
];

const DOC08: Row[] = [
  {
    row: "DEP-01 and DEP-02 answered, DEP-03 listed",
    edit: () => {},
    want: [],
  },
  {
    row: "DEP-03 neither answered nor listed",
    edit: (p) => (p.depOpen = []),
    want: [["DEP-03"]],
  },
  {
    row: "DEP-02 answered and listed",
    edit: (p) => p.depOpen.push("- DEP-02: reason"),
    want: [["DEP-02"]],
  },
  {
    row: "DEP-04 (withdrawn, named in prose only) also answered",
    edit: (p) => p.depAnswers.push("DEP-04"),
    want: [["DEP-04"]],
  },
];

const DOC09: Row[] = [
  { row: "the planted snapshot", edit: () => {}, want: [] },
  {
    row: "with 'Permission is hereby granted' removed",
    edit: (p) => (p.notice = "Copyright SpryMedia."),
    want: [["Permission is hereby granted"]],
  },
  {
    row: "with its `## Events` section removed (its guide answers dropped to match)",
    edit: (p) => {
      p.entries.Events = [];
      p.answers.Events = [];
      p.noSnapshotSection = "Events";
    },
    want: [["## Events"]],
  },
  {
    row: "with its `## Returned data` section left without entries (its guide answers dropped to match)",
    edit: (p) => {
      p.entries["Returned data"] = [];
      p.answers["Returned data"] = [];
    },
    want: [["## Returned data"]],
  },
  {
    row: "with 'SpryMedia' removed",
    edit: (p) => (p.notice = "Permission is hereby granted, free of charge."),
    want: [["SpryMedia"]],
  },
];

for (const [id, rows] of [
  ["DOC-07", DOC07],
  ["DOC-08", DOC08],
  ["DOC-09", DOC09],
] as const) {
  for (const { row, edit, want } of rows) {
    test(`${id}: ${row}`, () => {
      const p = structuredClone(BASE);
      edit(p);
      check(p, want);
    });
  }
}
