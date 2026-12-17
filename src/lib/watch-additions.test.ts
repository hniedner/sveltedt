import { describe, expect, it } from "vitest";
import { watchAdditions } from "../../test/watch-additions.ts";

// The helper the announcement rows count with: a count read in the task of the change, before the observer's callback
// has run, holds that change too
describe("watchAdditions", () => {
  const region = () => {
    const container = document.createElement("div");
    const status = document.createElement("div");
    status.setAttribute("role", "status");
    container.append(status);
    return { container, status };
  };

  it("counts a node added with the words when read in the task of the change", () => {
    const { container, status } = region();
    const watch = watchAdditions(container, "moved");
    status.append(
      Object.assign(document.createElement("p"), { textContent: "Name moved" }),
    );
    expect(watch.added()).toBe(1);
  });

  it("counts a text changed to the words, and not the words kept or an unrelated node", () => {
    const { container, status } = region();
    const text = document.createTextNode("Name");
    status.append(text);
    const watch = watchAdditions(container, "moved");
    text.data = "Name moved";
    status.append(document.createElement("p"));
    expect(watch.added()).toBe(1);
    text.data = "Name moved again";
    expect(watch.added()).toBe(1);
  });
});
