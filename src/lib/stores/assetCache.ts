import { writable } from 'svelte/store';
import { browser } from '$app/env';

interface CacheLoadState {
	isLoading: boolean;
	progress: number;
	loaded: boolean;
}

interface CachedAsset {
	url: string;
	data: ArrayBuffer;
	timestamp: number;
}

const CACHE_NAME = 'vitae-assets-v1';
const CACHE_EXPIRY_MS = 14 * 24 * 60 * 60 * 1000; // 2 weeks

// Check if user agent is a bot/crawler
export function isBot(): boolean {
	if (!browser) return true;
	const userAgent = navigator.userAgent.toLowerCase();
	const botPatterns = [
		'googlebot',
		'bingbot',
		'slurp',
		'duckduckbot',
		'baiduspider',
		'yandexbot',
		'facebookexternalhit',
		'twitterbot',
		'rogerbot',
		'linkedinbot',
		'embedly',
		'quora link preview',
		'showyoubot',
		'outbrain',
		'pinterest',
		'slackbot',
		'vkshare',
		'w3c_validator',
		'whatsapp',
		'telegrambot',
		'headlesschrome',
		'phantomjs'
	];
	return botPatterns.some((bot) => userAgent.includes(bot));
}

// Open IndexedDB for caching
async function openCache(): Promise<IDBDatabase | null> {
	if (!browser || !window.indexedDB) return null;

	return new Promise((resolve) => {
		const request = indexedDB.open(CACHE_NAME, 1);

		request.onerror = () => resolve(null);
		request.onsuccess = () => resolve(request.result);

		request.onupgradeneeded = (event) => {
			const db = (event.target as IDBOpenDBRequest).result;
			if (!db.objectStoreNames.contains('assets')) {
				db.createObjectStore('assets', { keyPath: 'url' });
			}
		};
	});
}

// Get cached asset
async function getCachedAsset(url: string): Promise<ArrayBuffer | null> {
	const db = await openCache();
	if (!db) return null;

	return new Promise((resolve) => {
		const transaction = db.transaction(['assets'], 'readonly');
		const store = transaction.objectStore('assets');
		const request = store.get(url);

		request.onsuccess = () => {
			const cached: CachedAsset | undefined = request.result;
			if (cached) {
				const age = Date.now() - cached.timestamp;
				if (age < CACHE_EXPIRY_MS) {
					resolve(cached.data);
					return;
				}
			}
			resolve(null);
		};

		request.onerror = () => resolve(null);
	});
}

// Cache asset
async function cacheAsset(url: string, data: ArrayBuffer): Promise<void> {
	const db = await openCache();
	if (!db) return;

	const transaction = db.transaction(['assets'], 'readwrite');
	const store = transaction.objectStore('assets');
	const cached: CachedAsset = {
		url,
		data,
		timestamp: Date.now()
	};
	store.put(cached);
}

// Fetch asset with caching - returns ArrayBuffer
export async function fetchAssetWithCache(url: string): Promise<ArrayBuffer> {
	// Only run in browser
	if (!browser) {
		return new ArrayBuffer(0);
	}

	// Try to get from cache first
	const cached = await getCachedAsset(url);
	if (cached) {
		return cached;
	}

	// Fetch from network
	const response = await fetch(url);
	const data = await response.arrayBuffer();

	// Cache for future use
	await cacheAsset(url, data);

	return data;
}

// Fetch JSON with caching - returns parsed JSON
export async function fetchJsonWithCache<T>(url: string): Promise<T> {
	const buffer = await fetchAssetWithCache(url);
	const text = new TextDecoder().decode(buffer);
	return JSON.parse(text);
}

// Create a generic asset loader store
export function createAssetLoaderStore(_id: string) {
	const { subscribe, set, update } = writable<CacheLoadState>({
		isLoading: false,
		progress: 0,
		loaded: false
	});

	let assetsLoaded = false;

	async function preloadAssets(
		assetUrls: string[],
		options?: {
			minLoadTime?: number;
			onAssetLoaded?: (url: string, data: ArrayBuffer) => void;
		}
	): Promise<Map<string, ArrayBuffer>> {
		const results = new Map<string, ArrayBuffer>();

		// Skip loading for bots/crawlers
		if (isBot()) {
			set({ isLoading: false, progress: 100, loaded: true });
			assetsLoaded = true;
			return results;
		}

		if (assetsLoaded || !browser) {
			set({ isLoading: false, progress: 100, loaded: true });
			return results;
		}

		update((state) => ({ ...state, isLoading: true, progress: 0 }));

		const startTime = Date.now();
		const minLoadTime = options?.minLoadTime ?? 100;
		const totalAssets = assetUrls.length;
		let loadedCount = 0;

		const loadPromises = assetUrls.map(async (url) => {
			try {
				const data = await fetchAssetWithCache(url);
				results.set(url, data);
				options?.onAssetLoaded?.(url, data);

				loadedCount++;
				const progress = (loadedCount / totalAssets) * 100;
				update((state) => ({ ...state, progress }));
			} catch (error) {
				console.error(`Failed to load asset: ${url}`, error);
				loadedCount++;
				const progress = (loadedCount / totalAssets) * 100;
				update((state) => ({ ...state, progress }));
			}
		});

		await Promise.all(loadPromises);

		// Ensure minimum loading time
		const elapsed = Date.now() - startTime;
		const remaining = minLoadTime - elapsed;

		if (remaining > 0) {
			await new Promise((resolve) => setTimeout(resolve, remaining));
		}

		assetsLoaded = true;
		set({ isLoading: false, progress: 100, loaded: true });

		return results;
	}

	function reset() {
		assetsLoaded = false;
		set({ isLoading: false, progress: 0, loaded: false });
	}

	return {
		subscribe,
		preloadAssets,
		reset,
		isLoaded: () => assetsLoaded
	};
}

// Pre-created loader for resume page
export const resumeAssetLoader = createAssetLoaderStore('resume');

// Clear the shared IndexedDB asset cache
export async function clearAssetCache(): Promise<void> {
	if (!browser || !window.indexedDB) return;

	return new Promise((resolve) => {
		const request = indexedDB.deleteDatabase(CACHE_NAME);
		request.onsuccess = () => resolve();
		request.onerror = () => resolve();
	});
}
