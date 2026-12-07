const showcaseSection = document.querySelector('#video-showcase');
const tiktok = 'https://www.tiktok.com';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

if (showcaseSection) {
  const section = showcaseSection;
  const project = section.querySelector('[data-project]');
  const title = section.querySelector('[data-title]');
  const description = section.querySelector('[data-description]');
  const open = section.querySelector('[data-open]');
  const launch = section.querySelector('[data-launch]');
  const play = section.querySelector('[data-play]');
  const frame = section.querySelector('[data-player]');
  const rotation = section.querySelector('[data-rotation]');
  const sound = section.querySelector('[data-sound]');
  const position = section.querySelector('[data-position]');
  let entries = [];
  let index = 0;
  let autoplay = false;
  let muted = true;
  let rotating = !reduceMotion.matches;
  let player;
  const played = new Set();

  function render() {
    const video = entries[index];
    project.textContent = video.project;
    title.textContent = video.title;
    description.textContent = video.description;
    position.textContent = `${index + 1} of ${entries.length}`;
    open.href = `${tiktok}/@reporoulettestudio/video/${video.id}`;
    launch.hidden = !video.launch;
    launch.removeAttribute('href');
    if (video.launch) launch.href = video.launch;
    rotation.textContent = rotating ? 'Pause rotation' : 'Resume rotation';
    rotation.hidden = entries.length < 2;
    player?.remove();
    player = null;
    play.hidden = autoplay;
    sound.hidden = !autoplay;
    sound.textContent = muted ? 'Enable sound' : 'Mute sound';
    if (!autoplay) return;
    played.add(video.id);
    player = document.createElement('iframe');
    player.title = `${video.project} · ${video.title}`;
    player.allow = 'autoplay; fullscreen';
    player.allowFullscreen = true;
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.src = `${tiktok}/player/v1/${video.id}?autoplay=1&force_muted=${Number(muted)}&rel=0`;
    frame.append(player);
  }

  function move(step) {
    index = (index + step + entries.length) % entries.length;
    render();
  }

  section.querySelector('[data-prev]').addEventListener('click', () => move(-1));
  section.querySelector('[data-next]').addEventListener('click', () => move(1));
  play.addEventListener('click', () => {
    played.clear();
    autoplay = true;
    render();
  });
  sound.addEventListener('click', () => {
    muted = !muted;
    render();
  });
  rotation.addEventListener('click', () => {
    rotating = !rotating;
    rotation.textContent = rotating ? 'Pause rotation' : 'Resume rotation';
  });
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) {
      rotating = false;
      rotation.textContent = 'Resume rotation';
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) player?.contentWindow.postMessage({ type: 'pause', 'x-tiktok-player': true }, tiktok);
  });
  window.addEventListener('message', event => {
    if (event.origin !== tiktok || event.source !== player?.contentWindow || !event.data?.['x-tiktok-player']) return;
    if (event.data.type === 'onStateChange' && event.data.value === 0 && rotating &&
        entries.length > 1 && !document.hidden && section.getBoundingClientRect().top < window.innerHeight &&
        section.getBoundingClientRect().bottom > 0) {
      if (played.size === entries.length) {
        autoplay = false;
        muted = true;
      }
      move(1);
    }
  });
  setInterval(() => {
    if (!autoplay && rotating && entries.length > 1 && !document.hidden &&
        !section.contains(document.activeElement) && !section.matches(':hover')) move(1);
  }, 9000);

  fetch('catalog/tiktok-videos.json').then(response => {
    if (!response.ok) throw new Error('Video feed unavailable');
    return response.json();
  }).then(videos => {
    entries = videos.filter(video => typeof video.id === 'string' && /^\d{15,25}$/.test(video.id) &&
      video.project && video.title && video.description && Number.isFinite(Date.parse(video.publishedAt)))
      .map(video => ({ ...video, launch: /^https:\/\//.test(video.launch || '') ? video.launch : '' }));
    if (!entries.length) return;
    section.querySelectorAll('[data-prev], [data-next]').forEach(button => { button.hidden = entries.length < 2; });
    render();
    section.hidden = false;
    if (!new URLSearchParams(location.search).has('project')) document.querySelector('[data-watch-link]').hidden = false;
  }).catch(() => { section.hidden = true; });
}
