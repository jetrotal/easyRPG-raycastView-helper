'use strict';

function renderRulesList() {
  const query = (document.getElementById('ruleSearch').value || '').trim().toLowerCase();
  const compList = document.getElementById('compList');
  const colsList = document.getElementById('colsList');
  const upperList = document.getElementById('upperList');
  const lowerList = document.getElementById('lowerList');
  compList.innerHTML = '';
  colsList.innerHTML = '';
  upperList.innerHTML = '';
  lowerList.innerHTML = '';

  const comps = Array.isArray(data.world.composites) ? data.world.composites : [];
  const cols = Array.isArray(data.world.tiles.collections) ? data.world.tiles.collections : [];
  const upperKeys = isPlainObject(data.world.tiles.upper) ? Object.keys(data.world.tiles.upper).map(Number).sort((a, b) => a - b) : [];
  const lowerKeys = isPlainObject(data.world.tiles.lower) ? Object.keys(data.world.tiles.lower).map(Number).sort((a, b) => a - b) : [];

  document.getElementById('cntComp').textContent = data.world.composites === null ? 'null' : comps.length;
  document.getElementById('cntCols').textContent = data.world.tiles.collections === null ? 'null' : cols.length;
  document.getElementById('cntUpper').textContent = data.world.tiles.upper === null ? 'null' : upperKeys.length;
  document.getElementById('cntLower').textContent = data.world.tiles.lower === null ? 'null' : lowerKeys.length;
  document.getElementById('ruleCount').textContent = comps.length + cols.length + upperKeys.length + lowerKeys.length;

  // Composites
  if (data.world.composites === null) {
    compList.appendChild(h('div', { class: 'sub-empty' }, 'Emits world.composites: null'));
  } else {
    let shownComp = 0;
    comps.forEach((comp, ci) => {
      const hay = `${ci} ${comp._name || ''} composite ${JSON.stringify(comp.tiles)}`.toLowerCase();
      if (query && !hay.includes(query)) return;
      shownComp++;
      const thumb = h('canvas', { class: 'preview-frame' });
      drawCompositePreview(thumb, comp.tiles, 38);
      const isSel = selection && selection.compIdx === ci;
      compList.appendChild(h('div', {
        class: 'list-item' + (isSel ? ' selected' : ''),
        onclick: () => {
          selection = { layer: 'upper', indices: [], matrix: null, compIdx: ci, colIdx: null };
          switchTab('sel');
          renderInspector();
          renderMain();
          updateSelStatus();
        },
      },
        thumb,
        h('div', { class: 'info' },
          h('div', { class: 'title' }, comp._name || `Composite #${ci}`),
          h('div', { class: 'sub' }, `${comp.tiles[0].length}×${comp.tiles.length} · ${JSON.stringify(comp.tiles)}`)
        ),
        h('span', { class: 'pill cp' }, 'CMP'),
        h('button', {
          type: 'button',
          class: 'danger btn-sm',
          onclick: e => {
            e.stopPropagation();
            pushUndo();
            data.world.composites.splice(ci, 1);
            if (selection && selection.compIdx === ci) selection = null;
            else if (selection && selection.compIdx > ci) selection.compIdx--;
            commit();
            renderInspector();
            updateSelStatus();
          },
        }, '×')
      ));
    });
    if (!shownComp) {
      compList.appendChild(h('div', { class: 'sub-empty' }, query ? 'No matching composites' : 'Drag across Upper tiles on the chipset to create one'));
    }
  }

  // Collections & Cycles (with multi-variation thumbnail strip)
  if (data.world.tiles.collections === null) {
    colsList.appendChild(h('div', { class: 'sub-empty' }, 'Emits world.tiles.collections: null'));
  } else {
    let shownCols = 0;
    cols.forEach((colEntry, ci) => {
      if (!isPlainObject(colEntry)) return;
      const isCycle = Array.isArray(colEntry.cycle);
      const ids = isCycle ? colEntry.cycle : (Array.isArray(colEntry.tiles) ? colEntry.tiles : []);
      const mode = colEntry.mode || 'auto';
      const hasAngles = !isCycle && !!colEntry.angles;
      const hay = `${ci} ${isCycle ? 'cycle' : 'collection'} ${mode} ${ids.join(' ')} ${JSON.stringify(colEntry)}`.toLowerCase();
      if (query && !hay.includes(query)) return;
      shownCols++;

      const strip = h('div', { class: 'var-strip' });
      const shownIds = ids.slice(0, 4);
      if (!shownIds.length) {
        const blank = h('canvas', { class: 'preview-frame' });
        drawTileToCanvas(blank, 'upper', 0, 22);
        strip.appendChild(blank);
      } else {
        shownIds.forEach(tid => {
          const tc = h('canvas', { class: 'preview-frame' });
          drawTileToCanvas(tc, 'upper', tid, 22);
          strip.appendChild(tc);
        });
      }
      if (ids.length > 4) {
        strip.appendChild(h('span', { class: 'var-more' }, `+${ids.length - 4}`));
      }

      const isSel = selection && selection.colIdx === ci;
      colsList.appendChild(h('div', {
        class: 'list-item' + (isSel ? ' selected' : ''),
        onclick: () => {
          selection = { layer: 'upper', indices: [], matrix: null, compIdx: null, colIdx: ci };
          switchTab('sel');
          renderInspector();
          renderMain();
          updateSelStatus();
        },
      },
        strip,
        h('div', { class: 'info' },
          h('div', { class: 'title' }, `${isCycle ? 'Cycle' : 'Collection'} #${ci} [${ids.join(', ')}]`),
          h('div', { class: 'sub' },
            `${mode}${hasAngles ? ' · 4-dir' : ''}${colEntry.elevation ? ` · elev ${colEntry.elevation}` : ''}${colEntry.height ? ` · h ${colEntry.height}` : ''}`
          )
        ),
        hasAngles && h('span', { class: 'pill cy', title: 'Has directional angle overrides' }, '4d'),
        h('span', { class: 'pill ' + (isCycle ? 'cy' : getUpperModeMeta(mode).pill) }, isCycle ? 'CYC' : getUpperModeMeta(mode).pill),
        h('button', {
          type: 'button',
          class: 'danger btn-sm',
          onclick: e => {
            e.stopPropagation();
            pushUndo();
            data.world.tiles.collections.splice(ci, 1);
            if (selection && selection.colIdx === ci) selection = null;
            else if (selection && selection.colIdx > ci) selection.colIdx--;
            commit();
            renderInspector();
            updateSelStatus();
          },
        }, '×')
      ));
    });
    if (!shownCols) {
      colsList.appendChild(h('div', { class: 'sub-empty' }, query ? 'No matching collections or cycles' : 'No collections or cycles defined'));
    }
  }

  // Upper rules
  if (data.world.tiles.upper === null) {
    upperList.appendChild(h('div', { class: 'sub-empty' }, 'Emits world.tiles.upper: null'));
  } else {
    let shownUpper = 0;
    upperKeys.forEach(id => {
      const r = data.world.tiles.upper[id];
      const mode = r.mode || 'auto';
      const hay = `${id} upper ${mode} ${JSON.stringify(r)}`.toLowerCase();
      if (query && !hay.includes(query)) return;
      shownUpper++;
      const meta = getUpperModeMeta(mode);
      const thumb = h('canvas', { class: 'preview-frame' });
      drawTileToCanvas(thumb, 'upper', id, 28);
      const isSel = selection && selection.compIdx == null && selection.colIdx == null && selection.layer === 'upper' && selection.indices.includes(id);
      upperList.appendChild(h('div', {
        class: 'list-item' + (isSel ? ' selected' : ''),
        onclick: () => {
          selection = { layer: 'upper', indices: [id], matrix: null, compIdx: null, colIdx: null };
          switchTab('sel');
          renderInspector();
          renderMain();
          updateSelStatus();
        },
      },
        thumb,
        h('div', { class: 'info' },
          h('div', { class: 'title' }, `Upper ${id}`),
          h('div', { class: 'sub' }, JSON.stringify(r))
        ),
        h('span', { class: `pill ${meta.pill}` }, meta.pill),
        h('button', {
          type: 'button',
          class: 'danger btn-sm',
          onclick: e => {
            e.stopPropagation();
            pushUndo();
            delete data.world.tiles.upper[id];
            commit();
            renderInspector();
          },
        }, '×')
      ));
    });
    if (!shownUpper) {
      upperList.appendChild(h('div', { class: 'sub-empty' }, query ? 'No matching upper rules' : 'No upper tile rules defined'));
    }
  }

  // Lower rules
  if (data.world.tiles.lower === null) {
    lowerList.appendChild(h('div', { class: 'sub-empty' }, 'Emits world.tiles.lower: null'));
  } else {
    let shownLower = 0;
    lowerKeys.forEach(id => {
      const r = data.world.tiles.lower[id];
      const isSkip = isPlainObject(r) && r.skip;
      const hay = `${id} lower ${isSkip ? 'skip' : ''} ${JSON.stringify(r)}`.toLowerCase();
      if (query && !hay.includes(query)) return;
      shownLower++;
      const thumb = h('canvas', { class: 'preview-frame' });
      drawTileToCanvas(thumb, 'lower', id, 28);
      const isSel = selection && selection.compIdx == null && selection.colIdx == null && selection.layer === 'lower' && selection.indices.includes(id);
      lowerList.appendChild(h('div', {
        class: 'list-item' + (isSel ? ' selected' : ''),
        onclick: () => {
          selection = { layer: 'lower', indices: [id], matrix: null, compIdx: null, colIdx: null };
          switchTab('sel');
          renderInspector();
          renderMain();
          updateSelStatus();
        },
      },
        thumb,
        h('div', { class: 'info' },
          h('div', { class: 'title' }, `Lower ${id}`),
          h('div', { class: 'sub' }, JSON.stringify(r))
        ),
        h('span', { class: 'pill ' + (isSkip ? 'sk' : 'lo') }, isSkip ? 'skip' : 'low'),
        h('button', {
          type: 'button',
          class: 'danger btn-sm',
          onclick: e => {
            e.stopPropagation();
            pushUndo();
            delete data.world.tiles.lower[id];
            commit();
            renderInspector();
          },
        }, '×')
      ));
    });
    if (!shownLower) {
      lowerList.appendChild(h('div', { class: 'sub-empty' }, query ? 'No matching lower rules' : 'No lower tile rules defined'));
    }
  }
}

function initRulesPanel() {
  const bindNull = bindPanelNull;

  document.getElementById('ruleSearch').addEventListener('input', renderRulesList);

  bindNull('compNull', 'world.composites', () => [], () => {
    if (data.world.composites === null && selection && selection.compIdx != null) selection = null;
    renderInspector();
    updateSelStatus();
  });
  bindNull('colsNull', 'world.tiles.collections', () => [], () => {
    if (data.world.tiles.collections === null && selection && selection.colIdx != null) selection = null;
    renderInspector();
    updateSelStatus();
  });
  bindNull('upperNull', 'world.tiles.upper', () => ({}), renderInspector);
  bindNull('lowerNull', 'world.tiles.lower', () => ({}), renderInspector);

  document.getElementById('btnAddCompManual').addEventListener('click', () => {
    pushUndo();
    const list = ensureSectionObject('world.composites', () => []);
    list.push(makeEmptyComposite([[14, 15], [20, 21]], `Composite ${list.length + 1}`));
    selection = { layer: 'upper', indices: [], matrix: null, compIdx: list.length - 1, colIdx: null };
    syncNullCheckboxes();
    switchTab('sel');
    renderInspector();
    commit();
    updateSelStatus();
  });

  document.getElementById('btnAddCollection').addEventListener('click', () => {
    pushUndo();
    const cols = ensureSectionObject('world.tiles.collections', () => []);
    const seed = (selection && selection.layer === 'upper' && selection.compIdx == null && selection.colIdx == null && selection.indices.length)
      ? selection.indices.filter(id => id > 0)
      : [];
    cols.push({ ...makeEmptyUpperRule('billboard'), tiles: seed });
    selection = { layer: 'upper', indices: [], matrix: null, compIdx: null, colIdx: cols.length - 1 };
    syncNullCheckboxes();
    switchTab('sel');
    renderInspector();
    commit();
    updateSelStatus();
  });

  document.getElementById('btnAddCycle').addEventListener('click', () => {
    pushUndo();
    const cols = ensureSectionObject('world.tiles.collections', () => []);
    const seed = (selection && selection.layer === 'upper' && selection.compIdx == null && selection.colIdx == null && selection.indices.length)
      ? selection.indices.filter(id => id > 0)
      : [14, 15, 16, 17];
    cols.push({ ...makeEmptyUpperRule('billboard'), cycle: seed });
    selection = { layer: 'upper', indices: [], matrix: null, compIdx: null, colIdx: cols.length - 1 };
    syncNullCheckboxes();
    switchTab('sel');
    renderInspector();
    commit();
    updateSelStatus();
  });

  document.getElementById('btnPickAddUpper').addEventListener('click', () => {
    startTilePicker('upper', 'new upper rule', picked => {
      pushUndo();
      const upper = ensureSectionObject('world.tiles.upper', () => ({}));
      if (upper[picked] === undefined) upper[picked] = makeEmptyUpperRule('billboard');
      selection = { layer: 'upper', indices: [picked], matrix: null, compIdx: null, colIdx: null };
      syncNullCheckboxes();
      switchTab('sel');
      renderInspector();
      commit();
      updateSelStatus();
    });
  });

  document.getElementById('btnPickAddLower').addEventListener('click', () => {
    startTilePicker('lower', 'new lower rule', picked => {
      pushUndo();
      const lower = ensureSectionObject('world.tiles.lower', () => ({}));
      if (lower[picked] === undefined) lower[picked] = { height: 1 };
      selection = { layer: 'lower', indices: [picked], matrix: null, compIdx: null, colIdx: null };
      syncNullCheckboxes();
      switchTab('sel');
      renderInspector();
      commit();
      updateSelStatus();
    });
  });

  document.getElementById('btnQuickD').addEventListener('click', () => {
    pushUndo();
    const lower = ensureSectionObject('world.tiles.lower', () => ({}));
    for (let i = 6; i <= 17; i++) lower[i] = { height: 1 };
    syncNullCheckboxes();
    commit();
    renderInspector();
    toast('Set D-autotiles (6–17) height = 1');
  });
}
