# Changesets

A pull request that changes what adopters get (the package's code, types, styles or words) adds one file here with
`pnpm changeset`: the bump (patch, minor or major; breaking is major from 1.0.0, minor while 0.x) and one or more
sentences for adopters. A breaking change says what an adopter changes; a security fix names its advisory or CVE id.
The release pull request runs `pnpm changeset version`, which writes CHANGELOG.md from these files, sets the version
and deletes them; that CHANGELOG.md section is the release's notes (docs/engineering/releasing.md).
