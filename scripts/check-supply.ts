// check-supply: SUP-01 of spec/release.md over the repository's workflows (`.github/workflows/*.yml|yaml`), read as
// YAML 1.2 by `yaml`, the parser of GitHub's own @actions/workflow-parser (docs/decisions/001-quality-tooling.md). A
// file that does not parse, holds a duplicate key, a merge key or more than one document, or has no `jobs` cannot be
// checked; neither can a repository with no workflow. Every example row of the statement is planted in a copy of the
// real files first; a row that misses its stated result is could not check. zizmor's unpinned-uses audit stays in CI
// as a second reader. Actions under `.github/actions/` are not read yet (#177, next step): until then a step that
// uses a local action is a finding.
// Stated limits: keys are matched by exact case, as GitHub's reader does (an unknown `Uses:` is actionlint's in CI);
// what a pinned remote action itself uses is not read; a SHA from a fork network passes (zizmor's impostor-commit
// audit needs network access).
//   node scripts/check-supply.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseAllDocuments } from "yaml";
import { childEnv, missedRows, result, scriptMain } from "./gate-step.ts";
import type { Result, Row } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

/** The tracked files read, by repository path. */
export type Files = Map<string, string>;
export interface Finding {
  id: string;
  file: string;
  message: string;
}

const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;

const SHA_PIN = /^[^@\s]+@[0-9a-f]{40}$/;
const DIGEST_PIN = /^[^@\s]+@sha256:[0-9a-f]{64}$/;

/**
 * SUP-01: why a `uses:` value is not pinned, or null. A local path (`./`) passes only when it names a file the scan
 * reads: a job's workflow file at the top of `.github/workflows/`. A step's local action is not read yet, so it is a
 * finding, never an unread pass.
 */
function usesProblem(
  uses: unknown,
  at: "step" | "job",
  files: Files,
): string | null {
  if (typeof uses !== "string") return "a uses value that is not text";
  if (uses.includes("${{")) return `"${uses}" is an expression`;
  if (uses.startsWith("./")) {
    const path = uses.slice(2);
    return at === "job" &&
      WORKFLOW.test(path) &&
      !path.includes("..") &&
      files.has(path)
      ? null
      : `"${uses}" names no workflow file at the top of .github/workflows that the scan reads`;
  }
  if (uses.startsWith("docker://"))
    return DIGEST_PIN.test(uses.slice("docker://".length))
      ? null
      : `"${uses}" is not pinned by a sha256 digest`;
  return SHA_PIN.test(uses)
    ? null
    : `"${uses}" is not pinned by a full commit SHA`;
}

/** SUP-01: why a container or service image is not pinned, or null. */
function imageProblem(image: unknown): string | null {
  if (typeof image !== "string") return "an image that is not text";
  if (image.includes("${{")) return `image "${image}" is an expression`;
  return DIGEST_PIN.test(image)
    ? null
    : `image "${image}" is not pinned by a sha256 digest`;
}

type Map_ = Record<string, unknown>;
const isMap = (x: unknown): x is Map_ =>
  typeof x === "object" && x !== null && !Array.isArray(x);

/** The steps' `uses:` problems, each with where it is; steps that are not a list of mappings cannot pass. */
function stepProblems(steps: unknown, where: string, files: Files): string[] {
  if (steps === undefined) return [];
  if (!Array.isArray(steps)) return [`${where}steps is not a list`];
  return steps.flatMap((s: unknown, i) => {
    const p = !isMap(s)
      ? "not a mapping"
      : "uses" in s
        ? usesProblem(s.uses, "step", files)
        : null;
    return p ? [`${where}step ${i + 1}: ${p}`] : [];
  });
}

/** The findings of one parsed workflow. */
function workflow(file: string, doc: Map_, files: Files): Finding[] {
  const out: string[] = [];
  for (const [id, job] of Object.entries(doc.jobs as Map_)) {
    const at = `job ${id}: `;
    if (!isMap(job)) {
      out.push(`${at}not a mapping`);
      continue;
    }
    if ("uses" in job) {
      const p = usesProblem(job.uses, "job", files);
      if (p) out.push(at + p);
    }
    if ("container" in job) {
      const c = job.container;
      const p = imageProblem(isMap(c) ? c.image : c);
      if (p) out.push(`${at}container ${p}`);
    }
    if ("services" in job) {
      if (!isMap(job.services)) out.push(`${at}services is not a mapping`);
      else
        for (const [name, svc] of Object.entries(job.services)) {
          const p = imageProblem(isMap(svc) ? svc.image : svc);
          if (p) out.push(`${at}service ${name} ${p}`);
        }
    }
    out.push(...stepProblems(job.steps, at, files));
  }
  return out.map((message) => ({ id: "SUP-01", file, message }));
}

/** True when a mapping anywhere in `x` holds a YAML merge key, which YAML 1.2 does not merge but GitHub might. */
const hasMergeKey = (x: unknown): boolean =>
  Array.isArray(x)
    ? x.some(hasMergeKey)
    : isMap(x) && ("<<" in x || Object.values(x).some((v) => hasMergeKey(v)));

/** One file as a single YAML 1.2 document with unique keys and no merge key, or why it cannot be read so. */
function parse(text: string): { doc: unknown } | { why: string } {
  const docs = parseAllDocuments(text, { uniqueKeys: true });
  if (!Array.isArray(docs) || docs.length !== 1)
    return { why: "not exactly one YAML document" };
  const [doc] = docs;
  if (doc.errors.length) return { why: doc.errors[0].message.split("\n")[0] };
  let js: unknown;
  try {
    js = doc.toJS({ maxAliasCount: 1000 }) as unknown;
  } catch (e) {
    return { why: (e as Error).message.split("\n")[0] };
  }
  return hasMergeKey(js) ? { why: "a merge key (<<)" } : { doc: js };
}

/**
 * The workflows among `files`: how many were read, their findings, and each file that could not be read, as
 * `<file>: <why>`. A workflow needs a non-empty `jobs` mapping.
 */
export function analyse(files: Files): {
  read: number;
  findings: Finding[];
  unreadable: string[];
} {
  let read = 0;
  const findings: Finding[] = [];
  const unreadable: string[] = [];
  for (const [file, text] of files) {
    if (!WORKFLOW.test(file)) continue;
    const parsed = parse(text);
    const doc = "doc" in parsed ? parsed.doc : null;
    if (!isMap(doc) || !isMap(doc.jobs) || !Object.keys(doc.jobs).length) {
      unreadable.push(`${file}: ${"why" in parsed ? parsed.why : "no jobs"}`);
      continue;
    }
    read++;
    findings.push(...workflow(file, doc, files));
  }
  return { read, findings, unreadable };
}

// ---- the statement's example rows, each planted as workflow files in a copy of the files read
const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const DIGEST =
  "sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579";
const CANARY = ".github/workflows/canary.yml";
/** A clean workflow file's text around `jobs`. */
const flow = (jobs: object): string =>
  JSON.stringify({ on: ["push"], permissions: {}, jobs });
const job = (extra: object = {}): object => ({
  "runs-on": "ubuntu-latest",
  steps: [{ uses: `actions/checkout@${SHA}` }],
  ...extra,
});
const step = (uses: string) => ({
  [CANARY]: flow({ a: job({ steps: [{ uses }] }) }),
});
const caller = (uses: string) => ({ [CANARY]: flow({ a: { uses } }) });
const container = (image: string) => ({
  [CANARY]: flow({ a: job({ container: image }) }),
});
const SUP01: [string, boolean, Record<string, string>][] = [
  [`actions/checkout@${SHA}`, false, step(`actions/checkout@${SHA}`)],
  ["./.github/actions/setup", true, step("./.github/actions/setup")],
  ["./tools/x", true, step("./tools/x")],
  ["./.github/workflows/d", true, step("./.github/workflows/d")],
  ["actions/checkout@v4", true, step("actions/checkout@v4")],
  ["actions/checkout@main", true, step("actions/checkout@main")],
  ["actions/checkout@3d3c42e", true, step("actions/checkout@3d3c42e")],
  ["docker://node:22", true, step("docker://node:22")],
  [`docker://node@${DIGEST}`, false, step(`docker://node@${DIGEST}`)],
  [
    "hniedner/workflows/.github/workflows/x.yml@v1",
    true,
    caller("hniedner/workflows/.github/workflows/x.yml@v1"),
  ],
  [
    "./.github/workflows/x.yml",
    false,
    {
      ...caller("./.github/workflows/x.yml"),
      ".github/workflows/x.yml": flow({ a: job() }),
    },
  ],
  ["container: node:22", true, container("node:22")],
  [
    "services: image: postgres:17",
    true,
    {
      [CANARY]: flow({
        a: job({ services: { db: { image: "postgres:17" } } }),
      }),
    },
  ],
  [`container: node@${DIGEST}`, false, container(`node@${DIGEST}`)],
  [`node:22@${DIGEST}`, false, container(`node:22@${DIGEST}`)],
];
export const ROWS: Row<Files>[] = SUP01.map(([row, found, planted]) => ({
  id: "SUP-01",
  row,
  found,
  plant: (files) => new Map([...files, ...Object.entries(planted)]),
}));

const label = (f: Finding) => ({
  id: f.id,
  message: `${f.file}: ${f.message}`,
});

export function check(root: string, rows: Row<Files>[] = ROWS): Result {
  const ls = spawnSync("git", ["-C", root, "ls-files", "-z"], {
    encoding: "utf8",
    env: childEnv(),
  });
  if (ls.status !== 0) return result(CANNOT, `${root}: git ls-files failed`);
  const files: Files = new Map(
    ls.stdout
      .split("\0")
      .filter((f) => WORKFLOW.test(f))
      .map((f) => [f, readFileSync(join(root, f), "utf8")]),
  );
  const { read, findings, unreadable } = analyse(files);
  if (unreadable.length)
    return result(
      CANNOT,
      `${unreadable.length} file(s) could not be read`,
      unreadable,
    );
  if (!read) return result(CANNOT, "0 workflow(s) read");
  if (findings.length)
    return result(
      FINDING,
      `${findings.length} finding(s)`,
      findings.map((f) => `${f.id} ${f.file}: ${f.message}`),
    );
  const missed = missedRows(files, rows, (f) => analyse(f).findings.map(label));
  if (missed.length)
    return result(
      CANNOT,
      "a canary row did not give its stated result",
      missed,
    );
  return result(
    PASS,
    `${read} workflow(s) read; ${rows.length} canary row(s) gave their stated result`,
  );
}

await scriptMain("check-supply", import.meta.url, check);
