// @vitest-environment node
// The consumer's `snapshot` against a pool that notes what it is asked. What PostgreSQL itself does (one state, a query
// ended with its connection, the limits' times, a restart) was run by hand with `pg` 8 over PostgreSQL 18: run it so
// again when the module changes
import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import type { Client } from "../consumer/src/lib/server/snapshot.ts";
import { LIMITS, snapshot } from "../consumer/src/lib/server/snapshot.ts";

const BEGIN = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";

function made(answer: (text: string) => unknown = () => undefined) {
  const asked: string[] = [];
  const released: boolean[] = [];
  let stop: ((error: Error) => void) | undefined;
  const client = Object.assign(new EventEmitter(), {
    query: (text: string, values?: unknown[]) => {
      asked.push(values ? `${text} [${values.join()}]` : text);
      const given = answer(text);
      if (given instanceof Error) return Promise.reject(given);
      if (given !== "never") return Promise.resolve({ rows: [{ text }] });
      return new Promise((_, reject) => (stop = reject));
    },
    release: (destroy = false) => {
      released.push(destroy);
      if (destroy) stop?.(new Error("Connection terminated"));
    },
  });
  const pool = { connect: () => Promise.resolve(client as unknown as Client) };
  return { asked, released, client, pool };
}
const never = new AbortController().signal;

describe("the guide's snapshot", () => {
  it("runs every query of `read` in one transaction and gives the connection back as it was", async () => {
    const { asked, released, client, pool } = made();
    const answer = await snapshot(pool, never, async (query) => [
      ...(await query("page", [1, 2])).rows,
      ...(await query("count")).rows,
    ]);
    expect(answer).toEqual([{ text: "page" }, { text: "count" }]);
    expect(asked).toEqual([BEGIN, "page [1,2]", "count", "COMMIT"]);
    expect(released).toEqual([false]);
    expect(client.listenerCount("error")).toBe(0);
  });

  it.each([BEGIN, "page", "COMMIT"])(
    "throws what fails at %s, and closes the connection",
    async (at) => {
      const failure = new Error("refused");
      const { released, pool } = made((text) => (text === at ? failure : 0));
      await expect(
        snapshot(pool, never, (query) => query("page")),
      ).rejects.toBe(failure);
      expect(released).toEqual([true]);
    },
  );

  it("closes the connection at once when the request is given up, which ends the query", async () => {
    const { asked, released, pool } = made((text) =>
      text === "page" ? "never" : 0,
    );
    const request = new AbortController();
    const answer = snapshot(pool, request.signal, (query) => query("page"));
    await expect.poll(() => asked).toContain("page");
    request.abort();
    expect(released).toEqual([true]);
    await expect(answer).rejects.toThrow("Connection terminated");
    expect(released).toEqual([true]);
  });

  it("asks nothing for a request given up before, or while it waits for a connection", async () => {
    const before = made();
    await expect(
      snapshot(before.pool, AbortSignal.abort(), (query) => query("page")),
    ).rejects.toThrow("aborted");
    expect(before.released).toEqual([]);

    const waiting = made();
    const request = new AbortController();
    const answer = snapshot(waiting.pool, request.signal, (query) =>
      query("page"),
    );
    request.abort();
    await expect(answer).rejects.toThrow("aborted");
    expect(waiting.asked).toEqual([]);
    expect(waiting.released).toEqual([true]);
  });

  // An "error" event nobody listens to is thrown by the emitter, and ends Node
  it("hears an error of the line, during the query and after the connection is closed", async () => {
    const { asked, client, pool } = made((text) =>
      text === "page" ? "never" : 0,
    );
    const request = new AbortController();
    const answer = snapshot(pool, request.signal, (query) => query("page"));
    await expect.poll(() => asked).toContain("page");
    expect(() => client.emit("error", new Error("cut"))).not.toThrow();
    request.abort();
    await expect(answer).rejects.toThrow();
    expect(() => client.emit("error", new Error("late"))).not.toThrow();
  });

  it("limits each wait, the driver's last", () => {
    expect(LIMITS.connectionTimeoutMillis).toBeGreaterThan(0);
    expect(LIMITS.statement_timeout).toBeGreaterThan(0);
    expect(LIMITS.query_timeout).toBeGreaterThan(LIMITS.statement_timeout);
    expect(LIMITS.options).toBe("-c client_connection_check_interval=1000");
  });
});
