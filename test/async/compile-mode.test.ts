import { render } from "@testing-library/svelte";
import { expect, it } from "vitest";
import AwaitProbe from "./AwaitProbe.svelte";

// No marker: guards the tooling of #691, not a spec statement. A component with an `await` in its template compiles
// only with Svelte's `experimental.async`, so this file fails when the run that claims the async compile lacks it
it("renders a template await", async () => {
  const { container } = render(AwaitProbe);
  await expect
    .poll(() => container.textContent?.trim())
    .toBe("compiled with async");
});
