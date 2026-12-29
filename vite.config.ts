import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { execSync } from 'node:child_process';
import preprocess from 'svelte-preprocess';
import { defineConfig } from 'vite';

// The files whose content the landing page actually renders. Used to stamp
// sitemap.xml with a <lastmod> that only moves when the page really changes.
// Generating it per-request (`new Date()`) reported "today" forever, and
// search engines learn to distrust — and then ignore — a lastmod that is
// always fresh while the content never changes.
const LANDING_PAGE_SOURCES = [
	'src/routes/+page.svelte',
	'src/lib/components/sections/AboutSection.svelte'
];

const PROJECTS_PAGE_SOURCES = ['src/routes/projects/+page.svelte'];
const BOOK_PAGE_SOURCES = ['src/routes/book/+page.svelte', 'src/lib/data/books.json'];

function lastModified(sources: string[]): string {
	const candidates = [
		// Last commit that touched this page's content.
		`log -1 --format=%cI -- ${sources.join(' ')}`,
		// Shallow clones (Vercel) may not carry that commit; fall back to HEAD.
		'log -1 --format=%cI'
	];

	for (const args of candidates) {
		try {
			const out = execSync(`git ${args}`, {
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'ignore']
			}).trim();
			if (out) return out.split('T')[0];
		} catch {
			// git missing or no history available — try the next candidate
		}
	}

	// Last resort: build date. Still better than a per-request timestamp.
	return new Date().toISOString().split('T')[0];
}

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: preprocess(),
			adapter: adapter(),

			// One script instead of a dozen: when just one of several failed to load,
			// SvelteKit replaced a good page with its error page, which Google then
			// read as "noindex". If this one fails, the server's page simply stays.
			output: { bundleStrategy: 'single' },

			// SvelteKit emits the CSP itself so it can hash its own inline
			// hydration script — hand-rolling script-src would break hydration on
			// every build, since that script's content changes.
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					// 'unsafe-inline' is required, not laziness: Svelte's CSS
					// transitions (in:fade) inject a <style> element at runtime via
					// create_rule, which a strict style-src blocks — animations then
					// silently break. Acceptable here: the site has no user input,
					// no auth and no forms, so the style-injection XSS surface is nil.
					'style-src': ['self', 'unsafe-inline'],
					// The halftone images are pre-rendered and served from R2.
					'img-src': ['self', 'data:', 'https://vitae.r2.frandika.com'],
					'font-src': ['self'],
					// /journey fetches its road/boundary GeoJSON from the R2 CDN.
					// /book fetches today's list from a bucket of its own.
					'connect-src': ['self', 'https://vitae.r2.frandika.com', 'https://books.r2.frandika.com'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'object-src': ['none']
				}
			}
		})
	],
	define: {
		__LANDING_PAGE_LASTMOD__: JSON.stringify(lastModified(LANDING_PAGE_SOURCES)),
		__PROJECTS_LASTMOD__: JSON.stringify(lastModified(PROJECTS_PAGE_SOURCES)),
		__BOOK_LASTMOD__: JSON.stringify(lastModified(BOOK_PAGE_SOURCES))
	}
});
