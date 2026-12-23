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
  version: "1.2.0",
  features: [
    {
      name: "A new column width is announced",
      sentence:
        'In the Columns dialog of the full page, "Narrower" and "Wider" under a column\'s "More actions" tell a screen reader the column\'s new width, as the move buttons tell its new place; nothing changes on screen.',
      views: [
        {
          label: "The full page, with its Columns dialog",
          href: "/full.html",
          shows: "Full page",
        },
      ],
    },
  ],
};
