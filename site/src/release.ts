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
  version: "1.3.1",
  features: [
    {
      name: "A last page that is there",
      sentence:
        'Press "Last page" while a search still loads and the table shows the last page of what the search finds, where it said that no row matches. This site answers at once: to see it, slow the network down in the browser\'s developer tools.',
      views: [
        {
          label: "A table with a search and pages from a server",
          href: "/linked-server.html",
          shows: "Linked views, rows from a server",
        },
      ],
    },
  ],
};
