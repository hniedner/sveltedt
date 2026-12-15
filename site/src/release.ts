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
  version: "0.17.0",
  features: [
    {
      name: "The table draws its own focus ring",
      sentence:
        "The table's controls, its region and the table itself show a solid 2 px ring in the new --sdt-focus token when they take keyboard focus, in place of the browser's ring: on the example page, press Tab into the table and each control shows the page's blue ring as it takes focus; with the dark tokens the ring is light blue.",
      views: [
        {
          label: "The example page",
          href: "/",
          shows: "Order 07",
        },
        {
          label: "The example page, dark tokens",
          href: "/?tokens=dark",
          shows: "Order 07",
        },
      ],
    },
  ],
};
