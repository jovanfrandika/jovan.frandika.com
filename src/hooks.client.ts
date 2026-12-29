import { keepServerPage } from '#lib/serverPage.ts';

keepServerPage();

// Suppress console warnings globally
if (typeof window !== 'undefined') {
	const originalWarn = console.warn;
	console.warn = (...args) => {
		const message = args[0]?.toString() || '';

		// Suppress SvelteKit "unknown prop" warnings
		if (message.includes('was created with unknown prop')) {
			return;
		}

		// Pass through all other warnings
		originalWarn.apply(console, args);
	};
}
