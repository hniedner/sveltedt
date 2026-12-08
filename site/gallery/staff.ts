import { mount } from "svelte";
import "@coding_doc/sveltedt/styles.css";
import "../src/example-tokens.css";
import "./gallery.css";
import StaffPage from "./StaffPage.svelte";

mount(StaffPage, { target: document.body });
