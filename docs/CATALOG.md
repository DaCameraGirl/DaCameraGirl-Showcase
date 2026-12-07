# Catalog maintenance and deployment

The public site reads `catalog/catalog.json`. Generate it with `node scripts/sync-catalog.mjs`. The sync reads all pages of the DaCameraGirl public repository API and applies the public metadata in `catalog/registry.json`. A failed fetch or invalid catalog leaves the saved catalog intact. GitHub Actions checks review branches and refreshes the catalog daily on the production branch after this review is approved and merged. Production-branch refreshes use the repository’s existing Vercel integration.

## Products

- Use `projects` for reviewed public repositories, `groups` for repository variants of one product and `excludedRepositories` for entries to suppress. A public, non-fork repository with a public description and the `studio-catalog` topic can opt in to automatic discovery. An editorial override supplies its final title, category, links and media.
- Use `curatedProducts` for public-facing entries without a public code repository. Keep private repositories and endpoints out of the registry and generated catalog.
- A `previewUrl` needs to open a verified public experience. Set `previewLabel` to identify a web preview, playable game or informational project site. Use `secondaryLinks` for distinct experiences such as the classic RetroArcade floor.
- Supply real screenshot images under `assets/projects/`, with `type: "image"`, meaningful `alt` text, pixel `width` and `height`, and `approved: true`. Capture a public application or clean product demo. Label development builds and production renders in `caption`. Listings render without an image when shareable material is unavailable.
- `aliases` preserves old routes when a product is renamed or consolidated. Music Mash Lab redirects through its legacy product route to Magic Music Maker, the name on the live deployment.

## Evidence and progress

Record milestones with `title`, positive `weight` and an explicit `verifiedComplete` boolean. Add `evidenceUrl` when the underlying verification is public. Add `milestoneScope` only when the evidence defines the full set and weights for a specific measurement. The site then shows completed weight divided by total weight and names the scope beside the percentage. An incomplete or selectively documented plan can still list verified and pending milestones without a percentage.

The Shark Tooth Finder bar uses the five milestones in its public project metadata. RetroArcade’s bar measures the documented entry and exit smoke checks on 30 cabinets. Full gameplay certification is a separate milestone.

## Watch the Work

Link to the owner-provided [RepoRoulette Studio TikTok profile](https://www.tiktok.com/@reporoulettestudio). An episode appears in the gallery only after the owner explicitly approves it for public release **on the website**. Record that approval as `public-release-approved` in `videos`, with a `projectId`, `title`, `description`, public HTTPS video `url`, and accessible `captionsUrl` or `transcript`. A `poster` is optional. Keep unpublished assets, the pending campaign and other restricted records out of this repository. A video marked `hold` and the removed Spades Online project are excluded by the generator.

## Review and production

Push proposed changes to a review branch for Vercel preview. Keep production on its existing deployment until the owner approves promotion. The catalog workflow only writes to the default production branch on a scheduled or manually dispatched refresh.
