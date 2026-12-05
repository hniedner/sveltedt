# 013: Driving NVDA in CI (Guidepup)

Library-first evaluation (method section 8) for the packages the Windows workflow installs to run PRD-A5's task
script with NVDA (#432). Records 009 and 010 hold what the spikes measured; this record holds the choice. Facts were
fetched on 2026-12-05 from the registry, the GitHub API, OSV and the Scorecard API, or read from the published
packages; each is marked.

- **Need:** PRD-A5 (screen readers driven in CI against a written task script with expected key phrases); the task
  script `docs/screen-reader-tasks.md`, run by `windows/nvda-tasks.ts` in Firefox, Chrome and Edge on a GitHub-hosted
  Windows runner.
- **Constraints:** a hosted runner, no Windows machine of the maintainer's (PRD question 6); Playwright, which the
  repository's browser tests already use; nothing installed on a maintainer's machine; no install script (PRD-S5);
  every licence on the dependency review's allow list; NVDA is downloaded and run on the runner, never shipped.
- **Candidates:**
  - **Guidepup** (`@guidepup/guidepup` 0.40.0, `@guidepup/playwright` 0.21.0, `@guidepup/setup` 0.29.3): drives
    NVDA, VoiceOver and Orca, captures what they say, and runs inside Playwright Test. The PRD names it (PRD-A5).
  - **The W3C AT Driver protocol** (fetched: `w3c/aria-at-automation`, "a protocol for introspection and remote
    control of assistive technology software"), with its NVDA implementation
    `Prime-Access-Consulting/nvda-at-automation` (GPL-2.0, last push 2025-12-15) and the WebSocket server
    `w3c/aria-at-automation-driver` (last push 2024-06-24).
    A draft protocol with no Playwright integration: the window focus, key sending and speech capture that Guidepup
    gives would be ours to build on it.
  - **Build it ourselves:** a portable NVDA with an add-on that reports speech, a key sender, and the browser-window
    focus that Guidepup's `navigateToWebContent` does. That is what Guidepup is, and records 009 and 010 show the
    window focus alone took a fix.
- **Guidepup against the criteria:**
  - **Licence:** MIT for the three packages and their repositories (fetched). The 40 packages of
    `windows/pnpm-lock.yaml` are MIT, Apache-2.0, ISC, BSD-3-Clause or BlueOak-1.0.0, all on the allow list
    (measured in #432's security review). NVDA itself is "available under a modified GNU General Public License
    version 2 or later" (fetched: its README); it runs on the runner and is never distributed by this repository.
    The optional `@guidepup/record`, whose `ffmpeg-static` is GPL-3.0-or-later, is removed by an override in
    `windows/pnpm-workspace.yaml`: only setup's macOS screen recording loads it (read: setup 0.29.3).
  - **Maintenance:** in the 12 months to 2026-12-05, 29 releases of `@guidepup/guidepup`, 11 of
    `@guidepup/playwright` and 30 of `@guidepup/setup`; all three pushed on 2026-12-04; 11, 6 and 0 open issues
    (fetched). One npm maintainer for all three, `cmorten`, who also made 280 of the core repository's commits; the
    next contributor made 19 (fetched). One maintainer is the main risk; the exit cost below bounds it.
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
  - **Own cost:** the third candidate above, kept up against each NVDA release.
  - **Exit cost:** `windows/` (its manifest, settings, lockfile, Playwright configuration and `nvda-tasks.ts`) and
    the NVDA install step of `.github/workflows/windows.yml`. The task script and its expected phrases are the
    reader's words, not Guidepup's, and stay.
- **Decision:** Guidepup, at exact versions in `windows/`'s own lockfile, bumped by Dependabot's `/windows` entry,
  whose pull request runs the Windows workflow. Reopened when a release of `@guidepup/guidepup` or
  `@guidepup/playwright` arrives without provenance, when the packages change maintainer or owner, when no release
  comes for 12 months, when an advisory affects a version in use, or when the NVDA asset can no longer be fetched.
