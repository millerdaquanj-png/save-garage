// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Favorite Teleport Spots & Custom Map Pins: bookmark coordinates with tags, 1-click jump, and JSON export/import.
// Runs in the browser (window.SGTeleportFavs) and in Node tests with no DOM touched at import time.
(() => {
  const KEY = 'sg-teleport-favs-v1';
  const VERSION = 1;
  const FORMAT = 'save-garage-teleport-favs';
  const MAX_SPOTS = 120;
  const TAGS = Object.freeze(['all', 'safehouse', 'beach', 'store', 'stunt', 'custom']);
  const CTRL = /[\u0000-\u001f\u007f<>]/g;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const cleanText = (s, max = 60) => String(s ?? '').replace(CTRL, ' ').trim().slice(0, max);
  const round2 = n => Math.round(Number(n) * 100) / 100;

  function cleanSpot(x) {
    if (!x || typeof x !== 'object') return null;
    const name = cleanText(x.name, 60);
    const xVal = Number(x.x), yVal = Number(x.y), zVal = Number(x.z);
    if (!name || !Number.isFinite(xVal) || !Number.isFinite(yVal) || !Number.isFinite(zVal)) return null;
    const rawTag = String(x.tag || 'custom').toLowerCase();
    const tag = TAGS.includes(rawTag) && rawTag !== 'all' ? rawTag : 'custom';
    const id = String(x.id || '').replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 64)
      || `tp:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    return {
      id,
      name,
      tag,
      x: round2(xVal),
      y: round2(yVal),
      z: round2(zVal),
      at: Number.isFinite(x.at) && x.at > 0 ? Math.floor(x.at) : Date.now(),
    };
  }

  function readSaved(local) {
    let parsed = null;
    try { parsed = JSON.parse(local?.getItem(KEY) || 'null'); } catch { parsed = null; }
    if (!parsed || typeof parsed !== 'object' || parsed.v !== VERSION || !Array.isArray(parsed.spots)) return [];
    return parsed.spots.map(cleanSpot).filter(Boolean).slice(0, MAX_SPOTS);
  }

  function writeSaved(local, spots) {
    if (!local) return false;
    try {
      local.setItem(KEY, JSON.stringify({v: VERSION, spots: spots.slice(0, MAX_SPOTS)}));
      return true;
    } catch {
      return false;
    }
  }

  function list(local, {tag = 'all', query = ''} = {}) {
    const q = String(query || '').trim().toLowerCase();
    return readSaved(local).filter(s => {
      if (tag && tag !== 'all' && s.tag !== tag) return false;
      if (q && !`${s.name} ${s.tag}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function findById(local, id) {
    return readSaved(local).find(s => s.id === id) || null;
  }

  function save(local, {name, tag = 'custom', x, y, z}) {
    const item = cleanSpot({name, tag, x, y, z});
    if (!item) return null;
    const cur = readSaved(local);
    const deduped = cur.filter(s => s.name.toLowerCase() !== item.name.toLowerCase());
    const next = [item, ...deduped].slice(0, MAX_SPOTS);
    return writeSaved(local, next) ? item : null;
  }

  function remove(local, id) {
    const cur = readSaved(local);
    const next = cur.filter(s => s.id !== id);
    if (next.length === cur.length) return false;
    return writeSaved(local, next);
  }

  function exportText(local, now = Date.now()) {
    return JSON.stringify({
      format: FORMAT,
      v: VERSION,
      made: new Date(now).toISOString(),
      spots: readSaved(local),
    }, null, 2);
  }

  function importText(local, text) {
    const raw = String(text ?? '').trim();
    if (!raw || raw.length > 256 * 1024) return {ok: false, added: 0};
    let obj;
    try { obj = JSON.parse(raw); } catch { return {ok: false, added: 0}; }
    if (!obj || obj.format !== FORMAT || obj.v !== VERSION || !Array.isArray(obj.spots)) return {ok: false, added: 0};
    const incoming = obj.spots.map(cleanSpot).filter(Boolean);
    const cur = readSaved(local);
    const seen = new Set(cur.map(s => `${s.x}|${s.y}|${s.z}`));
    const fresh = incoming.filter(s => !seen.has(`${s.x}|${s.y}|${s.z}`) && (seen.add(`${s.x}|${s.y}|${s.z}`), true));
    if (fresh.length) writeSaved(local, [...fresh, ...cur].slice(0, MAX_SPOTS));
    return {ok: true, added: fresh.length};
  }

  function renderHtml(local, activeTag, ic) {
    const icon = typeof ic === 'function' ? ic : () => '';
    const tag = TAGS.includes(activeTag) ? activeTag : 'all';
    const all = readSaved(local);
    const shown = list(local, {tag});

    const tagPills = TAGS.map(t => `<button type="button" class="btn small ${t === tag ? 'primary' : 'quiet'}" data-act="tpf-tag" data-tpf-tag="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('');
    const cards = shown.length
      ? `<div class="gp-grid">${shown.map(s => `<article class="gp-card" data-tpf-id="${esc(s.id)}">
          <div class="gp-card-top">
            <strong data-no-i18n>${esc(s.name)}</strong>
            <span class="bp-badge">${esc(s.tag)}</span>
          </div>
          <code class="gp-code" data-no-i18n>X ${s.x} · Y ${s.y} · Z ${s.z}</code>
          <div class="gp-card-acts">
            <button type="button" class="btn small primary" data-act="tpf-jump" data-tpf-id="${esc(s.id)}">${icon('world')}<span>Jump Here</span></button>
            <button type="button" class="btn small quiet" data-act="tpf-del" data-tpf-id="${esc(s.id)}" title="Delete spot">${icon('trash')}<span class="vh">Delete</span></button>
          </div>
        </article>`).join('')}</div>`
      : '<p class="note">No favorite spots saved yet. Place a marker on the map or use your current position, then click Save current spot.</p>';

    return `<section class="gp-shelf tpf-shelf" aria-label="Favorite Teleport Spots">
      <div class="gp-head">
        <div>
          <h4>${icon('pin')}<span>Favorite Teleport Spots</span></h4>
          <p class="note">Bookmark your favorite Leonida spots (safehouses, beaches, stores, rooftops) for 1-click teleporting.</p>
        </div>
        ${all.length ? `<div class="gp-head-acts"><button type="button" class="btn small quiet" data-act="tpf-export">${icon('download')}<span>Export (${all.length})</span></button></div>` : ''}
      </div>
      <div class="bp-save-row">
        <input type="text" id="tpf-name" class="bp-name-in" maxlength="60" placeholder="Spot name (e.g. Vice Beach Pier)" data-no-i18n>
        <select id="tpf-tag-in" aria-label="Spot category">
          <option value="safehouse">Safehouse</option>
          <option value="beach">Beach</option>
          <option value="store">Store</option>
          <option value="stunt">Stunt</option>
          <option value="custom" selected>Custom</option>
        </select>
        <button type="button" class="btn small" data-act="tpf-save">${icon('plus')}<span>Save current marker / spot</span></button>
      </div>
      <div class="sg-guard-pills" role="group" aria-label="Filter spots by tag">${tagPills}</div>
      ${cards}
    </section>`;
  }

  const api = {KEY, VERSION, FORMAT, TAGS, list, findById, save, remove, exportText, importText, renderHtml};
  if (typeof window !== 'undefined') window.SGTeleportFavs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
