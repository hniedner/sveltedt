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
  version: "0.14.0",
  features: [
    {
      name: "The live row count answers each search, filter and sort",
      sentence:
        "After a search, a filter or a sort the table's hidden live count is spoken once, 400 ms after the last change, also when the number stays the same: on the local data page, press Name to sort by it, and a screen reader says 10 rows displayed 400 ms later, though the page still shows 10 rows.",
      views: [
        {
          label: "The local data page",
          href: "/local.html",
          shows: "Item 22",
        },
      ],
    },
    {
      name: "A find field in the column chooser",
      sentence:
        "With more than 10 columns the column chooser opens with focus on a field Find columns above its entries (on the columns page with 11 columns, open Columns); typing narrows the entries shown to those whose label holds the text, and No columns match. is said when none does.",
      views: [
        {
          label: "The columns page with 11 columns",
          href: "/columns.html?many=8",
          shows: "Extra 8",
        },
      ],
    },
  ],
};
