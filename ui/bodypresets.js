// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Body Preset Shelf (1-click SGBODY1- presets & custom saved body builds for Jason and Lucia).
// Runs in the browser (window.SGBodyPresets) and in Node tests with no DOM touched at import time.
(() => {
  const KEY = 'sg-body-presets-v1';
  const VERSION = 1;
  const FORMAT = 'save-garage-body-presets';
  const MAX_SAVED = 100;
  const MAX_NAME = 60;
  const MAX_FILE = 256 * 1024;
  const CODE_RE = /^SGBODY1-([0-9a-f]{8}(?:\.[0-9a-f]{8}){0,63})$/i;
  const CTRL = /[\u0000-\u001f\u007f<>]/g;

  const BUILTINS = Object.freeze([
    {
      id: 'builtin:jason-custom-photo',
      who: 'jason',
      name: 'Jason Shredded V-Taper',
      note: 'Heavy chest/arms/shoulders with tight shredded waist (custom photo build)',
      builtin: true,
      code: 'SGBODY1-d495c9cc.8418f394.bb53d042.07168619.0f29664d.e48058f0.2b7db278.ae407e41.0c24c77c.c9d80c77.3b5365db.41255628.bec15f6b.4db43c13.a74ebb70.128a6180.10ab62cb.72566ea5.4a2ef8e4.ad2717eb.d101d677.e056587c.a2632eda.4b5e0aa5.0a287f71.cb306246.534a1046.43bf74aa',
    },
    {
      id: 'builtin:jason-shredded',
      who: 'jason',
      name: 'Shredded Heavy Bulk',
      note: 'Max muscle, fuller chest/shoulders/arms, tight lean waist',
      builtin: true,
      code: 'SGBODY1-d495c9cc.96dc8cff.bb53d042.07168619.0f29664d.e48058f0.2b7db278.ae407e41.0c24c77c.c9d80c77.3b5365db.41255628.bec15f6b.4db43c13.a74ebb70.128a6180.10ab62cb.6c15d080.c6c1ef24.ad2717eb.a968f6c6.bd7b0612.a2632eda.f8d7e922.0a287f71.cb67e3cd.78dbdd55.a6373898',
    },
    {
      id: 'builtin:jason-massive',
      who: 'jason',
      name: 'Massive Bodybuilder',
      note: 'Max muscle with heavy upper-body mass (+0.8 to +0.9)',
      builtin: true,
      code: 'SGBODY1-d495c9cc.8418f394.bb53d042.07168619.0f29664d.e48058f0.2b7db278.ae407e41.0c24c77c.c9d80c77.3b5365db.41255628.bec15f6b.4db43c13.a74ebb70.128a6180.e98904df.72566ea5.4a2ef8e4.103e6500.d101d677.e056587c.c568d313.4b5e0aa5.c275d7b4.cb306246.534a1046.43bf74aa',
    },
    {
      id: 'builtin:jason-lean',
      who: 'jason',
      name: 'Lean Athletic',
      note: 'Defined 0.8 muscle on a lighter, cut athletic frame',
      builtin: true,
      code: 'SGBODY1-e0b6a8d3.f10db4ee.effbd5b5.28f2d850.49683ef3.b74d436f.4c57c780.4cd94fab.66a13844.d19dc1cf.951ec607.62f1a97c.0300d05b.4ccf78c9.c441e20c.537b1373.3845e72b.749ec04d.94ba9707.f8cd0eeb',
    },
    {
      id: 'builtin:jason-brawler',
      who: 'jason',
      name: 'Heavy Brawler',
      note: 'Broad shoulders, thick neck/forearms, powerful build',
      builtin: true,
      code: 'SGBODY1-9c73231c.e0b6a8d3.a3c60b08.effbd5b5.d760c515.49683ef3.0c24c77c.3b5365db.e9c38bc1.bec15f6b.14d7cb92.a74ebb70.128a6180.6681da2c.84e79dec.6f1721d8.45593dc4.097e9bd8.ef2513c3.4b5e0aa5.946df4df.2d67258e.778859ce.50278e9a',
    },
    {
      id: 'builtin:lucia-athletic',
      who: 'lucia',
      name: 'Athletic Sculpted',
      note: 'Toned core/arms/legs with a slim waist and balanced shape',
      builtin: true,
      code: 'SGBODY1-4f49ac80.d495c9cc.1045854b.c2516e7d.f10db4ee.a02925f9.e48058f0.28f2d850.2d02bc5c.e9c38bc1.57e6185a.14d7cb92.24f96806.ef4f4a05.830441f3.c6c1ef24.614a7a97.e50b1137.8f911918.e619434a',
    },
    {
      id: 'builtin:lucia-fighter',
      who: 'lucia',
      name: 'Fit Fighter',
      note: 'High shoulder/back/abs definition on a lean frame',
      builtin: true,
      code: 'SGBODY1-e0b949c9.d495c9cc.bb53d042.07168619.effbd5b5.e48058f0.d760c515.0b4b4c93.b74d436f.7a8a216c.4cd94fab.bec15f6b.14d7cb92.951ec607.62f1a97c.32175688.05a96d9a.8f911918.69689ccc.0b028595',
    },
    {
      id: 'builtin:lucia-curvy',
      who: 'lucia',
      name: 'Curvy Silhouette',
      note: 'Fuller hips, butt and chest volume with a slim waist',
      builtin: true,
      code: 'SGBODY1-9b52d743.178bb5f3.f944e496.f21716c8.28cadf0c.4ad6ac1f.cec44cd0.e98904df.05a96d9a.4216af3c.1d7862a3.722ca710.3845e72b.778859ce',
    },
    {
      id: 'builtin:lucia-slim',
      who: 'lucia',
      name: 'Slim Lean',
      note: 'Light, narrow frame with subtle muscle tone',
      builtin: true,
      code: 'SGBODY1-28cadf0c.c411ae2b.37bd1cac.0f0dea89.4ccf78c9.7835c27c.2d29021d.51f8fc3c.e06e1984.7e496ecb.2a64ba2d.7fab696d.10bf34e5.1020b55d.5200b37d',
    },
  ]);

  const cleanName = s => String(s ?? '').replace(CTRL, ' ').trim().slice(0, MAX_NAME);
  const cleanNote = s => String(s ?? '').replace(CTRL, ' ').trim().slice(0, 120);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  function normalizeCode(raw) {
    const s = String(raw ?? '').replace(/\s+/g, '');
    const fixed = s.replace(/^(SGBODY1-)(.*)$/i, (_, head, rest) => 'SGBODY1-' + rest.replace(/o/gi, '0').toLowerCase());
    return CODE_RE.test(fixed) ? fixed : '';
  }

  function isValidCode(raw) {
    return Boolean(normalizeCode(raw));
  }

  function sliderCount(code) {
    const c = normalizeCode(code);
    if (!c) return 0;
    return c.slice(8).split('.').length;
  }

  function cleanItem(x) {
    if (!x || typeof x !== 'object') return null;
    const who = x.who === 'jason' ? 'jason' : x.who === 'lucia' ? 'lucia' : null;
    const name = cleanName(x.name);
    const code = normalizeCode(x.code);
    if (!who || !name || !code) return null;
    const id = String(x.id || '').replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 64) || `custom:${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const note = cleanNote(x.note);
    return {
      id,
      who,
      name,
      ...(note ? {note} : {}),
      code,
      builtin: false,
      at: Number.isFinite(x.at) && x.at > 0 ? Math.floor(x.at) : Date.now(),
    };
  }

  function readSaved(local) {
    let parsed = null;
    try { parsed = JSON.parse(local?.getItem(KEY) || 'null'); } catch { parsed = null; }
    if (!parsed || typeof parsed !== 'object' || parsed.v !== VERSION || !Array.isArray(parsed.presets)) return [];
    return parsed.presets.map(cleanItem).filter(Boolean).slice(0, MAX_SAVED);
  }

  function writeSaved(local, items) {
    if (!local) return false;
    try {
      local.setItem(KEY, JSON.stringify({v: VERSION, presets: items.slice(0, MAX_SAVED)}));
      return true;
    } catch {
      return false;
    }
  }

  function list(local, who) {
    const saved = readSaved(local).filter(p => !who || p.who === who);
    const builtins = BUILTINS.filter(p => !who || p.who === who);
    return [...saved, ...builtins];
  }

  function findById(local, id) {
    return list(local).find(p => p.id === id) || null;
  }

  function save(local, {who, name, code, note = ''}) {
    const norm = normalizeCode(code);
    const nm = cleanName(name);
    if (!['lucia', 'jason'].includes(who) || !nm || !norm) return null;
    const current = readSaved(local);
    const entry = {
      id: `custom:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      who,
      name: nm,
      ...(cleanNote(note) ? {note: cleanNote(note)} : {}),
      code: norm,
      builtin: false,
      at: Date.now(),
    };
    const deduped = current.filter(p => !(p.who === who && p.name.toLowerCase() === nm.toLowerCase()));
    const next = [entry, ...deduped].slice(0, MAX_SAVED);
    return writeSaved(local, next) ? entry : null;
  }

  function remove(local, id) {
    if (!id || String(id).startsWith('builtin:')) return false;
    const current = readSaved(local);
    const next = current.filter(p => p.id !== id);
    if (next.length === current.length) return false;
    return writeSaved(local, next);
  }

  function exportText(local, now = Date.now()) {
    const presets = readSaved(local);
    return JSON.stringify({
      format: FORMAT,
      v: VERSION,
      made: new Date(now).toISOString(),
      presets,
    }, null, 2);
  }

  function importText(local, text) {
    const raw = String(text ?? '').trim();
    if (!raw) return {ok: false, code: 'bp_empty', added: 0};
    if (raw.length > MAX_FILE) return {ok: false, code: 'bp_size', added: 0};
    let obj;
    try { obj = JSON.parse(raw); } catch { return {ok: false, code: 'bp_format', added: 0}; }
    if (!obj || typeof obj !== 'object' || obj.format !== FORMAT || obj.v !== VERSION || !Array.isArray(obj.presets)) {
      return {ok: false, code: 'bp_format', added: 0};
    }
    const incoming = obj.presets.map(cleanItem).filter(Boolean);
    if (!incoming.length) return {ok: false, code: 'bp_empty', added: 0};
    const existing = readSaved(local);
    const seen = new Set(existing.map(p => `${p.who}|${p.code}`));
    const fresh = incoming.filter(p => !seen.has(`${p.who}|${p.code}`) && (seen.add(`${p.who}|${p.code}`), true));
    if (!fresh.length) return {ok: true, added: 0};
    const merged = [...fresh, ...existing].slice(0, MAX_SAVED);
    return writeSaved(local, merged) ? {ok: true, added: fresh.length} : {ok: false, code: 'bp_room', added: 0};
  }

  function renderShelfHtml(local, who, on, ic) {
    const icon = typeof ic === 'function' ? ic : () => '';
    const items = list(local, who);
    const customCount = items.filter(p => !p.builtin).length;
    const whoName = who === 'jason' ? 'Jason' : 'Lucia';
    const cards = items.map(p => {
      const count = sliderCount(p.code);
      return `<article class="bp-card${p.builtin ? '' : ' is-custom'}" data-bp-id="${esc(p.id)}">
        <div class="bp-card-top">
          <div class="bp-card-title">
            <strong data-no-i18n>${esc(p.name)}</strong>
            <span class="bp-badge">${p.builtin ? 'Built-in' : 'Saved'} · ${count} sliders</span>
          </div>
          ${p.note ? `<p class="bp-card-note" data-no-i18n>${esc(p.note)}</p>` : ''}
        </div>
        <div class="bp-card-acts">
          <button type="button" class="btn small primary" data-act="bp-apply" data-who="${who}" data-bp-id="${esc(p.id)}" ${on ? '' : 'disabled'}>${icon('sparkles')}<span>Apply</span></button>
          <button type="button" class="btn small quiet" data-act="bp-copy" data-who="${who}" data-bp-id="${esc(p.id)}" title="Copy SGBODY1 code">${icon('copy')}<span>Copy</span></button>
          ${p.builtin ? '' : `<button type="button" class="btn small quiet" data-act="bp-del" data-who="${who}" data-bp-id="${esc(p.id)}" title="Delete saved preset">${icon('trash')}<span class="vh">Delete</span></button>`}
        </div>
      </article>`;
    }).join('');

    return `<section class="bp-shelf" aria-label="Body presets for ${whoName}">
      <div class="bp-head">
        <div class="bp-head-text">
          <h4>Body Presets (${whoName})</h4>
          <p class="note">One-click verified <code>SGBODY1-</code> builds. Apply a preset, then fine-tune any slider below or save your own build.</p>
        </div>
        <div class="bp-save-row">
          <input type="text" class="bp-name-in" id="bp-save-name-${who}" maxlength="${MAX_NAME}" placeholder="Preset name (e.g. My ${whoName} Build)" data-no-i18n ${on ? '' : 'disabled'}>
          <button type="button" class="btn small" data-act="bp-save" data-who="${who}" ${on ? '' : 'disabled'}>${icon('plus')}<span>Save current build</span></button>
          ${customCount ? `<button type="button" class="btn small quiet" data-act="bp-export" data-who="${who}" title="Download custom body presets JSON">${icon('download')}<span>Export (${customCount})</span></button>` : ''}
        </div>
      </div>
      <div class="bp-grid">${cards}</div>
    </section>`;
  }

  const api = {
    KEY,
    VERSION,
    FORMAT,
    MAX_SAVED,
    BUILTINS,
    normalizeCode,
    isValidCode,
    sliderCount,
    list,
    findById,
    save,
    remove,
    exportText,
    importText,
    renderShelfHtml,
  };
  if (typeof window !== 'undefined') window.SGBodyPresets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
