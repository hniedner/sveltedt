import { tick as svelteTick } from "svelte";

// `svelte` as the async run's tests get it (vitest.async.config.ts), with a `tick()` that a fake clock cannot hold.
// Svelte's own `tick()` waits in the async compile for a frame or a timer, so under `vi.useFakeTimers()` it, and every
// `rerender` and `fireEvent` of Testing Library, would never end. This one waits for a timer of the real clock, taken
// here before a test fakes it; the components' own timers stay on the fake one
const later = globalThis.setTimeout;

export * from "svelte";
export const tick: typeof svelteTick = () =>
  new Promise((done) => void later(done, 0));
