// GATE-06 of spec/gate.md: the survivors job of the mutation run, run as Actions runs it (`bash -e`, the step's own
// script from mutation.yml) on small reports, with a stand-in `gh` that records each call. The run is split into
// shards; each leaves its reports in reports/shards/<name>/. A shard stopped before it finished leaves only Stryker's
// partial incremental report (partial.json, mutation.json's schema); a finished one leaves both files.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, matchesGlob } from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { parse } from "yaml";
import { HERE } from "./gate-step.ts";

interface Step {
  run?: string;
  uses?: string;
  if?: string;
  env?: Record<string, string>;
  with?: Record<string, string | boolean>;
}
interface Job {
  if?: string;
  needs?: string | string[];
  permissions?: object;
  outputs?: Record<string, string>;
  strategy?: { "fail-fast"?: boolean; matrix?: { include?: string } };
  "timeout-minutes"?: number;
  steps: Step[];
}
const wf = parse(
  readFileSync(join(HERE, "..", ".github/workflows/mutation.yml"), "utf8"),
) as { jobs: Record<string, Job> };
const script = wf.jobs.survivors?.steps.find((s) =>
  s.run?.includes('title="Mutation survivors"'),
)?.run;
const strykerConfig = (
  (await import(
    pathToFileURL(join(HERE, "..", "stryker.config.mjs")).href
  )) as {
    default: { mutate: string[]; jsonReporter: { fileName: string } };
  }
).default;
const TMP = mkdtempSync(join(tmpdir(), "sdt-survivors-"));
after(() => rmSync(TMP, { recursive: true, force: true }));
const RUN_URL = "https://github.com/o/r/actions/runs/1";

type Entry = [file: string, status: string];
const report = (entries: Entry[]): string => {
  const files: Record<string, { mutants: object[] }> = {};
  entries.forEach(([file, status], i) =>
    (files[file] ??= { mutants: [] }).mutants.push({
      id: String(i),
      mutatorName: "ConditionalExpression",
      location: { start: { line: i + 1, column: 1 } },
      status,
    }),
  );
  return JSON.stringify({ schemaVersion: "2", files });
};

// Runs the step in a fresh directory. Each shard's `full` becomes reports/shards/<name>/mutation.json and `partial`
// partial.json; a shard with neither uploaded nothing, so it has no directory (`dir` makes an empty one). `full` and
// `partial` alone are one shard's. `open` is the number `gh issue list` answers. Returns the exit code, the output
// and each gh call's arguments.
interface Shard {
  full?: Entry[];
  partial?: Entry[];
  dir?: boolean;
}
let n = 0;
const runStep = (
  o: Shard & { shards?: Record<string, Shard>; open?: number; list?: string },
) => {
  assert.ok(script, "the survivors job has no step titled Mutation survivors");
  const dir = join(TMP, String(n++));
  const shards = o.shards ?? { only: { full: o.full, partial: o.partial } };
  mkdirSync(join(dir, "bin"), { recursive: true });
  for (const [name, shard] of Object.entries(shards)) {
    const at = join(dir, "reports/shards", name);
    if (shard.full || shard.partial || shard.dir)
      mkdirSync(at, { recursive: true });
    if (shard.full)
      writeFileSync(join(at, "mutation.json"), report(shard.full));
    if (shard.partial)
      writeFileSync(join(at, "partial.json"), report(shard.partial));
  }
  const log = join(dir, "gh.log");
  writeFileSync(log, "");
  writeFileSync(
    join(dir, "bin/gh"),
    [
      "#!/bin/bash",
      `{ printf '%s\\037' "$@"; printf '\\036'; } >> '${log}'`,
      `if [ "$1 $2" = "issue list" ]; then echo '${o.open ?? ""}'; fi`,
      `if [ "$1 $2" = "issue create" ]; then echo 'https://github.com/o/r/issues/42'; fi`,
      "",
    ].join("\n"),
  );
  chmodSync(join(dir, "bin/gh"), 0o755);
  writeFileSync(join(dir, "step.sh"), script);
  const r = spawnSync("bash", ["-e", "step.sh"], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(dir, "bin")}:${process.env.PATH ?? ""}`,
      GH_TOKEN: "t",
      GH_REPO: "o/r",
      RUN_URL,
      SHARDS:
        o.list ??
        JSON.stringify(
          Object.keys(shards).map((name) => ({ name, mutate: "-" })),
        ),
    },
  });
  assert.ok(!r.error, `bash could not run: ${String(r.error)}`);
  const calls = readFileSync(log, "utf8")
    .split("\x1e")
    .filter(Boolean)
    .map((c) => c.split("\x1f").slice(0, -1));
  return { code: r.status, out: r.stdout + r.stderr, calls };
};
const verb = (c: string[]): string => c.slice(0, 2).join(" ");
const writes = (calls: string[][]): string[][] =>
  calls.filter((c) => verb(c) !== "issue list");
const bodyOf = (c: string[]): string => c[c.indexOf("--body") + 1] ?? "";

const MIXED: Entry[] = [
  ["src/lib/a.ts", "Survived"],
  ["src/lib/a.ts", "NoCoverage"],
  ["src/lib/b.svelte", "Killed"],
];

// @spec("GATE-06")
test.describe("GATE-06: the survivors job files a full run's survivors in the issue body and closes it when none is left", () => {
  test("a full report: the body lists the survived and the uncovered mutant, not the killed one", () => {
    const r = runStep({ full: MIXED, open: 7 });
    assert.equal(r.code, 0, r.out);
    const [edit, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(edit?.slice(0, 3), ["issue", "edit", "7"]);
    const body = bodyOf(edit ?? []);
    assert.match(
      body,
      /^- `src\/lib\/a\.ts:1` ConditionalExpression \(Survived\)$/m,
    );
    assert.match(
      body,
      /^- `src\/lib\/a\.ts:2` ConditionalExpression \(NoCoverage\)$/m,
    );
    assert.doesNotMatch(body, /b\.svelte|Partial/);
  });

  test("a full report with no survivor closes the open issue", () => {
    const r = runStep({ full: [["src/lib/a.ts", "Killed"]], open: 7 });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(
      writes(r.calls).map((c) => c.slice(0, 3)),
      [["issue", "close", "7"]],
    );
  });

  test("a full run also leaves the incremental file: the full report wins, so the issue closes and nothing is commented", () => {
    const r = runStep({
      full: [["src/lib/a.ts", "Killed"]],
      partial: [["src/lib/a.ts", "Survived"]],
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(
      writes(r.calls).map((c) => c.slice(0, 3)),
      [["issue", "close", "7"]],
    );
  });

  test("a full run also leaves the incremental file: the full report's survivors replace the body, nothing is commented", () => {
    const r = runStep({
      full: [["src/lib/a.ts", "Survived"]],
      partial: [["src/lib/a.ts", "Killed"]],
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const calls = writes(r.calls);
    assert.deepEqual(
      calls.map((c) => c.slice(0, 3)),
      [["issue", "edit", "7"]],
    );
    assert.match(bodyOf(calls[0] ?? []), /\(Survived\)$/m);
  });

  test("an entry outside src/lib reaches the issue only as the placeholder line", () => {
    const r = runStep({ full: [["../evil.ts", "Survived"]], open: 7 });
    assert.equal(r.code, 0, r.out);
    const body = bodyOf(writes(r.calls)[0] ?? []);
    assert.match(
      body,
      /^- an entry in an unexpected form: see the report artifact$/m,
    );
    assert.doesNotMatch(body, /evil/);
  });
});

// @spec("GATE-06")
test.describe("GATE-06: a run stopped before it finished comments the survivors found so far and how many mutants it ran", () => {
  // Stryker's partial report also holds the early results (NoCoverage, Ignored) of the whole library, given before
  // any test runs: only the mutants whose tests ran count
  test("a partial report: one comment on the open issue, the body untouched, the issue not closed", () => {
    const r = runStep({
      partial: [
        ...MIXED,
        ["src/lib/c.ts", "Ignored"],
        ["src/lib/c.ts", "Timeout"],
        ["src/lib/c.ts", "NoCoverage"],
      ],
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const [comment, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(comment?.slice(0, 3), ["issue", "comment", "7"]);
    const body = bodyOf(comment ?? []);
    assert.ok(
      body.startsWith(
        `Partial run ${RUN_URL} (G8): not every shard finished (only: stopped before it finished). Mutants whose ` +
          "tests ran in the reports it has: 3; mutants it did not reach are untested. Survived or uncovered so far:" +
          "\n\n",
      ),
      body,
    );
    assert.match(
      body,
      /^- `src\/lib\/a\.ts:1` ConditionalExpression \(Survived\)$/m,
    );
    assert.match(
      body,
      /^- `src\/lib\/a\.ts:2` ConditionalExpression \(NoCoverage\)$/m,
    );
    assert.match(
      body,
      /^- `src\/lib\/c\.ts:6` ConditionalExpression \(NoCoverage\)$/m,
    );
    assert.doesNotMatch(body, /b\.svelte|Ignored|Timeout/);
  });

  test("a partial report with no open issue opens one with the partial list", () => {
    const r = runStep({ partial: MIXED });
    assert.equal(r.code, 0, r.out);
    const [create, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(create?.slice(0, 2), ["issue", "create"]);
    const body = bodyOf(create ?? []);
    assert.match(
      body,
      /^Partial run .*untested\. Survived or uncovered so far:$/m,
    );
    assert.match(body, /\(Survived\)$/m);
  });

  // A run whose shards job ran is always visible on the issue: the next full run closes it as usual
  const NONE =
    /^Partial run \S+ \(G8\): not every shard finished \(only: stopped before it finished\)\. Mutants whose tests ran in the reports it has: 1; none of them survived, and mutants it did not reach are untested\.$/;
  test("a partial report with no survivor comments so and leaves the issue open", () => {
    const r = runStep({ partial: [["src/lib/a.ts", "Killed"]], open: 7 });
    assert.equal(r.code, 0, r.out);
    const [comment, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(comment?.slice(0, 3), ["issue", "comment", "7"]);
    assert.match(bodyOf(comment ?? []), NONE);
  });

  test("a partial report with no survivor and no open issue still opens the issue", () => {
    const r = runStep({ partial: [["src/lib/a.ts", "Killed"]] });
    assert.equal(r.code, 0, r.out);
    const [create, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(create?.slice(0, 2), ["issue", "create"]);
    assert.match(bodyOf(create ?? []), NONE);
  });

  test("thousands of survivors: the text stays within GitHub's limit, in both modes", () => {
    const many: Entry[] = Array.from({ length: 3000 }, () => [
      "src/lib/a.ts",
      "Survived",
    ]);
    for (const r of [
      runStep({ partial: many, open: 7 }),
      runStep({ full: many, open: 7 }),
    ]) {
      assert.equal(r.code, 0, r.out);
      const body = bodyOf(writes(r.calls)[0] ?? []);
      assert.ok(
        body.length > 50000 && body.length <= 60000,
        String(body.length),
      );
    }
  });

  test("no report at all: the step fails, names the shards' directory and writes nothing", () => {
    const r = runStep({ shards: { a: {}, b: {} }, open: 7 });
    assert.notEqual(r.code, 0);
    assert.match(r.out, /reports\/shards\//);
    assert.deepEqual(writes(r.calls), []);
  });

  test("the shards job failed, so its list is empty: the step fails with an error line and writes nothing", () => {
    const r = runStep({ list: "", open: 7 });
    assert.notEqual(r.code, 0);
    assert.match(r.out, /^::error::/m);
    assert.deepEqual(writes(r.calls), []);
  });
});

const S = (file: string, status = "Survived"): Entry => [file, status];
const line = (file: string, at: number, status = "Survived"): RegExp =>
  new RegExp(
    `^- \`${file.replaceAll(".", "\\.")}:${at}\` ConditionalExpression \\(${status}\\)$`,
    "m",
  );

// @spec("GATE-06")
test.describe("GATE-06: the run is split into shards; the survivors job merges their reports and names each shard that did not finish", () => {
  test("every shard finished: one body lists the survivors of all shards", () => {
    const r = runStep({
      shards: {
        // a's partial.json beside its mutation.json is not read: a finished shard
        a: { full: [S("src/lib/a.ts")], partial: [S("src/lib/z.ts")] },
        b: { full: [S("src/lib/b.ts", "Killed"), S("src/lib/b.ts")] },
      },
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const [edit, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(edit?.slice(0, 3), ["issue", "edit", "7"]);
    const body = bodyOf(edit ?? []);
    assert.match(body, line("src/lib/a.ts", 1));
    assert.match(body, line("src/lib/b.ts", 2));
    assert.doesNotMatch(body, /Partial|z\.ts/);
  });

  test("two reports naming the same file: the mutants of both are listed", () => {
    const r = runStep({
      shards: {
        a: { full: [S("src/lib/a.ts")] },
        b: {
          full: [S("src/lib/b.ts", "Killed"), S("src/lib/a.ts", "NoCoverage")],
        },
      },
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const body = bodyOf(writes(r.calls)[0] ?? []);
    assert.match(body, line("src/lib/a.ts", 1));
    assert.match(body, line("src/lib/a.ts", 2, "NoCoverage"));
  });

  test("one shard stopped before it finished: a comment names it and lists the survivors of every report", () => {
    const r = runStep({
      shards: {
        a: { full: [S("src/lib/a.ts"), S("src/lib/a.ts", "Killed")] },
        b: { partial: [S("src/lib/b.ts", "Killed"), S("src/lib/b.ts")] },
      },
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const [comment, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(comment?.slice(0, 3), ["issue", "comment", "7"]);
    const body = bodyOf(comment ?? []);
    assert.ok(
      body.startsWith(
        `Partial run ${RUN_URL} (G8): not every shard finished (b: stopped before it finished). Mutants whose tests ` +
          "ran in the reports it has: 4; mutants it did not reach are untested.",
      ),
      body,
    );
    assert.match(body, line("src/lib/a.ts", 1));
    assert.match(body, line("src/lib/b.ts", 2));
  });

  // A shard that uploaded nothing has no directory; one with an empty directory counts the same
  test("shards that left no report are named; the one report there is still filed", () => {
    const r = runStep({
      shards: { a: {}, b: { full: [S("src/lib/b.ts")] }, c: { dir: true } },
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const [comment, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(comment?.slice(0, 3), ["issue", "comment", "7"]);
    const body = bodyOf(comment ?? []);
    assert.match(
      body,
      /^Partial run \S+ \(G8\): not every shard finished \(a: no report; c: no report\)\. /,
    );
    assert.match(body, line("src/lib/b.ts", 1));
  });

  test("one shard stopped, one left no report, one finished: the comment names both, in the list's order", () => {
    const r = runStep({
      shards: {
        a: { partial: [S("src/lib/a.ts")] },
        b: {},
        c: { full: [S("src/lib/c.ts"), S("src/lib/c.ts", "Killed")] },
      },
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const [comment, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(comment?.slice(0, 3), ["issue", "comment", "7"]);
    assert.equal(
      bodyOf(comment ?? []),
      `Partial run ${RUN_URL} (G8): not every shard finished (a: stopped before it finished; b: no report). ` +
        "Mutants whose tests ran in the reports it has: 3; mutants it did not reach are untested. Survived or " +
        "uncovered so far:\n\n- `src/lib/a.ts:1` ConditionalExpression (Survived)\n" +
        "- `src/lib/c.ts:1` ConditionalExpression (Survived)",
    );
  });

  // Stryker's own resolution of `mutate`, re-implemented (a stated limit: Node's globs stand in for Stryker's
  // project-reader): the patterns in order, a `!` pattern removing what it matches
  const ROOT = join(HERE, "..");
  const expand = (patterns: string[]): Set<string> => {
    const files = new Set<string>();
    for (const p of patterns)
      if (p.startsWith("!")) {
        for (const f of files) if (matchesGlob(f, p.slice(1))) files.delete(f);
      } else for (const f of globSync(p, { cwd: ROOT })) files.add(f);
    return files;
  };
  // The list as the shards job writes it: its step run as Actions runs it
  const listed = (): { name: string; mutate: string }[] => {
    const step = wf.jobs.shards?.steps[0];
    const out = join(TMP, "list-output");
    writeFileSync(out, "");
    const r = spawnSync("bash", ["-e", "-c", step?.run ?? "exit 1"], {
      encoding: "utf8",
      env: { ...process.env, ...step?.env, GITHUB_OUTPUT: out },
    });
    assert.equal(r.status, 0, r.stderr);
    const m = /^list=(.*)$/m.exec(readFileSync(out, "utf8"));
    return JSON.parse(m?.[1] ?? "[]") as { name: string; mutate: string }[];
  };

  test("the shards cover the library's mutate set file by file, each file in exactly one shard, no line ranges", () => {
    const stryker = strykerConfig;
    const base = expand(stryker.mutate);
    const list = listed();
    assert.ok(base.size > 30, String(base.size));
    assert.ok(list.length >= 2, JSON.stringify(list));
    // Names become directories and artifact names: unique, plain, and each entry is exactly {name, mutate}
    for (const e of list)
      assert.deepEqual(Object.keys(e).sort(), ["mutate", "name"]);
    const names = list.map((e) => e.name);
    assert.equal(new Set(names).size, names.length, names.join());
    assert.ok(
      names.every((x) => /^[a-z0-9-]+$/.test(x)),
      names.join(),
    );
    assert.ok(names.includes("rest"), names.join());
    const seen = new Map<string, string>();
    for (const { name, mutate } of list) {
      const patterns = mutate.split(",");
      assert.ok(
        patterns.every((p) => !/:\d+(:\d+)?-\d+(:\d+)?$/.test(p)),
        mutate,
      );
      const files = expand(patterns);
      // A stale literal would leave a shard empty (an empty report reads as finished) or move its file to rest
      assert.ok(files.size > 0, `${name} names no file`);
      if (name !== "rest")
        for (const p of patterns)
          assert.ok(base.has(p), `${name}: ${p} is no library file`);
      for (const f of files) {
        assert.ok(base.has(f), `${name}: ${f} is outside the mutate set`);
        assert.equal(
          seen.get(f),
          undefined,
          `${f} in ${seen.get(f)} and ${name}`,
        );
        seen.set(f, name);
      }
    }
    assert.deepEqual(
      [...base].filter((f) => !seen.has(f)),
      [],
    );
    // A new library file lands in the shard that repeats the base globs and excludes the other shards' files
    const rest = list.filter(({ mutate }) =>
      stryker.mutate.every((p) => mutate.split(",").includes(p)),
    );
    assert.deepEqual(
      rest.map((e) => e.name),
      ["rest"],
    );
  });

  const { shards, mutation, survivors } = wf.jobs;
  const steps = mutation?.steps ?? [];
  test("one list, from a shards job with no permissions and no checkout, feeds the matrix and the survivors job", () => {
    assert.deepEqual(shards?.permissions, {});
    assert.ok(
      shards?.steps.every((s) => !s.uses),
      "the shards job checks out nothing",
    );
    assert.match(
      shards?.outputs?.list ?? "",
      /^\$\{\{ steps\.\w+\.outputs\.list \}\}$/,
    );
    assert.equal(mutation?.needs, "shards");
    assert.equal(mutation?.strategy?.["fail-fast"], false);
    assert.equal(
      mutation?.strategy?.matrix?.include,
      "${{ fromJSON(needs.shards.outputs.list) }}",
    );
    assert.deepEqual(survivors?.needs, ["shards", "mutation"]);
    assert.equal(survivors?.if, "${{ !cancelled() }}");
    const filing = survivors?.steps.find((s) => s.run === script);
    assert.equal(filing?.env?.SHARDS, "${{ needs.shards.outputs.list }}");
  });

  const strykerStep = steps.find(
    (s) => s.run?.startsWith("timeout ") && s.run.includes(".bin/stryker"),
  );
  test("each shard's patterns reach Stryker through env, never an expression inside run", () => {
    for (const s of steps)
      assert.doesNotMatch(s.run ?? "", /\$\{\{/, "an expression inside run");
    assert.equal(strykerStep?.env?.MUTATE, "${{ matrix.mutate }}");
    assert.match(strykerStep?.run ?? "", / --mutate "\$\{MUTATE\}"(\s|$)/);
  });

  test("each shard's reports are moved to out/<name>/ and uploaded under its name", () => {
    const stryker = strykerStep;
    const collect = steps.find((s) => s.run?.includes("out/"));
    assert.equal(collect?.if, "${{ !cancelled() }}");
    assert.equal(collect?.env?.SHARD, "${{ matrix.name }}");
    // Stryker's reports, both in the directory the step moves: the JSON report's file from the config, the partial
    // one from --incrementalFile
    // and the names the survivors script reads in each shard's directory: the finished report first, then the partial
    const moved = /mv (\S+) "out\/\$\{SHARD\}"/.exec(collect?.run ?? "")?.[1];
    const incremental =
      / --incrementalFile (\S+)/.exec(stryker?.run ?? "")?.[1] ?? "";
    const [full, partial] = [
      ...(script ?? "").matchAll(/if \[ -f "\$\{dir\}\/([\w.-]+)" \]/g),
    ].map((m) => m[1]);
    assert.ok(full && partial, "the script reads no report names");
    assert.equal(incremental, `${moved}/${partial}`);
    assert.equal(strykerConfig.jsonReporter.fileName, `${moved}/${full}`);
    const upload = steps.find((s) =>
      s.uses?.startsWith("actions/upload-artifact@"),
    );
    assert.equal(upload?.if, "${{ !cancelled() }}");
    // overwrite: a re-run of a failed shard uploads under the same name
    assert.deepEqual(
      [upload?.with?.name, upload?.with?.path, upload?.with?.overwrite],
      ["mutation-report-${{ matrix.name }}", "out/", true],
    );
  });

  test("the survivors job downloads every shard's artifact into reports/shards/<name>/", () => {
    const download = survivors?.steps.find((s) =>
      s.uses?.startsWith("actions/download-artifact@"),
    );
    // merge-multiple: download-artifact flattens a pattern that matches one artifact; the shard's own directory
    // inside the artifact keeps the layout the same for one shard or many. That the actions lay the files out so is a
    // documented assumption (upload-artifact's root at out/, merge-multiple), which the first real run proves
    assert.deepEqual(download?.with, {
      pattern: "mutation-report-*",
      "merge-multiple": true,
      path: "reports/shards/",
    });
  });

  test("timeout stops Stryker before the job's limit, with --foreground", () => {
    const stryker = steps.find(
      (s) => s.run?.startsWith("timeout ") && s.run.includes(".bin/stryker"),
    )?.run;
    assert.ok(stryker, "no Stryker step under timeout");
    const t = stryker.trim().split(/\s+/);
    const bin = t.indexOf("node_modules/.bin/stryker");
    const opts = t.slice(1, bin);
    // --foreground: without it, timeout signals Stryker and then its process group, so Stryker sees a second
    // SIGTERM while saving and force-exits with no report (measured, #851)
    assert.ok(opts.includes("--foreground"), stryker);
    assert.ok(opts.includes("--signal=TERM"), stryker);
    const kill = opts
      .map((o) => /^--kill-after=(\d+)m$/.exec(o)?.[1])
      .find(Boolean);
    const limit = /^(\d+)m$/.exec(opts.at(-1) ?? "")?.[1];
    assert.ok(kill && limit, stryker);
    assert.ok(
      Number(kill) + Number(limit) < (mutation?.["timeout-minutes"] ?? 0),
      "the step's limit leaves the job time to upload",
    );
    const args = t.slice(bin + 1);
    assert.equal(args[0], "run");
    assert.ok(args.includes("--incremental"), stryker);
  });
});
