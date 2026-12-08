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
    expect(recorded).toHaveLength(1);
    // The query string as URLSearchParams writes it: brackets percent-encoded, as a fetch would send them
    expect(recorded[0]?.request).toBe(new URLSearchParams(OK).toString());
    expect(recorded[0]?.status).toBe(200);
    expect(recorded[0]?.body).toBe(body);
  });

  it("a 400 is recorded with no body and rejects with an Error naming 400", async () => {
    const recorded: Exchange[] = [];
    const send = createStaticSend((exchange) => recorded.push(exchange));
    await expect(
      send({ request: new URLSearchParams(REFUSED) }),
    ).rejects.toThrow(/400/);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.request).toBe(REFUSED);
    expect(recorded[0]?.status).toBe(400);
    expect(recorded[0]?.body).toBeUndefined();
  });
});
