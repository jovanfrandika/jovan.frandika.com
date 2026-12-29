<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { page, navigating } from '$app/state';
	import { afterNavigate, refreshAll } from '$app/navigation';
	import { navigationLoader, isNavigating } from '#lib/stores/navigationLoader.ts';
	import { clearAssetCache, resumeAssetLoader } from '#lib/stores/assetCache.ts';
	import { mapReady } from '#lib/stores/mapReady.ts';
	import LoadingScreen from '#lib/components/LoadingScreen.svelte';
	import '../app.css';

	let { children }: { children: Snippet } = $props();

	const currentRoute = $derived(page.url.pathname);

	// Check active states
	const isHome = $derived(currentRoute === '/');
	const isProjects = $derived(currentRoute === '/projects');
	const isBook = $derived(currentRoute === '/book');
	const isJourney = $derived(currentRoute === '/journey');

	// On /journey the loading screen stays up until the map is drawn (see
	// mapReady). This is also true in the server HTML, so a direct visit opens
	// on the loader rather than flashing the empty map first; the <noscript>
	// rule below hides it for visitors without JS, who'd otherwise never see
	// it go away.
	const holdForMap = $derived(isJourney && !$mapReady && page.status === 200);

	// Track navigation state
	$effect(() => {
		if (navigating.to) navigationLoader.startNavigation();
	});

	// Use afterNavigate to ensure DOM is ready before hiding
	afterNavigate(() => {
		navigationLoader.finishNavigation();
	});

	// Pictures for offline visits: well after this page has loaded its own things,
	// and not for visitors who asked their browser to save data.
	onMount(() => {
		const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
		if (!('serviceWorker' in navigator) || connection?.saveData) return;
		const timer = setTimeout(async () => {
			const { active } = await navigator.serviceWorker.ready;
			active?.postMessage('save-media');
		}, 6000);
		return () => clearTimeout(timer);
	});

	async function handleRefresh() {
		navigationLoader.startNavigation();

		// Routes with asset caching need cache reset
		if (isJourney) {
			// Offline, the saved maps are all there is.
			if (navigator.onLine) await clearAssetCache();
			resumeAssetLoader.reset();
			window.location.reload();
		} else {
			// Simple pages just need data refresh
			await refreshAll();
			navigationLoader.finishNavigation();
		}
	}
</script>

<!-- Navigation Loading Screen -->
<svelte:head>
	<noscript>
		<style>
			.loading-screen {
				display: none !important;
			}
		</style>
	</noscript>
</svelte:head>

<LoadingScreen isLoading={holdForMap} isNavigating={$isNavigating} />

<!-- Global navigation: a quiet top bar after the Koru landing page — serif
     wordmark left, small sans links right. aria-current carries the active page
     for assistive tech; the old dots only signalled it with a class. -->
<header class="site-nav">
	<a class="wordmark" href="/" aria-label="Jovan Frandika — home"
		><span class="letter">J</span><span class="letter">F</span></a
	>
	<nav aria-label="Primary">
		<a href="/" aria-current={isHome ? 'page' : undefined}>About</a>
		<a href="/projects" aria-current={isProjects ? 'page' : undefined}>Projects</a>
		<a href="/book" aria-current={isBook ? 'page' : undefined}>Books</a>
		<a href="/journey" aria-current={isJourney ? 'page' : undefined}>Journey</a>
		<button class="refresh-btn" onclick={handleRefresh} aria-label="Refresh page" title="Refresh">
			<svg
				width="15"
				height="15"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
				<path d="M3 3v5h5" />
				<path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
				<path d="M16 21h5v-5" />
			</svg>
		</button>
	</nav>
</header>

<main class="simple-main">
	{@render children()}
</main>

<style>
	.site-nav {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 10000;
		height: var(--nav-h);
		box-sizing: border-box;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0 1.25rem;
		background: var(--paper);
		border-bottom: 1px solid var(--rule);
	}

	/* The global stylesheet turns links white and bolds them on hover; every
	   link here sets colour and weight explicitly so neither leaks in. */
	.wordmark,
	.wordmark:hover {
		font-family: var(--font-serif);
		font-size: 1.65rem;
		font-weight: 400;
		letter-spacing: 0.01em;
		color: var(--ink);
		white-space: nowrap;
	}

	/* The two letters are set again, one after the other. */
	.letter {
		display: inline-block;
	}

	.refresh-btn svg {
		transition: transform 0.7s cubic-bezier(0.3, 0.7, 0.2, 1);
	}

	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.wordmark:hover .letter {
			animation: hop 0.5s cubic-bezier(0.3, 0.7, 0.2, 1);
		}

		.wordmark:hover .letter + .letter {
			animation-delay: 0.08s;
		}

		.refresh-btn:hover svg {
			transform: rotate(-360deg);
		}
	}

	@keyframes hop {
		40% {
			transform: translateY(-5px) rotate(-4deg);
		}
	}

	nav {
		display: flex;
		align-items: center;
		gap: 1.4rem;
	}

	nav a,
	nav a:hover {
		font-family: var(--font-sans);
		font-size: 0.88rem;
		font-weight: 400;
		color: var(--muted);
		padding: 0.35rem 0;
		text-decoration: none;
		transition: color 0.2s ease;
	}

	nav a:hover,
	nav a[aria-current='page'] {
		color: var(--ink);
	}

	nav a[aria-current='page'] {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 6px;
	}

	.refresh-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		margin-right: -0.4rem;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: transparent;
		color: var(--muted);
		cursor: pointer;
		transition:
			color 0.2s ease,
			transform 0.4s ease;
	}

	.refresh-btn:hover {
		color: var(--ink);
	}

	.refresh-btn:active {
		transform: rotate(180deg);
	}

	main.simple-main {
		width: 100%;
		height: 100vh;
		height: 100dvh;
		box-sizing: border-box;
		/* Content starts below the fixed top bar. */
		padding-top: var(--nav-h);
		overflow-y: scroll;
		overflow-x: hidden;
		scroll-behavior: smooth;
		position: relative;
		background: transparent;
	}

	main.simple-main::-webkit-scrollbar {
		width: 0;
		background: transparent;
	}

	@media (min-width: 768px) {
		.site-nav {
			padding: 0 2.5rem;
		}
	}

	@media (max-width: 420px) {
		nav {
			gap: 0.9rem;
		}

		nav a,
		nav a:hover {
			font-size: 0.82rem;
		}
	}
</style>
