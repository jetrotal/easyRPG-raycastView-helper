'use strict';

function switchTab(name) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
  if (name === 'json') refreshJsonOutput();
  if (name === 'scene' && typeof renderCameraPreview === 'function') renderCameraPreview();
}

function refreshJsonOutput() {
  const obj = buildExportJson();
  const pretty = JSON.stringify(obj, null, 2);
  const compact = JSON.stringify(obj);
  document.getElementById('jsonOut').value = pretty;
  document.getElementById('jsonStats').textContent = `${pretty.length} chars · 1-line: ${compact.length} chars`;
}

function setFieldsNull(elId, isNull) {
  const el = document.getElementById(elId);
  if (el) el.classList.toggle('is-null', isNull);
}

function bindPanelVal(id, fn) {
  document.getElementById(id).addEventListener('change', e => {
    pushUndo();
    fn(e.target);
    commit();
  });
}

function bindPanelNull(id, path, factory, afterFn) {
  document.getElementById(id).addEventListener('change', e => {
    pushUndo();
    setSectionNull(path, e.target.checked, factory);
    syncNullCheckboxes();
    if (afterFn) afterFn();
    commit();
  });
}

function syncNullCheckboxes() {
  const compNull = data.world.composites === null;
  const colsNull = data.world.tiles.collections === null;
  const upperNull = data.world.tiles.upper === null;
  const lowerNull = data.world.tiles.lower === null;
  const bdNull = data.world.boundary === null;
  const bdHeightNull = isPlainObject(data.world.boundary) && data.world.boundary.height === null;
  const tsNull = data.world.tile_swaps === null;
  const thNull = data.world.terrain_heights === null;
  const hmNull = data.world.heightmap === null;
  const skyNull = data.environment.sky === null;
  const skyClearTex = isPlainObject(data.environment.sky) && !!data.environment.sky.clear_texture;
  const spNull = data.sprites === null;

  document.getElementById('compNull').checked = compNull;
  setFieldsNull('compFields', compNull);

  document.getElementById('colsNull').checked = colsNull;
  setFieldsNull('colsFields', colsNull);

  document.getElementById('upperNull').checked = upperNull;
  setFieldsNull('upperFields', upperNull);

  document.getElementById('lowerNull').checked = lowerNull;
  setFieldsNull('lowerFields', lowerNull);

  document.getElementById('bdNull').checked = bdNull;
  setFieldsNull('bdFields', bdNull);

  document.getElementById('bdHeightNull').checked = bdHeightNull;
  document.getElementById('bdHeight').disabled = bdNull || bdHeightNull;

  document.getElementById('tsNull').checked = tsNull;
  setFieldsNull('tsFields', tsNull);

  document.getElementById('thNull').checked = thNull;
  setFieldsNull('thFields', thNull);

  document.getElementById('hmNull').checked = hmNull;
  setFieldsNull('hmFields', hmNull);
  setFieldsNull('hmDefaultWrap', hmNull);
  document.getElementById('hmClear').disabled = hmNull;

  document.getElementById('skyNull').checked = skyNull;
  setFieldsNull('skyFields', skyNull);
  document.getElementById('skyEnabled').disabled = skyNull;
  document.getElementById('skyClearTexture').checked = skyClearTex;
  document.getElementById('skyClearTexture').disabled = skyNull;
  document.getElementById('skyTexture').disabled = skyNull || skyClearTex;

  document.getElementById('spNull').checked = spNull;
  setFieldsNull('spritesFields', spNull);
  document.getElementById('spClear').disabled = spNull;
  document.getElementById('spPixelMatch').disabled = spNull;
}

function updateSectionMetas() {
  const bdMeta = document.getElementById('bdMeta');
  if (bdMeta) {
    if (data.world.boundary === null) {
      bdMeta.textContent = 'null (cleared)';
    } else if (isPlainObject(data.world.boundary)) {
      const bd = data.world.boundary;
      if (bd.source === 'tile' && isSet(bd.tile)) bdMeta.textContent = `tile ${bd.tile}`;
      else if (bd.source === 'map_tile' && isSet(bd.map_tile[0]) && isSet(bd.map_tile[1])) bdMeta.textContent = `map [${bd.map_tile[0]}, ${bd.map_tile[1]}]`;
      else if (bd.source === 'texture' && bd.texture) bdMeta.textContent = bd.texture;
      else if (bd.height === null) bdMeta.textContent = 'height: null';
      else if (isSet(bd.height)) bdMeta.textContent = `height ${bd.height}`;
      else bdMeta.textContent = 'none';
    }
  }

  document.getElementById('swapCountMeta').textContent = data.world.tile_swaps === null
    ? 'null (cleared)'
    : `${Object.keys(data.world.tile_swaps || {}).length} swaps`;

  document.getElementById('terrainCountMeta').textContent = data.world.terrain_heights === null
    ? 'null (cleared)'
    : `${Object.keys(data.world.terrain_heights || {}).length} tags`;

  document.getElementById('hmCountMeta').textContent = data.world.heightmap === null
    ? 'null (cleared)'
    : `${(data.world.heightmap?.regions || []).length} regions${data.world.heightmap?.grid ? ' + grid' : ''}`;

  const entityEl = document.getElementById('entityCountMeta');
  if (entityEl) {
    entityEl.textContent = data.sprites === null
      ? 'null (cleared)'
      : `${(data.sprites?.entities || []).length} entities`;
  }
}
