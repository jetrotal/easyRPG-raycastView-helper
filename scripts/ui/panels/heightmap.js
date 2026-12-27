'use strict';

function renderHmRegionsList() {
  const list = document.getElementById('hmRegionsList');
  list.innerHTML = '';
  if (!isPlainObject(data.world.heightmap)) {
    list.appendChild(h('div', { class: 'sub-empty' }, 'Emits world.heightmap: null'));
    return;
  }
  const regions = data.world.heightmap.regions || [];
  if (!regions.length) {
    list.appendChild(h('div', { class: 'sub-empty' }, 'No heightmap region overrides'));
    return;
  }
  regions.forEach((r, i) => {
    const ensurePos = () => {
      if (!Array.isArray(r.position)) r.position = [0, 0];
      return r.position;
    };
    const ensureSize = () => {
      if (!Array.isArray(r.size)) r.size = [1, 1];
      return r.size;
    };
    const pos = ensurePos();
    const sz = ensureSize();
    const sideIn = h('input', {
      type: 'number', step: '1', min: '-1', max: '161', value: r.side_tile ?? '', placeholder: 'auto',
      onchange: e => { pushUndo(); r.side_tile = parseOptNum(e.target.value, true); commit(); },
    });
    list.appendChild(h('div', { class: 'sub-card' },
      h('div', { class: 'sub-card-head' },
        h('span', {}, `Region #${i + 1}`),
        h('button', {
          type: 'button', class: 'danger btn-sm',
          onclick: () => { pushUndo(); regions.splice(i, 1); renderHmRegionsList(); commit(); },
        }, '×')
      ),
      h('div', { class: 'grid4' },
        h('div', { class: 'field' }, h('label', {}, 'x'),
          h('input', { type: 'number', step: '1', value: pos[0], onchange: e => { pushUndo(); ensurePos()[0] = parseInt(e.target.value, 10) || 0; commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'z (row)'),
          h('input', { type: 'number', step: '1', value: pos[1], onchange: e => { pushUndo(); ensurePos()[1] = parseInt(e.target.value, 10) || 0; commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'width'),
          h('input', { type: 'number', step: '1', min: '1', value: sz[0], onchange: e => { pushUndo(); ensureSize()[0] = Math.max(1, parseInt(e.target.value, 10) || 1); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'depth'),
          h('input', { type: 'number', step: '1', min: '1', value: sz[1], onchange: e => { pushUndo(); ensureSize()[1] = Math.max(1, parseInt(e.target.value, 10) || 1); commit(); } })
        )
      ),
      h('div', { class: 'grid2' },
        h('div', { class: 'field' }, h('label', {}, 'height'),
          h('input', { type: 'number', step: '0.1', value: r.height ?? '', placeholder: '—', onchange: e => { pushUndo(); r.height = parseOptNum(e.target.value); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'side_tile'),
          h('div', { class: 'row-nowrap' },
            sideIn,
            h('button', { type: 'button', class: 'btn-sm', onclick: () => startTilePicker('lower', `Region #${i + 1} side_tile`, p => {
              pushUndo();
              r.side_tile = p;
              sideIn.value = p;
              commit();
            }) }, 'Pick')
          )
        )
      ),
      h('label', { class: 'check-row' },
        h('input', { type: 'checkbox', checked: !!r.skip, onchange: e => { pushUndo(); r.skip = e.target.checked; commit(); } }),
        'skip wall'
      )
    ));
  });
}

function syncHeightmapPanel() {
  const hm = isPlainObject(data.world.heightmap) ? data.world.heightmap : makeEmptyHeightmap();
  document.getElementById('hmDefault').value = hm.default ?? '';
  document.getElementById('hmClear').checked = !!hm.clear;
  document.getElementById('hmOriginX').value = hm.origin?.[0] ?? '';
  document.getElementById('hmOriginY').value = hm.origin?.[1] ?? '';
  document.getElementById('hmGridJson').value = hm.grid ? JSON.stringify(hm.grid) : '';

  renderTileSwapsList();
  renderTerrainList();
  renderHmRegionsList();
}

function initHeightmapPanel() {
  const bindVal = bindPanelVal;
  const bindNull = bindPanelNull;

  // Heightmap bindings
  bindNull('hmNull', 'world.heightmap', makeEmptyHeightmap, () => {
    const hm = isPlainObject(data.world.heightmap) ? data.world.heightmap : makeEmptyHeightmap();
    document.getElementById('hmDefault').value = hm.default ?? '';
    document.getElementById('hmClear').checked = !!hm.clear;
    document.getElementById('hmOriginX').value = hm.origin?.[0] ?? '';
    document.getElementById('hmOriginY').value = hm.origin?.[1] ?? '';
    document.getElementById('hmGridJson').value = hm.grid ? JSON.stringify(hm.grid) : '';
    renderHmRegionsList();
  });
  bindVal('hmDefault', el => { ensureSectionObject('world.heightmap', makeEmptyHeightmap).default = parseOptNum(el.value); });
  bindVal('hmClear', el => { ensureSectionObject('world.heightmap', makeEmptyHeightmap).clear = el.checked; });
  bindVal('hmOriginX', el => { ensureSectionObject('world.heightmap', makeEmptyHeightmap).origin[0] = parseOptNum(el.value, true); });
  bindVal('hmOriginY', el => { ensureSectionObject('world.heightmap', makeEmptyHeightmap).origin[1] = parseOptNum(el.value, true); });
  document.getElementById('btnAddHmRegion').addEventListener('click', () => {
    pushUndo();
    const hm = ensureSectionObject('world.heightmap', makeEmptyHeightmap);
    hm.regions.push({ position: [0, 0], size: [1, 1], height: 1, side_tile: '', skip: false });
    syncNullCheckboxes();
    renderHmRegionsList();
    commit();
  });
  document.getElementById('btnClearHmGrid').addEventListener('click', () => {
    pushUndo();
    const hm = ensureSectionObject('world.heightmap', makeEmptyHeightmap);
    hm.grid = null;
    hm.origin = ['', ''];
    document.getElementById('hmGridJson').value = '';
    document.getElementById('hmOriginX').value = '';
    document.getElementById('hmOriginY').value = '';
    document.getElementById('hmGridErr').classList.remove('show');
    syncNullCheckboxes();
    commit();
    toast('Cleared heightmap grid');
  });
  document.getElementById('btnApplyHmGrid').addEventListener('click', () => {
    const raw = document.getElementById('hmGridJson').value.trim();
    const errEl = document.getElementById('hmGridErr');
    if (!raw) {
      pushUndo();
      const hm = ensureSectionObject('world.heightmap', makeEmptyHeightmap);
      hm.grid = null;
      errEl.classList.remove('show');
      syncNullCheckboxes();
      commit();
      toast('Cleared heightmap grid');
      return;
    }
    try {
      const g = JSON.parse(raw);
      if (!Array.isArray(g) || !g.every(Array.isArray)) throw new Error('Must be a 2D array of numbers.');
      pushUndo();
      const hm = ensureSectionObject('world.heightmap', makeEmptyHeightmap);
      hm.grid = g;
      errEl.classList.remove('show');
      syncNullCheckboxes();
      commit();
      toast('Applied heightmap grid');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.add('show');
    }
  });
}
