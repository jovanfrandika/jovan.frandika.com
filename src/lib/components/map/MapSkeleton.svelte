<script lang="ts">
	/**
	 * Loading state for the map: a halftone screen over the whole map area.
	 * Same maths as the site's halftone images — dots on a 45° screen, dot AREA
	 * equal to darkness (r = pitch·√(d/π)) — with the darkness a slow wave
	 * drifting across, so it reads as "ink still being laid down".
	 *
	 * Canvas, redrawn at ~15fps (a halftone doesn't need 60). One static frame
	 * under prefers-reduced-motion. Decorative: aria-hidden, no pointer events.
	 */
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';

	const PITCH = 11; // CSS px between dot centres
	const INK = '17, 17, 16'; // --ink

	let { onoutroend }: { onoutroend?: () => void } = $props();

	let canvas: HTMLCanvasElement;

	onMount(() => {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let w = 0;
		let h = 0;

		const resize = () => {
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			w = canvas.clientWidth;
			h = canvas.clientHeight;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};

		const draw = (t: number) => {
			ctx.clearRect(0, 0, w, h);
			ctx.fillStyle = `rgb(${INK})`;
			// Each dot owns a cell of PITCH × PITCH/2, so area = d · PITCH²/2.
			const k = PITCH / Math.sqrt(2 * Math.PI);
			const half = PITCH / 2;
			// 45° screen: rows half a pitch apart, every other row shifted by half
			// a pitch, so the dots line up along the diagonals.
			for (let y = -PITCH, row = 0; y < h + PITCH; y += half, row++) {
				const offset = row % 2 ? half : 0;
				for (let x = -PITCH + offset; x < w + PITCH; x += PITCH) {
					// Two crossing waves give a soft, map-like patchiness that drifts.
					const a = Math.sin(x * 0.006 + y * 0.004 - t * 0.6);
					const b = Math.sin(x * -0.003 + y * 0.007 + t * 0.35);
					const d = 0.08 + 0.22 * ((a + b) / 4 + 0.5); // 0.08 – 0.30: light, it's a placeholder
					const r = k * Math.sqrt(d);
					ctx.beginPath();
					ctx.arc(x, y, r, 0, Math.PI * 2);
					ctx.fill();
				}
			}
		};

		resize();
		draw(0);
		if (reduced) {
			const onResize = () => {
				resize();
				draw(0);
			};
			window.addEventListener('resize', onResize);
			return () => window.removeEventListener('resize', onResize);
		}

		let raf = 0;
		let last = 0;
		const start = performance.now();
		const loop = (now: number) => {
			raf = requestAnimationFrame(loop);
			if (now - last < 66) return; // ~15fps
			last = now;
			draw((now - start) / 1000);
		};
		raf = requestAnimationFrame(loop);
		window.addEventListener('resize', resize);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener('resize', resize);
		};
	});
</script>

<div class="map-skeleton" aria-hidden="true" out:fade={{ duration: 1400 }} {onoutroend}>
	<canvas bind:this={canvas}></canvas>
</div>

<style>
	.map-skeleton {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 1;
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
