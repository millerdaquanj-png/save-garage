// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Snapshot Vault & 1-Click Rollback Manager: browse, label, verify SHA-256, and restore local Save Garage snapshots.
// Runs in the browser (window.SGSnapshots) and in Node tests with no DOM touched at import time.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const fmtBytes = b => {
    const n = Number(b) || 0;
    if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
    if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${n} B`;
  };

  function renderListHtml(snapshots, verifyMap = {}) {
    const list = Array.isArray(snapshots) ? snapshots : [];
    if (!list.length) {
      return '<p class="note">No archived SHA-256 snapshots yet. Create one below before modifying or deleting saves on your PS5.</p>';
    }
    return `<ul class="sv-list">${list.map(s => {
      const v = verifyMap[s.id];
      const badge = v
        ? (v.valid
          ? `<span class="sg-guard-verdict is-ready">SHA-256 OK (${v.checkedFiles})</span>`
          : `<span class="sg-guard-verdict is-warn">Integrity issue</span>`)
        : '';
      return `<li class="sv-row" data-sv-id="${esc(s.id)}">
        <div class="sv-row-main">
          <div class="sv-row-top">
            <strong data-no-i18n>${esc(s.label || s.id)}</strong>
            <span class="sg-guard-pill" data-no-i18n>${s.fileCount} files · ${fmtBytes(s.totalBytes)}</span>
            ${badge}
          </div>
          <p class="sv-row-sub" data-no-i18n>${esc(s.id)} · ${esc(s.createdAt || '')}${s.notes ? ` · ${esc(s.notes)}` : ''}</p>
        </div>
        <div class="sv-row-acts">
          <button type="button" class="btn small quiet" data-sv-act="verify" data-sv-id="${esc(s.id)}">Verify</button>
          <button type="button" class="btn small quiet" data-sv-act="label" data-sv-id="${esc(s.id)}">Label</button>
          <button type="button" class="btn small primary" data-sv-act="restore" data-sv-id="${esc(s.id)}">Restore</button>
        </div>
      </li>`;
    }).join('')}</ul>`;
  }

  let dlg = null;
  let hostApi = null;
  let hostToast = null;
  let hostRefresh = null;
  let snaps = [];
  let verifyMap = {};
  let editingId = null;

  function draw() {
    if (!dlg || !dlg.open) return;
    const editSnap = editingId ? snaps.find(s => s.id === editingId) : null;
    const editForm = editSnap
      ? `<form class="sv-edit" data-sv-form="note">
          <input type="hidden" name="id" value="${esc(editSnap.id)}">
          <input type="text" name="label" maxlength="80" placeholder="Label (e.g. Before Jason bulk)" value="${esc(editSnap.label || '')}" data-no-i18n>
          <input type="text" name="notes" maxlength="240" placeholder="Optional notes" value="${esc(editSnap.notes || '')}" data-no-i18n>
          <div class="row"><button type="submit" class="btn small primary">Save note</button><button type="button" class="btn small quiet" data-sv-act="cancel-edit">Cancel</button></div>
        </form>`
      : '';
    dlg.innerHTML = `<div class="sv-dlg-in">
      <header class="sv-head">
        <div>
          <h3 id="sv-title">Snapshot Vault</h3>
          <p class="note">SHA-256 verified local snapshots of your Save Garage sessions. Restoring automatically creates a pre-restore safety snapshot first.</p>
        </div>
        <button type="button" class="btn small quiet" data-sv-act="close">Close</button>
      </header>
      <form class="sv-new" data-sv-form="create">
        <input type="text" name="label" maxlength="80" placeholder="New snapshot label (e.g. Clean before Lucia edit)" data-no-i18n>
        <button type="submit" class="btn small primary">Archive Snapshot Now</button>
      </form>
      ${editForm}
      <div class="sv-body">${renderListHtml(snaps, verifyMap)}</div>
    </div>`;
  }

  async function reload() {
    if (!hostApi) return;
    try {
      const r = await hostApi('/api/local-snapshots');
      snaps = Array.isArray(r?.snapshots) ? r.snapshots : [];
    } catch {
      snaps = [];
    }
    draw();
  }

  async function onClick(e) {
    if (e.target === dlg) { dlg.close(); return; }
    const b = e.target.closest?.('[data-sv-act]');
    if (!b || !hostApi) return;
    const act = b.dataset.svAct;
    const id = b.dataset.svId;
    if (act === 'close') { dlg.close(); return; }
    if (act === 'cancel-edit') { editingId = null; draw(); return; }
    if (act === 'label') { editingId = id; draw(); return; }
    if (act === 'verify') {
      try {
        const res = await hostApi('/api/local-snapshot-verify', {id});
        verifyMap[id] = res;
        draw();
        hostToast?.(res.valid ? `Verified ${res.checkedFiles} files (SHA-256 intact).` : 'Snapshot integrity check found missing or modified files.', res.valid ? 'ok' : 'error');
      } catch (err) {
        hostToast?.(`Verify failed: ${err?.message || 'error'}`, 'error');
      }
      return;
    }
    if (act === 'restore') {
      try {
        const res = await hostApi('/api/local-snapshot-restore', {id});
        if (res?.ok) {
          hostToast?.(`Restored ${res.restoredFiles} files (safety snapshot saved).`, 'ok');
          await reload();
          await hostRefresh?.();
        }
      } catch (err) {
        hostToast?.(`Restore failed: ${err?.message || 'open an active session first'}`, 'error');
      }
    }
  }

  async function onSubmit(e) {
    const f = e.target;
    if (!f?.dataset?.svForm || !hostApi) return;
    e.preventDefault();
    const kind = f.dataset.svForm;
    const fd = new FormData(f);
    if (kind === 'create') {
      try {
        const res = await hostApi('/api/local-snapshot', {label: String(fd.get('label') || '').trim()});
        if (res?.ok) {
          hostToast?.(`Archived snapshot (${res.fileCount} files).`, 'ok');
          await reload();
        }
      } catch (err) {
        hostToast?.(`Snapshot failed: ${err?.message || 'open a save session first'}`, 'error');
      }
      return;
    }
    if (kind === 'note') {
      try {
        await hostApi('/api/local-snapshot-note', {
          id: String(fd.get('id') || ''),
          label: String(fd.get('label') || '').trim(),
          notes: String(fd.get('notes') || '').trim(),
        });
        editingId = null;
        hostToast?.('Snapshot note updated.', 'ok');
        await reload();
      } catch (err) {
        hostToast?.(`Could not save note: ${err?.message || 'error'}`, 'error');
      }
    }
  }

  async function openVault({api, toast, onRestore} = {}) {
    if (api) hostApi = api;
    if (toast) hostToast = toast;
    if (onRestore) hostRefresh = onRestore;
    if (!dlg && typeof document !== 'undefined') {
      dlg = document.createElement('dialog');
      dlg.className = 'sv-dlg';
      dlg.setAttribute('aria-labelledby', 'sv-title');
      dlg.addEventListener('click', onClick);
      dlg.addEventListener('submit', onSubmit);
      document.body.append(dlg);
    }
    if (!dlg) return;
    if (!dlg.open) {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    }
    draw();
    await reload();
  }

  const api = {fmtBytes, renderListHtml, openVault};
  if (typeof window !== 'undefined') window.SGSnapshots = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
