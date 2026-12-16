// REL-02, REL-09 and REL-10 of spec/release.md: the next version and its notes, from the shipped commits since the newest
// published stable release, opening with the release summary. Each row builds a scratch repository and runs the script
// as the tag job (`--notes`) or the pull-request check (`--since`) does.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { commit, git } from "./check-repo.fixture.ts";
import { childEnv, HERE } from "./gate-step.ts";
import { DRIVEN } from "./screen-reader-tasks.ts";

const SCRIPT = join(HERE, "release-version.ts");

const SUMMARY = "docs/release-summary.md";
const LIST = "site/src/release.ts";
const TASKS = "docs/screen-reader-tasks.md";
/** Commits the release list (`site/` is no shipped file, so a docs commit): `<x.y.z>`, or null to remove it. */
function writeList(root: string, version: string | null): void {
  if (version === null) rmSync(join(root, LIST), { force: true });
  else {
    mkdirSync(join(root, dirname(LIST)), { recursive: true });
    writeFileSync(
      join(root, LIST),
      `export const release = { version: "${version}", features: [] };\n`,
    );
  }
  commit(root, "docs: release list");
}
// The Screen readers section (REL-09): the opening sentence, then one line per reader and browser pair
const OPEN =
  "The versions come from the Windows run on main linked in each line.";
const LINK = "https://github.com/hniedner/sveltedt/actions/runs/48439293789";
const ran = (pair: string, browser = pair, tail = ""): string =>
  `- NVDA with ${pair}: run, NVDA 2026.3, ${browser} 158.0.8127.108, Windows 10.0.26100, image win25-vs2026 20261129.326.1, ${LINK}${tail}.`;
const VOICEOVER =
  "- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).";
const PAIRS = [ran("Firefox"), ran("Chrome"), ran("Edge"), VOICEOVER];
const readers = (lines: string[] = PAIRS, open = OPEN): string =>
  `${open}\n\n${lines.join("\n")}`;
/** The pair lines with line `i` replaced by `line` (null: removed). */
const pairs = (i: number, line: string | null): string[] =>
  PAIRS.flatMap((l, j) => (j !== i ? [l] : line === null ? [] : [line]));
const three = (w: string, u: string, s: string): string =>
  `## What changed for adopters\n\n${w}\n\n## Upgrade impact\n\n${u}\n\n## Security\n\n${s}\n`;
// The Accessibility reviews section (REL-09): the default-word review (WCAG 1.3.3) and the axe incomplete review
const WORDS =
  "- Default words (WCAG 1.3.3): reviewed, pass, no word relies on shape or position.";
const AXE = `- axe incomplete items: reviewed, 40 elements, ${LINK}, pass, each judged in the page.`;
const reviews = (
  lines = [WORDS, AXE],
  open = "The axe items come from the run linked.",
): string => `${open}\n\n${lines.join("\n")}`;
const section = (
  w: string,
  u: string,
  s: string,
  r = readers(),
  a = reviews(),
): string =>
  `${three(w, u, s)}\n## Screen readers\n\n${r}\n\n## Accessibility reviews\n\n${a}\n`;
/** A summary shaped but for its Accessibility reviews section, which is `a`. */
const ar = (a: string): string =>
  section(GOOD_WHAT, "None.", "None.", readers(), a);
const TAIL = "; rows not run: N15 (#753)";
/** The summary every commit writes unless its step says otherwise: shaped, and different in every commit. */
const fresh = (i: number): string =>
  section(
    `Change number ${i} for adopters.`,
    `Review the breaking changes listed below (step ${i}).`,
    "None.",
  );
/** Named summaries for the `summary <name>` step (null: the file is removed). */
const GOOD_WHAT = "The sort is faster.";
const VARIANTS: Record<string, string | null> = {
  missing: null,
  swapped: `## Upgrade impact\n\nNone.\n\n## What changed for adopters\n\n${GOOD_WHAT}\n\n## Security\n\nNone.\n\n## Screen readers\n\n${readers()}\n\n## Accessibility reviews\n\n${reviews()}\n`,
  emptyUpgrade: section(GOOD_WHAT, "  ", "None."),
  emptySecurity: `## What changed for adopters\n\n${GOOD_WHAT}\n\n## Upgrade impact\n\nNone.\n\n## Security\n\n## Screen readers\n\n${readers()}\n\n## Accessibility reviews\n\n${reviews()}\n`,
  extra: `${section(GOOD_WHAT, "None.", "None.")}\n## Extra\n\nMore words.\n`,
  // The Screen readers section's variants (REL-09)
  rdThree: three(GOOD_WHAT, "None.", "None."),
  rdWrapped: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers(pairs(0, ran("Firefox").replace(", Windows", ",\n  Windows"))),
  ),
  rdNoOpen: section(GOOD_WHAT, "None.", "None.", readers(PAIRS, "")),
  rdNoEdge: section(GOOD_WHAT, "None.", "None.", readers(pairs(2, null))),
  rdOrder: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([PAIRS[1], PAIRS[0], PAIRS[2], PAIRS[3]]),
  ),
  rdTwice: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([PAIRS[0], PAIRS[1], PAIRS[1], PAIRS[2], PAIRS[3]]),
  ),
  rdJobLink: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers(pairs(1, `${ran("Chrome").slice(0, -1)}/job/1.`)),
  ),
  rdRawNvda: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers(
      pairs(0, ran("Firefox").replace("NVDA 2026.3", "NVDA 0.2.1-2026.3")),
    ),
  ),
  rdBrowser: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers(pairs(0, ran("Firefox", "Chrome"))),
  ),
  rdNoReason: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers(pairs(3, "- VoiceOver with Safari: not run.")),
  ),
  rdVoiceOverRun: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers(
      pairs(
        3,
        `- VoiceOver with Safari: run, VoiceOver 26.1, Safari 26.1, macOS 26.1, ${LINK}.`,
      ),
    ),
  ),
  rdExtra: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([...PAIRS, "- JAWS with Chrome: not run, no route."]),
  ),
  rdTail: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([
      ran("Firefox", "Firefox", TAIL),
      ran("Chrome", "Chrome", TAIL),
      ran("Edge", "Edge", TAIL),
      VOICEOVER,
    ]),
  ),
  rdTailChrome: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([
      ran("Firefox", "Firefox", TAIL),
      ran("Chrome", "Chrome", "; rows not run: N12 (#753), N15 (#753)"),
      ran("Edge", "Edge", TAIL),
      VOICEOVER,
    ]),
  ),
  rdTailEdge: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([
      ran("Firefox", "Firefox", TAIL),
      ran("Chrome", "Chrome", TAIL),
      ran("Edge"),
      VOICEOVER,
    ]),
  ),
  rdTwoMarks: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([
      ...["Firefox", "Chrome", "Edge"].map((b) =>
        ran(b, b, "; rows not run: N12 (#753), N15 (#753)"),
      ),
      VOICEOVER,
    ]),
  ),
  rdTwoMarksSwapped: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([
      ...["Firefox", "Chrome", "Edge"].map((b) =>
        ran(b, b, "; rows not run: N15 (#753), N12 (#753)"),
      ),
      VOICEOVER,
    ]),
  ),
  rdNvdaNotRun: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers(pairs(2, `- NVDA with Edge: not run, the job failed in ${LINK}.`)),
  ),
  rdNvdaNoReason: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers(pairs(2, "- NVDA with Edge: not run.")),
  ),
  rdStarLine: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([...PAIRS, "* JAWS with Chrome: not run, no route."]),
  ),
  rdAfterText: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([...PAIRS, "", "More words after the list."]),
  ),
  rdAllNotRun: section(
    GOOD_WHAT,
    "None.",
    "None.",
    readers([
      ...["Firefox", "Chrome", "Edge"].map(
        (b) => `- NVDA with ${b}: not run, the job failed in ${LINK}.`,
      ),
      VOICEOVER,
    ]),
  ),
  rdEmpty: `${three(GOOD_WHAT, "None.", "None.")}\n## Screen readers\n\n## Accessibility reviews\n\n${reviews()}\n`,
  // The Accessibility reviews section's variants (REL-09)
  arNone: `${three(GOOD_WHAT, "None.", "None.")}\n## Screen readers\n\n${readers()}\n`,
  arEmpty: `${three(GOOD_WHAT, "None.", "None.")}\n## Screen readers\n\n${readers()}\n\n## Accessibility reviews\n`,
  arNoOpen: ar(reviews(undefined, "")),
  arSwapped: ar(reviews([AXE, WORDS])),
  arThird: ar(reviews([WORDS, AXE, "- Colour: reviewed, pass, fine."])),
  arWordsNotReviewed: ar(
    reviews(["- Default words (WCAG 1.3.3): not reviewed.", AXE]),
  ),
  arWordsFail: ar(reviews([WORDS.replace("pass", "fail"), AXE])),
  arAxeFail: ar(reviews([WORDS, AXE.replace("pass", "fail")])),
  arAxeNone: ar(reviews([WORDS, `- axe incomplete items: none, ${LINK}.`])),
  arAxeZero: ar(reviews([WORDS, AXE.replace("40 elements", "0 elements")])),
  arAxeNoCount: ar(reviews([WORDS, AXE.replace("40 elements, ", "")])),
  arAxeJobLink: ar(reviews([WORDS, AXE.replace(LINK, `${LINK}/job/1`)])),
  arAxeOne: ar(reviews([WORDS, AXE.replace("40 elements", "1 element")])),
  preamble: `Intro line.\n\n${section(GOOD_WHAT, "None.", "None.")}`,
  secNothing: section(GOOD_WHAT, "None.", "Nothing to report."),
  secLowercase: section(GOOD_WHAT, "None.", "none."),
  secBadId: section(GOOD_WHAT, "None.", "Fixes GHSA-1."),
  secGhsa: section(
    GOOD_WHAT,
    "None.",
    "Fixes GHSA-2x4h-m7pv-q9rw in the sort.",
  ),
  secNoneOf: section(GOOD_WHAT, "None.", "None of this is fixed yet."),
  secNoneBare: section(GOOD_WHAT, "None.", "None"),
  secCve: section(GOOD_WHAT, "None.", "Fixes CVE-2026-12345."),
  upNone: section(GOOD_WHAT, "None.", "None."),
  upNot: section(GOOD_WHAT, "Not breaking.", "None."),
  upNotA: section(GOOD_WHAT, "This is not a breaking change.", "None."),
  upNon: section(GOOD_WHAT, "A non-breaking release.", "None."),
  upNo: section(GOOD_WHAT, "No breaking changes.", "None."),
  upMixedAside: section(
    GOOD_WHAT,
    "Breaking: the foo option is removed. The bar rename is non-breaking.",
    "None.",
  ),
  upNotMixed: section(
    GOOD_WHAT,
    "Not breaking for most; the removed option is a breaking change.",
    "None.",
  ),
  upBreaking: section(
    GOOD_WHAT,
    "This release is breaking: the page size resets.",
    "None.",
  ),
  upBreakingCaps: section(
    GOOD_WHAT,
    "BREAKING: the page size resets.",
    "None.",
  ),
};

// The driven rows of the task script, which readTasks requires the table to hold (a new group of rows needs no edit here)
const TASK_IDS = Object.values(DRIVEN).flat();
/** Writes the task script: `marked` names the rows marked not run for #753 (`+`-joined), or none, gone, broken. */
function writeTasks(root: string, marked: string): void {
  const path = join(root, TASKS);
  if (marked === "gone") return void rmSync(path, { force: true });
  mkdirSync(join(root, "docs"), { recursive: true });
  const ids = new Set(marked.split("+"));
  writeFileSync(
    path,
    marked === "broken"
      ? "| N1 | p | t | k | x | s |  |\n"
      : TASK_IDS.map(
          (id) =>
            `| ${id} | p | t | k | \`x\` | s | ${ids.has(id) ? "not run: #753" : ""} |`,
        ).join("\n"),
  );
}

/**
 * A scratch history from steps joined by "; ": `tag <name>` tags the last commit; `summary <name>` commits the named
 * summary of VARIANTS (a docs commit), `summary @<rev>` the summary as it was at <rev>; `list <x.y.z>` commits the
 * release list at that version and `list none` removes it (docs commits, the summary stays); any other step is a commit
 * with that message (`\n` written as the two characters) that changes `src/lib/a.ts`, or the file after ` @ `
 * (`package.json#<field>`: a manifest of that one field), and writes a fresh shaped summary, unless the message
 * starts with `= `: then the summary stays as it is.
 */
function repo(history: string): string {
  const root = mkdtempSync(join(tmpdir(), "release-version-"));
  git(root, "init", "-q", "-b", "main");
  // The task script the run lines are held to, no row marked, from the first commit on
  writeTasks(root, "none");
  history.split("; ").forEach((step, i) => {
    if (step.startsWith("tag ")) return void git(root, "tag", step.slice(4));
    if (step.startsWith("list "))
      return writeList(root, step === "list none" ? null : step.slice(5));
    // `tasks <ids>`: the task script with those rows (`+`-joined) marked not run for #753, `tasks none` with none,
    // `tasks gone` removed, `tasks broken` unreadable (a docs commit)
    if (step.startsWith("tasks ")) {
      writeTasks(root, step.slice(6));
      return commit(root, "docs: tasks");
    }
    if (step.startsWith("summary @")) {
      // the summary as it was at <rev>: a rewrite undone
      writeFileSync(
        join(root, SUMMARY),
        git(root, "show", `${step.slice(9)}:${SUMMARY}`),
      );
      return commit(root, "docs: summary");
    }
    if (step.startsWith("summary ")) {
      const text = VARIANTS[step.slice(8)];
      assert.notEqual(text, undefined, `no summary variant: ${step}`);
      if (text === null) rmSync(join(root, SUMMARY), { force: true });
      else writeFileSync(join(root, SUMMARY), text);
      return commit(root, "docs: summary");
    }
    const keep = step.startsWith("= ");
    const [msg, at = "src/lib/a.ts"] = step.slice(keep ? 2 : 0).split(" @ ");
    // `package.json#<field>`: a manifest holding only that field, set to the step's number
    const [path, field] = at.split("#");
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(
      join(root, path),
      field ? JSON.stringify({ [field]: i }) : `${i}\n`,
    );
    if (!keep) {
      mkdirSync(join(root, "docs"), { recursive: true });
      writeFileSync(join(root, SUMMARY), fresh(i));
    }
    commit(root, msg.replaceAll("\\n", "\n"));
  });
  return root;
}

/** The script's exit status, output and notes file (null when it wrote none) on `history`. */
function run(history: string, ...args: string[]) {
  const root = repo(history);
  const notesFile = `${root}.md`;
  try {
    const r = spawnSync(
      process.execPath,
      [SCRIPT, "--notes", notesFile, ...args],
      { cwd: root, env: childEnv(), encoding: "utf8" },
    );
    const notes = existsSync(notesFile)
      ? readFileSync(notesFile, "utf8")
      : null;
    const summary = existsSync(join(root, SUMMARY))
      ? readFileSync(join(root, SUMMARY), "utf8")
      : null;
    return {
      status: r.status,
      stdout: r.stdout,
      stderr: r.stderr,
      notes,
      summary,
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(notesFile, { force: true });
  }
}

// The spec's table and more: name | history | published tags | prerelease identifier | next version ("" = none)
const ROWS = `
nothing published: the first release is 0.1.0 | chore: start; feat: a table; fix: a sort | | | 0.1.0
nothing published and nothing to release | chore: start; docs: a guide | | |
a fix bumps the patch | feat: a; tag v0.1.0; fix: b | v0.1.0 | | 0.1.1
a perf commit bumps the patch | feat: a; tag v0.1.0; perf(sort): b | v0.1.0 | | 0.1.1
a feat bumps the minor | feat: a; tag v0.1.0; fix: b; feat(filter): c | v0.1.0 | | 0.2.0
a breaking ! bumps the minor before 1.0 | feat: a; tag v0.1.0; fix!: b | v0.1.0 | | 0.2.0
a BREAKING CHANGE footer bumps the minor before 1.0 | feat: a; tag v0.1.0; fix: b\\n\\nBREAKING CHANGE: gone | v0.1.0 | | 0.2.0
from 1.0 a breaking change bumps the major | feat: a; tag v1.0.0; feat(api)!: b | v1.0.0 | | 2.0.0
from 1.0 a feat bumps the minor | feat: a; tag v1.0.0; feat: b | v1.0.0 | | 1.1.0
other types, a revert and a fixup release nothing | feat: a; tag v0.1.0; docs: x; test: x; chore: x; ci: x; style: x; build: x; refactor: x; Revert "feat: y"; fixup! fix: z | v0.1.0 | |
a feat or fix that changes no shipped file releases nothing | feat: a; tag v0.1.0; feat(gate): x @ scripts/x.ts; fix(docs): x @ spec/x.md; fix(site): x @ site/x.ts | v0.1.0 | |
a change of README.md is shipped | feat: a; tag v0.1.0; fix: the readme @ README.md | v0.1.0 | | 0.1.1
a package.json change of scripts or devDependencies only is not shipped | feat: a; tag v0.1.0; feat(gate): x @ package.json#scripts; fix(deps): y @ package.json#devDependencies | v0.1.0 | |
a package.json change of a packed field is shipped | feat: a; tag v0.1.0; fix: the peer range @ package.json#peerDependencies | v0.1.0 | | 0.1.1
the newest published stable release by version is the base | feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c | v0.2.0 v0.1.0 | | 0.2.1
a published prerelease is never the base | feat: a; tag v0.1.0; feat: b; tag v0.2.0-rehearsal.0; fix: c | v0.1.0 v0.2.0-rehearsal.0 | | 0.2.0
a declined release is not the base, and its version is not reused | feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c | v0.1.0 | | 0.2.1
a tag at HEAD that is not published is resumed | feat: a; tag v0.1.0; feat: b; tag v0.2.0 | v0.1.0 | | 0.2.0
a prerelease takes number 0 first | chore: start; feat: a | | rehearsal | 0.1.0-rehearsal.0
a prerelease takes the next free number | chore: start; feat: a; tag v0.1.0-rehearsal.0; fix: b | | rehearsal | 0.1.0-rehearsal.1
a prerelease tag at HEAD is resumed | chore: start; feat: a; tag v0.1.0-rehearsal.0 | | rehearsal | 0.1.0-rehearsal.0
another identifier counts its own numbers | feat: a; tag v0.1.0-rehearsal.0; fix: b | | rc | 0.1.0-rc.0
the base is the newest by version, not by text | feat: a; tag v0.1.0; feat: b; tag v0.9.0; feat: c; tag v0.10.0; fix: d | v0.1.0 v0.10.0 v0.9.0 | | 0.10.1
a feat after a declined release counts from it | feat: a; tag v0.1.0; feat: b; tag v0.2.0; feat: c | v0.1.0 | | 0.3.0
two declined releases move the version on twice | feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c; tag v0.2.1; fix: d | v0.1.0 | | 0.2.2
a prerelease follows the bump from the base | feat: a; tag v0.1.0; feat: b | v0.1.0 | rehearsal | 0.2.0-rehearsal.0
a prerelease of a fix | feat: a; tag v0.1.0; fix: b | v0.1.0 | rehearsal | 0.1.1-rehearsal.0
a prerelease skips a declined release's version | feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c | v0.1.0 | rehearsal | 0.2.1-rehearsal.0
a prerelease skips every taken number | chore: start; feat: a; tag v0.1.0-rehearsal.0; fix: b; tag v0.1.0-rehearsal.1; fix: c | | rehearsal | 0.1.0-rehearsal.2
a breaking change of another type releases | feat: a; tag v0.1.0; refactor(table)!: x | v0.1.0 | | 0.2.0
a BREAKING CHANGE footer on another type releases | feat: a; tag v0.1.0; chore: z\\n\\nBREAKING CHANGE: q | v0.1.0 | | 0.2.0
a BREAKING-CHANGE footer counts | feat: a; tag v0.1.0; fix: b\\n\\nBREAKING-CHANGE: gone | v0.1.0 | | 0.2.0
BREAKING CHANGE inside a line is no footer | feat: a; tag v0.1.0; fix: b\\n\\nno BREAKING CHANGE: here | v0.1.0 | | 0.1.1
`
  .trim()
  .split("\n")
  .map((line) => line.split("|").map((cell) => cell.trim()));

// @spec("REL-02")
for (const [name, history, published, prerelease, version] of ROWS)
  test(`REL-02: ${name}`, () => {
    const args = [
      ...(published ? ["--published", published] : []),
      ...(prerelease ? ["--prerelease", prerelease] : []),
    ];
    // A release from a published base reads the release list (REL-10): it is set to the version, from the first commit
    const seeded = published && !prerelease && version;
    const r = run(seeded ? `list ${version}; ${history}` : history, ...args);
    assert.equal(r.stderr, "");
    assert.equal(r.status, 0);
    assert.equal(r.stdout, version ? `version=${version}\n` : "");
    assert.equal(
      r.notes !== null,
      Boolean(version),
      "notes exactly when there is a release",
    );
  });

test("REL-02: the notes group the released headers and leave the rest out", () => {
  const { notes } = run(
    "list 0.2.0; feat: a; tag v0.1.0; feat(filter): a range filter; docs: a guide; fix!: the page size resets; perf: faster sort",
    "--published",
    "v0.1.0",
  );
  const sha = "\\([0-9a-f]{7}\\)";
  assert.match(
    notes ?? "",
    new RegExp(
      `^### Added\\n- a range filter \\(filter\\) ${sha}\\n\\n### Fixed\\n`,
      "m",
    ),
  );
  assert.match(
    notes ?? "",
    new RegExp(
      `^### Fixed\\n- \\*\\*breaking:\\*\\* the page size resets ${sha}$`,
      "m",
    ),
  );
  assert.match(
    notes ?? "",
    new RegExp(`^### Performance\\n- faster sort ${sha}$`, "m"),
  );
  assert.doesNotMatch(notes ?? "", /a guide/);
});

test("REL-02: the notes hold only the groups that have lines, Added, Changed, Fixed, Performance in order", () => {
  const { notes } = run(
    "list 0.2.0; feat: a; tag v0.1.0; perf: p; fix: f; refactor!: r; feat: n",
    "--published",
    "v0.1.0",
  );
  const heads = (notes ?? "").match(/^### .+$/gm);
  assert.deepEqual(heads, [
    "### Added",
    "### Changed",
    "### Fixed",
    "### Performance",
  ]);
  const fixOnly = run(
    "list 0.1.1; feat: a; tag v0.1.0; fix: f",
    "--published",
    "v0.1.0",
  ).notes;
  assert.match(fixOnly ?? "", /\n### Fixed\n- f \([0-9a-f]{7}\)\n$/);
});

test("REL-02: the base's notes hold only the commits since the newest published release", () => {
  const { notes } = run(
    "list 0.10.1; feat: a; tag v0.1.0; feat: b; tag v0.9.0; feat: c; tag v0.10.0; fix: d",
    "--published",
    "v0.1.0 v0.10.0 v0.9.0",
  );
  assert.match(notes ?? "", /^- d /m);
  assert.doesNotMatch(notes ?? "", /^- [abc] /m);
});

for (const [name, history, published] of [
  [
    "a published release with no tag",
    "feat: a; tag v0.1.0; fix: b",
    "v0.1.0 v0.3.0",
  ],
  [
    "a published release off HEAD's history",
    "feat: a; tag v0.1.0; fix: b; tag v0.2.0",
    "v0.2.0",
  ],
] as const)
  test(`REL-02: ${name} cannot be checked (exit 3), never an older base`, () => {
    const root = repo(history);
    const notesFile = `${root}.md`;
    try {
      if (name.includes("off")) git(root, "reset", "-q", "--hard", "HEAD~1");
      const r = spawnSync(
        process.execPath,
        [SCRIPT, "--notes", notesFile, "--published", published],
        {
          cwd: root,
          env: childEnv(),
          encoding: "utf8",
        },
      );
      assert.deepEqual(
        [r.status, r.stdout, existsSync(notesFile)],
        [3, "", false],
      );
      assert.match(
        r.stderr,
        /^could not check: published v0\.[23]\.0 not a tag on HEAD's history/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

test("REL-02: the notes of the next release hold a declined release's changes", () => {
  const { notes } = run(
    "list 0.2.1; feat: a; tag v0.1.0; feat: b range; tag v0.2.0; fix: c page",
    "--published",
    "v0.1.0",
  );
  assert.match(notes ?? "", /^- b range /m);
  assert.match(notes ?? "", /^- c page /m);
});

for (const [name, args] of [
  ["an identifier with capitals", ["--prerelease", "Rehearsal"]],
  ["an identifier with a dot", ["--prerelease", "rc.1"]],
  ["an empty identifier", ["--prerelease", ""]],
  ["an unknown option", ["--major"]],
] as const)
  test(`REL-02: ${name} is a usage error (exit 2) and no release`, () => {
    const r = run("feat: a", ...args);
    assert.deepEqual([r.status, r.stdout, r.notes], [2, "", null]);
  });

test("REL-02: without --notes, or with an empty one, it is a usage error (exit 2)", () => {
  const root = repo("feat: a");
  try {
    for (const args of [[], ["--notes", ""]]) {
      const r = spawnSync(process.execPath, [SCRIPT, ...args], {
        cwd: root,
        env: childEnv(),
        encoding: "utf8",
      });
      assert.deepEqual([r.status, r.stdout], [2, ""]);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("REL-02: a repository with no commit, or a shallow clone, cannot be checked (exit 3)", () => {
  const empty = mkdtempSync(join(tmpdir(), "release-version-empty-"));
  const full = repo("feat: a; fix: b");
  const shallow = `${full}-shallow`;
  try {
    git(empty, "init", "-q");
    git(full, "clone", "-q", "--depth", "1", `file://${full}`, shallow);
    for (const cwd of [empty, shallow]) {
      const r = spawnSync(
        process.execPath,
        [SCRIPT, "--notes", join(cwd, "n.md")],
        {
          cwd,
          env: childEnv(),
          encoding: "utf8",
        },
      );
      assert.deepEqual([r.status, r.stdout], [3, ""]);
      assert.match(r.stderr, /^could not check: /);
    }
  } finally {
    for (const d of [empty, full, shallow])
      rmSync(d, { recursive: true, force: true });
  }
});

test("REL-02: outside a git repository it cannot check (exit 3)", () => {
  const dir = mkdtempSync(join(tmpdir(), "release-version-nogit-"));
  try {
    const r = spawnSync(
      process.execPath,
      [SCRIPT, "--notes", join(dir, "n.md")],
      {
        cwd: dir,
        env: { ...childEnv(), GIT_CEILING_DIRECTORIES: tmpdir() },
        encoding: "utf8",
      },
    );
    assert.deepEqual([r.status, r.stdout], [3, ""]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("REL-02: the commits of a merged pull request count, its merge commit does not", () => {
  const root = repo("list 0.2.0; feat: a; tag v0.1.0");
  const notesFile = `${root}.md`;
  try {
    git(root, "checkout", "-q", "-b", "topic");
    writeFileSync(join(root, "src/lib/b.ts"), "b\n");
    writeFileSync(join(root, SUMMARY), fresh(99)); // the pull request brings its words (REL-09)
    commit(root, "feat(filter): a range filter");
    git(root, "checkout", "-q", "main");
    const id = [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.org",
    ];
    git(
      root,
      ...id,
      "merge",
      "-q",
      "--no-ff",
      "-m",
      "fix: Merge pull request #1 from someone/topic",
      "topic",
    );
    const r = spawnSync(
      process.execPath,
      [SCRIPT, "--notes", notesFile, "--published", "v0.1.0"],
      {
        cwd: root,
        env: childEnv(),
        encoding: "utf8",
      },
    );
    assert.equal(r.stdout, "version=0.2.0\n");
    assert.doesNotMatch(readFileSync(notesFile, "utf8"), /Merge pull request/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(notesFile, { force: true });
  }
});

// ---- REL-09: the release summary opens the notes (tag job) and every shipping range brings its words (pull request)

const sha = "[0-9a-f]{7}";
type Finding = RegExp;

/** The tag job's rows with a finding: name | history | reason pattern (the first line is `finding: <reason>`). */
const TAG_FINDINGS: [string, string, Finding][] = [
  [
    "the summary rewritten, then restored to the base's text",
    "list 0.1.1; feat: a; tag v0.1.0; fix: b; summary @v0.1.0",
    /not rewritten since v0\.1\.0/,
  ],
  [
    "Security says None only inside a sentence",
    "list 0.1.1; feat: a; tag v0.1.0; fix: b; summary secNoneOf",
    /Security/,
  ],
  [
    "no base, feat, summary missing",
    "chore: start; feat: a; summary missing",
    /release-summary\.md/,
  ],
  [
    "sections out of order",
    "chore: start; feat: a; summary swapped",
    /order|What changed for adopters|Upgrade impact/i,
  ],
  [
    "one section empty",
    "chore: start; feat: a; summary emptyUpgrade",
    /Upgrade impact/,
  ],
  [
    "the last section empty",
    "chore: start; feat: a; summary emptySecurity",
    /Security/,
  ],
  ["an extra section", "chore: start; feat: a; summary extra", /Extra/],
  [
    "text before the first section",
    "chore: start; feat: a; summary preamble",
    /release-summary\.md/,
  ],
  [
    "Security says neither an id nor None",
    "chore: start; feat: a; summary secNothing",
    /Security/,
  ],
  [
    "Security says none in lower case",
    "chore: start; feat: a; summary secLowercase",
    /Security/,
  ],
  [
    "Security names a malformed id",
    "chore: start; feat: a; summary secBadId",
    /Security/,
  ],
  [
    "a breaking fix! and Upgrade impact says None",
    "list 0.2.0; feat: a; tag v0.1.0; fix!: b; summary upNone",
    /Upgrade impact|breaking/i,
  ],
  [
    "a breaking fix! and Upgrade impact says Not breaking",
    "list 0.2.0; feat: a; tag v0.1.0; fix!: b; summary upNot",
    /Upgrade impact|breaking/i,
  ],
  [
    "a BREAKING CHANGE footer and Upgrade impact says Not breaking",
    "list 0.2.0; feat: a; tag v0.1.0; fix: b\\n\\nBREAKING CHANGE: gone; summary upNot",
    /Upgrade impact|breaking/i,
  ],
  ...["upNotA", "upNon", "upNo"].map((v): [string, string, RegExp] => [
    `a breaking fix! and Upgrade impact denies it (${v})`,
    `list 0.2.0; feat: a; tag v0.1.0; fix!: b; summary ${v}`,
    /Upgrade impact|breaking/i,
  ]),
  [
    "a breaking commit and Upgrade impact says both breaking and not breaking",
    "list 0.2.0; feat: a; tag v0.1.0; fix!: b; summary upNotMixed",
    /Upgrade impact|breaking/i,
  ],
  [
    "base v0.1.0, fix, summary unchanged since v0.1.0",
    "list 0.1.1; feat: a; tag v0.1.0; = fix: b",
    /not rewritten since v0\.1\.0/,
  ],
  // The Screen readers section: each reason names the section's own rule, which no other finding's text holds
  [
    "no Screen readers section",
    "chore: start; feat: a; summary rdThree",
    /not "## What changed for adopters", "## Upgrade impact", "## Security"$/,
  ],
  [
    "an empty Screen readers section",
    "chore: start; feat: a; summary rdEmpty",
    /the section "Screen readers" has no text/,
  ],
  // The Accessibility reviews section
  [
    "no Accessibility reviews section",
    "chore: start; feat: a; summary arNone",
    /not "## What changed for adopters", "## Upgrade impact", "## Security", "## Screen readers"$/,
  ],
  [
    "an empty Accessibility reviews section",
    "chore: start; feat: a; summary arEmpty",
    /the section "Accessibility reviews" has no text/,
  ],
  [
    "Accessibility reviews without its opening sentence",
    "chore: start; feat: a; summary arNoOpen",
    /Accessibility reviews: it must open with a sentence that says where the axe items come from$/,
  ],
  [
    "Accessibility reviews with its lines swapped",
    "chore: start; feat: a; summary arSwapped",
    /must list exactly Default words \(WCAG 1\.3\.3\), axe incomplete items, .*not axe incomplete items, Default words/,
  ],
  [
    "a third line in Accessibility reviews",
    "chore: start; feat: a; summary arThird",
    /not Default words \(WCAG 1\.3\.3\), axe incomplete items, Colour$/,
  ],
  [
    "the default words not reviewed",
    "chore: start; feat: a; summary arWordsNotReviewed",
    /Default words \(WCAG 1\.3\.3\): the line must say "reviewed, pass, <text>"/,
  ],
  ...[
    ["arWordsFail", "Default words \\(WCAG 1\\.3\\.3\\)"],
    ["arAxeFail", "axe incomplete items"],
  ].map(([v, name]): [string, string, RegExp] => [
    `a review that failed (${v})`,
    `chore: start; feat: a; summary ${v}`,
    new RegExp(`${name}: a review that failed blocks the release`),
  ]),
  ...["arAxeNone", "arAxeZero", "arAxeNoCount", "arAxeJobLink"].map(
    (v): [string, string, RegExp] => [
      `an axe incomplete line out of shape (${v})`,
      `chore: start; feat: a; summary ${v}`,
      /axe incomplete items: the line must say "reviewed, <n> elements, <run link>, pass, <text>"/,
    ],
  ),
  [
    "Screen readers without its opening sentence",
    "chore: start; feat: a; summary rdNoOpen",
    /which run/,
  ],
  [
    "Screen readers without the line of NVDA with Edge",
    "chore: start; feat: a; summary rdNoEdge",
    /not NVDA with Firefox, NVDA with Chrome, VoiceOver with Safari$/,
  ],
  [
    "Screen readers with its pairs out of order",
    "chore: start; feat: a; summary rdOrder",
    /not NVDA with Chrome, NVDA with Firefox, NVDA with Edge, VoiceOver with Safari$/,
  ],
  [
    "Screen readers with a pair twice",
    "chore: start; feat: a; summary rdTwice",
    /not NVDA with Firefox, NVDA with Chrome, NVDA with Chrome, NVDA with Edge, VoiceOver with Safari$/,
  ],
  [
    "an extra list line in Screen readers",
    "chore: start; feat: a; summary rdExtra",
    /, JAWS with Chrome$/,
  ],
  [
    "a list line of another marker after the list",
    "chore: start; feat: a; summary rdStarLine",
    /only its list lines.*JAWS with Chrome/,
  ],
  [
    "text after the list",
    "chore: start; feat: a; summary rdAfterText",
    /only its list lines.*More words after the list/,
  ],
  [
    "a run line with a job link",
    "chore: start; feat: a; summary rdJobLink",
    /NVDA with Chrome: .*\/job\/1\."$/,
  ],
  [
    "a run line with Guidepup's NVDA string",
    "chore: start; feat: a; summary rdRawNvda",
    /NVDA with Firefox: .*NVDA 0\.2\.1-2026\.3/,
  ],
  [
    "a run line naming another pair's browser",
    "chore: start; feat: a; summary rdBrowser",
    /NVDA with Firefox: the line must say "run, NVDA <version>, Firefox <version>.*not "NVDA with Firefox: run, NVDA 2026\.3, Chrome/,
  ],
  [
    "VoiceOver's not run line without a reason",
    "chore: start; feat: a; summary rdNoReason",
    /VoiceOver with Safari: the line must say "not run, <reason>"/,
  ],
  [
    "an NVDA not run line without a reason",
    "chore: start; feat: a; summary rdNvdaNoReason",
    /NVDA with Edge: .*or "not run, <reason>", not "NVDA with Edge: not run\."/,
  ],
  [
    "VoiceOver said to run",
    "chore: start; feat: a; summary rdVoiceOverRun",
    /VoiceOver with Safari: the line must say "not run, <reason>"/,
  ],
  [
    "pairs out of order while the task script is gone: the shape finding comes first",
    "chore: start; tasks gone; feat: a; summary rdOrder",
    /not NVDA with Chrome, NVDA with Firefox, NVDA with Edge, VoiceOver with Safari$/,
  ],
  [
    "run lines without the tail while the task script marks N15",
    "chore: start; tasks N15; feat: a",
    /NVDA with Firefox: the line must name "rows not run: N15 \(#753\)".*not "none"/,
  ],
  [
    "run lines with a tail while the task script marks no row",
    "chore: start; feat: a; summary rdTail",
    /NVDA with Firefox: the line must name no row not run/,
  ],
  [
    "run lines naming N15 while the task script marks N12",
    "chore: start; tasks N15; feat: a; summary rdTail; tasks N12",
    /NVDA with Firefox: the line must name "rows not run: N12 \(#753\)"/,
  ],
  [
    "the Chrome line alone naming a row the task script does not mark",
    "chore: start; tasks N15; feat: a; summary rdTailChrome",
    /NVDA with Chrome: the line must name "rows not run: N15 \(#753\)"/,
  ],
  [
    "the Edge line alone without the tail",
    "chore: start; tasks N15; feat: a; summary rdTailEdge",
    /NVDA with Edge: the line must name "rows not run: N15 \(#753\)"/,
  ],
  [
    "two marked rows named out of the table's order",
    "chore: start; tasks N12+N15; feat: a; summary rdTwoMarksSwapped",
    /NVDA with Firefox: the line must name "rows not run: N12 \(#753\), N15 \(#753\)"/,
  ],
];
// @spec("REL-09")
for (const [name, history, reason] of TAG_FINDINGS)
  test(`REL-09: ${name} is a finding (exit 1), no notes and no version`, () => {
    const r = run(
      history,
      ...(history.includes("tag v0.1.0") ? ["--published", "v0.1.0"] : []),
    );
    assert.deepEqual(
      [r.status, r.stdout, r.notes],
      [1, "", null],
      `stderr: ${r.stderr}`,
    );
    assert.match(r.stderr, /^finding: /);
    assert.match(r.stderr.split("\n")[0], reason);
  });

// A task script the run lines cannot be held to stops the release: could not check (exit 3), the file named
for (const [name, tasks, reason] of [
  ["removed", "gone", /does not exist in 'HEAD'/],
  ["unreadable", "broken", /N1: text outside backticks/],
] as const)
  test(`REL-09: a task script ${name} at HEAD, with run lines in Screen readers, could not be checked (exit 3)`, () => {
    const r = run(`chore: start; tasks ${tasks}; feat: a`);
    assert.deepEqual([r.status, r.stdout, r.notes], [3, "", null], r.stderr);
    assert.match(
      r.stderr,
      /^could not check: docs\/screen-reader-tasks\.md at HEAD, which Screen readers' run lines are held to \(REL-09\)/,
    );
    assert.match(r.stderr.split("\n")[0], reason);
  });

/** The tag job's passing rows: name | history | published | version. */
const TAG_PASSES: [string, string, string, string][] = [
  [
    "the summary rewritten early in the range, then another shipping commit",
    "feat: a; tag v0.1.0; fix: b; = fix: c",
    "v0.1.0",
    "0.1.1",
  ],
  [
    "Security says None without a dot",
    "feat: a; tag v0.1.0; fix: b; summary secNoneBare",
    "v0.1.0",
    "0.1.1",
  ],
  [
    "no base, feat, shaped summary: the notes are the summary, All changes, Added",
    "chore: start; feat: a table; summary secCve",
    "",
    "0.1.0",
  ],
  [
    "base v0.1.0, fix, summary changed since v0.1.0",
    "feat: a; tag v0.1.0; fix: b",
    "v0.1.0",
    "0.1.1",
  ],
  [
    "Security names a GHSA id",
    "chore: start; feat: a; summary secGhsa",
    "",
    "0.1.0",
  ],
  [
    "Upgrade impact says None for a release that is not breaking",
    "feat: a; tag v0.1.0; fix: b; summary upNone",
    "v0.1.0",
    "0.1.1",
  ],
  [
    "Upgrade impact says Not breaking for a release that is not breaking",
    "feat: a; tag v0.1.0; fix: b; summary upNot",
    "v0.1.0",
    "0.1.1",
  ],
  [
    "a breaking release whose Upgrade impact says breaking",
    "feat: a; tag v0.1.0; fix!: b; summary upBreaking",
    "v0.1.0",
    "0.2.0",
  ],
  [
    "a breaking sentence beside a non-breaking aside",
    "feat: a; tag v0.1.0; fix!: b; summary upMixedAside",
    "v0.1.0",
    "0.2.0",
  ],
  [
    "Upgrade impact says breaking in capitals",
    "feat: a; tag v0.1.0; fix!: b; summary upBreakingCaps",
    "v0.1.0",
    "0.2.0",
  ],
  [
    "the first release does not ask for breaking (nothing to break)",
    "chore: start; refactor!: b; summary upNot",
    "",
    "0.1.0",
  ],
  [
    "a breaking commit before the base does not ask for breaking",
    "feat: a; fix!: x; tag v0.1.0; fix: b; summary upNot",
    "v0.1.0",
    "0.1.1",
  ],
  [
    "Screen readers with an item wrapped onto an indented line",
    "chore: start; feat: a; summary rdWrapped",
    "",
    "0.1.0",
  ],
  [
    "Screen readers naming two rows the task script marks, in its order",
    "chore: start; tasks N12+N15; feat: a; summary rdTwoMarks",
    "",
    "0.1.0",
  ],
  [
    "every pair not run: the task script is not read, so one that is gone stops nothing",
    "chore: start; tasks gone; feat: a; summary rdAllNotRun",
    "",
    "0.1.0",
  ],
  [
    "the axe incomplete review of one element",
    "chore: start; feat: a; summary arAxeOne",
    "",
    "0.1.0",
  ],
  [
    "an NVDA pair not run, with the reason",
    "chore: start; feat: a; summary rdNvdaNotRun",
    "",
    "0.1.0",
  ],
  [
    "Screen readers naming the task script's row not run on each NVDA line",
    "chore: start; tasks N15; feat: a; summary rdTail",
    "",
    "0.1.0",
  ],
  [
    "a tag at HEAD that is not published is resumed with the summary",
    "feat: a; tag v0.1.0; feat: b; tag v0.2.0",
    "v0.1.0",
    "0.2.0",
  ],
];
for (const [name, history, published, version] of TAG_PASSES)
  test(`REL-09: ${name}`, () => {
    const r = run(
      published ? `list ${version}; ${history}` : history,
      ...(published ? ["--published", published] : []),
    );
    assert.equal(r.stderr, "");
    assert.deepEqual([r.status, r.stdout], [0, `version=${version}\n`]);
    const summary = r.summary ?? assert.fail("the repository has a summary");
    const notes = r.notes ?? assert.fail("a release writes notes");
    assert.ok(
      notes.startsWith(`${summary.trimEnd()}\n\n## All changes\n\n### `),
      `the notes open with the summary as in the file, a blank line, All changes:\n${notes}`,
    );
    assert.match(
      notes.slice(summary.trimEnd().length),
      new RegExp(
        `^\\n\\n## All changes\\n\\n### (Added|Changed|Fixed|Performance)\\n- .+ \\(${sha}\\)\\n`,
      ),
    );
  });

// @spec("REL-10")
test("REL-10: the tag job: the list at the published base's version is accumulating, no release (exit 0)", () => {
  for (const [history, listed, next] of [
    ["list 0.1.0; feat: a; tag v0.1.0; = feat: b", "0.1.0", "0.2.0"],
    // a declined v0.2.0 and a later fix: the list stays at the declined version, no release
    [
      "list 0.2.0; feat: a; tag v0.1.0; feat: b; tag v0.2.0; = fix: c",
      "0.2.0",
      "0.2.1",
    ],
  ]) {
    const r = run(history, "--published", "v0.1.0");
    assert.deepEqual([r.status, r.stdout, r.notes], [0, "", null], r.stderr);
    assert.equal(
      r.stderr,
      `No release pull request: the release list is for ${listed}; the next release would be ${next}\n`,
    );
  }
});
for (const [name, history, published, reason] of [
  [
    "at neither a tag nor the next version",
    "list 0.1.1; feat: a; tag v0.1.0; feat: b",
    "v0.1.0",
    /0\.1\.1.*0\.2\.0/,
  ],
  [
    "that is missing",
    "feat: a; tag v0.1.0; feat: b",
    "v0.1.0",
    /missing.*0\.2\.0/,
  ],
  [
    "at the patch after a declined release with nothing released since it",
    "list 0.2.1; feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix(docs): x @ spec/x.md",
    "v0.1.0",
    /0\.2\.1/,
  ],
  [
    "at an older of two declined releases",
    "list 0.2.0; feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c; tag v0.2.1; = fix: d",
    "v0.1.0",
    /0\.2\.0.*0\.2\.2/,
  ],
  [
    "older than the published base",
    "list 0.1.0; feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c",
    "v0.1.0 v0.2.0",
    /0\.1\.0.*0\.2\.1/,
  ],
  [
    "that is a version glob",
    "list *; feat: a; tag v0.1.0; feat: b",
    "v0.1.0",
    /is for \*;/,
  ],
] as const)
  test(`REL-10: the tag job: a list ${name} is a finding (exit 1)`, () => {
    const r = run(history, "--published", published);
    assert.deepEqual([r.status, r.stdout, r.notes], [1, "", null], r.stderr);
    assert.match(
      r.stderr.split("\n")[0],
      new RegExp(`^finding: .*${reason.source}`),
    );
  });
test("REL-10: the tag job: a tag of the list's version off HEAD's history is a finding (exit 1)", () => {
  const root = repo("list 0.2.0; feat: a; tag v0.1.0");
  const notesFile = `${root}.md`;
  try {
    git(root, "checkout", "-q", "-b", "side");
    writeFileSync(join(root, "src/lib/side.ts"), "s\n");
    commit(root, "fix: side");
    git(root, "tag", "v0.2.0");
    git(root, "checkout", "-q", "main");
    writeFileSync(join(root, "src/lib/a.ts"), "b\n");
    writeFileSync(join(root, SUMMARY), fresh(99));
    commit(root, "fix: b");
    const r = spawnSync(
      process.execPath,
      [SCRIPT, "--notes", notesFile, "--published", "v0.1.0"],
      { cwd: root, env: childEnv(), encoding: "utf8" },
    );
    assert.deepEqual(
      [r.status, r.stdout, existsSync(notesFile)],
      [1, "", false],
      r.stderr,
    );
    assert.match(r.stderr, /^finding: .*0\.2\.0.*0\.1\.1/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(notesFile, { force: true });
  }
});
test("REL-10: the tag job: a committed list that does not load cannot be checked (exit 3)", () => {
  const root = repo("list 0.2.0; feat: a; tag v0.1.0; feat: b");
  const notesFile = `${root}.md`;
  try {
    writeFileSync(join(root, LIST), "export const release = {\n");
    commit(root, "docs: release list");
    const r = spawnSync(
      process.execPath,
      [SCRIPT, "--notes", notesFile, "--published", "v0.1.0"],
      { cwd: root, env: childEnv(), encoding: "utf8" },
    );
    assert.deepEqual(
      [r.status, r.stdout, existsSync(notesFile)],
      [3, "", false],
      r.stderr,
    );
    assert.match(
      r.stderr,
      /^could not check: site\/src\/release\.ts does not load/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(notesFile, { force: true });
  }
});

test("REL-09: the notes are the summary exactly as in the file, then the groups one heading level down", () => {
  const r = run(
    "chore: start; feat: a table; summary secCve",
    "--prerelease",
    "rehearsal",
  );
  assert.equal(r.status, 0, r.stderr);
  assert.match(
    r.notes ?? "",
    new RegExp(
      `^${(VARIANTS.secCve ?? "").trimEnd().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n\\n## All changes\\n\\n### Added\\n- a table \\(${sha}\\)\\n$`,
    ),
  );
});

// Regression rows: these pass today and must keep passing (nothing released, the summary is not read).
test("REL-09: regression: docs only since v0.1.0 and an unchanged summary is no release and no finding", () => {
  const r = run(
    "feat: a; tag v0.1.0; = docs: a guide",
    "--published",
    "v0.1.0",
  );
  assert.deepEqual([r.status, r.stdout, r.stderr, r.notes], [0, "", "", null]);
});
test("REL-09: regression: no release, so a missing or malformed summary is not read", () => {
  for (const variant of ["missing", "swapped"]) {
    const r = run(`chore: start; docs: a guide; summary ${variant}`);
    assert.deepEqual(
      [r.status, r.stdout, r.stderr, r.notes],
      [0, "", "", null],
      variant,
    );
  }
});

// ---- the pull-request check: --since <rev>

/** The check on `history` with `tag base` as the range's start; the same output rules for pass and finding. */
function since(history: string, rev = "base") {
  const root = repo(history);
  try {
    const r = spawnSync(process.execPath, [SCRIPT, "--since", rev], {
      cwd: root,
      env: childEnv(),
      encoding: "utf8",
    });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const SINCE_FINDINGS: [string, string, Finding][] = [
  [
    "a fix and the summary rewritten, then restored to the range base's text",
    "feat: a; tag base; fix: b; summary @base; list 0.1.0",
    /not rewritten since base/,
  ],
  [
    "a fix and the summary unchanged in the range",
    "feat: a; tag base; = fix: b; list 0.1.0",
    /release-summary\.md/,
  ],
  [
    "a breaking refactor! and the summary unchanged in the range",
    "feat: a; tag base; = refactor!: b; list 0.1.0",
    /release-summary\.md/,
  ],
  [
    "a README change as fix and the summary unchanged in the range",
    "feat: a; tag base; = fix: the readme @ README.md; list 0.1.0",
    /release-summary\.md/,
  ],
  [
    "a fix and the summary removed in the range",
    "feat: a; tag base; fix: b; summary missing; list 0.1.0",
    /release-summary\.md/,
  ],
  [
    "a breaking change in the range after a stable version and Upgrade impact says Not breaking",
    "feat: a; tag v0.1.0; tag base; fix!: b; summary upNot; list 0.2.0",
    /Upgrade impact|breaking/i,
  ],
  [
    "a BREAKING CHANGE footer in the range after a stable version and Upgrade impact says None",
    "feat: a; tag v0.1.0; tag base; fix: b\\n\\nBREAKING CHANGE: gone; summary upNone; list 0.2.0",
    /Upgrade impact|breaking/i,
  ],
  [
    "one shipping commit among docs commits, the summary unchanged",
    "feat: a; tag base; = docs: x; = fix: b; = docs: y; list 0.1.0",
    /release-summary\.md/,
  ],
];
for (const [name, history, reason] of SINCE_FINDINGS)
  test(`REL-09: pull request: ${name} is a finding (exit 1)`, () => {
    const r = since(history);
    assert.deepEqual([r.status, r.stdout], [1, ""], `stderr: ${r.stderr}`);
    assert.match(r.stderr, /^finding: /);
    assert.match(r.stderr.split("\n")[0], reason);
  });

const SINCE_PASSES: [string, string][] = [
  [
    "the summary rewritten early in the range, then another shipping commit",
    "feat: a; tag base; fix: b; = fix: c; list 0.1.0",
  ],
  [
    "a breaking change after a prerelease tag only does not ask for breaking",
    "feat: a; tag v0.1.0-rehearsal.0; tag base; fix!: b; summary upNot; list 0.1.0",
  ],
  [
    "a fix and the summary changed in the range",
    "feat: a; tag base; fix: b; list 0.1.0",
  ],
  [
    "a feat and the summary changed in the range",
    "feat: a; tag base; feat: b; list 0.1.0",
  ],
  [
    "the summary changed by its own commit after the fix",
    "feat: a; tag base; = fix: b; summary secGhsa; list 0.1.0",
  ],
  [
    "a breaking change in the range and Upgrade impact says breaking",
    "feat: a; tag base; fix!: b; summary upBreaking; list 0.1.0",
  ],
  [
    "a breaking commit before the range does not ask for breaking",
    "feat: a; fix!: x; tag base; fix: b; summary upNot; list 0.1.0",
  ],
  [
    "a breaking change before any stable version does not ask for breaking",
    "feat: a; tag base; fix!: b; summary upNot; list 0.1.0",
  ],
  [
    "a fix without a breaking change and Upgrade impact says Not breaking",
    "feat: a; tag base; fix: b; summary upNot; list 0.1.0",
  ],
  [
    "a feat that changes no shipped file",
    "feat: a; tag base; = feat(gate): x @ scripts/x.ts",
  ],
  [
    "a package.json change of scripts only",
    "feat: a; tag base; = feat(gate): x @ package.json#scripts",
  ],
  [
    "a docs commit only and the summary unchanged",
    "feat: a; tag base; = docs: a guide",
  ],
  [
    "a docs commit only and no summary at all (not read)",
    "feat: a; tag base; summary missing; = docs: a guide",
  ],
  [
    "types that release nothing and a malformed summary (not read)",
    "feat: a; tag base; summary swapped; = test: x; = chore: x; = ci: x; = refactor: x",
  ],
  ["no commit in the range", "feat: a; tag base"],
];
for (const [name, history] of SINCE_PASSES)
  test(`REL-09: pull request: ${name} passes (exit 0, one PASS line)`, () => {
    const r = since(history);
    assert.deepEqual([r.status, r.stderr], [0, ""], `stderr: ${r.stderr}`);
    assert.match(
      r.stdout,
      /^PASS release-summary: \d+ commit\(s\) in base\.\.HEAD[^\n]*\n$/,
    );
  });

test("REL-09: pull request: an unknown revision cannot be checked (exit 3)", () => {
  const r = since("feat: a; fix: b", "no-such-rev");
  assert.deepEqual([r.status, r.stdout], [3, ""]);
  assert.match(
    r.stderr,
    /^could not check: no-such-rev is not a commit of this clone/,
  );
});

test("REL-09: pull request: --since without a revision is a usage error that says to fetch origin's main (exit 2)", () => {
  // pnpm gate passes $(git merge-base origin/main HEAD), which is empty in a clone without that ref
  for (const args of [["--since"], ["--since", ""]]) {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], {
      env: childEnv(),
      encoding: "utf8",
    });
    assert.deepEqual([r.status, r.stdout], [2, ""], args.join(" "));
    assert.match(
      r.stderr,
      /^usage: --since needs a revision[^\n]*git fetch origin main/,
      args.join(" "),
    );
  }
});

test("REL-09: pull request: --since together with a tag-job option is a usage error (exit 2)", () => {
  const root = repo("feat: a; tag base; fix: b");
  try {
    for (const extra of [
      ["--notes", join(root, "n.md")],
      ["--published", "v0.1.0"],
      ["--prerelease", "rehearsal"],
    ]) {
      const r = spawnSync(
        process.execPath,
        [SCRIPT, "--since", "base", ...extra],
        { cwd: root, env: childEnv(), encoding: "utf8" },
      );
      assert.deepEqual([r.status, r.stdout], [2, ""], extra[0]);
    }
    assert.equal(existsSync(join(root, "n.md")), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("REL-09: pull request: a stable tag off HEAD's history does not ask for breaking", () => {
  const root = repo("feat: a; tag base");
  try {
    git(root, "checkout", "-q", "-b", "side");
    writeFileSync(join(root, "src/lib/side.ts"), "s\n");
    commit(root, "fix: side");
    git(root, "tag", "v0.1.0");
    git(root, "checkout", "-q", "main");
    writeFileSync(join(root, "src/lib/a.ts"), "b\n");
    writeFileSync(join(root, SUMMARY), VARIANTS.upNot!);
    commit(root, "fix!: b");
    // v0.1.0 is no base off HEAD's history, but its version is taken (REL-02): the release is 0.1.1
    writeList(root, "0.1.1");
    const r = spawnSync(process.execPath, [SCRIPT, "--since", "base"], {
      cwd: root,
      env: childEnv(),
      encoding: "utf8",
    });
    assert.deepEqual([r.status, r.stderr], [0, ""]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ---- REL-10: the release list holds the version the range's release would get

const LIST_PASSES: [string, string][] = [
  [
    "a feat in the range after v0.1.0, the list at 0.2.0",
    "feat: a; tag v0.1.0; tag base; feat: b; list 0.2.0",
  ],
  [
    "a fix in the range after v0.1.0, the list at 0.1.1",
    "feat: a; tag v0.1.0; tag base; fix: b; list 0.1.1",
  ],
  [
    "a feat before the range and a fix in it: one release holds both",
    "feat: a; tag v0.1.0; feat: b; tag base; fix: c; list 0.2.0",
  ],
  [
    "no stable tag, a feat in the range, the list at 0.1.0",
    "feat: a; tag base; feat: b; list 0.1.0",
  ],
  [
    "a breaking feat! after v1.0.0, the list at 2.0.0",
    "feat: a; tag v1.0.0; tag base; feat!: b; summary upBreaking; list 2.0.0",
  ],
  [
    "a re-run after the release's own tag is made at HEAD: the tag is resumed, not the base",
    "feat: a; tag v0.1.0; tag base; feat: b; list 0.2.0; tag v0.2.0",
  ],
  [
    "the list committed before the releasing commit in the range",
    "feat: a; tag v0.1.0; tag base; list 0.2.0; feat: b",
  ],
  [
    "the list committed after the releasing commit in the range",
    "feat: a; tag v0.1.0; tag base; feat: b; list 0.2.0",
  ],
  [
    "a docs commit only in the range, the list at the tagged version",
    "feat: a; tag v0.1.0; list 0.1.0; tag base; = docs: x",
  ],
  [
    "accumulating: a feat in the range after v0.1.0, the list at 0.1.0 and the summary unchanged",
    "list 0.1.0; feat: a; tag v0.1.0; tag base; = feat: b",
  ],
  [
    "accumulating: the list stale before the releasing commit and never updated",
    "feat: a; tag v0.1.0; list 0.1.0; tag base; feat: b",
  ],
  [
    "accumulating: a breaking change and Upgrade impact rewritten in the range",
    "list 0.1.0; feat: a; tag v0.1.0; tag base; fix!: b; summary upBreaking",
  ],
  [
    "a release pull request: the list moved to 0.2.0 and the summary rewritten in the range",
    "list 0.1.0; feat: a; tag v0.1.0; = feat: b; tag base; list 0.2.0; summary secGhsa",
  ],
  [
    "a fix on a pending release: the list already at 0.2.0, the summary rewritten since v0.1.0",
    "feat: a; tag v0.1.0; feat: b; list 0.2.0; tag base; = fix: c",
  ],
  [
    "accumulating: a breaking change before the range only, the summary unchanged in it",
    "list 0.1.0; feat: a; tag v0.1.0; fix!: b; tag base; = feat: c",
  ],
  [
    "accumulating: a breaking change whose range changes Upgrade impact only",
    "list 0.1.0; feat: a; tag v0.1.0; summary upNone; tag base; = fix!: b; summary upBreaking",
  ],
  [
    "a feat since v0.1.0, a docs-only range, the list at 0.1.0",
    "list 0.1.0; feat: a; tag v0.1.0; feat: b; tag base; = docs: x",
  ],
  [
    "a feat after a declined v0.2.0 releases 0.3.0, as the tag job does",
    "feat: a; tag v0.1.0; feat: b; tag v0.2.0; tag base; feat: c; list 0.3.0",
  ],
  [
    "a docs commit only in the range, no list at all (not read)",
    "feat: a; tag v0.1.0; tag base; = docs: x",
  ],
];
// @spec("REL-10")
for (const [name, history] of LIST_PASSES)
  test(`REL-10: pull request: ${name} passes (exit 0)`, () => {
    const r = since(history);
    assert.deepEqual([r.status, r.stderr], [0, ""], `stderr: ${r.stderr}`);
  });

/** Rows: name, history, the versions the first line names, and what else it names (default: the list file). */
const LIST_FINDINGS: [string, string, string[], RegExp?][] = [
  [
    "a fix in the range after v0.1.0, the list at 0.2.0",
    "feat: a; tag v0.1.0; tag base; fix: b; list 0.2.0",
    ["0.2.0", "0.1.0", "0.1.1"],
  ],
  [
    "a feat before the range and a fix in it, the list at 0.1.1 (the range's own commits alone)",
    "feat: a; tag v0.1.0; feat: b; tag base; fix: c; list 0.1.1",
    ["0.1.1", "0.1.0", "0.2.0"],
  ],
  [
    "a feat in the range with no stable tag, the list at 0.2.0",
    "feat: a; tag base; feat: b; list 0.2.0",
    ["0.2.0", "0.1.0"],
  ],
  [
    "a feat! after v1.0.0, the list at 1.1.0",
    "feat: a; tag v1.0.0; tag base; feat!: b; summary upBreaking; list 1.1.0",
    ["1.1.0", "1.0.0", "2.0.0"],
  ],
  [
    "a fix released before the range, a feat in it, the list at the fix's 0.1.1",
    "list 0.1.1; feat: a; tag v0.1.0; fix: b; tag base; feat: c",
    ["0.1.1", "0.1.0", "0.2.0"],
  ],
  [
    "nothing released since v0.1.0 and the list moved to 0.1.1 in the range",
    "list 0.1.0; feat: a; tag v0.1.0; tag base; list 0.1.1",
    ["0.1.1", "0.1.0"],
  ],
  [
    "a release pull request whose summary changed since v0.1.0 but not in the range",
    "list 0.1.0; feat: a; tag v0.1.0; feat: b; tag base; list 0.2.0",
    [],
    /release-summary\.md not rewritten since base/,
  ],
  [
    "a release pull request that creates the list at 0.2.0 and leaves the summary as it was",
    "feat: a; tag v0.1.0; feat: b; tag base; list 0.2.0",
    [],
    /release-summary\.md not rewritten since base/,
  ],
  [
    "an accumulating breaking change whose Upgrade impact is unchanged in the range",
    "list 0.1.0; feat: a; tag v0.1.0; tag base; = fix!: b",
    [],
    /Upgrade impact/,
  ],
  [
    "an accumulating breaking change that changes Security but not Upgrade impact",
    "list 0.1.0; feat: a; tag v0.1.0; summary upNone; tag base; = fix!: b; summary secGhsa",
    [],
    /Upgrade impact/,
  ],
  [
    "an accumulating breaking change whose Upgrade impact now says Not breaking",
    "list 0.1.0; feat: a; tag v0.1.0; tag base; = fix!: b; summary upNot",
    [],
    /Upgrade impact/,
  ],
  [
    "an accumulating breaking change that removes the summary",
    "list 0.1.0; feat: a; tag v0.1.0; tag base; = fix!: b; summary missing",
    [],
    /Upgrade impact/,
  ],
  [
    "a feat since v0.1.0, a docs-only range, the list at 0.1.1",
    "list 0.1.1; feat: a; tag v0.1.0; feat: b; tag base; = docs: x",
    ["0.1.1", "0.1.0", "0.2.0"],
  ],
  [
    "nothing since v0.1.0, the range changes only the summary, the list at 0.2.0",
    "list 0.2.0; feat: a; tag v0.1.0; tag base; summary secGhsa",
    ["0.2.0", "0.1.0"],
  ],
  [
    "nothing since v0.1.0 and the list removed in the range",
    "list 0.1.0; feat: a; tag v0.1.0; tag base; list none",
    ["0.1.0"],
  ],
  [
    "a fix in the range and no release list",
    "feat: a; tag v0.1.0; tag base; fix: b; list none",
    ["0.1.0", "0.1.1"],
  ],
];
const noDigitAround = (v: string): RegExp =>
  new RegExp(`(?<!\\d)${v.replaceAll(".", "\\.")}(?!\\d)`);
for (const [
  name,
  history,
  versions,
  names = /site\/src\/release\.ts/,
] of LIST_FINDINGS)
  test(`REL-10: pull request: ${name} is a finding (exit 1)`, () => {
    const r = since(history);
    assert.deepEqual([r.status, r.stdout], [1, ""], `stderr: ${r.stderr}`);
    const first = r.stderr.split("\n")[0];
    assert.match(first, /^finding: /);
    assert.match(first, names);
    for (const v of versions) assert.match(first, noDigitAround(v));
  });

test("REL-10: pull request: the PASS line names the release list's version", () => {
  const r = since("feat: a; tag v0.1.0; tag base; feat: b; list 0.2.0");
  assert.match(r.stdout, /site\/src\/release\.ts is for 0\.2\.0\n$/);
});

// A release list the check cannot read: name, the list's text (null: the committed list 0.2.0, changed but not
// committed), and what the reason names
const LIST_UNREADABLE: [string, string | null, RegExp][] = [
  ["a syntax error", "export const release = {\n", /does not load/],
  ["no release export", "export const other = {};\n", /no release/],
  ["a null release", "export const release = null;\n", /no release/],
  [
    "a version that is no string",
    "export const release = { version: 0.2 };\n",
    /no release/,
  ],
  ["uncommitted changes", null, /uncommitted changes/],
];
for (const [name, text, reason] of LIST_UNREADABLE)
  test(`REL-10: pull request: a release list with ${name} cannot be checked (exit 3)`, () => {
    const root = repo("feat: a; tag v0.1.0; tag base; feat: b; list 0.2.0");
    try {
      writeFileSync(
        join(root, LIST),
        text ?? `export const release = { version: "0.1.0" };\n`,
      );
      if (text !== null) commit(root, "docs: release list");
      const r = spawnSync(process.execPath, [SCRIPT, "--since", "base"], {
        cwd: root,
        env: childEnv(),
        encoding: "utf8",
      });
      assert.deepEqual([r.status, r.stdout], [3, ""], `stderr: ${r.stderr}`);
      assert.match(r.stderr, /^could not check: site\/src\/release\.ts /);
      assert.match(r.stderr, reason);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
