import { mount } from "svelte";
// PRD-P4's local reference page loads the shipped stylesheet and the example token set, and no other stylesheet
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import LocalBudgetPage from "./LocalBudgetPage.svelte";

mount(LocalBudgetPage, { target: document.body });
