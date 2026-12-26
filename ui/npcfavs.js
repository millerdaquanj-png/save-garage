// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Pinned Favorite NPC Faces (sg-npc-favs-v1): keep your go-to Lucia and Jason face swaps 1 click away
// at the top of NPC Swap, in Spotlight (Cmd+K), and synced inside Master Backup (.sgbundle.json).
(() => {
  const KEY = 'sg-npc-favs-v1';
  const MAX_PER_CHAR = 32;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  function cleanList(arr) {
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    const out = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || '').trim().slice(0, 120);
      const name = String(item.name || id).trim().slice(0, 120);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({id, name});
      if (out.length >= MAX_PER_CHAR) break;
    }
    return out;
  }

  function load(local) {
    if (!local) return {lucia: [], jason: []};
    try {
      const parsed = JSON.parse(local.getItem(KEY) || '{}');
      return {
        lucia: cleanList(parsed?.lucia),
        jason: cleanList(parsed?.jason),
      };
    } catch {
      return {lucia: [], jason: []};
    }
  }

  function save(local, data) {
    if (!local) return;
    try {
      local.setItem(KEY, JSON.stringify({
        lucia: cleanList(data?.lucia),
        jason: cleanList(data?.jason),
      }));
    } catch {}
  }

  function list(local, who) {
    const k = who === 'jason' ? 'jason' : 'lucia';
    return load(local)[k];
  }

  function isPinned(local, who, id) {
    const target = String(id || '').trim();
    if (!target) return false;
    return list(local, who).some(x => x.id === target);
  }

  function toggle(local, who, id, name) {
    const k = who === 'jason' ? 'jason' : 'lucia';
    const target = String(id || '').trim().slice(0, 120);
    if (!target) return {pinned: false, list: list(local, k)};
    const data = load(local);
    const cur = data[k];
    const idx = cur.findIndex(x => x.id === target);
    let pinned;
    if (idx >= 0) {
      cur.splice(idx, 1);
      pinned = false;
    } else {
      const label = String(name || target).trim().slice(0, 120);
      cur.unshift({id: target, name: label});
      if (cur.length > MAX_PER_CHAR) cur.length = MAX_PER_CHAR;
      pinned = true;
    }
    data[k] = cur;
    save(local, data);
    return {pinned, list: cur};
  }

  function renderShelfHtml(local, who, availableList, pick, on, ic) {
    const k = who === 'jason' ? 'jason' : 'lucia';
    const favs = list(local, k);
    const availIds = new Set((Array.isArray(availableList) ? availableList : []).map(p => p?.id));
    const icon = typeof ic === 'function' ? ic : () => '';
    const whoLabel = k === 'jason' ? 'Jason' : 'Lucia';

    if (!favs.length) {
      return `<section class="qt-bar ns-favs-bar" aria-label="Pinned Favorite Faces">
        <div class="qt-bar-head">
          <span class="qt-bar-lbl">${icon('user')}<strong>Pinned ${whoLabel} Faces</strong></span>
          <span class="qt-bar-note">Tap ☆ on any character below to pin your favorite face swaps here.</span>
        </div>
      </section>`;
    }

    const chips = favs.map(f => {
      const isPicked = pick?.preset === f.id;
      const present = !availIds.size || availIds.has(f.id);
      return `<span class="ns-fav-chip${isPicked ? ' is-picked' : ''}">
        <button type="button" class="btn small${isPicked ? ' primary' : ''}" data-act="ns-use" data-who="${k}" data-id="${esc(f.id)}" ${on && present ? '' : 'disabled'} data-no-i18n>${esc(f.name)}</button>
        <button type="button" class="btn small quiet ns-fav-x" data-act="ns-pin" data-who="${k}" data-id="${esc(f.id)}" data-name="${esc(f.name)}" aria-label="Unpin ${esc(f.name)}" title="Unpin ${esc(f.name)}">×</button>
      </span>`;
    }).join('');

    return `<section class="qt-bar ns-favs-bar" aria-label="Pinned Favorite Faces">
      <div class="qt-bar-head">
        <span class="qt-bar-lbl">${icon('user')}<strong>Pinned ${whoLabel} Faces</strong><span class="bp-badge">${favs.length}</span></span>
        <span class="qt-bar-note">${on ? '1-click apply using your current Face Only / Full Look mode.' : 'Turn on Experimental options below to apply.'}</span>
      </div>
      <div class="qt-pills">${chips}</div>
    </section>`;
  }

  const api = {KEY, load, list, isPinned, toggle, renderShelfHtml};
  if (typeof window !== 'undefined') window.SGNpcFavs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
