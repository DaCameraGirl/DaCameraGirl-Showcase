# DaCameraGirl Software Studios

Angela Hudson and her AI engineering team build software, games and creative technology. The site brings that work together in a public studio portfolio with product pages, a searchable catalog and links to working releases and previews.

The [current production site](https://dacameragirl-showcase.vercel.app/) is served by Vercel from the repository’s production branch. Review branches are intended for Vercel preview deployments. The site does not require a frontend build or a browser-side GitHub credential.

## Development

Serve this directory over HTTP, then open the local URL.

```sh
python -m http.server 8000
```

Run the catalog and browser checks with Node.js 24 and Chromium or Edge.

```sh
node scripts/sync-catalog.mjs
node --test tests/catalog.test.mjs
node tests/browser-smoke.mjs
```

Set `BROWSER_BIN` to use a different Chromium executable. Set `SITE_URL` to run the browser checks against a deployed review with the same catalog. The GitHub Actions workflow also runs axe accessibility checks. See [catalog maintenance](docs/CATALOG.md) for product media, milestones and video release.
