import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const readJson = async name => JSON.parse(await readFile(new URL(name, root)));
const registry = await readJson('catalog/registry.json');
const catalog = await readJson('catalog/catalog.json');
const statuses = new Set(['Released', 'Beta', 'In Development', 'Planning', 'On Hold', 'Archived']);

test('catalog publishes reviewed copy and only public links and local media', async () => {
  const routes = catalog.products.flatMap(product => [product.id, ...product.aliases]);
  assert.equal(new Set(routes).size, routes.length);
  const featured = ['primal-kingdom', 'cheetahlab', 'signal-harbor', 'retroarcade', 'sharktoothfinder'];
  for (const id of featured) assert.ok(catalog.products.some(p => p.id === id && p.featured), id);
  assert.ok(routes.includes('mariselas-market'));
  assert.ok(routes.includes('music-mash-lab'));
  assert.ok(!routes.includes('spades-online-showcase'));
  for (const product of catalog.products) {
    assert.ok(registry.categories.includes(product.category), product.title);
    assert.ok(product.description && !/editorial|being prepared|coming soon/i.test(product.description));
    assert.ok(!product.status || statuses.has(product.status), product.title);
    assert.ok(product.progress === null || (product.milestoneScope && product.progress >= 0 && product.progress <= 100));
    for (const name of product.repositories) assert.ok(!registry.excludedRepositories[name], name);
    for (const image of product.media) {
      assert.ok(image.src.startsWith('assets/') && image.alt && image.width > 0 && image.height > 0);
      await access(new URL(image.src, root));
    }
    for (const value of [product.sourceUrl, product.previewUrl, ...product.secondaryLinks.map(link => link.url)].filter(Boolean)) {
      assert.equal(new URL(value).protocol, 'https:');
    }
  }
  assert.equal(catalog.products.find(p => p.id === 'sharktoothfinder').progress, 80);
  assert.equal(catalog.products.find(p => p.id === 'retroarcade').milestoneScope, '30-cabinet entry and exit smoke checks');
});

test('sync enforces visibility, opt-in discovery, grouping and scoped milestone progress', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-catalog-'));
  try {
    const config = {
      ...registry,
      curatedProducts: [],
      excludedRepositories: { Secret: 'Personal' },
      groups: { Preview: 'Main' },
      projects: {
        Main: {
          title: 'Main', description: 'Curated copy', category: registry.categories[0], status: 'Beta',
          milestoneScope: 'Release plan',
          milestones: [{ title: 'Core', weight: 3, verifiedComplete: true }, { title: 'Launch', weight: 1, verifiedComplete: false }]
        },
        Hidden: { visibility: 'hidden' }
      },
      videos: [
        { title: 'Unapproved', approval: 'review', url: 'https://example.com/review.mp4' },
        { title: 'Hold', approval: 'public-release-approved', hold: true, url: 'https://example.com/hold.mp4' },
        { title: 'Spades', projectId: 'spades-online', approval: 'public-release-approved', url: 'https://example.com/spades.mp4' },
        { title: 'Approved', description: 'Walkthrough', projectId: 'main', approval: 'public-release-approved',
          url: 'https://example.com/approved.mp4', transcript: 'A walkthrough of the browser app.' }
      ]
    };
    const repo = name => ({ name, owner: { login: 'DaCameraGirl' }, private: false, fork: false, description: 'Test software' });
    const fixture = [repo('Main'), repo('Preview'), repo('Secret'), repo('Hidden'), repo('Unlisted'),
      { ...repo('Opt-In'), topics: ['studio-catalog'] },
      { ...repo('Private'), private: true, topics: ['studio-catalog'] },
      { ...repo('Fork'), fork: true },
      { ...repo('Foreign'), owner: { login: 'someone-else' } }
    ];
    const registryPath = join(dir, 'registry.json');
    const fixturePath = join(dir, 'fixture.json');
    const outputPath = join(dir, 'catalog.json');
    await writeFile(registryPath, JSON.stringify(config));
    await writeFile(fixturePath, JSON.stringify(fixture));
    const run = () => spawnSync(process.execPath, ['scripts/sync-catalog.mjs', '--fixture', fixturePath], {
      cwd: root, env: { ...process.env, CATALOG_REGISTRY: registryPath, CATALOG_OUTPUT: outputPath }, encoding: 'utf8'
    });

    const first = run();
    assert.equal(first.status, 0, first.stderr);
    const saved = await readFile(outputPath, 'utf8');
    const result = JSON.parse(saved);
    assert.equal(result.products.length, 2);
    assert.equal(result.discoveredRepositories, 7);
    assert.equal(result.excludedRepositoryCount, 4);
    assert.equal(result.groupedRepositoryCount, 1);
    assert.equal(result.products.find(p => p.id === 'main').progress, 75);
    assert.deepEqual(result.products.find(p => p.id === 'main').repositories, ['Main', 'Preview']);
    assert.equal(result.products.find(p => p.id === 'opt-in').progress, null);
    assert.deepEqual(result.videos.map(video => video.title), ['Approved']);
    assert.match(run().stdout, /No catalog changes/);

    config.projects.Main.previewUrl = 'https://user:password@example.com/';
    await writeFile(registryPath, JSON.stringify(config));
    assert.notEqual(run().status, 0);
    assert.equal(await readFile(outputPath, 'utf8'), saved);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
