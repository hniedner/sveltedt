import { mount } from "svelte";
import "./app.css";
import "@hniedner/sveltedt/styles.css";
import "./sort.css";
import SortPage from "./SortPage.svelte";

mount(SortPage, { target: document.body });
