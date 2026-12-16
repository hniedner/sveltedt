// check-package: the statements of spec/package.md part 1 (PKG) over the tarball `pnpm pack` makes of the built package.
//   node scripts/check-package.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
// Every check reads the packed manifest and files, never the repository's package.json: pnpm replaces `exports` from
// `publishConfig` only when it packs.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  childEnv,
  COLOUR,
  missedRows,
  result,
  scriptMain,
  tail,
} from "./gate-step.ts";
import type { Row } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { binaryOf, CANNOT, FINDING, PASS } from "./pinned.ts";

export interface Finding {
  id: string;
  message: string;
}
/** The tarball's files by their path inside the package ("package.json", "dist/index.js"). */
export type Contents = Map<string, Buffer>;
/** The repository's own LICENSE and NOTICE (PKG-04) and stylesheet (THEME-04) bytes, which the tarball's must equal. */
export interface Repo {
  license: Buffer;
  notice: Buffer;
  stylesheet: Buffer;
}
export type Canary = Row<Contents>;

const drop = (c: Contents, path: string): Contents => {
  const copy = new Map(c);
  copy.delete(path);
  return copy;
};
const put = (c: Contents, path: string, text: string): Contents =>
  new Map(c).set(path, Buffer.from(text));

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
/** The packed manifest, or undefined when it is missing or not a JSON object. */
export function manifest(c: Contents): Record<string, unknown> | undefined {
  try {
    const m: unknown = JSON.parse(c.get("package.json")?.toString() ?? "");
    return isObject(m) ? m : undefined;
  } catch {
    return undefined;
  }
}
/** PKG-01: the packed `exports`, each path's conditions in the order a resolver tries them. */
const EXPORTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ".": { types: "./dist/index.d.ts", svelte: "./dist/index.js" },
  "./connection": {
    types: "./dist/connection/index.d.ts",
    svelte: "./dist/connection/index.js",
  },
  "./local": {
    types: "./dist/local/index.d.ts",
    svelte: "./dist/local/index.js",
  },
  "./query": {
    types: "./dist/local/query.d.ts",
    default: "./dist/local/query.js",
  },
  "./styles.css": {
    style: "./dist/styles.css",
    default: "./dist/styles.css",
  },
};
// The one stylesheet PKG-03 allows: the table's target, so a wrong `./styles.css` export is PKG-01's finding alone
const STYLESHEET = (EXPORTS["./styles.css"]?.default ?? "").replace(
  /^\.\//,
  "",
);

const ROOT_FILES = ["package.json", "README.md", "LICENSE", "NOTICE"];

/** PKG-03: only the listed files, no test file, no second stylesheet. */
function shape(c: Contents): Finding[] {
  const found: Finding[] = [];
  for (const path of c.keys()) {
    const inDist = path.startsWith("dist/");
    let problem: string | undefined;
    if (ROOT_FILES.includes(path) || path === STYLESHEET) continue;
    if (inDist && /\.(?:test|spec)\./.test(path)) problem = "a test file";
    else if (inDist && path.endsWith(".css"))
      problem = "a second stylesheet (THEME-04)";
    else if (!inDist || !/\.(?:js|svelte|d\.ts)$/.test(path))
      problem = "not listed";
    if (problem) found.push({ id: "PKG-03", message: `${path}: ${problem}` });
  }
  return found;
}

/**
 * THEME-04: the tarball's stylesheet has the bytes of src/lib/styles.css, so every scan of the source holds for it: the
 * tarball half of THEME-01 and THEME-02, whose scans check-stylesheet.ts runs on the source.
 */
function sameSheet(c: Contents, repo: Repo): Finding[] {
  const got = c.get(STYLESHEET);
  const message = !got
    ? `${STYLESHEET} is not in the tarball`
    : got.equals(repo.stylesheet)
      ? ""
      : `${STYLESHEET} differs from src/lib/styles.css`;
  return message ? [{ id: "THEME-04", message }] : [];
}

// PKG-13 (PRD-S1) loads ESLint and its parsers. The release build (PACKAGE_KEEP_DIR) skips it: the tag commit's gate
// ran it on the same build, and the job whose tarball is published loads nothing beyond what makes the tarball
export const RELEASE_BUILD = Boolean(process.env.PACKAGE_KEEP_DIR);
const lint = RELEASE_BUILD ? undefined : await import("./package-lint.ts");
const noEval = (c: Contents): Finding[] =>
  lint ? lint.noEval(c, runnable(c)) : [];

const shown = (v: unknown): string =>
  v === undefined ? "absent" : JSON.stringify(v);

/** PKG-01: the packed `exports` equals EXPORTS: the same paths, in any order, each with the same conditions in order. */
function exported(c: Contents): Finding[] {
  const e = manifest(c)?.exports;
  if (!isObject(e))
    return [
      { id: "PKG-01", message: `exports is ${shown(e)}, not a set of paths` },
    ];
  return [...new Set([...Object.keys(EXPORTS), ...Object.keys(e)])]
    .filter((p) => JSON.stringify(e[p]) !== JSON.stringify(EXPORTS[p]))
    .map((p) => ({
      id: "PKG-01",
      message: `exports["${p}"] is ${shown(e[p])}, ${Object.hasOwn(EXPORTS, p) ? `not ${shown(EXPORTS[p])}` : "a path not in the table"}`,
    }));
}

/** The files a consumer's build runs, which PKG-07 reads: `.svelte` and `.js`, not the declarations. */
export const runnable = (c: Contents): string[] =>
  [...c.keys()].filter((p) => /\.(?:svelte|js)$/.test(p));
const RELATIVE_TS = /\b(?:from|import)\s*\(?\s*["'`](\.\.?\/[^"'`]*\.ts)["'`]/g;

/** PKG-07: no run file imports a relative module whose path ends in `.ts`. */
function imports(c: Contents): Finding[] {
  return runnable(c).flatMap((path) =>
    [...(c.get(path)?.toString() ?? "").matchAll(RELATIVE_TS)].map((m) => ({
      id: "PKG-07",
      message: `${path} imports ${m[1]}`,
    })),
  );
}

/** PKG-04: LICENSE and NOTICE are in the tarball with the repository's bytes; the manifest says MIT and LICENSE has a copyright line. */
function notices(c: Contents, repo: Repo): Finding[] {
  const found = (
    [
      ["LICENSE", repo.license],
      ["NOTICE", repo.notice],
    ] as const
  ).flatMap(([name, bytes]) => {
    const got = c.get(name);
    const message = !got
      ? `${name} is not in the tarball`
      : got.equals(bytes)
        ? ""
        : `${name} differs from the repository's`;
    return message ? [{ id: "PKG-04", message }] : [];
  });
  const license = manifest(c)?.license;
  if (license !== "MIT")
    found.push({
      id: "PKG-04",
      message: `package.json license is ${shown(license)}, not "MIT"`,
    });
  if (!/^Copyright \(c\) \d{4} \S/m.test(c.get("LICENSE")?.toString() ?? ""))
    found.push({ id: "PKG-04", message: "LICENSE holds no copyright line" });
  return found;
}

// A path (relative, absolute, home, Windows drive or UNC), a local protocol, or a tarball's file name without a protocol
const LINK =
  /^(?:link:|file:|workspace:|portal:|catalog:|git\+file:|[./\\]|~\/|[a-z]:[\\/])|^[^:]*\.(?:tgz|tar\.gz|tar)$/i;
/** The specifier itself: whitespace trimmed and an `npm:<name>@` alias unwrapped, as a package manager reads it. */
const specifier = (v: string): string =>
  v.trim().replace(/^npm:(?:@[^/@]+\/)?[^@]+@/i, "");

/** PKG-08: no dependency a consumer installs is a local or workspace link. devDependencies are never installed. */
function links(c: Contents): Finding[] {
  const m = manifest(c) ?? {};
  return ["dependencies", "optionalDependencies", "peerDependencies"].flatMap(
    (field): Finding[] => {
      const deps = m[field];
      if (deps === undefined) return [];
      if (
        !isObject(deps) ||
        !Object.values(deps).every((v) => typeof v === "string")
      )
        return [
          {
            id: "PKG-08",
            message: `${field} is not a mapping of names to strings`,
          },
        ];
      return Object.entries(deps as Record<string, string>)
        .filter(([, v]) => LINK.test(specifier(v)))
        .map(([name, v]) => ({
          id: "PKG-08",
          message: `${field}.${name} is ${v}, a local or workspace link`,
        }));
    },
  );
}

/** PKG-12: no `sideEffects` field, so a bundler keeps a bare import of the stylesheet and of every module. */
const sideEffects = (c: Contents): Finding[] => {
  const m = manifest(c) ?? {};
  return "sideEffects" in m
    ? [
        {
          id: "PKG-12",
          message: `"sideEffects": ${JSON.stringify(m.sideEffects)} is set`,
        },
      ]
    : [];
};

const REPOSITORY = "git+https://github.com/hniedner/sveltedt.git";
/** REL-08 of spec/release.md: the repository URL npm's provenance matches, and nothing that stops a publish. */
function publishable(c: Contents): Finding[] {
  const m = manifest(c) ?? {};
  const r = m.repository;
  return [
    ...(isObject(r) && r.url === REPOSITORY
      ? []
      : [
          `repository is ${JSON.stringify(r ?? null)}, not { url: "${REPOSITORY}" }`,
        ]),
    ...("private" in m
      ? [`"private": ${JSON.stringify(m.private)} is set`]
      : []),
  ].map((message) => ({ id: "REL-08", message }));
}

/** Every statement over one tarball's contents, in the spec's order. */
export function analyse(c: Contents, repo: Repo): Finding[] {
  return [
    ...exported(c),
    ...shape(c),
    ...sameSheet(c, repo),
    ...notices(c, repo),
    ...imports(c),
    ...links(c),
    ...sideEffects(c),
    ...publishable(c),
    ...noEval(c),
  ];
}

const PACKAGE = "@coding_doc/sveltedt";
// PKG-11's script and the answer it must print: rows r0, r1, total 25, unfilteredTotal 25
const PROBE = `import { createLocalQuery } from "${PACKAGE}/query";
const rows = Array.from({ length: 25 }, (_, i) => ({ id: "r" + i }));
const page = createLocalQuery({ rows, columns: { id: {} }, locale: "en" })({ limit: 2 });
console.log(JSON.stringify({
  resolved: import.meta.resolve("${PACKAGE}/query"),
  rows: page.rows.map((row) => row.id),
  total: page.total,
  unfilteredTotal: page.unfilteredTotal,
}));
`;
const ANSWER = JSON.stringify([["r0", "r1"], 25, 25]);

/** What one plain `node` process printed for PKG-11's import of `@coding_doc/sveltedt/query`. */
export interface NodeImport {
  /** The exit status; null when the process did not start or was killed. */
  status: number | null;
  /** On success one JSON line: `{ "resolved": <import.meta.resolve's URL>, "rows": [ids], "total", "unfilteredTotal" }`. */
  stdout: string;
  stderr: string;
}

/**
 * PKG-11: lays out `c` under `<folder>/node_modules/@coding_doc/sveltedt/` beside a `package.json` named `probe`, and
 * runs `node` in `folder` on a script that imports `createLocalQuery` from `@coding_doc/sveltedt/query` and answers
 * `{ limit: 2 }` over the 25 rows r0 to r24 (`columns: { id: {} }`, `locale: 'en'`).
 */
export function nodeImport(c: Contents, folder: string): NodeImport {
  const pkg = join(folder, "node_modules", ...PACKAGE.split("/"));
  for (const [path, bytes] of c) {
    mkdirSync(dirname(join(pkg, path)), { recursive: true });
    writeFileSync(join(pkg, path), bytes);
  }
  // Its own name: a folder under the package's own manifest would resolve the import to the package itself
  // (self-reference), the repository's source, whatever the tarball holds
  writeFileSync(
    join(folder, "package.json"),
    JSON.stringify({ name: "probe", private: true, type: "module" }),
  );
  writeFileSync(join(folder, "probe.js"), PROBE);
  const r = run(process.execPath, ["probe.js"], folder);
  return {
    status: r.status,
    stdout: r.stdout ?? "",
    stderr: unfinished(r) + (r.stderr ?? ""),
  };
}

/** Why a run did not finish (a timeout, a signal, a node that could not start) as a line; "" when it finished. */
export const unfinished = (r: {
  status: number | null;
  error?: Error;
  signal?: string | null;
}): string =>
  r.status === null
    ? `node did not finish: ${r.error?.message ?? `killed by ${r.signal ?? "a signal"}`}\n`
    : "";

/**
 * PKG-11's findings on one run in `folder`: [] when it resolved to `folder`'s
 * `node_modules/@coding_doc/sveltedt/dist/local/query.js` and answered r0, r1, 25, 25; one finding naming the error code
 * or the difference otherwise; undefined (could not check) when node did not run or printed nothing readable.
 */
export function nodeImportFindings(
  r: NodeImport,
  folder: string,
): Finding[] | undefined {
  if (r.status === null) return undefined;
  const finding = (message: string): Finding[] => [{ id: "PKG-11", message }];
  if (r.status !== 0) {
    // The thrown error's own line ("Error [ERR_X]: ...", "SyntaxError: ..."), the last one, not a stack frame or path
    const line = r.stderr
      .split("\n")
      .findLast((l) => /^\w*Error\b[^:]*:/.test(l))
      ?.trim();
    const said =
      (line && /\bERR_[A-Z_]+\b/.exec(line)?.[0]) ?? line ?? `exit ${r.status}`;
    return finding(`the import failed: ${said}`);
  }
  let out: unknown;
  try {
    out = JSON.parse(r.stdout);
  } catch {
    return undefined;
  }
  if (!isObject(out) || typeof out.resolved !== "string") return undefined;
  // import.meta.resolve gives the real path: a temporary folder on macOS is under a symlink (/var -> /private/var)
  const base = existsSync(folder) ? realpathSync(folder) : folder;
  const want = pathToFileURL(
    join(base, "node_modules", ...PACKAGE.split("/"), "dist/local/query.js"),
  ).href;
  if (out.resolved !== want)
    return finding(`resolved to ${out.resolved}, not ${want}`);
  const answer = JSON.stringify([out.rows, out.total, out.unfilteredTotal]);
  return answer === ANSWER
    ? []
    : finding(
        `answered ${answer} (rows, total, unfilteredTotal), not ${ANSWER}`,
      );
}

/**
 * PKG-11 on the real contents, then its two canary rows: the manifest with `./query` under `svelte`, run for real, and
 * the real run read against another folder (an answer resolved outside the folder's own install). Undefined: passed.
 */
export function nodeImportCheck(c: Contents, dir: string): Result | undefined {
  const runIn = (contents: Contents, name: string) => {
    const folder = join(dir, name);
    mkdirSync(folder);
    return { folder, r: nodeImport(contents, folder) };
  };
  const real = runIn(c, "node-import");
  const found = nodeImportFindings(real.r, real.folder);
  if (found === undefined)
    return result(
      CANNOT,
      "node printed no answer of the ./query import to read",
      tail(real.r.stdout + real.r.stderr),
    );
  if (found.length)
    return result(
      FINDING,
      `${found.length} finding(s)`,
      found.map((f) => `${f.id} ${f.message}`),
    );
  const svelte = runIn(
    withExport(c, "./query", {
      types: "./dist/local/query.d.ts",
      svelte: "./dist/local/query.js",
    }),
    "node-import-svelte",
  );
  const missed = [
    nodeImportFindings(svelte.r, svelte.folder)?.some((f) =>
      f.message.includes("ERR_PACKAGE_PATH_NOT_EXPORTED"),
    )
      ? ""
      : "PKG-11 ./query under svelte: ERR_PACKAGE_PATH_NOT_EXPORTED not found",
    // The real answer read against another real folder: an install that resolved elsewhere
    nodeImportFindings(real.r, svelte.folder)?.some((f) =>
      f.message.startsWith("resolved to "),
    )
      ? ""
      : "PKG-11 the answer read as resolved outside the folder: not found",
  ].filter(Boolean);
  return missed.length
    ? result(CANNOT, "a canary row did not give its stated result", missed)
    : undefined;
}

/** The packed manifest with `field` set to `value`. */
const withField = (c: Contents, field: string, value: unknown): Contents =>
  put(c, "package.json", JSON.stringify({ ...manifest(c), [field]: value }));

/** The packed manifest with `exports[subpath]` replaced, or removed when `value` is undefined. */
const withExport = (c: Contents, subpath: string, value: unknown): Contents => {
  const m = manifest(c) ?? {};
  const e: Record<string, unknown> = {
    ...(m.exports as object),
    [subpath]: value,
  };
  if (value === undefined) delete e[subpath];
  return put(c, "package.json", JSON.stringify({ ...m, exports: e }));
};

// PKG-13's rows, run only where its scan is loaded (not in the release build)
const PKG13_CANARIES: Canary[] = [
  ...[
    ["dist/index.js", 'eval("1");', "eval"],
    ["dist/index.js", 'new Function("return 1");', "new Function"],
    ["dist/index.js", 'window.setTimeout("f()", 1);', "a string timer"],
    ["dist/view.svelte.js", 'eval("1");', "eval"],
    ["dist/A.svelte", '<p>{eval("1")}</p>', "eval in the markup"],
    [
      "dist/A.svelte",
      '<script lang="ts">setTimeout("f()", 1 as number);</script>',
      "a string timer",
    ],
  ].map(([path, code, row]): Canary => ({
    id: "PKG-13",
    row: `${row} in ${path}`,
    plant: (c) => put(c, path, code),
    found: true,
  })),
  // A parse error is a PKG-13 finding too, so these rows are what prove each parser reads its files
  ...[
    ["dist/index.js", "setTimeout(() => {}, 1);", "a .js file"],
    [
      "dist/A.svelte",
      "<script>setTimeout(() => {}, 1);</script>",
      "a .svelte file",
    ],
    [
      "dist/A.svelte",
      '<script lang="ts">setTimeout(() => {}, 1 as number);</script>',
      'a <script lang="ts">',
    ],
  ].map(([path, code, row]): Canary => ({
    id: "PKG-13",
    row: `a function timer in ${row}`,
    plant: (c) => put(c, path, code),
    found: false,
  })),
];
export const CANARIES: Canary[] = [
  ...[false, ["**/*.css"], ["./dist/styles.css"], true].map(
    (value): Canary => ({
      id: "PKG-12",
      row: `sideEffects ${JSON.stringify(value)}`,
      plant: (c) => withField(c, "sideEffects", value),
      found: true,
    }),
  ),
  ...(
    [
      ["no repository", "repository", undefined],
      ['"private": true', "private", true],
    ] as [string, string, unknown][]
  ).map(([row, field, value]): Canary => ({
    id: "REL-08",
    row,
    plant: (c) => withField(c, field, value),
    found: true,
  })),
  ...(
    [
      ["dependencies", { "esm-env": "npm:esm-env@1.2.2" }, false],
      ["dependencies", { "esm-env": "~1.2.1" }, false],
      ["dependencies", { "esm-env": "npm:esm-env@workspace:*" }, true],
      ["dependencies", { "esm-env": "workspace:^" }, true],
      ["dependencies", { "esm-env": "link:../esm-env" }, true],
      ["dependencies", { "esm-env": "file:../esm-env-1.2.1.tgz" }, true],
      ["dependencies", { "esm-env": "./esm-env" }, true],
      ["dependencies", { "esm-env": "catalog:" }, true],
      ["optionalDependencies", { x: "portal:../x" }, true],
      ["peerDependencies", { svelte: "workspace:*" }, true],
      ["dependencies", ["esm-env"], true],
      ["devDependencies", { x: "workspace:*" }, false],
    ] as [string, unknown, boolean][]
  ).map(([field, value, found]): Canary => ({
    id: "PKG-08",
    row: `${field} ${JSON.stringify(value)}`,
    plant: (c) => withField(c, field, value),
    found,
  })),
  ...(
    [
      ["dist/A.svelte", 'import { x } from "./messages.ts";', true],
      ["dist/index.js", 'import { x } from "./messages.ts";', true],
      ["dist/types.d.ts", 'import type { T } from "./types.ts";', false],
    ] as [string, string, boolean][]
  ).map(([path, line, found]): Canary => ({
    id: "PKG-07",
    row: `${line} in ${path}`,
    plant: (c) => put(c, path, `${line}\n`),
    found,
  })),
  ...(
    [
      [".", { svelte: "./dist/index.js" }, "no types"],
      [
        ".",
        { types: "./src/lib/index.ts", svelte: "./src/lib/index.ts" },
        "the repository's own exports",
      ],
      [".", "./dist/index.js", "a string, no conditions"],
      [
        ".",
        { svelte: "./dist/index.js", types: "./dist/index.d.ts" },
        "svelte before types",
      ],
      ["./styles.css", { style: "./dist/styles.css" }, "no default"],
      [
        "./styles.css",
        { default: "./dist/styles.css", style: "./dist/styles.css" },
        "default before style",
      ],
      [
        "./connection",
        {
          types: "./dist/connection/index.d.ts",
          svelte: "./dist/connection/index.js",
          default: "./dist/connection/index.js",
        },
        "an extra condition default",
      ],
      [
        "./connection",
        {
          types: "./dist/connection/index.d.ts",
          default: "./dist/connection/index.js",
        },
        "default in place of svelte",
      ],
      [
        "./local",
        {
          types: "./dist/connection/index.d.ts",
          svelte: "./dist/local/index.js",
        },
        "the types of another file",
      ],
      [
        "./query",
        { types: "./dist/local/query.d.ts", svelte: "./dist/local/query.js" },
        "svelte in place of default",
      ],
      ["./query", undefined, "absent"],
      ["./extra", { default: "./dist/index.js" }, "a path not in the table"],
    ] as [string, unknown, string][]
  ).map(([subpath, value, row]): Canary => ({
    id: "PKG-01",
    row: `${subpath}: ${row}`,
    plant: (c) => withExport(c, subpath, value),
    found: true,
  })),
  {
    id: "PKG-01",
    row: "no exports field",
    plant: (c) => withField(c, "exports", undefined),
    found: true,
  },
  {
    id: "PKG-01",
    row: "the table's paths in another order",
    plant: (c) =>
      withField(
        c,
        "exports",
        Object.fromEntries(Object.entries(EXPORTS).reverse()),
      ),
    found: false,
  },
  ...[
    ["dist/DataTable.test.js", "a test file"],
    ["dist/sort.spec.d.ts", "a test file"],
    ["src/lib/index.ts", "source outside dist/"],
    ["site/server.ts", "the site"],
    ["consumer/package.json", "the consumer project"],
    ["dist/app.css", "a second stylesheet beside dist/styles.css"],
    [".npmrc", "not listed"],
  ].map(([path, row]): Canary => ({
    id: "PKG-03",
    row: `${path}: ${row}`,
    plant: (c) => put(c, path, "x"),
    found: true,
  })),
  {
    id: "PKG-04",
    row: "without NOTICE",
    plant: (c) => drop(c, "NOTICE"),
    found: true,
  },
  {
    id: "PKG-04",
    row: "without LICENSE",
    plant: (c) => drop(c, "LICENSE"),
    found: true,
  },
  {
    id: "PKG-04",
    row: "a NOTICE that differs from the repository's",
    plant: (c) => put(c, "NOTICE", "another notice"),
    found: true,
  },
  ...[["ISC"], [undefined]].map(([value]): Canary => ({
    id: "PKG-04",
    row: `a manifest license of ${shown(value)}`,
    plant: (c) => withField(c, "license", value),
    found: true,
  })),
  {
    id: "PKG-04",
    row: "a LICENSE without a copyright line",
    plant: (c) =>
      put(c, "LICENSE", "MIT License\n\nPermission is hereby granted\n"),
    found: true,
  },
  {
    id: "THEME-04",
    row: "a dist/styles.css with other bytes than src/lib/styles.css",
    plant: (c) => put(c, STYLESHEET, `${c.get(STYLESHEET)?.toString() ?? ""} `),
    found: true,
  },
  ...(RELEASE_BUILD ? [] : PKG13_CANARIES),
  {
    id: "PKG-03",
    row: "dist/index.js, dist/DataTable.svelte, dist/DataTable.svelte.d.ts, dist/styles.css",
    plant: (c) =>
      put(
        put(
          put(c, "dist/DataTable.svelte", "x"),
          "dist/DataTable.svelte.d.ts",
          "x",
        ),
        "dist/index.js",
        "x",
      ),
    found: false,
  },
];

export const missedCanaries = (
  base: Contents,
  repo: Repo,
  rows: Canary[] = CANARIES,
): string[] => missedRows(base, rows, (c) => analyse(c, repo));

export const run = (
  cmd: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv = childEnv(),
) =>
  spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env,
    timeout: 300_000, // not forever
  });

/** What the package build reads from the repository: `packed()` copies these and nothing else. */
export const PACK_INPUTS: readonly string[] = [
  "package.json",
  "LICENSE",
  "NOTICE",
  "README.md",
  "svelte.config.js",
  "tsconfig.json",
  "src/lib",
];

/** Build with svelte-package, pack with pnpm, unpack: the tarball's contents, or the reason none could be read. */
export function packed(
  root: string,
  dir: string,
): { contents: Contents; tgz: string } | string {
  // A private copy of what the package is built from: runs at once (node --test runs the test files in parallel) share
  // no dist/, and nothing is written into the repository
  const pkg = join(dir, "pkg");
  for (const f of PACK_INPUTS)
    if (existsSync(join(root, f)))
      cpSync(join(root, f), join(pkg, f), { recursive: true });
  if (existsSync(join(root, "node_modules")))
    symlinkSync(join(root, "node_modules"), join(pkg, "node_modules"));
  const build = run(
    join(root, "node_modules", ".bin", "svelte-package"),
    ["-i", "src/lib", "-o", "dist"],
    pkg,
  );
  if (build.status !== 0)
    return `svelte-package exited ${build.status ?? "without a status"}`;
  const pack = run(binaryOf("pnpm"), ["pack", "--pack-destination", dir], pkg);
  const tgz = readdirSync(dir).find((f) => f.endsWith(".tgz"));
  if (pack.status !== 0 || !tgz) return "pnpm pack made no tarball";
  const out = join(dir, "unpacked");
  mkdirSync(out);
  if (run("tar", ["-xzf", join(dir, tgz), "-C", out], dir).status !== 0)
    return "the tarball could not be unpacked";
  const files: Contents = new Map();
  for (const f of readdirSync(join(out, "package"), {
    recursive: true,
    encoding: "utf8",
  }))
    if (!statSync(join(out, "package", f)).isDirectory())
      files.set(f, readFileSync(join(out, "package", f)));
  return { contents: files, tgz: join(dir, tgz) };
}

/** A tarball of `c` laid out as npm packs it (everything under package/), for the tools to read. */
export function planted(c: Contents, dir: string, name: string): string {
  const base = join(dir, name);
  for (const [path, bytes] of c) {
    mkdirSync(dirname(join(base, "package", path)), { recursive: true });
    writeFileSync(join(base, "package", path), bytes);
  }
  const tgz = `${base}.tgz`;
  const r = spawnSync("tar", ["-czf", tgz, "-C", base, "package"], {
    env: { ...childEnv(), COPYFILE_DISABLE: "1" }, // macOS tar would add ._ files that publint reads as a package
  });
  if (r.status !== 0) throw new Error(`tar could not write ${tgz}`);
  return tgz;
}

const LEVEL = /^(Errors|Warnings|Suggestions):$/;
/** publint's errors and warnings on a tarball as "Level: line"; undefined when it did not report on a package. */
export function publintProblems(
  root: string,
  tgz: string,
): string[] | undefined {
  const r = run(
    join(root, "node_modules", ".bin", "publint"),
    ["run", tgz],
    root,
  );
  const lines = r.stdout
    .replace(COLOUR, "")
    .split("\n")
    .map((l) => l.trim());
  if (!lines.includes("All good!") && !lines.some((l) => LEVEL.test(l)))
    return undefined;
  let level = "";
  const problems: string[] = [];
  for (const l of lines) {
    const header = LEVEL.exec(l);
    if (header) level = header[1];
    else if (/^\d+\. /.test(l) && level !== "Suggestions")
      problems.push(`${level}: ${l}`);
  }
  return problems;
}

/** The manifest of `c` changed by `change`, as the contents of a new tarball. */
function changed(
  c: Contents,
  change: (m: { exports: Record<string, Record<string, unknown>> }) => void,
): Contents {
  const m = manifest(c) as { exports: Record<string, Record<string, unknown>> };
  change(m);
  return put(c, "package.json", JSON.stringify(m));
}

/** PKG-02's planted rows: a planted tarball each, which publint must report. */
function toolRows(root: string, c: Contents, dir: string): string[] {
  const rows: [string, Contents, RegExp][] = [
    [
      "publint: the svelte condition at ./dist/missing.js",
      changed(c, (m) => (m.exports["."].svelte = "./dist/missing.js")),
      /^Errors: .*missing\.js/,
    ],
    [
      "publint: a repository value that is a warning",
      changed(c, (m) => Object.assign(m, { repository: "not a url" })),
      /^Warnings: .*pkg\.repository/,
    ],
  ];
  return rows.flatMap(([row, planted_, want], i) =>
    publintProblems(root, planted(planted_, dir, `row${i}`))?.some((l) =>
      want.test(l),
    )
      ? []
      : [`${row}: not found`],
  );
}

/** The verdict on one tarball's contents: the statements, then the canaries that show they can fail. */
export function verdict(
  contents: Contents,
  repo: Repo,
  rows: Canary[] = CANARIES,
): Result {
  if (!manifest(contents))
    return result(CANNOT, "the packed package.json cannot be read");
  if (!runnable(contents).length)
    return result(CANNOT, "no .svelte or .js file in the tarball to read");
  // The findings first: a defect the real contents already carry is also in the canaries' base, so a planting adds
  // nothing and the canary rows would miss and hide it behind could not check. A finding blocks as well.
  const findings = analyse(contents, repo);
  if (findings.length)
    return result(
      FINDING,
      `${findings.length} finding(s)`,
      findings.map((f) => `${f.id} ${f.message}`),
    );
  const missed = missedCanaries(contents, repo, rows);
  if (missed.length)
    return result(
      CANNOT,
      "a canary row did not give its stated result",
      missed,
    );
  return result(
    PASS,
    `${contents.size} file(s) in the tarball, canaries found`,
  );
}

export function check(root: string): Result {
  const repo = {
    license: readFileSync(join(root, "LICENSE")),
    notice: readFileSync(join(root, "NOTICE")),
    stylesheet: readFileSync(join(root, "src/lib/styles.css")),
  };
  const dir = mkdtempSync(join(tmpdir(), "package-"));
  try {
    const made = packed(root, dir);
    if (typeof made === "string") return result(CANNOT, made);
    const v = verdict(made.contents, repo);
    if (v.code !== PASS) return v;
    const probed = nodeImportCheck(made.contents, dir);
    if (probed) return probed;
    const missed = toolRows(root, made.contents, dir);
    if (missed.length)
      return result(
        CANNOT,
        "a canary row did not give its stated result",
        missed,
      );
    const published = publintProblems(root, made.tgz);
    if (!published) return result(CANNOT, "publint reported on no package");
    const found = published.map((l) => `publint ${l}`);
    if (found.length)
      return result(FINDING, `${found.length} finding(s)`, found);
    // The release build publishes this very tarball (spec/release.md REL-04): kept only when it passed
    const keep = process.env.PACKAGE_KEEP_DIR;
    if (keep) cpSync(made.tgz, join(keep, basename(made.tgz)));
    return result(
      PASS,
      `${v.summary}; node imports ./query; publint reports nothing${RELEASE_BUILD ? "; PKG-13 skipped in the release build: the tag's gate ran it" : ""}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

await scriptMain("check-package", import.meta.url, check);
