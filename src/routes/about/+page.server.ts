import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// The bio page now lives at the root. /about was the canonical URL for a
// while and is what Search Console has crawled, so redirect permanently
// rather than 404ing it.
export const prerender = false;

export const load: PageServerLoad = () => {
	throw redirect(308, '/');
};
