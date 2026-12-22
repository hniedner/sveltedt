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
  version: "1.1.0",
  features: [
    {
      name: "Search options",
      sentence:
        'A table can let its users choose how the search matches: the ranked page offers Match, by meaning or by words, in a labelled select beside the search field; choosing Words shows no matching row for "greek letters", choosing Meaning shows the ranked rows again, Reset table returns to Meaning, and Cancel during a slow search keeps the choice of the rows on screen.',
      views: [
        {
          label: "The ranked page with its Match select",
          href: "/ranked.html",
          shows: "Match",
        },
      ],
    },
    {
      name: "Only where the server supports it",
      sentence:
        "The select appears only when the application declares the option, which it does only where its server has search by meaning; on the ranked page reporting no search by meaning there is no select, and the table sends the requests it sent before.",
      views: [
        {
          label: "The ranked page without search by meaning",
          href: "/ranked.html?semantic=off",
          shows: "Epsilon",
        },
      ],
    },
    {
      name: "A recipe for ranked search",
      sentence:
        "The server guide's Ranked search results section shows rows a semantic search ranks best first, the Match select, a caption that names the best-first order only while it applies, and the datatables-backend calls that answer it; the ranked page proves each step.",
      views: [
        {
          label: "The ranked page, best match first",
          href: "/ranked.html",
          shows: "Ranked search",
        },
      ],
    },
  ],
};
