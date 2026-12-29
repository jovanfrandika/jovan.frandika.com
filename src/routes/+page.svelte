<script lang="ts">
	import AboutSection from '#lib/components/sections/AboutSection.svelte';
</script>

<svelte:head>
	<title>Jovan Frandika — Site Reliability Engineer in Tokyo</title>
	<meta
		name="description"
		content="Jovan Frandika, Site Reliability Engineer at Rakuten in Tokyo. Kubernetes across four regions, a few side projects, and one motto: Tenebrae Lux."
	/>
	<meta
		name="keywords"
		content="Jovan Frandika, Site Reliability Engineer, SRE, Kubernetes, Rakuten, Tenebrae Lux, Tokyo, Japan, Indonesia"
	/>
	<link rel="canonical" href="https://jovan.frandika.com/" />

	<!-- Open Graph / Facebook -->
	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://jovan.frandika.com/" />
	<meta property="og:title" content="Jovan Frandika — Site Reliability Engineer in Tokyo" />
	<meta
		property="og:description"
		content="Jovan Frandika, Site Reliability Engineer at Rakuten in Tokyo. Kubernetes across four regions, a few side projects, and one motto: Tenebrae Lux."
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

	<!-- Twitter -->
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:url" content="https://jovan.frandika.com/" />
	<meta name="twitter:title" content="Jovan Frandika — Site Reliability Engineer in Tokyo" />
	<meta
		name="twitter:description"
		content="Jovan Frandika, Site Reliability Engineer at Rakuten in Tokyo. Kubernetes across four regions, a few side projects, and one motto: Tenebrae Lux."
	/>
	<meta name="twitter:image" content="https://jovan.frandika.com/og.png" />
</svelte:head>

<div class="about-page">
	<AboutSection />
</div>

<style>
	.about-page {
		width: 100%;
		max-width: 1080px;
		margin: 0 auto;
		box-sizing: border-box;
		padding: 0 1.25rem 2.5rem;
	}

	@media (min-width: 768px) {
		.about-page {
			padding: 0 2.5rem 3rem;
		}
	}
</style>
