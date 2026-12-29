<script lang="ts">
	import { page } from '$app/state';
	import { serverPageFor } from '#lib/serverPage.ts';

	// The page itself was fine, only its scripts failed: show it as the server sent it.
	const kept = $derived(page.status >= 500 ? serverPageFor(page.url.pathname) : null);
</script>

<svelte:head>
	{#if kept}
		<title>{kept.title}</title>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own server's HTML -->
		{@html kept.head}
	{:else}
		<title>{page.status} — Jovan Frandika</title>
		<meta name="robots" content="noindex" />
	{/if}
</svelte:head>

{#if kept}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own server's HTML -->
	{@html kept.main}
{:else}
	<div class="error-page">
		<h1>{page.status}</h1>
		<p>{page.error?.message ?? 'Page not found.'}</p>
		<div class="links">
			<a href="/">About</a>
			<a href="/journey">Journey</a>
		</div>
	</div>
{/if}

<style>
	.error-page {
		min-height: 100vh;
		min-height: 100svh;
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		text-align: center;
		padding: 3rem 1rem 6rem;
		box-sizing: border-box;
	}

	h1 {
		font-size: 3rem;
		margin: 0;
		color: var(--pure-black);
	}

	p {
		margin: 0;
		color: var(--text-color);
	}

	.links {
		display: flex;
		gap: 1rem;
		margin-top: 0.5rem;
	}

	.links a {
		padding: 0.5rem 1.25rem;
		border-radius: 10rem;
		background: var(--pure-black);
		color: var(--pure-white);
		text-decoration: none;
		font-weight: 500;
	}

	.links a:hover {
		color: var(--pure-white);
		opacity: 0.8;
	}
</style>
