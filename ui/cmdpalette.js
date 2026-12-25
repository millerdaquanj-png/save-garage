// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Apple Spotlight-Style Command Palette (Cmd+K / Ctrl+K): instant keyboard search across screens,
// Body Presets, Playstyle Profiles, Snapshot Vault, Favorite Teleport Spots, and Wardrobe Power-Tools.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  function scoreCommand(cmd, tokens) {
    if (!tokens.length) return 1;
    const title = String(cmd.title || '').toLowerCase();
    const hay = `${title} ${cmd.subtitle || ''} ${cmd.group || ''} ${cmd.keywords || ''}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (!hay.includes(tok)) return 0;
      if (title.startsWith(tok)) score += 10;
      else if (title.includes(tok)) score += 5;
      else score += 2;
    }
    return score;
  }

  function filterCommands(commands, query) {
    const tokens = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = Array.isArray(commands) ? commands : [];
    const scored = [];
    for (const cmd of list) {
      const s = scoreCommand(cmd, tokens);
      if (s > 0) scored.push({cmd, score: s});
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 24).map(x => x.cmd);
  }

  let dlg = null;
  let provider = null;
  let query = '';
  let activeIdx = 0;
  let visible = [];
  let keyBound = false;

  function drawList() {
    if (!dlg || !dlg.open) return;
    const listEl = dlg.querySelector('[data-cmd-list]');
    if (!listEl) return;
    const all = typeof provider === 'function' ? provider() : [];
    visible = filterCommands(all, query);
    if (activeIdx >= visible.length) activeIdx = Math.max(0, visible.length - 1);
    if (!visible.length) {
      listEl.innerHTML = '<li class="cmd-empty">No matching command. Try "shredded", "snapshot", "playstyle", "teleport", or "send".</li>';
      return;
    }
    listEl.innerHTML = visible.map((c, i) => `<li class="cmd-item${i === activeIdx ? ' is-active' : ''}" role="option" aria-selected="${i === activeIdx}" data-cmd-idx="${i}">
      <div class="cmd-item-main">
        <strong data-no-i18n>${esc(c.title)}</strong>
        ${c.subtitle ? `<small data-no-i18n>${esc(c.subtitle)}</small>` : ''}
      </div>
      <span class="bp-badge">${esc(c.group || 'Action')}</span>
    </li>`).join('');
  }

  function runAt(idx) {
    const item = visible[idx];
    if (!item || typeof item.run !== 'function') return;
    dlg?.close();
    item.run();
  }

  function open() {
    if (typeof document === 'undefined') return;
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'cmd-dlg';
      dlg.setAttribute('aria-label', 'Command Palette');
      dlg.innerHTML = `<div class="cmd-in">
        <div class="cmd-top">
          <input type="search" class="cmd-input" data-cmd-input placeholder="Type a command, preset, or screen..." autocomplete="off" spellcheck="false" data-no-i18n>
          <kbd class="cmd-kbd">ESC</kbd>
        </div>
        <ul class="cmd-list" role="listbox" data-cmd-list></ul>
        <footer class="cmd-foot"><span>Use Up/Down arrows and Enter to run</span><span>Cmd+K / Ctrl+K</span></footer>
      </div>`;
      dlg.addEventListener('click', e => {
        if (e.target === dlg) { dlg.close(); return; }
        const row = e.target.closest?.('[data-cmd-idx]');
        if (row) runAt(Number(row.dataset.cmdIdx));
      });
      dlg.addEventListener('input', e => {
        if (e.target.dataset?.cmdInput === undefined) return;
        query = e.target.value;
        activeIdx = 0;
        drawList();
      });
      dlg.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (visible.length) { activeIdx = (activeIdx + 1) % visible.length; drawList(); }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (visible.length) { activeIdx = (activeIdx - 1 + visible.length) % visible.length; drawList(); }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          runAt(activeIdx);
        }
      });
      document.body.append(dlg);
    }
    query = '';
    activeIdx = 0;
    const inp = dlg.querySelector('[data-cmd-input]');
    if (inp) inp.value = '';
    if (!dlg.open) {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    }
    drawList();
    inp?.focus();
  }

  function init(getCommands) {
    provider = getCommands;
    if (typeof window === 'undefined' || keyBound) return;
    keyBound = true;
    window.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dlg?.open) dlg.close();
        else open();
      }
    });
  }

  const api = {filterCommands, init, open};
  if (typeof window !== 'undefined') window.SGCommandPalette = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
