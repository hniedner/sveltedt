// Tests for nvda-repress.ts: the one re-press of a key NVDA never answered (#730). The NVDA run is windows/nvda-tasks.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { nextSpoken } from "./nvda-repress.ts";

/** A reader that answers each press with the next of `answers`, and counts the presses. */
function reader(answers: string[]) {
  const state = { presses: 0, last: "" };
  return {
    state,
    next: () => {
      state.last = answers[state.presses] ?? "";
      state.presses++;
      return Promise.resolve();
    },
    lastSpokenPhrase: () => Promise.resolve(state.last),
  };
}

test("a press NVDA answers is pressed once and not recorded", async () => {
  const nvda = reader(["button, Page 2"]);
  const repressed: string[] = [];
  await nextSpoken(nvda, repressed, "step 1");
  assert.equal(nvda.state.presses, 1);
  assert.deepEqual(repressed, []);
});

test("a press NVDA never answered is pressed once more and recorded with its label", async () => {
  const nvda = reader(["", "button, Next page"]);
  const repressed: string[] = [];
  await nextSpoken(nvda, repressed, "step 6");
  assert.equal(nvda.state.presses, 2);
  assert.deepEqual(repressed, ["step 6"]);
  assert.equal(await nvda.lastSpokenPhrase(), "button, Next page");
});

test("a second silence is not pressed again: the step reports silence and the phrase check fails it", async () => {
  const nvda = reader(["", ""]);
  const repressed: string[] = [];
  await nextSpoken(nvda, repressed, "step 3");
  assert.equal(nvda.state.presses, 2);
  assert.deepEqual(repressed, ["step 3"]);
  assert.equal(await nvda.lastSpokenPhrase(), "");
});

test("a wrong phrase is not a silence: it is not pressed again", async () => {
  const nvda = reader(["button, Page 99"]);
  const repressed: string[] = [];
  await nextSpoken(nvda, repressed, "step 2");
  assert.equal(nvda.state.presses, 1);
  assert.deepEqual(repressed, []);
});
