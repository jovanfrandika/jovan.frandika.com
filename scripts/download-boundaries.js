/**
 * Script to download proper GeoJSON boundary files for Jakarta and Tokyo
 * These are actual city boundary polygons, not rectangular bounding boxes
 */

import fs from 'fs';
import path from 'path';
import https from 'https';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.join(__dirname, '..', 'static', 'threejs');

// Ensure output directory exists
if (!fs.existsSync(OUTPUT_DIR)) {
	fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

/**
 * Fetch data via HTTPS
 */
function httpsGet(url) {
	return new Promise((resolve, reject) => {
		https
			.get(url, (res) => {
				let data = '';
				res.on('data', (chunk) => {
					data += chunk;
				});
				res.on('end', () => {
					if (res.statusCode === 200) {
						try {
							resolve(JSON.parse(data));
						} catch (err) {
							reject(new Error(`Failed to parse JSON: ${err.message}`));
						}
					} else {
						reject(new Error(`HTTP ${res.statusCode}: ${data}`));
					}
				});
			})
			.on('error', reject);
	});
}

async function main() {
	console.log('Downloading city boundary GeoJSON files...\n');

	try {
		// Download Jakarta boundary (DKI Jakarta Province)
		console.log('Downloading Jakarta (DKI Jakarta) boundary...');
		const jakartaUrl =
			'https://raw.githubusercontent.com/superpikar/indonesia-geojson/master/indonesia-province-simple.json';
		const provincesData = await httpsGet(jakartaUrl);
		const jakartaGeoJSON = {
			type: 'FeatureCollection',
			features: provincesData.features.filter((f) => f.properties.Propinsi === 'DKI JAKARTA')
		};
		fs.writeFileSync(
			path.join(OUTPUT_DIR, 'jakarta-boundary.json'),
			JSON.stringify(jakartaGeoJSON, null, 2)
		);
		console.log('✅ Jakarta boundary saved');
		console.log(`   Features: ${jakartaGeoJSON.features.length}`);

		// Download Tokyo 23 wards boundary
		console.log('\nDownloading Tokyo 23 special wards boundary...');
		const tokyoUrl =
			'https://raw.githubusercontent.com/niiyz/JapanCityGeoJson/master/geojson/custom/tokyo23.json';
		const tokyoGeoJSON = await httpsGet(tokyoUrl);
		fs.writeFileSync(
			path.join(OUTPUT_DIR, 'tokyo-boundary.json'),
			JSON.stringify(tokyoGeoJSON, null, 2)
		);
		console.log('✅ Tokyo 23 wards boundary saved');
		console.log(`   Features: ${tokyoGeoJSON.features.length}`);

		console.log('\n🎉 All boundary files downloaded successfully!');
		console.log('\n📦 Files saved:');
		console.log(`   - ${path.join(OUTPUT_DIR, 'jakarta-boundary.json')}`);
		console.log(`   - ${path.join(OUTPUT_DIR, 'tokyo-boundary.json')}`);
	} catch (error) {
		console.error('\n❌ Download failed:', error.message);
		console.error(error.stack);
		process.exit(1);
	}
}

main();
