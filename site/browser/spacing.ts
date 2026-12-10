// The spacing view's values as the page computes them (spec/site.md FULL-08; spec/table.md section 16's views): on
// r1's Name cell, of font size f, its line height, letter spacing and word spacing; on a paragraph added to the page's
// main element, its bottom margin and font size. The paragraph is removed again before the read returns
import { expect, type Page } from "./fixture.ts";

export type Spacing = {
  f: number;
  lineHeight: number;
  letter: number;
  word: number;
  margin: number;
  paragraphFont: number;
};

export const spacingOf = (page: Page): Promise<Spacing> =>
  page.evaluate(() => {
    // r1's Name cell: the box and details columns come first
    const cell = document.querySelector("table tbody tr > :nth-child(3)");
    if (cell === null) throw new Error("could not check: no body cell");
    const style = getComputedStyle(cell);
    const px = (value: string) => (value === "normal" ? 0 : parseFloat(value));
    const paragraph = document.createElement("p");
    paragraph.textContent = "Spacing";
    document.querySelector("main")?.append(paragraph);
    const own = getComputedStyle(paragraph);
    const read = {
      f: parseFloat(style.fontSize),
      lineHeight: px(style.lineHeight),
      letter: px(style.letterSpacing),
      word: px(style.wordSpacing),
      margin: parseFloat(own.marginBottom),
      paragraphFont: parseFloat(own.fontSize),
    };
    paragraph.remove();
    return read;
  });

// The spacing view is on: the cell's values are the WCAG ones (+-0.5 px), and so is the paragraph's margin
export async function expectSpacing(page: Page): Promise<void> {
  const read = await spacingOf(page);
  const near = (value: number, wanted: number) =>
    Math.abs(value - wanted) <= 0.5;
  expect(
    {
      lineHeight: near(read.lineHeight, 1.5 * read.f),
      letter: near(read.letter, 0.12 * read.f),
      word: near(read.word, 0.16 * read.f),
      margin: near(read.margin, 2 * read.paragraphFont),
    },
    `could not check: the spacing values are not applied (${JSON.stringify(read)})`,
  ).toEqual({ lineHeight: true, letter: true, word: true, margin: true });
}
