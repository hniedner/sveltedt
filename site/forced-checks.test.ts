// @vitest-environment node
// When two shots of the forced-colours checks count as alike (site/browser/forced-checks.ts, #784): a redraw a few
// levels apart is alike, a planted ring is not, and a PNG the comparison does not decode cannot be checked
import { crc32, deflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { alike } from "./browser/forced-checks.ts";

type Options = {
  depth?: number;
  type?: number;
  interlace?: number;
  // The image data as given (filter bytes included), instead of each pixel's row under filter type 0
  data?: readonly number[];
  // The deflated data split across this many IDAT chunks
  split?: number;
};

// A PNG of `width` by `height` pixels, each `pixel(x, y)`'s channels (3: colour type 2, 4: colour type 6), each row
// under filter type 0 (none), which needs no predictor: the decoder's predictors meet only `data` written out by hand
function png(
  width: number,
  height: number,
  pixel: (x: number, y: number) => number[],
  options: Options = {},
): Buffer {
  const { depth = 8, interlace = 0, split = 1 } = options;
  const channels = width && height ? pixel(0, 0).length : 3;
  const type = options.type ?? (channels === 4 ? 6 : 2);
  const data =
    options.data ??
    Array.from({ length: height }, (_, y) => [
      0,
      ...Array.from({ length: width }, (_, x) => pixel(x, y)).flat(),
    ]).flat();
  const chunk = (name: string, body: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    const named = Buffer.concat([Buffer.from(name, "ascii"), body]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(named));
    return Buffer.concat([length, named, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([depth, type, 0, 0, interlace], 8);
  const deflated = deflateSync(Buffer.from(data));
  const piece = Math.ceil(deflated.length / split);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    ...Array.from({ length: split }, (_, k) =>
      chunk("IDAT", deflated.subarray(k * piece, (k + 1) * piece)),
    ),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// A 40 by 40 grey shot with a darker glyph edge, as the measured pair (#784)
const grey = (x: number, y: number) => (x > 8 && x < 16 && y < 10 ? 142 : 230);
const shot = (
  change: (x: number, y: number, level: number) => number = (_x, _y, level) =>
    level,
  options: Options = {},
  alpha?: number,
) =>
  png(
    40,
    40,
    (x, y) => {
      const level = change(x, y, grey(x, y));
      return alpha === undefined
        ? [level, level, level]
        : [level, level, level, alpha];
    },
    options,
  );
const at =
  (points: [number, number][], by: number) =>
  (x: number, y: number, level: number) =>
    points.some(([px, py]) => px === x && py === y) ? level + by : level;
const both = (a: Buffer, b: Buffer) => [alike(a, b), alike(b, a)];

// The oracle of the row filters: images whose filtered rows were computed apart from this code, by the PNG
// specification's section 9.2 (Sub, Up, Average, Paeth), and whose plain pixels are given beside them
const RGB = [
  [
    [5, 200, 30],
    [15, 5, 61],
    [128, 77, 3],
  ],
  [
    [0, 180, 255],
    [1, 99, 140],
    [66, 250, 17],
  ],
];
// Its second row's second red byte is a Paeth tie: left 0, up 15, upper-left 5 predict up, not upper-left
const RGB_FILTERED: Record<number, number[]> = {
  1: [
    1, 5, 200, 30, 10, 61, 31, 113, 72, 198, 1, 0, 180, 255, 1, 175, 141, 65,
    151, 133,
  ],
  2: [
    2, 5, 200, 30, 15, 5, 61, 128, 77, 3, 2, 251, 236, 225, 242, 94, 79, 194,
    173, 14,
  ],
  3: [
    3, 5, 200, 30, 13, 161, 46, 121, 75, 229, 3, 254, 80, 240, 250, 7, 238, 2,
    162, 202,
  ],
  4: [
    4, 5, 200, 30, 10, 61, 31, 113, 72, 198, 4, 251, 236, 225, 242, 94, 141,
    194, 151, 212,
  ],
};
const RGBA = [
  [
    [10, 200, 30, 255],
    [250, 5, 61, 128],
  ],
  [
    [90, 180, 255, 0],
    [1, 99, 140, 77],
  ],
];
const RGBA_FILTERED: Record<number, number[]> = {
  1: [
    1, 10, 200, 30, 255, 240, 61, 31, 129, 1, 90, 180, 255, 0, 167, 175, 141,
    77,
  ],
  2: [2, 10, 200, 30, 255, 250, 5, 61, 128, 2, 80, 236, 225, 1, 7, 94, 79, 205],
  3: [
    3, 10, 200, 30, 255, 245, 161, 46, 1, 3, 85, 80, 240, 129, 87, 7, 238, 13,
  ],
  4: [
    4, 10, 200, 30, 255, 240, 61, 31, 129, 4, 80, 236, 225, 1, 7, 94, 141, 77,
  ],
};
const plain = (image: number[][][]) =>
  png(image[0]?.length ?? 0, image.length, (x, y) => image[y]?.[x] ?? []);
const filtered = (image: number[][][], data: number[] | undefined) =>
  png(image[0]?.length ?? 0, image.length, (x, y) => image[y]?.[x] ?? [], {
    data,
  });
// The same image with one channel of one pixel moved by `by`
const moved = (image: number[][][], channel: number, by: number) =>
  image.map((row, y) =>
    row.map((pixel, x) =>
      x === 1 && y === 1
        ? pixel.map((v, c) => (c === channel ? v + by : v))
        : pixel,
    ),
  );

describe("alike: two shots of the forced-colours checks", () => {
  test("the same shot is alike", () => {
    expect(alike(shot(), shot())).toBe(true);
  });

  test("the measured redraw, one level in two pixels, is alike", () => {
    const redraw = at(
      [
        [12, 4],
        [11, 5],
      ],
      1,
    );
    expect(both(shot(), shot(redraw))).toEqual([true, true]);
  });

  test.each([2, -2])(
    "%i levels in one pixel is alike, either way round",
    (by) => {
      expect(both(shot(), shot(at([[12, 4]], by)))).toEqual([true, true]);
    },
  );

  test.each([3, -3])(
    "%i levels in one pixel differs, either way round",
    (by) => {
      expect(both(shot(), shot(at([[12, 4]], by)))).toEqual([false, false]);
    },
  );

  test("a planted ring, a frame two pixels wide in another colour, differs", () => {
    const ring = (x: number, y: number, level: number) =>
      x < 2 || y < 2 || x > 37 || y > 37 ? 20 : level;
    expect(both(shot(), shot(ring))).toEqual([false, false]);
  });

  test.each([
    ["a row fewer", 40, 39],
    ["a column fewer", 39, 40],
    ["as many pixels in another shape", 20, 80],
  ])("shots of different sizes differ: %s", (_name, width, height) => {
    const flat = (w: number, h: number) => png(w, h, () => [230, 230, 230]);
    expect(both(flat(40, 40), flat(width, height))).toEqual([false, false]);
  });

  test("an RGB and an RGBA shot of the same opaque pixels are alike", () => {
    expect(both(shot(), shot(undefined, {}, 255))).toEqual([true, true]);
  });

  test("each channel counts: blue alone or alpha alone three levels apart differs", () => {
    expect(alike(plain(RGB), plain(moved(RGB, 2, 3)))).toBe(false);
    expect(alike(plain(RGBA), plain(moved(RGBA, 3, 3)))).toBe(false);
    expect(alike(plain(RGBA), plain(moved(RGBA, 3, 2)))).toBe(true);
  });

  test.each([1, 2, 3, 4])(
    "rows written with filter type %i decode to the oracle's pixels, RGB and RGBA",
    (filter) => {
      expect(alike(filtered(RGB, RGB_FILTERED[filter]), plain(RGB))).toBe(true);
      expect(
        alike(filtered(RGB, RGB_FILTERED[filter]), plain(moved(RGB, 0, 3))),
      ).toBe(false);
      expect(alike(filtered(RGBA, RGBA_FILTERED[filter]), plain(RGBA))).toBe(
        true,
      );
      expect(
        alike(filtered(RGBA, RGBA_FILTERED[filter]), plain(moved(RGBA, 1, 3))),
      ).toBe(false);
    },
  );

  test("data split across three IDAT chunks decodes as one", () => {
    expect(alike(shot(), shot(undefined, { split: 3 }))).toBe(true);
    expect(alike(shot(), shot(at([[12, 4]], 3), { split: 3 }))).toBe(false);
  });

  test.each([
    ["a palette shot", { type: 3 }, /colour type 3/],
    ["a 16-bit shot", { depth: 16 }, /bit depth 16/],
    ["an interlaced shot", { interlace: 1 }, /interlace 1/],
    [
      "a shot whose data ends a byte early",
      { data: [0, ...Array<number>(40 * 3 * 40 + 39 - 1).fill(230)] },
      /holds 4839 bytes, not 4840/,
    ],
    [
      "a row of filter type 5",
      { data: [5, ...Array<number>(40 * 3 * 40 + 39).fill(230)] },
      /filter type 5/,
    ],
  ] as const)(
    "%s cannot be checked, either way round",
    (_name, options, why) => {
      const bad = shot(undefined, options);
      expect(() => alike(shot(), bad)).toThrow(why);
      expect(() => alike(bad, shot())).toThrow(why);
      expect(() => alike(shot(), bad)).toThrow(/^could not check: /);
    },
  );

  test.each([
    [0, 0],
    [0, 5],
    [5, 0],
  ])("an empty shot, %i by %i, cannot be checked", (width, height) => {
    const empty = png(width, height, () => []);
    expect(() => alike(empty, empty)).toThrow(
      `could not check: a PNG shot of size ${width} by ${height}`,
    );
  });

  test("bytes that are no PNG, or a PNG cut short, cannot be checked", () => {
    expect(() => alike(shot(), Buffer.from("not a png"))).toThrow(
      /^could not check: /,
    );
    const whole = shot();
    expect(() => alike(shot(), whole.subarray(0, whole.length - 30))).toThrow(
      /^could not check: /,
    );
  });
});
