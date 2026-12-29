import { writable } from 'svelte/store';

/**
 * True once /journey's opening view, the world map, is actually on screen: its
 * lines have loaded AND been painted. The layout keeps the
 * loading screen up on /journey until then, instead of hiding it after the
 * usual navigation delay and leaving the map to fill in behind it.
 *
 * /journey owns it: resets it on mount and on destroy, and always releases it
 * (map painted, no data to draw, or a safety timeout) so the loader can never
 * get stuck.
 */
export const mapReady = writable(false);
