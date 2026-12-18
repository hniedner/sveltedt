// The recorder of PRD-W11's backend fixture sets, run by hand, never in CI: it drives the pinned DataTables client on a
// backend's recording page and writes what the client sent and the backend answered to
// test/fixtures/backends/<backend>.json, which src/lib/connection/fixtures.test.ts replays. A recording, with Podman:
//   node test/recorders/rows.ts test/recorders/<backend>
//   podman build -t sveltedt-<backend> test/recorders/<backend>
//   podman run --rm -d -p 127.0.0.1:8080:8080 --name sveltedt-<backend> sveltedt-<backend>
//   node test/recorders/record.ts <backend> [origin, default http://localhost:8080]
//   podman stop sveltedt-<backend>
//   pnpm exec prettier --write test/fixtures/backends/<backend>.json
// Each state opens the page afresh with the client's initial options in the address's fragment, so every request is
// the client's first (draw 1) and its answer can be replayed alone. The request is kept as sent (the query string, or
// the body of a POST) less jQuery's `_` cache-buster, a time stamp; no request or answer headers, hosts or paths are
// kept (the set's `runtime` is the answer's `X-Powered-By`, the pinned image's server).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import type { ConnectionQuery } from "../../src/lib/connection/index.ts";

const [backend, origin = "http://localhost:8080"] = process.argv.slice(2);
if (backend === undefined)
  throw new Error("usage: record.ts <backend> [origin]");
const root = join(import.meta.dirname, "../..");
const folder = join(root, "test/recorders", backend);
const described = JSON.parse(
  readFileSync(join(folder, "backend.json"), "utf8"),
) as { version: string; error: { client: object } };
const containerfile = readFileSync(join(folder, "Containerfile"), "utf8");
if (!containerfile.includes(described.version))
  throw new Error(
    `the Containerfile does not build version ${described.version}`,
  );
// The value of a pin of the Containerfile: its `FROM` image or an `ARG`
const pin = (pattern: RegExp): string => {
  const value = pattern.exec(containerfile)?.[1];
  if (value === undefined)
    throw new Error(`no ${String(pattern)} in the Containerfile`);
  return value;
};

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
  { state: "an error", client: described.error.client, query: query() },
];

// The client's first request on the page opened with `client`, and the answer, with its `X-Powered-By` as `poweredBy`
async function exchange(page: Page, client: object) {
  const answer = page.waitForResponse(
    (response) => response.request().resourceType() === "xhr",
  );
  await page.goto(
    `${origin}/page.html#${encodeURIComponent(JSON.stringify(client))}`,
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
  return {
    method: request.method(),
    request: sent,
    status: response.status(),
    body: JSON.parse(await response.text()) as unknown,
    poweredBy: (await response.allHeaders())["x-powered-by"],
  };
}

const browser = await chromium.launch();
try {
  const exchanges = [];
  let runtime: string | undefined;
  for (const { state, client, query } of STATES) {
    // A page of its own: on the same page, an address that differs only in its fragment would not load it again
    const page = await browser.newPage();
    const { poweredBy, ...seen } = await exchange(page, client);
    await page.close();
    runtime ??= poweredBy;
    exchanges.push({ state, client, query, ...seen });
  }
  const set = {
    about: `${backend}'s answers to the pinned DataTables client (PRD-W11), recorded by test/recorders/record.ts over PRD-W3's first 1,000 synthetic rows; each request is the client's first on a fresh page, as sent less jQuery's \`_\` time stamp, and each answer is the status and body the backend returned.`,
    ...described,
    image: pin(/^FROM (\S+)/m),
    runtime,
    client: {
      datatables: pin(/^ARG DATATABLES=(\S+)/m),
      jquery: pin(/^ARG JQUERY=(\S+)/m),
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
