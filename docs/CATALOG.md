# Catalog maintenance and deployment

This is the existing `DaCameraGirl/DaCameraGirl-Showcase` Vercel site. Its public product data is `catalog/catalog.json`; `node scripts/sync-catalog.mjs` refreshes that cache from every page of the DaCameraGirl public repository API. GitHub Actions runs the same sync daily and commits a changed catalog. A failed API request leaves the last checked-in catalog in place. No token is sent to browser code.

## Registry

Edit `catalog/registry.json` in a coordinated commit. `excludedRepositories` holds explicit public discovery exclusions and reasons. `groups` maps a preview or support repository name to its primary product. `projects` supplies public overrides for repositories. `curatedProducts` supplies owner-authorized public product pages without exposing private repository references. Set `visibility: "hidden"` on an override or curated product to suppress it. Default public repositories remain discoverable, including unfinished and archived work.

Each project override can contain `title`, `description`, `category`, `status`, `featured`, `previewUrl`, `sourceUrl`, `stack`, `lastMeaningfulUpdate`, `videoUrl`, `media`, `milestones` and `ownerEstimatePercent`. Valid statuses are Released, Beta, In Development, Planning, On Hold and Archived. GitHub's primary repository language is shown when no curated stack exists; it is not a complete technology inventory. Use a public HTTPS preview URL only after checking it. An image needs `{ "type": "image", "src": "assets/example.jpg", "alt": "Actual app screen", "approved": true }`. Do not treat generic illustration as an actual screenshot. Do not put private repository metadata, confidential URLs or internal engineering records in this registry.

Milestones use `{ "title": "Public launch", "weight": 3, "verifiedComplete": false }`. Every milestone must have a positive weight and an explicit verified boolean before a completion percentage is calculated. The percentage is completed weight divided by total weight. `ownerEstimatePercent` is optional and displayed as an **Owner estimate** when verified milestones are unavailable. If neither exists, the site says **Progress Not Yet Measured**. Commit counts never affect progress. `lastMeaningfulUpdate` is editorial and must describe an actual product change; sync timestamps and repository pushes are not substituted.

Run `node scripts/sync-catalog.mjs`, `node --check studio.js`, and `node --test tests/catalog.test.mjs` before committing. The public catalog is a generated artifact; review its diff for sensitive content before pushing.

## Hosting and future custom domain

The existing Vercel production URL remains `https://dacameragirl-showcase.vercel.app/`. `dacameragirl.github.io` is a separate GitHub Pages repository and is excluded as a product; existing application Pages URLs remain unchanged. The domain is not purchased or configured yet.

After purchasing a domain, add it to the existing Vercel project first. For an apex domain, create the exact A or ALIAS record shown by Vercel's domain configuration, typically an apex A record to `76.76.21.21`. For `www`, create the CNAME Vercel displays; its current general-purpose value is `cname.vercel-dns-0.com`, but a project-specific value may be required. Set the preferred redirect in Vercel. Remove conflicting apex or `www` records. Verify ownership with Vercel's TXT record if its dashboard requests one. Confirm HTTPS and redirect behavior before changing public links or QR codes. Run `vercel domains inspect <purchased-domain>` to get the exact records for that domain.

See [Vercel's custom domain setup](https://vercel.com/docs/domains/set-up-custom-domain) for current record types and verification steps.

`arcade`, `lab`, `studio`, `games`, `assets` and `apps` are optional future subdomains. Add each only to the host serving the corresponding public application, then create the provider-specified CNAME or A/ALIAS record. Do not point any of them at CheetahCloud administration or another private service. Do not migrate working applications simply to use these names.
