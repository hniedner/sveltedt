import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import "./table.css";
import TablePage from "./TablePage.svelte";

mount(TablePage, { target: document.body });
