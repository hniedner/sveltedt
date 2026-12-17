// @vitest-environment jsdom
// A documentation page's code block (SITEDOC-05): highlightText's markup, read as a browser parses it.
import { describe, expect, it } from "vitest";
import { highlightText } from "./gallery/highlight.ts";

// The markup as a page holds it: what a reader sees, the elements it makes, the token classes it uses
function parsed(html: string) {
  const host = new DOMParser().parseFromString(html, "text/html").body;
  const tokens = [...host.querySelectorAll("pre > code > span")];
  return {
    host,
    text: host.querySelector("pre > code")?.textContent,
    classes: new Set(tokens.map((t) => t.className)),
  };
}

// @spec("SITEDOC-05")
describe("SITEDOC-05: a code block shows its text as written, highlighted for Svelte, TypeScript and CSS", () => {
  const svelte =
    '<script lang="ts">\n  let a = "x" && 1 < 2;\n</script>\n<img src=x onerror=alert(1)>\n';

  it.each([
    ["svelte", svelte],
    ["ts", 'const a: string = "<b>" + `&amp;`;\n'],
    ["typescript", "let b: Array<string> = [];\n"],
    ["js", 'const a = "<b>" + `&amp;`;\n'],
    ["javascript", "let b = new Array(2);\n"],
    ["css", '.a::after { content: "</style>"; }\n'],
  ])(
    "%s: the text as written, one pre, no element from the text, tokens in colour",
    async (lang, text) => {
      const { html, css } = await highlightText(text, lang);
      const { host, text: shown, classes } = parsed(html);
      expect(shown).toBe(text);
      expect(host.children.length).toBe(1);
      expect(host.querySelectorAll("script, img, b, style").length).toBe(0);
      expect(classes.size).toBeGreaterThanOrEqual(2);
      for (const name of classes)
        expect(css).toMatch(new RegExp(`\\.${name}\\s*\\{`));
    },
  );

  it.each([["sh"], ["markdown"], [""], ["constructor"]])(
    "%s: the text as written, plain, no element from it, no stylesheet",
    async (lang) => {
      const text =
        'echo "<b>x</b>" &lt; && cat <a.md\n</code></pre><img src=x>\n';
      const { html, css } = await highlightText(text, lang);
      const { host, text: shown, classes } = parsed(html);
      expect(shown).toBe(text);
      expect(host.children.length).toBe(1);
      expect(host.querySelectorAll("b, img").length).toBe(0);
      expect(classes.size).toBe(0);
      expect(css).toBe("");
    },
  );

  it("each fence names its own grammar: ts, typescript, js and javascript alike, svelte, ts and css apart", async () => {
    const text = '<style>a { color: red; }</style>\nconst a = "b";\n';
    const [svelteHtml, ts, typescript, cssHtml, js, javascript] =
      await Promise.all(
        ["svelte", "ts", "typescript", "css", "js", "javascript"].map(
          async (lang) => (await highlightText(text, lang)).html,
        ),
      );
    expect(typescript).toBe(ts);
    expect(js).toBe(ts);
    expect(javascript).toBe(ts);
    expect(new Set([svelteHtml, ts, cssHtml]).size).toBe(3);
  });
});
