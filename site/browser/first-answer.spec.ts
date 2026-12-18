// The consumer's firstAnswer (spec/package.md CON-53, its contract check): each failure of the orders route gives no
// answer and one log line that names the kind of failure, never the body or an address. No page, as for
// url-query.spec.ts: Playwright's loader runs the consumer's module, which the consumer's own check types (CON-09).
import { expect, test } from "@playwright/test";

const { firstAnswer } = (await import(
  new URL("../../consumer/src/lib/first-answer.ts", import.meta.url).href
)) as {
  firstAnswer: (
    fetch: typeof globalThis.fetch,
    request: URLSearchParams,
  ) => Promise<Record<string, unknown> | undefined>;
};

const SECRET = "sdt-secret";
const answering =
  (response: () => Response): typeof globalThis.fetch =>
  () =>
    Promise.resolve(response());
// A fetch error as Node's fetch gives one: its message repeats the address, its cause carries the system's code
const refused = new TypeError(
  `fetch failed for https://user:${SECRET}@backend.example/orders?token=${SECRET}`,
  { cause: Object.assign(new Error(SECRET), { code: "ECONNREFUSED" }) },
);

const FAILURES: [string, typeof globalThis.fetch, string][] = [
  [
    "an error status",
    answering(() => new Response(SECRET, { status: 503 })),
    "The first page was not loaded: the orders route answered 503.",
  ],
  [
    "a thrown fetch",
    () => Promise.reject(refused),
    "The first page was not loaded: the request to the orders route failed (TypeError ECONNREFUSED).",
  ],
  [
    "a body that is not JSON",
    answering(() => new Response(SECRET)),
    "The first page was not loaded: the orders route's answer is not JSON.",
  ],
  [
    "a JSON null",
    answering(() => Response.json(null)),
    "The first page was not loaded: the orders route's answer is not an object.",
  ],
  [
    "a JSON list",
    answering(() => Response.json([SECRET])),
    "The first page was not loaded: the orders route's answer is not an object.",
  ],
  [
    "an object that is no page",
    answering(() => Response.json({ message: SECRET })),
    "The first page was not loaded: the orders route's answer is not a page of rows.",
  ],
  [
    "a page whose count, as text, is past a safe whole number",
    answering(() =>
      Response.json({
        data: [],
        recordsTotal: "99999999999999999999",
        recordsFiltered: "0",
      }),
    ),
    "The first page was not loaded: the orders route's answer is not a page of rows.",
  ],
  [
    "a page whose count is no count",
    answering(() =>
      Response.json({ data: [], recordsTotal: -1, recordsFiltered: 0 }),
    ),
    "The first page was not loaded: the orders route's answer is not a page of rows.",
  ],
];

// @spec("CON-53")
test.describe("CON-53, firstAnswer", () => {
  for (const [label, fetch, line] of FAILURES)
    test(`${label}: no answer, and one line naming it without the body or the address`, async () => {
      const logged: unknown[][] = [];
      const error = console.error;
      console.error = (...args: unknown[]) => void logged.push(args);
      try {
        await expect(
          firstAnswer(fetch, new URLSearchParams()),
        ).resolves.toBeUndefined();
      } finally {
        console.error = error;
      }
      expect(logged).toEqual([[line]]);
    });

  // Its data and counts go nowhere either, whatever the backend put in them
  test("an error answer is the backend's own failure: it goes to the page, with one line and none of its text", async () => {
    const logged: unknown[][] = [];
    const error = console.error;
    console.error = (...args: unknown[]) => void logged.push(args);
    try {
      await expect(
        firstAnswer(
          answering(() =>
            Response.json({
              error: SECRET,
              errorCode: "E_DOWN",
              data: SECRET,
              recordsTotal: SECRET,
              recordsFiltered: { backend: SECRET },
            }),
          ),
          new URLSearchParams(),
        ),
      ).resolves.toEqual({
        data: [],
        recordsTotal: undefined,
        recordsFiltered: undefined,
        error: true,
        errorCode: "E_DOWN",
      });
    } finally {
      console.error = error;
    }
    expect(logged).toEqual([
      ["The first page is an error answer of the orders route."],
    ]);
  });

  test("an answer that is a page gives the fields the helper reads and logs nothing", async () => {
    const logged: unknown[][] = [];
    const error = console.error;
    console.error = (...args: unknown[]) => void logged.push(args);
    try {
      const body = {
        draw: 1,
        data: [{ id: "o01", name: "Order 01" }],
        recordsTotal: 20,
        recordsFiltered: 1,
        backend: SECRET,
      };
      await expect(
        firstAnswer(
          answering(() => Response.json(body)),
          new URLSearchParams(),
        ),
      ).resolves.toEqual({
        data: body.data,
        recordsTotal: 20,
        recordsFiltered: 1,
        error: false,
        errorCode: undefined,
      });
    } finally {
      console.error = error;
    }
    expect(logged).toEqual([]);
  });
});
