// LOCAL-16's tables of date texts, read by its tests in Node (order.test.ts) and in each browser
// (site/browser/local-engines.spec.ts), so both run the same rows.

/** Each text that reads as a time, and that time. */
export const READS_AS: readonly (readonly [string, string])[] = [
  ["2024-01-05T10:00:00+02:00", "2024-01-05T08:00:00.000Z"],
  ["2024-01-05T10:00Z", "2024-01-05T10:00:00.000Z"],
  ["2024", "2024-01-01T00:00:00.000Z"],
  ["2024-02", "2024-02-01T00:00:00.000Z"],
  ["+002024-01-05", "2024-01-05T00:00:00.000Z"],
  ["2024-01-05 10:00:00.0019Z", "2024-01-05T10:00:00.001Z"],
  ["2024-01-05T10:00:00.0009Z", "2024-01-05T10:00:00.000Z"],
  ["2024-02-29", "2024-02-29T00:00:00.000Z"],
  ["2024-01-01T24:00:00Z", "2024-01-02T00:00:00.000Z"],
  ["2024-01-01T24:00Z", "2024-01-02T00:00:00.000Z"],
  ["2024-01-01 24:00:00.0000Z", "2024-01-02T00:00:00.000Z"],
  ["2024-01-01T24:00:00+02:00", "2024-01-01T22:00:00.000Z"],
  // The edges of each range: the guards keep them
  ["2024-12-31", "2024-12-31T00:00:00.000Z"],
  ["2024-01-05T00:00:00Z", "2024-01-05T00:00:00.000Z"],
  ["2024-01-05 23:59:59Z", "2024-01-05T23:59:59.000Z"],
  ["2024-01-05T10:00+23:59", "2024-01-04T10:01:00.000Z"],
  ["2024-01-05 10:00:00-23:59", "2024-01-06T09:59:00.000Z"],
  // A year below 0100 with a space for the T: V8's legacy parser, which reads such text, takes 0000 to 0049 as 2000 to
  // 2049 and 0050 to 0099 as 1950 to 1999; the year written is the time (a database's "no date" 0001-01-01)
  ["0001-01-01 00:00:00Z", "0001-01-01T00:00:00.000Z"],
  ["0099-12-31 23:59:59Z", "0099-12-31T23:59:59.000Z"],
  ["+000001-01-01 00:00:00Z", "0001-01-01T00:00:00.000Z"],
  // A time after a year, or a year and month: ECMAScript's format allows it after each date form, and every engine
  // reads it alike, with a space for the T too (MEASURED 2026-12-17: Node, Chromium, Firefox and WebKit of
  // Playwright 1.66)
  ["2024T10:00Z", "2024-01-01T10:00:00.000Z"],
  ["2024-02T10:00Z", "2024-02-01T10:00:00.000Z"],
  ["2024-02 10:00:30.5+01:00", "2024-02-01T09:00:30.500Z"],
  ["2024T10:00+02:00", "2024-01-01T08:00:00.000Z"],
  ["2024-02T24:00Z", "2024-02-02T00:00:00.000Z"],
  // ISO 8601's basic form of a date, as many exports write it, which no engine reads itself
  ["20240105", "2024-01-05T00:00:00.000Z"],
  ["20240229", "2024-02-29T00:00:00.000Z"],
];

/** Texts outside the format, the calendar or the clock, each empty. A comment names the engines whose own Date.parse
 * reads the text, so that only the source's guards empty it there; V8 is Node's and Chromium's (MEASURED 2026-12-06:
 * Node 26.13.1, Chromium 159, Firefox 159, WebKit 27.2). */
export const EMPTY: readonly string[] = [
  "2024-1-5", // every engine
  // Eight digits that are no day, and other lengths: a number that is not a date
  "20230229",
  "20241301",
  "202401",
  "202401051",
  "20240105T1000Z",
  "20240105T10:00Z", // the date in the basic form, the time in the extended one
  "+0120240105",
  "2024-02-30", // V8, Firefox
  "2023-02-29", // V8, Firefox
  "2024-00-10", // Firefox
  "2024-01-00", // Firefox
  "2024-01-01T24:30:00Z",
  "2024-01-01T10:60:00Z",
  "2024-01-01T10:00:60Z", // WebKit
  "2024-01-05T10:00:00+24:00",
  "-000000-01-01", // V8, Firefox
  "2024-01-05 10:00:00+24:00", // V8, Firefox
  "2024-01-01 24:00:00.0001Z", // every engine
  "0001-13-01", // V8, Firefox
  "2024-01-01 25:00:00Z", // Firefox
  "2024-01-01 10:60:00Z", // Firefox
  "2024-01-01 10:00:60Z", // Firefox, WebKit
  "2024-01-05 10:00+02:60", // Firefox
  "2024T24:30Z",
  "2024-02 25:00Z",
];
