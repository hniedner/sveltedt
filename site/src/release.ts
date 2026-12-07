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
  version: "0.6.0",
  features: [
    {
      name: "Large pages: every row, added in parts",
      sentence:
        "Every row given is drawn, with no virtualisation; more than 250 rows with new ids, at a mount or on a new page, are added in parts, the first 250 at once and 250 more after each frame, so the table page's 1,000 rows show their first part sooner and are all in the document after three frames, while rows already drawn stay.",
      views: [
        {
          label: "1,000 rows on the table page",
          href: "/table.html?rows=1000",
          shows: "Item 1000",
        },
      ],
    },
  ],
};
