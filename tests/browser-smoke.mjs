import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(import.meta.dirname, '..');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.jpg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml' };
const server = createServer(async (req,res) => {
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
  if (!file.startsWith(root + '/') && !file.startsWith(root + String.fromCharCode(92))) { res.writeHead(403).end(); return; }
  try { const body=await readFile(file); res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const site = process.env.SITE_URL || `http://127.0.0.1:${server.address().port}`;
const profile = await mkdtemp(join(tmpdir(),'studio-browser-'));
const browserBin = process.env.BROWSER_BIN || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : 'google-chrome');
const debugPort = 9223;
const browser = spawn(browserBin,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-allow-origins=*',`--remote-debugging-port=${debugPort}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
let browserError = '';
browser.stderr.on('data', chunk => { browserError += chunk.toString(); });
browser.on('error', error => { browserError += error.message; });
let socket;
try {
  let port;
  for (let n=0;n<60;n++) { try { const response=await fetch(`http://127.0.0.1:${debugPort}/json/version`); if (response.ok) { port=debugPort; break; } } catch {} await delay(250); }
  assert.ok(port,`Browser did not start: ${browserError.slice(0,1000)}`);
  const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target=targets.find(item=>item.type==='page'); assert.ok(target,'No browser page');
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let nextId=0; const pending=new Map();
  socket.addEventListener('message',event=>{const message=JSON.parse(event.data);if (!message.id) return;const task=pending.get(message.id);if (!task) return;pending.delete(message.id);message.error?task.reject(new Error(message.error.message)):task.resolve(message.result);});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++nextId;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.text);return result.result.value;};
  const ready=async()=>{for(let n=0;n<60;n++){if(await evaluate('document.readyState === "complete" && !!document.querySelector("#directory .studio-card")'))return;await delay(150);}throw Error('Catalog did not render');};
  await send('Page.enable'); await send('Runtime.enable');
  const { products, videos } = JSON.parse(await readFile(join(root, 'catalog', 'catalog.json'), 'utf8'));
  const axe = process.env.AXE_SCRIPT ? await readFile(process.env.AXE_SCRIPT, 'utf8') : null;
  async function checkAccessibility() {
    if (!axe) return;
    await evaluate(axe);
    const violations = await evaluate('axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}).then(audit => audit.violations.map(({id,nodes}) => ({id, targets:nodes.map(node=>node.target)})))');
    assert.deepEqual(violations, [], 'WCAG automated accessibility checks');
  }

  for (const width of [320, 390, 768, 1440]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
    await send('Page.navigate', { url: site });
    await ready();
    const metrics = await evaluate(`({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      cards: document.querySelectorAll('#directory .studio-card').length,
      featured: document.querySelectorAll('#featured .feature').length,
      nav: [...document.querySelectorAll('.site-header nav a')].every(link=>document.getElementById(new URL(link.href).hash.slice(1))),
      pictures: Array.from(document.images).every(img => img.alt && img.width && img.height),
      videos: document.querySelectorAll('#video-gallery video').length,
      social: Boolean(document.querySelector('footer [href="https://www.tiktok.com/@reporoulettestudio"]'))
    })`);
    assert.equal(metrics.width, width);
    assert.ok(metrics.scroll <= width + 1, `Horizontal overflow at ${width}: ${metrics.scroll}`);
    assert.equal(metrics.cards, Math.min(18, products.length));
    assert.equal(metrics.featured, 5);
    assert.equal(metrics.videos, videos.length);
    assert.ok(metrics.nav && metrics.pictures && metrics.social, 'Navigation, image accessibility and official profile');
    if (width === 390 || width === 1440) await checkAccessibility();
  }

  const loadMetrics = await evaluate(`({
    pictures: performance.getEntriesByType('resource').filter(entry=>/\\.(webp|png|jpg)$/.test(entry.name)).length,
    bytes: performance.getEntriesByType('resource').filter(entry=>entry.name.startsWith(location.origin)).reduce((sum,entry)=>sum+entry.encodedBodySize,0)
  })`);
  assert.ok(loadMetrics.pictures < 18 && loadMetrics.bytes < 650_000, JSON.stringify(loadMetrics));
  const all = await evaluate(`(() => {
    const more = document.querySelector('.show-more');
    while (!more.hidden) more.click();
    return document.querySelectorAll('#directory .studio-card').length;
  })()`);
  assert.equal(all, products.length, 'All projects can be reached by pagination');
  const one = await evaluate(`(() => {
    const search = document.querySelector('.studio-filters input');
    search.value = 'Marisela';
    search.dispatchEvent(new Event('input'));
    return document.querySelectorAll('#directory .studio-card').length;
  })()`);
  assert.equal(one, 1, 'Search');
  assert.ok(await evaluate(`(() => {
    const search = document.querySelector('.studio-filters input');
    const [category, status] = document.querySelectorAll('.studio-filters select');
    search.value = '';
    category.value = 'Games and interactive entertainment';
    category.dispatchEvent(new Event('change'));
    const categories = Array.from(document.querySelectorAll('#directory .studio-category'));
    category.value = '';
    status.value = 'Beta';
    status.dispatchEvent(new Event('change'));
    const states = Array.from(document.querySelectorAll('#directory .studio-status'));
    return categories.length && categories.every(node => node.textContent === 'Games and interactive entertainment') &&
      states.length && states.every(node => node.textContent === 'Beta');
  })()`), 'Category and status filters');

  assert.equal(await evaluate('document.querySelector(".theme-button").click();document.documentElement.dataset.theme'), 'light', 'Theme switch');
  await checkAccessibility();
  await send('Page.navigate', { url: new URL('?project=music-mash-lab', site).href });
  for (let n = 0; n < 60 && !(await evaluate('document.querySelector(".studio-detail h1")')); n++) await delay(150);
  assert.equal(await evaluate('document.querySelector(".studio-detail h1")?.textContent'), 'Magic Music Maker', 'Legacy route');
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'light', 'Theme persists between project pages');
  await checkAccessibility();
  await send('Page.navigate', { url: new URL('?project=sharktoothfinder', site).href });
  for (let n = 0; n < 60 && !(await evaluate('document.querySelector(".studio-detail progress")')); n++) await delay(150);
  assert.equal(await evaluate('document.querySelector(".studio-detail progress")?.value'), 80, 'Project milestone bar');
  assert.ok(await evaluate('document.querySelector(".studio-detail .studio-primary")?.href.includes("/SharkToothFinder/")'), 'Public launch link');

  const broken = await evaluate(`Promise.all(${JSON.stringify(products.flatMap(product => product.media.map(image => image.src)))}.map(src =>
    new Promise(resolve => {const image = new Image();image.onload = () => resolve(null);image.onerror = () => resolve(src);image.src = src;})
  )).then(results => results.filter(Boolean))`);
  assert.deepEqual(broken, [], 'All screenshots load');
  console.log(`Browser smoke passed at 320, 390, 768 and 1440 px. Initial site payload checked at ${loadMetrics.bytes} bytes.`);
} finally {
  socket?.close(); browser.kill(); server.close(); await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
