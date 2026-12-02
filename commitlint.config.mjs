// Conventional commit headers (CONTRIBUTING, "Commit headers"): the release version is derived from them (PRD-S7).
// Merge, revert and fixup!/squash! headers are left alone by commitlint's default ignores.
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "header-max-length": [2, "always", 100],
    // A subject may start with a name or an acronym
    "subject-case": [0],
    // Body and footer lines may hold a URL or a quoted error message
    "body-max-line-length": [0],
    "footer-max-line-length": [0],
  },
};
