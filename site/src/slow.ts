import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./slow.css";
import SlowPage from "./SlowPage.svelte";

mount(SlowPage, { target: document.body });
