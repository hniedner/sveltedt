// check-supply: SUP-01 to SUP-03 and SUP-06 to SUP-10 of spec/release.md over the repository's workflows
// (`.github/workflows/*.yml|yaml`) and actions (`.github/actions/**/action.yml|yaml`), read as YAML 1.2 by `yaml`, the
// parser of GitHub's own @actions/workflow-parser (docs/decisions/001-quality-tooling.md). A file that does not parse,
// holds a duplicate key, a merge key or more than one document, or has no `jobs` (a workflow) or `runs` mapping (an
// action) cannot be checked; neither can a repository with no workflow. Every example row of the statements is planted
// in a copy of the real files first; a row that misses its stated result is could not check. zizmor's unpinned-uses
// and excessive-permissions audits stay in CI as second readers. The text of `run:` blocks is not read: that installs
// are frozen is held by the review of each workflow change.
// Stated limits: a local JavaScript action's code (`runs.main`, `pre`, `post`) and a local Docker action's Dockerfile
// are not read (a `runs.image` other than a pinned `docker://` is a finding); keys are matched by exact case, as
// GitHub's reader does (an unknown `Uses:` is actionlint's in CI); what a pinned remote action itself uses is not read;
// a SHA from a fork network passes (zizmor's impostor-commit audit needs network access); the permissions a called
// reusable workflow's jobs declare are judged in its own file. SUP-08 reads every job whose id or `name` is
// `dependency-review`: its workflow's trigger, its own and its review step's `if`, `continue-on-error`, `needs` and
// `env`, and the step's inputs against an allow-list; the values of `allow-licenses` and `allow-ghsas` are the reviewed
// exceptions of decision 001 and are not judged here, `allow-dependencies-licenses` is held to exact versions against
// every tracked pnpm lockfile, and the action's pin is SUP-01's.
// SUP-06 and SUP-10 read the package manager's settings (`pnpm-workspace.yaml` at the root, in `consumer/` and in
// `windows/`, could not check when missing or unreadable) and the manifests in supply-config.ts; SUP-06 also reads here
// the workflows' and actions' `env:` keys that set the package manager and pnpm/action-setup's inputs and a job
// container's `options` (a setting made in `run:` text is not read); SUP-07 and SUP-09 read `.github/dependabot.yml`
// (could not check when missing, unreadable, or without `version: 2` and an `updates` list) in supply-dependabot.ts.
//   node scripts/check-supply.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isMap as isYamlMap, parseAllDocuments } from "yaml";
import type { Document } from "yaml";
import { childEnv, missedRows, result, scriptMain } from "./gate-step.ts";
import type { Result, Row } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";
import {
  isSettingsFile,
  manifestHooks,
  otherProblems,
  projectProblems,
  PROJECTS,
  SETTINGS,
  settingsProblems,
  SUP06,
  SUP10,
} from "./supply-config.ts";
import {
  DEPENDABOT,
  DEPENDABOT_YAML,
  dependabotProblems,
  SUP07,
  SUP09,
} from "./supply-dependabot.ts";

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

export type Map_ = Record<string, unknown>;
export const isMap = (x: unknown): x is Map_ =>
  typeof x === "object" && x !== null && !Array.isArray(x);

// SUP-03's table: the workflow file and job id where each write scope is allowed
const ALLOWED: Record<string, string[]> = {
  contents: ["tag.yml tag", "ci.yml release", "release.yml finish"],
  actions: ["tag.yml tag", "ci.yml release"],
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

/** SUP-06: an environment name that sets the package manager over its settings file, or brings a settings file the
 * scan does not read (pnpm loads `pnpm_config_*` and `npm_config_*` as settings and reads `config.yaml` from
 * `PNPM_CONFIG_HOME` or `XDG_CONFIG_HOME/pnpm`). */
const SETTING_ENV = /^(?:p?npm_config_|(?:XDG|PNPM)_CONFIG_HOME$)/i;
const envProblems = (env: unknown): string[] =>
  env === undefined
    ? []
    : !isMap(env)
      ? ["env is not a mapping and cannot be read"]
      : Object.keys(env)
          .filter((k) => SETTING_ENV.test(k))
          .map((k) => `env ${k} sets the package manager`);
/** SUP-06: the settings by environment of `envs` and of each step, and a pnpm/action-setup that may take its pnpm
 * from a manifest other than the package manifest. */
function settingProblems(steps: unknown, envs: unknown[]): string[] {
  const list = Array.isArray(steps) ? steps.filter(isMap) : [];
  return [
    ...[...envs, ...list.map((s) => s.env)].flatMap(envProblems),
    ...list
      .filter(
        (s) =>
          typeof s.uses === "string" &&
          /^pnpm\/action-setup(?:@|$)/i.test(s.uses) &&
          !(inputs(s) && !inputs(s)!.has("package_json_file")),
      )
      .map(
        () =>
          "pnpm/action-setup may read a manifest other than the package manifest",
      ),
  ];
}

/** SUP-06: a job container's `options` that are not text, or may pass a setting by environment to every step
 * (`-e pnpm_config_x=y`, a config home, an `--env-file` the scan does not read, or an expression it cannot read). */
const containerOptions = (c: unknown): string[] =>
  isMap(c) &&
  "options" in c &&
  (typeof c.options !== "string" ||
    // the shell drops quotes and backslashes inside a word (`-e "npm_con""fig_x=y"`)
    /p?npm_config_|(?:XDG|PNPM)_CONFIG_HOME|--env-file|\$\{\{/i.test(
      c.options.replace(/[\\"'`]/g, ""),
    ))
    ? ["container options may set the package manager"]
    : [];

/** A step's `with` inputs by lower-case name, as the runner reads them; null when not a mapping or two names differ
 * only in case. */
function inputs(step: Map_): Map<string, unknown> | null {
  const raw = step.with ?? {};
  if (!isMap(raw)) return null;
  const w = new Map(Object.entries(raw).map(([k, v]) => [k.toLowerCase(), v]));
  return w.size === Object.keys(raw).length ? w : null;
}

// ---- SUP-08: a job `dependency-review` runs actions/dependency-review-action on every pull request
const FILTERS = ["paths", "paths-ignore", "branches", "branches-ignore"];
function onEveryPullRequest(on: unknown): boolean {
  if (on === "pull_request") return true;
  if (Array.isArray(on)) return on.includes("pull_request");
  if (!isMap(on) || !("pull_request" in on)) return false;
  const pr = on.pull_request;
  if (pr === null) return true;
  if (!isMap(pr) || FILTERS.some((k) => k in pr)) return false;
  if (!("types" in pr)) return true;
  const types: unknown[] = Array.isArray(pr.types) ? pr.types : [pr.types];
  return ["opened", "synchronize", "reopened"].every((t) => types.includes(t));
}
/** Neither skipped by a condition nor allowed to fail. */
const unconditional = (x: Map_): boolean =>
  !("if" in x) &&
  (!("continue-on-error" in x) || x["continue-on-error"] === false);
const isSet = (v: unknown, value: boolean): boolean =>
  v === value || v === String(value);
const scopes = (v: unknown): string[] =>
  typeof v === "string" ? v.split(",").map((x) => x.trim()) : [];
/** An exempt package as written, `pkg:npm/<name>@<exact version>`. The action matches it by name and ignores the
 * version (its src/purl.ts, purlsMatch), so the version is held against the lockfiles here (decision 001). */
const EXEMPT =
  /^pkg:npm\/((?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*)@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
/** `allow-dependencies-licenses`' entries as [name, version], or null when one is not an exact npm version. */
function exemptions(v: unknown): [string, string][] | null {
  const all = scopes(v).map((x) => EXEMPT.exec(x));
  return typeof v === "string" && all.every((m) => m)
    ? all.map((m) => [m?.[1] ?? "", m?.[2] ?? ""])
    : null;
}
/** A package key of a pnpm lockfile, `  name@version:` or `  'name@version(peer)':`, quoted either way. */
const LOCK_KEY = /^ {2}['"]?((?:@[^/@'"\s]+\/)?[^/@'"\s(]+)@([^('"\s:]+)/gm;
/** Every tracked pnpm lockfile, which SUP-08 reads. */
export const PNPM_LOCK = /(?:^|\/)pnpm-lock\.yaml$/;
/** Another package manager's lockfile: GitHub's dependency graph reads it, SUP-08 does not. */
export const OTHER_LOCK =
  /(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?)$/;
/** The exempt versions by package name, from every dependency-review step of the workflows. */
function exemptVersions(workflows: [string, Map_][]): Map<string, Set<string>> {
  const allowed = new Map<string, Set<string>>();
  for (const [, doc] of workflows)
    for (const job of Object.values(doc.jobs as Map_))
      for (const s of isMap(job) && Array.isArray(job.steps) ? job.steps : [])
        if (
          isMap(s) &&
          String(s.uses).startsWith("actions/dependency-review-action@")
        )
          for (const [name, version] of exemptions(
            inputs(s)?.get("allow-dependencies-licenses"),
          ) ?? [])
            allowed.set(name, (allowed.get(name) ?? new Set()).add(version));
  return allowed;
}
/** SUP-08: each version of an exempt package in a tracked pnpm lockfile that no entry names, which the action would
 * exempt unread; and, while any package is exempt, another package manager's lockfile, which is not read. */
function exemptVersionFindings(
  workflows: [string, Map_][],
  files: Files,
): Finding[] {
  const allowed = exemptVersions(workflows);
  const found = new Set<string>();
  for (const [file, text] of allowed.size ? files : [])
    if (OTHER_LOCK.test(file))
      found.add(
        `${file}: another package manager's lockfile, whose versions the exemption check does not read`,
      );
    else if (PNPM_LOCK.test(file))
      for (const [, name = "", version = ""] of text.matchAll(LOCK_KEY))
        // the action matches names without regard to case (EXEMPT holds lower case only)
        if (allowed.get(name.toLowerCase())?.has(version) === false)
          found.add(
            `${file} resolves ${name}@${version}, which allow-dependencies-licenses exempts by name though no entry names that version`,
          );
  return [...found].map((message) => ({
    id: "SUP-08",
    file: ".github/workflows",
    message,
  }));
}
/** The review step's allowed inputs and values; any other input (`base-ref`, `config-file`, ...) is a finding. */
const REVIEW_INPUTS: Record<string, (v: unknown) => boolean> = {
  "fail-on-severity": (v) => v === "low",
  "fail-on-scopes": (v) =>
    scopes(v).includes("runtime") && scopes(v).includes("development"),
  "allow-licenses": () => true,
  "allow-dependencies-licenses": (v) => exemptions(v) !== null,
  "allow-ghsas": () => true,
  "warn-only": (v) => isSet(v, false),
  "vulnerability-check": (v) => isSet(v, true),
  "license-check": (v) => isSet(v, true),
};
/** An `env:` that may set an action's input (`INPUT_WARN-ONLY`) or cannot be read. */
const inputEnv = (env: unknown): boolean =>
  env !== undefined &&
  (!isMap(env) || Object.keys(env).some((k) => /^input_/i.test(k)));
/** The review step: unconditional, no input env, only allowed inputs (names read without regard to case, as the
 * runner reads them) and no expression in their values. */
function reviewStepOk(s: unknown): boolean {
  if (
    !isMap(s) ||
    typeof s.uses !== "string" ||
    !s.uses.startsWith("actions/dependency-review-action@")
  )
    return false;
  const w = inputs(s);
  return (
    w !== null &&
    unconditional(s) &&
    !inputEnv(s.env) &&
    [...w].every(
      ([k, v]) =>
        Object.hasOwn(REVIEW_INPUTS, k) &&
        !String(v).includes("${{") &&
        REVIEW_INPUTS[k](v),
    )
  );
}
/** SUP-08: why job `id` of this workflow, whose id or name is dependency-review, does not run the dependency review
 * on every pull request under the check name dependency-review, or null. */
function reviewProblem(doc: Map_, id: string, job: unknown): string | null {
  if (id !== "dependency-review")
    return `job ${id} reports as dependency-review`;
  if (!isMap(job)) return "its job dependency-review is not a mapping";
  if ("name" in job && job.name !== "dependency-review")
    return "its job dependency-review reports under another name";
  if (!onEveryPullRequest(doc.on)) return "not run on every pull_request";
  if (
    !unconditional(job) ||
    "needs" in job ||
    inputEnv(job.env) ||
    inputEnv(doc.env)
  )
    return "its job dependency-review may be skipped, fail unseen or have its inputs set by env";
  return Array.isArray(job.steps) && job.steps.some(reviewStepOk)
    ? null
    : "no step runs actions/dependency-review-action unconditionally with its checks on";
}

/** SUP-08: one finding unless some job has the id or name dependency-review and every such job passes. */
function reviewFindings(workflows: [string, Map_][]): Finding[] {
  const reviews = workflows.flatMap(([file, doc]) =>
    Object.entries(doc.jobs as Map_)
      .filter(
        ([id, job]) =>
          id === "dependency-review" ||
          // a name GitHub may report as the check dependency-review: judged, so never a decoy
          (isMap(job) &&
            "name" in job &&
            (typeof job.name !== "string" ||
              job.name.includes("${{") ||
              job.name.trim().toLowerCase() === "dependency-review")),
      )
      .map(([id, job]) => [file, reviewProblem(doc, id, job)] as const),
  );
  const failed = reviews.filter(([, why]) => why !== null);
  return reviews.length && !failed.length
    ? []
    : [
        {
          id: "SUP-08",
          file: ".github/workflows",
          message: `not every job dependency-review runs actions/dependency-review-action on every pull request (${failed.map(([f, why]) => `${f}: ${why}`).join("; ") || "no workflow has that job"})`,
        },
      ];
}

/** The findings of one parsed workflow. */
function workflow(file: string, doc: Map_, files: Files): Finding[] {
  const base = file.slice(file.lastIndexOf("/") + 1);
  const as = (id: string) => (message: string) => ({ id, file, message });
  const out: string[] = [];
  const sup03: string[] = [];
  const sup06: string[] = [];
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
    sup06.push(
      ...settingProblems(job.steps, [
        job.env,
        isMap(job.container) ? job.container.env : undefined,
      ]).map((m) => at + m),
      ...containerOptions(job.container).map((m) => at + m),
    );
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
    ...[...envProblems(doc.env), ...sup06].map(as("SUP-06")),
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
  return [
    ...found.map((message) => ({ id: "SUP-01", file, message })),
    ...settingProblems(runs.steps, []).map((message) => ({
      id: "SUP-06",
      file,
      message,
    })),
  ];
}

/** True when a mapping anywhere in `x` holds a YAML merge key, which YAML 1.2 does not merge but GitHub might. */
const hasMergeKey = (x: unknown): boolean =>
  Array.isArray(x)
    ? x.some(hasMergeKey)
    : isMap(x) && ("<<" in x || Object.values(x).some((v) => hasMergeKey(v)));

/** One file as a single YAML 1.2 document with unique keys and no merge key, or why it cannot be read so. */
export function parse(
  text: string,
): { doc: unknown; document: Document } | { why: string } {
  const docs = parseAllDocuments(text, { uniqueKeys: true });
  if (!Array.isArray(docs) || docs.length !== 1)
    return { why: "not exactly one YAML document" };
  const [doc] = docs;
  // a %YAML 1.1 directive would read `yes` as true; a %TAG one renames tags: neither is how GitHub or pnpm reads
  if (
    doc.directives.yaml.explicit ||
    Object.entries(doc.directives.tags).some(
      ([h, t]) => h !== "!!" || t !== "tag:yaml.org,2002:",
    )
  )
    return { why: "a YAML directive" };
  if (doc.errors.length) return { why: doc.errors[0].message.split("\n")[0] };
  try {
    const js = doc.toJS({ maxAliasCount: 1000 }) as unknown;
    // an alias cycle makes the walk overflow the stack: caught below as unreadable
    return hasMergeKey(js)
      ? { why: "a merge key (<<)" }
      : { doc: js, document: doc };
  } catch (e) {
    return { why: (e as Error).message.split("\n")[0] };
  }
}

/**
 * SUP-06, SUP-07, SUP-09 and SUP-10: the findings of the package manager's settings, the manifests and the Dependabot
 * configuration, pushed onto `findings` and `unreadable`; returns how many of those files were read.
 */
function configFindings(
  files: Files,
  findings: Finding[],
  unreadable: string[],
): number {
  let read = 0;
  const tagged = (id: string, file: string) => (message: string) => ({
    id,
    file,
    message,
  });
  findings.push(
    ...otherProblems(files).map(([file, m]) => tagged("SUP-06", file)(m)),
  );
  const configText = files.get(DEPENDABOT);
  const config =
    configText === undefined ? { why: "not tracked" } : parse(configText);
  if (files.has(DEPENDABOT_YAML))
    findings.push(
      tagged("SUP-07", DEPENDABOT_YAML)("a second configuration, not read"),
    );
  // SUP-09's folders: each project of its own whose manifest or settings are tracked
  const projects = PROJECTS.filter(
    ([, dir]) =>
      dir && (files.has(`${dir}package.json`) || files.has(dir + SETTINGS)),
  ).map(([, dir]) => `/${dir.slice(0, -1)}`);
  const judged =
    "why" in config ? config.why : dependabotProblems(config.doc, projects);
  if (typeof judged === "string") unreadable.push(`${DEPENDABOT}: ${judged}`);
  else {
    read++;
    findings.push(...judged.map(([id, m]) => tagged(id, DEPENDABOT)(m)));
  }
  // the root's settings, and each other project's when its manifest or settings are tracked
  for (const [id, dir] of PROJECTS) {
    const name = dir + SETTINGS;
    if (dir && !files.has(`${dir}package.json`) && !files.has(name)) continue;
    const text = files.get(name) ?? "";
    const settings = files.has(name) ? parse(text) : { why: "not tracked" };
    const contents = "why" in settings ? null : settings.document.contents;
    const top = isYamlMap(contents) ? contents : null;
    if ("why" in settings) unreadable.push(`${name}: ${settings.why}`);
    else if (!top) unreadable.push(`${name}: not a mapping`);
    else {
      read++;
      findings.push(...settingsProblems(top, text).map(tagged(id, name)));
    }
    findings.push(
      ...projectProblems(dir, files, top).map(([file, m]) =>
        tagged(id, file)(m),
      ),
    );
  }
  findings.push(
    ...manifestHooks(files).map(([id, file, message]) => ({
      id,
      file,
      message,
    })),
  );
  return read;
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
  const parsedWorkflows: [string, Map_][] = [];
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
    if (isWorkflow) parsedWorkflows.push([file, doc as Map_]);
  }
  if (workflows)
    findings.push(
      ...reviewFindings(parsedWorkflows),
      ...exemptVersionFindings(parsedWorkflows, files),
    );
  read += configFindings(files, findings, unreadable);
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
/** SUP-06's rows on the workflows: settings by environment and a pnpm/action-setup reading another manifest. */
const SETUP = `pnpm/action-setup@${SHA}`;
const SUP06_WORKFLOWS: [string, boolean, Planted][] = [
  [
    "a job env pnpm_config_dangerously_allow_all_builds",
    true,
    {
      [CANARY]: flow({
        a: job({ env: { pnpm_config_dangerously_allow_all_builds: "true" } }),
      }),
    },
  ],
  [
    "a step env PNPM_CONFIG_HOME in an action",
    true,
    inAction({
      using: "composite",
      steps: [{ run: "true", shell: "bash", env: { PNPM_CONFIG_HOME: "ci" } }],
    }),
  ],
  [
    "pnpm/action-setup with package_json_file",
    true,
    {
      [CANARY]: flow({
        a: job({
          steps: [
            {
              uses: SETUP,
              with: { package_json_file: "consumer/plain/package.json" },
            },
          ],
        }),
      }),
    },
  ],
  [
    "pnpm/action-setup with an exact version",
    false,
    {
      [CANARY]: flow({
        a: job({ steps: [{ uses: SETUP, with: { version: "12.19.0" } }] }),
      }),
    },
  ],
  [
    "a job env CI and MY_npm_config_x (no setting)",
    false,
    {
      [CANARY]: flow({ a: job({ env: { CI: "true", MY_npm_config_x: "x" } }) }),
    },
  ],
  [
    "a workflow env NPM_CONFIG_LOCKFILE",
    true,
    {
      [CANARY]: JSON.stringify({
        on: ["push"],
        permissions: {},
        env: { NPM_CONFIG_LOCKFILE: "false" },
        jobs: { a: job() },
      }),
    },
  ],
  [
    "a job container env XDG_CONFIG_HOME",
    true,
    {
      [CANARY]: flow({
        a: job({
          container: {
            image: `node@${DIGEST}`,
            env: { XDG_CONFIG_HOME: "/w" },
          },
        }),
      }),
    },
  ],
  [
    "a job container's options passing pnpm_config_dangerously_allow_all_builds",
    true,
    {
      [CANARY]: flow({
        a: job({
          container: {
            image: `node@${DIGEST}`,
            options:
              "--user 1001 -e pnpm_config_dangerously_allow_all_builds=true",
          },
        }),
      }),
    },
  ],
  [
    "a job container's options with --env-file",
    true,
    {
      [CANARY]: flow({
        a: job({
          container: { image: `node@${DIGEST}`, options: "--env-file ci.env" },
        }),
      }),
    },
  ],
  [
    "a job container's options that are a list, not text",
    true,
    {
      [CANARY]: flow({
        a: job({
          container: {
            image: `node@${DIGEST}`,
            options: ["-e", "npm_config_lockfile=false"],
          },
        }),
      }),
    },
  ],
  [
    "a job container's options passing XDG_CONFIG_HOME",
    true,
    {
      [CANARY]: flow({
        a: job({
          container: {
            image: `node@${DIGEST}`,
            options: "-e XDG_CONFIG_HOME=/w/cfg",
          },
        }),
      }),
    },
  ],
  [
    "a job container's options with the setting split by quotes",
    true,
    {
      [CANARY]: flow({
        a: job({
          container: {
            image: `node@${DIGEST}`,
            options: '-e "npm_con""fig_lockfile=false"',
          },
        }),
      }),
    },
  ],
  [
    "a job container's options that are an expression",
    true,
    {
      [CANARY]: flow({
        a: job({
          container: { image: `node@${DIGEST}`, options: "${{ matrix.opts }}" },
        }),
      }),
    },
  ],
  [
    "a job container's options --user 1001",
    false,
    {
      [CANARY]: flow({
        a: job({
          container: { image: `node@${DIGEST}`, options: "--user 1001" },
        }),
      }),
    },
  ],
  [
    "a step env that is an expression, not a mapping",
    true,
    {
      [CANARY]: flow({
        a: job({ steps: [{ run: "true", env: "${{ fromJSON(vars.E) }}" }] }),
      }),
    },
  ],
  [
    "pnpm/action-setup with no inputs",
    false,
    { [CANARY]: flow({ a: job({ steps: [{ uses: SETUP }] }) }) },
  ],
  [
    "pnpm/action-setup whose inputs are text",
    true,
    { [CANARY]: flow({ a: job({ steps: [{ uses: SETUP, with: "x" }] }) }) },
  ],
  [
    "pnpm/action-setup with version and Version",
    true,
    {
      [CANARY]: flow({
        a: job({
          steps: [
            { uses: SETUP, with: { version: "12.19.0", Version: "9.15.9" } },
          ],
        }),
      }),
    },
  ],
  [
    "Pnpm/Action-Setup with PACKAGE_JSON_FILE",
    true,
    {
      [CANARY]: flow({
        a: job({
          steps: [
            {
              uses: `Pnpm/Action-Setup@${SHA}`,
              with: { PACKAGE_JSON_FILE: "x/package.json" },
            },
          ],
        }),
      }),
    },
  ],
  [
    "pnpm/action-setup-x with package_json_file (another action)",
    false,
    {
      [CANARY]: flow({
        a: job({
          steps: [
            {
              uses: `pnpm/action-setup-x@${SHA}`,
              with: { package_json_file: "x/package.json" },
            },
          ],
        }),
      }),
    },
  ],
  [
    "pnpm/action-setup with package_json_file in an action",
    true,
    inAction({
      using: "composite",
      steps: [{ uses: SETUP, with: { package_json_file: "x/package.json" } }],
    }),
  ],
];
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
  ...[
    ["the tag job", "tag.yml", "tag"],
    ["the release caller", "ci.yml", "release"],
  ].map(([who, file, id]): [string, boolean, Planted] => [
    `${who} with contents: write, actions: write and checks: read`,
    false,
    scoped(file, id, { contents: "write", actions: "write", checks: "read" }),
  ]),
  inStatic("contents"),
  [
    "id-token: write in the tag job",
    true,
    scoped("tag.yml", "tag", { "id-token": "write" }),
  ],
  [
    "contents: write in the publish job",
    true,
    scoped("release.yml", "publish", { contents: "write" }),
  ],
  [
    "contents: write in a release.yml job named tag",
    true,
    scoped("release.yml", "tag", { contents: "write" }),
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
/** SUP-08: a review workflow `file` (the real workflows are taken out by the planting). */
const review = (
  o: {
    on?: unknown;
    id?: string;
    job?: object;
    step?: object;
    file?: string;
  } = {},
): Planted => ({
  [WF + (o.file ?? "review.yml")]: JSON.stringify({
    on: o.on ?? { pull_request: null },
    permissions: {},
    jobs: {
      [o.id ?? "dependency-review"]: job({
        steps: [{ uses: `actions/dependency-review-action@${SHA}`, ...o.step }],
        ...o.job,
      }),
    },
  }),
});
const onPr = (filter: object) => ({ on: { pull_request: filter } });
/** A lockfile resolving these xmlbuilder versions, in pnpm 12's form. */
export const xmlbuilderLock = (...versions: string[]): string =>
  `lockfileVersion: '9.0'\n\npackages:\n\n${versions.map((v) => `  xmlbuilder@${v}:\n    resolution: {integrity: sha512-x}\n`).join("\n")}\nsnapshots:\n\n${versions.map((v) => `  xmlbuilder@${v}: {}\n`).join("\n")}`;
/** The review step exempting `purl`, beside a Windows lockfile resolving these xmlbuilder `versions`. */
const exempt = (purl: string, ...versions: string[]): Planted => ({
  ...review({ step: { with: { "allow-dependencies-licenses": purl } } }),
  "windows/pnpm-lock.yaml": xmlbuilderLock(...versions),
});
const SUP08: [string, boolean, Planted][] = [
  [
    "one workflow on pull_request, with no filter, whose job dependency-review runs a step using actions/dependency-review-action",
    false,
    review(),
  ],
  ["the same with the job id review", true, review({ id: "review" })],
  [
    "that workflow with a paths filter on its pull_request trigger",
    true,
    review(onPr({ paths: ["src/**"] })),
  ],
  [
    "that workflow with a branches filter on its pull_request trigger",
    true,
    review(onPr({ branches: ["main"] })),
  ],
  ["that job with an if: condition", true, review({ job: { if: "true" } })],
  [
    "the review step with an if: condition",
    true,
    review({ step: { if: "true" } }),
  ],
  // two workflows, one per form: every job dependency-review must pass
  [
    "a paths-ignore or branches-ignore filter",
    true,
    {
      ...review(onPr({ "paths-ignore": ["docs/**"] })),
      ...review({ ...onPr({ "branches-ignore": ["x"] }), file: "b.yml" }),
    },
  ],
  [
    "a types: list on pull_request that omits any one of opened, synchronize, reopened (for example [opened, synchronize])",
    true,
    review(onPr({ types: ["opened", "synchronize"] })),
  ],
  [
    "the step or its job with continue-on-error: true",
    true,
    {
      ...review({ step: { "continue-on-error": true } }),
      ...review({ job: { "continue-on-error": true }, file: "b.yml" }),
    },
  ],
  [
    "the step with warn-only: true",
    true,
    review({ step: { with: { "warn-only": true } } }),
  ],
  [
    "the step with fail-on-severity: low, fail-on-scopes: runtime, development, allow-licenses and allow-ghsas",
    false,
    review({
      step: {
        with: {
          "fail-on-severity": "low",
          "fail-on-scopes": "runtime, development",
          "allow-licenses": "MIT",
          "allow-ghsas": "GHSA-fc5q-39xc-vjpf",
        },
      },
    }),
  ],
  [
    "the step with allow-dependencies-licenses: pkg:npm/xmlbuilder@11.0.1, and windows/pnpm-lock.yaml resolving xmlbuilder 11.0.1 only",
    false,
    exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1"),
  ],
  [
    "the same, with that lockfile also resolving xmlbuilder 15.1.1",
    true,
    exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1", "15.1.1"),
  ],
  [
    "the same, with a tracked package-lock.json",
    true,
    {
      ...exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1"),
      "package-lock.json": "{}",
    },
  ],
  [
    "the step with allow-dependencies-licenses: pkg:npm/xmlbuilder, no version",
    true,
    exempt("pkg:npm/xmlbuilder", "11.0.1"),
  ],
  [
    "the step with fail-on-severity: critical",
    true,
    review({ step: { with: { "fail-on-severity": "critical" } } }),
  ],
  [
    "the step with base-ref and head-ref",
    true,
    review({ step: { with: { "base-ref": "main", "head-ref": "main" } } }),
  ],
  [
    'that job with env: {INPUT_WARN-ONLY: "true"}',
    true,
    review({ job: { env: { "INPUT_WARN-ONLY": "true" } } }),
  ],
  [
    "that job with name: review, and another job with name: dependency-review",
    true,
    {
      ...review({ job: { name: "review" } }),
      [`${WF}b.yml`]: flow({ x: job({ name: "dependency-review" }) }),
    },
  ],
  [
    "a second job dependency-review, in another workflow, with an if: condition",
    true,
    { ...review(), ...review({ job: { if: "false" }, file: "b.yml" }) },
  ],
  [
    "the step with a config-file",
    true,
    review({ step: { with: { "config-file": "./.github/review.yml" } } }),
  ],
  [
    "the step with vulnerability-check: false",
    true,
    review({ step: { with: { "vulnerability-check": false } } }),
  ],
  [
    "the step with license-check: false",
    true,
    review({ step: { with: { "license-check": false } } }),
  ],
  ["that job with needs:", true, review({ job: { needs: "build" } })],
  [
    "the step only in a workflow on pull_request_target",
    true,
    review({ on: { pull_request_target: null } }),
  ],
  [
    "no workflow using actions/dependency-review-action",
    true,
    { [`${WF}review.yml`]: flow({ "dependency-review": job() }) },
  ],
  ["the step only in a workflow on push", true, review({ on: ["push"] })],
];
/** A statement's rows, each planted in a copy of the files `keep` holds (SUP-08's take the real workflows out). */
const rows = (
  id: string,
  table: [string, boolean, Planted][],
  keep: (file: string) => boolean = () => true,
): Row<Files>[] =>
  table.map(([row, found, planted]) => ({
    id,
    row,
    found,
    plant: (files) =>
      new Map([
        ...[...files].filter(([f]) => keep(f)),
        ...Object.entries(planted),
      ]),
  }));
export const ROWS: Row<Files>[] = [
  ...rows("SUP-01", SUP01),
  ...rows("SUP-02", SUP02),
  ...rows("SUP-03", SUP03),
  ...rows("SUP-06", SUP06),
  ...rows("SUP-06", SUP06_WORKFLOWS),
  ...rows("SUP-07", SUP07),
  ...rows("SUP-09", SUP09),
  ...rows("SUP-10", SUP10),
  ...rows("SUP-08", SUP08, (f) => !WORKFLOW.test(f)),
];

const label = (f: Finding) => ({
  id: f.id,
  message: `${f.file}: ${f.message}`,
});

/** What a scan of the files read gives: its findings, the files it could not read, why it read nothing, its summary. */
export interface Scan {
  findings: Finding[];
  unreadable: string[];
  empty?: string;
  summary: string;
}
/**
 * The shared frame of check-supply and check-release: reads the tracked files `isRead` names, scans them, and runs
 * `rows`, each planted in a copy (and `unproven` lists the rules no row proves). Could not check first (an unreadable file, nothing read, a planting the scan cannot
 * read, a row that misses its stated result), then a finding of the real files.
 */
export function scanRepo(
  root: string,
  isRead: (file: string) => boolean,
  scan: (files: Files) => Scan,
  rows: Row<Files>[],
  unproven: (files: Files) => string[] = () => [],
): Result {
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
  const { findings, unreadable, empty, summary } = scan(files);
  unreadable.unshift(...missing);
  if (unreadable.length)
    return result(
      CANNOT,
      `${unreadable.length} file(s) could not be read`,
      unreadable,
    );
  if (empty) return result(CANNOT, empty);
  if (findings.length)
    return result(
      FINDING,
      `${findings.length} finding(s)`,
      findings.map((f) => `${f.id} ${f.file}: ${f.message}`),
    );
  // a planting the scan cannot read would let a row that must pass pass unread
  const missed = rows
    .filter((r) => scan(r.plant(files)).unreadable.length)
    .map((r) => `${r.id} row "${r.row}": its planting could not be read`);
  missed.push(
    ...missedRows(files, rows, (f) => scan(f).findings.map(label)),
    ...unproven(files),
  );
  if (missed.length)
    return result(
      CANNOT,
      "a canary row did not give its stated result",
      missed,
    );
  return result(
    PASS,
    `${summary}; ${rows.length} canary row(s) gave their stated result`,
  );
}

export function check(root: string, rows: Row<Files>[] = ROWS): Result {
  return scanRepo(
    root,
    (f) =>
      isRead(f) ||
      isSettingsFile(f) ||
      PNPM_LOCK.test(f) ||
      OTHER_LOCK.test(f) ||
      f === DEPENDABOT ||
      f === DEPENDABOT_YAML,
    (files) => {
      const a = analyse(files);
      return {
        ...a,
        empty: a.workflows ? undefined : "0 workflow(s) read",
        summary: `${a.read} file(s) read, ${a.workflows} of them workflows`,
      };
    },
    rows,
  );
}

await scriptMain("check-supply", import.meta.url, check);
