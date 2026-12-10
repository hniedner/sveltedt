import { mount } from "svelte";
import { followScheme } from "./scheme.ts";
import "@coding_doc/sveltedt/styles.css";
import "./gallery.css";
import "./plain.css";
import PlainPage from "./PlainPage.svelte";

// The stored scheme is applied before the page is drawn, so it never shows in the other scheme first
followScheme();
mount(PlainPage, { target: document.body });
