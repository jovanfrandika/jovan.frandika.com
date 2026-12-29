import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SOURCE = 'https://vitae.r2.frandika.com';
export const MAP_DATA_DIR = '.shots/map-data';

/**
 * Global setup: the map files are about 15 MB, too much for every test to fetch
 * for itself. They are downloaded fresh once per run, headers included, so a
 * broken file or CORS rule still fails the tests.
 */
export default async function downloadMapData() {
	await mkdir(MAP_DATA_DIR, { recursive: true });
	const origin = process.env.E2E_URL ?? 'http://localhost:5173';
	await Promise.all(
		[
			'world-lines',
			'tokyo-trimmed-roads',
			'jakarta-trimmed-roads',
			'tokyo-boundary',
			'jakarta-boundary'
		].map(async (name) => {
			const response = await fetch(`${SOURCE}/${name}.json`, {
				headers: { origin: new URL(origin).origin }
			});
			if (!response.ok) throw new Error(`${name}.json answered ${response.status}`);
			const headers = Object.fromEntries(response.headers);
			// fetch has already unpacked the body.
			delete headers['content-encoding'];
			delete headers['content-length'];
			delete headers['transfer-encoding'];
			await writeFile(
				join(MAP_DATA_DIR, `${name}.json`),
				Buffer.from(await response.arrayBuffer())
			);
			await writeFile(join(MAP_DATA_DIR, `${name}.headers`), JSON.stringify(headers));
		})
	);
}
