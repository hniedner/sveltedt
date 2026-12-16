// release-version: REL-02, REL-09 and REL-10 of spec/release.md. Run in the repository by the tag job:
//   node scripts/release-version.ts --notes <file> [--published "<tags>"] [--prerelease <identifier>]
// `--published` lists the tags of the published GitHub releases. The base is the newest published stable one on
// HEAD's history; the commits since it that change a shipped file (spec/release.md REL-02) decide the next version.
// From a published base the release list decides (REL-10): at that next version it is a release, at the newest stable
// tag on HEAD's history the changes accumulate (no release, said on stderr), at any other a finding. Prints `version=<x>` and
// writes the release notes (the summary of docs/release-summary.md, then the grouped list) to <file> when there is a
// release; prints nothing and writes no file when there is none. CI's `static` job runs
//   node scripts/release-version.ts --since <rev>
// over a pull request's or push's own commits and checks the release list's state against them (REL-10, stateAfter).
// Exit codes (docs/engineering/gates.md, G1): 0 done, 1 finding (the summary or the release list), 2 usage,
// 3 could not check (not a git repository, a shallow clone, a published release whose tag is not on HEAD's history,
// an unknown <rev>, git failed, a release list that does not load or has uncommitted changes).
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { readTasks } from "./screen-reader-tasks.ts";

const STABLE = /^v(\d+)\.(\d+)\.(\d+)$/;
const IDENTIFIER = /^[a-z]+$/;
// The files the packed package is made of (spec/package.md): a commit changing none of them releases nothing
const SHIPPED = ["src/lib", "package.json", "LICENSE", "NOTICE", "README.md"];
// The manifest's fields that only the repository reads: a commit changing only them changes no package
const UNPACKED = ["scripts", "devDependencies", "packageManager", "prettier"];
// A conventional header: type, optional scope, optional `!`, subject (commitlint enforces the form on main)
const HEADER = /^(\w+)(?:\(([^)]*)\))?(!)?: (.+)$/;
// The written summary the notes open with (REL-09); not a shipped file, so changing it releases nothing
const SUMMARY = "docs/release-summary.md";
// The release list the preview's "New in this release" page is built from (REL-10, spec/site.md section 10)
const LIST = "site/src/release.ts";
// A denial of a breaking change: "not breaking", "not a breaking change", "non-breaking", "no breaking changes"
const NOT_BREAKING = /\b(?:not|non|no)(?:[- ]a)?[- ]breaking\b/i;
const SECTIONS = [
  "What changed for adopters",
  "Upgrade impact",
  "Security",
  "Screen readers",
  "Accessibility reviews",
];
// The screen-reader task script (PRD-A5): its rows marked not run are named on each NVDA line of Screen readers
const TASKS = "docs/screen-reader-tasks.md";
// The reader and browser pairs of PRD-A5, in the order Screen readers lists them; VoiceOver is not driven in CI
// (decision 011), so its line can only say why
const PAIRS = [
  "NVDA with Firefox",
  "NVDA with Chrome",
  "NVDA with Edge",
  "VoiceOver with Safari",
];
// An NVDA line of a run: NVDA's own version (Guidepup's asset string is "<build>-<NVDA>"), the pair's browser and
// version, Windows and the runner image, the run's link in this repository, and the task script's rows not run
// (group 3)
const RUN_LINE =
  /^- NVDA with (\w+): run, NVDA \d{4}\.\d+(?:\.\d+)*, (\w+) \d+(?:\.\d+)*, Windows \d+(?:\.\d+)*, image \S+ \S+, https:\/\/github\.com\/hniedner\/sveltedt\/actions\/runs\/\d{6,}(?:; rows not run: (.+))?\.$/;
// The two manual reviews of PRD 4.3, in the order Accessibility reviews lists them, each line's shape (group 1: pass
// or fail) and the shape its finding names. A recorded fail blocks like a missing review (PRD 4.0)
const REVIEWS: [string, RegExp, string][] = [
  [
    "Default words (WCAG 1.3.3)",
    /^- Default words \(WCAG 1\.3\.3\): reviewed, (pass|fail), \S.*\.$/,
    "reviewed, pass, <text>",
  ],
  [
    "axe incomplete items",
    /^- axe incomplete items: reviewed, [1-9]\d* elements?, https:\/\/github\.com\/hniedner\/sveltedt\/actions\/runs\/\d{6,}, (pass|fail), \S.*\.$/,
    "reviewed, <n> elements, <run link>, pass, <text>",
  ],
];
const RUN_SHAPE =
  "run, NVDA <version>, <browser> <version>, Windows <version>, image <name> <version>, <run link>";
const GROUPS = [
  ["feat", "Added"],
  ["", "Changed"],
  ["fix", "Fixed"],
  ["perf", "Performance"],
] as const;

type Version = [number, number, number];
interface Options {
  notes?: string;
  since?: string;
  published: string[];
  prerelease?: string;
}
interface Commit {
  sha: string;
  text: string;
}
interface Released {
  lines: Map<string, string[]>;
  breaking: boolean;
  feat: boolean;
}

function git(...args: string[]): string {
  const r = spawnSync("git", args, { encoding: "utf8" });
  if (r.status !== 0)
    throw new Error(`git ${args[0]}: ${r.stderr.trim() || r.error?.message}`);
  return r.stdout;
}
const lines = (text: string): string[] => text.split("\n").filter(Boolean);

/** The options, or null after printing the usage error. */
function options(argv: string[]): Options | null {
  const at = argv.indexOf("--since");
  // pnpm gate passes $(git merge-base origin/main HEAD), empty in a clone without that ref: say how to get it
  if (at >= 0 && !argv[at + 1]) {
    console.error(
      "usage: --since needs a revision; pnpm gate passes `git merge-base origin/main HEAD`, empty without an origin/main ref: run `git fetch origin main` and try again",
    );
    return null;
  }
  try {
    const { notes, since, published, prerelease } = parseArgs({
      args: argv,
      options: {
        notes: { type: "string" },
        since: { type: "string" },
        published: { type: "string" },
        prerelease: { type: "string" },
      },
      strict: true,
    }).values;
    if (
      since &&
      notes === undefined &&
      published === undefined &&
      prerelease === undefined
    )
      return { since, published: [] };
    if (
      notes &&
      since === undefined &&
      (prerelease === undefined || IDENTIFIER.test(prerelease))
    )
      return { notes, published: (published ?? "").split(/\s+/), prerelease };
  } catch (e) {
    console.error(`usage: ${(e as Error).message}`);
    return null;
  }
  console.error(
    'usage: node scripts/release-version.ts --notes <file> [--published "<tags>"] [--prerelease <a-z identifier>]\n' +
      "   or: node scripts/release-version.ts --since <rev>",
  );
  return null;
}

/** The newest published stable version on HEAD's history (null: none), and the shipped commits since it. */
function since(published: string[]): {
  base: Version | null;
  commits: Commit[];
} {
  notShallow();
  const merged = new Set(lines(git("tag", "--merged", "HEAD", "--list", "v*")));
  const stable = published.filter((t) => STABLE.test(t));
  const lost = stable.filter((t) => !merged.has(t));
  // A published release whose tag is not on HEAD's history: the base would be an older release, and the notes would
  // repeat what was released already
  if (lost.length)
    throw new Error(`published ${lost.join(", ")} not a tag on HEAD's history`);
  const base =
    stable
      .map((t) => STABLE.exec(t))
      .filter((m) => m !== null)
      .map((m) => [Number(m[1]), Number(m[2]), Number(m[3])] as Version)
      .sort(order)
      .at(-1) ?? null;
  return { base, commits: shipped(base ? `v${base.join(".")}..HEAD` : "HEAD") };
}

const order = (a: Version, b: Version): number =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

function notShallow(): void {
  if (git("rev-parse", "--is-shallow-repository").trim() !== "false")
    throw new Error("a shallow clone holds only part of the history");
}

/** The commits of `range` that change a shipped file, merge commits left out. */
function shipped(range: string): Commit[] {
  // NUL ends each record; the unit separator splits the hash from the message
  const log = git(
    "log",
    "--no-merges",
    "--full-history",
    "--format=%h%x1f%B%x00",
    range,
    "--",
    ...SHIPPED,
  );
  const commits = log
    .split("\0")
    .map((r) => r.replace(/^\n/, ""))
    .filter((r) => r !== "")
    .map((r) => {
      const [sha, text] = r.split("\x1f");
      return { sha, text: text.trim() };
    });
  return commits.filter((c) => shipsSomething(c.sha));
}

/** The manifest at `rev` without the fields that are not packed; none when the commit or the file is missing. */
function packedFields(rev: string): string {
  const exists =
    spawnSync("git", ["rev-parse", "-q", "--verify", `${rev}^{commit}`])
      .status === 0 &&
    git("ls-tree", "--name-only", rev, "--", "package.json").trim() !== "";
  const m = exists
    ? (JSON.parse(git("show", `${rev}:package.json`)) as Record<
        string,
        unknown
      >)
    : {};
  for (const k of UNPACKED) delete m[k];
  return JSON.stringify(m);
}

/** True unless the commit changes no shipped file but package.json, and none of its packed fields. */
function shipsSomething(sha: string): boolean {
  const files = lines(
    git(
      "diff-tree",
      "--no-commit-id",
      "--name-only",
      "-r",
      "--root",
      sha,
      "--",
      ...SHIPPED,
    ),
  );
  return (
    files.some((f) => f !== "package.json") ||
    packedFields(`${sha}^`) !== packedFields(sha)
  );
}

/** The released commits' note lines by group, and whether any is breaking or a feature. */
function released(commits: Commit[]): Released {
  const out: Released = {
    lines: new Map(GROUPS.map(([, g]) => [g, []])),
    breaking: false,
    feat: false,
  };
  for (const { sha, text } of commits) {
    const m = HEADER.exec(text.split("\n")[0]);
    if (!m) continue;
    const broke = m[3] === "!" || /^BREAKING[ -]CHANGE: /m.test(text);
    // A breaking change of another type (`refactor!:`) still releases, under Changed
    const group =
      GROUPS.find(([type]) => type === m[1])?.[1] ?? (broke ? "Changed" : null);
    if (!group) continue;
    out.breaking ||= broke;
    out.feat ||= m[1] === "feat";
    out.lines
      .get(group)
      ?.push(
        `- ${broke ? "**breaking:** " : ""}${m[4]}${m[2] ? ` (${m[2]})` : ""} (${sha})`,
      );
  }
  return out;
}

/**
 * The next version: 0.1.0 with no base; before 1.0 a breaking change or a feature bumps the minor, from 1.0 a
 * breaking change bumps the major. A tag of that version at HEAD is resumed; a tag of it elsewhere (a declined
 * release) moves the version on by a patch until it is free. A prerelease is `<version>-<id>.<n>`, n likewise.
 */
function next(base: Version | null, r: Released, o: Options): string {
  let v: Version = !base
    ? [0, 1, 0]
    : r.breaking && base[0] > 0
      ? [base[0] + 1, 0, 0]
      : r.breaking || r.feat
        ? [base[0], base[1] + 1, 0]
        : [base[0], base[1], base[2] + 1];
  const tags = new Set(lines(git("tag", "--list", "v*")));
  const atHead = new Set(lines(git("tag", "--points-at", "HEAD")));
  const free = (t: string): boolean => atHead.has(t) || !tags.has(t);
  while (!free(`v${v.join(".")}`)) v = [v[0], v[1], v[2] + 1];
  if (o.prerelease === undefined) return v.join(".");
  let n = 0;
  while (!free(`v${v.join(".")}-${o.prerelease}.${n}`)) n++;
  return `${v.join(".")}-${o.prerelease}.${n}`;
}

/**
 * What is wrong with the summary at HEAD for a release of `r` since `from` (null: no base), or null when nothing is:
 * missing, not the sections of SECTIONS in order each with text, a Security section with neither an id nor `None`, a
 * Screen readers or Accessibility reviews section not shaped (readersFinding, reviewsFinding), a breaking release
 * whose Upgrade impact does not say so (only once a stable version is `released`: before the first release there is
 * nothing to break), or the file the same at `from` and HEAD.
 */
function summaryFinding(
  r: Released,
  from: string | null,
  released: boolean,
): string | null {
  // git failing throws (could not check); only a file absent from HEAD is the finding
  if (git("ls-tree", "--name-only", "HEAD", "--", SUMMARY).trim() === "")
    return `${SUMMARY} is missing`;
  const parts = git("show", `HEAD:${SUMMARY}`).split(/^## /m);
  const heads = parts.slice(1).map((p) => p.split("\n")[0].trim());
  if (parts[0].trim() !== "" || heads.join("|") !== SECTIONS.join("|"))
    return `${SUMMARY} must hold exactly the sections ${SECTIONS.map((x) => `"## ${x}"`).join(", ")}, in that order, not ${heads.map((x) => `"## ${x}"`).join(", ") || "none"}${parts[0].trim() ? " after other text" : ""}`;
  const body = (i: number): string =>
    parts[i + 1].slice(parts[i + 1].indexOf("\n") + 1).trim();
  const empty = SECTIONS.find((_, i) => body(i) === "");
  if (empty) return `${SUMMARY}: the section "${empty}" has no text`;
  if (
    !/\b(?:GHSA(?:-[23456789cfghjmpqrvwx]{4}){3}|CVE-\d{4}-\d{4,})\b|^None\.?$/m.test(
      body(2),
    )
  )
    return `${SUMMARY}: the Security section names no GHSA- or CVE- id and does not say None`;
  const readers = readersFinding(body(3));
  if (readers) return `${SUMMARY}: Screen readers: ${readers}`;
  const reviews = reviewsFinding(body(4));
  if (reviews) return `${SUMMARY}: Accessibility reviews: ${reviews}`;
  if (released && r.breaking && !saysBreaking(body(1)))
    return `${SUMMARY}: a released commit is breaking, and no sentence of the Upgrade impact section says "breaking" without denying it (as "not breaking" or "non-breaking" do)`;
  if (from !== null) {
    const d = spawnSync("git", [
      "diff",
      "--quiet",
      from,
      "HEAD",
      "--",
      SUMMARY,
    ]);
    if (d.status === 0) return `${SUMMARY} not rewritten since ${from}`;
    if (d.status !== 1) throw new Error(`git diff: ${String(d.stderr).trim()}`);
  }
  return null;
}

/** True when a sentence of `text` says "breaking" without denying it. */
const saysBreaking = (text: string): boolean =>
  text
    .split(/[.\n]/)
    .some(
      (sentence) => /breaking/i.test(sentence) && !NOT_BREAKING.test(sentence),
    );

/**
 * What is wrong with the Screen readers section (REL-09), or null: an opening sentence, then one list line per pair of
 * PAIRS, in that order, and nothing else (an indented line continues the item above it). A line is "run" with
 * RUN_LINE's shape, naming exactly the rows the task script at HEAD marks not run, or "not run" with a reason;
 * VoiceOver's is "not run". The check holds the shape only: not that the sentence names the run the versions and the
 * link come from, nor that the run tested the released code or passed. A task script it cannot read throws (could
 * not check): a release waits for it.
 */
function readersFinding(section: string): string | null {
  const parsed = listItems(section);
  if (typeof parsed === "string") return parsed;
  const items = parsed;
  const named = items.map((item) => item.slice(2).split(":")[0]);
  if (named.join("|") !== PAIRS.join("|"))
    return `it must list exactly ${PAIRS.join(", ")}, one line each, in that order, not ${named.join(", ") || "none"}`;
  let marked: string | undefined;
  for (const [i, item] of items.entries()) {
    const pair = PAIRS[i];
    if (/^- [^:]+: not run, \S/.test(item)) continue;
    if (pair.startsWith("VoiceOver"))
      return `${pair}: the line must say "not run, <reason>" until VoiceOver is driven (decision 011)`;
    const m = RUN_LINE.exec(item);
    const browser = pair.split(" ").pop();
    if (!m || m[2] !== browser)
      return `${pair}: the line must say "${RUN_SHAPE.replace("<browser>", browser ?? "")}" or "not run, <reason>", not "${item.slice(2)}"`;
    marked ??= rowsNotRun();
    if ((m[3] ?? "") !== marked)
      return `${pair}: the line must name ${marked ? `"rows not run: ${marked}"` : "no row not run"}, as the task script marks them, not "${m[3] ?? "none"}"`;
  }
  return null;
}

/**
 * What is wrong with the Accessibility reviews section (REL-09), or null: an opening sentence, then one line per
 * review of REVIEWS, in that order, each in its shape and saying pass. The check holds the shape only: not that the
 * review was done, nor that the run is the release's.
 */
function reviewsFinding(section: string): string | null {
  const items = listItems(section, "says where the axe items come from");
  if (typeof items === "string") return items;
  const named = items.map((item) => item.slice(2).split(":")[0]);
  if (named.join("|") !== REVIEWS.map(([name]) => name).join("|"))
    return `it must list exactly ${REVIEWS.map(([name]) => name).join(", ")}, one line each, in that order, not ${named.join(", ")}`;
  for (const [i, [name, shape, says]] of REVIEWS.entries()) {
    const m = shape.exec(items[i]);
    if (!m)
      return `${name}: the line must say "${says}", not "${items[i].slice(2)}"`;
    if (m[1] === "fail")
      return `${name}: a review that failed blocks the release (PRD 4.0)`;
  }
  return null;
}

/** The section's list items, each with its indented continuation lines joined, or what is wrong with its lines. */
function listItems(
  section: string,
  opening = "says which run the versions come from",
): string[] | string {
  const items: string[] = [];
  let open = "";
  for (const line of section.split("\n")) {
    if (line.startsWith("- ")) items.push(line.trimEnd());
    else if (items.length && /^\s+\S/.test(line))
      items[items.length - 1] += ` ${line.trim()}`;
    else if (!items.length) open += line.trim();
    else if (line.trim() !== "")
      return `only its list lines may follow the opening sentence, not "${line.trim()}"`;
  }
  return open === "" ? `it must open with a sentence that ${opening}` : items;
}

/** The rows the task script at HEAD marks not run, as a run line names them: "N15 (#753), ..." in the table's order. */
function rowsNotRun(): string {
  try {
    return [...readTasks(git("show", `HEAD:${TASKS}`))]
      .flatMap(([id, task]) =>
        task.skip ? [`${id} (${task.skip.replace("not run: ", "")})`] : [],
      )
      .join(", ");
  } catch (error) {
    throw new Error(
      `${TASKS} at HEAD, which Screen readers' run lines are held to (REL-09): ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

const releases = (r: Released): boolean =>
  [...r.lines.values()].some((l) => l.length > 0);

/** The release list's version at HEAD, null when there is no list. The list is read from the working tree, as the
 * preview reads it (PREV-02): it must be the commit's. */
async function listedVersion(): Promise<string | null> {
  const root = git("rev-parse", "--show-toplevel").trim();
  if (git("-C", root, "status", "--porcelain", "--", LIST).trim() !== "")
    throw new Error(
      `${LIST} has uncommitted changes; the check reads the commit's list`,
    );
  const file = join(root, LIST);
  return existsSync(file) ? await load(file) : null;
}

/** The release list's version at `rev`, null when it has none: the file as committed there, loaded from a copy. */
async function listedAt(rev: string): Promise<string | null> {
  if (git("ls-tree", "--name-only", rev, "--", LIST).trim() === "") return null;
  const dir = mkdtempSync(join(tmpdir(), "release-list-"));
  try {
    const file = join(dir, "release.ts");
    writeFileSync(file, git("show", `${rev}:${LIST}`));
    return await load(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function load(file: string): Promise<string> {
  let listed: unknown;
  try {
    const m = (await import(pathToFileURL(file).href)) as {
      release?: { version?: unknown } | null;
    };
    listed = m.release?.version;
  } catch (e) {
    throw new Error(`${LIST} does not load: ${String(e)}`, { cause: e });
  }
  if (typeof listed !== "string")
    throw new Error(`${LIST} exports no release with a version string`);
  return listed;
}

/** The newest stable tag on HEAD's history and the shipped commits since it; a tag at HEAD is this release's own, made
 * by an earlier run of the tag job: resumed (REL-02), never the base. */
function sinceTag(): { base: Version | null; commits: Commit[] } {
  const atHead = new Set(lines(git("tag", "--points-at", "HEAD")));
  return since(
    lines(git("tag", "--merged", "HEAD", "--list", "v*")).filter(
      (t) => !atHead.has(t),
    ),
  );
}

/** The Upgrade impact section's text at `rev`, empty when the summary or the section is missing there. */
function upgradeImpact(rev: string): string {
  if (git("ls-tree", "--name-only", rev, "--", SUMMARY).trim() === "")
    return "";
  const part =
    git("show", `${rev}:${SUMMARY}`)
      .split(/^## /m)
      .find((p) => p.startsWith(`${SECTIONS[1]}\n`)) ?? "";
  return part.slice(part.indexOf("\n") + 1).trim();
}

/**
 * REL-10: the version HEAD's release would get (REL-02 over the shipped commits since the newest stable tag on HEAD's
 * history, every such tag taken as published), and what is wrong with the release list for it, or null.
 */
async function listCheck(): Promise<{
  version: string;
  finding: string | null;
}> {
  const { base, commits } = sinceTag();
  const version = next(base, released(commits), { published: [] });
  const listed = await listedVersion();
  if (listed === null)
    return {
      version,
      finding: `${LIST} is missing; this range's release would be ${version}`,
    };
  const finding =
    listed === version
      ? null
      : `${LIST} is for ${listed}; this range's release would be ${version}: rewrite the release list for it`;
  return { version, finding };
}

/**
 * The state after the stable tag `base` (REL-10): the release list at `base` accumulates, at the next version it is a
 * release pull request, at any other version (or missing) a finding. `pending` holds the commits since `base`, `r` the
 * range's own.
 */
async function stateAfter(
  base: Version,
  pending: Released,
  rev: string,
  r: Released,
): Promise<{ pass: string } | { finding: string }> {
  const t = base.join(".");
  const n = releases(pending) ? next(base, pending, { published: [] }) : null;
  const listed = await listedVersion();
  if (listed === t) {
    // Accumulating: no release yet, but a breaking change writes its Upgrade impact in its own pull request
    const impact = upgradeImpact("HEAD");
    return r.breaking &&
      (!saysBreaking(impact) || impact === upgradeImpact(rev))
      ? {
          finding: `${SUMMARY}: a commit of the range is breaking, and the Upgrade impact section is unchanged in the range or has no sentence that says "breaking" without denying it`,
        }
      : {
          pass: `, and ${LIST} stays at ${t}: the changes accumulate for a release pull request`,
        };
  }
  const is = listed === null ? "is missing" : `is for ${listed}`;
  if (n === null)
    return {
      finding: `${LIST} ${is}; the last release is ${t}, and nothing since it releases: leave the list at ${t}`,
    };
  if (listed !== n)
    return {
      finding: `${LIST} ${is}; the last release is ${t} and the next would be ${n}: set the list to ${n} for a release pull request, or leave it at ${t}`,
    };
  // A release pull request rewrites the summary in its own range; a change landing on a pending release is held to the
  // summary since the tag
  const from = (await listedAt(rev)) === n ? `v${t}` : rev;
  const finding = summaryFinding(pending, from, true);
  return finding === null
    ? {
        pass: ` (merging it releases), ${SUMMARY} is rewritten since ${from}, and ${LIST} is for ${n}`,
      }
    : { finding };
}

/**
 * The pull request check (REL-09, REL-10), as the header above says. A shipped commit without a conventional header
 * releases nothing here; commitlint fails it over the same range in the same job. Prints what it read.
 */
async function checkRange(rev: string): Promise<number> {
  notShallow();
  const known = spawnSync("git", [
    "rev-parse",
    "--verify",
    "--quiet",
    `${rev}^{commit}`,
  ]);
  if (known.status !== 0)
    throw new Error(
      `${rev} is not a commit of this clone (an all-zero "before" is a branch's first push; a force push drops the old tip)`,
    );
  const count = git("rev-list", "--count", `${rev}..HEAD`).trim();
  const commits = shipped(`${rev}..HEAD`);
  const r = released(commits);
  const pass = (what: string): number => {
    console.log(
      `PASS release-summary: ${count} commit(s) in ${rev}..HEAD${what}`,
    );
    return 0;
  };
  const none = `, ${commits.length} change a shipped file, none releases`;
  const { base, commits: sinceBase } = sinceTag();
  if (base !== null) {
    const touched =
      git("diff", "--name-only", rev, "HEAD", "--", LIST, SUMMARY).trim() !==
      "";
    const pending = released(sinceBase);
    if (!releases(pending) && !touched) return pass(none);
    const state = await stateAfter(base, pending, rev, r);
    if ("pass" in state) return pass(state.pass);
    console.error(`finding: ${state.finding}`);
    return 1;
  }
  if (!releases(r)) return pass(none);
  // A stable version tagged on HEAD's history: a breaking change breaks it (REL-09)
  const stable = lines(git("tag", "--merged", "HEAD", "--list", "v*")).some(
    (t) => STABLE.test(t),
  );
  const finding = summaryFinding(r, rev, stable);
  const list = finding === null ? await listCheck() : null;
  if (list === null || list.finding !== null) {
    console.error(`finding: ${finding ?? list?.finding}`);
    return 1;
  }
  return pass(
    ` release, ${SUMMARY} is rewritten in them, and ${LIST} is for ${list.version}`,
  );
}

async function main(argv: string[]): Promise<number> {
  const opts = options(argv);
  if (!opts) return 2;
  try {
    if (opts.since !== undefined) return await checkRange(opts.since);
    const { base, commits } = since(opts.published);
    const r = released(commits);
    if (!releases(r)) return 0;
    // From a published base a stable release counts from the newest stable tag on HEAD's history, a declined one
    // included, as REL-10 does; the notes still hold everything since the published base
    const stable = base !== null && opts.prerelease === undefined;
    const tagged = stable ? sinceTag() : { base, commits };
    const version = next(tagged.base, released(tagged.commits), opts);
    // From a published base the release list decides (REL-10); a prerelease does not read it
    if (stable) {
      // The committed list, read from a copy (the working tree's manifest may not say its module type)
      const listed = await listedAt("HEAD");
      // Nothing released since the newest stable tag (a declined one with only non-releasing commits after it): no
      // version to release, whatever the list says
      if (listed !== version || !releases(released(tagged.commits))) {
        // Accumulating: the list at the newest stable tag on HEAD's history (the base, or a declined release after
        // it), as the pull-request check holds it; any other version is a finding
        const held = listed === tagged.base?.join(".");
        console.error(
          held
            ? `No release pull request: the release list is for ${listed}; the next release would be ${version}`
            : `finding: ${LIST} is ${listed === null ? "missing" : `for ${listed}`}; the next release would be ${version}: a release pull request sets it to ${version}`,
        );
        return held ? 0 : 1;
      }
    }
    const finding = summaryFinding(
      r,
      base && `v${base.join(".")}`,
      base !== null,
    );
    if (finding !== null) {
      console.error(`finding: ${finding}`);
      return 1;
    }
    const groups = [...r.lines]
      .filter(([, l]) => l.length > 0)
      .map(([g, l]) => `### ${g}\n${l.join("\n")}\n`)
      .join("\n");
    const summary = git("show", `HEAD:${SUMMARY}`).trimEnd();
    writeFileSync(opts.notes!, `${summary}\n\n## All changes\n\n${groups}`);
    console.log(`version=${version}`);
    return 0;
  } catch (e) {
    console.error(`could not check: ${(e as Error).message}`);
    return 3;
  }
}

process.exitCode = await main(process.argv.slice(2));
