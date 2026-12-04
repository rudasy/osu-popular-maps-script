// ==UserScript==
// @name         osu! Most Played (24h)
// @namespace    https://github.com/rudasy/osu-popular-maps-script/
// @version      1.0
// @description  Replaces the "Popular Beatmaps" list on the osu! dashboard with the old site's "Most Played Beatmaps (last 24 hours)".
// @match        https://osu.ppy.sh/home
// @match        https://osu.ppy.sh/
// @grant        GM_xmlhttpRequest
// @connect      old.ppy.sh
// ==/UserScript==

(function () {
  'use strict';

  const OLD_SITE = 'https://old.ppy.sh/';

  // Fetch the old front page once and reuse the result.
  let cache = null; // { time, items }
  const CACHE_MS = 5 * 60 * 1000;

  function fetchMostPlayed() {
    if (cache && Date.now() - cache.time < CACHE_MS) {
      return Promise.resolve(cache.items);
    }

    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url: OLD_SITE,
        onload: (res) => {
          const doc = new DOMParser().parseFromString(res.responseText, 'text/html');
          const rows = doc.querySelectorAll('#most_played tr.row1, #most_played tr.row2');
          if (rows.length === 0) {
            reject(new Error('No rows found in #most_played'));
            return;
          }

          const items = [...rows].map((row) => {
            const cells = row.querySelectorAll('td');
            const mapLink = cells[1].querySelector('a');
            const creatorLink = cells[2].querySelector('a');

            // "Artist - Title" -> split on the first " - "
            const full = mapLink.textContent.trim();
            const sep = full.indexOf(' - ');
            const artist = sep === -1 ? '' : full.slice(0, sep);
            const title = sep === -1 ? full : full.slice(sep + 3);

            return {
              plays: cells[0].textContent.trim(),
              setId: mapLink.getAttribute('href').match(/\/s\/(\d+)/)[1],
              artist,
              title,
              creator: creatorLink.textContent.trim(),
              creatorId: creatorLink.getAttribute('href').match(/\/u\/(\d+)/)[1],
            };
          });

          cache = { time: Date.now(), items };
          resolve(items);
        },
        onerror: reject,
      });
    });
  }

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  // Same markup the site uses for its own beatmap cards, so styling matches.
  function renderItem(it) {
    const cover = `https://assets.ppy.sh/beatmaps/${it.setId}/covers/list.jpg`;
    const cover2x = `https://assets.ppy.sh/beatmaps/${it.setId}/covers/list@2x.jpg`;
    return `
      <a class="user-home-beatmapset" href="https://osu.ppy.sh/beatmapsets/${it.setId}">
        <div class="beatmapset-cover beatmapset-cover--home"
             style="--bg-default: var(--bg-default-0); --bg: url('${cover}'); --bg-2x: url('${cover2x}');"></div>
        <div class="user-home-beatmapset__meta">
          <div class="user-home-beatmapset__title-container">
            <div class="user-home-beatmapset__title u-ellipsis-overflow">${esc(it.title)}</div>
          </div>
          <div class="user-home-beatmapset__artist u-ellipsis-overflow">${esc(it.artist)}</div>
          <div class="user-home-beatmapset__creator u-ellipsis-overflow">
            by <span data-user-id="${it.creatorId}" class="js-usercard">${esc(it.creator)}</span>
            <span class="user-home-beatmapset__playcount">
              <span class="fa fa-play"></span> ${esc(it.plays)}
            </span>
          </div>
        </div>
        <div class="user-home-beatmapset__chevron"><i class="fas fa-chevron-right"></i></div>
      </a>`;
  }

  let busy = false;

  async function replaceSection() {
    const section = document.querySelector('.js-popular-beatmapsets:not([data-mostplayed])');
    if (!section || busy) return;

    busy = true;
    try {
      const items = await fetchMostPlayed();
      // The page may have changed while we were fetching.
      if (!section.isConnected) return;

      section.dataset.mostplayed = '1';
      section.innerHTML = `
        <h3 class="user-home__beatmap-list-header">Most Played Beatmaps (24h)</h3>
        <div class="user-home__beatmapsets">${items.map(renderItem).join('')}</div>`;
    } catch (err) {
      console.error('[osu most played 24h]', err);
    } finally {
      busy = false;
    }
  }

  // osu! swaps pages without a full reload (Turbolinks), so watch the DOM
  // instead of only running once at page load.
  new MutationObserver(replaceSection).observe(document.body, {
    childList: true,
    subtree: true,
  });
  replaceSection();
})();
