const $ = selector => document.querySelector(selector);
const el = (tag, cls = '', value) => { const node = document.createElement(tag); node.className = cls; if (value !== undefined) node.textContent = value; return node; };
const categories = ['Artificial intelligence and agentic engineering','Developer tools and DevOps','Games and interactive entertainment','Mobile applications','Cybersecurity','Business and productivity','Educational applications','Data analytics','3D modeling and cinematic production','Media and creative applications','Research and experimental technology'];
let catalog;
const detailHref = product => `?project=${encodeURIComponent(product.id)}`;
function link(label, href, cls = '') {
  const node = el('a', cls, label); node.href = href;
  if (href.startsWith('https://')) { node.target = '_blank'; node.rel = 'noopener noreferrer'; }
  return node;
}
function media(product) {
  const frame = el('div', 'studio-media'); const shot = product.media?.find(item => item.type === 'image');
  if (shot) { const image = el('img'); image.src = shot.src; image.alt = shot.alt; image.loading = 'lazy'; frame.append(image); }
  else { frame.classList.add('studio-illustrated'); frame.append(el('strong', '', product.title.split(/\s+/).slice(0,2).map(word => word[0]).join('')), el('small', '', 'PROJECT IDENTITY · NO SCREENSHOT')); }
  return frame;
}
function progress(product) {
  const value = product.progress ?? product.ownerEstimatePercent;
  if (value == null) return el('p', 'progress-unknown', 'Progress Not Yet Measured');
  const estimated = product.progress == null;
  const wrapper = el('div', 'studio-progress'); const title = el('p', '', `${estimated ? 'Owner estimate' : 'Verified milestone completion'} · ${value}%`);
  const track = el('div', 'progress-track'); track.setAttribute('role', 'progressbar'); track.setAttribute('aria-label', estimated ? 'Owner estimate' : 'Verified milestone completion'); track.setAttribute('aria-valuenow', value); track.setAttribute('aria-valuemin', 0); track.setAttribute('aria-valuemax', 100);
  const fill = el('span'); fill.style.width = `${value}%`; track.append(fill); wrapper.append(title, track); return wrapper;
}
function card(product) {
  const card = el('article', 'studio-card'); const visual = link('', detailHref(product), 'studio-visual'); visual.setAttribute('aria-label', `View ${product.title} details`); visual.append(media(product));
  const body = el('div', 'studio-card-body'); body.append(el('small', 'studio-category', product.category));
  const heading = el('h3'); heading.append(link(product.title, detailHref(product))); body.append(heading, el('p', '', product.description), el('span', 'studio-status', product.status || 'Status pending verification'), progress(product));
  const actions = el('div', 'studio-actions'); actions.append(link('Project details', detailHref(product), 'studio-primary'));
  if (product.previewUrl) actions.append(link(product.category === 'Games and interactive entertainment' ? 'Play Now ↗' : 'Launch Application ↗', product.previewUrl));
  else if (product.videoUrl) actions.append(link('Watch Demo ↗', product.videoUrl));
  else actions.append(el('span', 'coming-soon', 'Coming Soon'));
  body.append(actions); card.append(visual, body); return card;
}
function section(kicker, title, id) { const section = el('section', 'studio-section wrap'); section.id = id; section.append(el('p', 'eyebrow', kicker), el('h2', '', title)); return section; }
function detail(product) {
  const main = $('main'); main.replaceChildren(); main.className = 'wrap studio-detail';
  main.append(link('← Back to directory', './#directory', 'studio-back'), el('p', 'eyebrow', product.category.toUpperCase()), el('h1', '', product.title), el('p', 'studio-status', product.status || 'Development status pending verification'), el('p', 'studio-lede', product.description), media(product));
  const actions = el('div', 'studio-actions');
  if (product.previewUrl) actions.append(link(product.category === 'Games and interactive entertainment' ? 'Play Now ↗' : 'Launch Application ↗', product.previewUrl, 'studio-primary'));
  if (product.videoUrl) actions.append(link('Watch Demo ↗', product.videoUrl));
  if (product.sourceUrl) actions.append(link('GitHub source ↗', product.sourceUrl));
  if (!product.previewUrl && !product.videoUrl) actions.append(el('span', 'coming-soon', 'Coming Soon'));
  main.append(actions, progress(product));
  const columns = el('div', 'studio-columns');
  for (const [heading, content] of [['Technology stack', product.stack?.length ? product.stack.join(' · ') : 'Public stack details pending verification.'], ['Last meaningful update', product.lastMeaningfulUpdate || 'Not yet recorded.']]) { const block = el('section'); block.append(el('h2', '', heading), el('p', '', content)); columns.append(block); }
  const timeline = el('section'); timeline.append(el('h2', '', 'Development timeline'));
  if (product.milestones?.length) { const list = el('ol'); product.milestones.forEach(m => list.append(el('li', '', `${m.verifiedComplete ? 'Completed' : 'Upcoming'}: ${m.title} (${m.weight} weight)`))); timeline.append(list); }
  else timeline.append(el('p', '', 'Milestones have not yet been verified.'));
  columns.append(timeline); main.append(columns); document.title = `${product.title} — DaCameraGirl Software Studios`;
}
function home() {
  const main = $('main'); const showcase = $('#video-showcase'); main.className = ''; main.replaceChildren();
  const hero = el('section', 'hero wrap studio-hero');
  const copy = el('div', 'hero-copy'); copy.append(el('p', 'eyebrow', '✦ SOFTWARE, PLAY AND POSSIBILITY'));
  const heading = el('h1'); heading.append(document.createTextNode('Made to '), el('em', '', 'explore.'), el('br'), document.createTextNode('Built to work.'));
  copy.append(heading, el('p', 'hero-intro', 'Games you can play, tools you can use, and ambitious software in progress. Explore the work from DaCameraGirl Software Studios.'), link('Explore the catalog ↓', '#directory', 'hero-button'));
  const portrait = el('div', 'hero-art hero-portrait'); const image = el('img'); image.src = 'assets/claude-cheetah-angela.png'; image.alt = 'Angela with creative AI companions, project notes, and a shared mission'; portrait.append(image); hero.append(copy, portrait); main.append(hero);
  const featured = section('FEATURED WORK', 'Start here.', 'featured');
  const controls = el('div', 'studio-carousel-controls'); const prev = el('button', '', '←'); const next = el('button', '', '→'); prev.setAttribute('aria-label', 'Scroll featured projects left'); next.setAttribute('aria-label', 'Scroll featured projects right'); controls.append(prev, next);
  const rail = el('div', 'studio-featured'); rail.append(...catalog.products.filter(p => p.featured).map(card)); prev.onclick = () => rail.scrollBy({left:-360,behavior:'smooth'}); next.onclick = () => rail.scrollBy({left:360,behavior:'smooth'}); featured.append(controls, rail); main.append(featured);
  const directory = section('THE FULL DIRECTORY', 'Find your next favorite.', 'directory');
  const summary = el('p', 'studio-summary'); const filters = el('div', 'studio-filters');
  const search = el('input'); search.type = 'search'; search.placeholder = 'Name, technology or description'; search.setAttribute('aria-label', 'Search projects');
  const category = el('select'); category.setAttribute('aria-label', 'Filter by category'); category.append(new Option('All categories','')); categories.forEach(value => category.append(new Option(value,value)));
  const status = el('select'); status.setAttribute('aria-label', 'Filter by status'); status.append(new Option('All statuses','')); ['Released','Beta','In Development','Planning','On Hold','Archived'].forEach(value => status.append(new Option(value,value))); status.append(new Option('Not verified','unverified'));
  filters.append(search, category, status); const grid = el('div', 'studio-grid'); const empty = el('p', '', 'No projects match those filters.');
  const render = () => { const query = search.value.trim().toLowerCase(); const found = catalog.products.filter(p => (!query || [p.title,p.description,...(p.stack||[])].join(' ').toLowerCase().includes(query)) && (!category.value || p.category === category.value) && (!status.value || (status.value === 'unverified' ? !p.status : p.status === status.value))); grid.replaceChildren(...found.map(card)); summary.textContent = `${found.length} of ${catalog.products.length} products · ${catalog.discoveredRepositories} public repositories discovered`; empty.hidden = found.length > 0; };
  [search,category,status].forEach(input => input.addEventListener('input',render)); render(); directory.append(summary, filters, grid, empty); main.append(directory);
  const disciplines = section('EXPLORE BY DISCIPLINE', 'More than one kind of build.', 'explore'); const tiles = el('div', 'studio-tiles');
  for (const [name,value,caption] of [['Interactive gaming',categories[2],'Playable worlds and game experiments'],['AI engineering',categories[0],'Applied intelligence and agent systems'],['Mobile applications',categories[3],'Products built for life on the move'],['3D and cinematic work',categories[8],'Assets, tools and visual production']]) { const tile = link('', '#directory'); tile.append(el('strong','',name),el('span','',`${caption} ↗`)); tile.onclick = () => {category.value=value;render();}; tiles.append(tile); } disciplines.append(tiles); main.append(disciplines);
  for (const [kicker,title,id,selected] of [['PLAY THE WORK','Interactive gaming','games',categories[2]],['BUILD WITH INTELLIGENCE','AI engineering','ai',categories[0]],['ON THE MOVE','Mobile applications','mobile',categories[3]],['ASSETS AND WORLDS','3D and cinematic production','assets',categories[8]]]) {
    const area=section(kicker,title,id); const items=catalog.products.filter(p=>p.category===selected).sort((a,b)=>Number(!!b.previewUrl)-Number(!!a.previewUrl)||Number(b.featured)-Number(a.featured)).slice(0,4);
    const rows=el('div','studio-grid'); rows.append(...items.map(card)); area.append(rows); main.append(area);
  }
  const engineering = section('ENGINEERING PORTFOLIO', 'From prototype to public product.', 'engineering'); engineering.append(el('p','studio-lede','The studio works across browser applications, games, AI systems, development tools, data products and visual production. Progress is shown only when milestones have been verified.'));
  const updates = catalog.products.filter(p=>p.lastMeaningfulUpdate); const news = el('div','studio-news'); news.append(el('h3','','What’s New')); if (updates.length) updates.slice(0,5).forEach(p=>{const line=el('p');line.append(link(p.title,detailHref(p)),document.createTextNode(` — ${p.lastMeaningfulUpdate}`));news.append(line);}); else news.append(el('p','','Verified development updates will appear here as project owners add them to the registry.')); engineering.append(news); main.append(engineering);
  const gallery = section('ON SCREEN', 'Watch the work.', 'video-gallery'); const videos = catalog.products.filter(p=>p.videoUrl); const videoGrid = el('div','studio-grid'); videoGrid.append(...(videos.length ? videos.map(card) : [el('p','','Approved demonstration videos will appear here when available.')])); gallery.append(videoGrid); main.append(gallery);
  if (showcase) main.append(showcase);
  const contact = section('LET’S BUILD','Have a project in mind?','contact'); contact.classList.add('studio-contact'); contact.append(el('p','','Explore the studio’s public profile for current contact options and collaboration details.'),link('View contact options ↗','https://github.com/DaCameraGirl','hero-button')); main.append(contact);
  const watch = $('[data-watch-link]');
  $('header nav').replaceChildren(link('Projects','#directory'),link('Engineering','#engineering'),link('Contact','#contact'));
  if (watch) $('header nav').append(watch);
  const themeButton = el('button','theme-button','☀'); themeButton.type='button'; themeButton.setAttribute('aria-label','Switch theme'); $('header nav').append(themeButton);
  const applyTheme = value => {document.documentElement.dataset.theme=value;themeButton.textContent=value==='dark'?'☀':'☾';localStorage.setItem('studio-theme',value);}; applyTheme(localStorage.getItem('studio-theme')||'dark'); themeButton.onclick=()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
}
async function start() { try { const response = await fetch('catalog/catalog.json'); if (!response.ok) throw Error('Catalog unavailable'); catalog = await response.json(); const id = new URLSearchParams(location.search).get('project'); const product = catalog.products.find(p=>p.id===id); if (product) detail(product); else home(); } catch { const message=el('p','wrap','The catalog is temporarily unavailable. Please try again later.'); $('main').replaceChildren(message); } }
start();
