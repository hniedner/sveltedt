// The release list (spec/site.md, section 10): the version it describes and, in order, one entry per new feature with
// the example views that show it. The "New in this release" page is built from it; rewrite it for every release.

/** One example view of a feature: its link text, its site path and a text the view shows (NEW-03). */
export interface View {
  label: string;
  href: string;
  shows: string;
}
/** One new feature: its name, one sentence and its views. */
export interface Feature {
  name: string;
  sentence: string;
  views: View[];
}
export interface Release {
  version: string;
  features: Feature[];
}

// Each sentence is true of the views it links: where a test page only records a press, the sentence says so.
export const release: Release = {
  version: "0.12.0",
  features: [
    {
      name: "A 24 px target for every selection box",
      sentence:
        "Each row's box and the header box sit in a label (class sdt-box) across the selection cell's width and at least 24 px tall, so a press anywhere on that band selects, as WCAG 2.5.8 asks, while the box keeps its size (and, on a line of 24 px or more, its place); in a table without resizable columns the box and details columns are now only as wide as their content (44 and 54 px on the selection page, where they were 111 and 181 px in Chromium) and the data columns get the space, Name, Code and Date there about 20 % wider; in Firefox a Shift press on the band outside the box gives no range, so Shift-click the box itself: on the full page, a press beside a row's box selects the row.",
      views: [
        {
          label: "The full page",
          href: "/full.html",
          shows: "Full page",
        },
        {
          label: "The selection page, without resizable columns",
          href: "/select.html",
          shows: "Selection and child rows",
        },
      ],
    },
  ],
};
