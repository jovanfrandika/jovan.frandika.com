/**
 * The page as the server sent it, kept so that a script failing at start-up
 * doesn't cost visitors (or Google, which runs the scripts too) the content:
 * SvelteKit swaps a page that fails to start for the error page, and
 * +error.svelte then shows this copy instead. Animations and buttons are
 * missing from it, but the text, pictures and links are all there.
 */
type ServerPage = { path: string; title: string; head: string; main: string };

let kept: ServerPage | null = null;

/** Called from hooks.client.ts, which runs before the page starts. */
export function keepServerPage() {
	const main = document.querySelector('main');
	// /journey is nothing without its scripts, and an error page isn't worth keeping.
	if (!main || location.pathname === '/journey' || main.querySelector('.error-page')) return;
	const tags = document.head.querySelectorAll(
		'meta[name=description], meta[name^="twitter:"], meta[property^="og:"], link[rel=canonical]'
	);
	kept = {
		path: location.pathname,
		title: document.title,
		head: [...tags].map((tag) => tag.outerHTML).join(''),
		main: main.innerHTML
	};
}

export const serverPageFor = (path: string) => (kept?.path === path ? kept : null);
