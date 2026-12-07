import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const registry = JSON.parse(await readFile(process.env.CATALOG_REGISTRY || new URL('../catalog/registry.json', import.meta.url)));
const output = process.env.CATALOG_OUTPUT ? pathToFileURL(resolve(process.env.CATALOG_OUTPUT)) : new URL('../catalog/catalog.json', import.meta.url);
const fixture = process.argv.indexOf('--fixture');
const owner = 'DaCameraGirl';
const discoveryTopic = 'studio-catalog';
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const statuses = new Set(['Released', 'Beta', 'In Development', 'Planning', 'On Hold', 'Archived']);

function publicUrl(value) {
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.') ||
      /^(?:\[|\d+\.)|\.(?:local|internal|localhost|lan|test)$/i.test(url.hostname) ||
      [...url.searchParams.keys()].some(key => /token|secret|signature|password|api.?key|auth/i.test(key))) {
    throw new Error('Catalog URLs must be public HTTPS links without credentials');
  }
  return url.href;
}

function projectMedia(items = []) {
  return items.filter(item => item.approved === true && item.type === 'image').map(item => {
    if (!/^assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:webp|jpg|png)$/i.test(item.src) || !item.alt?.trim()) {
      throw new Error('Approved media needs a local image asset and alternative text');
    }
    const { type, src, alt, caption, width, height } = item;
    return { type, src, alt, caption, width, height };
  });
}

function milestoneFields(item, name) {
  const milestones = (item.milestones || []).map(({ title, weight, verifiedComplete, evidenceUrl }) => {
    if (!title?.trim() || !Number.isFinite(weight) || weight <= 0 || typeof verifiedComplete !== 'boolean') {
      throw new Error(`Invalid milestone on ${name}`);
    }
    return { title, weight, verifiedComplete, evidenceUrl: publicUrl(evidenceUrl) };
  });
  if (!milestones.length || !item.milestoneScope) return { milestones, progress: null, milestoneScope: null };
  const total = milestones.reduce((sum, item) => sum + item.weight, 0);
  const done = milestones.reduce((sum, item) => sum + (item.verifiedComplete ? item.weight : 0), 0);
  return { milestones, progress: Math.round(done / total * 100), milestoneScope: item.milestoneScope };
}

function productFields(item, name) {
  if (!item.title?.trim() || !item.description?.trim() || !registry.categories.includes(item.category)) {
    throw new Error(`Missing editorial fields for ${name}`);
  }
  if (item.status && !statuses.has(item.status)) throw new Error(`Invalid status for ${name}`);
  return {
    title: item.title, description: item.description, category: item.category, status: item.status || null,
    featured: item.featured === true, featureLabel: item.featureLabel || null,
    previewUrl: publicUrl(item.previewUrl), previewLabel: item.previewLabel || null,
    secondaryLinks: (item.secondaryLinks || []).map(({ label, url }) => ({ label, url: publicUrl(url) })),
    aliases: item.aliases || [], media: projectMedia(item.media), lastMeaningfulUpdate: item.lastMeaningfulUpdate || null,
    ...milestoneFields(item, name)
  };
}

function approvedVideos(items = []) {
  const excludedProjects = new Set(['spades-online', 'spades-online-showcase']);
  return items.filter(item => item.approval === 'public-release-approved' && !item.hold &&
    item.projectId && !excludedProjects.has(item.projectId)).map(item => {
    if (!item.title?.trim() || !item.description?.trim() || !item.url || (!item.captionsUrl && !item.transcript?.trim())) {
      throw new Error('Approved videos need a public URL and an accessible captions file or transcript');
    }
    const { title, description, transcript } = item;
    return { title, description, transcript, url: publicUrl(item.url), poster: publicUrl(item.poster), captionsUrl: publicUrl(item.captionsUrl) };
  });
}

async function fetchRepositories() {
  if (fixture !== -1) return JSON.parse(await readFile(process.argv[fixture + 1], 'utf8'));
  const token = process.env.GITHUB_TOKEN;
  const apiBase = process.env.GITHUB_API_URL || 'https://api.github.com';
  const endpoint = `users/${owner}/repos?type=public&per_page=100`;
  if (!token) {
    const result = spawnSync('gh', ['api', '--paginate', endpoint, '--slurp'], { encoding: 'utf8', maxBuffer: 20_000_000 });
    if (result.status !== 0) throw new Error(result.stderr || 'GitHub CLI failed');
    return JSON.parse(result.stdout).flat();
  }
  const repos = [];
  for (let page = 1; ; page++) {
    const response = await fetch(`${apiBase}/${endpoint}&page=${page}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(20_000)
    });
    if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('Unexpected GitHub API response');
    repos.push(...batch);
    if (batch.length < 100) return repos;
  }
}

const repos = await fetchRepositories();
const publicRepos = repos.filter(repo =>
  repo.owner?.login?.toLowerCase() === owner.toLowerCase() && repo.private === false && repo.visibility !== 'private'
);
if (!publicRepos.length) throw new Error('The public repository inventory was empty. The saved catalog was preserved.');

const groups = new Map();
let excludedRepositoryCount = 0;
let groupedRepositoryCount = 0;
for (const repo of publicRepos) {
  const primary = registry.groups[repo.name] || repo.name;
  const override = registry.projects[primary];
  if (repo.fork || registry.excludedRepositories[repo.name] || override?.visibility === 'hidden' ||
      (!override && !repo.topics?.includes(discoveryTopic))) {
    excludedRepositoryCount++;
    continue;
  }
  if (primary !== repo.name) groupedRepositoryCount++;
  if (!groups.has(primary)) groups.set(primary, []);
  groups.get(primary).push(repo);
}

const products = [];
for (const [name, members] of groups) {
  const repo = members.find(item => item.name === name);
  if (!repo) continue;
  const override = registry.projects[name];
  if (!override && !repo.description?.trim()) continue;
  const editable = override || {
    title: repo.name.replace(/[_-]+/g, ' '), description: repo.description,
    category: 'Research and experimental technology'
  };
  products.push({
    id: slug(name), ...productFields(editable, name),
    status: editable.status || (repo.archived ? 'Archived' : null),
    sourceUrl: `https://github.com/${owner}/${encodeURIComponent(repo.name)}`,
    repositories: members.map(member => member.name).sort(),
    stack: editable.stack || (repo.language ? [repo.language] : [])
  });
}
for (const item of registry.curatedProducts.filter(item => item.visibility !== 'hidden')) {
  products.push({ id: item.id, ...productFields(item, item.id), sourceUrl: null, repositories: [], stack: item.stack || [] });
}

const handled = new Set();
for (const { id, aliases } of products) {
  for (const value of [id, ...aliases]) {
    if (value !== slug(value) || handled.has(value)) throw new Error(`Invalid or duplicate catalog route: ${value}`);
    handled.add(value);
  }
}

products.sort((a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title, 'en'));
const catalog = {
  schemaVersion: 1, generatedAt: new Date().toISOString(), discoveredRepositories: publicRepos.length,
  excludedRepositoryCount, groupedRepositoryCount, products, videos: approvedVideos(registry.videos)
};
const previous = await readFile(output, 'utf8').then(JSON.parse).catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
const comparable = value => JSON.stringify({ ...value, generatedAt: null });
if (comparable(previous) === comparable(catalog)) {
  console.log(`No catalog changes; ${publicRepos.length} discovered.`);
} else {
  const temporary = `${fileURLToPath(output)}.${process.pid}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(catalog, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, output);
  } finally {
    await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
  console.log(`Discovered ${publicRepos.length}; ${products.length} products; ${excludedRepositoryCount} excluded; ${groupedRepositoryCount} grouped.`);
}
