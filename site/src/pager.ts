import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./table.css";
import PagerPage from "./PagerPage.svelte";

mount(PagerPage, { target: document.body });
