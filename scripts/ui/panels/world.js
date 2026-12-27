'use strict';

function syncBoundaryThumb() {
  const thumb = document.getElementById('bdTileThumb');
  if (!thumb) return;
  const bd = isPlainObject(data.world.boundary) ? data.world.boundary : null;
  const tileIdx = bd && isSet(bd.tile) ? parseInt(bd.tile, 10) : 0;
  drawTileToCanvas(thumb, 'lower', Number.isFinite(tileIdx) ? tileIdx : 0, 28);
}

function updateBoundaryVisibility() {
  const src = document.getElementById('bdSource').value;
  document.getElementById('bdTileRow').style.display = src === 'tile' ? 'flex' : 'none';
  document.getElementById('bdMapTileRow').style.display = src === 'map_tile' ? 'grid' : 'none';
  document.getElementById('bdTextureRow').style.display = src === 'texture' ? 'flex' : 'none';
}

function renderTileSwapsList() {
  const list = document.getElementById('tileSwapsList');
  list.innerHTML = '';
  if (!isPlainObject(data.world.tile_swaps)) {
    list.appendChild(h('div', { class: 'sub-empty' }, 'Emits world.tile_swaps: null'));
    return;
  }
  const map = data.world.tile_swaps;
  const keys = Object.keys(map).sort((a, b) => Number(a) - Number(b));
  if (!keys.length) {
    list.appendChild(h('div', { class: 'sub-empty' }, 'No tile swaps configured'));
    return;
  }
  keys.forEach(oldKey => {
    const fromThumb = h('canvas', { class: 'preview-frame' });
    const toThumb = h('canvas', { class: 'preview-frame' });
    drawTileToCanvas(fromThumb, 'lower', parseInt(oldKey, 10) || 0, 22);
    drawTileToCanvas(toThumb, 'lower', parseInt(map[oldKey], 10) || 0, 22);

    const fromIn = h('input', {
      type: 'number', min: '0', max: '161', step: '1', value: oldKey, style: 'width:54px',
      onchange: e => {
        const nk = String(Math.max(0, Math.min(161, parseInt(e.target.value, 10) || 0)));
        if (nk === oldKey) return;
        pushUndo();
        const val = map[oldKey];
        delete map[oldKey];
        map[nk] = val;
        renderTileSwapsList();
        commit();
      },
    });
    const toIn = h('input', {
      type: 'number', min: '0', max: '161', step: '1', value: map[oldKey], style: 'width:54px',
      onchange: e => {
        pushUndo();
        map[oldKey] = Math.max(0, Math.min(161, parseInt(e.target.value, 10) || 0));
        drawTileToCanvas(toThumb, 'lower', map[oldKey], 22);
        commit();
      },
    });
    list.appendChild(h('div', { class: 'row-nowrap' },
      fromThumb,
      fromIn,
      h('button', { type: 'button', class: 'btn-sm', onclick: () => startTilePicker('lower', 'swap source', p => {
        pushUndo();
        const val = map[oldKey];
        delete map[oldKey];
        map[String(p)] = val;
        renderTileSwapsList();
        commit();
      }) }, 'Pick'),
      h('span', { class: 'hint' }, '→'),
      toThumb,
      toIn,
      h('button', { type: 'button', class: 'btn-sm', onclick: () => startTilePicker('lower', 'swap target', p => {
        pushUndo();
        map[oldKey] = p;
        renderTileSwapsList();
        commit();
      }) }, 'Pick'),
      h('button', {
        type: 'button', class: 'danger btn-sm', style: 'margin-left:auto',
        onclick: () => { pushUndo(); delete map[oldKey]; renderTileSwapsList(); commit(); },
      }, '×')
    ));
  });
}

function renderTerrainList() {
  const list = document.getElementById('terrainList');
  list.innerHTML = '';
  if (!isPlainObject(data.world.terrain_heights)) {
    list.appendChild(h('div', { class: 'sub-empty' }, 'Emits world.terrain_heights: null'));
    return;
  }
  const keys = Object.keys(data.world.terrain_heights).map(Number).sort((a, b) => a - b);
  if (!keys.length) {
    list.appendChild(h('div', { class: 'sub-empty' }, 'No terrain height overrides'));
    return;
  }
  keys.forEach(tag => {
    list.appendChild(h('div', { class: 'row-nowrap' },
      h('span', { style: 'width:68px;font-weight:600;flex-shrink:0' }, `Tag ${tag}`),
      h('input', {
        type: 'number', step: '0.1', value: data.world.terrain_heights[tag],
        onchange: e => { pushUndo(); data.world.terrain_heights[tag] = parseFloat(e.target.value) || 0; commit(); },
      }),
      h('button', {
        type: 'button', class: 'danger btn-sm',
        onclick: () => { pushUndo(); delete data.world.terrain_heights[tag]; renderTerrainList(); commit(); },
      }, '×')
    ));
  });
}

function syncWorldPanel() {
  // World
  document.getElementById('wWrapping').value = data.world.wrapping || 'auto';
  document.getElementById('wDefaultUpper').value = data.world.default_upper_mode || 'auto';
  document.getElementById('wLegacyTerrain').checked = !!data.world.legacy_terrain_rules;

  const bd = isPlainObject(data.world.boundary) ? data.world.boundary : makeEmptyBoundary();
  document.getElementById('bdSource').value = bd.source || 'none';
  document.getElementById('bdTile').value = bd.tile ?? '';
  document.getElementById('bdMapX').value = bd.map_tile?.[0] ?? '';
  document.getElementById('bdMapZ').value = bd.map_tile?.[1] ?? '';
  document.getElementById('bdTexture').value = bd.texture || '';
  document.getElementById('bdTrans').checked = !!bd.transparent;
  document.getElementById('bdHeight').value = bd.height === null ? '' : (bd.height ?? '');
  updateBoundaryVisibility();
  syncBoundaryThumb();
}

function initWorldPanel() {
  const bindVal = bindPanelVal;
  const bindNull = bindPanelNull;

  // World bindings
  bindVal('wWrapping', el => { data.world.wrapping = el.value; });
  bindVal('wDefaultUpper', el => { data.world.default_upper_mode = el.value; });
  bindVal('wLegacyTerrain', el => { data.world.legacy_terrain_rules = el.checked; });

  bindNull('bdNull', 'world.boundary', makeEmptyBoundary, () => {
    const bd = isPlainObject(data.world.boundary) ? data.world.boundary : makeEmptyBoundary();
    document.getElementById('bdSource').value = bd.source || 'none';
    document.getElementById('bdTile').value = bd.tile ?? '';
    document.getElementById('bdMapX').value = bd.map_tile?.[0] ?? '';
    document.getElementById('bdMapZ').value = bd.map_tile?.[1] ?? '';
    document.getElementById('bdTexture').value = bd.texture || '';
    document.getElementById('bdTrans').checked = !!bd.transparent;
    document.getElementById('bdHeight').value = bd.height === null ? '' : (bd.height ?? '');
    updateBoundaryVisibility();
    syncBoundaryThumb();
  });

  document.getElementById('bdHeightNull').addEventListener('change', e => {
    pushUndo();
    const bd = ensureSectionObject('world.boundary', makeEmptyBoundary);
    if (e.target.checked) {
      if (bd.height !== null && bd.height !== undefined) {
        nullBackups['world.boundary.height'] = bd.height;
      }
      bd.height = null;
      document.getElementById('bdHeight').value = '';
    } else {
      bd.height = nullBackups['world.boundary.height'] !== undefined ? nullBackups['world.boundary.height'] : '';
      delete nullBackups['world.boundary.height'];
      document.getElementById('bdHeight').value = bd.height ?? '';
    }
    syncNullCheckboxes();
    commit();
  });

  bindVal('bdSource', el => {
    ensureSectionObject('world.boundary', makeEmptyBoundary).source = el.value;
    updateBoundaryVisibility();
    syncBoundaryThumb();
  });
  bindVal('bdTile', el => {
    ensureSectionObject('world.boundary', makeEmptyBoundary).tile = parseOptNum(el.value, true);
    syncBoundaryThumb();
  });
  bindVal('bdMapX', el => { ensureSectionObject('world.boundary', makeEmptyBoundary).map_tile[0] = parseOptNum(el.value, true); });
  bindVal('bdMapZ', el => { ensureSectionObject('world.boundary', makeEmptyBoundary).map_tile[1] = parseOptNum(el.value, true); });
  bindVal('bdTexture', el => { ensureSectionObject('world.boundary', makeEmptyBoundary).texture = el.value; });
  bindVal('bdTrans', el => { ensureSectionObject('world.boundary', makeEmptyBoundary).transparent = el.checked; });
  bindVal('bdHeight', el => { ensureSectionObject('world.boundary', makeEmptyBoundary).height = parseOptNum(el.value); });

  document.getElementById('btnPickBdTile').addEventListener('click', () => {
    startTilePicker('lower', 'boundary.tile', picked => {
      pushUndo();
      const bd = ensureSectionObject('world.boundary', makeEmptyBoundary);
      bd.source = 'tile';
      bd.tile = picked;
      document.getElementById('bdSource').value = 'tile';
      document.getElementById('bdTile').value = picked;
      syncNullCheckboxes();
      updateBoundaryVisibility();
      syncBoundaryThumb();
      commit();
    });
  });

  bindNull('tsNull', 'world.tile_swaps', () => ({}), renderTileSwapsList);
  document.getElementById('btnAddSwap').addEventListener('click', () => {
    pushUndo();
    const map = ensureSectionObject('world.tile_swaps', () => ({}));
    let src = 0;
    while (map[String(src)] !== undefined && src < 161) src++;
    map[String(src)] = src === 0 ? 1 : 0;
    syncNullCheckboxes();
    renderTileSwapsList();
    commit();
  });

  bindNull('thNull', 'world.terrain_heights', () => ({}), renderTerrainList);
  document.getElementById('btnAddTerrain').addEventListener('click', () => {
    const tag = parseInt(prompt('RPG Maker Terrain Tag ID (1+):', '1') || '', 10);
    if (!Number.isFinite(tag) || tag <= 0) return;
    pushUndo();
    const th = ensureSectionObject('world.terrain_heights', () => ({}));
    th[tag] = 0;
    syncNullCheckboxes();
    renderTerrainList();
    commit();
  });
}
