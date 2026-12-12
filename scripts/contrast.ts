// WCAG 2's relative luminance and contrast ratio of opaque sRGB colours, as channels 0 to 1: one formula for the
// stylesheet step's token pairs (THEME-17) and the browser tests that read painted colours

/** WCAG 2's relative luminance of [r, g, b], each 0 to 1. */
export function luminance([r = 0, g = 0, b = 0]: number[]): number {
  const linear = (v: number) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG 2's contrast ratio of two opaque colours, each [r, g, b] 0 to 1. */
export function contrast(one: number[], two: number[]): number {
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
