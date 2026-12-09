// check-supply: SUP-01, SUP-03 and SUP-06 to SUP-10 of spec/release.md over the repository's workflows
// (`.github/workflows/*.yml|yaml`) and actions (`.github/actions/**/action.yml|yaml`), read as YAML 1.2 by `yaml`, the
// parser of GitHub's own @actions/workflow-parser (docs/decisions/001-quality-tooling.md). A file that does not parse,
// holds a duplicate key, a merge key or more than one document, or has no `jobs` (a workflow) or `runs` mapping (an
// action) cannot be checked; neither can a repository with no workflow. Every example row of the statements is planted
// in a copy of the real files first; a row that misses its stated result is could not check. zizmor in CI holds what
// the statements hand over (actions pinned by SHA, Dependabot's cooldown). The
// text of `run:` blocks is not read: that installs are frozen is held by the review of each workflow change. Nor is
// what spec/release.md names as held by review: Dependabot's `ignore` and other keys and a second
// `.github/dependabot.yaml`; SUP-08's trigger filters, job names and `INPUT_` env.
// Stated limits: a local Docker action's Dockerfile is not read (a `runs.image` other than a pinned `docker://` is a
// finding), nor an action outside `.github/actions/`; keys are matched by exact case, as GitHub's reader does. SUP-08
// reads every job with the id `dependency-review`: that its workflow runs on `pull_request`, its own and its review
// step's `if`, `continue-on-error` and `needs`, and the step's inputs against an allow-list; the values of
// `allow-licenses` and `allow-ghsas` are the reviewed exceptions of decision 001 and are not judged here, and
// `allow-dependencies-licenses` is held to exact versions against every tracked pnpm lockfile.
// SUP-06 and SUP-10 read the package manager's settings (`pnpm-workspace.yaml` at the root, in `consumer/` and in
// `windows/`, could not check when missing or unreadable) and the manifests in supply-config.ts; SUP-06 also reads here
// the workflows' and actions' `env:` keys that set the package manager and pnpm/action-setup's inputs and a job
// container's `options` (a setting made in `run:` text is not read). SUP-07 and SUP-09 read `.github/dependabot.yml`
// (could not check when missing, unreadable, or without `version: 2` and an `updates` list of mappings): the folders
// its entries cover and their groups.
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
  OWN_PROJECTS,
  PATCH,
  projectProblems,
  PROJECTS,
  SETTINGS,
  settingsProblems,
  SUP06,
  SUP10,
} from "./supply-config.ts";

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

const DIGEST_PIN = /^[^@\s]+@sha256:[0-9a-f]{64}$/;

/** SUP-01: why an image (a step's or an action's without its `docker://`) is not pinned, or null. */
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
 * SUP-03: the problems of the `permissions` job `job` holds in workflow file `file` (its base name). None, `read-all`,
 * `{}` and `read` or `none` scopes pass; a `write` scope passes only in a job the table names for it. Anything else
 * (another string, another value, not a mapping) cannot pass.
 */
function permissionProblems(
  perms: unknown,
  file: string,
  job: string,
): string[] {
  if (perms === undefined || perms === "read-all") return [];
  if (typeof perms === "string") return [`permissions "${perms}"`];
  if (!isMap(perms)) return [`permissions ${JSON.stringify(perms)}`];
  return Object.entries(perms)
    .filter(
      ([k, v]) =>
        v !== "read" &&
        v !== "none" &&
        !(
          v === "write" &&
          Object.hasOwn(ALLOWED, k) &&
          ALLOWED[k].includes(`${file} ${job}`)
        ),
    )
    .map(([k, v]) => `${k}: ${JSON.stringify(v)} is not allowed here`);
}

/** SUP-01: the steps' `docker://` images, each with where it is; steps that are not a list of mappings, or a `uses`
 * that is not text, cannot pass. */
function stepProblems(steps: unknown, where: string): string[] {
  if (steps === undefined) return [];
  if (!Array.isArray(steps)) return [`${where}steps is not a list`];
  return steps.flatMap((s: unknown, i) => {
    const uses = isMap(s) ? s.uses : undefined;
    const p = !isMap(s)
      ? "not a mapping"
      : "uses" in s && typeof uses !== "string"
        ? "a uses value that is not text"
        : typeof uses === "string" && uses.startsWith("docker://")
          ? imageProblem(uses.slice("docker://".length))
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
const onPullRequest = (on: unknown): boolean =>
  on === "pull_request" ||
  (Array.isArray(on)
    ? on.includes("pull_request")
    : isMap(on) && "pull_request" in on);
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
/** The review step: unconditional, only allowed inputs (names read without regard to case, as the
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
    [...w].every(
      ([k, v]) =>
        Object.hasOwn(REVIEW_INPUTS, k) &&
        !String(v).includes("${{") &&
        REVIEW_INPUTS[k](v),
    )
  );
}
/** SUP-08: why this workflow's job dependency-review does not run the dependency review on every pull request, or
 * null. */
function reviewProblem(doc: Map_, job: unknown): string | null {
  if (!isMap(job)) return "its job dependency-review is not a mapping";
  if (!onPullRequest(doc.on)) return "not run on pull_request";
  if (!unconditional(job) || "needs" in job)
    return "its job dependency-review may be skipped or fail unseen";
  return Array.isArray(job.steps) && job.steps.some(reviewStepOk)
    ? null
    : "no step runs actions/dependency-review-action unconditionally with its checks on";
}

/** SUP-08: one finding unless some workflow has a job dependency-review and every such job passes. */
function reviewFindings(workflows: [string, Map_][]): Finding[] {
  const reviews = workflows
    .filter(([, doc]) => Object.hasOwn(doc.jobs as Map_, "dependency-review"))
    .map(
      ([file, doc]) =>
        [
          file,
          reviewProblem(doc, (doc.jobs as Map_)["dependency-review"]),
        ] as const,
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
function workflow(file: string, doc: Map_): Finding[] {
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
    out.push(...stepProblems(job.steps, at));
    sup06.push(
      ...settingProblems(job.steps, [
        job.env,
        isMap(job.container) ? job.container.env : undefined,
      ]).map((m) => at + m),
      ...containerOptions(job.container).map((m) => at + m),
    );
    sup03.push(
      // a job without permissions of its own holds the workflow's top-level grant
      ...permissionProblems(
        "permissions" in job ? job.permissions : doc.permissions,
        base,
        id,
      ).map((m) => at + m),
    );
  }
  return [
    ...out.map(as("SUP-01")),
    ...sup03.map(as("SUP-03")),
    ...[...envProblems(doc.env), ...sup06].map(as("SUP-06")),
  ];
}

/** The findings of one parsed action: its composite steps and its Docker image (a Dockerfile is not read). */
function action(file: string, runs: Map_): Finding[] {
  const found = stepProblems(runs.steps, "");
  if ("image" in runs) {
    const image = runs.image;
    const p =
      typeof image === "string" && image.startsWith("docker://")
        ? imageProblem(image.slice("docker://".length))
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

// ---- SUP-07 and SUP-09: Dependabot's folders and groups
const DEPENDABOT = ".github/dependabot.yml";
/** The folders an entry names, with one trailing `/` dropped (but `/` kept); a glob is not read as covering. */
const folders = (e: Map_): unknown[] =>
  [
    e.directory,
    ...(Array.isArray(e.directories) ? (e.directories as unknown[]) : []),
  ].map((d) =>
    typeof d === "string" && d.length > 1 ? d.replace(/\/$/, "") : d,
  );
/** A group for version updates: one with no `applies-to` applies to them. */
const groupsVersions = (e: Map_): boolean =>
  isMap(e.groups) &&
  Object.values(e.groups).some(
    (g) =>
      isMap(g) &&
      (g["applies-to"] === undefined || g["applies-to"] === "version-updates"),
  );
/**
 * SUP-07 and SUP-09: why the parsed configuration `doc` cannot be checked (text), or its findings as [id, message]:
 * each required folder (`projects` are SUP-09's tracked ones, as `/consumer`) is covered, and every entry covering it
 * has a group for version updates.
 */
function dependabotProblems(
  doc: unknown,
  projects: string[],
): string | [string, string][] {
  if (!isMap(doc) || doc.version !== 2 || !Array.isArray(doc.updates))
    return "not a mapping with version 2 and an updates list";
  const bad = doc.updates.findIndex((e) => !isMap(e));
  if (bad >= 0) return `updates item ${bad + 1} is not a mapping`;
  const entries = doc.updates as Map_[];
  const wanted = [
    ["SUP-07", "npm", "/"],
    ["SUP-07", "github-actions", "/"],
    ...projects.map((p) => ["SUP-09", "npm", p]),
  ];
  return wanted.flatMap(([id, ecosystem, folder]): [string, string][] => {
    const covering = entries.filter(
      (e) =>
        e["package-ecosystem"] === ecosystem && folders(e).includes(folder),
    );
    if (!covering.length)
      return [[id, `no ${ecosystem} entry covers ${folder}`]];
    return covering.every(groupsVersions)
      ? []
      : [[id, `${ecosystem} ${folder}: no group for version updates`]];
  });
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
      ...(isWorkflow ? workflow(file, doc as Map_) : action(file, body)),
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
/** A workflow file's text around `jobs`. */
const flow = (jobs: object): string =>
  JSON.stringify({ on: ["push"], permissions: {}, jobs });
const job = (extra: object = {}): object => ({
  "runs-on": "ubuntu-latest",
  steps: [{ uses: `actions/checkout@${SHA}` }],
  ...extra,
});
const runs = (r: object): string => JSON.stringify({ name: "canary", runs: r });
type Planted = Record<string, string>;
const step = (uses: string): Planted => ({
  [CANARY]: flow({ a: job({ steps: [{ uses }] }) }),
});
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
  ["docker://node:22", true, step("docker://node:22")],
  [`docker://node@${DIGEST}`, false, step(`docker://node@${DIGEST}`)],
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
  [
    "a top-level contents: write over ci.yml static without permissions of its own",
    true,
    {
      [`${WF}ci.yml`]: JSON.stringify({
        on: ["push"],
        permissions: { contents: "write" },
        jobs: { static: job() },
      }),
    },
  ],
  [
    "a top-level id-token: write over the publish job without permissions of its own",
    false,
    {
      [`${WF}release.yml`]: JSON.stringify({
        on: ["push"],
        permissions: { "id-token": "write" },
        jobs: { publish: job() },
      }),
    },
  ],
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
    "one workflow on pull_request whose job dependency-review runs a step using actions/dependency-review-action",
    false,
    review(),
  ],
  ["the same with the job id review", true, review({ id: "review" })],
  ["that job with an if: condition", true, review({ job: { if: "true" } })],
  [
    "the review step with an if: condition",
    true,
    review({ step: { if: "true" } }),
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
/** SUP-07's and SUP-09's entry: npm for `/` with a group for version updates; Dependabot reads a missing `applies-to`
 * as version updates. */
const ENTRY = {
  "package-ecosystem": "npm",
  directory: "/",
  schedule: { interval: "weekly" },
  groups: { minor: { "applies-to": "version-updates" } },
};
/** A configuration covering `/` for npm and GitHub Actions and `/consumer` and `/windows` for npm; each argument
 * bends one entry (null leaves it out, an undefined value drops a key). */
const config = (
  npm: Map_ | null = {},
  actions: Map_ | null = {},
  consumer: Map_ | null = {},
  windows: Map_ | null = {},
): Planted => ({
  [DEPENDABOT]: JSON.stringify({
    version: 2,
    updates: [
      npm && { ...ENTRY, ...npm },
      actions && {
        ...ENTRY,
        "package-ecosystem": "github-actions",
        ...actions,
      },
      consumer && { ...ENTRY, directory: "/consumer", ...consumer },
      windows && { ...ENTRY, directory: "/windows", ...windows },
    ].filter(Boolean),
  }),
});
const SUP07: [string, boolean, Planted][] = [
  [
    "npm for directory / and github-actions, each with a groups entry for version updates",
    false,
    config(),
  ],
  [
    'the npm entry with directories: ["/"]',
    false,
    config({ directory: undefined, directories: ["/"] }),
  ],
  [
    "a groups entry with no applies-to (it then applies to version updates)",
    false,
    config({ groups: { all: { patterns: ["*"] } } }),
  ],
  ["the npm entry missing", true, config(null)],
  [
    "the npm entry for another directory only",
    true,
    config({ directory: "/site" }),
  ],
  [
    'the npm entry with directories: ["/*"] only',
    true,
    config({ directory: undefined, directories: ["/*"] }),
  ],
  [
    "the npm entry without a group for version updates",
    true,
    config({ groups: undefined }),
  ],
  [
    "the github-actions entry without a group for version updates",
    true,
    config({}, { groups: undefined }),
  ],
  [
    "a group with applies-to: security-updates only",
    true,
    config({ groups: { security: { "applies-to": "security-updates" } } }),
  ],
];
/** SUP-09's rows plant clean consumer and Windows projects, so they apply in a repository without them. */
const SUP09: [string, boolean, Planted][] = (
  [
    [
      "an npm entry for directory /consumer with a groups entry for version updates",
      false,
      config(),
    ],
    [
      'the npm entry with directories: ["/", "/consumer"], group as above',
      false,
      config(
        { directory: undefined, directories: ["/", "/consumer"] },
        {},
        null,
      ),
    ],
    ["no npm entry covering /consumer", true, config({}, {}, null)],
    [
      "the /consumer entry without a group for version updates",
      true,
      config({}, {}, { groups: undefined }),
    ],
    ["an npm entry for directory /windows, group as above", false, config()],
    ["no npm entry covering /windows", true, config({}, {}, {}, null)],
  ] as [string, boolean, Planted][]
).map(([label, found, planted]) => [
  label,
  found,
  { ...OWN_PROJECTS, ...planted },
]);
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
 * `rows`, each planted in a copy (and `unproven` lists the rules no row proves). Could not check first (an unreadable
 * file, nothing read, a planting the scan cannot read, a row that misses its stated result), then a finding of the
 * real files.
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
      PATCH.test(f) ||
      PNPM_LOCK.test(f) ||
      OTHER_LOCK.test(f) ||
      f === DEPENDABOT,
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
