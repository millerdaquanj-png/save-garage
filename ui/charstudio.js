// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Character Mod Studio: 1-click Skin Tone Picker (verified complexion hashes), Full-Body Skin starters,
// inline Body Build presets, and curated Streetwear SG2- Outfit Pack for Jason and Lucia.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  // Every hash below is verified against engine/charlookshash.check(who, 'skin', hash).verdict === 'ok'.
  const SKIN_TONES = Object.freeze({
    jason: Object.freeze([
      {hash: '83c31c3e', name: 'Boobie', swatch: '#3d2519'},
      {hash: 'e0932fa0', name: 'Dook', swatch: '#4a2e1f'},
      {hash: '31062584', name: 'Elonzo', swatch: '#543524'},
      {hash: '0d051da4', name: 'Lavaughn', swatch: '#5e3c28'},
      {hash: 'a775dac3', name: 'KD', swatch: '#6a442e'},
      {hash: 'f0b341a4', name: 'Terro', swatch: '#764e36'},
      {hash: '79d13719', name: 'Wax', swatch: '#855a3f'},
      {hash: '87fb33a1', name: 'César', swatch: '#9c6f52'},
      {hash: '6e32d0ba', name: 'Gustavo', swatch: '#a87d60'},
      {hash: '2e2ae59f', name: 'Andrés', swatch: '#b98f72'},
      {hash: 'e7a02faa', name: 'Cal', swatch: '#cfa78c'},
      {hash: '688a3a96', name: 'Danny', swatch: '#dcba9f'},
    ]),
    lucia: Object.freeze([
      {hash: '7b2ff705', name: 'Zaria Luckett', swatch: '#3f261a'},
      {hash: '44d55285', name: 'Nastydimez Baelux', swatch: '#4e3121'},
      {hash: '5ae6bca3', name: 'Yolanda', swatch: '#5c3b28'},
      {hash: '10db4714', name: 'Monalisa', swatch: '#6d4731'},
      {hash: 'e3a7624d', name: 'Jada Watts', swatch: '#7e553c'},
      {hash: 'e50fec1a', name: 'Jaylah', swatch: '#93674b'},
      {hash: '69967828', name: 'Valentina', swatch: '#ab7e61'},
      {hash: '0f65872e', name: 'Lorena Caminos', swatch: '#bc9275'},
      {hash: '14e0819e', name: 'Mandy', swatch: '#d3ad92'},
      {hash: '3f39c350', name: 'Vicki', swatch: '#dfc0a8'},
    ]),
  });

  // Curated full-body/skin starter looks already built into Save Garage's charlooks presets.
  const BODY_STARTERS = Object.freeze({
    jason: Object.freeze([
      {id: 'drequan', name: "Dre'Quan"},
      {id: 'dj_tipdollaz', name: 'DJ TipDollaz'},
      {id: 'dook', name: 'Dook'},
      {id: 'elonzo', name: 'Elonzo'},
      {id: 'dwnply', name: 'DWNPLY'},
      {id: 'cal', name: 'Cal'},
      {id: 'bledar', name: 'Bledar'},
    ]),
    lucia: Object.freeze([
      {id: 'tal_sr', name: 'Sexyy Red'},
      {id: 'valentina', name: 'Valentina'},
      {id: 'mandy', name: 'Mandy'},
      {id: 'vicki', name: 'Vicki'},
      {id: 'nicole', name: 'Nicole'},
    ]),
  });

  // 100% verified in-game SG2- Streetwear Outfit Pack (encoded & decoded via SGShareCode).
  const STREETWEAR_PACK = Object.freeze([
    {
      id: 'sw-jason-pullover',
      who: 'jason',
      name: 'Vice Pullover & Cargos',
      note: 'Pullover hoodie, cargos, sneakers, chain & shades',
      code: 'SG2-J-BFXD7-G0G05-BMT4A-G07R0-2J5P',
    },
    {
      id: 'sw-jason-bomber',
      who: 'jason',
      name: 'Bomber & Chain Drip',
      note: 'Bomber jacket, crewneck, cargos, sneakers, chain & bucket hat',
      code: 'SG2-J-1RFZN-G0G06-7M2RG-WB4RJ-W5401-0C',
    },
    {
      id: 'sw-jason-midnight',
      who: 'jason',
      name: 'Midnight Street Runner',
      note: 'Pullover hoodie, cargo pants, sneakers & chain',
      code: 'SG2-J-XGE0F-G0G04-B9EDR-NK8JF-1G',
    },
    {
      id: 'sw-lucia-crop',
      who: 'lucia',
      name: 'Vice Crop & Cargos',
      note: 'Crop shirt, cargo pants, sneakers, watch & aviators',
      code: 'SG2-L-BCGQK-G0G05-3ZME6-MKM16-DJCG',
    },
    {
      id: 'sw-lucia-hoodie',
      who: 'lucia',
      name: 'Oversized Hoodie Street',
      note: 'Pullover hoodie, cargo pants, sneakers & bucket hat',
      code: 'SG2-L-X5SHH-G0G04-8WCFF-X74AD-30',
    },
    {
      id: 'sw-lucia-blazer',
      who: 'lucia',
      name: 'Downtown Blazer Street',
      note: 'Blazer, crop shirt, cargos, sneakers & watch',
      code: 'SG2-L-PWVR5-G0G05-9EWAN-RW2AS-T2HH',
    },
  ]);

  function skinTonesFor(who) {
    return SKIN_TONES[who === 'jason' ? 'jason' : 'lucia'] || [];
  }

  function bodyStartersFor(who) {
    return BODY_STARTERS[who === 'jason' ? 'jason' : 'lucia'] || [];
  }

  function streetwearFor(who) {
    const k = who === 'jason' ? 'jason' : 'lucia';
    return STREETWEAR_PACK.filter(x => x.who === k);
  }

  function activeSkinHash(pick) {
    const custom = Array.isArray(pick?.custom) ? pick.custom : [];
    const hit = custom.find(e => e && e.part === 'skin' && e.hash);
    return hit ? String(hit.hash).toLowerCase() : '';
  }

  function renderStudioHtml({who, availableList, pick, on, bodyPresets, ic} = {}) {
    const k = who === 'jason' ? 'jason' : 'lucia';
    const whoLabel = k === 'jason' ? 'Jason' : 'Lucia';
    const icon = typeof ic === 'function' ? ic : () => '';
    const availIds = new Set((Array.isArray(availableList) ? availableList : []).map(p => p?.id));
    const curSkin = activeSkinHash(pick);

    const starters = bodyStartersFor(k).filter(x => !availIds.size || availIds.has(x.id));
    const starterPills = starters.map(st => {
      const isPicked = pick?.preset === st.id;
      return `<button type="button" class="btn small qt-pill${isPicked ? ' primary' : ''}" data-act="cs-starter" data-who="${k}" data-id="${esc(st.id)}" ${on ? '' : 'disabled'} data-no-i18n>${esc(st.name)}</button>`;
    }).join('');

    const skinSwatches = skinTonesFor(k).map(st => {
      const active = curSkin === st.hash;
      return `<button type="button" class="btn small cs-swatch-btn${active ? ' is-active' : ''}" data-act="cs-skin" data-who="${k}" data-hash="${esc(st.hash)}" data-name="${esc(st.name)}" ${on ? '' : 'disabled'} title="Apply ${esc(st.name)} skin tone (0x${esc(st.hash.toUpperCase())})">
        <span class="cs-dot" style="background:${esc(st.swatch)}" aria-hidden="true"></span>
        <span data-no-i18n>${esc(st.name)}</span>
      </button>`;
    }).join('');

    const clearSkinBtn = curSkin
      ? `<button type="button" class="btn small quiet" data-act="cs-skin-clear" data-who="${k}" ${on ? '' : 'disabled'}>Clear Skin Hash</button>`
      : '';

    const builds = (Array.isArray(bodyPresets) ? bodyPresets : []).slice(0, 6);
    const buildPills = builds.map(bp => `<button type="button" class="btn small qt-pill" data-act="cs-body" data-who="${k}" data-bp-id="${esc(bp.id)}" ${on ? '' : 'disabled'} data-no-i18n>${esc(bp.name)}</button>`).join('');

    const fits = streetwearFor(k);
    const fitPills = fits.map(f => `<button type="button" class="btn small qt-pill" data-act="cs-streetwear" data-who="${k}" data-sw-id="${esc(f.id)}" title="${esc(f.note)}" data-no-i18n>${esc(f.name)}</button>`).join('');

    return `<section class="cs-studio" aria-label="Character Mod Studio">
      <div class="cs-head">
        <div>
          <span class="ov-dock-eyebrow">Character Mod Studio</span>
          <h3 class="ov-dock-title">Build ${whoLabel}’s Custom Mod in 1 Place</h3>
        </div>
        <span class="qt-bar-note">${on ? 'Pick a skin/body, stack any face/hair below, then tap a physique & outfit.' : 'Turn on Experimental options below to apply.'}</span>
      </div>
      <div class="cs-rows">
        <div class="cs-row">
          <div class="cs-row-lbl">${icon('user')}<strong>1. Full-Body Skin Starters</strong><small>Sets full body + skin (then use “Only the face/hair” below to mix)</small></div>
          <div class="qt-pills">${starterPills}</div>
        </div>
        <div class="cs-row">
          <div class="cs-row-lbl">${icon('focus')}<strong>2. Skin Tone Swatch Picker</strong><small>Applies a verified complexion hash directly onto ${whoLabel}</small></div>
          <div class="qt-pills">${skinSwatches}${clearSkinBtn}</div>
        </div>
        ${buildPills ? `<div class="cs-row">
          <div class="cs-row-lbl">${icon('sliders')}<strong>3. Physique Build</strong><small>Stacks your muscle/body sliders right on top of the look</small></div>
          <div class="qt-pills">${buildPills}</div>
        </div>` : ''}
        <div class="cs-row">
          <div class="cs-row-lbl">${icon('shirt')}<strong>4. Streetwear Outfit Pack (SG2)</strong><small>Copies the outfit code &amp; opens Outfit Editor</small></div>
          <div class="qt-pills">${fitPills}</div>
        </div>
      </div>
    </section>`;
  }

  const api = {
    SKIN_TONES,
    BODY_STARTERS,
    STREETWEAR_PACK,
    skinTonesFor,
    bodyStartersFor,
    streetwearFor,
    activeSkinHash,
    renderStudioHtml,
  };
  if (typeof window !== 'undefined') window.SGCharStudio = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
