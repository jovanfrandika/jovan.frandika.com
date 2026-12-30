<script lang="ts">
	import HalftoneImage from '#lib/components/HalftoneImage.svelte';
	import HalftoneMoon from '#lib/components/HalftoneMoon.svelte';
	import { magnify } from '#lib/attachments/magnify.ts';
	import { glow } from '#lib/attachments/glow.ts';
	import { wander } from '#lib/attachments/wander.ts';

	const NAME = ['Jovan', 'Frandika'];
</script>

<!--
	Laid out after the Koru newspaper landing page: a centred serif hero, then a
	"front page" with a halftone banner, a centred headline and two columns —
	reading copy on the left, a pull quote and a halftone portrait on the right.
-->
<section class="hero">
	<div class="moon rise d0"><HalftoneMoon /></div>
	<p class="colophon rise d0">Site Reliability Engineer · Rakuten, Tokyo</p>
	<!-- Each word rises out of its own mask, like a headline being set. The
	     space between the masks is a real text node, so the heading still reads
	     "Jovan Frandika" to crawlers and screen readers. -->
	<!-- Once set, the letters ride a slow wave. The label keeps screen readers
	     from spelling them out; the text itself is unchanged for crawlers. -->
	<h1 class="display" aria-label={NAME.join(' ')}>
		{#each NAME as word, w}
			<span class="mask" aria-hidden="true"
				><span class="word d{w + 1}"
					>{#each word as letter, i}<span class="letter" style="--n: {w * NAME[0].length + i}"
							>{letter}</span
						>{/each}</span
				></span
			>{' '}
		{/each}
	</h1>
	<p class="quote rise d3" {@attach magnify()}>
		“<strong>Everything</strong> comes from <strong class="heaven" {@attach glow}>Heaven</strong>
		with a
		<strong>Purpose</strong>”
	</p>
	<div class="actions rise d4">
		<a class="pill ink" href="/projects">What I'm building</a>
		<a class="pill plain" href="/journey">Journey</a>
	</div>
	<span
		class="scroll-hint rise d5"
		aria-hidden="true"
		{@attach magnify({ strength: 1, radius: 16 })}>Scroll <span class="arrow">↓</span></span
	>
	<span class="ticks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
</section>

<article class="sheet">
	<div class="banner">
		<HalftoneImage
			src="https://vitae.r2.frandika.com/halftone/owl-eyes-halftone.png"
			alt="Halftone close-up of a snowy owl's eyes, one open and one half shut"
			width={2400}
			height={575}
		/>
	</div>

	<!-- "Darkness, light": under the pointer (or a tap) the first word goes out
	     letter by letter while the second lights up. -->
	<h2 class="display headline reveal" aria-label="Tenebrae Lux">
		<span class="motto" aria-hidden="true" {@attach glow}
			><span class="tenebrae"
				>{#each 'Tenebrae' as letter, i}<span class="letter" style="--n: {i}">{letter}</span
					>{/each}</span
			>
			<span class="lux"
				>{#each 'Lux' as letter, i}<span class="letter" style="--n: {i + 8}">{letter}</span
					>{/each}</span
			></span
		>
	</h2>

	<div class="columns reveal">
		<div class="col copy">
			<p>
				I'm Jovan, a Site Reliability Engineer at Rakuten in Tokyo. I look after the infrastructure
				behind a membership platform running on Kubernetes across four regions — which mostly means
				keeping things up, making incidents less likely to repeat, and automating the work nobody
				should be doing by hand.
			</p>
			<p>
				On the side, a friend and I are building at <a
					class="inline"
					href="https://spelvia.com"
					target="_blank"
					rel="noreferrer noopener">Spelvia</a
				>. We make software for photos and coding agents that runs on your machine, not ours, and
				most of it is open source.
			</p>
			<p>
				<em>Tenebrae Lux</em> is the idea I try to live by: to be a light in the dark — and not only in
				the obvious places. An outage at 3 a.m., a hard stretch for someone close, or anything higher
				up, further out or deeper down than that: wherever it gets dark, I want to be the steady one who
				helps find the way through, and to leave others ready to be that light too.
			</p>
			<p>Indonesian, in Japan since 2024.</p>

			<p class="colophon find">Find me on</p>
			<div class="socials">
				<a
					target="_blank"
					rel="noreferrer noopener"
					href="https://github.com/jovanfrandika"
					aria-label="GitHub"
				>
					<svg height="32" viewBox="0 0 16 16" width="32" aria-hidden="true" class="link grow">
						<path
							class="act tilt"
							fill-rule="evenodd"
							d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
						/>
					</svg>
				</a>
				<a
					target="_blank"
					rel="noreferrer noopener"
					href="https://leetcode.com/jopanf/"
					aria-label="LeetCode"
				>
					<svg height="32" viewBox="0 0 24 24" class="link grow"
						><path
							class="act slide"
							fill="#B3B1B0"
							d="M22 14.355c0-.742-.564-1.346-1.26-1.346H10.676c-.696 0-1.26.604-1.26 1.346s.563 1.346 1.26 1.346H20.74c.696.001 1.26-.603 1.26-1.346z"
						/><path
							fill="#E7A41F"
							d="m3.482 18.187 4.313 4.361c.973.979 2.318 1.452 3.803 1.452 1.485 0 2.83-.512 3.805-1.494l2.588-2.637c.51-.514.492-1.365-.039-1.9-.531-.535-1.375-.553-1.884-.039l-2.676 2.607c-.462.467-1.102.662-1.809.662s-1.346-.195-1.81-.662l-4.298-4.363c-.463-.467-.696-1.15-.696-1.863 0-.713.233-1.357.696-1.824l4.285-4.38c.463-.467 1.116-.645 1.822-.645s1.346.195 1.809.662l2.676 2.606c.51.515 1.354.497 1.885-.038.531-.536.549-1.387.039-1.901l-2.588-2.636a4.994 4.994 0 0 0-2.392-1.33l-.034-.007 2.447-2.503c.512-.514.494-1.366-.037-1.901-.531-.535-1.376-.552-1.887-.038l-10.018 10.1C2.509 11.458 2 12.813 2 14.311c0 1.498.509 2.896 1.482 3.876z"
						/><path
							fill="#070706"
							d="M8.115 22.814a2.109 2.109 0 0 1-.474-.361c-1.327-1.333-2.66-2.66-3.984-3.997-1.989-2.008-2.302-4.937-.786-7.32a6 6 0 0 1 .839-1.004L13.333.489c.625-.626 1.498-.652 2.079-.067.56.563.527 1.455-.078 2.066-.769.776-1.539 1.55-2.309 2.325-.041.122-.14.2-.225.287-.863.876-1.75 1.729-2.601 2.618-.111.116-.262.186-.372.305-1.423 1.423-2.863 2.83-4.266 4.272-1.135 1.167-1.097 2.938.068 4.127 1.308 1.336 2.639 2.65 3.961 3.974.067.067.136.132.204.198.468.303.474 1.25.183 1.671-.321.465-.74.75-1.333.728-.199-.006-.363-.086-.529-.179z"
						/></svg
					>
				</a>
				<a
					target="_blank"
					rel="noreferrer noopener"
					href="https://boxd.it/co8nf"
					aria-label="Letterboxd"
				>
					<svg height="32" viewBox="0 0 500 500" width="32" class="link grow">
						<circle fill="#FFFFFF" cx="250" cy="250" r="250" />
						<g class="act roll">
							<ellipse fill="#00E054" cx="250" cy="249.973" rx="70.079" ry="69.973" />
							<ellipse fill="#40BCF4" cx="368.921" cy="249.973" rx="70.079" ry="69.973" />
							<ellipse fill="#FF8000" cx="131.079" cy="249.973" rx="70.079" ry="69.973" />
							<path
								fill="#556677"
								d="M190.539,287.022c-6.729-10.744-10.618-23.443-10.618-37.049s3.889-26.305 10.618-37.049c6.729,10.744 10.618,23.443 10.618,37.049S197.268,276.278 190.539,287.022z"
							/>
							<path
								fill="#556677"
								d="M309.461,212.924c6.729,10.744 10.618,23.443 10.618,37.049s-3.889,26.305-10.618,37.049c-6.729-10.744-10.618-23.443-10.618-37.049S302.732,223.668 309.461,212.924z"
							/>
						</g>
					</svg>
				</a>
				<a
					target="_blank"
					rel="noreferrer noopener"
					href="https://www.goodreads.com/yowan"
					aria-label="Goodreads"
				>
					<svg height="32" viewBox="0 0 24 24" width="32" class="link grow">
						<g transform="translate(14, 6) scale(0.68) translate(-12, -12)">
							<path
								class="act nod"
								fill="#372213"
								d="M6.03 21.32c2.15 1.05 4.54.24 6.09-2.86 1.57-3.13.96-5.92-1.2-6.98-2.88-1.41-5.33 1.25-6.25 3.08-1.57 3.13-.83 5.67 1.36 6.76zM15.49 6c.48-.09.98.04 1.35.38.4.33.64.82.65 1.34-.03.53-.29 1.02-.71 1.34l-2.53 2.03c-.17.11-.27.29-.29.49-.03.18.02.36.13.5 1.86 2.1 2.24 5.13.96 7.63-1.61 3.23-5.22 4.62-8.7 3.39-.19-.07-.39-.07-.58-.01-.26.08-.35.21-.52.44l-.12.02-1.09 1.45s-.92 1.14.55 1.08c3.51-.14 4.43-.14 6.31-.01 3.06.21 4.41 2.21 4.41 3.8 0 1.88-1.2 3.92-4.41 3.92-2.42-.06-3.89-.08-6.4-.04-.36.01-.69.02-.97.03-.26.01-.47.01-.6.01-.82 0-1.91-.22-1.92-1.24-.01-.84.72-1.3 1.29-1.36.5-.05.95.01 1.44.08.29.04.6.08.94.1.22.01.43.03.64.04.62.05 1.28.09 2.24.1.49.01.88.01 1.19.02.81.01 1.09.02 1.49-.02 1.45-.13 2.12-.71 2.12-1.6 0-.93-.68-1.46-1.97-1.64-1.81-.25-2.7-.19-4.31-.09-.54.03-1.17.07-1.94.11-.7.03-2.83.03-3.1-1.73-.06-.48-.08-1.29.94-2.69l.87-1.16c.42-.57.68-1.04.06-1.81 0 0-.45-.54-.6-.74-1.41-1.84-1.75-4.73-.52-7.09 1.83-3.49 6.26-4.94 9.7-3z"
							/>
						</g>
					</svg>
				</a>
				<a
					target="_blank"
					rel="noreferrer noopener"
					href="https://note.com/yuvan"
					aria-label="note"
				>
					<svg height="32" viewBox="0 0 24 24" width="32" class="link grow">
						<g transform="translate(12, 12) scale(0.68) translate(-12, -12)">
							<path
								class="act turn"
								fill="#000000"
								d="M0 .279c4.623 0 10.953-.235 15.498-.117 6.099.156 8.39 2.813 8.468 9.374.077 3.71 0 14.335 0 14.335h-6.598c0-9.296.04-10.83 0-13.759-.078-2.578-.814-3.807-2.795-4.041-2.097-.235-7.975-.04-7.975-.04v17.84H0Z"
							/>
						</g>
					</svg>
				</a>
			</div>
		</div>

		<div class="col">
			<p class="subhead">
				<span class="lead">Explore</span>
				<span class="bar" {@attach wander({ stroll: 'wander' })}
					>Not all those who wander are lost</span
				>
			</p>
			<figure>
				<!-- Both images are CC0 (Getty Open Content; Ted Moravec for the
				     owl), so no attribution is required anywhere on the page. -->
				<HalftoneImage
					src="https://vitae.r2.frandika.com/halftone/alexander-halftone.png"
					alt="Halftone portrait of a marble head of Alexander the Great, from the J. Paul Getty Museum"
					width={1200}
					height={1500}
				/>
				<figcaption>Portrait of Alexander the Great. Marble. The J. Paul Getty Museum.</figcaption>
			</figure>

			<div class="role">
				<p class="colophon">Current role model</p>
				<p>
					The story goes — Arrian tells it, and other ancient writers set it in different deserts —
					that marching back from India through the Gedrosian desert, Alexander’s army was running
					out of water. A few of his soldiers found a little in a shallow gully, scooped it into a
					helmet and brought it to him. He thanked them — then poured it out on the sand in front of
					everyone. He wouldn’t drink while his men couldn’t. Arrian writes that it refreshed the
					whole army as if every one of them had drunk.
				</p>
				<p>
					He kept winning against the odds — at Gaugamela his army was heavily outnumbered — and he
					didn’t rule the places he took as an outsider: he kept local governors, took on Persian
					dress and customs, and founded cities where Greek and local life mixed.
				</p>
				<p>That’s the kind of leadership I want to learn from.</p>
			</div>
		</div>
	</div>

	<div class="ornament reveal" aria-hidden="true">
		<span class="line"></span>
		<!-- Drawn, not typed: iOS renders the ✳ character (U+2733) as a green
		     emoji, whatever the font. -->
		<svg class="mark" viewBox="0 0 16 16" width="14" height="14">
			<path
				d="M8 1.5v13M1.5 8h13M3.4 3.4l9.2 9.2M12.6 3.4l-9.2 9.2"
				stroke="currentColor"
				stroke-width="1.2"
				stroke-linecap="round"
				fill="none"
			/>
		</svg>
		<span class="line"></span>
	</div>
</article>

<style>
	/* Exactly one screen below the nav, so the front page (and its owl) only
	   appears once the visitor scrolls. */
	.hero {
		position: relative;
		min-height: calc(100vh - var(--nav-h));
		min-height: calc(100svh - var(--nav-h));
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		padding: 3rem 0 4.5rem;
		box-sizing: border-box;
	}

	.hero .colophon {
		margin: 0 0 1.5rem;
	}

	.hero .display {
		font-size: clamp(3.6rem, 13vw, 9.5rem);
		text-align: center;
	}

	.quote {
		margin: 1.75rem auto 0;
		max-width: 26ch;
		font-family: var(--font-serif);
		font-size: clamp(1.3rem, 2.6vw, 1.75rem);
		line-height: 1.25;
		color: var(--muted);
	}

	/* Instrument Serif ships a single weight (400), so neither bold nor a
	   lighter 300 exists — the browser would fake bold, or ignore 300. The
	   emphasis is mostly the full ink against the grey quote, plus a hairline
	   stroke for a touch of extra weight. */
	.quote strong {
		font-weight: 400;
		color: var(--ink);
		-webkit-text-stroke: 0.012em currentColor;
		paint-order: stroke fill;
	}

	/* "Heaven" lights up under the pointer. The glow action eases --i (0 to 1,
	   presence) and --p (a slow pulse) with anime.js; everything here is just
	   the look. The letters are per-letter spans once magnify has run, and they
	   inherit colour and text-shadow, so this works on top of the lens. White
	   alone would vanish on paper, so a tight warm rim keeps the edge legible
	   and the wider layers read as light spilling out of the word. */
	/* A broad, soft yellow bloom behind the word (opacity and transform only, so
	   it is cheap): text-shadow alone is too pale and too tight against light
	   paper, and blurs this wide are costly per letter. It reaches well past
	   the word, over its neighbours, and breathes with --p. */
	.quote .heaven::before {
		content: '';
		position: absolute;
		inset: -2.7em -5em;
		z-index: -1;
		pointer-events: none;
		border-radius: 50%;
		background: radial-gradient(
			ellipse closest-side,
			rgba(255, 238, 150, 0.95) 0,
			rgba(255, 232, 130, 0.65) 25%,
			rgba(255, 230, 128, 0.32) 50%,
			rgba(255, 230, 128, 0.12) 75%,
			rgba(255, 230, 128, 0) 100%
		);
		opacity: calc(var(--i) * (0.7 + 0.3 * var(--p)));
		transform: scale(calc(0.8 + 0.45 * var(--p)));
	}

	.quote .heaven {
		position: relative;
		isolation: isolate;
		--i: 0;
		--p: 0;
		color: color-mix(in srgb, #fff calc(var(--i) * 100%), var(--ink));
		/* --p breathes the halo. The tight golden rim keeps the white letters
		   readable against the pale yellow around them. */
		text-shadow:
			0 0 0.04em rgba(176, 140, 20, calc(var(--i) * 0.9)),
			0 0 0.12em rgba(255, 255, 255, var(--i)),
			0 0 0.3em rgba(255, 244, 180, var(--i)),
			0 0 calc(0.6em + 0.4em * var(--p)) rgba(255, 230, 128, calc(var(--i) * 0.95)),
			0 0 calc(1.4em + 1em * var(--p)) rgba(255, 230, 128, calc(var(--i) * (0.6 + 0.3 * var(--p))));
	}

	/* ---- Motion -------------------------------------------------------
	   CSS only, no JS. The headline words rise out of masks; everything else
	   in the hero follows in a stagger. Below the fold, sections rise as they
	   scroll into view. All of it is off under prefers-reduced-motion. */
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes set-type {
		from {
			transform: translateY(105%);
		}
		to {
			transform: none;
		}
	}

	@keyframes draw {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(1);
		}
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes bob {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(3px);
		}
	}

	/* Clip each word, with room below for the J's descender. */
	.mask {
		display: inline-block;
		vertical-align: top;
		padding-bottom: 0.16em;
		margin-bottom: -0.16em;
		animation: unmask 1.5s step-end both;
	}

	/* The clip opens after the words have risen, so the wave isn't cut off. */
	@keyframes unmask {
		from {
			clip-path: inset(0);
		}
		to {
			clip-path: inset(-0.5em);
		}
	}

	.letter {
		display: inline-block;
		/* Separate boxes lose the font's kerning; this gives the width back. */
		margin-right: -0.01em;
		animation: wave 6s ease-in-out calc(1.5s + var(--n) * 0.22s) infinite;
	}

	@keyframes wave {
		0%,
		50%,
		100% {
			transform: none;
		}
		25% {
			transform: translateY(-0.05em) rotate(-1.2deg);
		}
		75% {
			transform: translateY(0.035em) rotate(1deg);
		}
	}

	.word {
		display: inline-block;
		animation: set-type 1.1s cubic-bezier(0.2, 0.75, 0.15, 1) both;
	}

	.rise {
		animation: rise 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) both;
	}

	.d0 {
		animation-delay: 0.05s;
	}
	.d1 {
		animation-delay: 0.15s;
	}
	.d2 {
		animation-delay: 0.27s;
	}
	.d3 {
		animation-delay: 0.6s;
	}
	.d4 {
		animation-delay: 0.75s;
	}
	.d5 {
		animation-delay: 1.1s;
	}

	.arrow {
		display: inline-block;
		animation: bob 2.4s ease-in-out 1.8s infinite;
	}

	/* Scroll-driven reveals for the front page. animation-timeline must come
	   after the animation shorthand, which would otherwise reset it. Browsers
	   without scroll timelines skip this block and show everything statically. */
	@supports (animation-timeline: view()) {
		.reveal {
			animation: rise linear both;
			animation-timeline: view();
			animation-range: entry 0% entry 55%;
		}
	}

	.actions {
		display: flex;
		gap: 0.6rem;
		margin-top: 2.25rem;
		flex-wrap: wrap;
		justify-content: center;
	}

	/* The global stylesheet sets links white and bolds them on hover; pills set
	   both explicitly so they can't inherit either. */
	.pill,
	.pill:hover {
		font-weight: 500;
	}

	.pill {
		display: inline-block;
		padding: 0.8rem 1.35rem;
		border-radius: 999px;
		border: 1px solid var(--ink);
		color: var(--ink);
		font-size: 0.92rem;
		transition: opacity 0.2s ease;
	}

	.pill:hover {
		color: var(--ink);
		opacity: 0.7;
	}

	.pill.ink,
	.pill.ink:hover {
		background: var(--ink);
		color: var(--paper);
	}

	/* The quieter of the two: just the word, underlined on hover like the nav. */
	.pill.plain {
		padding-inline: 0.9rem;
		border-color: transparent;
	}

	.pill.plain:hover {
		opacity: 1;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 6px;
	}

	.scroll-hint {
		position: absolute;
		right: 0;
		bottom: 1.5rem;
		font-size: 0.78rem;
		color: var(--muted);
	}

	/* Koru's scroll gauge: a stack of short rules on the right edge. */
	.ticks {
		position: absolute;
		right: 0;
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		flex-direction: column;
		gap: 7px;
	}

	/* The gauge draws in rule by rule after the headline lands. */
	.ticks i {
		display: block;
		width: 12px;
		height: 1px;
		background: var(--muted);
		opacity: 0.6;
		transform-origin: right;
		animation:
			draw 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) both,
			gauge 3.6s ease-in-out infinite;
	}

	.ticks i:nth-child(1) {
		animation-delay: 0.9s, 1.8s;
	}
	.ticks i:nth-child(2) {
		animation-delay: 0.96s, 1.94s;
	}
	.ticks i:nth-child(3) {
		animation-delay: 1.02s, 2.08s;
	}
	.ticks i:nth-child(4) {
		animation-delay: 1.08s, 2.22s;
	}
	.ticks i:nth-child(5) {
		animation-delay: 1.14s, 2.36s;
	}
	.ticks i:nth-child(6) {
		animation-delay: 1.2s, 2.5s;
	}

	/* Then a slow wave keeps running down it. */
	@keyframes gauge {
		0%,
		45%,
		100% {
			transform: scaleX(1);
		}
		20% {
			transform: scaleX(1.9);
		}
	}

	.moon {
		margin-bottom: 1.5rem;
	}

	.sheet {
		padding-top: 1rem;
		border-top: 1px solid var(--rule);
	}

	.banner {
		margin-top: 2rem;
	}

	.headline {
		font-size: clamp(2.6rem, 7vw, 5.2rem);
		text-align: center;
		margin: 2.5rem 0 3rem;
	}

	/* The glow action eases --i (0 to 1) and --p (a slow breath) on .motto; both
	   words read them. */
	.motto {
		display: inline-block;
		position: relative;
		isolation: isolate;
		cursor: default;
		--i: 0;
		--p: 0;
	}

	/* Each letter waits for the one before it. */
	.tenebrae .letter {
		opacity: calc(1 - 0.88 * clamp(0, var(--i) * 2.4 - var(--n) * 0.2, 1));
	}

	.lux {
		position: relative;
		color: color-mix(in srgb, #fff calc(var(--i) * 100%), var(--ink));
		text-shadow:
			0 0 0.03em rgba(176, 140, 20, calc(var(--i) * 0.9)),
			0 0 0.1em rgba(255, 244, 180, var(--i)),
			0 0 calc(0.3em + 0.2em * var(--p)) rgba(255, 230, 128, calc(var(--i) * 0.95));
	}

	.lux::before {
		content: '';
		position: absolute;
		inset: -0.7em -1.3em;
		z-index: -1;
		pointer-events: none;
		border-radius: 50%;
		background: radial-gradient(
			ellipse closest-side,
			rgba(255, 238, 150, 0.95) 0,
			rgba(255, 232, 130, 0.65) 25%,
			rgba(255, 230, 128, 0.32) 50%,
			rgba(255, 230, 128, 0.12) 75%,
			rgba(255, 230, 128, 0) 100%
		);
		opacity: calc(var(--i) * (0.7 + 0.3 * var(--p)));
		transform: scale(calc(0.8 + 0.35 * var(--p)));
	}

	.columns {
		display: grid;
		grid-template-columns: 1fr;
		gap: 2.5rem;
	}

	.copy p {
		margin: 0 0 1.1rem;
		font-size: 0.95rem;
		line-height: 1.65;
		color: var(--muted);
	}

	.copy .inline {
		color: var(--ink);
		font-weight: inherit;
		border-bottom: 1px solid currentColor;
	}
	.copy .inline:hover {
		opacity: 0.6;
	}

	/* The motto, echoing the "Tenebrae Lux" headline above: set in the display
	   serif and in ink, not italic (only the upright weight is loaded). */
	.copy em {
		font-family: var(--font-serif);
		font-style: normal;
		font-size: 1.15em;
		color: var(--ink);
	}

	.subhead {
		font-family: var(--font-serif);
		font-size: 1.55rem;
		line-height: 1.2;
		color: var(--ink);
		margin: 0 0 1.25rem;
	}

	/* "Explore" stands alone as the first line; the barred sentence follows on
	   the next. Block, not a <br>, so screen readers still read one phrase. */
	.subhead .lead {
		display: block;
		margin-bottom: 0.2em;
	}

	figure {
		margin: 0;
	}

	/* A printed press-bar: ink block, paper text, square corners. Cloned box
	   decoration so it wraps cleanly onto a second line on phones. */
	.bar {
		background: var(--ink);
		color: var(--paper);
		padding: 0.05em 0.2em;
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
	}

	/* Letters split out by the wander action. */
	.bar :global(.stray-word) {
		white-space: nowrap;
	}

	.bar :global(.stray) {
		display: inline-block;
		margin-right: -0.005em;
	}

	/* The word that gives the line its name never quite stands still. */
	.bar :global(.strolling) {
		animation: stroll 4s ease-in-out calc(var(--n) * -0.45s) infinite;
	}

	@keyframes stroll {
		0%,
		100% {
			transform: translateY(-0.05em) rotate(-5deg);
		}
		50% {
			transform: translateY(0.05em) rotate(5deg);
		}
	}

	.role {
		margin-top: 2.25rem;
	}

	.role .colophon {
		margin: 0 0 0.9rem;
	}

	.role p:not(.colophon) {
		margin: 0 0 1.1rem;
		max-width: 56ch;
		font-size: 0.95rem;
		line-height: 1.65;
		color: var(--muted);
	}

	figcaption {
		margin-top: 0.75rem;
		font-size: 0.8rem;
		line-height: 1.5;
		color: var(--muted);
	}

	.find {
		margin: 2rem 0 0.9rem;
	}

	.socials {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.link {
		padding: 0.45rem;
		border-radius: 50%;
		border: 1px solid var(--rule);
		background: transparent;
		width: 30px;
		height: 30px;
	}

	.grow {
		transition: transform 0.2s ease-in-out;
	}

	.grow:hover {
		transform: scale(1.08);
	}

	/* Each logo has one small gesture. They share a 10s clock and take turns,
	   2s apart, so only one moves at a time; hovering one makes it repeat. */
	.act {
		transform-box: fill-box;
		transform-origin: center;
		animation: 10s ease-in-out infinite;
	}

	.tilt {
		animation-name: tilt;
	}
	.slide {
		animation-name: slide;
		animation-delay: 2s;
	}
	.roll {
		animation-name: roll;
		animation-delay: 4s;
	}
	.nod {
		animation-name: tilt;
		animation-delay: 6s;
	}
	.turn {
		animation-name: turn;
		animation-delay: 8s;
	}

	.socials a:hover .act,
	.socials a:focus-visible .act {
		animation-duration: 3s;
		animation-delay: 0s;
	}

	@keyframes tilt {
		0%,
		20%,
		100% {
			transform: none;
		}
		5% {
			transform: rotate(-14deg);
		}
		11% {
			transform: rotate(11deg);
		}
		16% {
			transform: rotate(-4deg);
		}
	}

	@keyframes slide {
		0%,
		20%,
		100% {
			transform: none;
		}
		10% {
			transform: translateX(-22%);
		}
	}

	@keyframes roll {
		0% {
			transform: none;
		}
		20%,
		100% {
			transform: rotate(360deg);
		}
	}

	@keyframes turn {
		0%,
		20%,
		100% {
			transform: none;
		}
		10% {
			transform: scaleX(0.05);
		}
	}

	.ornament {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin: 3.5rem 0 0;
		color: var(--muted);
	}

	.ornament .line {
		flex: 1;
		height: 1px;
		background: var(--rule);
	}

	.ornament .mark {
		animation: spin 14s linear infinite;
		flex-shrink: 0;
	}

	@media (min-width: 760px) {
		.columns {
			grid-template-columns: 1fr 1fr;
			gap: 3.5rem;
		}
	}

	@media (max-width: 600px) {
		.ticks {
			display: none;
		}

		/* Shorter by the space above the owl, so the owl still starts right below
		   the first screen. */
		.hero {
			min-height: calc(100vh - var(--nav-h) - 2.5rem);
			min-height: calc(100svh - var(--nav-h) - 2.5rem);
			padding-bottom: 3.5rem;
		}

		/* Centred by margins: the rise animation overrides any transform. */
		.scroll-hint {
			left: 0;
			width: fit-content;
			margin-inline: auto;
			bottom: 1rem;
		}

		.banner {
			margin-top: 1.5rem;
		}

		.headline {
			margin: 1.5rem 0 2rem;
		}
	}

	/* Last, so it wins over every animation set above. */
	@media (prefers-reduced-motion: reduce) {
		.mask,
		.word,
		.letter,
		.rise,
		.arrow,
		.reveal,
		.ticks i,
		.act,
		.ornament .mark {
			animation: none;
		}
	}
</style>
