// The consumer's column-state page reads a stored column state field by field (CON-55, its contract
// check). No page: Playwright's loader runs the consumer's module, as for url-query.spec.ts, with the types its export
// promises.
import type { DataTableColumnState } from "@coding_doc/sveltedt";
import { expect, test } from "@playwright/test";

const { read, saver } = (await import(
  new URL("../../consumer/src/lib/column-state.ts", import.meta.url).href
)) as {
  read: (stored: unknown) => DataTableColumnState;
  saver: () => {
    save: (state: DataTableColumnState) => void;
    stop: () => void;
  };
};

const EMPTY = { hidden: [], order: null, widths: {} };
const ROWS: [string, unknown, DataTableColumnState][] = [
  ["undefined", undefined, EMPTY],
  ["null", null, EMPTY],
  ["a string", "x", EMPTY],
  ["a list", [], EMPTY],
  ["fields of the wrong type", { hidden: "a", order: "b", widths: [1] }, EMPTY],
  ["a list holding a number", { hidden: ["a", 1] }, EMPTY],
  [
    "101 hidden ids, of which the last 100 stay, and an order of 101, of which the first 100 do",
    {
      hidden: Array.from({ length: 101 }, (_, i) => `c${i}`),
      order: Array.from({ length: 101 }, (_, i) => `c${i}`),
    },
    {
      ...EMPTY,
      hidden: Array.from({ length: 100 }, (_, i) => `c${i + 1}`),
      order: Array.from({ length: 100 }, (_, i) => `c${i}`),
    },
  ],
  [
    "widths with 101 entries, of which the last 100 stay",
    {
      widths: Object.fromEntries(
        Array.from({ length: 101 }, (_, i) => [`c${i}`, 100]),
      ),
    },
    {
      ...EMPTY,
      widths: Object.fromEntries(
        Array.from({ length: 100 }, (_, i) => [`c${i + 1}`, 100]),
      ),
    },
  ],
  [
    "ids that name no column, and widths that are not finite numbers",
    {
      hidden: ["gone"],
      order: ["gone", "name"],
      widths: { gone: 90, name: "1", code: Number.NaN },
    },
    { hidden: ["gone"], order: ["gone", "name"], widths: { gone: 90 } },
  ],
  // SvelteKit refuses to write an object with that key into the page
  [
    "a width named __proto__",
    JSON.parse('{"widths":{"__proto__":5,"name":90}}'),
    { ...EMPTY, widths: { name: 90 } },
  ],
];

// @spec("CON-55")
test.describe("CON-55, read", () => {
  for (const [name, stored, state] of ROWS)
    test(`read gives each field only where it has its type: ${name}`, () => {
      expect(read(stored)).toEqual(state);
      expect(Object.keys(read(stored).widths ?? {})).toEqual(
        Object.keys(state.widths ?? {}),
      );
    });
});

// The next request would carry the cookie of whoever is signed in by then
test("saver sends the first and the last of a quick series, and after stop neither the one that waits nor a later one", async () => {
  const sent: unknown[] = [];
  const answers: (() => void)[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (_address, init) => {
    sent.push(JSON.parse(init?.body as string));
    return new Promise((resolve) =>
      answers.push(() => resolve(new Response(null, { status: 204 }))),
    );
  };
  const settle = () => new Promise((done) => setTimeout(done));
  try {
    for (const [stops, expected] of [
      [false, ["a", "c"]],
      [true, ["a"]],
    ] as const) {
      sent.length = 0;
      const { save, stop } = saver();
      for (const id of ["a", "b", "c"]) save({ hidden: [id] });
      if (stops) {
        stop();
        save({ hidden: ["d"] });
      }
      answers.pop()?.();
      await settle();
      answers.pop()?.();
      await settle();
      if (stops) save({ hidden: ["e"] });
      expect(sent).toEqual(expected.map((id) => ({ hidden: [id] })));
    }
  } finally {
    globalThis.fetch = original;
  }
});

test("saver goes on after a save that is never answered: after 30 seconds it is logged and the state that waits is sent", async () => {
  const sent: unknown[] = [];
  const logged: unknown[] = [];
  const waits: number[] = [];
  const { fetch } = globalThis;
  const { error } = console;
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  globalThis.fetch = (_address, init) => {
    sent.push(JSON.parse(init?.body as string));
    return new Promise((_resolve, reject) => {
      const { signal } = init ?? {};
      signal?.addEventListener("abort", () => reject(signal.reason as Error));
    });
  };
  console.error = (line: unknown) => void logged.push(line);
  AbortSignal.timeout = (ms) => {
    waits.push(ms);
    return timeout(1);
  };
  try {
    const { save } = saver();
    for (const id of ["a", "b"]) save({ hidden: [id] });
    await expect.poll(() => logged.length).toBe(2);
  } finally {
    globalThis.fetch = fetch;
    console.error = error;
    AbortSignal.timeout = timeout;
  }
  expect(sent).toEqual([{ hidden: ["a"] }, { hidden: ["b"] }]);
  expect(waits).toEqual([30_000, 30_000]);
  expect(logged[0]).toBe("The column state was not saved.");
});

// The hook of the own-server guide, whose answers' headers cannot always be written
const { handle } = (await import(
  new URL("../../consumer/src/hooks.server.ts", import.meta.url).href
)) as {
  handle: (input: {
    event: { cookies: { get: () => string | undefined } };
    resolve: () => Promise<Response>;
  }) => Promise<Response>;
};
for (const [name, status, answer] of [
  ["a redirect", 302, () => Response.redirect("http://localhost/there")],
  [
    "an answer passed on",
    200,
    () => fetch("data:application/json,%7B%22rows%22%3A%5B%5D%7D"),
  ],
  ["an answer without a body", 204, () => new Response(null, { status: 204 })],
] as const)
  test(`a signed-in user's ${name} goes out whole, for no cache to keep`, async () => {
    const ask = async (user: string | undefined) =>
      handle({
        event: { cookies: { get: () => user } },
        resolve: async () => answer(),
      });
    const [open, kept] = [await ask(undefined), await ask("ann")];
    expect(kept.headers.get("cache-control")).toBe("private, no-store");
    expect(open.headers.get("cache-control")).toBeNull();
    expect(kept.status).toBe(status);
    expect(kept.headers.get("location")).toBe(open.headers.get("location"));
    const [whole, sent] = await Promise.all([open.text(), kept.text()]);
    expect(sent).toBe(whole);
  });
