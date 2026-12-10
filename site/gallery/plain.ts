import { mount } from "svelte";
import "@coding_doc/sveltedt/styles.css";
import "./gallery.css";
import "./plain.css";
import PlainPage from "./PlainPage.svelte";

mount(PlainPage, { target: document.body });
