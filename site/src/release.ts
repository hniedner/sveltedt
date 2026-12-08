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
  version: "0.8.0",
  features: [
    {
      name: "No-match message",
      sentence:
        'While the table is ready with no rows and its search or a column filter applies, its one body cell says "No matching rows." (messages.noMatch) in place of "No data.": on the local page, type a word no row holds into Search.',
      views: [
        {
          label: "Search on the local page",
          href: "/local.html",
          shows: "Item 22",
        },
      ],
    },
    {
      name: "Search placeholder",
      sentence:
        "The search box may show a placeholder text (messages.searchPlaceholder), none by default, in the control border's colour at full opacity, while its label stays its name: the host page's Search box shows \"Name or id\".",
      views: [
        {
          label: "The search placeholder on the host page",
          href: "/host-none.html?controls&placeholder",
          shows: "Search",
        },
      ],
    },
    {
      name: "Row header cells",
      sentence:
        "A column's rowHeader makes its body cells row headers (th scope=\"row\"), which a screen reader reads as the row's name, with the look of the other cells: on the host page, Name's cells Beta and alpha are row headers.",
      views: [
        {
          label: "Row headers on the host page",
          href: "/host-none.html?rowheader",
          shows: "Beta",
        },
      ],
    },
  ],
};
