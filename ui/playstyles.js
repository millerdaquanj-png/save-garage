// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Full-Save Playstyle Profiles: 1-click multi-tab macro presets (Money + Ammo + Stats + Optional Body Presets).
// Nothing writes to disk until the user clicks Save edits; every value is clamped to the save's own field limits.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  const PROFILES = Object.freeze([
    {
      id: 'billionaire',
      name: 'Billionaire Free-Roam',
      tagline: 'Max safe cash & bank, full ammo, and maxed character stats',
      moneyTarget: 'max',
      ammoRatio: 1.0,
      statRatio: 1.0,
      bodyPresets: null,
    },
    {
      id: 'heist-ready',
      name: 'Heist Ready',
      tagline: '$25M bankroll, full ammo, maxed stats, plus Shredded Jason & Fit Lucia',
      moneyTarget: 25000000,
      ammoRatio: 1.0,
      statRatio: 1.0,
      bodyPresets: {jason: 'builtin:jason-shredded', lucia: 'builtin:lucia-fighter'},
    },
    {
      id: 'street-hustler',
      name: 'Street Hustler',
      tagline: '$250K starter bankroll, full ammo, and 75% athletic stats',
      moneyTarget: 250000,
      ammoRatio: 1.0,
      statRatio: 0.75,
      bodyPresets: null,
    },
    {
      id: 'clean-challenge',
      name: 'Clean Challenge Run',
      tagline: 'Modest $25K cash while keeping your unlocked wardrobe and cars',
      moneyTarget: 25000,
      ammoRatio: null,
      statRatio: null,
      bodyPresets: null,
    },
  ]);

  function clampInt(val, min, max) {
    const lo = Number.isFinite(min) ? min : 0;
    const hi = Number.isFinite(max) ? max : val;
    return Math.max(lo, Math.min(hi, Math.round(val)));
  }

  // Build exact Save Garage draft edits for a given profile and opened slot object.
  function planProfile(profileId, slot) {
    const profile = PROFILES.find(p => p.id === profileId);
    if (!profile || !slot) return null;

    const moneyEdits = [];
    const editableKinds = new Set(['bank', 'cash', 'savings', 'stash']);
    const rawMoney = Array.isArray(slot.money) && slot.money.length
      ? slot.money
      : (Array.isArray(slot.items) ? slot.items.filter(x => x && editableKinds.has(x.kind)) : []);
    for (const m of rawMoney) {
      if (m == null || m.inv == null || m.idx == null) continue;
      const hi = Number.isFinite(m.max) ? m.max : 999999999;
      const lo = Number.isFinite(m.min) ? m.min : 0;
      const nextVal = profile.moneyTarget === 'max' ? hi : clampInt(profile.moneyTarget, lo, hi);
      if (nextVal !== m.value) {
        moneyEdits.push({inv: m.inv, idx: m.idx, newValue: nextVal});
      }
    }

    const ammoEdits = [];
    if (typeof profile.ammoRatio === 'number') {
      for (const a of Array.isArray(slot.ammo) ? slot.ammo : []) {
        if (a == null || a.inv == null || a.idx == null) continue;
        const cap = Number.isFinite(a.full) ? a.full : a.max;
        if (!Number.isFinite(cap)) continue;
        const nextVal = clampInt(cap * profile.ammoRatio, 0, cap);
        if (nextVal !== a.value) {
          ammoEdits.push({inv: a.inv, idx: a.idx, newValue: nextVal});
        }
      }
    }

    const statEdits = [];
    if (typeof profile.statRatio === 'number') {
      for (const st of Array.isArray(slot.stats) ? slot.stats : []) {
        if (!st || st.group == null || st.row == null || !Number.isFinite(st.max)) continue;
        const lo = Number.isFinite(st.min) ? st.min : 0;
        const nextVal = clampInt(lo + (st.max - lo) * profile.statRatio, lo, st.max);
        if (nextVal !== st.value) {
          statEdits.push({group: st.group, row: st.row, newValue: nextVal});
        }
      }
    }

    return {
      profile,
      moneyEdits,
      ammoEdits,
      statEdits,
      bodyPresets: profile.bodyPresets ? {...profile.bodyPresets} : null,
      totalChanges: moneyEdits.length + ammoEdits.length + statEdits.length + (profile.bodyPresets ? Object.keys(profile.bodyPresets).length : 0),
    };
  }

  let dlg = null;
  let hostGetSlot = null;
  let hostApply = null;

  function draw() {
    if (!dlg || !dlg.open) return;
    const slot = typeof hostGetSlot === 'function' ? hostGetSlot() : null;
    const cards = PROFILES.map(p => {
      const plan = slot ? planProfile(p.id, slot) : null;
      const badge = plan
        ? `${plan.moneyEdits.length} money · ${plan.ammoEdits.length} ammo · ${plan.statEdits.length} stats${plan.bodyPresets ? ' · body presets' : ''}`
        : 'Open a save to apply';
      return `<article class="ps-card">
        <div class="ps-card-top">
          <strong>${esc(p.name)}</strong>
          <span class="bp-badge">${esc(badge)}</span>
        </div>
        <p class="bp-card-note">${esc(p.tagline)}</p>
        <div class="bp-card-acts">
          <button type="button" class="btn small primary" data-ps-apply="${esc(p.id)}" ${slot ? '' : 'disabled'}>Stage Profile</button>
        </div>
      </article>`;
    }).join('');

    dlg.innerHTML = `<div class="sv-dlg-in">
      <header class="sv-head">
        <div>
          <h3 id="ps-title">Playstyle Profiles</h3>
          <p class="note">Stage a complete multi-tab loadout in one click. Nothing writes to your save until you click Save edits.</p>
        </div>
        <button type="button" class="btn small quiet" data-ps-close>Close</button>
      </header>
      <div class="bp-grid">${cards}</div>
    </div>`;
  }

  async function onClick(e) {
    if (e.target === dlg || e.target.closest?.('[data-ps-close]')) { dlg.close(); return; }
    const b = e.target.closest?.('[data-ps-apply]');
    if (!b || b.disabled || !hostApply) return;
    const ok = await hostApply(b.dataset.psApply);
    if (ok) dlg.close();
  }

  function openModal({getSlot, apply} = {}) {
    if (getSlot) hostGetSlot = getSlot;
    if (apply) hostApply = apply;
    if (!dlg && typeof document !== 'undefined') {
      dlg = document.createElement('dialog');
      dlg.className = 'sv-dlg';
      dlg.setAttribute('aria-labelledby', 'ps-title');
      dlg.addEventListener('click', onClick);
      document.body.append(dlg);
    }
    if (!dlg) return;
    if (!dlg.open) {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    }
    draw();
  }

  const api = {PROFILES, planProfile, openModal};
  if (typeof window !== 'undefined') window.SGPlaystyles = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
