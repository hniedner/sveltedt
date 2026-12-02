// check-supply: SUP-01, SUP-02 and SUP-03 of spec/release.md over the repository's workflows
// (`.github/workflows/*.yml|yaml`) and actions (`.github/actions/**/action.yml|yaml`), read as YAML 1.2 by `yaml`, the
// parser of GitHub's own @actions/workflow-parser (docs/decisions/001-quality-tooling.md). A file that does not parse,
// holds a duplicate key, a merge key or more than one document, or has no `jobs` (a workflow) or `runs` mapping (an
// action) cannot be checked; neither can a repository with no workflow. Every example row of the statements is planted
// in a copy of the real files first; a row that misses its stated result is could not check. zizmor's unpinned-uses
// and excessive-permissions audits stay in CI as second readers.
// Stated limits: a local JavaScript action's code (`runs.main`, `pre`, `post`) and a local Docker action's Dockerfile
// are not read (a `runs.image` other than a pinned `docker://` is a finding); keys are matched by exact case, as
// GitHub's reader does (an unknown `Uses:` is actionlint's in CI); what a pinned remote action itself uses is not read;
// a SHA from a fork network passes (zizmor's impostor-commit audit needs network access); the permissions a called
// reusable workflow's jobs declare are judged in its own file.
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
const ACTION = /^\.github\/actions\/(?:[^/]+\/)*action\.ya?ml$/;
const isRead = (f: string): boolean => WORKFLOW.test(f) || ACTION.test(f);

const SHA_PIN = /^[^@\s]+@[0-9a-f]{40}$/;
const DIGEST_PIN = /^[^@\s]+@sha256:[0-9a-f]{64}$/;

/**
 * SUP-01: why a `uses:` value is not pinned, or null. A local path (`./`) passes only when it names a file the scan
 * reads: a step's action folder holding `action.yml` or `action.yaml` under `.github/actions/`, a job's workflow file
 * at the top of `.github/workflows/`. So an action beside the workflows, behind a symlinked folder or anywhere else is
 * a finding, never an unread pass.
 */
function usesProblem(
  uses: unknown,
  at: "step" | "job",
  files: Files,
): string | null {
  if (typeof uses !== "string") return "a uses value that is not text";
  if (uses.includes("${{")) return `"${uses}" is an expression`;
  if (uses.startsWith("./")) {
    const path = uses.slice(2).replace(/\/$/, "");
    const read =
      at === "job"
        ? [path].filter((f) => WORKFLOW.test(f))
        : [`${path}/action.yml`, `${path}/action.yaml`].filter((f) =>
            ACTION.test(f),
          );
    return !path.split("/").includes("..") && read.some((f) => files.has(f))
      ? null
      : `"${uses}" names no ${at === "job" ? "workflow file at the top of .github/workflows" : "action under .github/actions"} that the scan reads`;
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

// SUP-03's table: the workflow file and job id where each write scope is allowed
const ALLOWED: Record<string, string[]> = {
  contents: ["release.yml tag"],
  "id-token": [
    "release.yml publish",
    "release.yml deploy",
    "scorecard.yml analysis",
  ],
  pages: ["release.yml deploy"],
  "security-events": ["scorecard.yml analysis"],
  issues: ["mutation.yml survivors"],
};

/**
 * SUP-02 and SUP-03: the problems of a `permissions` value, at the top (`job` null) or in a job of `file` (its base
 * name). `read-all`, `{}` and `read` or `none` scopes pass; a `write` scope passes only in a job the table names for
 * it. Anything else (missing at the top, another string, another value, not a mapping) cannot pass.
 */
function permissionProblems(
  perms: unknown,
  file: string,
  job: string | null,
): string[] {
  if (perms === undefined && job !== null) return [];
  if (perms === "read-all") return [];
  if (typeof perms === "string") return [`permissions "${perms}"`];
  if (!isMap(perms)) return [`permissions ${JSON.stringify(perms ?? null)}`];
  return Object.entries(perms)
    .filter(
      ([k, v]) =>
        v !== "read" &&
        v !== "none" &&
        !(
          v === "write" &&
          job !== null &&
          Object.hasOwn(ALLOWED, k) &&
          ALLOWED[k].includes(`${file} ${job}`)
        ),
    )
    .map(([k, v]) => `${k}: ${JSON.stringify(v)} is not allowed here`);
}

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
  const base = file.slice(file.lastIndexOf("/") + 1);
  const as = (id: string) => (message: string) => ({ id, file, message });
  const out: string[] = [];
  const sup03: string[] = [];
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
    sup03.push(
      ...permissionProblems(job.permissions, base, id).map((m) => at + m),
    );
  }
  return [
    ...permissionProblems(doc.permissions, base, null).map((m) =>
      as("SUP-02")(`top level: ${m}`),
    ),
    ...out.map(as("SUP-01")),
    ...sup03.map(as("SUP-03")),
  ];
}

/** The findings of one parsed action: its composite steps and its Docker image (a Dockerfile is not read). */
function action(file: string, runs: Map_, files: Files): Finding[] {
  const found = stepProblems(runs.steps, "", files);
  if ("image" in runs) {
    const image = runs.image;
    const p =
      typeof image === "string" && image.startsWith("docker://")
        ? usesProblem(image, "step", files)
        : `runs.image ${JSON.stringify(image)} is not a pinned docker:// image`;
    if (p) found.push(p);
  }
  return found.map((message) => ({ id: "SUP-01", file, message }));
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
  try {
    const js = doc.toJS({ maxAliasCount: 1000 }) as unknown;
    // an alias cycle makes the walk overflow the stack: caught below as unreadable
    return hasMergeKey(js) ? { why: "a merge key (<<)" } : { doc: js };
  } catch (e) {
    return { why: (e as Error).message.split("\n")[0] };
  }
}

/**
 * The workflows and actions among `files`: how many workflows and files were read, their findings, and each file that
 * could not be read, as `<file>: <why>`. A workflow needs a non-empty `jobs` mapping, an action a `runs` mapping.
 */
export function analyse(files: Files): {
  read: number;
  workflows: number;
  findings: Finding[];
  unreadable: string[];
} {
  let read = 0;
  let workflows = 0;
  const findings: Finding[] = [];
  const unreadable: string[] = [];
  for (const [file, text] of files) {
    if (!isRead(file)) continue;
    const parsed = parse(text);
    const isWorkflow = WORKFLOW.test(file);
    const doc = "doc" in parsed ? parsed.doc : null;
    const body = isMap(doc) ? (isWorkflow ? doc.jobs : doc.runs) : null;
    if (!isMap(body) || (isWorkflow && !Object.keys(body).length)) {
      unreadable.push(
        `${file}: ${"why" in parsed ? parsed.why : isWorkflow ? "no jobs" : "no runs mapping"}`,
      );
      continue;
    }
    read++;
    if (isWorkflow) workflows++;
    findings.push(
      ...(isWorkflow
        ? workflow(file, doc as Map_, files)
        : action(file, body, files)),
    );
  }
  return { read, workflows, findings, unreadable };
}

// ---- the statements' example rows, each planted in a copy of the files read: workflows, an action, or both
const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const DIGEST =
  "sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579";
const WF = ".github/workflows/";
const CANARY = `${WF}canary.yml`;
const CANARY_ACTION = ".github/actions/canary/action.yml";
/** A workflow file's text around `jobs`; `null` permissions leaves the key out (SUP-02's row "missing"). */
const flow = (jobs: object, permissions: unknown = {}): string =>
  JSON.stringify({
    on: ["push"],
    ...(permissions === null ? {} : { permissions }),
    jobs,
  });
const job = (extra: object = {}): object => ({
  "runs-on": "ubuntu-latest",
  steps: [{ uses: `actions/checkout@${SHA}` }],
  ...extra,
});
const runs = (r: object): string => JSON.stringify({ name: "canary", runs: r });
const CLEAN_ACTION = runs({ using: "composite", steps: [] });
type Planted = Record<string, string>;
const step = (uses: string): Planted => ({
  [CANARY]: flow({ a: job({ steps: [{ uses }] }) }),
});
const caller = (uses: string): Planted => ({ [CANARY]: flow({ a: { uses } }) });
const container = (image: string): Planted => ({
  [CANARY]: flow({ a: job({ container: image }) }),
});
const inAction = (r: object): Planted => ({ [CANARY_ACTION]: runs(r) });
/** SUP-03: `permissions` in job `id` of workflow file `file`. */
const scoped = (file: string, id: string, permissions: unknown): Planted => ({
  [WF + file]: flow({ [id]: job({ permissions }) }),
});
const SUP01: [string, boolean, Planted][] = [
  [`actions/checkout@${SHA}`, false, step(`actions/checkout@${SHA}`)],
  [
    "./.github/actions/setup",
    false,
    {
      ...step("./.github/actions/setup"),
      ".github/actions/setup/action.yml": CLEAN_ACTION,
    },
  ],
  ["./tools/x", true, step("./tools/x")],
  [
    "./.github/workflows/d",
    true,
    {
      ...step("./.github/workflows/d"),
      ".github/workflows/d/action.yml": CLEAN_ACTION,
    },
  ],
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
      [`${WF}x.yml`]: flow({ a: job() }),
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
  ["./.github/actions/none", true, step("./.github/actions/none")],
  [
    "a composite action's step uses actions/checkout@v4",
    true,
    inAction({ using: "composite", steps: [{ uses: "actions/checkout@v4" }] }),
  ],
  [
    "an action's runs.image docker://node:22",
    true,
    inAction({ using: "docker", image: "docker://node:22" }),
  ],
  [
    "an action's runs.image Dockerfile",
    true,
    inAction({ using: "docker", image: "Dockerfile" }),
  ],
  [
    `an action's runs.image docker://node@${DIGEST}`,
    false,
    inAction({ using: "docker", image: `docker://node@${DIGEST}` }),
  ],
];
const SUP02: [string, boolean, Planted][] = (
  [
    ["contents: read", false, { contents: "read" }],
    ["{}", false, {}],
    ["read-all", false, "read-all"],
    ["missing", true, null],
    ["write-all", true, "write-all"],
    ["contents: write", true, { contents: "write" }],
    ["id-token: write", true, { "id-token": "write" }],
  ] as [string, boolean, unknown][]
).map(([row, found, p]) => [row, found, { [CANARY]: flow({ a: job() }, p) }]);
const inStatic = (scope: string): [string, boolean, Planted] => [
  `${scope}: write in ci.yml static`,
  true,
  scoped("ci.yml", "static", { [scope]: "write" }),
];
const SUP03: [string, boolean, Planted][] = [
  [
    "the scorecard job as on main",
    false,
    scoped("scorecard.yml", "analysis", {
      contents: "read",
      "security-events": "write",
      "id-token": "write",
    }),
  ],
  [
    "issues: write in the survivors job",
    false,
    scoped("mutation.yml", "survivors", { issues: "write" }),
  ],
  inStatic("contents"),
  [
    "id-token: write in the tag job",
    true,
    scoped("release.yml", "tag", { "id-token": "write" }),
  ],
  [
    "pages: write in the publish job",
    true,
    scoped("release.yml", "publish", { pages: "write" }),
  ],
  [
    "issues: write in the mutation job",
    true,
    scoped("mutation.yml", "mutation", { issues: "write" }),
  ],
  ...["packages", "pull-requests", "issues", "actions", "attestations"].map(
    inStatic,
  ),
  ["write-all in ci.yml static", true, scoped("ci.yml", "static", "write-all")],
];
const rows = (id: string, table: [string, boolean, Planted][]): Row<Files>[] =>
  table.map(([row, found, planted]) => ({
    id,
    row,
    found,
    plant: (files) => new Map([...files, ...Object.entries(planted)]),
  }));
export const ROWS: Row<Files>[] = [
  ...rows("SUP-01", SUP01),
  ...rows("SUP-02", SUP02),
  ...rows("SUP-03", SUP03),
];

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
  const files: Files = new Map();
  const missing: string[] = [];
  for (const f of ls.stdout.split("\0").filter(isRead))
    try {
      files.set(f, readFileSync(join(root, f), "utf8"));
    } catch (e) {
      missing.push(`${f}: ${(e as Error).message}`);
    }
  const { read, workflows, findings, unreadable } = analyse(files);
  unreadable.unshift(...missing);
  if (unreadable.length)
    return result(
      CANNOT,
      `${unreadable.length} file(s) could not be read`,
      unreadable,
    );
  if (!workflows) return result(CANNOT, "0 workflow(s) read");
  if (findings.length)
    return result(
      FINDING,
      `${findings.length} finding(s)`,
      findings.map((f) => `${f.id} ${f.file}: ${f.message}`),
    );
  // a planting the scan cannot read would let a row that must pass pass unread
  const missed = rows
    .filter((r) => analyse(r.plant(files)).unreadable.length)
    .map((r) => `${r.id} row "${r.row}": its planting could not be read`);
  missed.push(
    ...missedRows(files, rows, (f) => analyse(f).findings.map(label)),
  );
  if (missed.length)
    return result(
      CANNOT,
      "a canary row did not give its stated result",
      missed,
    );
  return result(
    PASS,
    `${read} file(s) read, ${workflows} of them workflows; ${rows.length} canary row(s) gave their stated result`,
  );
}

await scriptMain("check-supply", import.meta.url, check);
