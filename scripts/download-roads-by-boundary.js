/**
 * Script to download road data from OpenStreetMap via Overpass API
 * Uses actual GeoJSON boundaries to fetch roads per ward/district
 */

import fs from 'fs';
import path from 'path';
import https from 'https';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.join(__dirname, '..', 'static', 'threejs');
const OVERPASS_API_URL = 'https://overpass.kumi.systems/api/interpreter';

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

/**
 * Fetch data from Overpass API
 */
function fetchOverpassData(query) {
	return new Promise((resolve, reject) => {
		const postData = query;
		const options = {
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded',
				'Content-Length': Buffer.byteLength(postData)
			}
		};

		const req = https.request(OVERPASS_API_URL, options, (res) => {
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
		});

		req.on('error', reject);
		req.write(postData);
		req.end();
	});
}

/**
 * Download GeoJSON boundaries
 */
async function downloadBoundaries() {
	console.log('\n=== Downloading GeoJSON Boundaries ===\n');

	// Download Jakarta boundary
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

	// Download Tokyo 23 special wards boundary from OSM
	console.log('Downloading Tokyo 23 special wards boundary from OSM...');

	// List of the 23 special wards
	const specialWards = [
		'Adachi',
		'Arakawa',
		'Bunkyo',
		'Chiyoda',
		'Chuo',
		'Edogawa',
		'Itabashi',
		'Katsushika',
		'Kita',
		'Koto',
		'Meguro',
		'Minato',
		'Nakano',
		'Nerima',
		'Ota',
		'Setagaya',
		'Shibuya',
		'Shinagawa',
		'Shinjuku',
		'Suginami',
		'Sumida',
		'Taito',
		'Toshima'
	];

	// Query OSM for each of the 23 special wards
	const wardQueries = specialWards
		.map((ward) => `relation["name:en"="${ward}"]["admin_level"="7"]`)
		.join(';\n  ');

	const tokyoQuery = `
[out:json][timeout:120];
(
  ${wardQueries};
);
out geom;
	`.trim();

	const tokyoOSMData = await fetchOverpassData(tokyoQuery);

	console.log(`Found ${tokyoOSMData.elements.length} Tokyo wards from OSM`);

	// Convert OSM data to GeoJSON - each ward becomes a feature
	const tokyoGeoJSON = {
		type: 'FeatureCollection',
		features: tokyoOSMData.elements.map((el) => {
			// Extract outer boundary coordinates
			const outerMembers = el.members.filter((m) => m.role === 'outer' || m.role === '');

			const polygons = [];
			for (const member of outerMembers) {
				if (member.geometry && member.geometry.length > 0) {
					const coords = member.geometry.map((node) => [node.lon, node.lat]);
					polygons.push([coords]);
				}
			}

			return {
				type: 'Feature',
				properties: {
					name: el.tags['name:en'] || el.tags.name || 'Unknown Ward',
					nameJa: el.tags.name
				},
				geometry: {
					type: polygons.length === 1 ? 'Polygon' : 'MultiPolygon',
					coordinates: polygons.length === 1 ? polygons[0] : polygons
				}
			};
		})
	};

	fs.writeFileSync(
		path.join(OUTPUT_DIR, 'tokyo-boundary.json'),
		JSON.stringify(tokyoGeoJSON, null, 2)
	);
	console.log('✅ Tokyo 23 wards boundary saved');

	return { jakartaGeoJSON, tokyoGeoJSON };
}

/**
 * Get bounding box from a polygon
 */
function getBBoxFromPolygon(coordinates) {
	let minLat = Infinity,
		maxLat = -Infinity;
	let minLon = Infinity,
		maxLon = -Infinity;

	const processCoords = (coords) => {
		for (const coord of coords) {
			if (Array.isArray(coord[0])) {
				processCoords(coord);
			} else {
				const [lon, lat] = coord;
				minLat = Math.min(minLat, lat);
				maxLat = Math.max(maxLat, lat);
				minLon = Math.min(minLon, lon);
				maxLon = Math.max(maxLon, lon);
			}
		}
	};

	processCoords(coordinates);
	return { south: minLat, west: minLon, north: maxLat, east: maxLon };
}

/**
 * Download roads for a specific ward/district
 */
async function downloadWardRoads(wardName, geometry, wardIndex, totalWards) {
	console.log(`  [${wardIndex + 1}/${totalWards}] ${wardName}...`);

	try {
		// Get bounding box for this ward
		const bbox = getBBoxFromPolygon(geometry.coordinates);
		const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;

		// Query Overpass API for roads in this bbox
		const query = `
[out:json][timeout:180];
(
  way[highway](${bboxStr});
);
out geom;
		`.trim();

		const data = await fetchOverpassData(query);
		const roads = data.elements.filter((el) => el.type === 'way' && el.geometry);

		console.log(`  [${wardIndex + 1}/${totalWards}] ${wardName}: ${roads.length} roads`);
		return roads;
	} catch (error) {
		console.error(`  ❌ Error downloading ${wardName}:`, error.message);
		return [];
	}
}

/**
 * Download roads for a city using ward boundaries
 */
async function downloadCityRoadsByWards(cityName, geoJSON) {
	console.log(`\n=== Downloading roads for ${cityName.toUpperCase()} by wards ===`);

	const features = geoJSON.type === 'FeatureCollection' ? geoJSON.features : [geoJSON];
	console.log(`Found ${features.length} wards/districts\n`);

	const allRoads = [];
	const roadIds = new Set();

	for (let i = 0; i < features.length; i++) {
		const feature = features[i];
		const wardName =
			feature.properties?.name ||
			feature.properties?.N03_004 ||
			feature.properties?.city ||
			`Ward ${i + 1}`;
		const geometry = feature.geometry;

		if (!geometry) continue;

		const roads = await downloadWardRoads(wardName, geometry, i, features.length);

		// Deduplicate
		for (const road of roads) {
			if (!roadIds.has(road.id)) {
				roadIds.add(road.id);
				allRoads.push(road);
			}
		}

		// Wait between requests
		if (i < features.length - 1) {
			console.log(`  Waiting 2 seconds...`);
			await new Promise((resolve) => setTimeout(resolve, 2000));
		}
	}

	console.log(`\n✅ Total unique roads for ${cityName}: ${allRoads.length}`);

	// Save to file
	const finalData = {
		version: 0.6,
		generator: 'Ward-based Downloader',
		elements: allRoads
	};

	const outputPath = path.join(OUTPUT_DIR, `${cityName}-roads.json`);
	fs.writeFileSync(outputPath, JSON.stringify(finalData, null, 2));

	console.log(`✅ Saved to: ${outputPath}`);
	console.log(`File size: ${(fs.statSync(outputPath).size / 1024 / 1024).toFixed(2)} MB`);

	return finalData;
}

/**
 * Main execution
 */
async function main() {
	console.log('Starting ward-based road data download...');
	console.log(`Output directory: ${OUTPUT_DIR}`);

	try {
		// Download boundaries
		const { jakartaGeoJSON, tokyoGeoJSON } = await downloadBoundaries();

		// Download Jakarta roads by wards
		await downloadCityRoadsByWards('jakarta', jakartaGeoJSON);

		console.log('\n⏳ Waiting 5 seconds before next city...');
		await new Promise((resolve) => setTimeout(resolve, 5000));

		// Download Tokyo roads by wards
		await downloadCityRoadsByWards('tokyo', tokyoGeoJSON);

		console.log('\n🎉 All downloads completed successfully!');
		console.log('\n📦 Files ready to upload to R2 bucket:');
		console.log(`   - static/threejs/jakarta-roads.json`);
		console.log(`   - static/threejs/tokyo-roads.json`);
		console.log(`   - static/threejs/jakarta-boundary.json`);
		console.log(`   - static/threejs/tokyo-boundary.json`);
	} catch (error) {
		console.error('\n❌ Download failed:', error.message);
		console.error(error.stack);
		process.exit(1);
	}
}

main();
