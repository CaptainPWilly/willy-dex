'use strict';

(async function loadPNN() {
  const status = document.getElementById('pnn-status');
  const youtube = document.getElementById('pnn-youtube');
  const player = document.getElementById('pnn-player');
  const nowTitle = document.getElementById('pnn-now-title');
  const nowLink = document.getElementById('pnn-watch');
  const frameSlot = document.getElementById('pnn-frame');
  const episodes = document.getElementById('pnn-episodes');
  const grid = document.getElementById('pnn-grid');
  const videoId = /^[A-Za-z0-9_-]{11}$/;
  const playlistId = /^[A-Za-z0-9_-]{12,100}$/;
  const watch = id => 'https://www.youtube.com/watch?v=' + id;
  try {
    const response = await fetch('pnn.json', {cache:'no-cache'});
    if (!response.ok) throw new Error('PNN catalog unavailable');
    const catalog = await response.json();
    const playlist = typeof catalog.playlistId === 'string' && playlistId.test(catalog.playlistId) ? catalog.playlistId : null;
    const videos = new Map();
    for (const entry of Array.isArray(catalog.videos) ? catalog.videos : []) {
      if (typeof entry?.id === 'string' && videoId.test(entry.id) && !videos.has(entry.id)) videos.set(entry.id, entry);
    }
    if (!playlist && !videos.size) {
      status.textContent = 'No PNN episodes are available yet.';
      return;
    }
    const first = videos.keys().next().value;
    youtube.href = playlist ? 'https://www.youtube.com/playlist?list=' + playlist : watch(first);
    nowLink.href = youtube.href;
    const frame = document.createElement('iframe');
    frame.title = playlist ? 'PNN video playlist on YouTube' : 'PNN video on YouTube';
    frame.src = 'https://www.youtube-nocookie.com/embed/' + (playlist ? 'videoseries?list=' + playlist : first);
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen; web-share';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frameSlot.append(frame);
    player.hidden = false;
    for (const [id, entry] of videos) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = entry.short ? 'https://www.youtube.com/shorts/' + id : watch(id);
      const img = document.createElement('img');
      img.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      const title = document.createElement('strong');
      title.textContent = typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : 'PNN episode';
      if (entry.short) {
        const badge = document.createElement('span');
        badge.className = 'pnn-kind';
        badge.textContent = 'Short';
        a.append(badge);
      }
      a.append(img, title);
      a.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        grid.querySelector('[aria-current="true"]')?.removeAttribute('aria-current');
        a.setAttribute('aria-current', 'true');
        frame.title = title.textContent;
        frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1';
        player.classList.toggle('pnn-vertical', entry.short === true);
        nowTitle.textContent = title.textContent;
        nowLink.href = a.href;
        player.scrollIntoView({block:'nearest'});
      });
      li.append(a);
      grid.append(li);
    }
    episodes.hidden = !videos.size;
    status.hidden = true;
  } catch {
    status.textContent = 'The PNN archive couldn’t load. Try refreshing the page.';
  }
})();
