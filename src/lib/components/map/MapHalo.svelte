<script lang="ts">
	/**
	 * A halftone halo around the city: dots hug the edge of the map and shrink
	 * away into the paper. Same screen as the site's images — 45°, dot area =
	 * darkness (r = pitch·√(d / 2π) for this screen's PITCH × PITCH/2 cells).
	 *
	 * Tone comes from the city outline: filled, blurred (the glow that fades
	 * outwards), with the city itself cut away so the dots never sit under the
	 * roads.
	 *
	 * It lives inside the pan/zoom layer, so mid-gesture it moves (and stretches)
	 * with the roads. `draw(tx, ty, k)` is called once the gesture settles and
	 * redraws it for the visible area at a constant on-screen dot size — the same
	 * two-phase approach as the roads.
	 */
	import { fade } from 'svelte/transition';

	type Props = {
		/** City outline, in the SVG's (untransformed) coordinates. */
		boundaryPath: string;
		/** Viewport size in CSS px. */
		width: number;
		height: number;
	};
	let { boundaryPath, width, height }: Props = $props();

	const PITCH = 9; // on-screen px
	const MARGIN = 400; // drawn beyond the viewport, so a pan doesn't reveal an edge at once
	const GLOW = 340; // roughly the on-screen px the halo takes to fade out
	const PEAK = 0.3; // darkness right at the city's edge
	const MASK_SCALE = 1 / 4; // the tone field is smooth, so sample it at quarter resolution

	let canvas: HTMLCanvasElement;

	/**
	 * Approximate Gaussian blur of a w × h field: three box blurs in each
	 * direction (box width chosen so the three passes match sigma). Running
	 * sums, so the cost doesn't depend on the radius.
	 */
	function gaussianBlur(src: Float32Array, w: number, h: number, sigma: number) {
		const r = Math.max(1, Math.round((Math.sqrt((12 * sigma * sigma) / 3 + 1) - 1) / 2));
		let a = Float32Array.from(src);
		let b = new Float32Array(src.length);
		const pass = (
			from: Float32Array,
			to: Float32Array,
			len: number,
			lines: number,
			step: number,
			lineStep: number
		) => {
			const inv = 1 / (2 * r + 1);
			for (let line = 0; line < lines; line++) {
				const base = line * lineStep;
				const at = (i: number) => from[base + Math.min(len - 1, Math.max(0, i)) * step];
				let sum = 0;
				for (let i = -r; i <= r; i++) sum += at(i);
				for (let i = 0; i < len; i++) {
					to[base + i * step] = sum * inv;
					sum += at(i + r + 1) - at(i - r);
				}
			}
		};
		for (let n = 0; n < 3; n++) {
			pass(a, b, w, h, 1, w); // rows
			[a, b] = [b, a];
			pass(a, b, h, w, w, 1); // columns
			[a, b] = [b, a];
		}
		return a;
	}
	let box = $state.raw({ left: 0, top: 0, w: 0, h: 0 });

	export function draw(tx: number, ty: number, k: number) {
		if (!canvas || !boundaryPath || !width || !height) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const W = width + MARGIN * 2;
		const H = height + MARGIN * 2;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);

		// Place the canvas, in layer coordinates, over the visible area plus the
		// margin. The layer is scaled by k, so on screen it is exactly W × H px.
		box = { left: (-MARGIN - tx) / k, top: (-MARGIN - ty) / k, w: W / k, h: H / k };
		canvas.width = Math.round(W * dpr);
		canvas.height = Math.round(H * dpr);

		// Tone field at quarter resolution, in screen space.
		const mw = Math.ceil(W * MASK_SCALE);
		const mh = Math.ceil(H * MASK_SCALE);
		const path = new Path2D(boundaryPath);
		const layerToMask = (m: CanvasRenderingContext2D) =>
			m.setTransform(
				k * MASK_SCALE,
				0,
				0,
				k * MASK_SCALE,
				(tx + MARGIN) * MASK_SCALE,
				(ty + MARGIN) * MASK_SCALE
			);

		const maskCanvas = document.createElement('canvas');
		maskCanvas.width = mw;
		maskCanvas.height = mh;
		const m = maskCanvas.getContext('2d', { willReadFrequently: true });
		if (!m) return;
		layerToMask(m);
		m.fill(path);
		const alpha = m.getImageData(0, 0, mw, mh).data;
		const inside = new Float32Array(mw * mh);
		for (let j = 0; j < inside.length; j++) inside[j] = alpha[j * 4 + 3] / 255;

		// The glow is the city mask, blurred. Blurred in JS rather than with the
		// canvas `filter` property: WebKit (Safari, and every in-app browser on
		// iOS) doesn't support ctx.filter, ignores it silently, and the halo
		// collapses to a few dots along the coast.
		const glow = gaussianBlur(inside, mw, mh, GLOW * MASK_SCALE * 0.5);

		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, W, H);
		ctx.fillStyle = 'rgb(17, 17, 16)';
		const kr = PITCH / Math.sqrt(2 * Math.PI);
		const half = PITCH / 2;
		ctx.beginPath();
		for (let y = 0, row = 0; y < H; y += half, row++) {
			const my = Math.min(mh - 1, Math.floor(y * MASK_SCALE));
			for (let x = row % 2 ? half : 0; x < W; x += PITCH) {
				const j = my * mw + Math.min(mw - 1, Math.floor(x * MASK_SCALE));
				// A blurred edge is only half-strength at the edge itself, so double
				// it; the gentle power keeps the tail long, fading slowly into paper.
				const tone = Math.min(1, 2 * glow[j]) * (1 - inside[j]);
				const d = PEAK * Math.pow(tone, 1.4);
				if (d < 0.012) continue;
				const r = kr * Math.sqrt(d);
				ctx.moveTo(x + r, y);
				ctx.arc(x, y, r, 0, Math.PI * 2);
			}
		}
		ctx.fill();
	}
</script>

<canvas
	bind:this={canvas}
	class="map-halo"
	aria-hidden="true"
	style="left: {box.left}px; top: {box.top}px; width: {box.w}px; height: {box.h}px;"
	in:fade={{ duration: 1400 }}
></canvas>

<style>
	.map-halo {
		position: absolute;
		/* Beneath the roads: the layer's will-change makes it a stacking context,
		   so this stays inside it. */
		z-index: -1;
		pointer-events: none;
	}
</style>
