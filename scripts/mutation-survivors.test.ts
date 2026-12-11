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
// partial.json; a shard with neither left no report. `full` and `partial` alone are one shard's. `open` is the
// number `gh issue list` answers. Returns the exit code, the output and each gh call's arguments.
interface Shard {
  full?: Entry[];
  partial?: Entry[];
}
let n = 0;
const runStep = (
  o: Shard & { shards?: Record<string, Shard>; open?: number },
) => {
  assert.ok(script, "the survivors job has no step titled Mutation survivors");
  const dir = join(TMP, String(n++));
  const shards = o.shards ?? { only: { full: o.full, partial: o.partial } };
  mkdirSync(join(dir, "bin"), { recursive: true });
  for (const [name, shard] of Object.entries(shards)) {
    const at = join(dir, "reports/shards", name);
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
      SHARDS: JSON.stringify(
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
        `Partial run ${RUN_URL} (G8): not every shard finished (only: stopped before it finished). The reports it ` +
          "has ran the tests of 3 mutants; mutants it did not reach are untested. Survived or uncovered so far:\n\n",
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

  // An unfinished run is always visible on the issue: the next full run closes it as usual
  const NONE =
    /^Partial run \S+ \(G8\): not every shard finished \(only: stopped before it finished\)\. The reports it has ran the tests of 1 mutants; none of them survived, and mutants it did not reach are untested\.$/;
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
        a: { full: [S("src/lib/a.ts")], partial: [] },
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
    assert.doesNotMatch(body, /Partial/);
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
        `Partial run ${RUN_URL} (G8): not every shard finished (b: stopped before it finished). The reports it has ` +
          "ran the tests of 4 mutants; mutants it did not reach are untested.",
      ),
      body,
    );
    assert.match(body, line("src/lib/a.ts", 1));
    assert.match(body, line("src/lib/b.ts", 2));
  });

  test("shards that left no report are named; the one report there is still filed", () => {
    const r = runStep({
      shards: { a: {}, b: { full: [S("src/lib/b.ts")] }, c: {} },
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

  // Stryker's own resolution of `mutate`: the patterns in order, a `!` pattern removing what it matches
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

  test("the shards cover the library's mutate set file by file, each file in exactly one shard, no line ranges", async () => {
    const { default: stryker } = (await import(
      pathToFileURL(join(ROOT, "stryker.config.mjs")).href
    )) as { default: { mutate: string[] } };
    const base = expand(stryker.mutate);
    const list = listed();
    assert.ok(base.size > 30, String(base.size));
    assert.ok(list.length >= 2, JSON.stringify(list));
    const seen = new Map<string, string>();
    for (const { name, mutate } of list) {
      const patterns = mutate.split(",");
      assert.ok(
        patterns.every((p) => !/:\d+(:\d+)?-\d+(:\d+)?$/.test(p)),
        mutate,
      );
      for (const f of expand(patterns)) {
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
    assert.equal(rest.length, 1, JSON.stringify(list));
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

  test("each shard's patterns reach Stryker through env, and its reports are uploaded under out/<name>/", () => {
    for (const s of steps)
      assert.doesNotMatch(s.run ?? "", /\$\{\{/, "an expression inside run");
    const stryker = steps.find(
      (s) => s.run?.startsWith("timeout ") && s.run.includes(".bin/stryker"),
    );
    assert.equal(stryker?.env?.MUTATE, "${{ matrix.mutate }}");
    assert.match(stryker?.run ?? "", / --mutate "\$\{MUTATE\}"(\s|$)/);
    assert.match(
      stryker?.run ?? "",
      / --incrementalFile reports\/mutation\/partial\.json(\s|$)/,
    );
    const collect = steps.find((s) => s.run?.includes("out/"));
    assert.equal(collect?.if, "${{ !cancelled() }}");
    assert.equal(collect?.env?.SHARD, "${{ matrix.name }}");
    assert.match(collect?.run ?? "", /mv reports\/mutation "out\/\$\{SHARD\}"/);
    const upload = steps.find((s) =>
      s.uses?.startsWith("actions/upload-artifact@"),
    );
    assert.equal(upload?.if, "${{ !cancelled() }}");
    assert.deepEqual(
      [upload?.with?.name, upload?.with?.path],
      ["mutation-report-${{ matrix.name }}", "out/"],
    );
  });

  test("the survivors job downloads every shard's artifact into reports/shards/<name>/", () => {
    const download = survivors?.steps.find((s) =>
      s.uses?.startsWith("actions/download-artifact@"),
    );
    // merge-multiple: download-artifact flattens a pattern that matches one artifact; the shard's own directory
    // inside the artifact keeps the layout the same for one shard or many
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
