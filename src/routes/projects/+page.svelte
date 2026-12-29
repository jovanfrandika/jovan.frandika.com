<script lang="ts">
	import { fade } from 'svelte/transition';
	import { flip } from 'svelte/animate';
	import { onMount } from 'svelte';
	import HalftoneImage from '#lib/components/HalftoneImage.svelte';
	import ProjectMark from '#lib/components/ProjectMark.svelte';

	// TODO: masked relay address, once it exists. Leave empty rather than
	// falling back to a personal address — this page is public, and an
	// unmasked inbox cannot be un-published. While empty the beta box renders
	// without a mailto, so the page is correct either way.
	const BETA_EMAIL = '';

	const betaSubject = encodeURIComponent('Beta tester — Seal / Mahora');

	type Project = {
		name: string;
		tagline: string;
		blurb: string;
		stack: string;
		status: 'Building' | 'Released';
		platform: string;
		href?: string;
		hrefLabel?: string;
		beta?: boolean;
	};

	const projects: Project[] = [
		{
			name: 'Seal',
			tagline: 'A digital 御朱印帳',
			blurb:
				'Collect goshuin — the hand-brushed red seals given at Japanese shrines and temples. Photograph each one and pin it to the place you received it; the map remembers where you have been and what is still waiting.',
			stack: 'SwiftUI · MapKit',
			status: 'Building',
			platform: 'iOS',
			href: 'https://open-seal.frandika.com',
			hrefLabel: 'open-seal.frandika.com',
			beta: true
		},
		{
			name: 'Mahora',
			tagline: 'Name the song, keep the song',
			blurb:
				'For the karaoke moment when a track starts and nobody knows it. Tap once: Mahora recognises what is playing and drops it straight into your Spotify playlist.',
			stack: 'SwiftUI · ShazamKit',
			status: 'Building',
			platform: 'iOS',
			beta: true
		},
		{
			name: 'irie',
			tagline: 'Spotify in your terminal',
			blurb:
				'Plays music itself as a Spotify Connect device and draws a live spectrum of the audio as it goes. Browse playlists, search, manage the queue, and start or join a Jam without leaving the shell.',
			stack: 'Rust',
			status: 'Released',
			platform: 'Terminal',
			href: 'https://irie.frandika.com',
			hrefLabel: 'irie.frandika.com'
		},
		{
			name: 'lugh',
			tagline: 'LinkedIn from the terminal',
			blurb:
				'A small Rust binary — no browser, no runtime. Sign in several accounts at once, search jobs and get the link to apply, read and reply to messages, and accept invitations. Unofficial, not affiliated with LinkedIn.',
			stack: 'Rust',
			status: 'Released',
			platform: 'Terminal',
			href: 'https://lugh.frandika.com',
			hrefLabel: 'lugh.frandika.com'
		},
		{
			name: 'Pandora',
			tagline: 'Open the box. Nothing gets out.',
			blurb:
				'A photo editor that runs entirely in the browser — your pictures never leave the device, and location and camera details are stripped on export. Presets, light, colour and detail sliders, crop and rotate, undo, and a before-and-after compare.',
			stack: 'Svelte · WebGL',
			status: 'Released',
			platform: 'Web',
			href: 'https://pandora.frandika.com',
			hrefLabel: 'pandora.frandika.com'
		}
	];

	const STATUSES = ['Released', 'Building'] as const;
	const stackOf = (p: Project) => p.stack.split(' · ');
	const stacks = [...new Set(projects.flatMap(stackOf))];

	let status = $state<Project['status'] | null>(null);
	let picked = $state<string | null>(null);

	// Stacks with nothing under the chosen status can't be picked, so the list is
	// never empty.
	const byStatus = $derived(projects.filter((p) => !status || p.status === status));
	const available = $derived(new Set(byStatus.flatMap(stackOf)));
	const stack = $derived(picked && available.has(picked) ? picked : null);
	const shown = $derived(byStatus.filter((p) => !stack || stackOf(p).includes(stack)));

	function pickStatus(option: Project['status'] | null) {
		status = option;
		// Let go of a stack that is no longer on offer, rather than bringing it back later.
		picked = stack;
		showResults();
	}

	function pickStack(option: string | null) {
		picked = option;
		showResults();
	}

	// Once the filters are pinned under the title, scrolling down shrinks them into
	// a button beside it; scrolling up, or the button, brings them back. They keep
	// their place in the page either way, so the list never jumps.
	let titleBar: HTMLDivElement;
	let filtersStart: HTMLDivElement;
	let barHeight = $state(0);
	let pinned = $state(false);
	let expanded = $state(true);
	const shrunk = $derived(pinned && !expanded);
	const chosen = $derived([status, stack].filter(Boolean).join(' · '));

	const TURN = 12; // px of scrolling one way before it counts as a change of direction
	let turnedAt = 0;
	let quietUntil = 0;

	const pastTitle = () =>
		filtersStart.getBoundingClientRect().top - titleBar.getBoundingClientRect().bottom;

	function followScroll(scroller: HTMLElement) {
		pinned = pastTitle() < -1;
		// Without the overshoot at either end, which bounces back the other way.
		const end = scroller.scrollHeight - scroller.clientHeight;
		const y = Math.min(Math.max(scroller.scrollTop, 0), end);
		// A new choice changes the list's length, which can move the page by itself.
		if (performance.now() < quietUntil) {
			turnedAt = y;
		} else if (expanded) {
			turnedAt = Math.min(turnedAt, y);
			if (pinned && y - turnedAt > TURN) {
				expanded = false;
				turnedAt = y;
			}
		} else {
			turnedAt = Math.max(turnedAt, y);
			if (!pinned || turnedAt - y > TURN) {
				expanded = true;
				turnedAt = y;
			}
		}
	}

	function toggleFilters() {
		expanded = !expanded;
		turnedAt = titleBar.closest('main')?.scrollTop ?? 0;
	}

	// Picked from further down the list: go back to where the results start.
	function showResults() {
		quietUntil = performance.now() + 600;
		if (pinned) {
			titleBar
				.closest('main')
				?.scrollBy({ top: pastTitle(), behavior: still ? 'instant' : 'smooth' });
		}
	}

	let still = $state(false);
	onMount(() => {
		still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const scroller = titleBar.closest('main');
		if (!scroller) return;
		const onScroll = () => followScroll(scroller);
		onScroll();
		scroller.addEventListener('scroll', onScroll, { passive: true });
		return () => scroller.removeEventListener('scroll', onScroll);
	});

	const betaProjects = projects.filter((p) => p.beta).map((p) => p.name);
</script>

<svelte:head>
	<title>Jovan Frandika — Projects</title>
	<meta
		name="description"
		content="Things Jovan Frandika is building: Seal, a digital goshuin collection for iOS; Mahora, song recognition into Spotify; irie, a Spotify client for the terminal; lugh, LinkedIn from the terminal; and Pandora, a photo editor that runs in the browser."
	/>
	<meta
		name="keywords"
		content="Jovan Frandika, Projects, Seal, Mahora, irie, lugh, Pandora, iOS, Rust, SwiftUI, ShazamKit, goshuin"
	/>
	<link rel="canonical" href="https://jovan.frandika.com/projects" />

	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://jovan.frandika.com/projects" />
	<meta property="og:title" content="Jovan Frandika — Projects" />
	<meta
		property="og:description"
		content="Things Jovan Frandika is building: Seal, Mahora, irie, lugh and Pandora."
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
	<meta name="twitter:url" content="https://jovan.frandika.com/projects" />
	<meta name="twitter:title" content="Jovan Frandika — Projects" />
	<meta
		name="twitter:description"
		content="Things Jovan Frandika is building: Seal, Mahora, irie, lugh and Pandora."
	/>
	<meta name="twitter:image" content="https://jovan.frandika.com/og.png" />
</svelte:head>

<div class="projects-page">
	<!-- Opening plate: fills the first screen, then collapses as the page scrolls
	     until only a band across the top is left, pinned under the nav. The
	     title is pinned over that band's faded edge while the list slides
	     beneath both. -->
	<header class="opening">
		<figure class="plate">
			<HalftoneImage
				src="https://vitae.r2.frandika.com/halftone/forge-wide-halftone.webp"
				sources={[
					{
						media: '(orientation: portrait)',
						srcset: 'https://vitae.r2.frandika.com/halftone/forge-tall-halftone.webp',
						type: 'image/webp'
					}
				]}
				alt="Halftone photograph of a blacksmith at his forge, hammer raised over the anvil"
				width={2400}
				height={1412}
				eager
				silhouetteMask={false}
			/>
		</figure>
	</header>

	<section
		class="content"
		style:--bar-h={barHeight ? `${barHeight}px` : undefined}
		in:fade={{ duration: 400 }}
	>
		<!-- First child of .content so its sticky range is the whole list. The intro
		     scrolls away beneath it. -->
		<div class="title-bar" bind:this={titleBar} bind:offsetHeight={barHeight}>
			<div class="container title-row">
				<h1 class="display">Projects</h1>
				<button
					type="button"
					class={['filter-toggle', { shown: pinned }]}
					aria-expanded={!shrunk}
					aria-controls="filters"
					aria-label={chosen ? `Filters: ${chosen}` : 'Filters'}
					onclick={toggleFilters}
				>
					<span class="chosen">{chosen || 'Filter'}</span>
					<span class="plus" aria-hidden="true"></span>
				</button>
			</div>
		</div>
		<div class="container">
			<p class="intro">
				Five things in flight — two iOS apps, two terminal tools and a photo editor for the browser.
				The iOS ones are still being built; the rest are out.
			</p>
			<div bind:this={filtersStart}></div>
			<div id="filters" class={['filters', { shrunk }]}>
				<div class="filter" role="group" aria-label="Filter by status">
					<span class="filter-name" aria-hidden="true">Status</span>
					<button type="button" aria-pressed={!status} onclick={() => pickStatus(null)}>All</button>
					{#each STATUSES as option}
						<button
							type="button"
							aria-pressed={status === option}
							onclick={() => pickStatus(status === option ? null : option)}>{option}</button
						>
					{/each}
				</div>
				<div class="filter" role="group" aria-label="Filter by tech stack">
					<span class="filter-name" aria-hidden="true">Stack</span>
					<button type="button" aria-pressed={!stack} onclick={() => pickStack(null)}>All</button>
					{#each stacks as option}
						<button
							type="button"
							aria-pressed={stack === option}
							disabled={!available.has(option)}
							onclick={() => pickStack(stack === option ? null : option)}>{option}</button
						>
					{/each}
				</div>
			</div>
			<p class="sr-only" aria-live="polite">{shown.length} of {projects.length} projects shown</p>

			<ol class="list">
				{#each shown as project (project.name)}
					<li
						class="project"
						in:fade={{ duration: still ? 0 : 300 }}
						animate:flip={{ duration: still ? 0 : 400 }}
					>
						<div class="mark"><ProjectMark name={project.name} /></div>
						<div class="body">
							<div class="heading">
								<h2>{project.name}</h2>
								<span class={['status', { building: project.status === 'Building' }]}>
									{project.status}
								</span>
							</div>

							<p class="tagline">{project.tagline}</p>
							<p class="blurb">{project.blurb}</p>

							<p class="meta">{project.platform} · {project.stack}</p>

							{#if project.href}
								<a class="link" href={project.href} target="_blank" rel="noreferrer noopener">
									{project.hrefLabel}
								</a>
							{/if}
						</div>
					</li>
				{/each}
			</ol>

			<div class="beta">
				<p class="colophon">Beta</p>
				<h2>Want early access?</h2>
				{#if BETA_EMAIL}
					<p>
						{betaProjects.join(' and ')} are still in development. If you'd like to test either on your
						iPhone before release, get in touch and I'll add you to TestFlight.
					</p>
					<a class="beta-link" href="mailto:{BETA_EMAIL}?subject={betaSubject}">
						{BETA_EMAIL}
					</a>
				{:else}
					<p class="pending">
						Coming soon — {betaProjects.join(' and ')} are still a work in progress.
					</p>
				{/if}
			</div>
		</div>
	</section>
</div>

<style>
	.projects-page {
		/* The title bar's height, until the script measures it. */
		--bar-h: calc(clamp(3.4rem, 16vw, 6.5rem) * 0.95 + 0.9rem);
		--screen: calc(100vh - var(--nav-h));
		--band: clamp(84px, 13vh, 140px);
		/* How far the title bar reaches up over the strip's faded foot. */
		--overlap: 3rem;
		--fade: clamp(70px, 11vh, 110px);
		width: 100%;
	}

	@supports (height: 100dvh) {
		.projects-page {
			--screen: calc(100dvh - var(--nav-h));
		}
	}

	/* The plate scrolls up until only --band of its bottom is left, then sticks
	   (the negative top is how a sticky element is allowed to leave the screen
	   partway). It sits above the list, which slides underneath: opaque paper
	   behind the dots, and a paper fade at its foot instead of a mask so no list
	   text can show through the faded edge. */
	.opening {
		position: sticky;
		top: calc(var(--band) - var(--screen));
		height: var(--screen);
		z-index: 2;
		overflow: hidden;
		background: var(--paper);
	}

	.opening::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: var(--fade);
		pointer-events: none;
		/* Fully paper well before the foot, so nothing of the picture is left
		   to show as a line below the title bar's own backing. */
		background: linear-gradient(
			to bottom,
			rgba(243, 242, 238, 0) 0,
			rgba(243, 242, 238, 0.5) 38%,
			rgba(243, 242, 238, 0.9) 62%,
			var(--paper) 78%
		);
	}

	.plate {
		width: 100%;
		height: 100%;
		margin: 0;
	}

	/* Fill the screen with a whole scene, not an enlarged figure: a wide crop
	   (1.7:1) for landscape screens and a tall one (6:11) for portrait, each
	   close to its screen's shape, so cover crops very little. Setting both
	   dimensions overrides the frame's aspect-ratio. */
	.plate :global(.frame) {
		width: 100%;
		height: 100%;
	}

	.plate :global(img) {
		object-fit: cover;
		/* Wide screens crop top and bottom: keep the raised hammer. */
		object-position: 50% 35%;
	}

	/* No z-index here: that would make a stacking context and trap the title
	   under the plate. Starts over the plate's faded foot. */
	.content {
		position: relative;
		/* A short filtered list must not shrink the page and unpin the header. */
		min-height: calc(var(--screen) * 1.25);
		box-sizing: border-box;
		margin-top: calc(var(--screen) * -0.14);
		padding: 0 1rem 3rem;
		background: var(--paper);
	}

	/* Pinned over the strip's faded edge: its top half on the picture, the rest
	   on paper. The pointer passes through to the picture (spotlight); the paper
	   backing keeps list text sliding beneath from colliding with the letters. */
	.title-bar {
		position: sticky;
		top: calc(var(--band) - var(--overlap));
		z-index: 3;
		pointer-events: none;
		/* Full-bleed: cancel .content's side padding, so the backing runs edge to
		   edge (the column inside re-centres the title) and never shows as a box. */
		margin: 0 -1rem;
		padding: 0 1rem 0.9rem;
		/* Only the top --overlap sits over the picture, so only that part fades
		   in; everything below it is solid paper. (It used to stay see-through
		   for ~70px, and the list scrolling underneath showed through behind the
		   title.) */
		background: linear-gradient(
			to bottom,
			rgba(243, 242, 238, 0) 0,
			rgba(243, 242, 238, 0.6) calc(var(--overlap) * 0.5),
			var(--paper) var(--overlap)
		);
	}

	.container {
		width: 100%;
		max-width: 800px;
		margin: 0 auto;
	}

	.colophon {
		margin: 0 0 0.75rem;
	}

	h1 {
		font-size: clamp(3.4rem, 16vw, 6.5rem);
		line-height: 0.95;
		margin: 0;
		/* A paper halo keeps the big title legible where it overlaps dots. */
		text-shadow:
			0 0 0.08em var(--paper),
			0 0 0.18em var(--paper),
			0 0 0.3em var(--paper);
	}

	.title-row {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1rem;
	}

	.filter-toggle {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		min-width: 0;
		margin-bottom: 0.15rem;
		padding: 0.55rem 0.9rem;
		font: inherit;
		font-size: 0.82rem;
		line-height: 1.2;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--ink);
		border-radius: 999px;
		cursor: pointer;
		visibility: hidden;
		opacity: 0;
		transform: scale(0.6);
		transition:
			opacity 0.25s ease,
			transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1),
			visibility 0s 0.35s;
	}

	.filter-toggle.shown {
		visibility: visible;
		opacity: 1;
		transform: none;
		pointer-events: auto;
		transition-delay: 0s;
	}

	.chosen {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* A plus that turns into a minus while the filters are open. */
	.plus {
		position: relative;
		flex-shrink: 0;
		width: 9px;
		height: 9px;
	}

	.plus::before,
	.plus::after {
		content: '';
		position: absolute;
		top: 4px;
		left: 0;
		width: 9px;
		height: 1px;
		background: currentColor;
		transition: transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
	}

	.filter-toggle[aria-expanded='false'] .plus::after {
		transform: rotate(90deg);
	}

	.intro {
		margin: 0 0 2.5rem;
		max-width: 48ch;
		color: var(--text-color);
		line-height: 1.6;
	}

	/* Set like an index line: a small label, then plain words; the chosen one is
	   underlined, as in the top bar. */
	.filters {
		position: sticky;
		top: calc(var(--band) - var(--overlap) + var(--bar-h) - 1px);
		z-index: 4;
		background: var(--paper);
		transform-origin: 100% 0;
		transition:
			opacity 0.25s ease,
			transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1),
			visibility 0s;
		margin-bottom: 2.75rem;
		padding: 0.5rem 0;
		border-top: 1px solid var(--ink);
		border-bottom: 1px solid var(--rule);
	}

	/* Folds up into the button beside the title. */
	.filters.shrunk {
		visibility: hidden;
		opacity: 0;
		transform: translateY(-2.8rem) scale(0.25);
		transition-delay: 0s, 0s, 0.4s;
	}

	@media (prefers-reduced-motion: reduce) {
		.filters,
		.filters.shrunk,
		.filter-toggle,
		.plus::after {
			transition: none;
		}
	}

	.filter {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 1.1rem;
	}

	.filter-name {
		width: 3.4rem;
		font-size: 0.7rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}

	.filter button {
		padding: 0.5rem 0;
		font: inherit;
		font-size: 0.88rem;
		color: var(--muted);
		background: none;
		border: none;
		cursor: pointer;
		text-underline-offset: 5px;
		transition:
			color 0.2s ease,
			opacity 0.2s ease;
	}

	.filter button:hover,
	.filter button[aria-pressed='true'] {
		color: var(--ink);
	}

	.filter button[aria-pressed='true'] {
		text-decoration: underline;
		text-decoration-thickness: 1px;
	}

	.filter button:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 3rem;
	}

	.project {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
		padding-bottom: 3rem;
		border-bottom: 1px solid rgba(0, 0, 0, 0.12);
	}

	.project:last-child {
		border-bottom: 0;
	}

	.body {
		min-width: 0;
	}

	/* Top right: beside the name on phones, in the margin the text leaves on
	   wider screens. */
	.mark {
		position: absolute;
		top: 0;
		right: 0;
		width: 76px;
		height: 76px;
	}

	.heading,
	.tagline {
		padding-right: 88px;
	}

	.heading {
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		flex-wrap: wrap;
		margin-bottom: 0.35rem;
	}

	h2 {
		margin: 0;
		font-family: var(--font-serif);
		font-size: 2rem;
		font-weight: 400;
		line-height: 1;
		color: var(--ink);
	}

	.status {
		font-size: 0.7rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		padding: 0.15rem 0.5rem;
		border-radius: 10rem;
		border: 1px solid var(--ink);
		color: var(--ink);
		white-space: nowrap;
	}

	.status.building {
		background: var(--ink);
		color: var(--paper);
	}

	.tagline {
		margin: 0 0 0.75rem;
		font-weight: 500;
		color: var(--ink);
	}

	.blurb {
		margin: 0 0 0.75rem;
		max-width: 60ch;
		line-height: 1.6;
		color: var(--text-color);
	}

	.meta {
		margin: 0 0 0.75rem;
		font-size: 0.8rem;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: rgba(0, 0, 0, 0.55);
	}

	.link,
	.beta-link {
		display: inline-block;
		color: var(--ink);
		text-decoration: none;
		border-bottom: 2px solid var(--ink);
		padding-bottom: 1px;
		font-size: 0.9rem;
		word-break: break-word;
	}

	.link:hover,
	.beta-link:hover {
		color: var(--ink);
		opacity: 0.6;
	}

	.beta {
		margin-top: 4rem;
		padding: 2rem 1.5rem 2.5rem;
		border: 2px solid var(--ink);
	}

	.beta h2 {
		margin-bottom: 0.75rem;
	}

	/* Even padding top and bottom: the last line doesn't add its own margin. */
	.beta > :last-child {
		margin-bottom: 0;
	}

	.beta p {
		margin: 0 0 1rem;
		max-width: 56ch;
		line-height: 1.6;
		color: var(--text-color);
	}

	.pending {
		font-style: italic;
		color: rgba(0, 0, 0, 0.55);
	}

	@media (min-width: 768px) {
		.mark {
			width: 136px;
			height: 136px;
		}

		.project {
			min-height: 136px;
		}

		.content {
			padding: 0 2rem 4rem;
		}

		.title-bar {
			margin: 0 -2rem;
			padding: 0 2rem 0.9rem;
		}
	}
</style>
