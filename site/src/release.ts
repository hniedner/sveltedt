// The release list: the version it describes and, in order, one entry per new feature with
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
  version: "1.4.0",
  features: [
    {
      name: "Words for a page without rows",
      sentence:
        'A page without rows says "No rows on this page." where the total says there are some; it said "No data.", or "No matching rows." with a search or a filter.',
      views: [
        {
          label: "A page without rows, of 34 in all",
          href: "/table.html?rows=0&total=34",
          shows: "No rows on this page.",
        },
      ],
    },
  ],
};
