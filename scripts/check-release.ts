// check-release: the static checks of REL-01, REL-03, REL-05, REL-07 and REL-09's pull-request check of
// spec/release.md over the release path: ci.yml's `release` caller and the `static` job's summary check, tag.yml and
// release.yml, every other workflow and action, the package manifest's scripts and `.node-version` (all but the other
// workflows and actions needed), read with check-supply's YAML reader. The rules read YAML keys; of the shell in
// `run:` blocks they read only the order of a few command words, without comments (from a `#` that starts a word), so
// rewording a line passes. Two places are read whole: the publish step, compared to its reviewed text because it alone
// holds the OIDC token, and every other line of a run or a manifest script, where a package manager named together
// with a registry command is a finding (a mention is enough, a comment included). Every rule needs a canary row that
// makes it fire, and every row its stated result, planted in a copy of the real files; otherwise the scan could not
// check.
// Stated limits: what the shell around the command words does (the guards, the draft flag, the tag's commit) is the
// review's, as spec/release.md says per statement; a registry change by other means than a package manager (`curl` to
// the registry, a third-party publish action) and the manifests of other packages are not read.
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
      // a quote or backslash before the `#` may make it part of a string: the line is kept whole (fail closed)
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

/** One `run:` block or manifest script: its file, whether it is the publish job's, and its lines as written. */
interface Run {
  file: string;
  publish: boolean;
  lines: string[];
}
interface View {
  ci: Map_;
  tag: Map_;
  release: Map_;
  node: string;
  runs: Run[];
  /** Each workflow's jobs: its file, `<file base> <job id>` and the job. */
  jobs: [string, string, Map_][];
}
/** The lines of a run, `\` continuations joined, comments kept (a mention in a comment counts). */
const lines = (text: string): string[] =>
  text.replace(/\\\r?\n/g, " ").split(/\r?\n/);

// The tag job's steps: the guards (`decide`), the version, the tag step (found by the `if` that waits for a version)
const tagJob = (v: View): Map_ => m(m(v.tag.jobs).tag);
const decide = (v: View): Map_ | undefined =>
  steps(tagJob(v)).find((s) => s.id === "decide");
const tagging = (v: View): Map_ | undefined =>
  steps(tagJob(v)).find(
    (s) => flat(s.if) === "steps.version.outputs.version != ''",
  );
const relJob = (v: View, id: string): Map_ => m(m(v.release.jobs)[id]);
const pack = (v: View): Map_ | undefined =>
  steps(relJob(v, "build")).find((s) => s.id === "pack");
const finishRun = (v: View): string =>
  steps(relJob(v, "finish"))
    .map((s) => run(s))
    .join(" ");

// REL-05: a package manager, and a subcommand of one that changes the registry (yarn's under `yarn npm`)
const PM = /\b(?:pnpm|pn|pnpx|pnx|npm|npx|yarn|yarnpkg|corepack|bun)\b/;
const REGISTRY =
  /\b(?:publish|unpublish|dist-tags?|deprecate|undeprecate|owner|author|access|team|org|star|unstar|token|adduser|add-user|login|logout|hook|trust)\b/;
/** The publish step's whole run, comments aside: nothing else runs where the OIDC token can be had. */
const PUBLISH_RUN = [
  "set -euo pipefail",
  "npm_version=$(npm ls --global --json --depth 0 | jq -r .dependencies.npm.version)",
  `if ! [[ "$npm_version" =~ ^[0-9]+\\.[0-9]+\\.[0-9]+$ ]] || ! printf '%s\\n' 11.5.1 "$npm_version" | sort -V -C; then`,
  'echo "Trusted publishing needs version 11.5.1 or later, not $npm_version."',
  "exit 1",
  "fi",
  "flags=()",
  'if [[ "$VERSION" == *-* ]]; then',
  'id="${VERSION#*-}"',
  'flags+=(--tag "${id%%.*}")',
  "fi",
  'npm publish "./tarball/$TARBALL" "${flags[@]}"',
].join(" ");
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
        flat(version.if) === "steps.decide.outputs.go == 'true'"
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
    (v) =>
      /^(?:ubuntu-(?:latest|\d\d\.\d\d)(?:-arm)?|windows-(?:latest|\d{4})|macos-(?:latest|\d+))$/.test(
        String(relJob(v, "publish")["runs-on"]),
      ),
  ],
  [
    "REL-05",
    RELEASE,
    "the publish job runs no repository code: the actions download-artifact and setup-node, then one publish step as reviewed (its env and its text, which passes --tag for a prerelease), no container",
    (v) => {
      const s = steps(relJob(v, "publish"));
      return (
        !("container" in relJob(v, "publish")) &&
        s.filter((x) => !("uses" in x)).length === 1 &&
        s.every((x) =>
          "uses" in x
            ? /^actions\/(?:download-artifact|setup-node)@[0-9a-f]{40}$/.test(
                usesOf(x),
              )
            : run(x) === PUBLISH_RUN &&
              keys(x.env) === "TARBALL VERSION" &&
              m(x.env).VERSION === "${{ needs.build.outputs.version }}" &&
              m(x.env).TARBALL === "${{ needs.build.outputs.tarball }}",
        )
      );
    },
  ],
  [
    "REL-05",
    RELEASE,
    "the publish job and its steps always run",
    (v) =>
      !("if" in relJob(v, "publish")) &&
      steps(relJob(v, "publish")).every(plain),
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
  for (const f of [CI, TAG, RELEASE, NODE, MANIFEST])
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
      for (const s of steps(j))
        if (typeof s.run === "string")
          runs.push({
            file,
            publish: file === RELEASE && where === "release.yml publish",
            lines: lines(s.run),
          });
  }
  const view: View = {
    ci: docs.get(CI)!,
    tag: docs.get(TAG)!,
    release: docs.get(RELEASE)!,
    node: files.get(NODE)!,
    runs,
    jobs,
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
    "the tag step's SHA from an input",
    true,
    T,
    onStep("tag", runs("gh workflow run"), "env", { SHA: "${{ inputs.sha }}" }),
  ],
  [
    "the tag step's GH_REPO another repository",
    true,
    T,
    onStep("tag", runs("gh workflow run"), "env", { GH_REPO: "other/repo" }),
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
    onStep("publish", runs("npm publish"), "env", {
      VERSION: "${{ inputs.version }}",
      TARBALL: "${{ needs.build.outputs.tarball }}",
    }),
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
    "the tarball attached after publishing",
    true,
    R,
    edit("finish", /gh release upload .*\n/, ""),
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
// the manifest's row plants a publishing script (its Bend is unused)
const tableRows = (id: string, table: Table): Row<Files>[] =>
  table.map(([row, found, file, f]) => ({
    id,
    row,
    found,
    plant: bend(file, f), // the manifest is JSON, which the YAML reader reads
  }));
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
  ...tableRows("REL-07", REL07),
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
