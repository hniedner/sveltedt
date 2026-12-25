// The address page in an application whose layout loads something for each address, so a navigation takes a while: a
// test holds that request. The layout reads the address, which makes SvelteKit run this load at each change of it
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = ({ url }) => ({ search: url.search });
