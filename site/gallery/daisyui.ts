import { mount } from "svelte";
import { followScheme } from "./scheme.ts";
import "@coding_doc/sveltedt/styles.css";
import "./gallery.css";
import "./daisyui.css";
import DaisyuiPage from "./DaisyuiPage.svelte";

// The stored scheme is applied before the page is mounted; the HTML and its stylesheets may paint once before this
// module runs, in the scheme they give on their own
followScheme();
mount(DaisyuiPage, { target: document.body });
