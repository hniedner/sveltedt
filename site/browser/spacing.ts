// The spacing view's values as the page computes them (spec/site.md FULL-09; spec/table.md section 16's views): on
// r1's Name cell, of font size f, its line height, letter spacing and word spacing; the same and the bottom margin on
// a paragraph added to the page's main element; and whether a spacing stylesheet of the build is linked from the
// page's origin. The paragraph is removed again before the read returns
import { expect, type Page } from "@playwright/test";

export type Spacing = {
  f: number;
  lineHeight: number;
  letter: number;
  word: number;
  paragraph: {
    f: number;
    lineHeight: number;
    letter: number;
    word: number;
    margin: number;
  };
  linked: boolean;
};

// r1's Name cell: the box and details columns come first
const R1_NAME = "table tbody tr > :nth-child(3)";

export const spacingOf = (page: Page, at = R1_NAME): Promise<Spacing> =>
  page.evaluate((selector) => {
    const cell = document.querySelector(selector);
    if (cell === null) throw new Error(`could not check: no ${selector}`);
    const style = getComputedStyle(cell);
    const px = (value: string) => (value === "normal" ? 0 : parseFloat(value));
    // The paragraph holds other values of its own, set through the CSSOM without priority: only rules set with
    // !important override them, and the page's default line height already is 1.5
    const main = document.querySelector("main");
    if (main === null) throw new Error("could not check: no main");
    const paragraph = document.createElement("p");
    paragraph.textContent = "Spacing";
    for (const [name, value] of [
      ["line-height", "1"],
      ["letter-spacing", "0px"],
      ["word-spacing", "0px"],
      ["margin-bottom", "0px"],
    ])
      paragraph.style.setProperty(name, value);
    main.append(paragraph);
    const own = getComputedStyle(paragraph);
    const read = {
      f: parseFloat(style.fontSize),
      lineHeight: px(style.lineHeight),
      letter: px(style.letterSpacing),
      word: px(style.wordSpacing),
      paragraph: {
        f: parseFloat(own.fontSize),
        lineHeight: px(own.lineHeight),
        letter: px(own.letterSpacing),
        word: px(own.wordSpacing),
        margin: parseFloat(own.marginBottom),
      },
      linked: [...document.styleSheets].some(
        (sheet) =>
          sheet.href !== null &&
          new URL(sheet.href).origin === location.origin &&
          /\/assets\/spacing-[^/]*\.css$/.test(new URL(sheet.href).pathname),
      ),
    };
    paragraph.remove();
    return read;
  }, at);

// The spacing view is on: the spacing stylesheet is linked from the page's origin, and the WCAG values (+-0.5 px) hold
// on the cell `at` (r1's Name cell unless given) and on the paragraph, whose own values only !important overrides
export async function expectSpacing(page: Page, at = R1_NAME): Promise<void> {
  const read = await spacingOf(page, at);
  const near = (value: number, wanted: number) =>
    Math.abs(value - wanted) <= 0.5;
  const { paragraph } = read;
  expect(
    {
      linked: read.linked,
      lineHeight: near(read.lineHeight, 1.5 * read.f),
      letter: near(read.letter, 0.12 * read.f),
      word: near(read.word, 0.16 * read.f),
      paragraphLineHeight: near(paragraph.lineHeight, 1.5 * paragraph.f),
      paragraphLetter: near(paragraph.letter, 0.12 * paragraph.f),
      paragraphWord: near(paragraph.word, 0.16 * paragraph.f),
      margin: near(paragraph.margin, 2 * paragraph.f),
    },
    `could not check: the spacing values are not applied (${JSON.stringify(read)})`,
  ).toEqual({
    linked: true,
    lineHeight: true,
    letter: true,
    word: true,
    paragraphLineHeight: true,
    paragraphLetter: true,
    paragraphWord: true,
    margin: true,
  });
}
