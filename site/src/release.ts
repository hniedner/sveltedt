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
  version: "0.10.0",
  features: [
    {
      name: "A compact density and size tokens",
      sentence:
        "The density prop's compact value lowers the header, body and footer cells' padding to the compact padding tokens and changes nothing else, and eleven size tokens set the cells' font sizes and padding, the rows' minimum height, the corner radius, the sort mark, the header cells' alignment and the fields' padding. The list page shows the compact table with the example token set, in its light and its dark set.",
      views: [
        {
          label: "The compact list page, light",
          href: "/?density=compact",
          shows: "Order 07",
        },
        {
          label: "The compact list page, dark",
          href: "/?tokens=dark&density=compact",
          shows: "Order 07",
        },
      ],
    },
  ],
};
