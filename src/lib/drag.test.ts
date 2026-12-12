import { describe, expect, it } from "vitest";
import { scrollStep } from "./drag.ts";

// The step of COL-47's auto-scroll in numbers: a band (the scroller's free box in the viewport: after the sticky
// columns, within the table's visible block extent) 600 px wide, from x 100 to 700 and y 0 to 300; the pointer's
// point; how long it has been in a zone (the ramp); the time since the last frame. Speeds are physical: a negative
// step scrolls left, so RTL needs no sign of its own
const band = { left: 100, right: 700, top: 0, bottom: 300 };

// @spec("COL-47")
describe("COL-47, the auto-scroll step: 50 px zones, 900 px/s at the edge and past it, a 400 ms ramp, 50 ms at most a frame", () => {
  it.each([
    ["the middle of the band", 400, 150, 400, 16, 0],
    ["the end zone's inner edge", 650, 150, 400, 16, 0],
    ["40 px into the end zone (depth 0.8)", 690, 150, 400, 16, 11.52],
    ["40 px into the start zone", 110, 150, 400, 16, -11.52],
    ["the end edge itself", 700, 150, 400, 16, 14.4],
    ["past the end edge", 750, 150, 400, 16, 14.4],
    ["past the start edge (over the sticky columns)", 50, 150, 400, 16, -14.4],
    ["the band's top row", 690, 0, 400, 16, 11.52],
    ["the band's bottom row", 690, 300, 400, 16, 11.52],
    ["above the band", 690, -1, 400, 16, 0],
    ["below the band", 690, 301, 400, 16, 0],
    ["past the end edge and below the band", 750, 301, 400, 16, 0],
    ["half the ramp (200 ms in the zone)", 690, 150, 200, 16, 5.76],
    ["no time in the zone yet", 690, 150, 0, 16, 0],
    ["past the ramp (1000 ms)", 690, 150, 1000, 16, 11.52],
    ["a frame of 200 ms, counted as 50", 690, 150, 400, 200, 36],
    ["a frame of 50 ms", 690, 150, 400, 50, 36],
  ])("%s: x %d, y %d, %d ms in the zone, a %d ms frame -> %d px", (...row) => {
    const [, x, y, held, frame, step] = row;
    expect(scrollStep(x, y, band, held, frame)).toBeCloseTo(step, 6);
  });

  it.each([
    ["99 px", 199, 0],
    ["100 px", 200, 900 * 0.9 * 0.016],
  ])(
    "a band %s wide, the pointer 5 px before its end: no zones under 100 px",
    (_, right, step) => {
      const narrow = { ...band, right };
      expect(scrollStep(right - 5, 150, narrow, 400, 16)).toBeCloseTo(step, 6);
    },
  );
});
