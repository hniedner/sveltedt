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
  version: "0.8.2",
  features: [
    {
      name: "Large pages in parts, also under experimental.async",
      sentence:
        "When rows changes to more than 250 rows not drawn yet, the table draws the first 250 at once and the rest 250 after each frame, now also when the application compiles with Svelte's experimental.async, where every new row was drawn and all but 250 removed again in one long update: the table page with 1,000 rows adds them in parts and ends with Item 1000. This site is compiled without that option, so it shows the parts as before; the unit tests cover the option.",
      views: [
        {
          label: "The table page with 1,000 rows",
          href: "/table.html?rows=1000",
          shows: "Item 1000",
        },
      ],
    },
  ],
};
