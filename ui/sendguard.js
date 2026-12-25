// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Pre-Transfer Diff Summary, 1-click SHA-256 Snapshot Archive, and Smart PS5 Anti-CE-120064-3 Guard for Step 6 (Send back).
// Runs in the browser (window.SGSendGuard) and in Node tests with no DOM touched at import time.
(() => {
  const KEY = 'sg-send-guard-v1';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  const CHECKS = Object.freeze([
    {
      id: 'gameClosed',
      title: 'GTA VI is completely closed on PS5',
      detail: 'Press PS button, highlight Grand Theft Auto VI, press Options, and choose Close Game.',
    },
    {
      id: 'autoSyncOff',
      title: 'PS Plus Auto-Sync for GTA VI is turned OFF',
      detail: 'Settings > Saved Data and Game/App Settings > Saved Data (PS5) > Sync Saved Data > Auto-Sync Saved Data.',
    },
    {
      id: 'consoleDeleted',
      title: 'Old GTA VI save deleted from PS5 Console Storage',
      detail: 'Required so the PS5 does not stop at File 0 of N with error CE-120064-3.',
    },
  ]);

  function readState(storage) {
    let parsed = null;
    try { parsed = JSON.parse(storage?.getItem(KEY) || 'null'); } catch { parsed = null; }
    const out = {gameClosed: false, autoSyncOff: false, consoleDeleted: false, lastSnapshot: null};
    if (!parsed || typeof parsed !== 'object') return out;
    out.gameClosed = Boolean(parsed.gameClosed);
    out.autoSyncOff = Boolean(parsed.autoSyncOff);
    out.consoleDeleted = Boolean(parsed.consoleDeleted);
    if (parsed.lastSnapshot && typeof parsed.lastSnapshot === 'object' && parsed.lastSnapshot.id) {
      out.lastSnapshot = {
        id: String(parsed.lastSnapshot.id).slice(0, 80),
        fileCount: Number(parsed.lastSnapshot.fileCount) || 0,
        createdAt: String(parsed.lastSnapshot.createdAt || '').slice(0, 40),
      };
    }
    return out;
  }

  function writeState(storage, next) {
    if (!storage) return false;
    try {
      storage.setItem(KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  function toggleCheck(storage, id) {
    if (!CHECKS.some(c => c.id === id)) return readState(storage);
    const cur = readState(storage);
    cur[id] = !cur[id];
    writeState(storage, cur);
    return cur;
  }

  function recordSnapshot(storage, snap) {
    const cur = readState(storage);
    cur.lastSnapshot = {
      id: String(snap?.id || ''),
      fileCount: Number(snap?.fileCount) || 0,
      createdAt: String(snap?.createdAt || new Date().toISOString()),
    };
    writeState(storage, cur);
    return cur;
  }

  // Summarize all modified save slots and edit highlights from Save Garage's live state.
  function summarizeDiff(st, editedSlots) {
    const slots = Array.isArray(editedSlots) && editedSlots.length
      ? editedSlots
      : (Array.isArray(st?.slots) ? st.slots.filter(x => x && x.modified) : []);

    const items = slots.map(slot => {
      const tags = [];
      const summary = Array.isArray(slot.summary) ? slot.summary : (typeof slot.summary === 'string' && slot.summary ? [slot.summary] : []);
      if (slot.recovered) tags.push('Recovered file');
      if (slot.cloudRisk) tags.push('Local-only (keep Auto-Sync off)');
      if (slot.edits && typeof slot.edits === 'object') {
        for (const k of Object.keys(slot.edits)) {
          if (slot.edits[k]) tags.push(k);
        }
      }
      return {
        file: String(slot.file || 'Unknown slot'),
        title: String(slot.title || slot.label || slot.file || 'Story Save'),
        tags: [...new Set(tags)],
        summary: summary.map(x => String(x)).slice(0, 6),
      };
    });

    const consoleName = st?.console?.name || 'PS5';
    const netMode = st?.console?.sendIpv4 ? 'IPv4 fallback' : 'Native LAN';
    const backupOk = st?.backupReady === true;

    return {
      modifiedCount: items.length,
      items,
      consoleName,
      netMode,
      backupOk,
    };
  }

  function readiness(st, guardState) {
    const allChecked = CHECKS.every(c => Boolean(guardState[c.id]));
    const backupOk = st?.backupReady === true || Boolean(guardState.lastSnapshot);
    const ready = allChecked && backupOk;
    const missing = [];
    if (!backupOk) missing.push('Verify or create a local backup snapshot');
    for (const c of CHECKS) if (!guardState[c.id]) missing.push(c.title);
    return {ready, allChecked, backupOk, missing};
  }

  function renderHtml(storage, st, editedSlots, ic) {
    const icon = typeof ic === 'function' ? ic : () => '';
    const state = readState(storage);
    const diff = summarizeDiff(st, editedSlots);
    const status = readiness(st, state);

    const slotRows = diff.items.length
      ? `<ul class="sg-diff-list">${diff.items.map(item => `<li class="sg-diff-item">
          <div class="sg-diff-head">
            <strong data-no-i18n>${esc(item.title)}</strong>
            <span class="sg-guard-pill" data-no-i18n>${esc(item.file)}</span>
          </div>
          ${item.summary.length ? `<p class="sg-diff-sub">${item.summary.map(esc).join(' · ')}</p>` : ''}
          ${item.tags.length ? `<div class="sg-diff-tags">${item.tags.map(t => `<span class="sg-guard-pill">${esc(t)}</span>`).join('')}</div>` : ''}
        </li>`).join('')}</ul>`
      : '<p class="note">Modified save summary will appear here once edits are saved.</p>';

    const snapText = state.lastSnapshot
      ? `Archived snapshot ${state.lastSnapshot.id} (${state.lastSnapshot.fileCount} files)`
      : (diff.backupOk ? 'Save Garage original backup verified' : 'No extra snapshot archived yet');

    const checklistHtml = CHECKS.map(c => {
      const checked = Boolean(state[c.id]);
      return `<label class="sg-guard-check${checked ? ' is-done' : ''}">
        <input type="checkbox" data-act="sg-guard-toggle" data-guard-id="${c.id}" ${checked ? 'checked' : ''}>
        <span class="sg-guard-ctext"><strong>${esc(c.title)}</strong><small>${esc(c.detail)}</small></span>
      </label>`;
    }).join('');

    return `<section class="sg-guard-card" aria-label="Pre-Transfer Diff and PS5 Guard">
      <div class="sg-guard-top">
        <div class="sg-guard-title">
          <h4>${icon('check-circle')}<span>Pre-Transfer Diff &amp; PS5 Guard</span></h4>
          <span class="sg-guard-verdict ${status.ready ? 'is-ready' : 'is-warn'}">${status.ready ? 'Ready for PS5 Transfer' : `${status.missing.length} check(s) remaining`}</span>
        </div>
        <div class="sg-guard-pills">
          <span class="sg-guard-pill" data-no-i18n>${icon('console')}<span>${esc(diff.consoleName)}</span></span>
          <span class="sg-guard-pill">${icon('world')}<span>${esc(diff.netMode)}</span></span>
          <span class="sg-guard-pill">${icon('save')}<span>${diff.modifiedCount} modified slot(s)</span></span>
        </div>
      </div>

      <div class="sg-guard-cols">
        <div class="sg-guard-col">
          <h5>Outgoing Save Changes</h5>
          ${slotRows}
          <div class="sg-guard-snap">
            <button type="button" class="btn small" data-act="sg-guard-snapshot">${icon('download')}<span>Archive SHA-256 Snapshot</span></button>
            <button type="button" class="btn small quiet" data-act="sg-guard-vault">${icon('folder')}<span>Open Snapshot Vault</span></button>
            <span class="note" data-no-i18n>${esc(snapText)}</span>
          </div>
        </div>
        <div class="sg-guard-col">
          <h5>Anti-CE-120064-3 Checklist</h5>
          <div class="sg-guard-checks">${checklistHtml}</div>
        </div>
      </div>
    </section>`;
  }

  const api = {
    KEY,
    CHECKS,
    readState,
    toggleCheck,
    recordSnapshot,
    summarizeDiff,
    readiness,
    renderHtml,
  };
  if (typeof window !== 'undefined') window.SGSendGuard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
