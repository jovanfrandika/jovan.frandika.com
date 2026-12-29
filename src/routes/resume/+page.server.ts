import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// The timeline moved to /journey. Old links (CVs, bookmarks, the nav of any
// cached page) keep working via a permanent redirect.
export const prerender = false;

export const load: PageServerLoad = () => {
	throw redirect(308, '/journey');
};
