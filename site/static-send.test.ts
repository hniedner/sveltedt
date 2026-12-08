// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createStaticSend, type Exchange } from "./src/static-send.ts";

// The gallery's static data mode (spec/site.md, section 14, GAL-07), over the real answerPeople in Node: it is the
// mode's dependency, so the rows are the handler's own.
const OK = "draw=3&start=0&length=10&search[value]=&search[regex]=false";
const REFUSED = "draw=4&start=0&length=0";

// @spec("GAL-07")
describe("GAL-07: the static data mode records each exchange, resolves a 200 and rejects a 400", () => {
  it("a 200 is recorded with its body and resolves with that body", async () => {
    const recorded: Exchange[] = [];
    const send = createStaticSend((exchange) => recorded.push(exchange));
    const body = (await send({ request: new URLSearchParams(OK) })) as {
      draw: number;
      data: unknown[];
    };
    expect(body).toBeDefined();
    expect(body.draw).toBe(3);
    expect(body.data).toHaveLength(10);
    // One exchange: the query string brackets percent-encoded, as a fetch would send it, and the body resolved
    expect(recorded).toEqual([
      {
        request:
          "draw=3&start=0&length=10&search%5Bvalue%5D=&search%5Bregex%5D=false",
        status: 200,
        body,
      },
    ]);
  });

  it("a 400 is recorded with no body and rejects with an Error naming 400", async () => {
    const recorded: Exchange[] = [];
    const send = createStaticSend((exchange) => recorded.push(exchange));
    const sent = send({ request: new URLSearchParams(REFUSED) });
    await expect(sent).rejects.toBeInstanceOf(Error);
    await expect(sent).rejects.toThrow(/400/);
    // toStrictEqual: an exchange holding a `body` key, even undefined, fails
    expect(recorded).toStrictEqual([{ request: REFUSED, status: 400 }]);
  });
});
