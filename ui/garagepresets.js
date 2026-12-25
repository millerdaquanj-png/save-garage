// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Garage & Car Studio Power-Tools: persistent local vehicle preset library, batch SGV2-/SGV1-/SGP3-/.sgvehicle.json
// importer with anti-scam shell filtering, 1-click load into Save Garage's native vehicle preview, and bulk export.
// Runs in the browser (window.SGGaragePresets) and in Node tests with no DOM touched at import time.
(() => {
  const KEY = 'sg-garage-presets-v1';
  const VERSION = 1;
  const FORMAT = 'save-garage-car-presets';
  const MAX_SAVED = 150;
  const MAX_NAME = 64;
  const MAX_FILE = 1024 * 1024;
  const CODE_RE = /^(SGV[12]|SGP[123])-[A-Za-z0-9_-]{4,}$/i;
  const CTRL = /[\u0000-\u001f\u007f<>]/g;
  const SUSPICIOUS = [
    /powershell/i,
    /invoke-webrequest/i,
    /\biwr\b/i,
    /\birm\b/i,
    /\bcurl\b/i,
    /\bwget\b/i,
    /\bsh\s+-c\b/i,
    /https?:\/\//i,
    /[;|`$]/,
  ];

  const cleanText = (s, max = MAX_NAME) => String(s ?? '').replace(CTRL, ' ').trim().slice(0, max);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  function classifyCode(raw) {
    const t = String(raw ?? '').trim();
    if (!t) return {valid: false, kind: 'empty', code: '', reason: 'Empty code.'};
    if (SUSPICIOUS.some(re => re.test(t))) {
      return {valid: false, kind: 'security_blocked', code: '', reason: 'Blocked disallowed URL or shell command syntax.'};
    }
    const compact = t.replace(/\s+/g, '');
    const m = CODE_RE.exec(compact);
    if (!m) {
      return {valid: false, kind: 'invalid', code: '', reason: 'Expected a vehicle code starting with SGV2-, SGV1-, or SGP3-.'};
    }
    const prefix = m[1].toUpperCase();
    const kind = prefix.startsWith('SGP') ? 'car-studio' : 'parked-vehicle';
    return {valid: true, kind, prefix, code: compact};
  }

  function cleanItem(x) {
    if (!x || typeof x !== 'object') return null;
    const check = classifyCode(x.code);
    const name = cleanText(x.name, MAX_NAME);
    if (!check.valid || !name) return null;
    const id = String(x.id || '').replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 64)
      || `car:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const note = cleanText(x.note, 120);
    return {
      id,
      name,
      kind: check.kind,
      prefix: check.prefix,
      code: check.code,
      ...(note ? {note} : {}),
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

  function list(local) {
    return readSaved(local);
  }

  function findById(local, id) {
    return readSaved(local).find(p => p.id === id) || null;
  }

  function save(local, {name, code, note = ''}) {
    const check = classifyCode(code);
    const nm = cleanText(name, MAX_NAME);
    if (!check.valid || !nm) return null;
    const cur = readSaved(local);
    const entry = {
      id: `car:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: nm,
      kind: check.kind,
      prefix: check.prefix,
      code: check.code,
      ...(cleanText(note, 120) ? {note: cleanText(note, 120)} : {}),
      at: Date.now(),
    };
    const next = [entry, ...cur.filter(p => p.code !== entry.code)].slice(0, MAX_SAVED);
    return writeSaved(local, next) ? entry : null;
  }

  function remove(local, id) {
    const cur = readSaved(local);
    const next = cur.filter(p => p.id !== id);
    if (next.length === cur.length) return false;
    return writeSaved(local, next);
  }

  // Parse batch pasted lines ("Drift Banshee: SGV2-...") or a .sgvehicle.json / exported library JSON.
  function parseBatch(text) {
    const raw = String(text ?? '').replace(/^\uFEFF/, '').trim();
    const items = [];
    const errors = [];
    const warnings = [];
    if (!raw) return {items, errors: [{line: 0, code: 'empty', reason: 'Paste one or more SGV2-/SGP3- codes or JSON.'}], warnings};
    if (raw.length > MAX_FILE) return {items, errors: [{line: 0, code: 'too_big', reason: 'Input exceeds 1 MB limit.'}], warnings};

    if (raw.startsWith('{')) {
      try {
        const obj = JSON.parse(raw);
        if (obj?.format === FORMAT && obj.v === VERSION && Array.isArray(obj.presets)) {
          obj.presets.forEach((p, idx) => {
            const c = cleanItem(p);
            if (c) items.push(c);
            else errors.push({line: idx + 1, code: 'invalid_entry', reason: 'Skipped invalid preset entry.'});
          });
          return {items, errors, warnings};
        }
        if (obj?.format === 'save-garage-vehicles' && obj.version === 1 && Array.isArray(obj.vehicles)) {
          obj.vehicles.forEach((v, idx) => {
            const codeCandidate = v?.preset || v?.code || '';
            const check = classifyCode(codeCandidate);
            if (check.valid) {
              items.push({
                id: `car:imp_${idx}_${Date.now().toString(36)}`,
                name: cleanText(v.name || `Vehicle ${idx + 1} (${v.model || 'custom'})`, MAX_NAME),
                kind: check.kind,
                prefix: check.prefix,
                code: check.code,
                ...(cleanText(v.notes, 120) ? {note: cleanText(v.notes, 120)} : {}),
                at: Date.now(),
              });
            } else {
              errors.push({line: idx + 1, code: check.kind, reason: check.reason});
            }
          });
          return {items, errors, warnings};
        }
        errors.push({line: 1, code: 'bad_format', reason: 'Unrecognized JSON format.'});
        return {items, errors, warnings};
      } catch {
        errors.push({line: 1, code: 'bad_json', reason: 'Invalid JSON syntax.'});
        return {items, errors, warnings};
      }
    }

    const seen = new Set();
    raw.split(/\r?\n/).forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (SUSPICIOUS.some(re => re.test(trimmed))) {
        warnings.push(`Line ${idx + 1} blocked: Save Garage codes never contain URLs or shell commands.`);
        errors.push({line: idx + 1, code: 'security_blocked', reason: 'Disallowed URL or shell command syntax.'});
        return;
      }
      const pos = trimmed.search(/(SGV[12]|SGP[123])-/i);
      const customName = pos > 0 ? trimmed.slice(0, pos).trim().replace(/[:\-|]+$/g, '').trim() : '';
      const codeStr = pos >= 0 ? trimmed.slice(pos) : trimmed;
      const check = classifyCode(codeStr);
      if (!check.valid) {
        errors.push({line: idx + 1, code: check.kind, reason: check.reason});
        return;
      }
      if (seen.has(check.code)) {
        warnings.push(`Line ${idx + 1} skipped (duplicate code).`);
        return;
      }
      seen.add(check.code);
      items.push({
        id: `car:batch_${idx}_${Date.now().toString(36)}`,
        name: cleanText(customName || `Saved Car ${items.length + 1}`, MAX_NAME),
        kind: check.kind,
        prefix: check.prefix,
        code: check.code,
        at: Date.now(),
      });
    });

    return {items, errors, warnings};
  }

  function importBatch(local, text) {
    const parsed = parseBatch(text);
    if (!parsed.items.length) return {...parsed, added: 0};
    const cur = readSaved(local);
    const have = new Set(cur.map(p => p.code));
    const fresh = parsed.items.filter(p => !have.has(p.code) && (have.add(p.code), true));
    if (fresh.length) writeSaved(local, [...fresh, ...cur].slice(0, MAX_SAVED));
    return {...parsed, added: fresh.length};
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

  function exportCodeList(local) {
    return readSaved(local).map(p => `${p.name}: ${p.code}`).join('\n');
  }

  function renderPanelHtml(local, ic) {
    const icon = typeof ic === 'function' ? ic : () => '';
    const items = readSaved(local);
    const rows = items.length
      ? `<div class="gp-grid">${items.map(p => `<article class="gp-card" data-gp-id="${esc(p.id)}">
          <div class="gp-card-top">
            <strong data-no-i18n>${esc(p.name)}</strong>
            <span class="bp-badge" data-no-i18n>${esc(p.prefix)}</span>
          </div>
          <code class="gp-code" data-no-i18n>${esc(p.code.slice(0, 34))}${p.code.length > 34 ? '...' : ''}</code>
          <div class="gp-card-acts">
            <button type="button" class="btn small primary" data-act="gp-load" data-gp-id="${esc(p.id)}">${icon('car')}<span>Load into Preview</span></button>
            <button type="button" class="btn small quiet" data-act="gp-copy" data-gp-id="${esc(p.id)}" title="Copy vehicle code">${icon('copy')}<span>Copy</span></button>
            <button type="button" class="btn small quiet" data-act="gp-del" data-gp-id="${esc(p.id)}" title="Delete preset">${icon('trash')}<span class="vh">Delete</span></button>
          </div>
        </article>`).join('')}</div>`
      : '<p class="note">No saved vehicle codes yet. Paste one or many <code>SGV2-</code> / <code>SGP3-</code> codes below to build your personal garage pack.</p>';

    return `<section class="gp-shelf" aria-label="Garage Power-Tools">
      <div class="gp-head">
        <div>
          <h4>${icon('wrench')}<span>Garage Power-Tools &amp; Saved Vehicle Pack</span></h4>
          <p class="note">Batch-paste <code>SGV2-</code> / <code>SGV1-</code> / <code>SGP3-</code> codes (one per line, optional <code>Name: SGV2-...</code>) or a <code>.sgvehicle.json</code> pack, then 1-click load any car into Save Garage’s preview.</p>
        </div>
        ${items.length ? `<div class="gp-head-acts">
          <button type="button" class="btn small quiet" data-act="gp-copy-all">${icon('copy')}<span>Copy all (${items.length})</span></button>
          <button type="button" class="btn small quiet" data-act="gp-export">${icon('download')}<span>Export JSON</span></button>
        </div>` : ''}
      </div>
      <div class="gp-import">
        <textarea id="gp-batch-in" class="gp-batch-in" rows="3" spellcheck="false" placeholder="Vice Drift: SGV2-...&#10;Carbon Racer: SGP3-..." data-no-i18n></textarea>
        <div class="row">
          <button type="button" class="btn small" data-act="gp-import">${icon('plus')}<span>Import codes to library</span></button>
        </div>
      </div>
      ${rows}
    </section>`;
  }

  const api = {
    KEY,
    VERSION,
    FORMAT,
    MAX_SAVED,
    classifyCode,
    list,
    findById,
    save,
    remove,
    parseBatch,
    importBatch,
    exportText,
    exportCodeList,
    renderPanelHtml,
  };
  if (typeof window !== 'undefined') window.SGGaragePresets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
