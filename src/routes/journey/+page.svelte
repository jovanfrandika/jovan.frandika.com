<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { fade, slide } from 'svelte/transition';
	import { PUBLIC_R2_URL } from '$app/env/public';
	import { resumeAssetLoader } from '#lib/stores/assetCache.ts';
	import { mapReady } from '#lib/stores/mapReady.ts';
	import CityRoadsMap from '#lib/components/map/CityRoadsMap.svelte';
	import WorldMap from '#lib/components/map/WorldMap.svelte';
	import Timeline from '#lib/components/sections/Timeline.svelte';
	import type { FeatureCollection } from 'geojson';

	let isMounted = $state(false);
	let isMobile = $state(false);
	let isPanelOpen = $state(true);
	let selectedPin = $state<number | null>(1);
	let panelHeight = $state(70);
	let isDragging = $state(false);
	let startY = 0;
	let startHeight = 0;
	let isLoaded = $state(false);

	let mapComponent = $state<CityRoadsMap>();
	let currentCity = $state<'jakarta' | 'tokyo'>('tokyo');

	// The page opens on the whole earth; choosing a place flies into its city map.
	let worldMap = $state<WorldMap>();
	let view = $state<'world' | 'city'>('world');
	let isFlying = false;
	let cameFrom = $state<'jakarta' | 'tokyo' | null>(null);
	const PANEL_WIDTH = 400; // matches --panel-w

	async function enterCity(city: 'jakarta' | 'tokyo') {
		if (view === 'city' || isFlying) return;
		isFlying = true;
		await worldMap?.flyTo(city);
		isFlying = false;
		view = 'city';
	}

	function leaveCity() {
		cameFrom = currentCity;
		view = 'world';
	}

	function openCity(city: 'jakarta' | 'tokyo') {
		const latest = timeline.find((item) => item.city === city);
		if (latest) locatePin(latest.id);
	}

	// The one timeline entry that is open.
	let openId = $state<number | null>(1);

	function toggleEntry(id: number) {
		openId = openId === id ? null : id;
	}

	// Timeline data with roles
	const timeline = [
		{
			id: 1,
			title: 'Rakuten',
			period: '2024 - Now',
			city: 'tokyo' as const,
			type: 'Work',
			coords: [35.610462, 139.630105] as [number, number],
			roles: [
				{ title: 'Site Reliability Engineer (SRE & DevOps)', period: '2025 - Now' },
				{ title: 'Associate Site Reliability Engineer (SRE & DevOps)', period: '2024 - 2025' }
			]
		},
		{
			id: 2,
			title: 'Tokopedia',
			period: '2022 - 2023',
			city: 'jakarta' as const,
			type: 'Work',
			coords: [-6.22117, 106.819425] as [number, number],
			roles: [{ title: 'Software Engineer Intern (Backend)', period: '2022 - 2023' }]
		},
		{
			id: 3,
			title: 'Makmur',
			period: '2021 - 2022',
			city: 'jakarta' as const,
			type: 'Work',
			coords: [-6.2297348, 106.8054738] as [number, number],
			roles: [
				{ title: 'Software Engineer Analyst (Backend & Frontend)', period: '2022 - 2022' },
				{ title: 'Software Engineer Intern (Frontend)', period: '2021 - 2022' }
			]
		},
		{
			id: 4,
			title: 'Bina Nusantara University',
			period: '2019 - 2023',
			city: 'jakarta' as const,
			type: 'Education',
			coords: [-6.201941, 106.781162] as [number, number],
			roles: [{ title: 'Computer Engineering Undergraduate', period: '2019 - 2023' }]
		},
		{
			id: 5,
			title: 'Kristen Yusuf School',
			period: '2016 - 2019',
			city: 'jakarta' as const,
			type: 'Education',
			coords: [-6.141386, 106.794978] as [number, number],
			roles: [{ title: 'Science Stream', period: '2016 - 2019' }]
		}
	];

	// The world map's cities and what happened in each.
	const stopsIn = (city: 'jakarta' | 'tokyo') =>
		timeline.filter((item) => item.city === city).map((item) => item.title);

	const places = [
		{
			city: 'tokyo' as const,
			name: 'Tokyo',
			note: '2024 – Now',
			stops: stopsIn('tokyo'),
			coords: [35.6895, 139.6917] as [number, number]
		},
		{
			city: 'jakarta' as const,
			name: 'Jakarta',
			note: '2016 – 2023',
			stops: stopsIn('jakarta'),
			coords: [-6.2088, 106.8456] as [number, number]
		}
	];

	// Person/CV structured data, derived from the timeline above so it can
	// never drift out of sync with the visible content.
	const currentRole = timeline.find((item) => item.type === 'Work');
	const personJsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'Person',
		name: 'Jovan Frandika',
		url: 'https://jovan.frandika.com',
		jobTitle: currentRole?.roles[0]?.title ?? 'Software Engineer',
		worksFor: currentRole ? { '@type': 'Organization', name: currentRole.title } : undefined,
		alumniOf: timeline
			.filter((item) => item.type === 'Education')
			.map((item) => ({ '@type': 'EducationalOrganization', name: item.title }))
	});

	// Map markers format
	const mapMarkers = timeline.map((item) => ({
		id: item.id,
		title: item.title,
		coords: item.coords,
		city: item.city
	}));

	// Raw: millions of numbers, far too many to track one by one. Filled in place
	// while loading, then replaced once to show it.
	let cachedData = $state.raw<{
		jakartaRoads: number[][][];
		tokyoRoads: number[][][];
		jakartaBoundary: FeatureCollection | null;
		tokyoBoundary: FeatureCollection | null;
	}>({
		jakartaRoads: [],
		tokyoRoads: [],
		jakartaBoundary: null,
		tokyoBoundary: null
	});

	// The city roads are heavy (megabytes to unpack and draw), so they wait until the
	// world map is up: otherwise they'd slow it and the loading screen down.
	let roadsStarted = false;
	function showWorld() {
		clearTimeout(mapReadyTimer);
		mapReady.set(true);
		if (roadsStarted) return;
		roadsStarted = true;
		// After the loading screen has faded out.
		roadsTimer = setTimeout(preloadMapAssets, 400);
	}

	async function preloadMapAssets() {
		const assetUrls = [
			`${PUBLIC_R2_URL}/jakarta-trimmed-roads.json`,
			`${PUBLIC_R2_URL}/tokyo-trimmed-roads.json`,
			`${PUBLIC_R2_URL}/jakarta-boundary.json`,
			`${PUBLIC_R2_URL}/tokyo-boundary.json`
		];

		await resumeAssetLoader.preloadAssets(assetUrls, {
			minLoadTime: 300,
			onAssetLoaded: (url, data) => {
				const text = new TextDecoder().decode(data);
				const parsed = JSON.parse(text);

				if (url.includes('jakarta-trimmed-roads')) {
					cachedData.jakartaRoads = parsed;
				} else if (url.includes('tokyo-trimmed-roads')) {
					cachedData.tokyoRoads = parsed;
				} else if (url.includes('jakarta-boundary')) {
					cachedData.jakartaBoundary = parsed;
				} else if (url.includes('tokyo-boundary')) {
					cachedData.tokyoBoundary = parsed;
				}
			}
		});

		// Trigger reactivity
		cachedData = { ...cachedData };
		isLoaded = true;

		// Centre on whatever is selected by now: a place may have been chosen on
		// the world map while the roads were still loading.
		setTimeout(() => {
			mapComponent?.panToMarker(selectedPin ?? 1);
		}, 100);
	}

	function locatePin(id: number) {
		const item = timeline.find((t) => t.id === id);
		if (!item) return;

		if (isFlying) return;

		selectedPin = id;
		openId = id;
		enterCity(item.city);

		// Switch city if needed, then pan to marker
		if (item.city !== currentCity) {
			mapComponent?.switchCity(item.city, () => {
				currentCity = item.city;
				setTimeout(() => mapComponent?.panToMarker(id), 100);
			});
		} else {
			mapComponent?.panToMarker(id);
		}

		// Close panel on mobile
		if (isMobile) {
			isPanelOpen = false;
			panelHeight = MIN_PANEL_HEIGHT;
		}
	}

	function handleMarkerClick(id: number) {
		selectedPin = id;
		openId = id;
	}

	function togglePanel() {
		isPanelOpen = !isPanelOpen;
		if (isPanelOpen) {
			panelHeight = window.innerHeight * 0.5;
		} else {
			panelHeight = MIN_PANEL_HEIGHT;
		}
	}

	// Panel drag constants
	const MIN_PANEL_HEIGHT = 70;
	const SNAP_THRESHOLD = 100;
	// Room kept clear above the sheet for the fixed top nav (56px) plus a margin.
	const NAV_BAR_OFFSET = 60;

	function handleDragStart(e: TouchEvent | MouseEvent) {
		isDragging = true;
		startY = 'touches' in e ? e.touches[0].clientY : e.clientY;
		startHeight = panelHeight;
		document.body.style.userSelect = 'none';
		document.body.style.touchAction = 'none';
	}

	function handleDragMove(e: TouchEvent | MouseEvent) {
		if (!isDragging) return;

		const currentY = 'touches' in e ? e.touches[0].clientY : e.clientY;
		const deltaY = startY - currentY;
		const maxHeight = window.innerHeight - NAV_BAR_OFFSET - 60;

		let newHeight = startHeight + deltaY;
		newHeight = Math.max(MIN_PANEL_HEIGHT, Math.min(maxHeight, newHeight));

		panelHeight = newHeight;
		isPanelOpen = newHeight > MIN_PANEL_HEIGHT + 20;
	}

	function handleDragEnd() {
		if (!isDragging) return;
		isDragging = false;
		document.body.style.userSelect = '';
		document.body.style.touchAction = '';

		const maxHeight = window.innerHeight - NAV_BAR_OFFSET - 60;
		const midPoint = maxHeight * 0.4;

		if (panelHeight < MIN_PANEL_HEIGHT + SNAP_THRESHOLD) {
			panelHeight = MIN_PANEL_HEIGHT;
			isPanelOpen = false;
		} else if (panelHeight > maxHeight - SNAP_THRESHOLD) {
			panelHeight = maxHeight;
			isPanelOpen = true;
		} else if (panelHeight < midPoint) {
			panelHeight = (window.innerHeight - NAV_BAR_OFFSET) * 0.5;
			isPanelOpen = true;
		} else {
			panelHeight = maxHeight;
			isPanelOpen = true;
		}
	}

	function handleResize() {
		isMobile = window.innerWidth <= 767;
		if (isMobile && isPanelOpen) {
			panelHeight = Math.min(panelHeight, window.innerHeight - NAV_BAR_OFFSET - 60);
		}
	}

	// Last resort: never hold the loading screen longer than this, whatever
	// happens to the map (slow network, an error mid-render).
	const noRoads = $derived(
		isLoaded && !cachedData[currentCity === 'tokyo' ? 'tokyoRoads' : 'jakartaRoads'].length
	);

	// Back online: fetch the roads that couldn't be.
	function retryRoads() {
		if (!isLoaded || (cachedData.tokyoRoads.length && cachedData.jakartaRoads.length)) return;
		isLoaded = false;
		resumeAssetLoader.reset();
		preloadMapAssets();
	}

	const MAP_READY_TIMEOUT_MS = 20000;
	let mapReadyTimer: ReturnType<typeof setTimeout> | undefined;
	let roadsTimer: ReturnType<typeof setTimeout> | undefined;

	onMount(() => {
		isMounted = true;
		isMobile = window.innerWidth <= 767;
		mapReady.set(false);
		mapReadyTimer = setTimeout(showWorld, MAP_READY_TIMEOUT_MS);

		// Reset asset loader state to allow re-loading on remount
		resumeAssetLoader.reset();

		window.addEventListener('resize', handleResize);
		window.addEventListener('online', retryRoads);
		window.addEventListener('mousemove', handleDragMove);
		window.addEventListener('mouseup', handleDragEnd);
		window.addEventListener('touchmove', handleDragMove, { passive: false });
		window.addEventListener('touchend', handleDragEnd);

		return () => {
			isMounted = false;
			window.removeEventListener('resize', handleResize);
			window.removeEventListener('online', retryRoads);
			window.removeEventListener('mousemove', handleDragMove);
			window.removeEventListener('mouseup', handleDragEnd);
			window.removeEventListener('touchmove', handleDragMove);
			window.removeEventListener('touchend', handleDragEnd);
		};
	});

	onDestroy(() => {
		isMounted = false;
		isLoaded = false;
		clearTimeout(mapReadyTimer);
		clearTimeout(roadsTimer);
		mapReady.set(false);
	});
</script>

<svelte:head>
	<title>Jovan Frandika — Journey</title>
	<meta
		name="description"
		content="Career timeline of Jovan Frandika: Site Reliability Engineer at Rakuten (Tokyo) and former backend engineer at Tokopedia (Jakarta), mapped onto an interactive city road map."
	/>
	<meta
		name="keywords"
		content="Jovan Frandika, Journey, Resume, Career, SRE, DevOps, Rakuten, Tokopedia, Jakarta, Tokyo"
	/>
	<link rel="canonical" href="https://jovan.frandika.com/journey" />

	<!-- Kept out of search results deliberately. `follow` so crawlers still
	     traverse the links back to the landing page. Note this only works
	     while robots.txt allows /journey — a Disallow would stop crawlers
	     fetching the page at all, so they'd never see this directive. -->
	<meta name="robots" content="noindex, follow" />

	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://jovan.frandika.com/journey" />
	<meta property="og:title" content="Jovan Frandika — Journey" />
	<meta
		property="og:description"
		content="Career timeline of Jovan Frandika: Site Reliability Engineer at Rakuten (Tokyo) and former backend engineer at Tokopedia (Jakarta), mapped onto an interactive city road map."
	/>
	<meta property="og:site_name" content="Jovan Frandika" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:image" content="https://jovan.frandika.com/og.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta
		property="og:image:alt"
		content="Jovan Frandika, Site Reliability Engineer in Tokyo, beside a halftone portrait of Alexander the Great"
	/>

	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:url" content="https://jovan.frandika.com/journey" />
	<meta name="twitter:title" content="Jovan Frandika — Journey" />
	<meta
		name="twitter:description"
		content="Career timeline of Jovan Frandika: Site Reliability Engineer at Rakuten (Tokyo) and former backend engineer at Tokopedia (Jakarta)."
	/>
	<meta name="twitter:image" content="https://jovan.frandika.com/og.png" />

	{@html '<script type="application/ld+json">' + personJsonLd + '<' + '/script>'}
</svelte:head>

<h1 class="sr-only">Jovan Frandika — Journey: Career Timeline</h1>

<div class="resume-container" in:fade={{ duration: 600 }}>
	<div class="map-container">
		{#if isMounted}
			<!-- Loads behind the world map, so it is usually ready by the time it's opened. -->
			<div
				class={['city-layer', { receding: view === 'world' && cameFrom !== null }]}
				inert={view === 'world' || undefined}
			>
				<CityRoadsMap
					bind:this={mapComponent}
					jakartaRoads={cachedData.jakartaRoads}
					tokyoRoads={cachedData.tokyoRoads}
					jakartaBoundary={cachedData.jakartaBoundary}
					tokyoBoundary={cachedData.tokyoBoundary}
					{currentCity}
					markers={mapMarkers}
					selectedMarkerId={selectedPin}
					isLoading={!isLoaded}
					onmarkerclick={handleMarkerClick}
				/>
			</div>
			{#if view === 'world'}
				<WorldMap
					bind:this={worldMap}
					{places}
					from={cameFrom}
					insetLeft={!isMobile && isPanelOpen ? PANEL_WIDTH : 0}
					insetBottom={isMobile ? MIN_PANEL_HEIGHT : 0}
					onselect={openCity}
					onready={showWorld}
				/>
			{:else}
				<button class="world-btn" onclick={leaveCity}
					><span class="back" aria-hidden="true">←</span> Whole earth</button
				>
				{#if noRoads}
					<p class="no-roads" role="status">This map needs a connection the first time.</p>
				{/if}
			{/if}
		{/if}
	</div>

	<!-- Desktop: Side Panel -->
	{#if !isMobile}
		<div class={['side-panel', { collapsed: !isPanelOpen }]}>
			<button class="panel-toggle" onclick={togglePanel} aria-label="Toggle panel">
				<span class="toggle-icon">{isPanelOpen ? '‹' : '›'}</span>
			</button>

			{#if isPanelOpen}
				<div class="panel-content" transition:slide={{ duration: 300 }}>
					<p class="colophon panel-kicker">Career · Tokyo &amp; Jakarta</p>
					<h2 class="panel-title">Timeline</h2>
					<Timeline items={timeline} {openId} ontoggle={toggleEntry} onlocate={locatePin} />
				</div>
			{/if}
		</div>
	{/if}

	<!-- Mobile: Bottom Panel -->
	{#if isMobile}
		<div
			class={['bottom-panel', { expanded: isPanelOpen, dragging: isDragging }]}
			style="height: {panelHeight}px"
		>
			<div
				class="bottom-panel-handle"
				onmousedown={handleDragStart}
				ontouchstart={handleDragStart}
				role="slider"
				aria-valuenow={panelHeight}
				aria-valuemin={MIN_PANEL_HEIGHT}
				aria-valuemax={100}
				tabindex="0"
			>
				<div class="handle-bar"></div>
				<span class="handle-text">Timeline</span>
			</div>

			<div class="bottom-panel-content">
				<Timeline items={timeline} {openId} ontoggle={toggleEntry} onlocate={locatePin} />
			</div>
		</div>
	{/if}
</div>

<style>
	/* Everything here sits below the fixed top nav (--nav-h). */
	.resume-container {
		--panel-w: 400px;
		position: fixed;
		top: var(--nav-h);
		left: 0;
		width: 100vw;
		/* Not 100vh: on iPhones that includes the space behind the browser's bars,
		   which pushed the map below the middle. */
		bottom: 0;
		overflow: hidden;
	}

	.map-container {
		width: 100%;
		height: 100%;
		background: var(--paper);
	}

	.map-container {
		position: relative;
	}

	.city-layer {
		width: 100%;
		height: 100%;
	}

	/* Leaving a city: it shrinks away while the world map zooms out over it. */
	.receding {
		animation: recede 0.9s cubic-bezier(0.3, 0, 0.2, 1);
	}

	@keyframes recede {
		to {
			transform: scale(0.2);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.receding {
			animation: none;
		}
	}

	.world-btn {
		position: absolute;
		top: 1.25rem;
		right: 1.25rem;
		padding: 0.45rem 1rem;
		font-family: var(--font-sans);
		font-size: 0.8rem;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--ink);
		border-radius: 999px;
		cursor: pointer;
	}

	.no-roads {
		position: absolute;
		inset: 0;
		margin: auto;
		width: fit-content;
		height: fit-content;
		max-width: 16ch;
		padding: 1rem;
		font-family: var(--font-serif);
		font-size: 1.5rem;
		line-height: 1.2;
		text-align: center;
		color: var(--ink);
		background: var(--paper);
	}

	.back {
		display: inline-block;
	}

	@media (prefers-reduced-motion: no-preference) {
		.back {
			animation: back 2.4s ease-in-out infinite;
		}
	}

	@keyframes back {
		0%,
		60%,
		100% {
			transform: none;
		}
		30% {
			transform: translateX(-4px);
		}
	}

	.world-btn:hover {
		background: var(--ink);
		color: var(--paper);
	}

	/* Side panel - desktop: a newspaper column with hairline rules. */
	.side-panel {
		position: fixed;
		top: var(--nav-h);
		left: 0;
		height: calc(100vh - var(--nav-h));
		width: var(--panel-w);
		display: flex;
		z-index: 1000;
		background: var(--paper);
		border-right: 1px solid var(--rule);
		transition: width 0.3s ease;
	}

	.side-panel.collapsed {
		width: 0;
	}

	.panel-toggle {
		position: absolute;
		right: -28px;
		top: 50%;
		transform: translateY(-50%);
		width: 28px;
		height: 56px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--paper);
		border: 1px solid var(--rule);
		border-left: none;
		border-radius: 0 6px 6px 0;
		cursor: pointer;
		transition: background 0.2s ease;
	}

	.panel-toggle:hover {
		background: rgba(17, 17, 16, 0.04);
	}

	.toggle-icon {
		font-family: var(--font-serif);
		font-size: 1.4rem;
		line-height: 1;
		color: var(--ink);
	}

	.panel-content {
		width: var(--panel-w);
		box-sizing: border-box;
		padding: 2.25rem 1.75rem 4rem;
		overflow-y: auto;
		scrollbar-width: none;
		-ms-overflow-style: none;
	}

	.panel-content::-webkit-scrollbar {
		display: none;
	}

	.panel-kicker {
		margin: 0 0 0.5rem;
	}

	.panel-title {
		margin: 0 0 1.5rem;
		font-family: var(--font-serif);
		font-size: 2.8rem;
		font-weight: 400;
		line-height: 0.95;
		letter-spacing: -0.02em;
		color: var(--ink);
	}

	/* Bottom sheet - mobile. Sits on the bottom edge now that the nav is at the
	   top (it used to float 40px up, above the old bottom nav). */
	.bottom-panel {
		position: fixed;
		bottom: 0;
		left: 0;
		right: 0;
		z-index: 1000;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		padding-bottom: env(safe-area-inset-bottom);
		background: var(--paper);
		border-top: 1px solid var(--rule);
		border-radius: 1rem 1rem 0 0;
		box-shadow: 0 -6px 24px rgba(17, 17, 16, 0.08);
		transition: height 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
	}

	.bottom-panel.dragging {
		transition: none;
	}

	.bottom-panel-handle {
		box-sizing: border-box;
		width: 100%;
		padding: 0.7rem 1rem 0.5rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.45rem;
		flex-shrink: 0;
		background: transparent;
		cursor: grab;
		touch-action: none;
	}

	.bottom-panel-handle:active {
		cursor: grabbing;
	}

	.handle-bar {
		width: 36px;
		height: 4px;
		border-radius: 2px;
		background: rgba(17, 17, 16, 0.2);
	}

	.handle-text {
		font-family: var(--font-serif);
		font-size: 1.5rem;
		line-height: 1;
		color: var(--ink);
	}

	.bottom-panel-content {
		flex: 1;
		padding: 0.5rem 1.25rem 1.5rem;
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
	}
</style>
