import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// The Spotify-powered /music page has been retired to keep the site to two
// focused, fully SSR'd pages (the bio at / and /journey). Redirect permanently
// instead of letting it 404, in case it's bookmarked or was ever crawled.
export const prerender = false;

export const load: PageServerLoad = () => {
	throw redirect(308, '/');
};
