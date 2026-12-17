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
  version: "0.18.0",
  features: [
    {
      name: "A table it cannot draw shows its alert, not a crash",
      sentence:
        'Input the table cannot draw (a hole in the columns, the sort list, expanded, the hidden columns or a filter\'s options, or a prop that is not valid) shows the one invalid-input alert and writes its code to the console, instead of throwing out of the render: on the full page with hover=yes, a value the table refuses, the table is replaced by "This table cannot be shown."',
      views: [
        {
          label: "The full page with a prop the table refuses",
          href: "/full.html?hover=yes",
          shows: "This table cannot be shown.",
        },
      ],
    },
    {
      name: "Enter in a selection box or the page-size select keeps its form",
      sentence:
        "Enter on a focused selection box or on the page-size select no longer submits a form around the table: on the selection page's form view, focus a box or the page-size select and press Enter; the test page counts the submit it would have made (it posts nothing), and the count stays 0.",
      views: [
        {
          label: "The selection page, inside a form",
          href: "/select.html?form",
          shows: "Save",
        },
      ],
    },
    {
      name: "The skip link's target has a name",
      sentence:
        'A press on "Skip past table" puts focus on an empty element at the end of the table that screen readers name "End of table" (messages.endOfTable): on the example page, press Tab to the link, then Enter.',
      views: [
        {
          label: "The example page",
          href: "/",
          shows: "Order 07",
        },
      ],
    },
    {
      name: "The current page is marked in forced colours",
      sentence:
        "In a forced-colours (high contrast) theme, where every page button's border shows and the fill is replaced, the pager's current page is underlined: open the pager page in such a theme and the current page's number is the underlined one.",
      views: [
        {
          label: "The pager page",
          href: "/pager.html",
          shows: "Showing 1 to 10 of 95 rows",
        },
      ],
    },
  ],
};
