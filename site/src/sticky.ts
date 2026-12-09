import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import "./sticky.css";
import StickyPage from "./StickyPage.svelte";

mount(StickyPage, { target: document.body });
