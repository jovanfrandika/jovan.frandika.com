import { writable } from 'svelte/store';

// How long the loader stays up once the new page is in place.
const HIDE_DELAY_MS = 300;

/** Whether the loading screen is up for a page change. */
export const isNavigating = writable(false);

let hideTimer: ReturnType<typeof setTimeout> | undefined;

export const navigationLoader = {
	startNavigation() {
		clearTimeout(hideTimer);
		isNavigating.set(true);
	},
	finishNavigation() {
		clearTimeout(hideTimer);
		hideTimer = setTimeout(() => isNavigating.set(false), HIDE_DELAY_MS);
	}
};
