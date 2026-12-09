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
  version: "0.9.0",
  features: [
    {
      name: "A first page loaded on the server",
      sentence:
        "The connection helper takes the answer your server loaded for its first query, so the server's HTML already shows the rows and no request goes out on mount, and createConnectionRequest builds the request for that query. The connection page loads its orders through the helper in the browser, as this site renders no page on a server; the consumer project's first-page page shows the server-loaded page.",
      views: [
        {
          label: "The connection page",
          href: "/connection.html",
          shows: "Order 07",
        },
      ],
    },
  ],
};
