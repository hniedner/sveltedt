// consumer-serve: the consumer project's servers, from one copy that the packed package is installed into
// (check-consumer's `prepare`), for the browser tests: the Tailwind 4 app's production server (port 4174) and
// development server (4175) for CON-06, CON-08, CON-10, CON-12, CON-13, CON-15, CON-17, CON-18, CON-19, CON-48 and
// CON-49; the plain app's production server (4176) and development server (4177) for CON-28, CON-29, CON-45 and CON-46;
// the control (4178), the plain app built without its style-src-attr allowance, for CON-30 and CON-07's canary; and the
// Bootstrap app's production server (4179) for CON-39 to CON-41. CON-07 reads the three production servers, 4174, 4176
// and 4179. A production server runs the build `prepare` made; a development server compiles the copy's sources as they
// are when it starts, so the plants below reach only it.
// Playwright starts its webServer before any global setup, so the command that serves also prepares.
//   node scripts/consumer-serve.ts [--root <dir>]
// It prints one line when every server answers and then runs until it is stopped. Exit codes: 2 usage, 3 could not
// prepare or start. Every line of every server also goes, timed and with the copy's path replaced, to
// <root>/test-results/consumer-serve.log (#217), beside the trace of a failed test; a line that cannot be written is
// reported on stderr and skipped.
import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prepare } from "./check-consumer.ts";
import { childEnv, isResult } from "./gate-step.ts";
import { CANNOT, USAGE } from "./pinned.ts";

export const PORTS = {
  prod: 4174,
  dev: 4175,
  plainProd: 4176,
  plainDev: 4177,
  control: 4178,
  bootstrap: 4179,
};
export type Ports = typeof PORTS;

/**
 * Source mode (SDT_CONSUMER_SOURCE=1, set by diff-coverage's run only, G4): the Tailwind 4 app's development server
 * starts with this config, written into the copy. It takes the app's own and resolves each entry of the package's
 * exports to its file under the root's src/lib, so the server compiles src/lib and maps each module onto it; the
 * other servers keep the packed package.
 */
export const SOURCE_CONFIG = "vite.source.config.js";

/** The root's package.json: its name and its exports, each a path or a map of conditions to paths. */
const rootPackage = (root: string) =>
  JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
    name: string;
    exports: Record<string, string | Record<string, string>>;
  };

type Alias = { find: RegExp; replacement: string };

/**
 * One exact alias per entry of the root package.json's `exports`: the entry's name to its file under the root's
 * src/lib. Why it cannot, for an entry it cannot alias exactly (a pattern, or no `svelte` or `default` file under
 * src/lib): that entry would fall back to the packed package, and its lines would read uncovered.
 */
export function sourceAliases(root: string): Alias[] | string {
  const pkg = rootPackage(root);
  const aliases: Alias[] = [];
  for (const [entry, to] of Object.entries(pkg.exports)) {
    const target = typeof to === "string" ? to : (to.svelte ?? to.default);
    if (entry.includes("*") || !target?.startsWith("./src/lib/"))
      return `source mode cannot alias the package's export "${entry}": a pattern, or no svelte or default file under src/lib`;
    const name = `${pkg.name}${entry.slice(1)}`.replace(
      /[.*+?^${}()|[\]\\/]/g,
      "\\$&",
    );
    aliases.push({
      find: new RegExp(`^${name}$`),
      replacement: join(root, target),
    });
  }
  return aliases;
}

/**
 * The text of SOURCE_CONFIG for `root`: the app's config merged with `aliases`, one Svelte, and src/lib served beside
 * the copy (Vite's own allowance, which a set `allow` replaces, kept). A dependency src/lib imports is resolved from
 * the copy (the package's own are installed there), so the root's node_modules stays unserved.
 */
const sourceConfig = (root: string, aliases: Alias[]): string =>
  `import { mergeConfig, searchForWorkspaceRoot } from "vite";
import base from "./vite.config.js";

export default mergeConfig(base, {
  resolve: {
    alias: [
${aliases
  .map(
    (a) =>
      `      { find: new RegExp(${JSON.stringify(a.find.source)}), replacement: ${JSON.stringify(a.replacement)} },`,
  )
  .join("\n")}
    ],
    dedupe: ["svelte"],
  },
  optimizeDeps: { exclude: [${JSON.stringify(rootPackage(root).name)}] },
  server: {
    fs: {
      allow: [searchForWorkspaceRoot(process.cwd()), ${JSON.stringify(join(root, "src", "lib"))}],
    },
  },
});
`;
/** CON-08's second row: a route whose `img` has another `src` on the server than in the browser. */
export const MISMATCH = `<script lang="ts">
  const src = typeof window === "undefined" ? "/a.png" : "/b.png";
</script>

<img {src} alt="x" />
`;

/** CON-10's second row: the line of the app's stylesheet that the development server's copy goes without. */
export const IMPORT =
  '@import "@coding_doc/sveltedt/styles.css" layer(components);\n';

/** CON-29's second row: the line of the plain app's root layout that its development server's copy goes without. */
export const PLAIN_IMPORT = '  import "@coding_doc/sveltedt/styles.css";\n';

/** CON-30: the style-src-attr entry of the plain app's policy configuration, which the control goes without. */
export const ALLOWANCE = /\n[ \t]*"style-src-attr": \[[^\]]*\],/;

/** CON-30's second route, planted in the control only, the target of its client-side navigation. */
export const SECOND = "<h1>Second</h1>\n";

/** CON-07's canary route, planted in the control only: a page whose `style` attribute the strict policy blocks. */
export const CANARY =
  '<h1>Canary</h1>\n<p style="color: red">A planted inline style</p>\n';

/** CON-53: the line of the orders route that the plant below follows, and the handler's head it rewrites. */
export const ORDERS_HEAD =
  "export const GET: RequestHandler = ({ url }) => {\n";

/**
 * CON-53's plant, in the development server's copy only: the orders route's text with a first branch that fails as
 * the request cookie `sdt-fail` says (`status`: 500, `text`: 200 with text, `null`: 200 with the JSON null; each
 * body `sdt-secret-body`), or undefined when the route holds no ORDERS_HEAD.
 */
export function withFailures(route: string): string | undefined {
  if (!route.includes(ORDERS_HEAD)) return undefined;
  return route.replace(
    ORDERS_HEAD,
    () => `export const GET: RequestHandler = ({ url, request }) => {
  const fail = /(?:^|;\\s*)sdt-fail=(\\w+)/.exec(request.headers.get("cookie") ?? "")?.[1];
  if (fail === "status") return new Response("sdt-secret-body", { status: 500 });
  if (fail === "text")
    return new Response("sdt-secret-body", { headers: { "content-type": "text/plain" } });
  if (fail === "null") return json(null);
`,
  );
}

/** Plants withFailures into the copy's orders route, or says why it could not. */
function plantFailures(copy: string): string | undefined {
  const file = join(
    copy,
    "src",
    "routes",
    "connection",
    "orders",
    "+server.ts",
  );
  let route = "";
  try {
    route = readFileSync(file, "utf8");
  } catch {
    // no such file: the line below says the route is missing
  }
  const planted = withFailures(route);
  if (planted === undefined)
    return "the copy's orders route does not hold the handler head that the failure plant follows";
  writeFileSync(file, planted);
  return undefined;
}

/** A server process with the last lines it printed and why it could not be started, if it could not. */
interface Server {
  name: string;
  child: ChildProcess;
  out: string[];
  failed?: string;
}
function launch(
  name: string,
  cmd: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  log?: string,
): Server {
  const server: Server = {
    name,
    child: spawn(cmd, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] }),
    out: [],
  };
  // The copy's real path first: on macOS the path given is a substring of the real one
  const real = log ? realpathSync(cwd) : cwd;
  const keep = (d: Buffer): void => {
    const lines = String(d).split("\n").filter(Boolean);
    server.out.push(...lines);
    server.out.splice(0, Math.max(0, server.out.length - 5));
    // Evidence must never end the servers it observes: a log that cannot be written is said on stderr and skipped
    if (log)
      try {
        appendFileSync(
          log,
          lines
            .map(
              (l) =>
                `${new Date().toISOString()} ${name}: ${l.replaceAll(real, "<copy>").replaceAll(cwd, "<copy>")}\n`,
            )
            .join(""),
        );
      } catch (e) {
        console.error(`consumer-serve: the log was not written: ${String(e)}`);
      }
  };
  server.child.stdout?.on("data", keep);
  server.child.stderr?.on("data", keep);
  server.child.on(
    "error",
    (e) => (server.failed = `could not be started: ${e.message}`),
  );
  return server;
}
const ended = (s: Server): string | undefined => {
  const { exitCode, signalCode } = s.child;
  if (exitCode === null && signalCode === null) return undefined;
  return `exited with ${exitCode ?? signalCode}${s.out.length ? `: ${s.out.join(" | ")}` : ""}`;
};

/** Why `server` did not answer at `url` (it failed, it ended, or no answer in `ms`), or undefined once it answers 200. */
async function wait(
  url: string,
  server: Server,
  ms: number,
): Promise<string | undefined> {
  for (const end = Date.now() + ms; Date.now() < end;) {
    const problem = server.failed ?? ended(server);
    if (problem) return `${server.name} ${problem}`;
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(5000) })).ok)
        return undefined;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return `${server.name} did not answer within ${ms / 1000} s`;
}

/** True when something answers at `url` at all, whatever its status. */
async function answers(url: string): Promise<boolean> {
  try {
    await fetch(url, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

/** Removes `line` from `file`, or says why it could not. */
function without(
  file: string,
  line: string | RegExp,
  what: string,
): string | undefined {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    // no such file: the line below says the line is missing
  }
  const kept = text.replace(line, "");
  if (kept === text) return what;
  writeFileSync(file, kept);
  return undefined;
}

/**
 * CON-30's control: plain/ copied to plain-control/ (its modules resolve to the copy's root install, the same versions
 * and tarball), the style-src-attr entry removed from its configuration, the routes /second and CON-07's /canary
 * planted, and built with the plain app's vite. Why it could not be made, or undefined.
 */
function control(copy: string): string | undefined {
  const plain = join(copy, "plain");
  const dir = join(copy, "plain-control");
  try {
    for (const f of [
      "package.json",
      "vite.config.js",
      "tsconfig.json",
      "src",
      "static",
    ])
      cpSync(join(plain, f), join(dir, f), { recursive: true });
    const removed = without(
      join(dir, "vite.config.js"),
      ALLOWANCE,
      "the plain app's vite.config.js holds no style-src-attr entry",
    );
    if (removed) return removed;
    for (const [route, page] of [
      ["second", SECOND],
      ["canary", CANARY],
    ]) {
      mkdirSync(join(dir, "src", "routes", route), { recursive: true });
      writeFileSync(join(dir, "src", "routes", route, "+page.svelte"), page);
    }
  } catch (e) {
    return `the control could not be made: ${(e as Error).message}`;
  }
  // A time limit, so a hung build ends with its own message (Playwright's webServer limit may still come first)
  const built = spawnSync(
    join(plain, "node_modules", ".bin", "vite"),
    ["build"],
    { cwd: dir, env: childEnv(), encoding: "utf8", timeout: 120_000 },
  );
  if (built.status === 0) return undefined;
  const said = `${built.stdout ?? ""}${built.stderr ?? ""}`
    .split("\n")
    .filter(Boolean)
    .slice(-5);
  return `the control's build exited ${built.status ?? built.error?.message ?? built.signal ?? "without a status"}${said.length ? `: ${said.join(" | ")}` : ""}`;
}

/** One server to launch: its name, command, folder, environment and the addresses that must answer before the next. */
interface Spec {
  name: string;
  cmd: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  urls: string[];
}

/** The servers in their launch order; the Tailwind 4 app's production server last, as Playwright waits on it alone. */
function specs(copy: string, ports: Ports, source: boolean): Spec[] {
  const plain = join(copy, "plain");
  const dev = (
    name: string,
    cwd: string,
    port: number,
    paths: string[],
    config: string[] = [],
  ): Spec => ({
    name,
    cmd: join(cwd, "node_modules", ".bin", "vite"),
    args: [
      "dev",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
      ...config,
    ],
    cwd,
    env: childEnv(),
    urls: paths.map((p) => `http://127.0.0.1:${port}${p}`),
  });
  const prod = (
    name: string,
    cwd: string,
    port: number,
    env: NodeJS.ProcessEnv = {},
  ): Spec => ({
    name,
    cmd: process.execPath,
    args: ["build"],
    cwd,
    env: { ...childEnv(), HOST: "127.0.0.1", PORT: String(port), ...env },
    urls: [`http://127.0.0.1:${port}/`],
  });
  return [
    // The first request compiles a route: both are asked for once before the tests start
    dev(
      "the development server",
      copy,
      ports.dev,
      ["/", "/mismatch"],
      source ? ["--config", SOURCE_CONFIG] : [],
    ),
    dev("the plain development server", plain, ports.plainDev, ["/"]),
    prod("the plain production server", plain, ports.plainProd),
    prod("the control server", join(copy, "plain-control"), ports.control),
    prod(
      "the Bootstrap production server",
      join(copy, "bootstrap"),
      ports.bootstrap,
    ),
    // Without ORIGIN, adapter-node takes every request as https, so SvelteKit makes a cookie `secure`; as
    // http://localhost it does not, and CON-55 opens its page there (CI's WebKit sends no secure cookie back to
    // http://127.0.0.1)
    prod("the production server", copy, ports.prod, {
      ORIGIN: `http://localhost:${String(ports.prod)}`,
    }),
  ];
}

/**
 * Plants what the development servers and the control need (the Tailwind 4 app's mismatch route and its app.css
 * without the package's stylesheet; the plain app's layout without its import; the control, built), or returns why it
 * could not; then launches the servers one by one, each once the one before answers, the Tailwind 4 app's production
 * server last: so when 4174 answers, so do the others. With `source` (the root whose src/lib it compiles) the Tailwind
 * 4 app's development server starts in source mode. A stop function and a promise of why a server died later, or what
 * failed.
 */
export async function start(
  copy: string,
  ports: Ports = PORTS,
  ms = 60_000,
  log?: string,
  launched: ChildProcess[] = [],
  source?: string,
): Promise<{ stop: () => void; died: Promise<string> } | string> {
  if (log) {
    mkdirSync(dirname(log), { recursive: true });
    writeFileSync(log, "");
  }
  // The control first: it is a copy of the plain app as it is, its import included
  const planted =
    without(
      join(copy, "src", "app.css"),
      IMPORT,
      "the copy's src/app.css does not import the package's stylesheet",
    ) ??
    control(copy) ??
    without(
      join(copy, "plain", "src", "routes", "+layout.svelte"),
      PLAIN_IMPORT,
      "the plain app's root layout does not import the package's stylesheet",
    );
  if (planted) return planted;
  const failing = plantFailures(copy);
  if (failing) return failing;
  mkdirSync(join(copy, "src", "routes", "mismatch"), { recursive: true });
  writeFileSync(
    join(copy, "src", "routes", "mismatch", "+page.svelte"),
    MISMATCH,
  );
  if (source) {
    const aliases = sourceAliases(source);
    if (typeof aliases === "string") return aliases;
    writeFileSync(join(copy, SOURCE_CONFIG), sourceConfig(source, aliases));
  }
  // Each child goes into `launched` as it starts, so the caller can stop it while start still waits
  const servers: Server[] = [];
  const stop = (): void => {
    for (const child of launched) child.kill();
  };
  let report: (why: string) => void = () => undefined;
  const died = new Promise<string>((resolve) => (report = resolve));
  for (const spec of specs(copy, ports, source !== undefined)) {
    // A port that answers before its server starts is held by another process, which the tests would then read
    const [first] = spec.urls;
    if (first && (await answers(first))) {
      stop();
      return `${spec.name}'s port already answers: another process holds ${new URL(first).port}`;
    }
    const server = launch(
      spec.name,
      spec.cmd,
      spec.args,
      spec.cwd,
      spec.env,
      log,
    );
    servers.push(server);
    launched.push(server.child);
    server.child.on("exit", () =>
      report(`${server.name} ${ended(server) ?? "stopped"}`),
    );
    let problem: string | undefined;
    for (const url of spec.urls) problem ??= await wait(url, server, ms);
    // A server that answered and then ended while a later one started is a failed start too
    problem ??= servers
      .map((s) => (ended(s) ? `${s.name} ${ended(s)}` : undefined))
      .find(Boolean);
    if (problem) {
      stop();
      return problem;
    }
  }
  return { stop, died };
}

async function main(argv: string[]): Promise<number> {
  const at = argv.indexOf("--root");
  if (argv.length !== (at >= 0 ? 2 : 0) || (at >= 0 && !argv[at + 1])) {
    console.log(
      "USAGE consumer-serve: node scripts/consumer-serve.ts [--root <dir>]",
    );
    return USAGE;
  }
  const root =
    at >= 0
      ? resolve(argv[at + 1])
      : join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = mkdtempSync(join(tmpdir(), "consumer-serve-"));
  // Filled by start as each server starts: a stop during start-up ends the servers it has launched
  const launched: ChildProcess[] = [];
  const clean = (): void => {
    for (const child of launched) child.kill();
    rmSync(dir, { recursive: true, force: true });
  };
  // Before the preparation: Playwright ends a webServer with SIGKILL unless gracefulShutdown names SIGTERM
  const end = (): never => {
    clean();
    process.exit(0);
  };
  process.on("SIGTERM", end);
  process.on("SIGINT", end);
  const fail = (why: string, details: string[] = []): number => {
    clean();
    for (const d of details) console.log(`  ${d}`);
    console.log(`COULD NOT CHECK consumer-serve: ${why}`);
    return CANNOT;
  };
  const prepared = prepare(root, dir);
  if (isResult(prepared)) return fail(prepared.summary, prepared.details);
  const source = process.env.SDT_CONSUMER_SOURCE === "1";
  const started = await start(
    prepared.copy,
    PORTS,
    undefined,
    join(root, "test-results", "consumer-serve.log"),
    launched,
    source ? root : undefined,
  );
  if (typeof started === "string") return fail(started);
  console.log(
    `The consumer: http://127.0.0.1:${PORTS.prod}/ and its development server http://127.0.0.1:${PORTS.dev}/${source ? " (source mode: src/lib, not the packed package)" : ""}; the plain app http://127.0.0.1:${PORTS.plainProd}/, its development server http://127.0.0.1:${PORTS.plainDev}/ and its control http://127.0.0.1:${PORTS.control}/; the Bootstrap app http://127.0.0.1:${PORTS.bootstrap}/`,
  );
  return fail(await started.died);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const code = await main(process.argv.slice(2));
    process.exitCode = code;
  } catch (e) {
    console.log(
      `USAGE consumer-serve: crashed: ${(e as Error | undefined)?.stack ?? String(e)}`,
    );
    process.exitCode = USAGE;
  }
}
