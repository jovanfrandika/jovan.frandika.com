<script lang="ts">
	import { onMount } from 'svelte';
	import { animate } from 'animejs';

	/**
	 * A pre-rendered halftone image (hosted on R2), with skeleton loading.
	 *
	 * The halftone itself is baked into the file — 45° screen, dot area equal to
	 * darkness — so the page ships no canvas code. While the file is in flight a
	 * skeleton holds the exact space (width/height set the aspect ratio, so
	 * nothing shifts when it lands), then the image develops in with a diagonal
	 * wipe.
	 *
	 * Progressive enhancement: the <img> is visible by default in the server
	 * HTML. Only once JS runs, and only if the file hasn't already loaded (e.g.
	 * from cache), does it switch to the skeleton-then-reveal sequence — so no-JS
	 * visitors and crawlers always get the plain image.
	 */
	type Props = {
		src: string;
		alt: string;
		/** Intrinsic pixel size of the file; sets the aspect ratio. */
		width: number;
		height: number;
		/** Load immediately rather than lazily (for above-the-fold images). */
		eager?: boolean;
		/** Limit the hover sweep to the picture's shape. Turn off for full-bleed pictures. */
		silhouetteMask?: boolean;
		/**
		 * Art-directed alternatives, e.g. a tall crop for portrait screens:
		 * [{ media: '(orientation: portrait)', srcset: '…-tall.webp' }]. The browser
		 * downloads only the one that matches; `src` is the fallback.
		 */
		sources?: { media: string; srcset: string; type?: string }[];
	};
	let {
		src,
		alt,
		width,
		height,
		eager = false,
		silhouetteMask = true,
		sources = []
	}: Props = $props();

	let img: HTMLImageElement;
	let frame: HTMLDivElement;
	let sweep: HTMLSpanElement;
	let phase = $state<'static' | 'loading' | 'loaded'>('static');

	/**
	 * The image's silhouette as a binary mask, so the hover sweep inverts the
	 * subject and leaves the empty paper around it alone (the gaps between dots
	 * are transparent too, so alpha alone can't be used directly: the dot screen
	 * is closed into a solid shape by blurring the alpha and thresholding low).
	 * Read through a separate CORS-mode Image so the visible <img> can never
	 * break; if R2 refuses or the canvas is tainted, resolve to null and the
	 * whole frame stays eligible.
	 */
	function silhouette(): Promise<string | null> {
		return new Promise((resolve) => {
			const probe = new Image();
			probe.crossOrigin = 'anonymous';
			probe.onerror = () => resolve(null);
			probe.onload = () => {
				try {
					const w = Math.max(1, Math.round(probe.naturalWidth / 4));
					const h = Math.max(1, Math.round(probe.naturalHeight / 4));
					const c = document.createElement('canvas');
					c.width = w;
					c.height = h;
					const g = c.getContext('2d', { willReadFrequently: true });
					if (!g) return resolve(null);
					g.drawImage(probe, 0, 0, w, h);
					const px = g.getImageData(0, 0, w, h); // throws if tainted
					let a = new Float32Array(w * h);
					for (let i = 0; i < a.length; i++) a[i] = px.data[i * 4 + 3] / 255;
					// Two separable box-blur passes close the dot screen.
					const r = 5;
					const box = (src: Float32Array, horizontal: boolean) => {
						const out = new Float32Array(src.length);
						const len = horizontal ? w : h;
						const lines = horizontal ? h : w;
						for (let l = 0; l < lines; l++) {
							let sum = 0;
							const at = (k: number) => (horizontal ? l * w + k : k * w + l);
							for (let k = -r; k <= r; k++) sum += src[at(Math.min(len - 1, Math.max(0, k)))];
							for (let k = 0; k < len; k++) {
								out[at(k)] = sum / (2 * r + 1);
								sum += src[at(Math.min(len - 1, k + r + 1))] - src[at(Math.max(0, k - r))];
							}
						}
						return out;
					};
					a = box(box(a, true), false);
					for (let i = 0; i < a.length; i++) {
						px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = 0;
						px.data[i * 4 + 3] = a[i] > 0.1 ? 255 : 0; // hard: no grey edge
					}
					g.putImageData(px, 0, 0);
					resolve(c.toDataURL('image/png'));
				} catch {
					resolve(null);
				}
			};
			probe.src = img.currentSrc || img.src;
		});
	}

	onMount(() => {
		const cleanups: (() => void)[] = [];

		if (!(img.complete && img.naturalWidth > 0)) {
			phase = 'loading';
			const done = () => (phase = 'loaded');
			img.addEventListener('load', done, { once: true });
			// A failed load drops the skeleton rather than pulsing forever.
			img.addEventListener('error', done, { once: true });
			cleanups.push(() => {
				img.removeEventListener('load', done);
				img.removeEventListener('error', done);
			});
		}

		// Hover sweep: a diagonal wipe, top-left to bottom-right, behind which the
		// picture is colour-inverted, led by a band of light on the front. One
		// number (--p, 0 to 1) drives it, eased by anime.js; the front is a hard
		// stop, so there is never a grey zone. Both layers are limited to the
		// picture's silhouette, so the empty paper around it is never touched.
		if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
			const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
			const prog = { p: 0 };
			let tween: ReturnType<typeof animate> | null = null;
			let inside = false;

			// Length of the 135deg gradient line across the frame, cached so
			// painting never reads layout.
			const ro = new ResizeObserver(() => {
				const len = (frame.clientWidth + frame.clientHeight) * Math.SQRT1_2;
				sweep.style.setProperty('--len', `${len.toFixed(1)}px`);
			});
			ro.observe(frame);
			cleanups.push(() => ro.disconnect());

			const paint = () => {
				sweep.style.setProperty('--p', prog.p.toFixed(4));
				sweep.style.setProperty('--vis', prog.p > 0 ? 'visible' : 'hidden');
				// The light only exists while the front is travelling.
				const glow = reduced ? 0 : Math.min(1, prog.p * 10, (1 - prog.p) * 10);
				sweep.style.setProperty('--glow', glow.toFixed(3));
			};
			const go = (to: 0 | 1) => {
				tween?.pause();
				if (reduced) {
					prog.p = to;
					paint();
					return;
				}
				// Start from wherever it is; shorter trips take proportionally less.
				const dist = Math.abs(to - prog.p);
				if (dist === 0) return;
				tween = animate(prog, {
					p: to,
					duration: 1100 * dist,
					ease: 'inOutQuad',
					onUpdate: paint
				});
			};

			let silhouetteReady: Promise<void> | null = null;
			const ensureSilhouette = () => {
				if (silhouetteReady) return silhouetteReady;
				// Only when the frame shows the whole picture (aspect ratios match);
				// an object-fit: cover crop (the /projects plate) is full-frame anyway.
				const fa = frame.clientWidth / frame.clientHeight;
				if (!silhouetteMask || Math.abs(fa - width / height) / (width / height) > 0.03) {
					return (silhouetteReady = Promise.resolve());
				}
				// Computed on first hover, so visitors who never hover never fetch it.
				return (silhouetteReady = silhouette().then((url) => {
					if (url) sweep.style.setProperty('--sil', `url(${url})`);
				}));
			};
			const ready = () => phase !== 'loading' && img.complete && img.naturalWidth > 0;

			const onEnter = (e: PointerEvent) => {
				if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
				if (!ready()) return;
				inside = true;
				// Don't sweep over the empty frame before the silhouette exists.
				void Promise.race([ensureSilhouette(), new Promise((r) => setTimeout(r, 700))]).then(
					() => inside && go(1)
				);
			};
			const onLeave = () => {
				if (!inside) return;
				inside = false;
				go(0);
			};

			frame.addEventListener('pointerenter', onEnter);
			frame.addEventListener('pointerleave', onLeave);
			cleanups.push(() => {
				frame.removeEventListener('pointerenter', onEnter);
				frame.removeEventListener('pointerleave', onLeave);
				tween?.pause();
			});
		}

		return () => cleanups.forEach((fn) => fn());
	});
</script>

<div
	bind:this={frame}
	class={['frame', phase !== 'static' && phase]}
	style="aspect-ratio: {width} / {height};"
>
	<span class="skeleton" aria-hidden="true"></span>
	<picture>
		{#each sources as source (source.media)}
			<source media={source.media} srcset={source.srcset} type={source.type} />
		{/each}
		<img
			bind:this={img}
			{src}
			{alt}
			{width}
			{height}
			loading={eager ? 'eager' : 'lazy'}
			decoding="async"
		/>
	</picture>
	<span class="sweep" bind:this={sweep} aria-hidden="true"
		><i class="invert"></i><i class="light"></i></span
	>
</div>

<style>
	.frame {
		position: relative;
		width: 100%;
		overflow: hidden;
		/* The spotlight inverts against a real paper backdrop, so it needs the
		   frame to be its own stacking context with paper behind the dots. */
		background: var(--paper);
		isolation: isolate;
	}

	/* The hover sweep: two layers on the frame, each masked to the picture's
	   silhouette (--sil, opaque until computed) and to the wipe. --p runs 0 to 1;
	   the front sits at p * (len + 72px) along the 135deg gradient line, so at 1
	   the whole frame is behind it. */
	.sweep {
		--p: 0;
		--glow: 0;
		--sil: linear-gradient(#000, #000);
		--len: 100px;
		--front: calc(var(--p) * (var(--len) + 72px));
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.sweep i {
		position: absolute;
		inset: 0;
		/* Nothing is painted (or blended) until the sweep has begun. */
		visibility: var(--vis, hidden);
		-webkit-mask-image: var(--wipe), var(--sil);
		mask-image: var(--wipe), var(--sil);
		-webkit-mask-size: 100% 100%;
		mask-size: 100% 100%;
		-webkit-mask-repeat: no-repeat;
		mask-repeat: no-repeat;
		-webkit-mask-composite: source-in;
		mask-composite: intersect;
	}

	/* White under difference is a pure invert; the hard stop keeps the edge
	   binary. */
	.invert {
		--wipe: linear-gradient(135deg, #000 var(--front), transparent var(--front));
		background: #fff;
		mix-blend-mode: difference;
	}

	/* The light: trails softly behind the front, ends sharply at it. */
	.light {
		--wipe: linear-gradient(
			135deg,
			transparent calc(var(--front) - 72px),
			rgba(0, 0, 0, 0.55) calc(var(--front) - 30px),
			#000 calc(var(--front) - 2px),
			transparent calc(var(--front) + 10px)
		);
		background: linear-gradient(135deg, rgba(255, 244, 214, 0.9), rgba(255, 224, 150, 0.9));
		mix-blend-mode: screen;
		opacity: var(--glow);
	}

	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		/* Undo the global img rule (80% width, 36rem cap, auto margins). */
		max-width: none;
		margin: 0;
		object-fit: cover;
	}

	/* Skeleton: a faint dot screen that breathes, so the placeholder already
	   speaks the same language as the image it stands in for. */
	.skeleton {
		position: absolute;
		inset: 0;
		opacity: 0;
		background-image: radial-gradient(circle at center, var(--ink) 1.2px, transparent 1.8px);
		background-size: 8px 8px;
		transition: opacity 0.3s ease;
	}

	.loading .skeleton {
		opacity: 0.12;
		animation: breathe 1.6s ease-in-out infinite;
	}

	.loading img {
		opacity: 0;
	}

	/* The develop: a diagonal wipe, like ink coming up on a print. */
	.loaded img {
		animation: develop 1.2s cubic-bezier(0.2, 0.7, 0.2, 1) both;
	}

	@keyframes breathe {
		0%,
		100% {
			opacity: 0.08;
		}
		50% {
			opacity: 0.18;
		}
	}

	@keyframes develop {
		from {
			opacity: 0.2;
			clip-path: polygon(0 0, 0 0, 0 0, 0 0);
		}
		to {
			opacity: 1;
			clip-path: polygon(0 0, 200% 0, 0 200%, 0 0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.loading .skeleton {
			animation: none;
		}

		.loaded img {
			animation: none;
		}
	}
</style>
