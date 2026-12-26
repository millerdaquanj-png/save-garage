// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Master Backup & Restore Bundle (.sgbundle.json) + Overview Apple Control Center Quick-Action Dock.
// Exports and restores all 5 custom localStorage libraries in one validated file without touching game saves.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  const LIBRARIES = Object.freeze([
    {key: 'sg-body-presets-v1', label: 'Body Presets', kind: 'array', idField: 'id'},
    {key: 'sg-garage-presets-v1', label: 'Garage Vehicle Packs', kind: 'array', idField: 'id'},
    {key: 'sg-teleport-favs-v1', label: 'Favorite Teleport Spots', kind: 'array', idField: 'id'},
    {key: 'sg-npc-favs-v1', label: 'Pinned Favorite Faces', kind: 'object', idField: null},
    {key: 'sg-wdx-looks', label: 'Wardrobe Saved Looks', kind: 'array', idField: 'id'},
    {key: 'sg-wdx-favs', label: 'Wardrobe Favorite Pieces', kind: 'object', idField: null},
  ]);

  const MAX_BYTES = 2 * 1024 * 1024;
  const SCAM_RE = /\b(curl|wget|powershell|invoke-webrequest|iwr|iex|bash\s+-c|sh\s+-c)\b|https?:\/\//i;

  function readKey(local, lib) {
    if (!local) return lib.kind === 'array' ? [] : {};
    try {
      const raw = local.getItem(lib.key);
      if (!raw) return lib.kind === 'array' ? [] : {};
      const parsed = JSON.parse(raw);
      if (lib.kind === 'array') return Array.isArray(parsed) ? parsed : [];
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return lib.kind === 'array' ? [] : {};
    }
  }

  function countValue(val, kind) {
    if (kind === 'array') return Array.isArray(val) ? val.length : 0;
    if (!val || typeof val !== 'object' || Array.isArray(val)) return 0;
    let total = 0;
    for (const v of Object.values(val)) {
      if (Array.isArray(v)) total += v.length;
      else if (v && typeof v === 'object') total += Object.keys(v).length;
      else if (v) total += 1;
    }
    return total;
  }

  function getStats(local) {
    const counts = {};
    let totalItems = 0;
    for (const lib of LIBRARIES) {
      const c = countValue(readKey(local, lib), lib.kind);
      counts[lib.key] = c;
      totalItems += c;
    }
    return {counts, totalItems};
  }

  function buildBundle(local) {
    const libraries = {};
    const counts = {};
    let totalItems = 0;
    for (const lib of LIBRARIES) {
      const data = readKey(local, lib);
      libraries[lib.key] = data;
      const c = countValue(data, lib.kind);
      counts[lib.key] = c;
      totalItems += c;
    }
    return {
      format: 'save-garage-bundle',
      version: 1,
      exportedAt: new Date().toISOString(),
      counts,
      totalItems,
      libraries,
    };
  }

  function hasSuspiciousStrings(val, depth = 0) {
    if (depth > 8) return true;
    if (typeof val === 'string') return val.length > 50000 || SCAM_RE.test(val);
    if (Array.isArray(val)) return val.some(x => hasSuspiciousStrings(x, depth + 1));
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
        if (hasSuspiciousStrings(v, depth + 1)) return true;
      }
    }
    return false;
  }

  function mergeArray(existing, incoming, idField) {
    const out = Array.isArray(existing) ? existing.slice() : [];
    const seen = new Set(out.map(x => (x && idField && x[idField]) ? String(x[idField]) : JSON.stringify(x)));
    let added = 0;
    for (const item of incoming) {
      if (!item || typeof item !== 'object') continue;
      const key = (idField && item[idField]) ? String(item[idField]) : JSON.stringify(item);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      added += 1;
    }
    return {merged: out, added};
  }

  function mergeObject(existing, incoming) {
    const out = existing && typeof existing === 'object' && !Array.isArray(existing) ? {...existing} : {};
    let added = 0;
    for (const [k, v] of Object.entries(incoming)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (Array.isArray(v)) {
        const cur = Array.isArray(out[k]) ? out[k].slice() : [];
        const set = new Set(cur.map(x => JSON.stringify(x)));
        for (const el of v) {
          const s = JSON.stringify(el);
          if (!set.has(s)) { set.add(s); cur.push(el); added += 1; }
        }
        out[k] = cur;
      } else if (!(k in out)) {
        out[k] = v;
        added += 1;
      }
    }
    return {merged: out, added};
  }

  function importBundle(local, rawText) {
    if (!local) return {ok: false, error: 'Browser storage is unavailable.'};
    const text = String(rawText || '').trim();
    if (!text) return {ok: false, error: 'Paste a .sgbundle.json payload or pick a file first.'};
    if (text.length > MAX_BYTES) return {ok: false, error: 'Bundle file exceeds the 2 MB safety limit.'};
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {ok: false, error: 'Invalid JSON file. Choose a valid .sgbundle.json export.'};
    }
    if (!parsed || parsed.format !== 'save-garage-bundle' || parsed.version !== 1 || !parsed.libraries || typeof parsed.libraries !== 'object') {
      return {ok: false, error: 'Not a Save Garage Master Bundle (expected format "save-garage-bundle" v1).'};
    }
    if (hasSuspiciousStrings(parsed.libraries)) {
      return {ok: false, error: 'Blocked: bundle contains disallowed URLs, shell commands, or invalid keys.'};
    }

    const imported = {};
    let totalImported = 0;
    for (const lib of LIBRARIES) {
      const inc = parsed.libraries[lib.key];
      if (inc == null) { imported[lib.key] = 0; continue; }
      const cur = readKey(local, lib);
      if (lib.kind === 'array' && Array.isArray(inc)) {
        const {merged, added} = mergeArray(cur, inc, lib.idField);
        try { local.setItem(lib.key, JSON.stringify(merged)); } catch {}
        imported[lib.key] = added;
        totalImported += added;
      } else if (lib.kind === 'object' && typeof inc === 'object' && !Array.isArray(inc)) {
        const {merged, added} = mergeObject(cur, inc);
        try { local.setItem(lib.key, JSON.stringify(merged)); } catch {}
        imported[lib.key] = added;
        totalImported += added;
      } else {
        imported[lib.key] = 0;
      }
    }
    return {ok: true, imported, totalImported};
  }

  function renderOverviewDockHtml(local, ic) {
    const icon = typeof ic === 'function' ? ic : () => '';
    const stats = getStats(local);
    const bodyCount = stats.counts['sg-body-presets-v1'] || 0;
    return `<section class="ov-dock" aria-label="Power Tools Control Center">
      <div class="ov-dock-head">
        <div>
          <span class="ov-dock-eyebrow">Control Center</span>
          <h3 class="ov-dock-title">Quick Actions</h3>
        </div>
        <button type="button" class="btn small quiet ov-cmd-pill" data-act="open-cmd" data-no-i18n>Spotlight <kbd>⌘K</kbd></button>
      </div>
      <div class="ov-dock-grid">
        <button type="button" class="ov-tile" data-act="open-playstyles">
          <span class="ov-tile-ic">${icon('gauge')}</span>
          <span class="ov-tile-txt"><strong>Playstyle Profiles</strong><small>1-click full-save loadouts</small></span>
        </button>
        <button type="button" class="ov-tile" data-act="ov-faceswap">
          <span class="ov-tile-ic">${icon('user')}</span>
          <span class="ov-tile-txt"><strong>Face &amp; NPC Swaps</strong><small>Swap Lucia or Jason’s face &amp; look</small></span>
        </button>
        <button type="button" class="ov-tile" data-act="ov-body">
          <span class="ov-tile-ic">${icon('focus')}</span>
          <span class="ov-tile-txt"><strong>Body Presets</strong><small>${bodyCount ? `${bodyCount} custom + 8 built-in` : '8 built-in Jason & Lucia builds'}</small></span>
        </button>
        <button type="button" class="ov-tile" data-act="open-snapshots">
          <span class="ov-tile-ic">${icon('data')}</span>
          <span class="ov-tile-txt"><strong>Snapshot Vault</strong><small>SHA-256 backups & rollback</small></span>
        </button>
        <button type="button" class="ov-tile" data-act="open-bundle">
          <span class="ov-tile-ic">${icon('download')}</span>
          <span class="ov-tile-txt"><strong>Master Backup</strong><small>${stats.totalItems} saved custom items</small></span>
        </button>
        <button type="button" class="ov-tile is-accent" data-act="ov-send">
          <span class="ov-tile-ic">${icon('console')}</span>
          <span class="ov-tile-txt"><strong>Send to PS5</strong><small>Diff, snapshot & PS5 Guard</small></span>
        </button>
      </div>
    </section>`;
  }

  let dlg = null;
  let hostLocal = null;
  let hostToast = null;
  let hostOnImport = null;

  function draw() {
    if (!dlg || !dlg.open) return;
    const stats = getStats(hostLocal);
    const rows = LIBRARIES.map(lib => `<li class="db-row">
      <span>${esc(lib.label)}</span>
      <span class="bp-badge">${stats.counts[lib.key] || 0}</span>
    </li>`).join('');
    dlg.innerHTML = `<div class="sv-dlg-in">
      <header class="sv-head">
        <div>
          <h3 id="db-title">Master Backup &amp; Restore Bundle</h3>
          <p class="note">Back up or restore all 5 custom preset libraries in one <code>.sgbundle.json</code> file. Existing items are preserved and deduplicated on import.</p>
        </div>
        <button type="button" class="btn small quiet" data-db-close>Close</button>
      </header>
      <ul class="db-list">${rows}</ul>
      <div class="db-actions">
        <button type="button" class="btn small primary" data-db-download>Download .sgbundle.json (${stats.totalItems} items)</button>
        <label class="btn small quiet db-file-lbl">Import .sgbundle.json file<input type="file" accept=".json,.sgbundle.json" class="vh" data-db-file></label>
      </div>
      <div class="db-paste">
        <label class="note" for="db-json-in">Or paste a .sgbundle.json backup below:</label>
        <textarea id="db-json-in" class="gp-batch-in" rows="4" placeholder='{"format":"save-garage-bundle","version":1,...}' data-no-i18n></textarea>
        <div class="bp-card-acts">
          <button type="button" class="btn small" data-db-import>Restore from JSON</button>
        </div>
      </div>
    </div>`;
  }

  function downloadBundle() {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
    const bundle = buildBundle(hostLocal);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {type: 'application/json'});
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = URL.createObjectURL(blob);
    a.download = `save-garage-presets-${stamp}.sgbundle.json`;
    a.className = 'vh';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    hostToast?.(`Downloaded Master Backup (${bundle.totalItems} items).`, 'ok');
  }

  function finishImport(rawText) {
    const res = importBundle(hostLocal, rawText);
    if (!res.ok) {
      hostToast?.(res.error, 'error');
      return;
    }
    draw();
    hostOnImport?.(res);
    hostToast?.(res.totalImported > 0
      ? `Restored ${res.totalImported} new custom preset${res.totalImported === 1 ? '' : 's'}.`
      : 'Bundle verified. All items were already in your library.', 'ok');
  }

  function onClick(e) {
    if (e.target === dlg || e.target.closest?.('[data-db-close]')) { dlg.close(); return; }
    if (e.target.closest?.('[data-db-download]')) { downloadBundle(); return; }
    if (e.target.closest?.('[data-db-import]')) {
      const ta = dlg.querySelector('#db-json-in');
      finishImport(ta?.value || '');
    }
  }

  function onChange(e) {
    const inp = e.target.closest?.('[data-db-file]');
    const file = inp?.files?.[0];
    if (!file) return;
    if (file.size > MAX_BYTES) {
      hostToast?.('Bundle file exceeds the 2 MB safety limit.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => finishImport(String(reader.result || ''));
    reader.onerror = () => hostToast?.('Could not read the selected file.', 'error');
    reader.readAsText(file);
  }

  function openBundleModal({local, toast, onImport} = {}) {
    if (local) hostLocal = local;
    if (toast) hostToast = toast;
    if (onImport) hostOnImport = onImport;
    if (!dlg && typeof document !== 'undefined') {
      dlg = document.createElement('dialog');
      dlg.className = 'sv-dlg';
      dlg.setAttribute('aria-labelledby', 'db-title');
      dlg.addEventListener('click', onClick);
      dlg.addEventListener('change', onChange);
      document.body.append(dlg);
    }
    if (!dlg) return;
    if (!dlg.open) {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    }
    draw();
  }

  const api = {LIBRARIES, getStats, buildBundle, importBundle, renderOverviewDockHtml, openBundleModal};
  if (typeof window !== 'undefined') window.SGDataBundle = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
