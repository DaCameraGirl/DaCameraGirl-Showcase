import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const registry = JSON.parse(await readFile(process.env.CATALOG_REGISTRY || new URL('../catalog/registry.json', import.meta.url)));
const output = process.env.CATALOG_OUTPUT ? pathToFileURL(resolve(process.env.CATALOG_OUTPUT)) : new URL('../catalog/catalog.json', import.meta.url);
const args = process.argv.slice(2);
const apiBase = process.env.GITHUB_API_URL || 'https://api.github.com';
const owner = 'DaCameraGirl';
const formatName = name => name.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const safeUrl = value => {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; }
  catch { return null; }
};
const milestoneProgress = milestones => {
  if (!milestones.length || !milestones.every(m => Number.isFinite(m.weight) && m.weight > 0 && typeof m.verifiedComplete === 'boolean')) return null;
  const total = milestones.reduce((sum, m) => sum + m.weight, 0);
  return Math.round(milestones.filter(m => m.verifiedComplete).reduce((sum, m) => sum + m.weight, 0) / total * 100);
};
const classify = repo => {
  const name = `${repo.name} ${repo.description || ''}`.toLowerCase();
  if (/game|arcade|solitaire|spades|puzzle|frogger|haunt|holdem|slots/.test(name)) return 'Games and interactive entertainment';
  if (/mobile|phone|android|ios/.test(name)) return 'Mobile applications';
  if (/blender|glb|3d|model|slicer|cinematic/.test(name)) return '3D modeling and cinematic production';
  if (/security|forensic|vault|gatekeeper|exif|redteam|payload/.test(name)) return 'Cybersecurity';
  if (/music|video|photo|design|media|caption|atelier/.test(name)) return 'Media and creative applications';
  if (/learn|academy|math|trainer|school|education/.test(name)) return 'Educational applications';
  if (/analytics|data|predict|radar|observatory|dashboard/.test(name)) return 'Data analytics';
  if (/ai|agent|llm|cheetah|openclaw/.test(name)) return 'Artificial intelligence and agentic engineering';
  if (/dev|ops|code|repo|deploy|quality|license|pre-flight/.test(name)) return 'Developer tools and DevOps';
  if (/research|quantum|experiment|lab/.test(name)) return 'Research and experimental technology';
  return 'Business and productivity';
};

async function fetchRepositories() {
  if (args.includes('--fixture')) return JSON.parse(await readFile(args[args.indexOf('--fixture') + 1], 'utf8'));
  if (process.env.GITHUB_TOKEN) {
    const repos = [];
    for (let page = 1; ; page++) {
      const response = await fetch(`${apiBase}/users/${owner}/repos?type=public&per_page=100&page=${page}`, {
        headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'DaCameraGirl-Showcase-sync' }
      });
      if (!response.ok) throw new Error(`GitHub API ${response.status}`);
      const batch = await response.json();
      if (!Array.isArray(batch)) throw new Error('Unexpected GitHub API response');
      repos.push(...batch);
      if (batch.length < 100) return repos;
    }
  }
  const result = spawnSync('gh', ['api', '--paginate', `users/${owner}/repos?type=public&per_page=100`, '--slurp'], { encoding: 'utf8', maxBuffer: 20_000_000 });
  if (result.status !== 0) throw new Error(result.stderr || 'GitHub CLI failed');
  return JSON.parse(result.stdout).flat();
}

let repos;
try { repos = await fetchRepositories(); }
catch (error) {
  try { await readFile(output); console.warn(`Catalog sync failed; keeping cached catalog: ${error.message}`); process.exit(0); }
  catch { throw error; }
}
const publicRepos = repos.filter(repo => repo.owner?.login?.toLowerCase() === owner.toLowerCase() && !repo.private);
const groups = new Map();
const excluded = [];
const grouped = [];
for (const repo of publicRepos) {
  if (repo.fork) { excluded.push({ name: repo.name, reason: 'Fork of another account' }); continue; }
  if (registry.excludedRepositories[repo.name]) { excluded.push({ name: repo.name, reason: registry.excludedRepositories[repo.name] }); continue; }
  const primary = registry.groups[repo.name] || repo.name;
  if (registry.projects[primary]?.visibility === 'hidden') { excluded.push({ name: repo.name, reason: 'Owner visibility override' }); continue; }
  if (primary !== repo.name) grouped.push({ name: repo.name, product: primary });
  if (!groups.has(primary)) groups.set(primary, []);
  groups.get(primary).push(repo);
}
const products = [...groups].map(([id, members]) => {
  const repo = members.find(item => item.name === id) || members[0];
  const override = registry.projects[id] || {};
  const milestones = override.milestones || [];
  const progress = milestoneProgress(milestones);
  const estimate = Number.isInteger(override.ownerEstimatePercent) && override.ownerEstimatePercent >= 0 && override.ownerEstimatePercent <= 100 ? override.ownerEstimatePercent : null;
  return {
    id: slug(id), title: override.title || formatName(id), description: override.description || repo.description || 'Public project; editorial description pending.',
    category: override.category || classify(repo), status: override.status || (repo.archived ? 'Archived' : null), featured: !!override.featured,
    sourceUrl: safeUrl(override.sourceUrl || repo.html_url), previewUrl: safeUrl(override.previewUrl),
    repositories: members.map(m => m.name), stack: override.stack || (repo.language ? [repo.language] : []), milestones, progress, ownerEstimatePercent: estimate,
    lastMeaningfulUpdate: override.lastMeaningfulUpdate || null, media: (override.media || []).filter(m => m.approved === true && m.type === 'image' && (m.src.startsWith('assets/') || safeUrl(m.src))),
    videoUrl: safeUrl(override.videoUrl), visibility: 'public'
  };
});
for (const item of registry.curatedProducts.filter(item => item.visibility !== 'hidden')) products.push({
  id: item.id, title: item.title, description: item.description || 'Public product information is being prepared.', category: item.category,
  status: item.status || null, featured: true, sourceUrl: null, previewUrl: safeUrl(item.previewUrl), repositories: [], stack: item.stack || [],
  milestones: item.milestones || [], progress: milestoneProgress(item.milestones || []), ownerEstimatePercent: Number.isInteger(item.ownerEstimatePercent) && item.ownerEstimatePercent >= 0 && item.ownerEstimatePercent <= 100 ? item.ownerEstimatePercent : null, lastMeaningfulUpdate: item.lastMeaningfulUpdate || null,
  media: (item.media || []).filter(m => m.approved === true), videoUrl: safeUrl(item.videoUrl), visibility: 'curated'
});
products.sort((a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title));
const catalog = { schemaVersion: 1, generatedAt: new Date().toISOString(), discoveredRepositories: publicRepos.length, excludedRepositoryCount: excluded.length, groupedRepositoryCount: grouped.length, products };
try {
  const previous = JSON.parse(await readFile(output, 'utf8'));
  const comparable = value => JSON.stringify({ ...value, generatedAt: null });
  if (comparable(previous) === comparable(catalog)) { console.log(`No catalog changes; ${publicRepos.length} discovered.`); process.exit(0); }
} catch { /* No usable cache yet. */ }
await mkdir(new URL('../catalog/', import.meta.url), { recursive: true });
await writeFile(output, JSON.stringify(catalog, null, 2) + '\n');
console.log(`Discovered ${publicRepos.length}; ${products.length} products; ${excluded.length} excluded; ${grouped.length} grouped.`);
