# 013: Driving NVDA in CI (Guidepup)

Library-first evaluation (method section 8) for the packages the Windows workflow installs to run PRD-A5's task
script with NVDA (#432). Records 009 and 010 hold what the spikes measured; this record holds the choice. Facts were
fetched on 2026-12-05 from the registry, the GitHub API, OSV and the Scorecard API, or read from the published
packages; each is marked. Versions are the ones `windows/`'s lockfile pins; the registry's latest that day were
`@guidepup/guidepup` 0.41.0 and `@guidepup/setup` 0.30.0, published 2026-12-04, inside the three-day release age, so
not yet taken and not measured here.

- **Need:** PRD-A5 (screen readers driven in CI against a written task script with expected key phrases); the task
  script `docs/screen-reader-tasks.md`, run by `windows/nvda-tasks.ts` in Firefox, Chrome and Edge (PRD-A5) on a
  GitHub-hosted Windows runner.
- **Constraints:** a hosted runner, no Windows machine of the maintainer's (PRD question 6); Playwright, which the
  repository's browser tests already use; nothing installed on a maintainer's machine; no install script (PRD-S5);
  every licence on the dependency review's allow list; NVDA is downloaded and run on the runner, never shipped.
- **Candidates:**
  - **Guidepup** (`@guidepup/guidepup` 0.40.0, `@guidepup/playwright` 0.21.0, `@guidepup/setup` 0.29.3): drives
    NVDA, VoiceOver and Orca, captures what they say, and runs inside Playwright Test. The PRD names it (PRD-A5).
  - **The W3C AT Driver protocol** (fetched: https://w3c.github.io/at-driver, the repository `w3c/at-driver`,
    formerly `w3c/aria-at-automation`, "a protocol for introspection and remote control of assistive technology
    software"; licence not stated by the API), with its NVDA implementation
    `Prime-Access-Consulting/nvda-at-automation` (GPL-2.0, no release, last push 2025-12-15) and the WebSocket server
    `w3c/aria-at-automation-driver` (last push 2024-06-24). Against the criteria: no npm package and no version to
    pin; no advisory history to read, as nothing is released; fit not met without glue: there is no Playwright
    integration, so the window focus, key sending and speech capture that Guidepup gives would be ours to build;
    exit cost as for Guidepup. Not taken: a draft with no release.
  - **Build it ourselves:** a portable NVDA with an add-on that reports speech, a key sender, and the browser-window
    focus that Guidepup's `navigateToWebContent` does. That is what Guidepup is, and records 009 and 010 show the
    window focus alone took a fix. Licence and security would be ours; fit as Guidepup's once built; its cost is
    under Own cost below. Not taken: the effort buys nothing the task script needs.
- **Guidepup against the criteria:**
  - **Licence:** MIT for the three packages and their repositories (fetched). The 40 packages of
    `windows/pnpm-lock.yaml` are MIT, Apache-2.0, ISC, BSD-3-Clause or BlueOak-1.0.0, all on the allow list
    (measured in #432's security review). One exception in the dependency review: GitHub's licence data adds
    `LicenseRef-scancode-unicode` to xmlbuilder 11.0.1 (through dbus-native, which Guidepup loads on import), whose
    package.json and LICENSE are MIT; the owner exempted xmlbuilder 11.0.1 and 15.1.1 (decision 001, Licences;
    #481). NVDA itself is "available under a modified GNU General Public License
    version 2 or later" (fetched: its README); it runs on the runner and is never distributed by this repository.
    The optional `@guidepup/record`, whose `ffmpeg-static` is GPL-3.0-or-later, is removed by an override in
    `windows/pnpm-workspace.yaml`: only setup's macOS screen recording loads it (read: setup 0.29.3).
  - **Maintenance:** in the 12 months to 2026-12-05, 29 releases of `@guidepup/guidepup`, 11 of
    `@guidepup/playwright` and 30 of `@guidepup/setup`; all three pushed on 2026-12-04; 11, 4 and 0 open issues,
    pull requests excluded (fetched). One npm maintainer for all three, `cmorten`, who also made 280 of the core
    repository's commits; the next human contributor made 19, Dependabot 29 (fetched). One maintainer is the main
    risk; the exit cost below bounds it.
  - **Size:** 40 packages in the third lockfile after the override (measured); NVDA is a portable build of about
    the size of an installer, downloaded per job (8 to 14 s, records 009 and 010).
  - **Security:**
    - no advisory: OSV returns none for the three packages (fetched), nor does GitHub's database for any of the 40
      locked versions (measured in the security review);
    - no OpenSSF Scorecard for the three repositories (the API answers 404, fetched);
    - provenance (measured in the security review): `@guidepup/guidepup` 0.40.0 and `@guidepup/playwright` 0.21.0
      were published from GitHub Actions with attestations; `@guidepup/setup` 0.29.3, which downloads NVDA, was
      published with a user token and has none;
    - NVDA itself: the asset of `guidepup/nvda` named in `@guidepup/guidepup`'s manifest is checked against the
      manifest's sha256 before it is unpacked, and deleted on a mismatch; the release is not immutable, so a swapped
      file fails that check rather than being prevented (read and measured in the security review).
  - **Accessibility:** it reports what NVDA says; records 009 and 010 measured three browsers agreeing word for
    word with no retry.
  - **Fit:** met for PRD-A5 with NVDA in Firefox, Chrome and Edge; with Chrome and Edge, met with glue (the one-word
    page title of record 010). VoiceOver through Guidepup was not reliable on a hosted runner (record 011).
  - **Own cost:** the third candidate above: several days to build the add-on, the key sender and the window focus,
    then following every NVDA release and every change of the browsers' window titles (INFERRED from records 009
    and 010, not measured).
  - **Exit cost:** `windows/` (its manifest, settings, lockfile, Playwright configuration, `nvda-tasks.ts`
    and `foreground.ps1`) and the NVDA install step of `.github/workflows/windows.yml`. The task script
    and its expected phrases are the reader's words, not Guidepup's, and stay.
- **Decision:** Guidepup, at exact versions in `windows/`'s own lockfile, bumped by Dependabot's `/windows` entry, whose
  pull request runs the Windows workflow. Accepted:
  `@guidepup/setup` has no provenance; the NVDA it downloads is guarded by the sha256 of `@guidepup/guidepup`'s
  manifest. Reopened when that check is removed, when a release of `@guidepup/guidepup` or `@guidepup/playwright`
  arrives without provenance, when the packages change maintainer or owner, when no release comes for 12 months, when an
  advisory affects a version in use, or when the NVDA asset can no longer be fetched.
- **First-phrase wait (#730):** a capture waits up to 15 s for NVDA's first phrase after a key, then keeps Guidepup's
  1 s silence cut-off: `captureOptions.initialTimeout` in `windows/nvda-tasks.ts`. Reason (measured on #730): with
  Firefox 159 (Playwright's build) NVDA's core freezes for 1.0 to 9.5 s on browse moves, in COM calls Firefox answers
  slowly; with the default 1 s the key's phrase came late and was lost, and the next keys ran in a burst. Until
  2026-12-22 a patch of 0.40.0 in `windows/patches/` set the wait, and Dependabot ignored Guidepup; the option is this
  project's contribution (guidepup/guidepup#213), released in 0.41.1, so the patch and the ignore are gone. Not covered:
  a freeze after a key's first phrase still cuts its later phrases at 1 s (no row failed so in the 10 Firefox jobs, 3
  repeats each, of #730's proof runs).
- **Advisories, reopened and kept (2026-12-22):** GHSA-39p5-r5x9-2v8x (command injection, executable hijacking) and
  GHSA-pgj9-93hp-rgjq (the NVDA relay open to the network with a public key), both high, affect the 0.40.0 in use until
  then and are fixed in 0.41.1. The exposure was the Windows job's own short-lived runner, with no input from outside
  the repository. 0.41.1 was taken inside the three-day release age for them, named in `windows/pnpm-workspace.yaml` until it was old enough (2026-12-30).
