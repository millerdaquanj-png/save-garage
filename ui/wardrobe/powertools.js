// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// Wardrobe Power-Tools extension: quick layer-zone strip actions, pin-all/unpin-all, 1-click SG2 code copy,
// batch SG2/SG1/.sgoutfit.json pack import directly into My looks, and bulk SG2 / .sgoutfit.json pack export.
// Runs in the page (mounted by ui/wardrobe/index.js into the Wearing & overlay flow) and in Node tests with no DOM.
export const NAME = 'powertools';
export const ZONES = Object.freeze(['tops', 'bottoms', 'accessories', 'base-only']);
export const GENERIC_LABEL = 'cbe62f7c';
export const BASE_STATE = '44e21c90';

const HEX8 = /^[0-9a-f]{8}$/;
const TOP_PARTS = new Set(['top', 'outer']);
const BOTTOM_PARTS = new Set(['bottom']);
const ACCESSORY_PARTS = new Set(['hat', 'mask', 'accessory', 'neck', 'watch', 'bracelet', 'gloves']);
const ACCESSORY_CATS = new Set(['hats', 'glasses', 'jewellery', 'piercings', 'accessories']);
const BASE_PARTS = new Set(['top', 'outer', 'bottom', 'full', 'feet', 'hair']);
const BASE_CATS = new Set(['tops', 'bottoms', 'full', 'shoes', 'hair', 'under']);
const SUSPICIOUS = [
  /powershell/i,
  /invoke-webrequest/i,
  /\biwr\b/i,
  /\birm\b/i,
  /\bcurl\b/i,
  /\bwget\b/i,
  /\bsh\s+-c\b/i,
  /[;|`$]/,
];

const clone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
const icon = id => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;

// Classify one garment piece using ctx.data.item(id, who) or a test-supplied classifier.
export function classifyPiece(id, who, lookup) {
  const it = typeof lookup === 'function' ? lookup(id, who) : null;
  const part = String(it?.part || '').toLowerCase();
  const cat = String(it?.cat || '').toLowerCase();
  const isHair = Boolean(it?.m3d?.hair || part === 'hair' || cat === 'hair');
  return {part, cat, isHair};
}

// Compute the pieces kept after stripping a body zone. Pinned pieces always stay on unless respectPinned is false.
export function stripByZone(outfit, zone, lookup, {respectPinned = true} = {}) {
  if (!outfit || !Array.isArray(outfit.pieces)) return {next: outfit, removed: []};
  if (!ZONES.includes(zone)) return {next: clone(outfit), removed: []};
  const who = outfit.who || 'lucia';
  const kept = [];
  const removed = [];
  for (const p of outfit.pieces) {
    if (respectPinned && p.pinned) {
      kept.push(clone(p));
      continue;
    }
    const info = classifyPiece(p.id, who, lookup);
    let drop = false;
    if (zone === 'tops') {
      drop = TOP_PARTS.has(info.part) || info.cat === 'tops';
    } else if (zone === 'bottoms') {
      drop = BOTTOM_PARTS.has(info.part) || info.cat === 'bottoms';
    } else if (zone === 'accessories') {
      drop = !info.isHair && (ACCESSORY_PARTS.has(info.part) || ACCESSORY_CATS.has(info.cat));
    } else if (zone === 'base-only') {
      const isBase = info.isHair || BASE_PARTS.has(info.part) || BASE_CATS.has(info.cat);
      drop = !isBase;
    }
    if (drop) removed.push(p.id);
    else kept.push(clone(p));
  }
  return {next: {...clone(outfit), pieces: kept}, removed};
}

// Pin or unpin every worn piece in one step.
export function setAllPinned(outfit, pinned) {
  if (!outfit || !Array.isArray(outfit.pieces)) return {next: outfit, changed: 0};
  const want = Boolean(pinned);
  let changed = 0;
  const pieces = outfit.pieces.map(p => {
    const next = {...clone(p), pinned: want};
    if (Boolean(p.pinned) !== want) changed++;
    return next;
  });
  return {next: {...clone(outfit), pieces}, changed};
}

// Extract and validate one or many SG2/SG1 codes (or a .sgoutfit.json file) from pasted text.
export function parseBatchCodes(text, shareApi) {
  const raw = String(text ?? '').replace(/^\uFEFF/, '').trim();
  const outfits = [];
  const errors = [];
  const warnings = [];
  if (!raw) return {outfits, errors: [{line: 0, text: '', code: 'share_empty', reason: 'Paste one or more SG2 codes or open a .sgoutfit.json file.'}], warnings};
  if (!shareApi) return {outfits, errors: [{line: 0, text: '', code: 'no_share_api', reason: 'Outfit share decoder is unavailable.'}], warnings};

  // Multi-outfit .sgoutfit.json payload
  if (raw.startsWith('{')) {
    try {
      const parsed = shareApi.parseFile(raw);
      parsed.forEach((o, i) => {
        outfits.push({
          sourceLine: i + 1,
          name: o.name || `${o.character === 'jason' ? 'Jason' : 'Lucia'} import ${i + 1}`,
          character: o.character,
          label: o.label,
          flag: o.flag || 0,
          kits: o.kits,
          code: safeEncode(shareApi, o),
        });
      });
      return {outfits, errors, warnings};
    } catch (e) {
      errors.push({line: 1, text: raw.slice(0, 60), code: e?.code || 'share_bad_file', reason: e?.detail || e?.message || 'Invalid outfit file.'});
      return {outfits, errors, warnings};
    }
  }

  // Line-by-line or chat-pasted SG2/SG1 codes (optional "Name: SG2-L-..." format supported)
  const lines = raw.split(/\r?\n/);
  const seenCodes = new Set();
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (SUSPICIOUS.some(re => re.test(trimmed))) {
      warnings.push(`Line ${idx + 1} was blocked: Save Garage share codes never contain shell or PowerShell commands.`);
      errors.push({line: idx + 1, text: trimmed.slice(0, 60), code: 'security_blocked', reason: 'Disallowed command syntax.'});
      return;
    }

    // Pull optional label before the SG code ("Beach Look: SG2-L-...")
    const codePos = trimmed.search(/SG[12]\s*-\s*[LJ]\s*-/i);
    let customName = '';
    if (codePos > 0) {
      customName = trimmed.slice(0, codePos).trim().replace(/[:\-|]+$/g, '').trim().slice(0, 60);
    }

    const fromLink = typeof shareApi.fromLink === 'function' ? shareApi.fromLink(trimmed) : null;
    const candidate = fromLink || trimmed;
    try {
      const decoded = shareApi.decode(candidate);
      const canonical = safeEncode(shareApi, decoded);
      if (canonical && seenCodes.has(canonical)) {
        warnings.push(`Line ${idx + 1} skipped (duplicate outfit code).`);
        return;
      }
      if (canonical) seenCodes.add(canonical);
      outfits.push({
        sourceLine: idx + 1,
        name: customName || `${decoded.character === 'jason' ? 'Jason' : 'Lucia'} look ${outfits.length + 1}`,
        character: decoded.character,
        label: decoded.label,
        flag: decoded.flag || 0,
        kits: decoded.kits,
        code: canonical,
      });
    } catch (e) {
      errors.push({
        line: idx + 1,
        text: trimmed.slice(0, 60),
        code: e?.code || 'share_bad_code',
        reason: e?.code === 'share_checksum' ? 'Checksum mismatch (check for missing characters).' : (e?.detail || e?.code || 'Not a valid outfit code.'),
      });
    }
  });

  return {outfits, errors, warnings};
}

function safeEncode(shareApi, o) {
  try {
    return shareApi.encode(o.character, o.kits, o.label || GENERIC_LABEL, o.flag || 0);
  } catch {
    return '';
  }
}

// Convert a Wardrobe Look (from looks.list('mine')) into kits [[id, state]] + SG2 code + .sgoutfit.json entry.
export function exportLooksPack(looks, shareApi, {who = null} = {}) {
  const filtered = (Array.isArray(looks) ? looks : []).filter(l => {
    if (!l || !l.outfit || !Array.isArray(l.outfit.pieces) || !l.outfit.pieces.length) return false;
    if (who && l.who !== who) return false;
    return l.who === 'lucia' || l.who === 'jason';
  });
  const records = [];
  const codeLines = [];
  for (const l of filtered.slice(0, shareApi?.MAX_OUTFITS || 50)) {
    const kits = l.outfit.pieces
      .filter(p => HEX8.test(p?.id || ''))
      .slice(0, shareApi?.MAX_KITS || 60)
      .map(p => [p.id.toLowerCase(), HEX8.test(p.state || '') ? p.state.toLowerCase() : BASE_STATE]);
    if (!kits.length) continue;
    const label = HEX8.test(l.outfit.label || '') && l.outfit.label !== '00000000' ? l.outfit.label.toLowerCase() : GENERIC_LABEL;
    const flag = Number.isInteger(l.outfit.flag) && l.outfit.flag >= 0 && l.outfit.flag <= 999 ? l.outfit.flag : 0;
    const rec = {character: l.who, label, flag, kits, ...(l.name ? {name: l.name} : {})};
    const code = shareApi ? safeEncode(shareApi, rec) : '';
    records.push({...rec, code});
    if (code) codeLines.push(`${l.name || (l.who === 'jason' ? 'Jason look' : 'Lucia look')}: ${code}`);
  }
  const fileText = records.length && shareApi?.buildFile
    ? shareApi.buildFile(records.map(({code: _c, ...rest}) => rest))
    : '';
  return {count: records.length, records, codeLines, codesText: codeLines.join('\n'), fileText};
}

export function create(ctx = {}) {
  const store = ctx.store, bus = ctx.bus;
  const esc = typeof ctx.esc === 'function' ? ctx.esc : s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const SH = () => (typeof window !== 'undefined' ? window.SGOutfitShare : globalThis.SGOutfitShare) || null;
  const who = () => store?.get().who || 'lucia';
  const draft = w => store?.outfit(w || who()) || {who: w || who(), pieces: []};
  const lookup = (id, w) => { try { return ctx.data?.item?.(id, w) || null; } catch { return null; } };
  const toast = (text, kind = 'info') => bus?.emit('toast', {text, kind});
  const offs = [];

  let barEl = null;
  let dlg = null;
  let activeTab = 'layers';
  let batchText = '';
  let batchResult = null;
  let packCache = null;

  function currentCode(w = who()) {
    try {
      if (typeof ctx.share?.code === 'function') {
        const c = ctx.share.code(w);
        if (c) return c;
      }
    } catch { /* fallback below */ }
    const X = SH(), o = draft(w);
    if (!X || !o?.pieces?.length) return '';
    const kits = o.pieces.filter(p => HEX8.test(p.id || '')).map(p => [p.id, HEX8.test(p.state || '') ? p.state : BASE_STATE]);
    if (!kits.length) return '';
    return safeEncode(X, {character: o.who, label: o.label || GENERIC_LABEL, flag: o.flag || 0, kits});
  }

  function applyZoneStrip(zone) {
    const w = who(), o = draft(w);
    const {next, removed} = stripByZone(o, zone, lookup, {respectPinned: true});
    if (!removed.length) {
      toast('No unpinned pieces matched that layer zone.', 'info');
      return 0;
    }
    if (ctx.builder?.apply) ctx.builder.apply({type: 'load', who: w, outfit: next});
    else store?.commit(next, {who: w, label: `Strip ${zone}`});
    toast(removed.length === 1 ? 'Removed 1 piece.' : `Removed ${removed.length} pieces.`, 'ok');
    drawDialog();
    return removed.length;
  }

  function applyPinAll(pinned) {
    const w = who(), o = draft(w);
    const {next, changed} = setAllPinned(o, pinned);
    if (!changed) {
      toast(pinned ? 'Every worn piece is already pinned.' : 'No pieces are pinned.', 'info');
      return 0;
    }
    if (ctx.builder?.apply) ctx.builder.apply({type: 'load', who: w, outfit: next});
    else store?.commit(next, {who: w, label: pinned ? 'Pin all' : 'Unpin all'});
    toast(pinned ? `Pinned ${changed} pieces.` : `Unpinned ${changed} pieces.`, 'ok');
    drawDialog();
    return changed;
  }

  async function copyText(text, okMsg) {
    if (!text) { toast('Nothing to copy yet.', 'info'); return false; }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        toast(okMsg, 'ok');
        return true;
      }
    } catch { /* fallback */ }
    toast('Clipboard copy unavailable here. Select and copy manually.', 'error');
    return false;
  }

  async function refreshPack() {
    const all = [];
    if (typeof ctx.looks?.list === 'function') {
      for (const w of ['lucia', 'jason']) {
        try {
          const list = await ctx.looks.list('mine', w);
          all.push(...(list || []));
        } catch { /* skip */ }
      }
    }
    packCache = exportLooksPack(all, SH());
    return packCache;
  }

  function saveDecodedToLibrary(items) {
    if (!items.length || typeof ctx.looks?.saveLook !== 'function') return 0;
    let saved = 0;
    for (const o of items) {
      const outfit = {
        who: o.character,
        slot: null,
        label: o.label || GENERIC_LABEL,
        flag: o.flag || 0,
        allowUnwritten: false,
        pieces: o.kits.map(([id, state]) => ({id, state, hidden: false, pinned: false})),
      };
      const id = ctx.looks.saveLook(o.name, {who: o.character, outfit, tags: []});
      if (id) saved++;
    }
    toast(saved === 1 ? 'Saved 1 outfit to My looks.' : `Saved ${saved} outfits to My looks.`, 'ok');
    return saved;
  }

  function wearDecoded(o) {
    if (!o) return false;
    const outfit = {
      who: o.character,
      slot: null,
      label: o.label || GENERIC_LABEL,
      flag: o.flag || 0,
      allowUnwritten: false,
      pieces: o.kits.map(([id, state]) => ({id, state, hidden: false, pinned: false})),
    };
    if (o.character !== who() && store) store.set({who: o.character});
    if (ctx.builder?.apply) ctx.builder.apply({type: 'load', who: o.character, outfit});
    else store?.commit(outfit, {who: o.character, label: 'Wear imported look'});
    toast(`Now wearing "${o.name}".`, 'ok');
    return true;
  }

  function downloadFile(filename, content) {
    if (typeof document === 'undefined' || !content) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], {type: 'application/json'}));
    a.download = filename;
    a.className = 'vh';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(`Saved ${filename} to downloads.`, 'ok');
  }

  function drawBar() {
    if (!barEl) return;
    const o = draft();
    const hasPieces = o.pieces.length > 0;
    const pinnedCount = o.pieces.filter(p => p.pinned).length;
    barEl.innerHTML = `<div class="wdx-pt-bar" role="toolbar" aria-label="Wardrobe power tools">
      <span class="wdx-pt-label">${icon('wrench')}<span>Power tools</span></span>
      <button type="button" class="btn small quiet" data-wdx-pt="strip:tops" ${hasPieces ? '' : 'disabled'} title="Remove top and outer layers (keeps pinned pieces)">${icon('shirt')}<span>Strip tops</span></button>
      <button type="button" class="btn small quiet" data-wdx-pt="strip:bottoms" ${hasPieces ? '' : 'disabled'} title="Remove bottoms (keeps pinned pieces)">${icon('pants')}<span>Strip bottoms</span></button>
      <button type="button" class="btn small quiet" data-wdx-pt="strip:accessories" ${hasPieces ? '' : 'disabled'} title="Remove hats, glasses, jewellery and gloves">${icon('gem')}<span>Strip accessories</span></button>
      <button type="button" class="btn small quiet" data-wdx-pt="${pinnedCount === o.pieces.length && hasPieces ? 'unpin-all' : 'pin-all'}" ${hasPieces ? '' : 'disabled'} title="Toggle pin on all worn pieces">${icon('pin')}<span>${pinnedCount === o.pieces.length && hasPieces ? 'Unpin all' : 'Pin all'}</span></button>
      <button type="button" class="btn small quiet" data-wdx-pt="copy-sg2" ${hasPieces ? '' : 'disabled'} title="Copy this look's SG2 share code">${icon('copy')}<span>Copy SG2</span></button>
      <button type="button" class="btn small" data-wdx-pt="open:import" title="Open batch SG2 importer and pack manager">${icon('sparkles')}<span>SG2 Manager</span></button>
    </div>`;
  }

  function tabBodyHtml() {
    const w = who(), o = draft(w), c = currentCode(w);
    if (activeTab === 'layers') {
      const pinned = o.pieces.filter(p => p.pinned).length;
      const hidden = o.pieces.filter(p => p.hidden).length;
      return `<div class="wdx-pt-sec">
        <p class="wdx-pt-meta">Active character: <strong>${w === 'jason' ? 'Jason' : 'Lucia'}</strong> · ${o.pieces.length} worn · ${pinned} pinned · ${hidden} hidden</p>
        <div class="wdx-pt-grid">
          <button type="button" class="btn small" data-wdx-pt="strip:tops" ${o.pieces.length ? '' : 'disabled'}>${icon('shirt')}<span>Strip tops &amp; outer</span></button>
          <button type="button" class="btn small" data-wdx-pt="strip:bottoms" ${o.pieces.length ? '' : 'disabled'}>${icon('pants')}<span>Strip bottoms</span></button>
          <button type="button" class="btn small" data-wdx-pt="strip:accessories" ${o.pieces.length ? '' : 'disabled'}>${icon('gem')}<span>Strip accessories</span></button>
          <button type="button" class="btn small" data-wdx-pt="strip:base-only" ${o.pieces.length ? '' : 'disabled'}>${icon('hanger')}<span>Keep base clothes only</span></button>
          <button type="button" class="btn small quiet" data-wdx-pt="pin-all" ${o.pieces.length ? '' : 'disabled'}>${icon('pin')}<span>Pin all pieces</span></button>
          <button type="button" class="btn small quiet" data-wdx-pt="unpin-all" ${pinned ? '' : 'disabled'}>${icon('pin')}<span>Unpin all pieces</span></button>
        </div>
        <div class="wdx-pt-codebox">
          <label class="wdx-pt-field"><span>Current outfit SG2 code</span><input type="text" readonly value="${esc(c)}" placeholder="Put on at least 1 piece to generate an SG2 code" data-no-i18n></label>
          <button type="button" class="btn small primary" data-wdx-pt="copy-sg2" ${c ? '' : 'disabled'}>${icon('copy')}<span>Copy SG2 code</span></button>
        </div>
      </div>`;
    }

    if (activeTab === 'import') {
      const res = batchResult;
      const listHtml = res?.outfits?.length
        ? `<ul class="wdx-pt-list">${res.outfits.map((it, idx) => `<li class="wdx-pt-row">
            <span class="wdx-pt-row-info"><strong data-no-i18n>${esc(it.name)}</strong> <span class="wdx-pt-pill">${it.character === 'jason' ? 'Jason' : 'Lucia'}</span> <span class="wdx-pt-pill">${it.kits.length} pieces</span></span>
            <span class="wdx-pt-row-acts"><button type="button" class="btn small quiet" data-wdx-pt="wear-one" data-wdx-pt-idx="${idx}">Wear</button><button type="button" class="btn small" data-wdx-pt="save-one" data-wdx-pt-idx="${idx}">Save</button></span>
          </li>`).join('')}</ul>`
        : '';
      const errHtml = res?.errors?.length
        ? `<div class="wdx-pt-errs">${res.errors.map(e => `<p>Line ${e.line}: ${esc(e.reason)}</p>`).join('')}</div>`
        : '';
      const warnHtml = res?.warnings?.length
        ? `<div class="wdx-pt-warns">${res.warnings.map(msg => `<p>${esc(msg)}</p>`).join('')}</div>`
        : '';
      return `<div class="wdx-pt-sec">
        <p class="wdx-pt-note">Paste one or many <code>SG2-L-...</code> / <code>SG2-J-...</code> codes (one per line, optionally prefixed with <code>Look Name: SG2-...</code>) or drop a <code>.sgoutfit.json</code> pack.</p>
        <label class="wdx-pt-field"><span class="vh">Paste SG2 codes or outfit file JSON</span><textarea rows="5" spellcheck="false" placeholder="Beach Outfit: SG2-L-...&#10;Night Look: SG2-J-..." data-wdx-pt-input data-no-i18n>${esc(batchText)}</textarea></label>
        <div class="wdx-pt-acts">
          <button type="button" class="btn small primary" data-wdx-pt="parse-batch">${icon('search')}<span>Decode codes</span></button>
          <button type="button" class="btn small" data-wdx-pt="load-streetwear">${icon('shirt')}<span>Load Streetwear Pack</span></button>
          <label class="btn small quiet">${icon('upload')}<span>Open .sgoutfit.json</span><input type="file" accept=".json,.sgoutfit.json,application/json" class="vh" data-wdx-pt-file></label>
          ${res?.outfits?.length ? `<button type="button" class="btn small primary" data-wdx-pt="save-all">${icon('plus')}<span>Save all (${res.outfits.length}) to My looks</span></button>` : ''}
        </div>
        ${warnHtml}${errHtml}${listHtml}
      </div>`;
    }

    // Export pack tab
    const pack = packCache || {count: 0, codesText: '', fileText: ''};
    return `<div class="wdx-pt-sec">
      <p class="wdx-pt-note">Export all saved looks in <strong>My looks</strong> (Lucia and Jason) as a single <code>.sgoutfit.json</code> pack or a copy-ready list of <code>SG2-</code> codes.</p>
      <p class="wdx-pt-meta">Found <strong>${pack.count}</strong> saved look(s) ready to export.</p>
      <div class="wdx-pt-acts">
        <button type="button" class="btn small primary" data-wdx-pt="dl-pack" ${pack.count ? '' : 'disabled'}>${icon('download')}<span>Download .sgoutfit.json pack</span></button>
        <button type="button" class="btn small" data-wdx-pt="copy-pack" ${pack.codesText ? '' : 'disabled'}>${icon('copy')}<span>Copy all SG2 codes</span></button>
      </div>
      ${pack.codesText ? `<label class="wdx-pt-field"><span>SG2 codes preview</span><textarea rows="5" readonly spellcheck="false" data-no-i18n>${esc(pack.codesText)}</textarea></label>` : ''}
    </div>`;
  }

  function drawDialog() {
    if (!dlg || !dlg.open) return;
    dlg.innerHTML = `<div class="wdx-pt-dlg-in">
      <header class="wdx-pt-head">
        <h2 id="wdx-pt-h">${icon('wrench')}<span>Wardrobe Power-Tools</span></h2>
        <button type="button" class="btn small quiet" data-wdx-pt="close">${icon('x')}<span>Close</span></button>
      </header>
      <div class="wdx-pt-tabs" role="tablist" aria-label="Power-tool tabs">
        <button type="button" class="wdx-pt-tab" role="tab" aria-selected="${activeTab === 'layers'}" data-wdx-pt="tab:layers">Layer &amp; Slot Tools</button>
        <button type="button" class="wdx-pt-tab" role="tab" aria-selected="${activeTab === 'import'}" data-wdx-pt="tab:import">Batch SG2 Importer</button>
        <button type="button" class="wdx-pt-tab" role="tab" aria-selected="${activeTab === 'export'}" data-wdx-pt="tab:export">Export My Looks Pack</button>
      </div>
      ${tabBodyHtml()}
    </div>`;
  }

  async function openDialog(tab = 'layers') {
    activeTab = tab;
    if (!dlg && typeof document !== 'undefined') {
      dlg = document.createElement('dialog');
      dlg.className = 'wdx-dlg wdx-pt-dlg';
      dlg.setAttribute('aria-labelledby', 'wdx-pt-h');
      dlg.addEventListener('click', onDialogClick);
      dlg.addEventListener('input', onDialogInput);
      dlg.addEventListener('change', onDialogChange);
      (ctx.region?.('overlay') || ctx.root)?.append(dlg);
    }
    if (!dlg) return;
    if (tab === 'export') await refreshPack();
    if (!dlg.open) {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    }
    drawDialog();
  }

  function onDialogInput(e) {
    if (e.target.dataset?.wdxPtInput !== undefined) batchText = e.target.value;
  }

  function onDialogChange(e) {
    const f = e.target.dataset?.wdxPtFile !== undefined ? e.target.files?.[0] : null;
    if (!f) return;
    e.target.value = '';
    f.text().then(text => {
      batchText = text;
      batchResult = parseBatchCodes(batchText, SH());
      drawDialog();
    }, () => toast('Could not read that file.', 'error'));
  }

  async function handleAction(act, el) {
    if (!act) return;
    if (act === 'close') { dlg?.close(); return; }
    if (act.startsWith('open:')) { await openDialog(act.slice(5)); return; }
    if (act.startsWith('tab:')) {
      activeTab = act.slice(4);
      if (activeTab === 'export') await refreshPack();
      drawDialog();
      return;
    }
    if (act.startsWith('strip:')) { applyZoneStrip(act.slice(6)); return; }
    if (act === 'pin-all') { applyPinAll(true); return; }
    if (act === 'unpin-all') { applyPinAll(false); return; }
    if (act === 'copy-sg2') { await copyText(currentCode(), 'SG2 outfit code copied.'); return; }
    if (act === 'load-streetwear') {
      const pack = (typeof window !== 'undefined' && window.SGCharStudio?.STREETWEAR_PACK) || [];
      if (!pack.length) { toast('Streetwear pack unavailable.', 'error'); return; }
      batchText = pack.map(x => `${x.name}: ${x.code}`).join('\n');
      batchResult = parseBatchCodes(batchText, SH());
      drawDialog();
      toast(`Loaded ${batchResult.outfits.length} Streetwear outfits. Click Wear or Save all.`, 'ok');
      return;
    }
    if (act === 'parse-batch') { batchResult = parseBatchCodes(batchText, SH()); drawDialog(); return; }
    if (act === 'save-all') {
      if (batchResult?.outfits?.length) {
        saveDecodedToLibrary(batchResult.outfits);
        await refreshPack();
        drawDialog();
      }
      return;
    }
    if (act === 'save-one') {
      const idx = Number(el?.dataset?.wdxPtIdx);
      const item = batchResult?.outfits?.[idx];
      if (item) saveDecodedToLibrary([item]);
      return;
    }
    if (act === 'wear-one') {
      const idx = Number(el?.dataset?.wdxPtIdx);
      const item = batchResult?.outfits?.[idx];
      if (item) { wearDecoded(item); dlg?.close(); }
      return;
    }
    if (act === 'dl-pack') {
      const pack = await refreshPack();
      if (pack.fileText) downloadFile(`save-garage-looks-${new Date().toISOString().slice(0, 10)}.sgoutfit.json`, pack.fileText);
      return;
    }
    if (act === 'copy-pack') {
      const pack = await refreshPack();
      await copyText(pack.codesText, `Copied ${pack.count} SG2 code(s).`);
    }
  }

  function onDialogClick(e) {
    if (e.target === dlg) { dlg.close(); return; }
    const b = e.target.closest?.('[data-wdx-pt]');
    if (b && !b.disabled) handleAction(b.dataset.wdxPt, b);
  }

  function onBarClick(e) {
    const b = e.target.closest?.('[data-wdx-pt]');
    if (b && !b.disabled) handleAction(b.dataset.wdxPt, b);
  }

  function mount(wearingRegion) {
    if (wearingRegion && typeof document !== 'undefined') {
      ctx.css?.('powertools.css');
      barEl = document.createElement('div');
      barEl.className = 'wdx-pt-wrap';
      barEl.addEventListener('click', onBarClick);
      wearingRegion.prepend(barEl);
      offs.push(() => { barEl?.removeEventListener('click', onBarClick); barEl?.remove(); barEl = null; });
      drawBar();
    }
    if (bus) {
      offs.push(bus.on('outfit:change', () => { drawBar(); drawDialog(); }));
      offs.push(bus.on('char:change', () => { drawBar(); drawDialog(); }));
    }
  }

  function dispose() {
    for (const f of offs.splice(0)) { try { f(); } catch { /* gone */ } }
    if (dlg) { try { dlg.close(); } catch { /* gone */ } dlg.remove(); dlg = null; }
  }

  return {
    mount,
    dispose,
    openDialog,
    applyZoneStrip,
    applyPinAll,
    currentCode,
    parseBatch: text => parseBatchCodes(text, SH()),
    exportPack: refreshPack,
  };
}
