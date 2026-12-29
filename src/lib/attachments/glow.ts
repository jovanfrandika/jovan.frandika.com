import { animate } from 'animejs';

/**
 * Svelte attachment: light radiates from an element while the pointer is over it.
 *
 * Drives two CSS custom properties on the node and leaves the look to CSS:
 *   --i  presence, eased 0 to 1 on enter and back on leave
 *   --p  a slow breath, 0 to 1 and back (~3s), looping only while hovered
 * anime.js owns the easing so in, out and the pulse share one timeline engine
 * and can be interrupted mid-flight without a jump. Under reduced motion the
 * glow still switches on, instantly and without the shimmer.
 *
 * Hover is read from the node itself, so it keeps working after the magnify
 * action moves the node into its aria-hidden layer.
 *
 * Touch screens have no hover, so a tap lights it instead: it glows for about
 * one breath, then fades out on its own. Tapping again restarts it.
 */
export function glow(node: HTMLElement) {
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
	const TAP_GLOW_MS = 3500;
	let tapTimer: ReturnType<typeof setTimeout> | undefined;

	const v = { i: 0, p: 0 };
	const paint = () => {
		node.style.setProperty('--i', v.i.toFixed(3));
		node.style.setProperty('--p', v.p.toFixed(3));
	};
	let fade: ReturnType<typeof animate> | null = null;
	let pulse: ReturnType<typeof animate> | null = null;

	const onEnter = () => {
		fade?.pause();
		if (reduced) {
			v.i = 1;
			paint();
			return;
		}
		fade = animate(v, { i: 1, duration: 550, ease: 'outCubic', onUpdate: paint });
		pulse?.pause();
		pulse = animate(v, {
			p: 1,
			duration: 1500, // x2 for the round trip: a ~3s breath
			ease: 'inOutSine',
			alternate: true,
			loop: true,
			onUpdate: paint
		});
	};
	const onLeave = () => {
		fade?.pause();
		pulse?.pause();
		if (reduced) {
			v.i = 0;
			paint();
			return;
		}
		fade = animate(v, { i: 0, duration: 800, ease: 'inOutQuad', onUpdate: paint });
	};

	const onTap = (e: PointerEvent) => {
		if (e.pointerType === 'mouse') return;
		clearTimeout(tapTimer);
		onEnter();
		tapTimer = setTimeout(onLeave, TAP_GLOW_MS);
	};

	if (canHover) {
		node.addEventListener('pointerenter', onEnter);
		node.addEventListener('pointerleave', onLeave);
	}
	// Touch and pen, on any device (a touchscreen laptop also reports hover).
	node.addEventListener('pointerdown', onTap);
	return () => {
		clearTimeout(tapTimer);
		node.removeEventListener('pointerdown', onTap);
		node.removeEventListener('pointerenter', onEnter);
		node.removeEventListener('pointerleave', onLeave);
		fade?.pause();
		pulse?.pause();
	};
}
