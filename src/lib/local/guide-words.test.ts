// The guides' two functions to copy count the words of a text themselves: never fewer than the search reads, or a client
// gets past their limit
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import { parseSearch } from "./search.ts";

const ROOT = join(import.meta.dirname, "../../..");
async function wordsInOf(doc: string): Promise<(text: string) => number> {
  const page = readFileSync(join(ROOT, doc), "utf8");
  const [source] = /^const wordsIn = [\s\S]*?;$/m.exec(page) ?? [""];
  const { outputText } = ts.transpileModule(`export ${source}`, {
    compilerOptions: { target: ts.ScriptTarget.ESNext },
  });
  const module = (await import(
    /* @vite-ignore */ `data:text/javascript,${encodeURIComponent(outputText)}`
  )) as { wordsIn: (text: string) => number };
  return module.wordsIn;
}

it.each(["docs/guides/own-server.md", "docs/guides/local-rows.md"])(
  "the function of %s counts at least the words the search reads",
  async (doc) => {
    const wordsIn = await wordsInOf(doc);
    // Each text of five of these: a word, what ends one, what opens or closes a phrase, an accent, and a space no word
    // ends at. Excluded words are looked for as one, so they stand as "!" alone here
    const parts = ["w", " ", "\n", '"', "“", "”", "!", "\u0301", "\u00a0"];
    const missed: string[] = [];
    let phrases = 0;
    for (let n = 0; n < parts.length ** 5; n++) {
      let word = 0;
      const text = Array.from(
        { length: 5 },
        (_, place) => parts[Math.floor(n / parts.length ** place) % 9],
      )
        // Each word another one, as the same one again asks nothing more
        .map((part) => (part === "w" ? `w${word++}` : part))
        .join("");
      const { include } = parseSearch(text);
      if (include.some(({ source }) => source.includes(" "))) phrases++;
      if (wordsIn(text) < include.length) missed.push(text);
    }
    expect(missed).toEqual([]);
    expect(phrases).toBeGreaterThan(100);
  },
);

it.each([
  ['"Ann Lee" "Bo Li"  !"Cy Day" x', 4],
  ["a  b\nc a", 3],
  ["", 0],
])("%j has %i words", async (text, count) => {
  const wordsIn = await wordsInOf("docs/guides/own-server.md");
  expect(wordsIn(text)).toBe(count);
});
