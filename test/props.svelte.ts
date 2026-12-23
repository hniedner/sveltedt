import { flushSync, mount, unmount, type Component } from "svelte";

// Mounts a component for a test that counts frames and timers, and changes its props and clicks with no `tick()`:
// Testing Library's `rerender` and `fireEvent` await Svelte's `tick()`, which under `experimental.async` races
// requestAnimationFrame and setTimeout (the async run's stand-in, test/async/svelte.ts, a timer) and leaves a callback
// of its own pending, which a test that counts the table's own callbacks must not see. Every change is flushed with `flushSync`.
const mounted: {
  app: Record<string, unknown>;
  target: HTMLElement;
  gone: boolean;
}[] = [];

export function mountSync<Props extends Record<string, unknown>>(
  component: Component<Props>,
  initial: Props,
  target = document.body.appendChild(document.createElement("div")),
) {
  // The props are one record replaced whole, as Testing Library's own are: a deep `$state` would proxy the rows and
  // columns, which a consumer does not pass
  let current = $state.raw<Props>(initial);
  const props = new Proxy({} as Props, {
    get: (_, key) => Reflect.get(current, key),
    has: (_, key) => Reflect.has(current, key),
    ownKeys: () => Reflect.ownKeys(current),
    getOwnPropertyDescriptor: (_, key) =>
      Reflect.getOwnPropertyDescriptor(current, key),
  });
  const app = mount(component, { target, props });
  // Kept before the first flush, so a mount whose first flush throws is still unmounted after the test
  const entry = { app, target, gone: false };
  mounted.push(entry);
  flushSync();
  return {
    container: target,
    rerender: (next: Partial<Props>): void => {
      flushSync(() => {
        current = { ...current, ...next };
      });
    },
    unmount: (): void => {
      if (entry.gone) return;
      entry.gone = true;
      void unmount(app);
    },
  };
}

// A native click, flushed
export function press(element: HTMLElement): void {
  flushSync(() => element.click());
}

// Unmounts what the test mounted and removes its target; for an `afterEach`. One unmount that throws stops none of the
// others: their tables would keep frames and timers into the next test. The errors are thrown together at the end
export async function unmountAll(): Promise<void> {
  const errors: unknown[] = [];
  for (const { app, target, gone } of mounted.splice(0)) {
    try {
      if (!gone) await unmount(app);
    } catch (error) {
      errors.push(error);
    } finally {
      target.remove();
    }
  }
  if (errors.length > 0) throw new AggregateError(errors, "unmount failed");
}
