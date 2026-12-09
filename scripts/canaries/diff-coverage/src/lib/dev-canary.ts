// The diff-coverage canary's development-only lines (8 and 9 run only where esm-env's DEV is true): the planted Vitest
// report leaves both uncovered; the planted dev-server entry of v8.json ran `warned(true)` on a Vite development
// server, so only line 9 stays uncovered once the browser figure is read
import { DEV } from "esm-env";

export const warned = (on: boolean): string => {
  if (!DEV) return "";
  if (on) return "warned";
  return "quiet";
};
