import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// No marker: A11Y-39's no-selection half is a real-browser statement (site/browser/select.spec.ts), and CI's WebKit
// takes the unprefixed property, so no browser run can tell the prefixed block from its absence. This row pins the
// block in the stylesheet itself, where Safari releases before 27.3, which take only `-webkit-user-select`, read it
const escapeRegExp = (text: string) =>
  text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
const css = readFileSync("src/lib/styles.css", "utf8");

describe("A11Y-39, a box's label takes no part in text selection in every Safari", () => {
  it.each([
    ["user-select", "(user-select: none)"],
    ["-webkit-user-select", "(-webkit-user-select: none)"],
  ])(
    "holds %s on .sdt-box inside its own @supports block",
    (property, condition) => {
      const block = css.match(
        new RegExp(
          `@supports ${escapeRegExp(condition)} \\{[^}]*\\.sdt-box \\{[^}]*\\s${property}: none;`,
        ),
      );
      expect(block).not.toBeNull();
    },
  );
});
