// The trace step (G6): reads the spec statements, the @spec markers in the tests and the shared test run's results,
// and says which statements have a passing test, which fail the check, which no marker names (listed, exit 0) and
// which are held by review (listed, exit 0).
// It writes the shared test run's report to reports/test/ and each marked test file's results to reports/trace/.
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import {
  fingerprint,
  freshReports,
  HERE,
  isBrowserSpec,
  isResult,
  NA,
  reportFile,
  result,
  tail,
  testRun,
} from "./gate-step.ts";
import type { Result, VitestReport } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";
import { NODE_REPORT } from "./test-results.ts";

export interface Statement {
  id: string;
  file: string;
  line: number; // 1-based line of the `**ID**` line
  review: boolean; // its layer is review alone: no test names it, and it blocks no release (gates.md G6)
  traces: string[]; // the PRD ids its `- Traces:` bullet names
}

const STATEMENT = /^\*\*([A-Z][A-Z0-9]*-\d+)\*\*/;
/**
 * A line that looks like a statement's id but is not one the reader takes (a typo would hide the statement): bold, a
 * word, a hyphen and a digit, with at most stray punctuation inside the bold. Stated limits, not handled: an id in
 * underscores (`__X-05__`), in a blockquote, a list item or indented, a three-part id, extra words inside the bold, an
 * orphan `- Reason:` line.
 */
const LOOSE =
  /^\*\*\s*[A-Za-z][A-Za-z0-9]*\s*-\s*\d[A-Za-z0-9]*\s*[:.,;!]?\s*\*\*/;
const FENCE = /^\s*(?:```|~~~)/;
/**
 * The layer of a statement that review holds, by design untested: `review` alone, in any case, with or without the
 * full stop. It is read over the whole bullet, its indented continuation lines included.
 */
const REVIEW = /^- Layer: review\.?$/i;

/**
 * Which lines sit in a code fence, the fence lines included: inside one nothing is an id or a heading. A fence left
 * open would swallow the rest of the file, so it is a problem pushed to `problems`.
 */
function fences(file: string, lines: string[], problems: string[]): boolean[] {
  let open = -1;
  const fenced = lines.map((l, i) => {
    const edge = FENCE.test(l);
    if (edge) open = open < 0 ? i : -1;
    return edge || open >= 0;
  });
  if (open >= 0) problems.push(`${file}:${open + 1}: unclosed code fence`);
  return fenced;
}

/**
 * The statements of one spec file. A statement runs from its `**ID**` line to the next one (or a heading); one
 * lacking its `- Reason:` line or its `- Layer:` line after it is a problem.
 */
export function parseSpec(
  file: string,
  text: string,
): { statements: Statement[]; problems: string[] } {
  const lines = text.split("\n");
  const statements: Statement[] = [];
  const problems: string[] = [];
  const fenced = fences(file, lines, problems);
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue;
    const id = STATEMENT.exec(lines[i])?.[1];
    if (!id) {
      if (LOOSE.test(lines[i]))
        problems.push(
          `${file}:${i + 1}: looks like a statement id, which is **ABC-01**`,
        );
      continue;
    }
    let end = i + 1;
    while (
      end < lines.length &&
      (fenced[end] || (!STATEMENT.test(lines[end]) && !/^#/.test(lines[end])))
    )
      end++;
    const block = lines.slice(i, end);
    const reason = block.findIndex((l) => l.startsWith("- Reason:"));
    const layer = block.findIndex(
      (l, n) => n > reason && l.startsWith("- Layer:"),
    );
    const at = `${file}:${i + 1}: ${id}`;
    if (reason < 0) problems.push(`${at}: no "- Reason:" line`);
    else if (layer < 0) problems.push(`${at}: no "- Layer:" line`);
    const traces = block.findIndex(
      (l, n) => !fenced[i + n] && l.startsWith("- Traces:"),
    );
    statements.push({
      id,
      file,
      line: i + 1,
      review:
        layer >= 0 &&
        REVIEW.test(bullet(block, layer).replace(/\s+/g, " ").trim()),
      traces:
        traces < 0
          ? []
          : (bullet(block, traces).match(/\bPRD-[A-Z]+\d+\b/g) ?? []),
    });
  }
  if (!statements.length) problems.push(`${file}: no statement found`);
  return { statements, problems };
}

const PRD_FILE = "docs/PRD.md";
const REQUIREMENT = /^#### (PRD-[A-Z]+\d+)\s*$/;
/** A heading naming a PRD id that the reader does not take as a requirement (a typo would hide a must). */
const LOOSE_REQUIREMENT = /^#{1,6}\s*PRD-/i;
const PRIORITY = /^- \*\*Priority:\*\* (.*?)\.?$/;
const PRIORITIES = new Set(["must", "should", "later"]);

/**
 * The PRD's requirement ids and its musts, in their order: each `#### PRD-<id>` section, up to the next heading
 * outside a code fence, holds one `- **Priority:**` line. A section with none or two, a word the reader does not know,
 * an id defined twice or a heading that looks like a requirement but is not one is a problem, so a must is never
 * dropped from the list unseen.
 */
export function parsePrd(text: string): {
  ids: string[];
  musts: string[];
  problems: string[];
} {
  const lines = text.split("\n");
  const ids: string[] = [];
  const musts: string[] = [];
  const problems: string[] = [];
  const fenced = fences(PRD_FILE, lines, problems);
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue;
    const id = REQUIREMENT.exec(lines[i])?.[1];
    if (!id) {
      if (LOOSE_REQUIREMENT.test(lines[i]))
        problems.push(
          `${PRD_FILE}:${i + 1}: looks like a requirement heading, which is "#### PRD-A1"`,
        );
      continue;
    }
    const where = `${PRD_FILE}:${i + 1}: ${id}`;
    if (ids.includes(id)) problems.push(`${where}: defined twice`);
    ids.push(id);
    let end = i + 1;
    while (end < lines.length && (fenced[end] || !/^#/.test(lines[end]))) end++;
    const words = lines
      .slice(i + 1, end)
      .filter((l, n) => !fenced[i + 1 + n])
      .map((l) => PRIORITY.exec(l)?.[1])
      .filter((w) => w !== undefined);
    if (words.length !== 1)
      problems.push(
        `${where}: ${words.length ? "more than one" : "no"} "- **Priority:**" line`,
      );
    else if (!PRIORITIES.has(words[0]))
      problems.push(
        `${where}: priority "${words[0]}" is not must, should or later`,
      );
    else if (words[0] === "must") musts.push(id);
  }
  return { ids, musts, problems };
}

/**
 * The PRD's musts that no statement's Traces line names: listed, blocking nothing (gates.md G6). A Traces id the PRD
 * does not hold is a problem, so a typo cannot pass for a trace. A PRD that is not tracked cannot be checked.
 */
function untracedMusts(
  root: string,
  list: Set<string>,
  statements: Statement[],
): string | { untraced: string[]; problems: string[] } {
  if (!list.has(PRD_FILE))
    return `${PRD_FILE} is not tracked: the PRD musts cannot be read`;
  const prd = parsePrd(readFileSync(join(root, PRD_FILE), "utf8"));
  const known = new Set(prd.ids);
  const unknown = statements.flatMap((s) =>
    s.traces
      .filter((t) => !known.has(t))
      .map(
        (t) =>
          `${s.file}:${s.line}: ${s.id}: traces ${t}, which ${PRD_FILE} does not hold`,
      ),
  );
  const traced = new Set(statements.flatMap((s) => s.traces));
  return {
    untraced: prd.musts.filter((id) => !traced.has(id)),
    problems: [...prd.problems, ...unknown],
  };
}

/** The bullet that starts at `block[at]`, with its indented continuation lines. */
function bullet(block: string[], at: number): string {
  let end = at + 1;
  while (end < block.length && /^\s+\S/.test(block[end])) end++;
  return block.slice(at, end).join(" ");
}

export interface Marker {
  id: string;
  file: string;
  line: number; // of the marker comment
  from: number; // first and last line of the code statement it leads
  to: number;
  // `.only`, `.skip`, `.todo`, `.fails`, or an options object with one of those names or node:test's `expectFailure`
  // set to `true` or a string
  modifiers: string[];
}

const MARKER = /^\/\/ @spec\("([^"]+)"\)\s*$/;
const MODIFIERS = new Set(["only", "skip", "todo", "fails", "expectFailure"]);
/**
 * The test runner's entry points: a modifier counts only on a call chain rooted at one of these, never in test data.
 * Stated limit: a chain rooted elsewhere (the result of `it.extend`, an alias) is not seen; the results still show a
 * skip or todo, not a `.fails` or `.only`.
 */
const ROOTS = new Set(["test", "it", "describe", "suite"]);
/**
 * Any comment that mentions `@spec` (any case, any spacing, even inside a longer word) must be a marker in the one
 * position, or it is a problem.
 */
const SPEC_LIKE = /@\s*spec/i;

/**
 * The `// @spec("ID")` markers of one test source, each attached to the code statement it leads in the same
 * block (TypeScript's scanner finds the comments, so marker text inside a string is not read). A marker that leads no
 * statement names nothing, and a comment that mentions `@spec` without being a marker is a mistake: both are problems.
 */
export function readMarkers(
  file: string,
  text: string,
): { markers: Marker[]; problems: string[] } {
  const ts = createRequire(join(HERE, "..", "package.json"))(
    "typescript",
  ) as typeof import("typescript");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const markers: Marker[] = [];
  const problems: string[] = [];
  const lineOf = (pos: number) =>
    sf.getLineAndCharacterOfPosition(pos).line + 1;
  const modifiersOf = (stmt: import("typescript").Statement): string[] => {
    const found = new Set<string>();
    const walk = (n: import("typescript").Node): void => {
      if (ts.isCallExpression(n)) {
        // The call chain `test.skip.each(...)(...)`: names along it, down to the root identifier
        const names: string[] = [];
        let e: import("typescript").Expression = n.expression;
        while (ts.isPropertyAccessExpression(e) || ts.isCallExpression(e)) {
          if (ts.isPropertyAccessExpression(e)) names.push(e.name.text);
          e = e.expression;
        }
        if (ts.isIdentifier(e) && ROOTS.has(e.text)) {
          for (const name of names)
            if (MODIFIERS.has(name)) found.add(`.${name}`);
          for (const arg of n.arguments)
            if (ts.isObjectLiteralExpression(arg))
              for (const p of arg.properties)
                if (
                  ts.isPropertyAssignment(p) &&
                  MODIFIERS.has(p.name.getText(sf)) &&
                  (p.initializer.kind === ts.SyntaxKind.TrueKeyword ||
                    ts.isStringLiteralLike(p.initializer))
                )
                  found.add(
                    `{ ${p.name.getText(sf)}: ${p.initializer.getText(sf)} }`,
                  );
        }
      }
      ts.forEachChild(n, walk);
    };
    walk(stmt);
    return [...found];
  };
  // A marker is a leading comment of its statement as TypeScript defines one; no adjacency is required.
  /** The marker comments in the trivia at `pos`, each with `stmt` (the code statement they lead) or none. */
  const comments = (pos: number, stmt?: import("typescript").Statement) => {
    let named = false; // a statement has one marker
    for (const c of ts.getLeadingCommentRanges(text, pos) ?? []) {
      const comment = text.slice(c.pos, c.end);
      if (!SPEC_LIKE.test(comment)) continue;
      read.add(c.pos);
      const m = MARKER.exec(comment);
      const at = `${file}:${lineOf(c.pos)}`;
      if (!m) problems.push(`${at}: malformed @spec marker`);
      else if (!stmt) problems.push(`${at}: ${m[1]}: names no statement`);
      else if (named)
        problems.push(`${at}: ${m[1]}: two markers on one statement`);
      else {
        named = true;
        markers.push({
          id: m[1],
          file,
          line: lineOf(c.pos),
          from: lineOf(stmt.getStart(sf)),
          to: lineOf(stmt.end),
          modifiers: modifiersOf(stmt),
        });
      }
    }
  };
  const read = new Set<number>(); // the comments a recognised position gave
  const visit = (node: import("typescript").Node): void => {
    const list =
      ts.isSourceFile(node) ||
      ts.isBlock(node) ||
      ts.isModuleBlock(node) ||
      ts.isCaseClause(node) ||
      ts.isDefaultClause(node)
        ? node.statements
        : undefined;
    if (list) {
      for (const stmt of list) comments(stmt.pos, stmt);
      comments(list.end);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  // Fail closed: one marker position (a leading comment of its statement); a comment like a marker anywhere else is
  // a finding.
  // Every comment comes from the scanner, as the leading or trailing trivia of some token: strings and regexes are
  // never mistaken for comments, whatever they hold.
  const all = new Map<number, number>();
  const scan = (n: import("typescript").Node): void => {
    for (const c of [
      ...(ts.getLeadingCommentRanges(text, n.pos) ?? []),
      ...(ts.getTrailingCommentRanges(text, n.end) ?? []),
    ])
      all.set(c.pos, c.end);
    n.getChildren(sf).forEach(scan);
  };
  scan(sf);
  for (const [pos, end] of all)
    if (SPEC_LIKE.test(text.slice(pos, end)) && !read.has(pos))
      problems.push(
        `${file}:${lineOf(pos)}: a @spec comment outside the one recognised position (a leading comment of its statement as TypeScript defines one; no adjacency is required)`,
      );
  return { markers, problems };
}

/** A test source: `.test.` or `.spec.` JavaScript or TypeScript. */
const TEST_SOURCE = /\.(?:test|spec)\.[cm]?[jt]s$/;
/** The Windows workflow's NVDA tests (A11Y-50): their markers are read, their results are that run's (REL-13). */
const WINDOWS_SOURCE = "windows/nvda-tasks.ts";
/** The folders the gate expects Vitest to run; a marker in a test file there that the run misses cannot be checked. */
const COVERED = /^(?:src|site|test)\//;

/**
 * The tracked test sources, sorted by what the trace does with them: `read` (results are read, except a browser
 * spec's, which are the browser step's), `scripts` (the gate's own node:test files, whose markers are read but whose
 * results this step does not read) and `stray` (outside the covered folders and scripts/: the trace cannot say it ran
 * them; their markers are not read). Canary fixtures are inputs, never tests, and appear nowhere. Stated limit: a
 * marker in a stray test file, a helper, a .tsx or a .svelte file is not seen: the step reads markers only in files
 * TEST_SOURCE matches, under src/, site/, test/ or scripts/, and in WINDOWS_SOURCE, which `trace` adds itself.
 */
export function traceSources(list: Set<string>): {
  read: string[];
  scripts: string[];
  stray: string[];
} {
  const sources = [...list]
    .filter((f) => TEST_SOURCE.test(f) && !f.startsWith("scripts/canaries/"))
    .sort();
  return {
    read: sources.filter((f) => COVERED.test(f)),
    scripts: sources.filter((f) => f.startsWith("scripts/")),
    stray: sources.filter((f) => !COVERED.test(f) && !f.startsWith("scripts/")),
  };
}

/** A problem line for each marker that names no spec statement, and for each that names a statement held by review. */
export function judgeMarkers(
  markers: Marker[],
  statements: Statement[],
): string[] {
  const byId = new Map(statements.map((s) => [s.id, s]));
  return markers.flatMap((m) => {
    const at = `${m.file}:${m.line}: ${m.id}`;
    const s = byId.get(m.id);
    if (!s) return [`${at}: no spec holds this statement`];
    return s.review
      ? [
          `${at}: the statement is held by review (its layer), so no test names it`,
        ]
      : [];
  });
}

/** One test as the Vitest JSON reports it: its own line, its name and how it ended. */
export interface Ran {
  line: number;
  name: string;
  status: string;
}

/**
 * What the results say about each marker: a test counts for a marker when it ran in the marker's file on a line inside
 * the code statement the marker leads (the JSON's `location` is the test's own line). A marked statement with a
 * modifier, a failed or skipped test, or no test at all in a file that ran is a finding; a file that did not run at
 * all cannot be checked. `ok` holds each marker with no modifier and at least one test, all passed. Limit: a test
 * that a helper defines (the call is not under the marked statement) has no line there, so such a marker reports
 * "no test ran": loud, never a silent pass.
 */
export function judgeResults(
  markers: Marker[],
  ran: Map<string, Ran[]>,
): { findings: string[]; cannot: string[]; ok: Marker[] } {
  const findings: string[] = [];
  const cannot: string[] = [];
  const ok: Marker[] = [];
  for (const m of markers) {
    const at = `${m.file}:${m.line}: ${m.id}`;
    const tests = ran
      .get(m.file)
      ?.filter((t) => t.line >= m.from && t.line <= m.to);
    const bad = tests?.filter((t) => t.status !== "passed");
    if (!tests)
      cannot.push(
        `${at}: the test file is not in the results (it did not run)`,
      );
    else if (m.modifiers.length)
      findings.push(`${at}: the test uses ${m.modifiers.join(", ")}`);
    else if (!tests.length)
      findings.push(
        `${at}: no test ran under the marker (lines ${m.from}-${m.to})`,
      );
    else if (bad?.length)
      findings.push(
        `${at}: ${bad.map((t) => `${word(t.status)}: ${t.name}`).join("; ")}`,
      );
    else ok.push(m);
  }
  return { findings, cannot, ok };
}

/** Vitest's `pending`, `skipped` and `disabled` all mean the test did not run. */
const word = (status: string): string =>
  ["pending", "skipped", "disabled"].includes(status) ? "skipped" : status;

/** The tests of a Vitest report by file (relative to the real root, which the JSON names). */
function testsByFile(report: VitestReport, root: string): Map<string, Ran[]> {
  const real = realpathSync(root);
  return new Map(
    report.testResults.map((r) => [
      relative(real, r.name),
      r.assertionResults.map((a) => ({
        line: a.location?.line ?? 0,
        name: a.fullName,
        status: a.status,
      })),
    ]),
  );
}

/** A statement id defined twice: both places are named. */
function duplicateIds(statements: Statement[]): string[] {
  const first = new Map<string, Statement>();
  const found: string[] = [];
  for (const s of statements) {
    const was = first.get(s.id);
    if (was)
      found.push(
        `${s.file}:${s.line}: ${s.id}: also defined at ${was.file}:${was.line}`,
      );
    else first.set(s.id, s);
  }
  return found;
}

// The spec statements each check-repo step proves whole when it passes, written out so a search for an id finds its
// step. trace counts a statement no marker names as tested by a gate step when every step that names it passed earlier
// in the same run (gates.md G6); a statement a step proves only in part is not here. An id here that no spec holds
// counts nothing; trace.test.ts holds each id to a statement and to its step's script.
export const PROVES: Record<string, string[]> = {
  dependencies: ["SUP-04"],
  supply: [
    ...["SUP-01", "SUP-03", "SUP-06", "SUP-07", "SUP-08"],
    ...["SUP-09", "SUP-10"],
    ...["REL-01", "REL-03", "REL-05", "REL-06", "REL-07", "REL-12", "REL-13"],
  ],
  stylesheet: [
    ...["THEME-01", "THEME-02", "THEME-04", "THEME-12", "THEME-13"],
    ...["THEME-17", "THEME-33", "THEME-34", "THEME-46", "THEME-47"],
    ...["THEME-57"],
  ],
  package: [
    ...["PKG-01", "PKG-02", "PKG-03", "PKG-04", "PKG-07", "PKG-08"],
    ...["PKG-11", "PKG-12", "PKG-13"],
    ...["REL-08", "THEME-01", "THEME-02", "THEME-04"],
  ],
  size: ["SIZE-01", "SIZE-02", "SIZE-03", "SIZE-04", "SIZE-05"],
  consumer: [
    ...["CON-01", "CON-02", "CON-03", "CON-04", "CON-05", "CON-09"],
    ...["CON-11", "CON-14", "CON-16", "CON-20", "CON-21", "CON-22"],
    ...["CON-23", "CON-24", "CON-25", "CON-27", "CON-31", "CON-32"],
    ...["CON-33", "CON-34", "CON-35", "CON-36", "CON-38", "CON-42"],
    ...["CON-43", "CON-44", "CON-47"],
  ],
};

/** The ids of PROVES whose every naming step is in `passed`, each with those steps. */
export function gateProven(passed: Set<string>): Map<string, string[]> {
  const owners = new Map<string, string[]>();
  for (const [step, ids] of Object.entries(PROVES))
    for (const id of ids) owners.set(id, [...(owners.get(id) ?? []), step]);
  return new Map(
    [...owners].filter(([, steps]) => steps.every((s) => passed.has(s))),
  );
}

/** A spec file the step reads: top level of spec/, Markdown. */
const SPEC_FILE = /^spec\/[^/]+\.md$/;

/** The marked tests' results: the shared run judged against the markers, its per-file results written to `reports`. */
function judgeRun(
  root: string,
  list: Set<string>,
  read: Marker[],
  reports: string,
): Result | (ReturnType<typeof judgeResults> & { total: number }) {
  if (!list.has("vitest.config.ts"))
    return result(CANNOT, "vitest.config.ts is not tracked");
  const run = testRun(root);
  if (isResult(run)) return run;
  if (run.error) return result(CANNOT, run.error);
  if (!run.report)
    return result(CANNOT, "vitest wrote no report", tail(run.out));
  // Same detection as the test step, but a trace that cannot trust the run says COULD NOT CHECK: an error outside any
  // test (unhandled) fails the run though the report counts no failed test
  if (run.status !== 0 && run.report.numFailedTests === 0)
    return result(
      CANNOT,
      `vitest exited ${run.status} though no test failed`,
      tail(run.out),
    );
  const ran = testsByFile(run.report, root);
  for (const f of new Set(read.map((m) => m.file)))
    writeFileSync(
      reportFile(reports, `${f}.json`),
      JSON.stringify(ran.get(f) ?? [], null, 2),
    );
  return { ...judgeResults(read, ran), total: run.report.numTotalTests };
}

/**
 * The gate's own tests' results (#508): `pnpm run static` leaves them in NODE_REPORT with the tracked files'
 * fingerprint, and the markers in scripts/ are judged against them as against Vitest's. A report that is missing,
 * unreadable or of other files (one changed since, or written outside the repository) cannot be checked.
 */
function nodeRun(
  root: string,
  list: Set<string>,
  markers: Marker[],
): string | (ReturnType<typeof judgeResults> & { total: number }) {
  const file = join(root, NODE_REPORT);
  if (!existsSync(file))
    return `no node:test report (${NODE_REPORT}): run \`pnpm run static\` first`;
  let report: unknown;
  try {
    report = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    return `${NODE_REPORT}: ${(e as Error).message}`;
  }
  if (!isNodeReport(report))
    return `${NODE_REPORT}: not the report scripts/test-results.ts writes`;
  if (report.fingerprint === null)
    return `${NODE_REPORT}: its run could not list the tracked files (git ls-files failed; outside a git work tree?)`;
  if (report.fingerprint !== fingerprint(root, list))
    return `${NODE_REPORT}: the tracked files changed after the node:test run: run \`pnpm run static\` again`;
  const real = realpathSync(root);
  const ran = new Map<string, Ran[]>();
  // An entry with no file (an error of the run itself, which also fails static) belongs to no marker
  for (const t of report.tests.filter((t) => t.file !== undefined)) {
    const f = relative(real, t.file ?? "");
    ran.set(f, [...(ran.get(f) ?? []), t]);
  }
  return { ...judgeResults(markers, ran), total: report.tests.length };
}

type NodeReport = {
  fingerprint: string | null;
  tests: (Ran & { file?: string })[];
};
/** The reporter's shape, checked so a hand-edited or foreign file is could not check, never a crash. */
function isNodeReport(r: unknown): r is NodeReport {
  const o = r as Partial<NodeReport> | null;
  return (
    typeof o === "object" &&
    o !== null &&
    (typeof o.fingerprint === "string" || o.fingerprint === null) &&
    Array.isArray(o.tests) &&
    o.tests.every(
      (t: Partial<Ran & { file: unknown }> | null) =>
        typeof t === "object" &&
        t !== null &&
        (t.file === undefined || typeof t.file === "string") &&
        (t.line === undefined || Number.isInteger(t.line)) &&
        typeof t.name === "string" &&
        typeof t.status === "string",
    )
  );
}

/** A clause of the PASS line that counts `n` of `what`, absent when there are none. */
const clause = (n: number, what: string): string => (n ? `; ${n} ${what}` : "");

/**
 * The step: spec statements and markers read, results judged, untested statements listed. The marked files' results
 * go to reports/trace/. `gate` holds the statements that check-repo steps proved earlier in this run, each with its
 * steps (PROVES): one no marker names counts as tested by a gate step.
 */
function trace(
  root: string,
  list: Set<string>,
  gate: ReadonlyMap<string, string[]> = new Map(),
): Result {
  // This run's reports only: the folder is reset first, whatever the step then finds
  const reports = freshReports(root, "trace");
  const specFiles = [...list].filter((f) => SPEC_FILE.test(f)).sort();
  const statements: Statement[] = [];
  const findings: string[] = [];
  const cannot: string[] = [];
  for (const f of specFiles) {
    const r = parseSpec(f, readFileSync(join(root, f), "utf8"));
    statements.push(...r.statements);
    findings.push(...r.problems);
  }
  findings.push(...duplicateIds(statements));
  // Anything else under spec/ may hold statements the step does not read: never skipped
  cannot.push(
    ...[...list]
      .filter((f) => f.startsWith("spec/") && !SPEC_FILE.test(f))
      .map((f) => `${f}: under spec/ but not a top-level .md file`),
  );
  const src = traceSources(list);
  const markers: Marker[] = [];
  const windows = list.has(WINDOWS_SOURCE) ? [WINDOWS_SOURCE] : [];
  for (const f of [...src.read, ...src.scripts, ...windows]) {
    const r = readMarkers(f, readFileSync(join(root, f), "utf8"));
    markers.push(...r.markers);
    findings.push(...r.problems);
  }
  cannot.push(
    ...src.stray.map(
      (f) => `${f}: a test file outside src/, site/, test/ and scripts/`,
    ),
  );
  // Not applicable only when nothing at all was found: no spec file, no marker, no unread file, no problem (G1)
  if (
    !specFiles.length &&
    !markers.length &&
    !cannot.length &&
    !findings.length
  )
    return result(NA, "no spec file and no marker");
  const musts = untracedMusts(root, list, statements);
  if (typeof musts === "string") cannot.push(musts);
  else findings.push(...musts.problems);
  const untraced = typeof musts === "string" ? [] : musts.untraced;
  findings.push(...judgeMarkers(markers, statements));
  // A browser spec's results are the browser step's, from its own Playwright run (in CI, in its own job): its markers
  // are checked here like any other, but this step never counts them as tested, and reports/trace/ gets no file
  const left = markers.filter((m) => isBrowserSpec(m.file));
  // Likewise the Windows run's: checked here, counted as left to that run, and the release run requires it (REL-13)
  const leftWindows = markers.filter((m) => m.file === WINDOWS_SOURCE);
  const read = markers.filter(
    (m) => src.read.includes(m.file) && !isBrowserSpec(m.file),
  );
  let results = 0;
  const ok: Marker[] = [];
  if (read.length) {
    const judged = judgeRun(root, list, read, reports);
    if (isResult(judged)) return judged;
    results = judged.total;
    findings.push(...judged.findings);
    cannot.push(...judged.cannot);
    ok.push(...judged.ok);
  }
  const scripts = markers.filter((m) => src.scripts.includes(m.file));
  if (scripts.length) {
    // A report that cannot be read is one more item not checked; the findings already made are still reported
    const judged = nodeRun(root, list, scripts);
    if (typeof judged === "string") cannot.push(judged);
    else {
      results += judged.total;
      findings.push(...judged.findings);
      cannot.push(...judged.cannot);
      ok.push(...judged.ok);
    }
  }
  const named = new Set(markers.map((m) => m.id));
  const held = statements.filter((s) => s.review).map((s) => s.id);
  const open = statements.filter((s) => !s.review && !named.has(s.id));
  const untested = open.filter((s) => !gate.has(s.id)).map((s) => s.id);
  const byGate = open.filter((s) => gate.has(s.id));
  const gateSteps = [...new Set(byGate.flatMap((s) => gate.get(s.id) ?? []))];
  const tested = new Set(ok.map((m) => m.id));
  const heading = (title: string, ids: string[]): string[] =>
    ids.length
      ? [`${title} (${ids.length}):`, ...ids.map((id) => `  ${id}`)]
      : [];
  const listed = [
    ...heading("not yet tested", untested),
    ...heading("held by review", held),
    ...heading("PRD musts no statement traces", untraced),
  ];
  if (findings.length)
    return result(FINDING, `${findings.length} problem(s)`, [
      ...findings,
      ...cannot,
      ...listed,
    ]);
  if (cannot.length)
    return result(CANNOT, `${cannot.length} item(s) not checked`, [
      ...cannot,
      ...listed,
    ]);
  return result(
    PASS,
    `${specFiles.length} spec file(s), ${statements.length} statement(s), ${markers.length} marker(s), ${results} test result(s) read; ${tested.size} of ${statements.length} statements tested${byGate.length ? ` by a marked test, ${byGate.length} by a gate step (${gateSteps.join(", ")})` : ""}${held.length ? `, ${held.length} held by review` : ""}${clause(left.length, "marker(s) left to the browser step")}${clause(leftWindows.length, "marker(s) left to the Windows run")}${clause(untraced.length, "PRD must(s) no statement traces")}`,
    listed,
  );
}

export const check = trace;
