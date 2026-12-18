// DOC-07 to DOC-09: the real repo passes, and each canary row gives its finding.
// Every row breaks the passing plant by one line (the `edit`); a finding is matched by the words it must hold.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { migration, repoInput } from "./check-migration.ts";
import type { MigrationInput } from "./check-migration.ts";

const ROOT = join(import.meta.dirname, "..");

/** The real repository's findings of one statement. */
const real = (id: string): string[] =>
  migration(repoInput(ROOT)).filter((f) => f.startsWith(`${id}: `));

// @spec("DOC-07")
test("DOC-07: the real guide gives every entry of the snapshot once", () => {
  assert.deepEqual(real("DOC-07"), []);
});

// @spec("DOC-08")
test("DOC-08: the real guide gives every departure once", () => {
  assert.deepEqual(real("DOC-08"), []);
});

// @spec("DOC-09")
test("DOC-09: the real snapshot holds the notice and every section with entries", () => {
  assert.deepEqual(real("DOC-09"), []);
});

test("the real repository gives no finding outside DOC-07 to DOC-09", () => {
  assert.deepEqual(
    migration(repoInput(ROOT)).filter((f) => !/^DOC-0[789]: /.test(f)),
    [],
  );
});

const KINDS = [
  "Options",
  "Features",
  "Events",
  "Sent parameters",
  "Returned data",
  "API",
  "Select: options",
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
  /** lines added to the snapshot's Options section as they are */
  snapshotLines?: string[];
  /** a kind's snapshot section given a second time */
  dupSnapshot?: Kind;
  /** sections as they are, in the guide before `## Departures`, and under `## Not answered yet` at its end */
  guideSections?: string;
  gapSections?: string;
}

const none = (): ByKind => ({
  Options: [],
  Features: [],
  Events: [],
  "Sent parameters": [],
  "Returned data": [],
  API: [],
  "Select: options": [],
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
    API: ["$()", "row().child", "row().child()", "DataTable.util.get()"],
    "Select: options": ["select", "select.style"],
  },
  notice:
    "Copyright SpryMedia.\nSelect: Copyright (c) 2015\nPermission is hereby granted, free of charge, to any person.",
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
    API: [
      "`$()`",
      "`row().child`",
      "`row().child()`",
      "`DataTable.util.get()`",
    ],
    "Select: options": ["`select`", "`select.style`"],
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
  const section = (k: Kind): string =>
    `## ${k}\n\n${p.entries[k].map((n) => `- \`${n}\`\n`).join("")}` +
    `${k === "Options" ? (p.snapshotLines ?? []).map((l) => `${l}\n`).join("") : ""}\n`;
  const snapshot =
    `# Index\n\n${p.notice}\n\n` +
    KINDS.filter((k) => k !== p.noSnapshotSection)
      .map(section)
      .join("") +
    (p.dupSnapshot ? `## ${p.dupSnapshot}\n\n` : "");
  const guide =
    `# Migrate\n\n` +
    KINDS.filter((k) => k !== p.noSection)
      .map((k) => `## ${k}\n\n${table(p.answers[k])}\n`)
      .join("") +
    `${p.guideSections ?? ""}## Departures\n\n${table(p.depAnswers)}\n## Not answered yet\n\n` +
    [...KINDS, "Departures" as const]
      .filter((k) => k !== p.noSubsection)
      .map(
        (k) =>
          `### ${k}\n\n${list(k === "Departures" ? p.depOpen : p.open[k])}\n`,
      )
      .join("") +
    (p.gapSections ?? "");
  const departures =
    `# Departures\n\n| ID | Departure |\n|---|---|\n` +
    p.departures.map((id) => `| ${id} | text |\n`).join("") +
    `\nDEP-04 was withdrawn.\n`;
  return { snapshot, guide, departures, notYet: p.notYet };
}

const without = (items: string[], item: string): string[] =>
  items.filter((i) => i !== item);
const PRD_D8 = "# Not yet\n\n- PRD-D8: the guide is partial\n";

/** `want`: one group of words per finding; each finding is the statement's and holds its whole group. */
function check(id: string, p: Plant, want: string[][]): void {
  const findings = migration(render(p));
  assert.equal(findings.length, want.length, findings.join("\n"));
  for (const f of findings) assert.ok(f.startsWith(`${id}: `), f);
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
  {
    row: "an entry listed twice under one kind of the snapshot",
    edit: (p) => p.entries.Features.push("info"),
    want: [["`info`", "listed 2 times"]],
  },
  { row: "none", edit: () => {}, want: [] },
  {
    row: "an option's answer row removed",
    edit: (p) =>
      (p.answers.Options = without(p.answers.Options, "`pageLength`")),
    want: [["pageLength", "Options", "neither"]],
  },
  {
    row: "an answered option also listed as not answered yet",
    edit: (p) => {
      p.open.Options = ["- open: `info`"];
      p.notYet = PRD_D8;
    },
    want: [["info", "Options", "2 times"]],
  },
  {
    row: "the same name in two answer rows of one kind",
    edit: (p) => p.answers.Options.push("`pageLength`"),
    want: [["pageLength", "Options", "2 times"]],
  },
  {
    row: "an answer row naming pagingg, no entry of Options, added",
    edit: (p) => p.answers.Options.push("`pagingg`"),
    want: [["pagingg", "Options", "no entry"]],
  },
  {
    row: "info answered under Options only, its Features and Events rows removed",
    edit: (p) => {
      p.answers.Features = ["`paging`"];
      p.answers.Events = [];
    },
    want: [
      ["info", "Features", "neither"],
      ["info", "Events", "neither"],
    ],
  },
  {
    row: "paging given under Features only, its Options row removed",
    edit: (p) => (p.answers.Options = without(p.answers.Options, "`paging`")),
    want: [["paging", "Options", "neither"]],
  },
  {
    row: "draw answered under Sent parameters only",
    edit: (p) =>
      (p.answers["Returned data"] = without(
        p.answers["Returned data"],
        "`draw`",
      )),
    want: [["draw", "Returned data", "neither"]],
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
    want: [["paging", "Options", "neither"]],
  },
  {
    row: "a list item starting `- maybe:`",
    edit: (p) => (p.open.Options = ["- maybe: later"]),
    want: [["maybe", "starts with none"]],
  },
  {
    row: "two items, the second holding two names, the page naming PRD-D8",
    edit: (p) => {
      p.answers.Options = ["`language.info`, `language.infoEmpty`"];
      p.open.Options = [
        "- open: `pageLength`",
        "- departure: `paging`, `info`",
      ];
      p.notYet = PRD_D8;
    },
    want: [],
  },
  {
    row: "a second item starting `- maybe:` after a good one",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`pageLength`");
      p.open.Options = ["- open: `pageLength`", "- maybe: later"];
      p.notYet = PRD_D8;
    },
    want: [["maybe", "starts with none"]],
  },
  {
    row: "a nested item starting `- bogus:` under a good one",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`pageLength`");
      p.open.Options = ["- open: `info`", "  - bogus: `pageLength`"];
      p.answers.Options = without(p.answers.Options, "`info`");
      p.notYet = PRD_D8;
    },
    want: [["bogus", "starts with none"]],
  },
  {
    row: "an item with its sort word but no colon",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`pageLength`");
      p.open.Options = ["- open `pageLength`"];
      p.notYet = PRD_D8;
    },
    want: [["open `pageLength`", "starts with none"]],
  },
  {
    row: "an item starting `- openly:`",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`pageLength`");
      p.open.Options = ["- openly: `pageLength`"];
      p.notYet = PRD_D8;
    },
    want: [["openly", "starts with none"]],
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
  {
    row: "`select.style` removed from the guide's `Select: options` answers",
    edit: (p) =>
      (p.answers["Select: options"] = without(
        p.answers["Select: options"],
        "`select.style`",
      )),
    want: [["select.style", "Select: options", "neither"]],
  },
  {
    row: "`select` answered under Options instead of `Select: options`",
    edit: (p) => {
      p.answers["Select: options"] = without(
        p.answers["Select: options"],
        "`select`",
      );
      p.answers.Options.push("`select`");
    },
    want: [
      ["select", "Options", "no entry"],
      ["select", "Select: options", "neither"],
    ],
  },
  {
    row: "a `### Select: rows` with an item under Not answered yet, no such snapshot section",
    edit: (p) => {
      p.gapSections = "### Select: rows\n\n- open: `rows`\n\n";
      p.notYet = PRD_D8;
    },
    want: [['"### Select: rows"', "no kind of the snapshot"]],
  },
  {
    row: "an empty `### Select: rows` under Not answered yet, no such snapshot section",
    edit: (p) => (p.gapSections = "### Select: rows\n\n"),
    want: [['"### Select: rows"', "no kind of the snapshot"]],
  },
  {
    row: "a second, empty `## Options` section in the guide",
    edit: (p) => (p.guideSections = "## Options\n\n"),
    want: [["migration guide", '"## Options" is repeated']],
  },
  {
    row: "a second, empty `### Options` under Not answered yet, the first listing `info`",
    edit: (p) => {
      p.answers.Options = without(p.answers.Options, "`info`");
      p.open.Options = ["- open: `info`"];
      p.notYet = PRD_D8;
      p.gapSections = "### Options\n\n";
    },
    want: [["Not answered yet", '"### Options" is repeated']],
  },
  {
    row: "`row().child()` answered, `row().child` neither answered nor listed",
    edit: (p) => (p.answers.API = without(p.answers.API, "`row().child`")),
    want: [["`row().child`", "API", "neither"]],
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
    want: [["DEP-03", "neither"]],
  },
  {
    row: "DEP-02 answered and listed",
    edit: (p) => p.depOpen.push("- DEP-02: reason"),
    want: [["DEP-02", "2 times"]],
  },
  {
    row: "DEP-04 (withdrawn, named in prose only) also answered",
    edit: (p) => p.depAnswers.push("DEP-04"),
    want: [["DEP-04", "no departure"]],
  },
  {
    row: "DEP-03 unlisted, named only in a row of the guide's Options answers",
    edit: (p) => {
      p.depOpen = [];
      p.answers.Options.push("DEP-03");
    },
    want: [["DEP-03", "neither"]],
  },
  {
    row: "DEP-100 also answered",
    edit: (p) => p.depAnswers.push("DEP-100"),
    want: [["DEP-100", "no departure"]],
  },
  {
    row: "a departure row whose first cell is DEP-1, also answered",
    edit: (p) => {
      p.departures.push("DEP-1");
      p.depAnswers.push("DEP-1");
    },
    want: [
      ["DEP-1 ", "no departure"],
      ['row "DEP-1"', "no departure id"],
    ],
  },
  {
    row: "a departure row DEP-100, given nowhere in the guide",
    edit: (p) => p.departures.push("DEP-100"),
    want: [["DEP-100", "neither"]],
  },
  {
    row: "a departure row whose first cell is DEP-5, given nowhere",
    edit: (p) => p.departures.push("DEP-5"),
    want: [['row "DEP-5"', "no departure id"]],
  },
  {
    row: "DEP-01 on two rows of the departure list",
    edit: (p) => p.departures.push("DEP-01"),
    want: [["DEP-01", "listed 2 times"]],
  },
  {
    row: "the departure list's first cells padded with extra spaces, all given",
    edit: (p) => (p.departures = ["DEP-01  ", "DEP-02", " DEP-03"]),
    want: [],
  },
];

const DOC09: Row[] = [
  { row: "the planted snapshot", edit: () => {}, want: [] },
  {
    row: "with 'Permission is hereby granted' removed",
    edit: (p) =>
      (p.notice = "Copyright SpryMedia.\nSelect: Copyright (c) 2015"),
    want: [["Permission is hereby granted"]],
  },
  {
    row: "with its line 'Select: Copyright' removed",
    edit: (p) =>
      (p.notice =
        "Copyright SpryMedia.\nPermission is hereby granted, free of charge."),
    want: [["Select: Copyright"]],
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
    edit: (p) =>
      (p.notice =
        "Select: Copyright (c) 2015\nPermission is hereby granted, free of charge."),
    want: [["SpryMedia"]],
  },
  {
    row: "a line - `x` note in the snapshot's Options",
    edit: (p) => (p.snapshotLines = ["- `x` note"]),
    want: [["`x` note", "no entry"]],
  },
  {
    row: "a line * `x` in the snapshot's Options",
    edit: (p) => (p.snapshotLines = ["* `x`"]),
    want: [["* `x`", "no entry"]],
  },
  {
    row: "`## Select: options` left without entries, the guide's answers of it kept",
    edit: (p) => (p.entries["Select: options"] = []),
    want: [["## Select: options"]],
  },
  {
    row: "a second, empty `## Options` section in the snapshot",
    edit: (p) => (p.dupSnapshot = "Options"),
    want: [["docs/datatables-index.md", '"## Options" is repeated']],
  },
  {
    row: "`## API` removed from the snapshot with the guide's two sections",
    edit: (p) => {
      p.noSnapshotSection = "API";
      p.noSection = "API";
      p.noSubsection = "API";
    },
    want: [["## API"]],
  },
  {
    row: "`## Select: options` removed from the snapshot with the guide's two sections (stated limit)",
    edit: (p) => {
      p.noSnapshotSection = "Select: options";
      p.noSection = "Select: options";
      p.noSubsection = "Select: options";
    },
    want: [],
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
      check(id, p, want);
    });
  }
}
