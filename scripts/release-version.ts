// release-version: REL-02 of spec/release.md. Run in the repository by the tag job:
//   node scripts/release-version.ts --notes <file> [--published "<tags>"] [--prerelease <identifier>]
// `--published` lists the tags of the published GitHub releases. The base is the newest published stable one on
// HEAD's history; the commits since it that change a shipped file (spec/release.md REL-02) decide the next version.
// Prints `version=<x>` and writes the release notes to <file> when there is a release; prints nothing and writes no
// file when there is none. Exit codes (docs/engineering/gates.md, G1): 0 done, 2 usage, 3 could not check (not a
// git repository, a shallow clone, a published release whose tag is not on HEAD's history, git failed).
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const STABLE = /^v(\d+)\.(\d+)\.(\d+)$/;
const IDENTIFIER = /^[a-z]+$/;
// The files the packed package is made of (spec/package.md): a commit changing none of them releases nothing
const SHIPPED = ["src/lib", "package.json", "LICENSE", "NOTICE", "README.md"];
// The manifest's fields that only the repository reads: a commit changing only them changes no package
const UNPACKED = ["scripts", "devDependencies", "packageManager", "prettier"];
// A conventional header: type, optional scope, optional `!`, subject (commitlint enforces the form on main)
const HEADER = /^(\w+)(?:\(([^)]*)\))?(!)?: (.+)$/;
const GROUPS = [
  ["feat", "Added"],
  ["", "Changed"],
  ["fix", "Fixed"],
  ["perf", "Performance"],
] as const;

type Version = [number, number, number];
interface Options {
  notes: string;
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
  try {
    const { notes, published, prerelease } = parseArgs({
      args: argv,
      options: {
        notes: { type: "string" },
        published: { type: "string" },
        prerelease: { type: "string" },
      },
      strict: true,
    }).values;
    if (notes && (prerelease === undefined || IDENTIFIER.test(prerelease)))
      return { notes, published: (published ?? "").split(/\s+/), prerelease };
  } catch (e) {
    console.error(`usage: ${(e as Error).message}`);
    return null;
  }
  console.error(
    'usage: node scripts/release-version.ts --notes <file> [--published "<tags>"] [--prerelease <a-z identifier>]',
  );
  return null;
}

/** The newest published stable version on HEAD's history (null: none), and the shipped commits since it. */
function since(published: string[]): {
  base: Version | null;
  commits: Commit[];
} {
  if (git("rev-parse", "--is-shallow-repository").trim() !== "false")
    throw new Error("a shallow clone holds only part of the history");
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
      .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
      .at(-1) ?? null;
  const range = base ? `v${base.join(".")}..HEAD` : "HEAD";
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
  return { base, commits: commits.filter((c) => shipsSomething(c.sha)) };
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

function main(argv: string[]): number {
  const opts = options(argv);
  if (!opts) return 2;
  try {
    const { base, commits } = since(opts.published);
    const r = released(commits);
    if ([...r.lines.values()].every((l) => l.length === 0)) return 0;
    const version = next(base, r, opts);
    const notes = [...r.lines]
      .filter(([, l]) => l.length > 0)
      .map(([g, l]) => `## ${g}\n${l.join("\n")}\n`)
      .join("\n");
    writeFileSync(opts.notes, notes);
    console.log(`version=${version}`);
    return 0;
  } catch (e) {
    console.error(`could not check: ${(e as Error).message}`);
    return 3;
  }
}

process.exitCode = main(process.argv.slice(2));
