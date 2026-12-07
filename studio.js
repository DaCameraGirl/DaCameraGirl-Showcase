const FEATURED = ['primal-kingdom', 'retroarcade', 'cheetahlab', 'signal-harbor', 'sharktoothfinder'];
const PAGE_SIZE = 18;
const TIKTOK = 'https://www.tiktok.com/@reporoulettestudio';

const $ = (selector, root = document) => root.querySelector(selector);
const el = (tag, className = '', text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function link(label, href, className) {
  const node = el('a', className, label);
  node.href = href;
  return node;
}

function detailHref(product) {
  return `?project=${encodeURIComponent(product.id)}`;
}

function section(title, id, kicker) {
  const node = el('section', 'studio-section wrap');
  node.id = id;
  node.setAttribute('aria-labelledby', `${id}-title`);
  const heading = el('h2', '', title);
  heading.id = `${id}-title`;
  if (kicker) node.append(el('p', 'eyebrow', kicker));
  node.append(heading);
  return node;
}

function media(shot, caption = false) {
  const figure = el('figure', 'studio-media');
  const image = el('img');
  image.src = shot.src;
  image.alt = shot.alt;
  image.loading = 'lazy';
  image.decoding = 'async';
  if (shot.width && shot.height) {
    image.width = shot.width;
    image.height = shot.height;
    if (shot.height > shot.width) figure.classList.add('portrait');
  }
  figure.append(image);
  if (caption && shot.caption) figure.append(el('figcaption', '', shot.caption));
  return figure;
}

function progress(product) {
  if (product.progress == null) return el('p', 'progress-unknown', 'Milestone progress has yet to be measured.');
  const wrapper = el('div', 'studio-progress');
  const label = el('p', '', `${product.progress}% · ${product.milestoneScope}`);
  const meter = el('progress');
  meter.max = 100;
  meter.value = product.progress;
  meter.setAttribute('aria-label', `Documented milestone completion for ${product.title}`);
  wrapper.append(label, meter);
  return wrapper;
}

function actions(product, isDetail = false) {
  const group = el('div', 'studio-actions');
  if (product.previewUrl) {
    const launch = link(`${product.previewLabel || 'Open project'} ↗`, product.previewUrl, 'studio-primary');
    launch.setAttribute('aria-label', `${product.previewLabel || 'Open project'} — ${product.title}`);
    group.append(launch);
  }
  if (isDetail) for (const item of product.secondaryLinks) group.append(link(item.label + ' ↗', item.url));
  if (isDetail && product.sourceUrl) group.append(link('View on GitHub ↗', product.sourceUrl));
  if (!isDetail) {
    const details = link('Project details', detailHref(product), product.previewUrl ? '' : 'studio-primary');
    details.setAttribute('aria-label', `Project details — ${product.title}`);
    group.append(details);
  }
  return group;
}

function card(product) {
  const card = el('article', 'studio-card');
  if (product.media.length) card.append(media(product.media[0]));
  const body = el('div', 'studio-card-body');
  const heading = el('h3', '', product.title);
  body.append(el('p', 'studio-category', product.category), heading, el('p', 'description', product.description));
  if (product.status) body.append(el('p', 'studio-status', product.status));
  if (product.progress != null) body.append(progress(product));
  body.append(actions(product));
  card.append(body);
  return card;
}

function featuredSection(products) {
  const featured = section('Featured work', 'featured');
  const grid = el('div', 'featured-grid');
  for (const [index, id] of FEATURED.entries()) {
    const product = products.find(item => item.id === id || item.aliases.includes(id));
    if (!product) continue;
    const feature = el('article', `feature feature-${id}${index === 0 ? ' feature-lead' : ''}`);
    if (product.media.length) feature.append(media(product.media[0], true));
    const body = el('div', 'feature-copy');
    body.append(el('p', 'studio-category', product.featureLabel || product.category), el('h3', '', product.title), el('p', 'description', product.description));
    if (product.progress != null) body.append(progress(product));
    body.append(actions(product));
    feature.append(body);
    grid.append(feature);
  }
  featured.append(grid);
  return featured;
}

function directorySection(products) {
  const directory = section('Product catalog', 'directory');
  const filters = el('div', 'studio-filters');
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Name, technology or keyword';
  const category = el('select');
  category.append(new Option('All categories', ''));
  for (const value of [...new Set(products.map(product => product.category))].sort()) {
    category.append(new Option(value, value));
  }
  const status = el('select');
  status.append(new Option('All statuses', ''));
  for (const value of [...new Set(products.map(product => product.status).filter(Boolean))].sort()) {
    status.append(new Option(value, value));
  }
  for (const [name, input] of [['Search projects', search], ['Category', category], ['Status', status]]) {
    const label = el('label', '', name);
    label.append(input);
    filters.append(label);
  }

  const summary = el('p', 'studio-summary');
  summary.setAttribute('role', 'status');
  const grid = el('div', 'studio-grid');
  const more = el('button', 'show-more', 'Show more projects');
  more.type = 'button';
  let matches = [];
  let rendered = 0;

  function showMore(moveFocus = false) {
    const cards = matches.slice(rendered, rendered + PAGE_SIZE).map(card);
    grid.append(...cards);
    rendered += cards.length;
    summary.textContent = matches.length ? `Showing ${rendered} of ${matches.length} projects` : 'No projects match your filters.';
    more.hidden = rendered === matches.length;
    if (moveFocus) cards[0]?.querySelector('a')?.focus();
  }

  function filter() {
    const query = search.value.trim().toLowerCase();
    matches = products.filter(product =>
      (!query || [product.title, product.description, ...product.stack].join(' ').toLowerCase().includes(query)) &&
      (!category.value || category.value === product.category) &&
      (!status.value || status.value === product.status)
    );
    rendered = 0;
    grid.replaceChildren();
    showMore();
  }

  search.addEventListener('input', filter);
  category.addEventListener('change', filter);
  status.addEventListener('change', filter);
  more.addEventListener('click', () => showMore(true));
  filter();
  directory.append(filters, summary, grid, more);
  return directory;
}

function watchSection(videos) {
  const watch = section('Watch the work', 'video-gallery');
  watch.append(el('p', 'studio-lede', 'RepoRoulette Studio takes you inside the games and tools through short product walkthroughs.'));
  if (!videos.length) {
    const outbound = el('div', 'studio-actions');
    outbound.append(link('Visit RepoRoulette Studio on TikTok ↗', TIKTOK));
    watch.append(outbound);
    return watch;
  }
  const grid = el('div', 'studio-grid');
  for (const video of videos) {
    const card = el('article', 'studio-card video-card');
    const body = el('div', 'studio-card-body');
    body.append(el('h3', '', video.title), el('p', 'description', video.description));
    const player = el('video');
    player.controls = true;
    player.preload = 'none';
    player.playsInline = true;
    if (video.captionsUrl) player.crossOrigin = 'anonymous';
    player.src = video.url;
    player.setAttribute('aria-label', video.title);
    if (video.poster) player.poster = video.poster;
    if (video.captionsUrl) {
      const track = el('track');
      track.kind = 'captions';
      track.label = 'English';
      track.srclang = 'en';
      track.src = video.captionsUrl;
      player.append(track);
    }
    if (video.transcript) {
      const transcript = el('details');
      transcript.append(el('summary', '', 'Transcript'), el('p', '', video.transcript));
      body.append(transcript);
    }
    body.append(link('Open video ↗', video.url));
    card.append(player, body);
    grid.append(card);
  }
  watch.append(grid);
  return watch;
}

function detail(product) {
  const main = $('#main');
  main.className = 'wrap studio-detail';
  main.replaceChildren(link('← Back to catalog', './#directory', 'studio-back'),
    el('p', 'studio-category', product.category), el('h1', '', product.title),
    el('p', 'studio-lede', product.description));
  if (product.status) main.append(el('p', 'studio-status', product.status));
  const links = actions(product, true);
  if (links.children.length) main.append(links);
  for (const shot of product.media) main.append(media(shot, true));
  if (product.lastMeaningfulUpdate) main.append(el('p', 'studio-lede', product.lastMeaningfulUpdate));

  const timeline = el('section', 'timeline');
  timeline.append(el('h2', '', 'Development milestones'), progress(product));
  if (product.milestones.length) {
    const list = el('ul');
    for (const milestone of product.milestones) {
      const row = el('li', '', `${milestone.verifiedComplete ? 'Complete' : 'Pending'} · ${milestone.title}`);
      if (milestone.evidenceUrl) row.append(document.createTextNode(' '), link('Evidence ↗', milestone.evidenceUrl));
      list.append(row);
    }
    timeline.append(list);
  }
  main.append(timeline);
  if (product.stack.length) main.append(el('p', 'stack', `Built with ${product.stack.join(', ')}.`));
  document.title = `${product.title} — DaCameraGirl Software Studios`;
}

function setupTheme() {
  const button = $('.theme-button');
  function apply(value) {
    document.documentElement.dataset.theme = value;
    button.textContent = value === 'light' ? '☾' : '☀';
    button.setAttribute('aria-label', value === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
  }
  try { apply(localStorage.getItem('studio-theme') === 'light' ? 'light' : 'dark'); }
  catch { apply('dark'); }
  button.addEventListener('click', () => {
    const value = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    apply(value);
    try { localStorage.setItem('studio-theme', value); } catch { /* Storage can be disabled. */ }
  });
}

async function start() {
  setupTheme();
  const content = $('#studio-content');
  try {
    const response = await fetch('catalog/catalog.json');
    if (!response.ok) throw new Error('Catalog unavailable');
    const catalog = await response.json();
    const id = new URLSearchParams(location.search).get('project');
    const product = catalog.products.find(item => item.id === id || item.aliases.includes(id));
    if (product) {
      detail(product);
      return;
    }
    if (id) {
      const missing = section('Project unavailable', 'project-unavailable');
      missing.append(link('Browse the product catalog', './#directory'));
      $('#main').replaceChildren(missing);
      return;
    }
    content.replaceWith(featuredSection(catalog.products), directorySection(catalog.products), watchSection(catalog.videos || []));
    const target = location.hash.slice(1);
    if (target) document.getElementById(target === 'projects' ? 'directory' : target)?.scrollIntoView();
  } catch (error) {
    console.error(error);
    content.textContent = 'The catalog is temporarily unavailable. Please try refreshing the page.';
  }
}

start();
