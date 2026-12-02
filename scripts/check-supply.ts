// check-supply: SUP-01 of spec/release.md over the repository's workflows
// (`.github/workflows/*.yml|yaml`) and actions (`.github/actions/**/action.yml|yaml`), read as YAML 1.2 by `yaml`, the
// parser of GitHub's own @actions/workflow-parser (docs/decisions/001-quality-tooling.md). A file that does not parse,
// holds a duplicate key or more than one document, or has no `jobs` mapping (a workflow) cannot be checked. Every
// example row of the statements is planted in a copy of the real files first; a row that misses its stated result is
// could not check. zizmor's unpinned-uses audit stays in CI as a second reader.
// Stated limits: a local Docker action's Dockerfile is not read (its `runs.image` other than a pinned `docker://` is a
// finding); a YAML merge key (`<<`) is not merged, as YAML 1.2 has none.
//   node scripts/check-supply.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseAllDocuments } from "yaml";
import { missedRows, result, scriptMain } from "./gate-step.ts";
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
const ACTION = /^\.github\/actions\/(?:.+\/)?action\.ya?ml$/;
const isRead = (f: string): boolean => WORKFLOW.test(f) || ACTION.test(f);

const SHA_PIN = /^[^@\s]+@[0-9a-f]{40}$/;
const DIGEST_PIN = /^[^@\s]+@sha256:[0-9a-f]{64}$/;
const LOCAL = /^\.\/\.github\/(?:actions|workflows)\//;

/** SUP-01: why a `uses:` value is not pinned, or null. */
function usesProblem(uses: unknown): string | null {
  if (typeof uses !== "string") return "a uses value that is not text";
  if (uses.includes("${{")) return `"${uses}" is an expression`;
  if (uses.startsWith("./"))
    return LOCAL.test(uses) && !uses.includes("..")
      ? null
      : `"${uses}" is a local path outside .github/actions and .github/workflows`;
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
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** The steps' `uses:` problems, each with where it is. */
const stepProblems = (steps: unknown, where: string): string[] =>
  list(steps).flatMap((s, i) => {
    const p = isMap(s) && "uses" in s ? usesProblem(s.uses) : null;
    return p ? [`${where}step ${i + 1}: ${p}`] : [];
  });

/** The findings of one parsed workflow. */
function workflow(file: string, doc: Map_): Finding[] {
  const out: Finding[] = [];
  for (const [id, job] of Object.entries(doc.jobs as Map_)) {
    const at = `job ${id}: `;
    const sup01: string[] = [];
    if (!isMap(job)) {
      out.push({ id: "SUP-01", file, message: `${at}not a mapping` });
      continue;
    }
    if ("uses" in job) {
      const p = usesProblem(job.uses);
      if (p) sup01.push(at + p);
    }
    if ("container" in job) {
      const c = job.container;
      const p = imageProblem(isMap(c) ? c.image : c);
      if (p) sup01.push(`${at}container ${p}`);
    }
    if ("services" in job)
      for (const [name, svc] of Object.entries(
        isMap(job.services) ? job.services : { services: job.services },
      )) {
        const p = imageProblem(isMap(svc) ? svc.image : svc);
        if (p) sup01.push(`${at}service ${name} ${p}`);
      }
    sup01.push(...stepProblems(job.steps, at));
    out.push(...sup01.map((message) => ({ id: "SUP-01", file, message })));
  }
  return out;
}

/** The findings of one parsed action: its composite steps and its Docker image. */
function action(file: string, doc: Map_): Finding[] {
  const runs = isMap(doc.runs) ? doc.runs : {};
  const found = stepProblems(runs.steps, "");
  if ("image" in runs) {
    const image = runs.image;
    const p =
      typeof image === "string" && image.startsWith("docker://")
        ? usesProblem(image)
        : `runs.image "${String(image)}" is not a pinned docker:// image`;
    if (p) found.push(p);
  }
  return found.map((message) => ({ id: "SUP-01", file, message }));
}

/** One file as a single YAML 1.2 document with unique keys, or null when it cannot be read so. */
function parse(text: string): unknown {
  const docs = parseAllDocuments(text, { uniqueKeys: true });
  if (!Array.isArray(docs) || docs.length !== 1) return null;
  const [doc] = docs;
  if (doc.errors.length) return null;
  try {
    return doc.toJS({ maxAliasCount: 1000 }) as unknown;
  } catch {
    return null;
  }
}

/** The workflows and actions among `files`: how many were read, their findings, and those that could not be read. */
export function analyse(files: Files): {
  read: number;
  findings: Finding[];
  unreadable: string[];
} {
  let read = 0;
  const findings: Finding[] = [];
  const unreadable: string[] = [];
  for (const [file, text] of files) {
    if (!isRead(file)) continue;
    const doc = parse(text);
    const isWorkflow = WORKFLOW.test(file);
    if (!isMap(doc) || (isWorkflow && !isMap(doc.jobs))) {
      unreadable.push(file);
      continue;
    }
    read++;
    findings.push(...(isWorkflow ? workflow(file, doc) : action(file, doc)));
  }
  return { read, findings, unreadable };
}

// ---- the statement's example rows, each planted as a workflow file in a copy of the files read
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
const step = (uses: string): string => flow({ a: job({ steps: [{ uses }] }) });
const caller = (uses: string): string => flow({ a: { uses } });
const container = (image: string): string =>
  flow({ a: job({ container: image }) });
const SUP01: [string, boolean, string][] = [
  [`actions/checkout@${SHA}`, false, step(`actions/checkout@${SHA}`)],
  ["./.github/actions/setup", false, step("./.github/actions/setup")],
  ["./tools/x", true, step("./tools/x")],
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
  ["./.github/workflows/x.yml", false, caller("./.github/workflows/x.yml")],
  ["container: node:22", true, container("node:22")],
  [
    "services: image: postgres:17",
    true,
    flow({ a: job({ services: { db: { image: "postgres:17" } } }) }),
  ],
  [`container: node@${DIGEST}`, false, container(`node@${DIGEST}`)],
  [`node:22@${DIGEST}`, false, container(`node:22@${DIGEST}`)],
];
export const ROWS: Row<Files>[] = SUP01.map(([row, found, text]) => ({
  id: "SUP-01",
  row,
  found,
  plant: (files) => new Map(files).set(CANARY, text),
}));

const label = (f: Finding) => ({
  id: f.id,
  message: `${f.file}: ${f.message}`,
});

export function check(root: string, rows: Row<Files>[] = ROWS): Result {
  const ls = spawnSync("git", ["-C", root, "ls-files", "-z"], {
    encoding: "utf8",
  });
  if (ls.status !== 0) return result(CANNOT, `${root}: git ls-files failed`);
  const files: Files = new Map(
    ls.stdout
      .split("\0")
      .filter(isRead)
      .map((f) => [f, readFileSync(join(root, f), "utf8")]),
  );
  const { read, findings, unreadable } = analyse(files);
  if (unreadable.length)
    return result(
      CANNOT,
      `${unreadable.length} file(s) not read as one YAML document with unique keys`,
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
    `${read} workflow and action file(s) read; ${rows.length} canary row(s) gave their stated result`,
  );
}

await scriptMain("check-supply", import.meta.url, check);
