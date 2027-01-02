import { flushSync } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import { Pieces, type Piece } from "../consumer/src/lib/pieces.svelte.ts";

// The module of the local-rows guide's list that comes in pieces: the pieces of a list that is left or begun anew.
// The page around it runs in the browser (site/browser/consumer.spec.ts)
interface Asked {
  from: number;
  signal: AbortSignal;
  answer: (piece: Piece<string>) => Promise<void>;
}
function start(sorted = false) {
  const asked: Asked[] = [];
  const pieces = new Pieces<string>(
    (from, signal) =>
      new Promise((resolve) =>
        asked.push({
          from,
          signal,
          answer: async (piece) => {
            resolve(piece);
            await Promise.resolve();
            await Promise.resolve();
          },
        }),
      ),
    () => sorted,
  );
  void pieces.read();
  return { pieces, asked };
}
afterEach(() => vi.restoreAllMocks());

it("drops a piece of the list before that comes after a new start", async () => {
  const { pieces, asked } = start();
  await asked[0]?.answer({ rows: ["a", "b"], total: 4 });
  pieces.restart();
  expect([pieces.shown, pieces.total]).toEqual([[], 0]);
  expect(asked.map(({ from }) => from)).toEqual([0, 2, 0]);
  expect(asked[1]?.signal.aborted).toBe(true);
  await asked[1]?.answer({ rows: ["c", "d"], total: 4 });
  expect([pieces.shown, pieces.state]).toEqual([[], "reading"]);
  await asked[2]?.answer({ rows: ["x"], total: 1 });
  expect([pieces.shown, pieces.state]).toEqual([["x"], "done"]);
  expect(asked).toHaveLength(3);
});

it("shows the first piece of a sorted table at once, also after a new start; the later ones wait for the last", async () => {
  const { pieces, asked } = start(true);
  await asked[0]?.answer({ rows: ["b"], total: 3 });
  await asked[1]?.answer({ rows: ["a"], total: 3 });
  expect([pieces.shown, pieces.waiting]).toEqual([["b"], 1]);
  await asked[2]?.answer({ rows: ["c"], total: 3 });
  expect(pieces.shown).toEqual(["b", "a", "c"]);
  pieces.restart();
  await asked[3]?.answer({ rows: ["d"], total: 2 });
  expect(pieces.shown).toEqual(["d"]);
});

it("asks for nothing more once stopped", async () => {
  const { pieces, asked } = start();
  pieces.stop();
  await asked[0]?.answer({ rows: ["a"], total: 2 });
  expect([asked.length, pieces.shown]).toEqual([1, []]);
});

it("fails at a piece without rows before the end, and does not ask again without end", async () => {
  const logged = vi.spyOn(console, "error").mockReturnValue();
  const { pieces, asked } = start();
  await asked[0]?.answer({ rows: ["a"], total: 2 });
  await asked[1]?.answer({ rows: [], total: 2 });
  await vi.waitFor(() => expect(pieces.state).toBe("failed"));
  expect([asked.length, pieces.shown]).toEqual([2, ["a"]]);
  expect(logged).toHaveBeenCalledTimes(1);
});

it("is done with an empty list", async () => {
  const { pieces, asked } = start();
  await asked[0]?.answer({ rows: [], total: 0 });
  expect([pieces.state, asked.length]).toEqual(["done", 1]);
});

it("fails at a piece that does not say how many rows there are, and does not ask without end", async () => {
  const logged = vi.spyOn(console, "error").mockReturnValue();
  const { pieces, asked } = start();
  await asked[0]?.answer({ rows: ["a"] } as unknown as Piece<string>);
  await vi.waitFor(() => expect(pieces.state).toBe("failed"));
  expect(asked).toHaveLength(1);
  expect(logged).toHaveBeenCalledTimes(1);
});

it("may be begun anew by an effect, which then follows its own state alone", async () => {
  const { pieces, asked } = start();
  const stop = $effect.root(() => {
    $effect(() => pieces.restart());
  });
  flushSync();
  await asked[1]?.answer({ rows: ["a"], total: 3 });
  flushSync();
  await asked[2]?.answer({ rows: ["b"], total: 3 });
  flushSync();
  expect(asked.map(({ from }) => from)).toEqual([0, 0, 1, 2]);
  expect(pieces.shown).toEqual(["a", "b"]);
  stop();
});
