import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// /parallax was replaced by the bio page (see PR #54), which now lives at the
// root. Google may still have the old URL crawled/indexed from before the
// change, so redirect it permanently instead of letting it 404 — that
// consolidates link equity and lets Google drop the stale URL.
export const prerender = false;

export const load: PageServerLoad = () => {
	throw redirect(308, '/');
};
