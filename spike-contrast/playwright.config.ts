import { defineConfig, devices } from "@playwright/test";

// The contrast-theme spike (#428), on a hosted Windows runner only. Headed, as users run the browsers. No retries: a
// result that does not repeat is the finding. The site is the build the ubuntu job made, served by its own server.
//
// Three kinds of project per browser (metadata.kind):
// - system: no media emulation, so the page sees what Windows sets. Playwright's test fixture otherwise emulates
//   prefers-contrast "no-preference" and prefers-color-scheme "light", and in Chromium forced-colors "none", which
//   hides an OS contrast theme; null sends no override (READ, playwright 1.65.1 lib/index.js, playwright-core
//   lib/coreBundle.js). Playwright's Firefox also sets ui.use_standins_for_native_colors, which paints forced colours
//   in fixed stand-ins (black on white) instead of the theme's (READ, its playwright.cfg and Gecko's
//   PreferenceSheet.cpp); a Playwright pref, not Windows behaviour, so the system project turns it off.
// - emulated: Playwright's forcedColors "active" emulation with Playwright's defaults, never reported as the OS theme.
// - default: Playwright's defaults, only under the theme: whether a plain project would see an OS theme at all.
const system = {
  forcedColors: null,
  contrast: null,
  colorScheme: null,
} as const;

const browsers = [
  { name: "firefox", use: devices["Desktop Firefox"] },
  // The runner's own Chrome and Edge, not Playwright's builds
  { name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
  { name: "msedge", use: { ...devices["Desktop Edge"], channel: "msedge" } },
];

export default defineConfig({
  testDir: ".",
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 2 * 60_000,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173", headless: false },
  projects: [
    ...browsers.flatMap(({ name, use }) => [
      {
        name: `${name}-system`,
        use: {
          ...use,
          ...system,
          ...(name === "firefox" && {
            launchOptions: {
              firefoxUserPrefs: { "ui.use_standins_for_native_colors": false },
            },
          }),
        },
        metadata: { kind: "system" },
      },
      {
        name: `${name}-emulated`,
        use: { ...use, forcedColors: "active" as const },
        metadata: { kind: "emulated" },
      },
    ]),
    ...browsers
      .filter(({ name }) => name !== "msedge")
      .map(({ name, use }) => ({
        name: `${name}-default`,
        use,
        metadata: { kind: "default" },
      })),
  ],
  webServer: {
    command: "node ../site/server.ts",
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: false,
  },
});
