import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(import.meta.dirname, '..');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.jpg':'image/jpeg', '.png':'image/png', '.svg':'image/svg+xml' };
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
  const expectedCount=JSON.parse(await readFile(join(root,'catalog','catalog.json'),'utf8')).products.length;
  for (const width of [390,768,1440]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===390});
    await send('Page.navigate',{url:site}); await ready();
    const metrics=await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth,cards:document.querySelectorAll("#directory .studio-card").length,sections:["games","ai","mobile","assets"].every(id=>document.querySelector(`#${id} .studio-card`))})');
    assert.equal(metrics.width,width); assert.ok(metrics.scroll<=metrics.width+1,`Horizontal overflow at ${width}: ${metrics.scroll}`); assert.equal(metrics.cards,expectedCount); assert.ok(metrics.sections,'Discipline sections');
  }
  for (let n=0;n<30 && await evaluate('document.querySelector("#video-showcase").hidden');n++) await delay(100);
  assert.equal(await evaluate('document.querySelector("#video-showcase").hidden'), false);
  assert.equal(await evaluate(`(() => {
    const showcase = document.querySelector('#video-showcase');
    showcase.querySelector('[data-rotation]').click();
    const initial = showcase.querySelector('[data-open]').href;
    showcase.querySelector('[data-next]').click();
    const next = showcase.querySelector('[data-open]').href;
    showcase.querySelector('[data-prev]').click();
    return initial !== next && showcase.querySelector('[data-open]').href === initial &&
      !showcase.querySelector('iframe');
  })()`), true, 'Showcase navigation and visitor-gated playback');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['https://www.tiktok.com/player/*'] });
  assert.equal(await evaluate(`(() => {
    document.querySelector('[data-play]').click();
    const player = document.querySelector('#video-showcase iframe');
    const src = new URL(player.src);
    return src.origin === 'https://www.tiktok.com' && src.pathname.startsWith('/player/v1/') &&
      src.searchParams.get('autoplay') === '1' && src.searchParams.get('force_muted') === '1';
  })()`), true, 'Visitor playback uses muted TikTok embed');
  const filtered=await evaluate('document.querySelector(".studio-filters input").value="Spades Online";document.querySelector(".studio-filters input").dispatchEvent(new Event("input"));document.querySelectorAll("#directory .studio-card").length');
  assert.equal(filtered,1,'Search filter');
  const category=await evaluate('document.querySelector(".studio-filters select").value="Games and interactive entertainment";document.querySelector(".studio-filters input").value="";document.querySelector(".studio-filters select").dispatchEvent(new Event("input"));[...document.querySelectorAll("#directory .studio-category")].every(n=>n.textContent==="Games and interactive entertainment")');
  assert.ok(category,'Category filter');
  const status=await evaluate('document.querySelectorAll(".studio-filters select")[0].value="";document.querySelectorAll(".studio-filters select")[1].value="unverified";document.querySelectorAll(".studio-filters select")[1].dispatchEvent(new Event("input"));[...document.querySelectorAll("#directory .studio-status")].every(n=>n.textContent==="Status pending verification")');
  assert.ok(status,'Status filter');
  assert.equal(await evaluate('document.querySelector(".theme-button").click();document.documentElement.dataset.theme'),'light','Theme toggle');
  await send('Page.navigate',{url:`${site}/?project=spades-online-showcase`});
  for(let n=0;n<60 && !(await evaluate('document.querySelector("main.studio-detail")?.textContent.includes("Spades Online")'));n++)await delay(150);
  assert.ok(await evaluate('document.querySelector("main.studio-detail")?.textContent.includes("Spades Online")'),'Detail navigation');
  console.log('Browser smoke passed: 390, 768 and 1440 px; directory, search, category and details.');
} finally {
  socket?.close(); browser.kill(); server.close(); await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
