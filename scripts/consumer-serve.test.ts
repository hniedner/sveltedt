// Tests for consumer-serve.ts. The servers of a copy are faked by two small scripts, so every branch of `start` runs in
// well under a second; the script's own exits are run through the program.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  readFileSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import type { ChildProcess } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { after, mock, test } from "node:test";
import { readyLine, spawnGroup, stop } from "./children.ts";
import { HERE } from "./gate-step.ts";
import {
  ALLOWANCE,
  CANARY,
  IMPORT,
  PLAIN_IMPORT,
  PORTS,
  SECOND,
  ORDERS_HEAD,
  SOURCE_CONFIG,
  sourceAliases,
  start,
  withFailures,
} from "./consumer-serve.ts";
import type { Ports } from "./consumer-serve.ts";

// Six distinct free ports, one per server of `start`: all six are held open until each is chosen, so the system
// cannot hand the same port out twice (a port closed at once can come back on the next ask)
async function freePorts(): Promise<Ports> {
  const held = await Promise.all(
    Array.from(
      { length: 6 },
      () =>
        new Promise<ReturnType<typeof createServer>>((resolve) => {
          const s = createServer().listen(0, "127.0.0.1", () => resolve(s));
        }),
    ),
  );
  const [prod, dev, plainProd, plainDev, control, bootstrap] = held.map(
    (s) => (s.address() as { port: number }).port,
  ) as [number, number, number, number, number, number];
  await Promise.all(
    held.map((s) => new Promise((resolve) => s.close(resolve))),
  );
  return { prod, dev, plainProd, plainDev, control, bootstrap };
}
// True once nothing answers on any of `p`'s ports
const allClosed = async (p: Ports): Promise<boolean> =>
  (await Promise.all(Object.values(p).map(closed))).every(Boolean);
// True once nothing answers on `port` (polled for 3 s: a stopped server takes a moment to go)
async function closed(port: number): Promise<boolean> {
  for (let i = 0; i < 30; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/`, {
        signal: AbortSignal.timeout(500),
      });
    } catch {
      return true;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}
const TAILWIND = '@import "tailwindcss";\n';
// A fake vite that listens on --port after `delay` ms, and a fake build/index.js that listens on PORT after `delay`
// Every fake ends itself after 20 s, so a server that the code under test fails to stop cannot hold the run open
const LISTEN = (port: string, delay: number): string =>
  `setTimeout(() => process.exit(0), 20000); setTimeout(() => import("node:http").then((h) => h.createServer((q, r) => r.end(require("node:path").basename(process.cwd()) + (process.argv.includes("dev") ? " dev" : " prod"))).listen(Number(${port}), "127.0.0.1")), ${delay});`;
// The plain app's root layout and policy configuration as the fakes hold them: the import and the allowance in place
const LAYOUT = `<script lang="ts">\n${PLAIN_IMPORT}</script>\n`;
const CONFIG = `export default {\n  csp: {\n    "style-src": ["self"],\n    "style-src-attr": [\n      "unsafe-hashes",\n    ],\n  },\n};\n`;
// The orders route as the fakes hold it: the handler head that CON-53's plant follows
const ROUTE = `import { json } from "@sveltejs/kit";\n${ORDERS_HEAD}  return json({});\n};\n`;
const ROUTE_FILE = (copy: string): string =>
  join(copy, "src", "routes", "connection", "orders", "+server.ts");
// A copy with the Tailwind 4 app at its root and the plain app in plain/; the plain app's fake vite also builds: with
// `build` it writes build/index.js, which serves as `plain.prod` does (the control is built that way)
function fake(opts: {
  dev: string;
  prod: string;
  plain?: { dev: string; prod: string };
}): string {
  const copy = mkdtempSync(join(tmpdir(), "serve-test-"));
  after(() => rmSync(copy, { recursive: true, force: true }));
  mkdirSync(join(copy, "node_modules", ".bin"), { recursive: true });
  mkdirSync(join(copy, "build"));
  mkdirSync(join(copy, "src"));
  writeFileSync(join(copy, "src", "app.css"), `${TAILWIND}${IMPORT}`);
  mkdirSync(join(copy, "src", "routes", "connection", "orders"), {
    recursive: true,
  });
  writeFileSync(ROUTE_FILE(copy), ROUTE);
  const vite = join(copy, "node_modules", ".bin", "vite");
  writeFileSync(vite, `#!/usr/bin/env node\n${opts.dev}\n`);
  chmodSync(vite, 0o755);
  writeFileSync(join(copy, "build", "index.js"), opts.prod);
  const plain = join(copy, "plain");
  const own = opts.plain ?? GOOD;
  for (const d of ["node_modules/.bin", "build", "src/routes", "static"])
    mkdirSync(join(plain, d), { recursive: true });
  writeFileSync(join(plain, "src", "routes", "+layout.svelte"), LAYOUT);
  writeFileSync(join(plain, "vite.config.js"), CONFIG);
  writeFileSync(join(plain, "package.json"), "{}\n");
  writeFileSync(join(plain, "tsconfig.json"), "{}\n");
  writeFileSync(join(plain, "build", "index.js"), own.prod);
  const plainVite = join(plain, "node_modules", ".bin", "vite");
  writeFileSync(
    plainVite,
    `#!/usr/bin/env node\nif (process.argv[2] === "build") { const fs = require("node:fs"); fs.writeFileSync("built-with", (fs.existsSync("src/routes/second/+page.svelte") ? "second" : "no second") + (fs.existsSync("src/routes/canary/+page.svelte") ? ", canary" : ", no canary") + (fs.readFileSync("vite.config.js", "utf8").includes("style-src-attr") ? ", allowance" : ", no allowance")); fs.mkdirSync("build", { recursive: true }); fs.writeFileSync("build/index.js", ${JSON.stringify(own.prod)}); } else { ${own.dev} }\n`,
  );
  chmodSync(plainVite, 0o755);
  // The Bootstrap app: a production server only, as the plain app's
  mkdirSync(join(copy, "bootstrap", "build"), { recursive: true });
  writeFileSync(join(copy, "bootstrap", "build", "index.js"), own.prod);
  return copy;
}
// A server that listens on `port` but answers 503, so `wait` keeps polling, and writes `stamp` once it listens. It
// writes nothing to stdout or stderr: a write into the dead program's pipe ends it and hides the leak
const HELD = (port: string, stamp: string): string =>
  `setTimeout(() => process.exit(0), 20000); import("node:http").then((h) => h.createServer((q, r) => { r.statusCode = 503; r.end("x"); }).listen(Number(${port}), "127.0.0.1", () => require("node:fs").writeFileSync("${stamp}", "up")));`;
const GOOD = {
  dev: LISTEN('process.argv[process.argv.indexOf("--port") + 1]', 0),
  prod: LISTEN("process.env.PORT", 0),
};

test(
  "start: both servers answer, the mismatch route is planted, the stylesheet import is gone, and stop ends them",
  { timeout: 30_000 },
  async () => {
    const copy = fake(GOOD);
    const ports = await freePorts();
    const started = await start(copy, ports, 5000);
    assert.ok(
      typeof started !== "string",
      `the servers did not start: ${typeof started === "string" ? started : ""}`,
    );
    after(() => started.stop()); // a failed assertion below must not leave the servers holding the run open
    assert.ok(
      existsSync(join(copy, "src", "routes", "mismatch", "+page.svelte")),
    );
    assert.ok(!existsSync(join(copy, SOURCE_CONFIG)), "source mode is off");
    assert.equal(readFileSync(join(copy, "src", "app.css"), "utf8"), TAILWIND);
    assert.equal((await fetch(`http://127.0.0.1:${ports.prod}/`)).status, 200);
    started.stop();
    assert.ok(await allClosed(ports), "a server still answers after stop");
  },
);
// The repository whose src/lib a source-mode development server compiles
const ROOT = join(HERE, "..");
test("source mode: each entry of the package's exports, and nothing else, resolves to its file under src/lib", () => {
  const aliases = sourceAliases(ROOT);
  if (typeof aliases === "string") assert.fail(aliases);
  const to = (spec: string): string | undefined =>
    aliases.find((a) => a.find.test(spec))?.replacement;
  assert.equal(to("@coding_doc/sveltedt"), join(ROOT, "src/lib/index.ts"));
  assert.equal(
    to("@coding_doc/sveltedt/local"),
    join(ROOT, "src/lib/local/index.ts"),
  );
  assert.equal(
    to("@coding_doc/sveltedt/styles.css"),
    join(ROOT, "src/lib/styles.css"),
  );
  assert.equal(to("@coding_doc/sveltedt/localx"), undefined);
  assert.equal(to("@coding_doc/sveltedt/dist/index.js"), undefined);
  assert.equal(to("@coding_doc/sveltedtXlocal"), undefined);
});
test("source mode: an export it cannot alias exactly (a pattern, a types-only entry) is named, not passed over", () => {
  const root = mkdtempSync(join(tmpdir(), "source-root-"));
  after(() => rmSync(root, { recursive: true, force: true }));
  // Why the root with these exports cannot be aliased, or "" when it can
  const with_ = (exports: object): string => {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "p", exports }),
    );
    const aliases = sourceAliases(root);
    return typeof aliases === "string" ? aliases : "";
  };
  assert.match(with_({ "./*": "./src/lib/*.ts" }), /export "\.\/\*"/);
  assert.match(with_({ "./t": { types: "./src/lib/t.ts" } }), /export "\.\/t"/);
  assert.match(with_({ ".": "./dist/index.js" }), /export "\."/);
  assert.equal(with_({ ".": "./src/lib/index.ts" }), "");
});
test(
  "start: in source mode the Tailwind 4 app's development server alone starts with the written source config",
  { timeout: 30_000 },
  async () => {
    // Each fake development server writes its arguments into its own folder before it listens
    const record = `require("node:fs").writeFileSync("dev-args", JSON.stringify(process.argv.slice(2))); ${GOOD.dev}`;
    const copy = fake({
      dev: record,
      prod: GOOD.prod,
      plain: { dev: record, prod: GOOD.prod },
    });
    const ports = await freePorts();
    const started = await start(copy, ports, 5000, undefined, [], ROOT);
    assert.ok(
      typeof started !== "string",
      `the servers did not start: ${typeof started === "string" ? started : ""}`,
    );
    after(() => started.stop());
    const args = (dir: string): string[] =>
      JSON.parse(readFileSync(join(dir, "dev-args"), "utf8")) as string[];
    assert.deepEqual(args(copy).slice(-2), ["--config", SOURCE_CONFIG]);
    assert.ok(!args(join(copy, "plain")).includes("--config"));
    // The written config, loaded against a stub vite and app config: the app's own kept, the aliases, one Svelte,
    // the package left out of pre-bundling, src/lib served beside Vite's own allowance
    mkdirSync(join(copy, "node_modules", "vite"));
    writeFileSync(
      join(copy, "node_modules", "vite", "package.json"),
      '{"name":"vite","type":"module","main":"index.js"}',
    );
    writeFileSync(
      join(copy, "node_modules", "vite", "index.js"),
      "export const mergeConfig = (a, b) => ({ ...a, ...b });\nexport const searchForWorkspaceRoot = (d) => `ws:${d}`;\n",
    );
    writeFileSync(
      join(copy, "vite.config.js"),
      'export default { plugins: ["app"] };\n',
    );
    const config = (
      (await import(pathToFileURL(join(copy, SOURCE_CONFIG)).href)) as {
        default: {
          plugins: string[];
          resolve: {
            alias: { find: RegExp; replacement: string }[];
            dedupe: string[];
          };
          optimizeDeps: { exclude: string[] };
          server: { fs: { allow: string[] } };
        };
      }
    ).default;
    assert.deepEqual(config.plugins, ["app"]);
    assert.equal(
      config.resolve.alias.find((a) => a.find.test("@coding_doc/sveltedt"))
        ?.replacement,
      join(ROOT, "src/lib/index.ts"),
    );
    assert.deepEqual(config.resolve.dedupe, ["svelte"]);
    assert.deepEqual(config.optimizeDeps.exclude, ["@coding_doc/sveltedt"]);
    assert.deepEqual(config.server.fs.allow, [
      `ws:${process.cwd()}`,
      join(ROOT, "src", "lib"),
    ]);
    started.stop();
  },
);
test(
  "start: a development server that exits, a production server that exits, and one that never answers are could not start",
  { timeout: 30_000 },
  async () => {
    const failed = async (opts: typeof GOOD, ms: number): Promise<string> => {
      const ports = await freePorts();
      const r = await start(fake(opts), ports, ms);
      if (typeof r !== "string") r.stop(); // a start that should have failed must not hold the run open
      assert.equal(typeof r, "string");
      assert.ok(await allClosed(ports), "a failed start left a server");
      return r as string;
    };
    assert.equal(
      await failed({ ...GOOD, dev: "process.exit(1);" }, 5000),
      "the development server exited with 1",
    );
    assert.equal(
      await failed({ ...GOOD, prod: "process.exit(1);" }, 5000),
      "the production server exited with 1",
    );
    // The routes are asked for once before the tests start, so the first browser does not pay the dev server's compile
    const half = `import("node:http").then((h) => h.createServer((q, r) => { r.statusCode = q.url === "/mismatch" ? 500 : 200; r.end("x"); }).listen(Number(process.argv[process.argv.indexOf("--port") + 1]), "127.0.0.1"));`;
    assert.equal(
      await failed({ ...GOOD, dev: half }, 600),
      "the development server did not answer within 0.6 s",
    );
    // Margin for a loaded runner: ms is per wait, and the fake dev server must answer inside it before prod starts
    assert.equal(
      await failed({ ...GOOD, prod: LISTEN("process.env.PORT", 60_000) }, 5000),
      "the production server did not answer within 5 s",
    );
  },
);
test("the real consumer's app.css holds the line the development server's copy goes without", () => {
  const css = readFileSync(
    join(HERE, "..", "consumer", "src", "app.css"),
    "utf8",
  );
  assert.ok(css.includes(IMPORT));
});
test("CON-53: the failure plant puts a branch on the cookie sdt-fail before the route's own code, and refuses a route without the handler head", () => {
  const planted = withFailures(ROUTE);
  assert.ok(planted?.includes("sdt-fail="));
  assert.ok(planted?.includes("sdt-secret-body"));
  assert.ok(planted?.endsWith("  return json({});\n};\n"));
  assert.ok(
    planted !== undefined &&
      planted.indexOf("sdt-fail=") > planted.indexOf("GET"),
  );
  assert.equal(withFailures("export const GET = () => json({});\n"), undefined);
});
test("CON-53: start plants the failure branch into the copy's orders route, and a copy whose route lacks the handler head starts no server", async () => {
  const copy = fake(GOOD);
  const ports = await freePorts();
  const started = await start(copy, ports, 5000);
  assert.ok(
    typeof started !== "string",
    typeof started === "string" ? started : "",
  );
  after(() => started.stop());
  assert.equal(readFileSync(ROUTE_FILE(copy), "utf8"), withFailures(ROUTE));
  const bare = fake(GOOD);
  writeFileSync(ROUTE_FILE(bare), "export const GET = () => json({});\n");
  const others = await freePorts();
  assert.equal(
    await start(bare, others, 5000),
    "the copy's orders route does not hold the handler head that the failure plant follows",
  );
  assert.ok(await closed(others.dev), "a server was started");
});
test("CON-53: the repository's orders route and the guide hold no sdt-fail: the plant exists only in the development server's copy", () => {
  for (const file of [
    join("consumer", "src", "routes", "connection", "orders", "+server.ts"),
    join("docs", "guides", "connect-a-server.md"),
  ])
    assert.ok(
      !readFileSync(join(HERE, "..", file), "utf8").includes("sdt-fail"),
      file,
    );
  assert.ok(
    readFileSync(
      join(
        HERE,
        "..",
        "consumer",
        "src",
        "routes",
        "connection",
        "orders",
        "+server.ts",
      ),
      "utf8",
    ).includes(ORDERS_HEAD),
    "the repository's route holds the handler head that the plant follows",
  );
});
test("start: a copy whose app.css lacks the stylesheet import starts no server", async () => {
  const copy = fake(GOOD);
  writeFileSync(join(copy, "src", "app.css"), TAILWIND);
  const ports = await freePorts();
  assert.equal(
    await start(copy, ports, 5000),
    "the copy's src/app.css does not import the package's stylesheet",
  );
  assert.ok(await closed(ports.dev), "a server was started");
});
test(
  "start: the Tailwind 4 app's production server is started only after every other server answers, so Playwright's wait on 4174 covers them all",
  { timeout: 30_000 },
  async () => {
    const stamp = (name: string): string =>
      `require("node:fs").writeFileSync("${name}", String(Date.now()));`;
    // Each plain fake stamps a file named after its folder, beside the copy's root: plain, plain-control
    const own = `require("node:fs").writeFileSync("../" + require("node:path").basename(process.cwd()) + "-up", String(Date.now()));`;
    const copy = fake({
      dev: `setTimeout(() => { ${stamp("dev-up")} ${GOOD.dev} }, 500);`,
      prod: `${stamp("prod-up")} ${GOOD.prod}`,
      plain: {
        dev: `setTimeout(() => { ${stamp("../plain-dev-up")} ${GOOD.dev} }, 300);`,
        prod: `setTimeout(() => { ${own} ${GOOD.prod} }, 300);`,
      },
    });
    const ports = await freePorts();
    const started = await start(copy, ports, 5000);
    assert.ok(
      typeof started !== "string",
      `the servers did not start: ${typeof started === "string" ? started : ""}`,
    );
    after(() => started.stop());
    const at = (name: string): number =>
      Number(readFileSync(join(copy, name), "utf8"));
    for (const other of [
      "dev-up",
      "plain-dev-up",
      "plain-up",
      "plain-control-up",
      "bootstrap-up",
    ])
      assert.ok(at("prod-up") >= at(other), other);
  },
);
test(
  "start: the plain app's servers and the control answer; the plain layout goes without its import; the control is the plain app with its import, without the allowance, with /second and /canary, built",
  { timeout: 30_000 },
  async () => {
    const copy = fake(GOOD);
    const ports = await freePorts();
    const started = await start(copy, ports, 5000);
    assert.ok(
      typeof started !== "string",
      `the servers did not start: ${typeof started === "string" ? started : ""}`,
    );
    after(() => started.stop());
    // Each fake answers with its folder and kind, so each port is shown to be its own server
    const body = async (port: number): Promise<string> =>
      (await fetch(`http://127.0.0.1:${port}/`)).text();
    assert.equal(await body(ports.plainProd), "plain prod");
    assert.equal(await body(ports.plainDev), "plain dev");
    assert.equal(await body(ports.control), "plain-control prod");
    assert.equal(await body(ports.bootstrap), "bootstrap prod");
    const read = (...path: string[]): string =>
      readFileSync(join(copy, ...path), "utf8");
    assert.equal(
      read("plain", "src", "routes", "+layout.svelte"),
      LAYOUT.replace(PLAIN_IMPORT, ""),
    );
    const control = ["plain-control"];
    assert.equal(read(...control, "src", "routes", "+layout.svelte"), LAYOUT);
    const config = read(...control, "vite.config.js");
    assert.ok(!ALLOWANCE.test(config) && !config.includes("style-src-attr"));
    assert.ok(config.includes('"style-src": ["self"]'));
    assert.equal(
      read(...control, "src", "routes", "second", "+page.svelte"),
      SECOND,
    );
    assert.equal(
      read(...control, "src", "routes", "canary", "+page.svelte"),
      CANARY,
    );
    assert.ok(existsSync(join(copy, ...control, "build", "index.js")));
    // What the build saw: the route planted and the allowance gone before it ran
    assert.equal(
      read(...control, "built-with"),
      "second, canary, no allowance",
    );
  },
);
test(
  "start: a control whose plain files cannot be copied, or whose vite cannot be started, starts no server and says why",
  { timeout: 30_000 },
  async () => {
    const rows: [string, (copy: string) => void, RegExp][] = [
      [
        "no static folder",
        (copy) => rmSync(join(copy, "plain", "static"), { recursive: true }),
        /^the control could not be made: .*ENOENT/,
      ],
      [
        "no vite",
        (copy) => rmSync(join(copy, "plain", "node_modules", ".bin", "vite")),
        /^the control's build exited .*ENOENT/,
      ],
    ];
    for (const [name, plant, message] of rows) {
      const copy = fake(GOOD);
      plant(copy);
      const ports = await freePorts();
      const r = await start(copy, ports, 5000);
      if (typeof r !== "string") r.stop();
      assert.equal(typeof r, "string", name);
      assert.match(r as string, message, name);
      assert.ok(await allClosed(ports), `${name}: a server was started`);
    }
  },
);
test(
  "start: a port that already answers before its server starts is could not start, and the servers launched before it end",
  { timeout: 30_000 },
  async () => {
    const ports = await freePorts();
    const held = createHttpServer((_, r) => r.end("other")).listen(
      ports.plainProd,
      "127.0.0.1",
    );
    after(() => held.close());
    await new Promise((r) => held.once("listening", r));
    const r = await start(fake(GOOD), ports, 5000);
    if (typeof r !== "string") r.stop();
    assert.equal(
      r,
      `the plain production server's port already answers: another process holds ${ports.plainProd}`,
    );
    held.close();
    assert.ok(await allClosed(ports), "a server was left");
  },
);
test(
  "start: a server that answered and then ended while a later one started is a failed start",
  { timeout: 30_000 },
  async () => {
    const ports = await freePorts();
    const r = await start(
      fake({
        ...GOOD,
        plain: {
          // The plain development server answers, then ends while the slower production servers start
          dev: `${GOOD.dev} setTimeout(() => process.exit(5), 300);`,
          prod: LISTEN("process.env.PORT", 800),
        },
      }),
      ports,
      5000,
    );
    if (typeof r !== "string") r.stop();
    assert.equal(r, "the plain development server exited with 5");
    assert.ok(await allClosed(ports), "a server was left");
  },
);
test(
  "start: the caller's list holds each server as it starts, so a stop during start-up ends them",
  { timeout: 30_000 },
  async () => {
    const ports = await freePorts();
    const launched: ChildProcess[] = [];
    // The last server never answers 200, so start waits while the others run; it is launched, held, as the last one
    const all = Object.keys(ports).length;
    const pending = start(
      fake({ ...GOOD, prod: HELD("process.env.PORT", "prod-bound") }),
      ports,
      10_000,
      undefined,
      launched,
    );
    for (let i = 0; i < 100 && launched.length < all; i++)
      await new Promise((r) => setTimeout(r, 100));
    assert.equal(launched.length, all);
    for (const child of launched) child.kill();
    const r = await pending;
    assert.equal(typeof r, "string");
    assert.ok(await allClosed(ports), "a server was left");
  },
);
test("the real plain app's layout and policy configuration hold the import and the allowance that the copies go without", () => {
  const plain = join(HERE, "..", "consumer", "plain");
  assert.ok(
    readFileSync(
      join(plain, "src", "routes", "+layout.svelte"),
      "utf8",
    ).includes(PLAIN_IMPORT),
  );
  const config = readFileSync(join(plain, "vite.config.js"), "utf8");
  assert.match(config, ALLOWANCE);
  // The entry removed, the rest of the policy stays
  assert.ok(config.replace(ALLOWANCE, "").includes('"style-src": ["self"]'));
});
test("start: a plain layout without the import, a plain configuration without the allowance, or a control that does not build starts no server", async () => {
  const rows: [string, (copy: string) => void, string][] = [
    [
      "layout",
      (copy) =>
        writeFileSync(
          join(copy, "plain", "src", "routes", "+layout.svelte"),
          "<p></p>\n",
        ),
      "the plain app's root layout does not import the package's stylesheet",
    ],
    [
      "config",
      (copy) =>
        writeFileSync(
          join(copy, "plain", "vite.config.js"),
          "export default {};\n",
        ),
      "the plain app's vite.config.js holds no style-src-attr entry",
    ],
    [
      "build",
      (copy) =>
        writeFileSync(
          join(copy, "plain", "node_modules", ".bin", "vite"),
          "#!/bin/sh\nexit 1\n",
        ),
      "the control's build exited 1",
    ],
  ];
  for (const [name, plant, message] of rows) {
    const copy = fake(GOOD);
    plant(copy);
    const ports = await freePorts();
    assert.equal(await start(copy, ports, 5000), message, name);
    assert.ok(await allClosed(ports), `${name}: a server was started`);
  }
});
// The text of `file` once it holds every one of `parts` (polled for 3 s: pipe data can trail the HTTP answer), else what
// it holds; "" while there is no such file
async function holds(file: string, parts: string[]): Promise<string> {
  let text = "";
  for (let i = 0; i < 30; i++) {
    text = existsSync(file) ? readFileSync(file, "utf8") : "";
    if (parts.every((p) => text.includes(p))) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return text;
}
test(
  "start: both servers' lines go to the log, timed and with the copy's path replaced, and a stale log is emptied",
  { timeout: 30_000 },
  async () => {
    const copy = fake({
      dev: `console.log("dev at " + process.cwd() + " via " + process.argv[1]); console.error("dev warning"); ${GOOD.dev}`,
      prod: `console.log("prod up"); ${GOOD.prod}`,
    });
    const logs = mkdtempSync(join(tmpdir(), "serve-log-"));
    after(() => rmSync(logs, { recursive: true, force: true }));
    // A folder that does not exist yet, and a log that holds an earlier run
    const log = join(logs, "new", "consumer-serve.log");
    const stale = join(logs, "stale", "consumer-serve.log");
    mkdirSync(join(logs, "stale"));
    writeFileSync(stale, "earlier run\n");
    const ports = await freePorts();
    const started = await start(copy, ports, 5000, log);
    assert.ok(
      typeof started !== "string",
      `the servers did not start: ${typeof started === "string" ? started : ""}`,
    );
    after(() => started.stop());
    const text = await holds(log, ["dev warning", "prod up", "dev at"]);
    started.stop();
    const line = (name: string, said: string): RegExp =>
      new RegExp(`^\\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z ${name}: ${said}$`, "m");
    assert.match(
      text,
      line(
        "the development server",
        "dev at <copy> via <copy>/node_modules/\\.bin/vite",
      ),
    );
    assert.match(text, line("the development server", "dev warning"));
    assert.match(text, line("the production server", "prod up"));
    assert.ok(!text.includes(copy), "the log holds the copy's path");
    assert.ok(
      !text.includes(realpathSync(copy)),
      "the log holds the copy's real path",
    );
    // Another run empties the log it finds
    const again = await start(fake(GOOD), await freePorts(), 5000, stale);
    assert.ok(
      typeof again !== "string",
      `the servers did not start: ${typeof again === "string" ? again : ""}`,
    );
    after(() => again.stop());
    again.stop();
    assert.ok(
      !readFileSync(stale, "utf8").includes("earlier run"),
      "the log of an earlier run is still there",
    );
  },
);
test(
  "start: why a server failed is in the message: its output, a missing binary, a kill by signal",
  { timeout: 30_000 },
  async () => {
    const failed = async (
      opts: typeof GOOD,
      ms = 5000,
      bare = false,
    ): Promise<string> => {
      const copy = fake(opts);
      if (bare) rmSync(join(copy, "node_modules", ".bin", "vite"));
      const r = await start(copy, await freePorts(), ms);
      if (typeof r !== "string") r.stop();
      assert.equal(typeof r, "string");
      return r as string;
    };
    assert.equal(
      await failed({ ...GOOD, dev: 'console.error("boom"); process.exit(1);' }),
      "the development server exited with 1: boom",
    );
    assert.match(
      await failed(GOOD, 5000, true),
      /^the development server could not be started: /,
    );
    assert.equal(
      await failed({ ...GOOD, dev: 'process.kill(process.pid, "SIGKILL");' }),
      "the development server exited with SIGKILL",
    );
  },
);
test(
  "start: a server that dies after both answered is reported by `died`",
  { timeout: 30_000 },
  async () => {
    const copy = fake({
      ...GOOD,
      // Margin for a loaded runner: it dies at 3 s so prod is surely ready first
      prod: `${LISTEN("process.env.PORT", 0)} setTimeout(() => process.exit(7), 3000);`,
    });
    const started = await start(copy, await freePorts(), 5000);
    assert.ok(
      typeof started !== "string",
      `the servers did not start: ${typeof started === "string" ? started : ""}`,
    );
    after(() => started.stop());
    assert.equal(await started.died, "the production server exited with 7");
  },
);
test(
  "start: a log that cannot be written does not end the servers it observes",
  { timeout: 30_000 },
  async () => {
    const logs = mkdtempSync(join(tmpdir(), "serve-log-"));
    after(() => rmSync(logs, { recursive: true, force: true }));
    const log = join(logs, "consumer-serve.log");
    const said = mock.method(console, "error", () => undefined);
    after(() => said.mock.restore());
    const copy = fake({
      ...GOOD,
      // A line every 200 ms until the fake ends: some append lands after the swap however long start took
      dev: `${GOOD.dev} setInterval(() => console.log("late"), 200);`,
    });
    const started = await start(copy, await freePorts(), 5000, log);
    assert.ok(
      typeof started !== "string",
      `the servers did not start: ${typeof started === "string" ? started : ""}`,
    );
    after(() => started.stop());
    // A directory in the log's place: the next append fails
    rmSync(log);
    mkdirSync(log);
    const outcome = await Promise.race([
      started.died,
      new Promise<string>((r) => setTimeout(() => r("alive"), 2500)),
    ]);
    assert.equal(outcome, "alive");
    // Skipped, but not silently
    assert.ok(
      said.mock.calls.some((c) =>
        String(c.arguments[0]).includes("the log was not written"),
      ),
    );
  },
);
// "up" once `file` holds it while `child` still runs, else what `child` printed once it ended (start()'s reason). No
// fixed limit: before the fake binds, the child's node starts, start() plants its files and launches every server
// before it one by one, each a node start; beside 48 CPU spinners the prod row's bind took 2.9 to 4.1 s (#1000).
// Bounded by start()'s own limit, which ends the child, and the test's timeout. A child that has ended fails even with
// the stamp: start() then freed the ports itself, and the test's stop would prove nothing
async function bound(file: string, child: ChildProcess): Promise<string> {
  let said = "";
  child.stdout?.on("data", (d) => (said += d));
  child.stderr?.on("data", (d) => (said += d));
  for (;;) {
    if (child.exitCode !== null || child.signalCode !== null)
      return `start() ended: ${said.trim()}`;
    if (existsSync(file) && readFileSync(file, "utf8") === "up") return "up";
    await new Promise((r) => setTimeout(r, 100));
  }
}
test(
  "start: a test's stop ends the servers that start() has launched while it still waits, so a stop during start-up frees the ports it had bound",
  { timeout: 30_000 },
  async () => {
    const dev = HELD(
      'process.argv[process.argv.indexOf("--port") + 1]',
      "dev-bound",
    );
    const prod = HELD("process.env.PORT", "prod-bound");
    const rows = [
      { name: "dev", opts: { dev, prod: GOOD.prod }, stamp: "dev-bound" },
      { name: "prod", opts: { dev: GOOD.dev, prod }, stamp: "prod-bound" },
    ];
    for (const { name, opts, stamp } of rows) {
      const copy = fake(opts);
      const ports = await freePorts();
      const url = pathToFileURL(join(HERE, "consumer-serve.ts")).href;
      const child = spawnGroup(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `import { start } from "${url}"; const r = await start(${JSON.stringify(copy)}, ${JSON.stringify(ports)}, 15000); if (typeof r === "string") console.log(r);`,
        ],
        { stdio: ["ignore", "pipe", "pipe"] },
      );
      after(() => stop(child));
      assert.equal(
        await bound(join(copy, stamp), child),
        "up",
        `${name}: the fake did not bind while start() ran`,
      );
      await stop(child);
      assert.ok(await allClosed(ports), `${name}: a listener is left`);
    }
  },
);
test(
  "the program: SIGTERM after both servers answer ends them and removes the copy",
  { timeout: 120_000 },
  async () => {
    const mine = mkdtempSync(join(tmpdir(), "serve-tmp-"));
    const began = Date.now();
    const child = spawnGroup(
      process.execPath,
      [join(HERE, "consumer-serve.ts")],
      {
        env: { ...process.env, TMPDIR: mine },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const code = new Promise<number | null>((r) => child.on("close", r));
    // node:test runs `after` hooks in registration order, and a throwing hook skips the later ones (rmSync can throw
    // ENOTEMPTY while the servers still write), so this hook comes before the folder's: `stop` ends the program's whole
    // group, the servers included
    after(() => stop(child));
    after(() => rmSync(mine, { recursive: true, force: true }));
    await readyLine(child, "The consumer:");
    // Both servers' lines are in the log under the repository's test-results (a later Playwright run empties that folder)
    const log = join(HERE, "..", "test-results", "consumer-serve.log");
    const text = await holds(log, [
      "the development server: ",
      "the production server: ",
      "the plain development server: ",
      "the plain production server: ",
      "the Bootstrap production server: ",
      "the control server: ",
    ]);
    child.kill("SIGTERM");
    assert.equal(await code, 0);
    // Written by this run: a log left by an earlier run would hold the same lines
    assert.ok(statSync(log).mtimeMs >= began, "the log is not this run's");
    assert.match(text, /^\S+ the development server: /m);
    assert.match(text, /^\S+ the production server: /m);
    assert.deepEqual(
      readdirSync(mine).filter((n) => n.startsWith("consumer-serve-")),
      [],
    );
    assert.match(text, /^\S+ the plain development server: /m);
    assert.match(text, /^\S+ the plain production server: /m);
    assert.match(text, /^\S+ the control server: /m);
    assert.match(text, /^\S+ the Bootstrap production server: /m);
    assert.equal(PORTS.bootstrap, 4179);
    // Every server ended with the program, so the next run finds its ports free
    for (const port of Object.values(PORTS))
      await assert.rejects(fetch(`http://127.0.0.1:${port}/`), String(port));
  },
);
test(
  "the program: an unknown argument is exit 2; a root it cannot prepare ends before its ready line, at once, with exit 3 and its output",
  { timeout: 10_000 },
  async () => {
    const usage = spawnSync(process.execPath, [
      join(HERE, "consumer-serve.ts"),
      "--nope",
    ]);
    assert.equal(usage.status, 2);
    const empty = mkdtempSync(join(tmpdir(), "serve-root-"));
    after(() => rmSync(empty, { recursive: true, force: true }));
    const began = Date.now();
    const child = spawnGroup(
      process.execPath,
      [join(HERE, "consumer-serve.ts"), "--root", empty],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    after(() => stop(child));
    await assert.rejects(
      readyLine(child, "The consumer:"),
      /exit 3\)[\s\S]*COULD NOT CHECK consumer-serve: svelte-package exited/,
    );
    assert.ok(
      Date.now() - began < 5000,
      "the program's end was not seen at once",
    );
  },
);
