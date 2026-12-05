import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const registry = JSON.parse(await readFile(new URL('catalog/registry.json', root)));
const catalog = JSON.parse(await readFile(new URL('catalog/catalog.json', root)));
const statuses = new Set(['Released','Beta','In Development','Planning','On Hold','Archived']);

test('published catalog has unique safe products and no excluded repository', () => {
  assert.equal(new Set(catalog.products.map(p => p.id)).size, catalog.products.length);
  assert.ok(catalog.products.length > 0);
  for (const product of catalog.products) {
    assert.ok(registry.categories.includes(product.category), product.title);
    assert.ok(!product.status || statuses.has(product.status), product.title);
    assert.ok(product.progress === null || (product.progress >= 0 && product.progress <= 100));
    for (const name of product.repositories) assert.ok(!registry.excludedRepositories[name], name);
    for (const media of product.media) assert.ok(media.src.startsWith('assets/') || media.src.startsWith('https://'));
    for (const url of [product.sourceUrl,product.previewUrl,product.videoUrl].filter(Boolean)) assert.ok(url.startsWith('https://'));
  }
});

test('sync enforces public visibility, grouping and weighted progress', async () => {
  const dir = await mkdtemp(join(tmpdir(),'studio-catalog-'));
  try {
    const config = { ...registry, curatedProducts: [], excludedRepositories: { Secret: 'Personal' }, groups: { Preview: 'Main' }, projects: { Main: { status: 'Beta', milestones: [{title:'Core',weight:3,verifiedComplete:true},{title:'Launch',weight:1,verifiedComplete:false}] }, Hidden: {visibility:'hidden'} } };
    const repo = name => ({ name, owner:{login:'DaCameraGirl'}, private:false, fork:false, html_url:`https://github.com/DaCameraGirl/${name}`, description:'Test software', homepage:null, archived:false });
    const fixture = [repo('Main'),repo('Preview'),repo('Secret'),repo('Hidden'),{...repo('Private'),private:true},{...repo('Fork'),fork:true}];
    const registryPath=join(dir,'registry.json'), fixturePath=join(dir,'fixture.json'), outputPath=join(dir,'catalog.json');
    await writeFile(registryPath,JSON.stringify(config)); await writeFile(fixturePath,JSON.stringify(fixture));
    const run=spawnSync(process.execPath,['scripts/sync-catalog.mjs','--fixture',fixturePath],{cwd:new URL('.',root),env:{...process.env,CATALOG_REGISTRY:registryPath,CATALOG_OUTPUT:outputPath},encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);
    const result=JSON.parse(await readFile(outputPath));
    assert.equal(result.discoveredRepositories,5); assert.equal(result.products.length,1); assert.equal(result.products[0].progress,75);
    assert.deepEqual(result.products[0].repositories,['Main','Preview']); assert.equal(result.excludedRepositoryCount,3); assert.equal(result.groupedRepositoryCount,1);
    const rerun=spawnSync(process.execPath,['scripts/sync-catalog.mjs','--fixture',fixturePath],{cwd:new URL('.',root),env:{...process.env,CATALOG_REGISTRY:registryPath,CATALOG_OUTPUT:outputPath},encoding:'utf8'});
    assert.match(rerun.stdout,/No catalog changes/);
  } finally { await rm(dir,{recursive:true,force:true}); }
});
