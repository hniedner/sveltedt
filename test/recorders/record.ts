// The recorder of PRD-W11's backend fixture sets, run by hand, never in CI: it drives the one pinned DataTables client
// (CLIENT below, fetched from the npm registry and checked against its integrity) on test/recorders/page.html, served
// at the backend's origin, and writes what the client sent and the backend answered to
// test/fixtures/backends/<backend>.json, which src/lib/connection/fixtures.test.ts replays. A recording, with Podman:
//   node test/recorders/rows.ts test/recorders/<backend>
//   podman build -t sveltedt-<backend> test/recorders/<backend>
//   podman run --rm -d -p 127.0.0.1:8080:8080 --name sveltedt-<backend> sveltedt-<backend>
//   node test/recorders/record.ts <backend> [origin, default http://localhost:8080]
//   podman stop sveltedt-<backend>
//   pnpm exec prettier --write test/fixtures/backends/<backend>.json
// The backend's test/recorders/<backend>/backend.json describes it: its name, version (which its build must pin),
// licence and notice, the keys it reads (in its form's key syntax), `ajax` (its route), `form` ("json" for a backend
// that reads only a JSON body), the error state and any states of its own, its limits (`limits`: by state, what of the
// helper's request it does not read and what an adopter does about it), and for a build that pins only some packages
// `versions`, the route that answers what it resolved. Each state opens the page afresh with the client's initial
// options in the address's fragment, so every request is the client's first (draw 1) and its answer can be replayed
// alone. The request is kept as sent (the query string, or the body of a POST) less jQuery's `_` cache-buster, a time
// stamp; no request or answer headers, hosts or paths are kept (the set's `runtime` is the answer's `X-Powered-By` or
// `Server`, the pinned image's server).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { chromium, type BrowserContext } from "@playwright/test";
import type { ConnectionQuery } from "../../src/lib/connection/index.ts";

const [backend, origin = "http://localhost:8080"] = process.argv.slice(2);
if (backend === undefined)
  throw new Error("usage: record.ts <backend> [origin]");
const root = join(import.meta.dirname, "../..");
const folder = join(root, "test/recorders", backend);
const described = JSON.parse(
  readFileSync(join(folder, "backend.json"), "utf8"),
) as {
  version: string;
  ajax: string;
  // The request form the backend reads: "json" for a JSON body in a POST; the bracketed query string when not given
  form?: "json";
  // The route that answers the version of each package the build resolved, for a backend whose build pins only some
  versions?: string;
  // By state, what of the helper's request the backend does not read and what an adopter does about it
  limits?: Record<string, string>;
  error: { client: object; query?: Partial<ConnectionQuery> };
  states?: { state: string; client: object; query: Partial<ConnectionQuery> }[];
};
const containerfile = readFileSync(join(folder, "Containerfile"), "utf8");
// The version must be pinned in the backend's build: in its Containerfile or a file the Containerfile copies (the
// folder's own files; an application's subfolders hold its code, not its pins)
const version = new RegExp(
  `(^|[^\\w.])${described.version.replaceAll(".", "\\.")}($|[^\\w.])`,
  "m",
);
const pinned = readdirSync(folder, { withFileTypes: true })
  .filter(
    (entry) =>
      entry.isFile() &&
      entry.name !== "rows.json" &&
      entry.name !== "backend.json",
  )
  .some((entry) =>
    version.test(readFileSync(join(folder, entry.name), "utf8")),
  );
if (!pinned)
  throw new Error(
    `${backend}'s build does not pin version ${described.version}`,
  );
// The image the backend runs in: the Containerfile's last FROM (a build stage may come before it)
const image = [...containerfile.matchAll(/^FROM (\S+)/gm)].at(-1)?.[1];
if (image === undefined) throw new Error("no FROM image in the Containerfile");

// The one pinned DataTables client (PRD-W11: 2.3 or later): each package's version, the npm registry's integrity of
// its tarball, and the file of it the page loads
const CLIENT = {
  "datatables.net": {
    version: "2.3.8",
    integrity:
      "sha512-uhViowhlDlheAuo5a8TrkQqADsjrtGeOyvrigvr4t0+K3MyAWqClORXWAYIcN9VLX6iIX0C8O9gwJNd01hITRg==",
    file: "package/js/dataTables.min.js",
  },
  jquery: {
    version: "3.7.1",
    integrity:
      "sha512-m4avr8yL8kmFN8psrbFFFmB/If14iN5o9nw/NgnnM+kybDJpRsAynV2BsfpTYrTRysYUdADVD7CkUUizgkpLfg==",
    file: "package/dist/jquery.min.js",
  },
};

// The file `file` of the package's tarball, once the tarball matches its integrity: the tar entries are read in turn,
// each a 512-byte header (the name in its first 100 bytes, the size in octal at 124) and the content in 512-byte blocks
async function clientFile(
  name: string,
  { version, integrity, file }: (typeof CLIENT)[keyof typeof CLIENT],
): Promise<Buffer> {
  const response = await fetch(
    `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`,
  );
  if (!response.ok) throw new Error(`${name}@${version}: ${response.status}`);
  const tarball = Buffer.from(await response.arrayBuffer());
  const digest = createHash("sha512").update(tarball).digest("base64");
  if (`sha512-${digest}` !== integrity)
    throw new Error(`${name}@${version} does not match its integrity`);
  const tar = gunzipSync(tarball);
  for (let at = 0; at + 512 <= tar.length;) {
    const entry = tar.toString("utf8", at, at + 100).replace(/\0.*$/s, "");
    const size = parseInt(tar.toString("utf8", at + 124, at + 136), 8) || 0;
    if (entry === file) return tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`${name}@${version} has no ${file}`);
}

// A browser context that serves the page and the client at the backend's origin; every other request goes to it
async function served(context: BrowserContext): Promise<void> {
  const files = {
    "/page.html": readFileSync(join(import.meta.dirname, "page.html")),
    "/datatables.js": await clientFile(
      "datatables.net",
      CLIENT["datatables.net"],
    ),
    "/jquery.js": await clientFile("jquery", CLIENT.jquery),
  };
  for (const [path, body] of Object.entries(files))
    await context.route(`${origin}${path}`, (route) =>
      route.fulfill({
        body,
        contentType: path.endsWith(".html") ? "text/html" : "text/javascript",
      }),
    );
}

// The six people columns of the page, each served by the table column of the same id
const COLUMNS = ["name", "position", "office", "age", "start", "salary"].map(
  (data) => ({ data, id: data }),
);
const query = (fields: Partial<ConnectionQuery> = {}): ConnectionQuery => ({
  sort: [{ id: "name", direction: "asc" }],
  filters: {},
  search: "",
  offset: 0,
  limit: 10,
  ...fields,
});
// Each state as the client's initial options and as the helper's query, which must send the same request
const STATES = [
  { state: "first page", client: {}, query: query() },
  {
    state: "a sort",
    client: { order: [[1, "desc"]] },
    query: query({ sort: [{ id: "position", direction: "desc" }] }),
  },
  {
    state: "a column search",
    client: { searchCols: [null, null, { search: "New York" }] },
    query: query({ filters: { office: { kind: "text", text: "New York" } } }),
  },
  {
    state: "a global search",
    client: { search: { search: "chen" } },
    query: query({ search: "chen" }),
  },
  {
    state: "an error",
    client: described.error.client,
    query: query(described.error.query),
  },
  ...(described.states ?? []).map((s) => ({ ...s, query: query(s.query) })),
];

// The client's first request on a page of its own opened with `client` (on one page, an address that differs only in
// its fragment would not load the page again), and the answer, with the server it names as `server`
async function exchange(context: BrowserContext, client: object) {
  const page = await context.newPage();
  const answer = page.waitForResponse(
    (response) => response.request().resourceType() === "xhr",
  );
  const options = {
    ajax: described.ajax,
    json: described.form === "json",
    ...client,
  };
  await page.goto(
    `${origin}/page.html#${encodeURIComponent(JSON.stringify(options))}`,
  );
  const response = await answer;
  const request = response.request();
  const sent =
    request.method() === "GET"
      ? new URL(request.url()).search
          .slice(1)
          .split("&")
          .filter((pair) => !pair.startsWith("_="))
          .join("&")
      : (request.postData() ?? "");
  const headers = await response.allHeaders();
  const seen = {
    method: request.method(),
    request: sent,
    status: response.status(),
    body: JSON.parse(await response.text()) as unknown,
    server: headers["x-powered-by"] ?? headers.server,
  };
  await page.close();
  return seen;
}

// The resolved versions a backend's route answers, by package: an answer that is not 200 or not a map of strings
// stops the recording rather than being written into the set
async function versionsOf(url: string): Promise<Record<string, string>> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${String(response.status)}`);
  const versions: unknown = await response.json();
  if (
    typeof versions !== "object" ||
    versions === null ||
    !Object.values(versions).every((v) => typeof v === "string")
  )
    throw new Error(`${url} answers no map of versions`);
  return versions as Record<string, string>;
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  await served(context);
  const exchanges = [];
  let runtime: string | undefined;
  for (const { state, client, query } of STATES) {
    const { server, ...seen } = await exchange(context, client);
    runtime ??= server;
    exchanges.push({ state, client, query, ...seen });
  }
  const resolved =
    described.versions === undefined
      ? undefined
      : await versionsOf(`${origin}${described.versions}`);
  const set = {
    about: `${backend}'s answers to the pinned DataTables client (PRD-W11), recorded by test/recorders/record.ts over PRD-W3's first 1,000 synthetic rows; each request is the client's first on a fresh page, as sent less jQuery's \`_\` time stamp, and each answer is the status and body the backend returned.`,
    ...described,
    image,
    runtime,
    resolved,
    client: {
      datatables: CLIENT["datatables.net"].version,
      jquery: CLIENT.jquery.version,
    },
    columns: COLUMNS,
    exchanges,
  };
  writeFileSync(
    join(root, "test/fixtures/backends", `${backend}.json`),
    `${JSON.stringify(set, null, 2)}\n`,
  );
} finally {
  await browser.close();
}
