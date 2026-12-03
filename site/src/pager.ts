import { mount } from "svelte";
import "./app.css";
import "@hniedner/sveltedt/styles.css";
import "./table.css";
import PagerPage from "./PagerPage.svelte";

mount(PagerPage, { target: document.body });
