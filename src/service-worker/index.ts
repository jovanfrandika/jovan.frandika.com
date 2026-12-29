/**
 * Keeps the site working without a connection.
 *
 * - The pages, the script, the styles and the fonts are saved together when a
 *   version is installed, so a saved page always finds the script it asks for.
 * - Pages still come from the network first: the saved copy is for being offline
 *   or on a connection that doesn't answer. Nobody gets stuck on an old version.
 * - Pictures and the world map's lines are shown from the saved copy and
 *   refreshed behind it.
 * - The city roads aren't handled here: /journey keeps them in IndexedDB.
 */
import { version } from '$app/env';
import { immutable, prerendered } from '$app/manifest';
import { self } from '$app/service-worker';
import { PUBLIC_R2_URL } from '$app/env/public';

const SITE = `site-${version}`;
const MEDIA = 'media-v1';
const PATIENCE_MS = 4000;

// The build lists paths without the first slash.
const absolute = ({ path }: { path: string }) => new URL(path, self.location.origin).pathname;

const pages = prerendered.map(absolute).filter((path) => !path.includes('.'));
// Every browser that has service workers reads woff2, and Fira Mono is only for code.
const files = immutable.map(absolute).filter((path) => !/\.woff$|fira-mono/.test(path));
const icons = ['/favicon.png', '/logo-192.png', '/manifest.json'];

const media = [
	'halftone/owl-eyes-halftone.png',
	'halftone/alexander-halftone.png',
	'halftone/forge-wide-halftone.webp',
	'halftone/forge-tall-halftone.webp',
	'world-lines.json'
].map((path) => `${PUBLIC_R2_URL}/${path}`);

async function saveSite() {
	const cache = await caches.open(SITE);
	await Promise.all(
		[...pages, ...files, ...icons].map(async (path) => {
			// Past the browser's own cache, which may still hold the last version.
			const response = await fetch(new Request(path, { cache: 'reload' }));
			if (!response.ok) throw new Error(`${path}: ${response.status}`);
			// Old addresses that lead to another page.
			if (!response.redirected) await cache.put(path, response);
		})
	);
}

async function saveMedia() {
	const cache = await caches.open(MEDIA);
	for (const url of media) {
		if (await cache.match(url, { ignoreVary: true })) continue;
		await refresh(cache, url).catch(() => {});
	}
}

async function refresh(cache: Cache, url: string) {
	// Asked for with CORS, unlike a plain <img>, or it would count for far more
	// than its size against the storage limit.
	const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
	if (response.ok) await cache.put(url, response.clone());
	return response;
}

async function page(request: Request, path: string) {
	const saved = await (await caches.open(SITE)).match(path);
	if (!saved) return fetch(request);
	const network = fetch(request);
	const patience = new Promise<Response>((resolve) =>
		setTimeout(() => resolve(saved.clone()), PATIENCE_MS)
	);
	return Promise.race([network, patience]).catch(() => saved);
}

self.addEventListener('install', (event) => {
	event.waitUntil(saveSite().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const name of await caches.keys())
				if (name !== SITE && name !== MEDIA) await caches.delete(name);
			await self.clients.claim();
		})()
	);
});

// Sent by the layout a while after the page has loaded.
self.addEventListener('message', (event) => {
	if (event.data === 'save-media') event.waitUntil(saveMedia());
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);

	if (media.includes(url.href)) {
		event.respondWith(
			(async () => {
				const cache = await caches.open(MEDIA);
				const saved = await cache.match(url.href, { ignoreVary: true });
				const fresh = refresh(cache, url.href);
				if (!saved) return fresh.catch(() => fetch(request));
				event.waitUntil(fresh.catch(() => {}));
				return saved;
			})()
		);
		return;
	}

	if (url.origin !== self.location.origin) return;

	if (request.mode === 'navigate') {
		event.respondWith(page(request, url.pathname));
	} else if (files.includes(url.pathname) || icons.includes(url.pathname)) {
		event.respondWith(
			(async () => {
				const saved = await (await caches.open(SITE)).match(url.pathname);
				return saved ?? fetch(request);
			})()
		);
	}
});
