// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Quick Tools: Money Quick Presets & Split Calculator + World & Mood Presets Bar.
// Every value is clamped strictly to the save's own safe spendable maximums and staged cleanly as a draft.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  const MONEY_KINDS = new Set(['bank', 'cash', 'savings', 'stash']);

  const WORLD_MOODS = Object.freeze([
    {id: 'golden-hour', label: 'Vice Golden Hour', detail: '18:30', time: {hour: 18, minute: 30}},
    {id: 'neon-midnight', label: 'Neon Midnight', detail: '23:30', time: {hour: 23, minute: 30}},
    {id: 'beach-noon', label: 'Bright Beach Noon', detail: '12:00', time: {hour: 12, minute: 0}},
    {id: 'foggy-dawn', label: 'Leonida Dawn', detail: '06:00', time: {hour: 6, minute: 0}},
    {id: 'combat-ready', label: 'Full Health + Armour', detail: 'Max vitals', vitals: true},
  ]);

  function clampInt(val, lo, hi) {
    const min = Number.isFinite(lo) ? lo : 0;
    const max = Number.isFinite(hi) ? hi : val;
    return Math.max(min, Math.min(max, Math.round(val)));
  }

  function currentMoneyValue(item, moneyDraft) {
    const key = `${item.inv}:${item.idx}`;
    const dr = moneyDraft && moneyDraft[key];
    return dr && Number.isFinite(dr.newValue) ? dr.newValue : item.value;
  }

  function planMoneyPreset(mode, items, moneyDraft = {}) {
    const editable = (Array.isArray(items) ? items : []).filter(
      x => x && MONEY_KINDS.has(x.kind) && x.inv != null && x.idx != null && Number.isFinite(x.max)
    );
    if (!editable.length) {
      return {ok: false, reason: 'No editable cash or bank balances found in this save.', edits: []};
    }

    const edits = [];
    const pushEdit = (item, targetVal) => {
      const nextVal = clampInt(targetVal, 0, item.max);
      if (nextVal !== item.value || moneyDraft[`${item.inv}:${item.idx}`]) {
        edits.push({inv: item.inv, idx: item.idx, newValue: nextVal});
      }
    };

    if (mode === 'add-1m' || mode === 'add-10m') {
      const delta = mode === 'add-1m' ? 1000000 : 10000000;
      const target = editable.find(x => x.kind === 'bank') || editable.find(x => x.kind === 'cash') || editable[0];
      const cur = currentMoneyValue(target, moneyDraft);
      pushEdit(target, cur + delta);
      return {ok: true, label: mode === 'add-1m' ? '+$1M' : '+$10M', edits};
    }

    if (mode === 'max-safe') {
      for (const item of editable) {
        pushEdit(item, item.max);
      }
      return {ok: true, label: 'Max Safe Cash & Bank', edits};
    }

    if (mode === 'street-25k') {
      for (const item of editable) {
        pushEdit(item, Math.min(25000, item.max));
      }
      return {ok: true, label: 'Street $25K', edits};
    }

    if (mode === 'split-even') {
      const lucia = editable.find(x => x.kind === 'cash' && x.inv === 0);
      const jason = editable.find(x => x.kind === 'cash' && x.inv === 1);
      if (!lucia || !jason) {
        return {
          ok: false,
          reason: 'Both Lucia and Jason need a cash balance in this save to split evenly.',
          edits: [],
        };
      }
      const total = currentMoneyValue(lucia, moneyDraft) + currentMoneyValue(jason, moneyDraft);
      const half = Math.floor(total / 2);
      const rem = total - half;
      pushEdit(lucia, half);
      pushEdit(jason, rem);
      return {ok: true, label: 'Split Cash 50/50', edits};
    }

    return {ok: false, reason: 'Unknown money preset.', edits: []};
  }

  function planWorldMood(moodId, worldData) {
    const mood = WORLD_MOODS.find(m => m.id === moodId);
    if (!mood) return null;
    const patch = {id: mood.id, label: mood.label};
    if (mood.time) {
      patch.time = {
        hour: clampInt(mood.time.hour, 0, 23),
        minute: clampInt(mood.time.minute, 0, 59),
      };
    }
    if (mood.vitals) {
      const maxHp = Number.isFinite(worldData?.healthMax) && worldData.healthMax > 0 ? worldData.healthMax : 100;
      patch.health = maxHp;
      patch.armour = 'full';
    }
    return patch;
  }

  function renderMoneyBarHtml(ic) {
    const icon = typeof ic === 'function' ? ic : () => '';
    return `<section class="qt-bar" aria-label="Quick Money Presets">
      <div class="qt-bar-head">
        <span class="qt-bar-lbl">${icon('cash')}<strong>Quick Presets</strong></span>
        <span class="qt-bar-note">Strictly clamped to each balance’s safe spendable cap.</span>
      </div>
      <div class="qt-pills">
        <button type="button" class="btn small qt-pill" data-act="qt-money" data-qt-mode="add-1m">+$1M Bank</button>
        <button type="button" class="btn small qt-pill" data-act="qt-money" data-qt-mode="add-10m">+$10M Bank</button>
        <button type="button" class="btn small primary qt-pill" data-act="qt-money" data-qt-mode="max-safe">Max All Safe</button>
        <button type="button" class="btn small qt-pill" data-act="qt-money" data-qt-mode="split-even">Split Cash 50/50</button>
        <button type="button" class="btn small quiet qt-pill" data-act="qt-money" data-qt-mode="street-25k">Street $25K</button>
      </div>
    </section>`;
  }

  function renderWorldMoodsHtml(ic) {
    const icon = typeof ic === 'function' ? ic : () => '';
    const pills = WORLD_MOODS.map(m => `<button type="button" class="btn small qt-pill${m.vitals ? ' primary' : ''}" data-act="qt-world" data-qt-mood="${esc(m.id)}">
      <span>${esc(m.label)}</span><small class="qt-pill-sub">${esc(m.detail)}</small>
    </button>`).join('');
    return `<section class="qt-bar" aria-label="World & Mood Presets">
      <div class="qt-bar-head">
        <span class="qt-bar-lbl">${icon('time')}<strong>World &amp; Mood Presets</strong></span>
        <span class="qt-bar-note">Jump to Vice City lighting or top off combat vitals in one click.</span>
      </div>
      <div class="qt-pills">${pills}</div>
    </section>`;
  }

  const api = {WORLD_MOODS, planMoneyPreset, planWorldMood, renderMoneyBarHtml, renderWorldMoodsHtml};
  if (typeof window !== 'undefined') window.SGQuickTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
