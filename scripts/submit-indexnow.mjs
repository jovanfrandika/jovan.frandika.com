// Notifies IndexNow-participating search engines (Bing, Yandex, Naver, Seznam —
// not Google, which doesn't support the protocol) that our pages changed, so
// they can recrawl sooner instead of waiting for their next scheduled visit.
//
// Run manually with `pnpm indexnow`, or automatically via
// .github/workflows/indexnow.yml after a successful deploy.

const HOST = 'jovan.frandika.com';
const KEY = 'c6c083d92f5a4bf3ae52a3e1999d09bb';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;

// /journey is intentionally omitted — it is noindex, so asking search engines
// to come crawl it would work against that.
const urls = [`https://${HOST}/`, `https://${HOST}/projects`];

const response = await fetch('https://api.indexnow.org/indexnow', {
	method: 'POST',
	headers: { 'Content-Type': 'application/json; charset=utf-8' },
	body: JSON.stringify({
		host: HOST,
		key: KEY,
		keyLocation: KEY_LOCATION,
		urlList: urls
	})
});

if (!response.ok) {
	console.error(`IndexNow submission failed: ${response.status} ${response.statusText}`);
	console.error(await response.text());
	process.exit(1);
}

console.log(`IndexNow: submitted ${urls.length} URL(s), status ${response.status}`);
