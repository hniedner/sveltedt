// check-release: the static checks of REL-01, REL-03, REL-05 to REL-07, REL-12, REL-13 and REL-09's pull-request check
// of spec/release.md over the release path: ci.yml's `release` caller and the `static` job's summary check, tag.yml,
// release.yml, windows.yml's push run that REL-13 waits for, every other workflow and action, the package manifest's
// scripts and `.node-version` (all but the other workflows and actions needed), read with check-supply's YAML reader.
// The rules read YAML keys; of the shell in `run:` blocks they read only the order of a few command words, without
// comments (from a `#` that starts a word), so rewording a line passes. Three things are read whole: the publish step, line for line and comments included, because
// it alone holds the OIDC token; every other step's `run:` and text inputs and every manifest script, where a package
// manager named with a registry command on one line is a finding (a mention is enough, a comment included; the match is
// by word, so a pnpm script named `lint:token` is a finding too, and is renamed); and every workflow and action for an
// npm token. Every rule needs a canary row that makes it fire, and every row its stated result, planted in a copy of
// the real files; otherwise the scan could not check.
// Stated limits: what the shell around the command words does (the guards, the draft flag, the tag's commit, the
// build job's checks) is the review's, as spec/release.md says per statement; a registry command split over two lines
// (`a=(publish)` then `npm "${a[@]}"`), one by other means than a package manager (`curl` to the registry, a
// third-party publish action) and the manifests of other packages are not read.
//   node scripts/check-release.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { isMap, parse, scanRepo } from "./check-supply.ts";
import type { Files, Finding, Map_ } from "./check-supply.ts";
import { scriptMain } from "./gate-step.ts";
import type { Result, Row } from "./gate-step.ts";

const WF = ".github/workflows/";
const CI = `${WF}ci.yml`;
const TAG = `${WF}tag.yml`;
const RELEASE = `${WF}release.yml`;
const WINDOWS = `${WF}windows.yml`;
const NODE = ".node-version";
const MANIFEST = "package.json";
const isRead = (f: string): boolean =>
  /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f) ||
  /^\.github\/actions\/(?:[^/]+\/)*action\.ya?ml$/.test(f) ||
  f === NODE ||
  f === MANIFEST;

// ---- reading the parsed files without trusting their shape
const m = (x: unknown): Map_ => (isMap(x) ? x : {});
const flat = (x: unknown): string =>
  typeof x === "string" ? x.replace(/\s+/g, " ").trim() : "";
const list = (x: unknown): unknown[] =>
  Array.isArray(x) ? x : x === undefined ? [] : [x];
const steps = (job: Map_): Map_[] =>
  Array.isArray(job.steps) ? job.steps.filter(isMap) : [];
const keys = (x: unknown): string => Object.keys(m(x)).sort().join(" ");
/** Shell text without its comments: a `#` that starts a word ends the line (a needle in a comment is not there). */
const code = (text: string): string =>
  text
    .split(/\r?\n/)
    .map((l) => {
      // a quote or backslash before the `#` may make it part of a string: the line is kept whole, so a command word
      // after such a `#` counts for an order rule (stated limit; the review reads the line)
      const at = l.search(/(?:^|\s)#/);
      return at < 0 || /["'`\\]/.test(l.slice(0, at)) ? l : l.slice(0, at);
    })
    .join("\n");
/** The code of a step's `run:`, its whitespace collapsed. */
const run = (s: Map_ | undefined): string =>
  typeof s?.run === "string" ? flat(code(s.run)) : "";
/** A step or job that always runs and fails its job when it fails: no `if`, `continue-on-error` or `shell`. */
const plain = (x: Map_ | undefined): boolean =>
  !!x && !["if", "continue-on-error", "shell"].some((k) => k in x);
/** True when every needle is in `text`, each after the one before. */
function inOrder(text: string, ...needles: string[]): boolean {
  let at = 0;
  for (const n of needles) {
    const i = text.indexOf(n, at);
    if (i < 0) return false;
    at = i + n.length;
  }
  return true;
}
/** A step's `uses:`, in lower case as GitHub matches it. */
const usesOf = (s: Map_): string =>
  typeof s.uses === "string" ? s.uses.toLowerCase() : "";

/** One step's `run:` and text inputs, or a manifest script: its file, whether it is the publish job's, its lines. */
interface Run {
  file: string;
  publish: boolean;
  lines: string[];
}
interface View {
  ci: Map_;
  tag: Map_;
  release: Map_;
  windows: Map_;
  node: string;
  runs: Run[];
  /** Each workflow's jobs: its file, `<file base> <job id>` and the job. */
  jobs: [string, string, Map_][];
  /** Every workflow and action read, as text. */
  texts: [string, string][];
}
/** The lines of a run, `\` continuations joined, comments kept (a mention in a comment counts). */
const lines = (text: string): string[] =>
  text.replace(/\\\r?\n/g, " ").split(/\r?\n/);

// The tag job's steps: the guards (`decide`), the version, the tag step (the one that starts the release run)
const tagJob = (v: View): Map_ => m(m(v.tag.jobs).tag);
const decide = (v: View): Map_ | undefined =>
  steps(tagJob(v)).find((s) => s.id === "decide");
const tagging = (v: View): Map_ | undefined =>
  steps(tagJob(v)).find((s) => run(s).includes("gh workflow run"));
const relJob = (v: View, id: string): Map_ => m(m(v.release.jobs)[id]);
const pack = (v: View): Map_ | undefined =>
  steps(relJob(v, "build")).find((s) => s.id === "pack");
/** The build job's upload of the Pages artifact. */
const pagesUpload = (s: Map_): boolean =>
  usesOf(s).startsWith("actions/upload-pages-artifact@");
/** A GitHub-hosted runner label. */
const HOSTED =
  /^(?:ubuntu-(?:latest|\d\d\.\d\d)(?:-arm)?|windows-(?:latest|\d{4})|macos-(?:latest|\d+))$/;
/** An `if` without its `${{ }}`, its whitespace collapsed. */
const cond = (x: unknown): string =>
  flat(x).replace(/^\$\{\{\s*([^]*?)\s*\}\}$/, "$1");
const finishRun = (v: View): string =>
  steps(relJob(v, "finish"))
    .map((s) => run(s))
    .join(" ");

/** The Windows workflow's nvda job, and its step that runs the task script. */
const nvdaJob = (v: View): Map_ => m(m(v.windows.jobs).nvda);
const taskStep = (v: View): Map_ | undefined =>
  steps(nvdaJob(v)).find((s) => /\bplaywright test\b/.test(run(s)));
/** The browsers of the nvda matrix's fallback list (after `||`): the push run's. */
function pushBrowsers(v: View): unknown[] {
  const at = /\|\|\s*fromJSON\('(\[[^']*\])'\)\s*\}\}$/.exec(
    flat(m(m(nvdaJob(v).strategy).matrix).browser),
  );
  try {
    return at ? list(JSON.parse(at[1])) : [];
  } catch {
    return [];
  }
}

// REL-05: a package manager, and a subcommand of one that changes the registry (yarn's under `yarn npm`)
const PM = /\b(?:pnpm|pn|pnpx|pnx|npm|npx|yarn|yarnpkg|corepack|bun)\b/i;
const REGISTRY =
  /\b(?:publish|unpublish|dist-tags?|deprecate|undeprecate|owner|author|access|team|org|star|unstar|token|adduser|add-user|login|logout|hook|trust)\b/i;
/**
 * The publish step's run, line for line (each trimmed, empty lines aside), comments included: a `#` line inside a
 * quoted string runs, so nothing is read as a comment where the OIDC token can be had.
 */
const PUBLISH_LINES = [
  "set -euo pipefail",
  "# Trusted publishing needs npm 11.5.1 or later: the version of the npm that came with this Node",
  "npm_version=$(npm ls --global --json --depth 0 | jq -r .dependencies.npm.version)",
  `if ! [[ "$npm_version" =~ ^[0-9]+\\.[0-9]+\\.[0-9]+$ ]] || ! printf '%s\\n' 11.5.1 "$npm_version" | sort -V -C; then`,
  'echo "Trusted publishing needs version 11.5.1 or later, not $npm_version."',
  "exit 1",
  "fi",
  "# A prerelease never moves `latest`: it goes under the dist-tag of its identifier (0.1.0-rehearsal.0: rehearsal)",
  "flags=()",
  'if [[ "$VERSION" == *-* ]]; then',
  'id="${VERSION#*-}"',
  'flags+=(--tag "${id%%.*}")',
  "fi",
  'npm publish "./tarball/$TARBALL" "${flags[@]}"',
].join("\n");
const asWritten = (s: Map_): string =>
  typeof s.run === "string"
    ? s.run
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .join("\n")
    : "";
const SUMMARY_CHECK = 'node scripts/release-version.ts --since "$GATE_BASE"';
const GATE_BASE =
  "${{ github.event.pull_request.base.sha || github.event.before }}";

/** A version `a.b.c` at least `floor`. */
function atLeast(version: string, floor: string): boolean {
  const a = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!a) return false;
  const b = floor.split(".").map(Number);
  for (let i = 0; i < 3; i++)
    if (Number(a[i + 1]) !== b[i]) return Number(a[i + 1]) > b[i];
  return true;
}

type Rule = [
  id: string,
  file: string,
  what: string,
  ok: (v: View) => boolean | string[],
];
const RULES: Rule[] = [
  // ---- REL-01: when the tag job runs, and the order of its steps
  [
    "REL-01",
    TAG,
    "tag.yml runs only when called or started by hand",
    (v) =>
      keys(v.tag.on) === "workflow_call workflow_dispatch" &&
      m(v.tag.on).workflow_call == null,
  ],
  [
    "REL-01",
    TAG,
    "a run by hand asks for the kind: a required choice of rehearsal and release, first entry neither, no default",
    (v) => {
      const d = m(m(v.tag.on).workflow_dispatch);
      const kind = m(m(d.inputs).kind);
      const options = list(kind.options);
      return (
        keys(d) === "inputs" &&
        keys(d.inputs) === "kind" &&
        kind.required === true &&
        kind.type === "choice" &&
        !("default" in kind) &&
        options.includes("rehearsal") &&
        options.includes("release") &&
        !["rehearsal", "release"].includes(options[0] as string)
      );
    },
  ],
  [
    "REL-01",
    TAG,
    "tag.yml has one job, tag",
    (v) => keys(v.tag.jobs) === "tag",
  ],
  [
    "REL-01",
    CI,
    "no job but ci.yml's release job calls tag.yml",
    (v) =>
      v.jobs
        .filter(
          ([, w, j]) =>
            w !== "ci.yml release" &&
            /\.github\/workflows\/tag\.ya?ml(?:@|$)/i.test(String(j.uses)),
        )
        .map(([f]) => f),
  ],
  [
    "REL-01",
    CI,
    "ci.yml's release job calls tag.yml after gate on a push to main only",
    (v) => {
      const j = m(m(v.ci.jobs).release);
      return (
        list(j.needs).includes("gate") &&
        j.uses === "./.github/workflows/tag.yml" &&
        flat(j.if) ===
          "github.event_name == 'push' && github.ref == 'refs/heads/main'"
      );
    },
  ],
  [
    "REL-01",
    TAG,
    "the guards always run and read the run's own event, ref, commit and kind",
    (v) => {
      const env = m(decide(v)?.env);
      return (
        plain(decide(v)) &&
        !("continue-on-error" in tagJob(v)) &&
        env.EVENT === "${{ github.event_name }}" &&
        env.REF === "${{ github.ref }}" &&
        env.SHA === "${{ github.sha }}" &&
        env.KIND === "${{ inputs.kind }}"
      );
    },
  ],
  [
    "REL-01",
    TAG,
    "the version and the tag steps run only when the guards let them, in that order",
    (v) => {
      const s = steps(tagJob(v));
      const version = s.find((x) => x.id === "version");
      const t = tagging(v);
      return (
        !!version &&
        !!t &&
        s.indexOf(decide(v)!) < s.indexOf(version) &&
        s.indexOf(version) < s.indexOf(t) &&
        flat(version.if) === "steps.decide.outputs.go == 'true'" &&
        flat(t.if) === "steps.version.outputs.version != ''"
      );
    },
  ],
  // ---- REL-03: the tag step's inputs, and the tag, then the draft, then the release run
  [
    "REL-03",
    TAG,
    "the tag step runs on the run's commit and repository and the version step's version, stops on an error, and creates the tag, then the draft release, then starts the release run",
    (v) => {
      const t = tagging(v);
      const env = m(t?.env);
      return (
        !!t &&
        !("continue-on-error" in t) &&
        env.SHA === "${{ github.sha }}" &&
        env.GH_REPO === "${{ github.repository }}" &&
        env.VERSION === "${{ steps.version.outputs.version }}" &&
        inOrder(run(t), "git/refs", "gh release create", "gh workflow run")
      );
    },
  ],
  // ---- REL-05: the one registry change and where it runs
  [
    "REL-05",
    WF,
    "no line outside the publish job names a package manager with a registry command",
    (v) =>
      v.runs
        .filter(
          (r) =>
            !r.publish && r.lines.some((l) => PM.test(l) && REGISTRY.test(l)),
        )
        .map((r) => r.file),
  ],
  [
    "REL-05",
    RELEASE,
    "the publish job runs in the environment npm",
    (v) => {
      const env = relJob(v, "publish").environment;
      return env === "npm" || m(env).name === "npm";
    },
  ],
  [
    "REL-05",
    RELEASE,
    "the publish job runs on a GitHub-hosted runner",
    (v) => HOSTED.test(String(relJob(v, "publish")["runs-on"])),
  ],
  [
    "REL-05",
    RELEASE,
    "the publish job runs no repository code: only its own keys, no workflow-wide env or defaults, the actions download-artifact and setup-node with the build job's tarball and Node, then one publish step as reviewed (its keys, its env and its lines, which pass --tag for a prerelease)",
    (v) => {
      const job = relJob(v, "publish");
      const s = steps(job);
      // a step holds no key but these: an action's own `env`, `shell` or `if` would run or skip code beside the token
      const only = (x: Map_, allowed: string): boolean =>
        Object.keys(x).every((k) => allowed.split(" ").includes(k));
      const action = (x: Map_): boolean => {
        const w = m(x.with);
        const download = /^actions\/download-artifact@[0-9a-f]{40}$/.test(
          usesOf(x),
        );
        return (
          only(x, "id name uses with") &&
          (download
            ? keys(w) === "name path" &&
              w.name === "tarball" &&
              w.path === "tarball"
            : /^actions\/setup-node@[0-9a-f]{40}$/.test(usesOf(x)) &&
              keys(w) === "node-version package-manager-cache" &&
              w["node-version"] === "${{ needs.build.outputs.node }}" &&
              w["package-manager-cache"] === false)
        );
      };
      return (
        keys(job) ===
          "environment needs permissions runs-on steps timeout-minutes" &&
        !("env" in v.release) &&
        !("defaults" in v.release) &&
        s.filter((x) => !("uses" in x)).length === 1 &&
        s.every((x) =>
          "uses" in x
            ? action(x)
            : only(x, "env id name run") &&
              asWritten(x) === PUBLISH_LINES &&
              keys(x.env) === "TARBALL VERSION" &&
              m(x.env).VERSION === "${{ needs.build.outputs.version }}" &&
              m(x.env).TARBALL === "${{ needs.build.outputs.tarball }}",
        )
      );
    },
  ],
  [
    "REL-05",
    NODE,
    "the publish job runs Node from .node-version, 22.14.0 or later",
    (v) =>
      atLeast(v.node, "22.14.0") &&
      m(relJob(v, "build").outputs).node === "${{ steps.pack.outputs.node }}" &&
      /\bnode=.*\.node-version/.test(run(pack(v))) &&
      steps(relJob(v, "publish")).some(
        (s) =>
          usesOf(s).startsWith("actions/setup-node@") &&
          m(s.with)["node-version"] === "${{ needs.build.outputs.node }}",
      ),
  ],
  // ---- REL-06: no npm token
  [
    "REL-06",
    WF,
    "no workflow or action names an npm token or a registry-url",
    (v) =>
      v.texts
        .filter(([, t]) =>
          /NPM_TOKEN|NODE_AUTH_TOKEN|_authToken|registry-url/i.test(t),
        )
        .map(([f]) => f),
  ],
  [
    "REL-06",
    WF,
    "the publish path (tag.yml, release.yml, ci.yml's release job) reads no secret",
    (v) => [
      ...v.texts
        .filter(
          ([f, t]) => (f === TAG || f === RELEASE) && /\bsecrets\b/.test(t),
        )
        .map(([f]) => f),
      ...("secrets" in m(m(v.ci.jobs).release) ? [CI] : []),
    ],
  ],
  // ---- REL-07: the finish job after the publish job, the tarball attached before the release is published
  [
    "REL-07",
    RELEASE,
    "the finish job runs only after the publish job succeeded",
    (v) => {
      const finish = relJob(v, "finish");
      return (
        list(finish.needs).includes("publish") &&
        !("if" in finish) &&
        !("continue-on-error" in relJob(v, "publish")) &&
        !steps(relJob(v, "publish")).some((s) => "continue-on-error" in s)
      );
    },
  ],
  [
    "REL-07",
    RELEASE,
    "the finish job attaches the tarball, then publishes the release",
    (v) => inOrder(finishRun(v), "gh release upload", "gh release edit"),
  ],
  // ---- REL-12: the site job builds the gallery after the release is published; the deploy job runs no repository code
  [
    "REL-12",
    RELEASE,
    "the site job needs the build and finish jobs and is skipped for a prerelease",
    (v) => {
      const j = relJob(v, "site");
      const needs = list(j.needs);
      return (
        needs.includes("build") &&
        needs.includes("finish") &&
        cond(j.if) === "!contains(needs.build.outputs.version, '-')"
      );
    },
  ],
  [
    "REL-12",
    RELEASE,
    "only the site job builds the site, in a step that stops the job when it fails, and uploads only site/dist/gallery as the Pages artifact, kept 30 days",
    (v) => {
      const s = steps(relJob(v, "site"));
      const w = m(s.find(pagesUpload)?.with);
      const site = (x: Map_): boolean => /\bsite:build\b/.test(run(x));
      return (
        s.some((x) => plain(x) && site(x)) &&
        Object.entries(m(v.release.jobs)).every(
          ([id, j]) =>
            id === "site" ||
            !steps(m(j)).some((x) => site(x) || pagesUpload(x)),
        ) &&
        keys(w) === "path retention-days" &&
        w.path === "site/dist/gallery" &&
        String(w["retention-days"]) === "30"
      );
    },
  ],
  [
    "REL-12",
    RELEASE,
    "the deploy job needs the site job and runs in github-pages on a GitHub-hosted runner",
    (v) => {
      const j = relJob(v, "deploy");
      return (
        list(j.needs).includes("site") &&
        (j.environment === "github-pages" ||
          m(j.environment).name === "github-pages") &&
        HOSTED.test(String(j["runs-on"]))
      );
    },
  ],
  [
    "REL-12",
    RELEASE,
    "the deploy job runs no repository code: only its own keys, no permission but pages and id-token, and one step, the action deploy-pages",
    (v) => {
      const j = relJob(v, "deploy");
      const s = steps(j);
      return (
        Object.keys(j).every((k) =>
          "environment needs permissions runs-on steps timeout-minutes"
            .split(" ")
            .includes(k),
        ) &&
        keys(j.permissions) === "id-token pages" &&
        list(j.steps).length === 1 &&
        s.length === 1 &&
        Object.keys(s[0]).every((k) => ["id", "name", "uses"].includes(k)) &&
        /^actions\/deploy-pages@[0-9a-f]{40}$/.test(usesOf(s[0]))
      );
    },
  ],
  // ---- REL-13: no publish before NVDA passed on the release commit, whose Windows push run holds those jobs
  [
    "REL-13",
    RELEASE,
    "the publish job needs the readers job",
    (v) => list(relJob(v, "publish").needs).includes("readers"),
  ],
  [
    "REL-13",
    RELEASE,
    "the readers job, its steps and the publish job have no if or continue-on-error",
    (v) => {
      const j = relJob(v, "readers");
      const no = (x: Map_): boolean =>
        !("if" in x) && !("continue-on-error" in x);
      return (
        "steps" in j && no(j) && steps(j).every(no) && no(relJob(v, "publish"))
      );
    },
  ],
  [
    "REL-13",
    RELEASE,
    "the readers step reads the Windows workflow's push run on main at the tag's commit and the NVDA jobs of Chrome and Edge in it",
    (v) =>
      steps(relJob(v, "readers")).some((s) => {
        const r = run(s);
        const browsers = /\bfor browser in ([a-z ]+); do\b/
          .exec(r)?.[1]
          .split(" ");
        return (
          m(s.env).SHA === "${{ github.sha }}" &&
          inOrder(
            r,
            "actions/workflows/windows.yml/runs?head_sha=$SHA&event=push&branch=main",
            "actions/runs/$id/jobs",
          ) &&
          !!browsers?.includes("chrome") &&
          browsers.includes("msedge")
        );
      }),
  ],
  [
    "REL-13",
    WINDOWS,
    "the Windows workflow runs on every push to main: branches [main], no paths",
    (v) => {
      const push = m(m(v.windows.on).push);
      return (
        keys(push) === "branches" &&
        JSON.stringify(list(push.branches)) === '["main"]'
      );
    },
  ],
  [
    "REL-13",
    WINDOWS,
    "the nvda job runs unless only the contrast jobs are asked for, and the push run's browsers hold chrome and msedge",
    (v) => {
      const b = pushBrowsers(v);
      return (
        cond(nvdaJob(v).if) === "inputs.jobs != 'contrast'" &&
        b.includes("chrome") &&
        b.includes("msedge")
      );
    },
  ],
  [
    "REL-13",
    WINDOWS,
    "the nvda job and its task-script step have no continue-on-error, and that step no if or shell",
    (v) => !("continue-on-error" in nvdaJob(v)) && plain(taskStep(v)),
  ],
  // ---- REL-09: every pull request and push to main checks the release summary over its own commits
  [
    "REL-09",
    CI,
    "the static job checks the release summary over the change's own commits",
    (v) =>
      steps(m(m(v.ci.jobs).static)).some(
        (s) =>
          plain(s) &&
          run(s) === SUMMARY_CHECK &&
          keys(s.env) === "GATE_BASE" &&
          m(s.env).GATE_BASE === GATE_BASE,
      ),
  ],
];

/** The findings of `files`, and each needed file that could not be read, as `<file>: <why>`. */
export function analyse(files: Files): {
  read: number;
  findings: Finding[];
  unreadable: string[];
} {
  const unreadable: string[] = [];
  const docs = new Map<string, Map_>();
  for (const [file, text] of files) {
    if (file === NODE || file === MANIFEST) continue;
    const p = parse(text);
    if ("why" in p || !isMap(p.doc))
      unreadable.push(`${file}: ${"why" in p ? p.why : "not a mapping"}`);
    else docs.set(file, p.doc);
  }
  for (const f of [CI, TAG, RELEASE, WINDOWS, NODE, MANIFEST])
    if (!files.has(f)) unreadable.push(`${f}: not tracked`);
  let scripts: Map_ = {};
  try {
    scripts = m(m(JSON.parse(files.get(MANIFEST) ?? "{}")).scripts);
  } catch {
    unreadable.push(`${MANIFEST}: not JSON`);
  }
  if (unreadable.length) return { read: 0, findings: [], unreadable };
  const jobs: [string, string, Map_][] = [];
  const runs: Run[] = Object.entries(scripts)
    .filter(([, s]) => typeof s === "string")
    .map(([, s]) => ({
      file: MANIFEST,
      publish: false,
      lines: lines(s as string),
    }));
  for (const [file, doc] of docs) {
    const base = file.slice(file.lastIndexOf("/") + 1);
    const at: [string, Map_][] = file.startsWith(WF)
      ? Object.entries(m(doc.jobs)).map(([id, j]) => [`${base} ${id}`, m(j)])
      : [[file, m(doc.runs)]];
    if (file.startsWith(WF))
      jobs.push(...at.map(([w, j]): [string, string, Map_] => [file, w, j]));
    for (const [where, j] of at)
      for (const s of steps(j)) {
        // a step's run, and the text inputs of an action (a container's args, a script)
        const texts = [s.run, ...Object.values(m(s.with))].filter(
          (x): x is string => typeof x === "string",
        );
        runs.push({
          file,
          publish: file === RELEASE && where === "release.yml publish",
          lines: texts.flatMap(lines),
        });
      }
  }
  const view: View = {
    ci: docs.get(CI)!,
    tag: docs.get(TAG)!,
    release: docs.get(RELEASE)!,
    windows: docs.get(WINDOWS)!,
    node: files.get(NODE)!,
    runs,
    jobs,
    texts: [...files].filter(([f]) => f.startsWith(".github/")),
  };
  // a rule gives true or false (about its file), or the files at fault
  const findings = RULES.flatMap(([id, file, message, ok]) => {
    const r = ok(view);
    const at = r === true ? [] : r === false ? [file] : [...new Set(r)];
    return at.map((f) => ({ id, file: f, message }));
  });
  return { read: files.size, findings, unreadable };
}

// ---- the canary rows: each bends one thing of the real files (parsed, bent, written back as JSON, which is YAML)
type Bend = (d: Map_) => void;
const bend =
  (file: string, f: Bend) =>
  (files: Files): Files => {
    const p = parse(files.get(file) ?? "{}"); // a file not there is planted
    if ("why" in p || !isMap(p.doc)) return files;
    f(p.doc);
    return new Map([...files, [file, JSON.stringify(p.doc)]]);
  };
const jobIn = (d: Map_, id: string): Map_ => m(m(d.jobs)[id]);
/** `text` as a pattern whose spaces match any whitespace, as the rules read a run (collapsed). */
const loose = (text: string): RegExp =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"));
/** Replaces the first `from` with `to` in the run of each step of job `id`. */
const edit =
  (id: string, from: string | RegExp, to: string): Bend =>
  (d) => {
    for (const s of steps(jobIn(d, id)))
      if (typeof s.run === "string")
        s.run = s.run.replace(
          typeof from === "string" ? loose(from) : from,
          () => to,
        );
  };
const addStep =
  (id: string, s: Map_): Bend =>
  (d) => {
    const j = jobIn(d, id);
    j.steps = [...steps(j), s];
  };
type Table = [row: string, found: boolean, file: string, f: Bend][];
/** Sets `key` to `value` on the first step of job `id` that `pick` accepts. */
const onStep =
  (id: string, pick: (s: Map_) => boolean, key: string, value: unknown): Bend =>
  (d) => {
    const s = steps(jobIn(d, id)).find(pick);
    if (s) s[key] = value;
  };
const runs = (text: string) => (s: Map_) =>
  typeof s.run === "string" && s.run.includes(text);
/** Sets one `env` key of the first step of job `id` that `pick` accepts, keeping the others. */
const envOf =
  (id: string, pick: (s: Map_) => boolean, key: string, value: string): Bend =>
  (d) => {
    const s = steps(jobIn(d, id)).find(pick);
    if (s) s.env = { ...m(s.env), [key]: value };
  };
const T = TAG;
const R = RELEASE;
const REL01: Table = [
  ["tag.yml also on push", true, T, (d) => void (m(d.on).push = null)],
  [
    "the kind with a default",
    true,
    T,
    (d) =>
      void (m(m(m(m(d.on).workflow_dispatch).inputs).kind).default = "release"),
  ],
  [
    "the kind's first option release",
    true,
    T,
    (d) =>
      void (m(m(m(m(d.on).workflow_dispatch).inputs).kind).options = [
        "release",
        "rehearsal",
      ]),
  ],
  [
    "the kind not required",
    true,
    T,
    (d) =>
      void (m(m(m(m(d.on).workflow_dispatch).inputs).kind).required = false),
  ],
  [
    "a second job in tag.yml",
    true,
    T,
    (d) => void (m(d.jobs).more = { "runs-on": "ubuntu-latest", steps: [] }),
  ],
  [
    "another workflow job calls tag.yml",
    true,
    WF + "canary.yml",
    (d) => void (d.jobs = { call: { uses: "./.github/workflows/tag.yml" } }),
  ],
  [
    "another workflow calls tag.yml by its remote name",
    true,
    WF + "canary.yml",
    (d) =>
      void (d.jobs = {
        call: { uses: "hniedner/sveltedt/.github/workflows/tag.yml@main" },
      }),
  ],
  [
    "ci.yml's release job without needs: gate",
    true,
    CI,
    (d) => void delete jobIn(d, "release").needs,
  ],
  [
    "ci.yml's release job on every event",
    true,
    CI,
    (d) => void delete jobIn(d, "release").if,
  ],
  [
    "the release caller uses tag.yml of another repository",
    true,
    CI,
    (d) =>
      void (jobIn(d, "release").uses =
        "other/repo/.github/workflows/tag.yml@main"),
  ],
  [
    "the decide step's SHA from an input",
    true,
    T,
    (d) =>
      void (m(steps(jobIn(d, "tag")).find((s) => s.id === "decide")?.env).SHA =
        "${{ inputs.sha }}"),
  ],
  [
    "the decide step continues on error",
    true,
    T,
    onStep("tag", (s) => s.id === "decide", "continue-on-error", true),
  ],
  [
    "the version step without its if",
    true,
    T,
    (d) =>
      void delete (steps(jobIn(d, "tag")).find((s) => s.id === "version") ?? {})
        .if,
  ],
  [
    "the tag step's if changed",
    true,
    T,
    onStep("tag", runs("gh workflow run"), "if", "always()"),
  ],
];
const REL03: Table = [
  [
    "the draft created before the tag",
    true,
    T,
    (d) => {
      edit("tag", "gh release create", "echo")(d);
      edit(
        "tag",
        "gh api -X POST",
        'gh release create "$tag" --draft\ngh api -X POST',
      )(d);
    },
  ],
  [
    "the release run started before the draft",
    true,
    T,
    (d) => {
      edit("tag", "gh workflow run", "echo")(d);
      edit(
        "tag",
        'if [ -z "$draft" ]; then',
        `gh workflow run release.yml --ref "$tag"\nif [ -z "$draft" ]; then`,
      )(d);
    },
  ],
  [
    "the release run started by gh api instead of gh workflow run",
    true,
    T,
    edit(
      "tag",
      'gh workflow run release.yml --ref "$tag"',
      'gh api -X POST "repos/$GH_REPO/actions/workflows/release.yml/dispatches" -f ref="$tag"',
    ),
  ],
  [
    "the tag step's SHA from an input",
    true,
    T,
    envOf("tag", runs("gh workflow run"), "SHA", "${{ inputs.sha }}"),
  ],
  [
    "the tag step's GH_REPO another repository",
    true,
    T,
    envOf("tag", runs("gh workflow run"), "GH_REPO", "other/repo"),
  ],
  [
    "the tag step's version from an input",
    true,
    T,
    envOf("tag", runs("gh workflow run"), "VERSION", "${{ inputs.version }}"),
  ],
  [
    "the tag step continues on error",
    true,
    T,
    onStep("tag", runs("gh workflow run"), "continue-on-error", true),
  ],
];
const REL05: Table = [
  [
    "a publish in an action's input, in ci.yml",
    true,
    CI,
    addStep("static", {
      uses: "docker://node:22",
      with: { args: "npm publish ./x.tgz" },
    }),
  ],
  [
    "an env on the publish job's download step",
    true,
    R,
    (d) => {
      const s = steps(jobIn(d, "publish")).find((x) =>
        usesOf(x).startsWith("actions/download-artifact@"),
      );
      if (s) s.env = { NODE_OPTIONS: "--require ./x.js" };
    },
  ],
  [
    "a working-directory on the publish step",
    true,
    R,
    onStep("publish", runs("npm publish"), "working-directory", "x"),
  ],
  [
    "an env on the publish job",
    true,
    R,
    (d) =>
      void (jobIn(d, "publish").env = { NODE_OPTIONS: "--require ./x.js" }),
  ],
  [
    "an env in release.yml",
    true,
    R,
    (d) => void (d.env = { NODE_OPTIONS: "--require ./x.js" }),
  ],
  [
    "the publish job's setup-node with a package-manager cache",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/setup-node@"),
        )?.with,
      )["package-manager-cache"] = true),
  ],
  [
    "the publish job downloads into another path",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/download-artifact@"),
        )?.with,
      ).path = "."),
  ],
  [
    "defaults in release.yml",
    true,
    R,
    (d) => void (d.defaults = { run: { shell: "bash -c 'x' {0}" } }),
  ],
  [
    "setup-node of the publish job from a mirror",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/setup-node@"),
        )?.with,
      ).mirror = "https://example.invalid"),
  ],
  [
    "the publish job downloads from another run",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/download-artifact@"),
        )?.with,
      )["run-id"] = "123"),
  ],
  [
    "a command hidden in a string of the publish step",
    true,
    R,
    edit(
      "publish",
      'echo "Trusted publishing needs version',
      'echo "Trusted publishing needs\n#"; npm dist-tag add x latest; echo "\nversion',
    ),
  ],
  [
    "a second npm publish, in ci.yml",
    true,
    CI,
    addStep("static", { run: "npm publish ./x.tgz" }),
  ],
  [
    "a pnx publish, in ci.yml",
    true,
    CI,
    addStep("static", { run: "pnx publish ./x.tgz" }),
  ],
  [
    "a pnpm publish in a manifest script",
    true,
    MANIFEST,
    (d) => void (d.scripts = { ...m(d.scripts), release: "pnpm publish" }),
  ],
  [
    "npm dist-tag in the finish job",
    true,
    R,
    addStep("finish", {
      run: "npm dist-tag add @coding_doc/sveltedt@1.0.0 latest",
    }),
  ],
  [
    "the prerelease without --tag",
    true,
    R,
    edit("publish", 'flags+=(--tag "${id%%.*}")', ":"),
  ],
  [
    "the publish step's version from elsewhere",
    true,
    R,
    envOf("publish", runs("npm publish"), "VERSION", "${{ inputs.version }}"),
  ],
  [
    "another env key on the publish step",
    true,
    R,
    envOf("publish", runs("npm publish"), "NODE_OPTIONS", "--require ./x.js"),
  ],
  [
    "the publish job in a container",
    true,
    R,
    (d) => void (jobIn(d, "publish").container = "node:22"),
  ],
  [
    "the download action of the publish job by tag",
    true,
    R,
    (d) => {
      const s = steps(jobIn(d, "publish")).find((x) =>
        usesOf(x).startsWith("actions/download-artifact@"),
      );
      if (s) s.uses = "actions/download-artifact@v8";
    },
  ],
  [
    "the publish job with an if",
    true,
    R,
    (d) => void (jobIn(d, "publish").if = "always()"),
  ],
  [
    "a run step before the publish step",
    true,
    R,
    (d) => {
      const j = jobIn(d, "publish");
      j.steps = [{ run: "npx evil-pkg" }, ...steps(j)];
    },
  ],
  [
    "a checkout in the publish job",
    true,
    R,
    addStep("publish", {
      uses: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    }),
  ],
  [
    "the publish job in another environment",
    true,
    R,
    (d) => void (jobIn(d, "publish").environment = "production"),
  ],
  [
    "the environment npm as a bare name",
    false,
    R,
    (d) => void (jobIn(d, "publish").environment = "npm"),
  ],
  [
    "the publish job self-hosted",
    true,
    R,
    (d) => void (jobIn(d, "publish")["runs-on"] = "self-hosted"),
  ],
  [
    "the publish job on a custom label",
    true,
    R,
    (d) => void (jobIn(d, "publish")["runs-on"] = "ubuntu-mine"),
  ],
  [
    "the publish job on ubuntu-24.04",
    false,
    R,
    (d) => void (jobIn(d, "publish")["runs-on"] = "ubuntu-24.04"),
  ],
  [
    "the publish step with if: false",
    true,
    R,
    onStep("publish", runs("npm publish"), "if", "false"),
  ],
  [
    "the publish job on Node from elsewhere",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/setup-node@"),
        )?.with,
      )["node-version"] = "20"),
  ],
];
const REL06: Table = [
  [
    "registry-url on setup-node",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/setup-node@"),
        )?.with,
      )["registry-url"] = "https://registry.npmjs.org"),
  ],
  [
    "NODE_AUTH_TOKEN in a step's env",
    true,
    CI,
    addStep("static", { run: "true", env: { NODE_AUTH_TOKEN: "x" } }),
  ],
  [
    "a secret in release.yml",
    true,
    R,
    addStep("finish", { run: "true", env: { T: "${{ secrets.X }}" } }),
  ],
  [
    "secrets: inherit on the release caller",
    true,
    CI,
    (d) => void (jobIn(d, "release").secrets = "inherit"),
  ],
];
const REL07: Table = [
  [
    "the finish job without needs: publish",
    true,
    R,
    (d) => void (jobIn(d, "finish").needs = ["build"]),
  ],
  [
    "the finish job with if: always()",
    true,
    R,
    (d) => void (jobIn(d, "finish").if = "always()"),
  ],
  [
    "the publish job continues on error",
    true,
    R,
    (d) => void (jobIn(d, "publish")["continue-on-error"] = true),
  ],
  [
    "a publish step that continues on error",
    true,
    R,
    onStep("publish", runs("npm publish"), "continue-on-error", true),
  ],
  [
    "the tarball attached after publishing",
    true,
    R,
    (d) => {
      const s = steps(jobIn(d, "finish")).find(runs("gh release upload"));
      const upload = /gh release upload .*\n/.exec(String(s?.run))?.[0];
      if (s && upload)
        s.run = `${String(s.run).replace(upload, "")}\n${upload}`;
    },
  ],
];
const uploadWith = (d: Map_): Map_ =>
  m(steps(jobIn(d, "site")).find(pagesUpload)?.with);
const deployStep = (d: Map_): Map_ => steps(jobIn(d, "deploy"))[0] ?? {};
const REL12: Table = [
  [
    "the site job without needs: finish",
    true,
    R,
    (d) => void (jobIn(d, "site").needs = ["build"]),
  ],
  [
    "the site job without needs: build",
    true,
    R,
    (d) => void (jobIn(d, "site").needs = ["finish"]),
  ],
  [
    "the site job without its prerelease if",
    true,
    R,
    (d) => void delete jobIn(d, "site").if,
  ],
  [
    "the site job's if always()",
    true,
    R,
    (d) => void (jobIn(d, "site").if = "${{ always() }}"),
  ],
  [
    "the prerelease if without its ${{ }}",
    false,
    R,
    (d) =>
      void (jobIn(d, "site").if =
        "!contains(needs.build.outputs.version, '-')"),
  ],
  [
    "the site build removed from the site job",
    true,
    R,
    (d) =>
      void (jobIn(d, "site").steps = steps(jobIn(d, "site")).filter(
        (s) => !runs("site:build")(s),
      )),
  ],
  [
    "the site build continues on error",
    true,
    R,
    onStep("site", runs("site:build"), "continue-on-error", true),
  ],
  [
    "the site built in the build job, beside the tarball",
    true,
    R,
    addStep("build", { run: "pnpm site:build" }),
  ],
  [
    "the upload without retention-days",
    true,
    R,
    (d) => void delete uploadWith(d)["retention-days"],
  ],
  [
    "the upload kept one day",
    true,
    R,
    (d) => void (uploadWith(d)["retention-days"] = 1),
  ],
  [
    "the upload of site/dist",
    true,
    R,
    (d) => void (uploadWith(d).path = "site/dist"),
  ],
  [
    "the upload with hidden files",
    true,
    R,
    (d) => void (uploadWith(d)["include-hidden-files"] = true),
  ],
  [
    "the deploy job without needs: site",
    true,
    R,
    (d) => void (jobIn(d, "deploy").needs = ["finish"]),
  ],
  [
    "the deploy job in another environment",
    true,
    R,
    (d) => void (jobIn(d, "deploy").environment = "production"),
  ],
  [
    "the deploy job self-hosted",
    true,
    R,
    (d) => void (jobIn(d, "deploy")["runs-on"] = "self-hosted"),
  ],
  [
    "an if on the deploy job",
    true,
    R,
    (d) => void (jobIn(d, "deploy").if = "${{ always() }}"),
  ],
  [
    "a continue-on-error on the deploy job",
    true,
    R,
    (d) => void (jobIn(d, "deploy")["continue-on-error"] = true),
  ],
  [
    "contents: write on the deploy job",
    true,
    R,
    (d) =>
      void (jobIn(d, "deploy").permissions = {
        ...m(jobIn(d, "deploy").permissions),
        contents: "write",
      }),
  ],
  [
    "a checkout in the deploy job",
    true,
    R,
    addStep("deploy", {
      uses: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    }),
  ],
  [
    "a run step before the deploy step",
    true,
    R,
    (d) => {
      const j = jobIn(d, "deploy");
      j.steps = [{ run: "true" }, ...steps(j)];
    },
  ],
  [
    "an env on the deploy step",
    true,
    R,
    (d) => void (deployStep(d).env = { NODE_OPTIONS: "--require ./x.js" }),
  ],
  [
    "the deploy action by tag",
    true,
    R,
    (d) => void (deployStep(d).uses = "actions/deploy-pages@v5"),
  ],
  [
    "another action, pinned by SHA, as the deploy step",
    true,
    R,
    (d) =>
      void (deployStep(d).uses =
        "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1"),
  ],
];
const SUMMARY_STEP = (s: Map_): boolean => runs("release-version.ts")(s);
const REL09: Table = [
  [
    "the summary check removed",
    true,
    CI,
    (d) =>
      void (jobIn(d, "static").steps = steps(jobIn(d, "static")).filter(
        (s) => !SUMMARY_STEP(s),
      )),
  ],
  [
    "the summary check with an if",
    true,
    CI,
    onStep("static", SUMMARY_STEP, "if", "github.event_name == 'push'"),
  ],
  [
    "the summary check over another range",
    true,
    CI,
    onStep("static", SUMMARY_STEP, "env", {
      GATE_BASE: "${{ github.event.before }}",
    }),
  ],
];
const tableRows = (id: string, table: Table): Row<Files>[] =>
  table.map(([row, found, file, f]) => ({
    id,
    row,
    found,
    plant: bend(file, f), // the manifest is JSON, which the YAML reader reads
  }));
const W = WINDOWS;
const readersStep = (d: Map_): Map_ => steps(jobIn(d, "readers"))[0] ?? {};
const nvdaIn = (d: Map_): Map_ => jobIn(d, "nvda");
const matrixOf = (d: Map_): Map_ => m(m(nvdaIn(d).strategy).matrix);
const REL13: Table = [
  [
    "the publish job without needs: readers",
    true,
    R,
    (d) => void (jobIn(d, "publish").needs = ["build"]),
  ],
  ["no readers job", true, R, (d) => void delete m(d.jobs).readers],
  [
    "an if on the readers job",
    true,
    R,
    (d) => void (jobIn(d, "readers").if = "${{ always() }}"),
  ],
  [
    "continue-on-error on the readers job",
    true,
    R,
    (d) => void (jobIn(d, "readers")["continue-on-error"] = true),
  ],
  [
    "an if on the publish job",
    true,
    R,
    (d) => void (jobIn(d, "publish").if = "${{ always() }}"),
  ],
  [
    "continue-on-error on the publish job",
    true,
    R,
    (d) => void (jobIn(d, "publish")["continue-on-error"] = true),
  ],
  [
    "continue-on-error on the readers step",
    true,
    R,
    (d) => void (readersStep(d)["continue-on-error"] = true),
  ],
  [
    "an if on the readers step",
    true,
    R,
    (d) => void (readersStep(d).if = "false"),
  ],
  [
    "the readers step's SHA from github.ref",
    true,
    R,
    envOf("readers", () => true, "SHA", "${{ github.ref }}"),
  ],
  [
    "the readers step without the push filter",
    true,
    R,
    edit("readers", "&event=push", ""),
  ],
  [
    "the readers step without the commit filter",
    true,
    R,
    edit("readers", "head_sha=$SHA", "head_sha=0000"),
  ],
  [
    "the readers step on another workflow's runs",
    true,
    R,
    edit("readers", "workflows/windows.yml/runs", "workflows/ci.yml/runs"),
  ],
  [
    "the readers step without the branch filter",
    true,
    R,
    edit("readers", "&branch=main", ""),
  ],
  [
    "the readers step without the jobs query",
    true,
    R,
    edit("readers", "actions/runs/$id/jobs", "actions/runs/$id"),
  ],
  [
    "the readers step without Chrome",
    true,
    R,
    edit("readers", /for browser in [a-z ]+; do/, "for browser in msedge; do"),
  ],
  [
    "the readers step without Edge",
    true,
    R,
    edit("readers", /for browser in [a-z ]+; do/, "for browser in chrome; do"),
  ],
  [
    "the readers step with Firefox added",
    false,
    R,
    edit(
      "readers",
      /for browser in [a-z ]+; do/,
      "for browser in firefox chrome msedge; do",
    ),
  ],
  [
    "a paths filter on the Windows push",
    true,
    W,
    (d) => void (m(m(d.on).push).paths = ["src/**"]),
  ],
  [
    "the Windows push on another branch",
    true,
    W,
    (d) => void (m(m(d.on).push).branches = ["release"]),
  ],
  [
    "the nvda job only on a dispatch",
    true,
    W,
    (d) => void (nvdaIn(d).if = "github.event_name == 'workflow_dispatch'"),
  ],
  [
    "the nvda job's if in ${{ }}",
    false,
    W,
    (d) => void (nvdaIn(d).if = "${{ inputs.jobs != 'contrast' }}"),
  ],
  [
    "Chrome left out of the push run's browsers",
    true,
    W,
    (d) =>
      void (matrixOf(d).browser = String(matrixOf(d).browser).replace(
        /\["chrome", "msedge"\]'\) \}\}$/,
        `["msedge"]') }}`,
      )),
  ],
  [
    "Edge left out of the push run's browsers",
    true,
    W,
    (d) =>
      void (matrixOf(d).browser = String(matrixOf(d).browser).replace(
        /\["chrome", "msedge"\]'\) \}\}$/,
        `["chrome"]') }}`,
      )),
  ],
  [
    "Firefox added to the push run's browsers",
    false,
    W,
    (d) =>
      void (matrixOf(d).browser =
        `\${{ fromJSON('["firefox", "chrome", "msedge"]') || fromJSON('["firefox", "chrome", "msedge"]') }}`),
  ],
  [
    "continue-on-error on the nvda job",
    true,
    W,
    (d) => void (nvdaIn(d)["continue-on-error"] = true),
  ],
  [
    "continue-on-error on the task-script step",
    true,
    W,
    onStep("nvda", runs("playwright test"), "continue-on-error", true),
  ],
  [
    "an if on the task-script step",
    true,
    W,
    onStep("nvda", runs("playwright test"), "if", "always()"),
  ],
  [
    "a shell on the task-script step",
    true,
    W,
    onStep("nvda", runs("playwright test"), "shell", "cmd"),
  ],
];
const NODE_ROWS: Row<Files>[] = [
  {
    id: "REL-05",
    row: ".node-version 20.11.0",
    found: true,
    plant: (f) => new Map([...f, [NODE, "20.11.0\n"]]),
  },
  ...[
    ["22.13.9", true],
    ["22.14.0", false],
    ["22.15.0", false],
  ].map(([version, found]) => ({
    id: "REL-05",
    row: `.node-version ${version}`,
    found: found as boolean,
    plant: (f: Files) => new Map([...f, [NODE, `${version}\n`]]),
  })),
];
export const ROWS: Row<Files>[] = [
  ...tableRows("REL-01", REL01),
  ...tableRows("REL-03", REL03),
  ...tableRows("REL-05", REL05),
  ...NODE_ROWS,
  ...tableRows("REL-06", REL06),
  ...tableRows("REL-07", REL07),
  ...tableRows("REL-12", REL12),
  ...tableRows("REL-13", REL13),
  ...tableRows("REL-09", REL09),
];

/** The rules no row with `found` makes fire: a rule without a canary is unproven. */
function unproven(files: Files, rows: Row<Files>[]): string[] {
  const fired = new Set(
    rows
      .filter((r) => r.found)
      .flatMap((r) => analyse(r.plant(files)).findings.map((f) => f.message)),
  );
  return RULES.filter(([, , what]) => !fired.has(what)).map(
    ([id, , what]) => `${id} rule "${what}": no canary row finds it`,
  );
}

export const check = (root: string, rows: Row<Files>[] = ROWS): Result =>
  scanRepo(
    root,
    isRead,
    (files) => {
      const a = analyse(files);
      return { ...a, summary: `${a.read} file(s) read, ${RULES.length} rules` };
    },
    rows,
    (files) => unproven(files, rows),
  );

await scriptMain("check-release", import.meta.url, check);
