import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import "./sticky.css";
import StickyPage from "./StickyPage.svelte";

// `?framed=<width>x<height>`: mounted by this page's script into the document of an iframe of that size, after a field
// "Outside" of the page itself
const framed = new URLSearchParams(location.search).get("framed");
if (framed === null) mount(StickyPage, { target: document.body });
else {
  const [width = "", height = ""] = framed.split("x");
  const field = document.createElement("input");
  field.ariaLabel = "Outside";
  const frame = document.createElement("iframe");
  frame.title = "Table";
  frame.width = width;
  frame.height = height;
  frame.src = "/frame.html";
  frame.addEventListener("load", () => {
    const inner = frame.contentDocument as Document;
    for (const sheet of document.querySelectorAll('link[rel="stylesheet"]'))
      inner.head.append(inner.importNode(sheet));
    mount(StickyPage, { target: inner.body });
  });
  document.body.append(field, frame);
}
