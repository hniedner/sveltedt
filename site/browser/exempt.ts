// The two calls Playwright's lint rules refuse (GATE-14) but a few rows need, each behind one helper whose comment says
// why. The files that may use them are a frozen list in scripts/lint-bans.test.ts: read it, and the reason here, before
// adding a use; a new use is a new exception, made there.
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
