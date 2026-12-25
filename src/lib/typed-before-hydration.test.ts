import { hydrate, tick, unmount } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import { expect, onTestFinished, test, vi } from "vitest";
import FooterTable from "../../test/FooterTable.svelte";
import { plant, serverBody } from "../../test/server-html.ts";

// A page rendered on the server shows the search field before its scripts have come
async function typedInto(
  props: Record<string, unknown>,
  typed: string | undefined,
) {
  const onsearch = vi.fn();
  const given = Object.assign(props, { onsearch });
  const target = document.body.appendChild(document.createElement("div"));
  plant(target, await serverBody("FooterTable.svelte", given));
  const field = target.querySelector<HTMLInputElement>(".sdt-search input");
  if (!field) throw new Error("could not check: no field in the server's HTML");
  if (typed !== undefined) field.value = typed;
  vi.useFakeTimers();
  const app = hydrate(FooterTable, { target, props: given });
  onTestFinished(async () => {
    vi.useRealTimers();
    await unmount(app);
    target.remove();
  });
  await tick();
  return { onsearch, field };
}

test("text typed before the table hydrates stays in the field and is searched for after the pause", async () => {
  const { onsearch, field } = await typedInto({ search: "beta" }, "Order 07");
  expect(field.isConnected).toBe(true);
  expect(field.value).toBe("Order 07");
  await vi.advanceTimersByTimeAsync(399);
  expect(onsearch).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(onsearch.mock.calls).toEqual([["Order 07"]]);
  expect(field.value).toBe("Order 07");
});

test("a field left as the server wrote it searches for nothing", async () => {
  const { onsearch, field } = await typedInto({ search: "beta" }, undefined);
  await vi.advanceTimersByTimeAsync(1000);
  expect(field.value).toBe("beta");
  expect(onsearch).not.toHaveBeenCalled();
});

test("a field left as the server wrote it shows a search set elsewhere, under searchOnEnter too", async () => {
  const applied = new SvelteMap([["search", "beta"]]);
  const props = {
    get search() {
      return applied.get("search");
    },
    searchOnEnter: true,
  };
  const { field } = await typedInto(props, undefined);
  applied.set("search", "gamma");
  await tick();
  expect(field.value).toBe("gamma");
});
