// The two calls Playwright's lint rules refuse (GATE-14), and the one read the read ban cannot tell apart, that a few
// rows need, each behind one helper whose comment says why. The files that may use them are a frozen list in
// scripts/lint-bans.test.ts: read it, and the reason here, before adding a use; a new use is a new exception, made
// there.
import type { Locator, Page } from "@playwright/test";

// A press on an aria-disabled control: Playwright counts aria-disabled as not enabled and would wait for ever for it
// to become enabled, but a user's press lands, and the row checks what it does (nothing, or focus only)
export const pressDisabled = (
  control: Locator,
  options: Parameters<Locator["click"]>[0] = {},
): Promise<void> => control.click({ ...options, force: true });

// A fixed wait for an effect that must not come (a timer, a smooth scroll): there is no state to poll for an absence,
// so the row waits out the time a late effect would take, then reads once
export const waitForLateEffect = (page: Page, ms: number): Promise<void> =>
  page.waitForTimeout(ms);

// One read of the browser's state, for a value that must stay as it was (a scroll position, a box, focus), taken after
// the row has let the late effect it rules out happen (frames, or the paused clock's runFor). A poll cannot prove an
// absence: it passes at the first read that matches, so it would pass a move that a later frame takes back. The row
// asserts it with `await expect(readOnce(read)).resolves`. It does nothing at run time: it exists to be counted, so
// such a read is never a bare `.resolves` the lint lets through; do not inline it
export const readOnce = <T>(read: () => Promise<T>): Promise<T> => read();
