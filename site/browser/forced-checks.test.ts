// @vitest-environment node
// When two shots of the forced-colours checks count as alike (site/browser/forced-checks.ts, #784): a redraw a few
// levels apart is alike, a planted ring is not, and a PNG the comparison does not decode cannot be checked
import { crc32, deflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { alike } from "./forced-checks.ts";

// A PNG of `width` by `height` pixels, each `pixel(x, y)`'s channels (3: colour type 2, 4: colour type 6), each row
// written with the given filter type
function png(
  width: number,
  height: number,
  pixel: (x: number, y: number) => number[],
  options: {
    filter?: number;
    depth?: number;
    type?: number;
    interlace?: number;
  } = {},
): Buffer {
  const { filter = 0, depth = 8, interlace = 0 } = options;
  const channels = pixel(0, 0).length;
  const type = options.type ?? (channels === 4 ? 6 : 2);
  const rows: number[] = [];
  for (let y = 0; y < height; y += 1) {
    const raw = Array.from({ length: width }, (_, x) => pixel(x, y)).flat();
    const above =
      y === 0
        ? raw.map(() => 0)
        : Array.from({ length: width }, (_, x) => pixel(x, y - 1)).flat();
    rows.push(filter);
    raw.forEach((value, i) => {
      const left = i >= channels ? (raw[i - channels] ?? 0) : 0;
      const up = above[i] ?? 0;
      const upLeft = i >= channels && y > 0 ? (above[i - channels] ?? 0) : 0;
      const p = left + up - upLeft;
      const [pa, pb, pc] = [
        Math.abs(p - left),
        Math.abs(p - up),
        Math.abs(p - upLeft),
      ];
      const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      const predicted =
        [0, left, up, Math.floor((left + up) / 2), paeth][filter] ?? 0;
      rows.push((value - predicted + 256) % 256);
    });
  }
  const chunk = (name: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(name, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([depth, type, 0, 0, interlace], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.from(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// A 40 by 40 grey shot with a darker glyph edge, as the measured pair (#784)
const grey = (x: number, y: number) => (x > 8 && x < 16 && y < 10 ? 142 : 230);
const shot = (
  change: (x: number, y: number, level: number) => number = (_x, _y, level) =>
    level,
  options: Parameters<typeof png>[3] = {},
  alpha = false,
) =>
  png(
    40,
    40,
    (x, y) => {
      const level = change(x, y, grey(x, y));
      return alpha ? [level, level, level, 255] : [level, level, level];
    },
    options,
  );
const at =
  (points: [number, number][], by: number) =>
  (x: number, y: number, level: number) =>
    points.some(([px, py]) => px === x && py === y) ? level + by : level;

describe("alike: two shots of the forced-colours checks", () => {
  test("the same shot is alike", () => {
    expect(alike(shot(), shot())).toBe(true);
  });

  test("the measured redraw, one level in two pixels, is alike", () => {
    expect(
      alike(
        shot(),
        shot(
          at(
            [
              [12, 4],
              [11, 5],
            ],
            1,
          ),
        ),
      ),
    ).toBe(true);
  });

  test("two levels in one pixel is alike", () => {
    expect(alike(shot(), shot(at([[12, 4]], 2)))).toBe(true);
  });

  test("three levels in one pixel differs", () => {
    expect(alike(shot(), shot(at([[12, 4]], 3)))).toBe(false);
  });

  test("a planted ring, a frame two pixels wide in another colour, differs", () => {
    const ring = (x: number, y: number, level: number) =>
      x < 2 || y < 2 || x > 37 || y > 37 ? 20 : level;
    expect(alike(shot(), shot(ring))).toBe(false);
  });

  test("shots of different sizes differ", () => {
    expect(
      alike(
        shot(),
        png(40, 39, (x, y) => [grey(x, y), grey(x, y), grey(x, y)]),
      ),
    ).toBe(false);
  });

  test("an RGB and an RGBA shot of the same opaque pixels are alike", () => {
    expect(alike(shot(), shot(undefined, {}, true))).toBe(true);
  });

  test.each([1, 2, 3, 4])(
    "rows written with filter type %i decode alike",
    (filter) => {
      expect(alike(shot(), shot(undefined, { filter }))).toBe(true);
      expect(alike(shot(), shot(at([[12, 4]], 3), { filter }))).toBe(false);
    },
  );

  test.each([
    ["a palette shot (colour type 3)", { type: 3, depth: 8 }],
    ["a 16-bit shot", { depth: 16 }],
    ["an interlaced shot", { interlace: 1 }],
  ] as const)("%s cannot be checked", (_name, options) => {
    expect(() => alike(shot(), shot(undefined, options))).toThrow(
      /^could not check: /,
    );
  });

  test("bytes that are no PNG cannot be checked", () => {
    expect(() => alike(shot(), Buffer.from("not a png"))).toThrow(
      /^could not check: /,
    );
  });
});
