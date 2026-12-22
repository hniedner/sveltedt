import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import RankedPage from "./RankedPage.svelte";

// What the page's load would report of the server, and how long each answer takes (#1738)
const params = new URLSearchParams(location.search);
mount(RankedPage, {
  target: document.body,
  props: {
    semantic: params.get("semantic") !== "off",
    delay: Number(params.get("delay") ?? 0),
  },
});
