// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
// and what to do when importing types
declare namespace App {
	interface Locals {
		userid: string;
	}

	interface PageState {
		/** /book: the book taken off the shelf. */
		book?: string;
	}

	// interface PageData {}

	// interface PageError {}

	// interface Platform {}
}

// Injected at build time by vite.config.ts — the date the landing page's
// content last changed in git, used for sitemap.xml's <lastmod>.
declare const __LANDING_PAGE_LASTMOD__: string;
declare const __PROJECTS_LASTMOD__: string;
declare const __BOOK_LASTMOD__: string;
