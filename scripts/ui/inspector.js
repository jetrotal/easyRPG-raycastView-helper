'use strict';

let activeApplyFn = null;

function renderInspector() {
  const box = document.getElementById('inspectorContent');
  box.innerHTML = '';
  activeApplyFn = null;

  if (!selection) {
    box.appendChild(h('div', { class: 'card' },
      h('h3', {}, 'Tile Inspector'),
      h('p', { class: 'hint' }, 'Click any tile on the chipset to configure its raycast rule.'),
      h('div', { class: 'sub-empty' }, 'No tile selected yet · Shift/Ctrl+Click to bulk-select · Drag Upper tiles for a Composite billboard')
    ));
    return;
  }

  if (selection.compIdx != null) {
    const comp = Array.isArray(data.world.composites) ? data.world.composites[selection.compIdx] : null;
    if (!comp) {
      selection = null;
      renderInspector();
      return;
    }
    renderCompositeInspector(box, comp, selection.compIdx);
    return;
  }

  if (selection.colIdx != null) {
    const colEntry = Array.isArray(data.world.tiles.collections) ? data.world.tiles.collections[selection.colIdx] : null;
    if (!colEntry) {
      selection = null;
      renderInspector();
      return;
    }
    renderCollectionInspector(box, colEntry, selection.colIdx);
    return;
  }

  if (!selection.indices || selection.indices.length === 0) {
    selection = null;
    renderInspector();
    return;
  }

  if (selection.matrix && selection.layer === 'upper') {
    const preview = h('canvas', { class: 'preview-frame' });
    drawCompositePreview(preview, selection.matrix, 96);
    const rows = selection.matrix.length;
    const cols = selection.matrix[0].length;

    box.appendChild(h('div', { class: 'card' },
      h('h3', {}, `Upper Matrix (${cols}×${rows})`),
      h('div', { class: 'tile-preview-box' },
        preview,
        h('div', { style: 'flex:1;display:flex;flex-direction:column;gap:6px;min-width:0' },
          h('div', { style: 'font-size:11px;font-family:ui-monospace,monospace;color:#8ce0ff;word-break:break-all' }, JSON.stringify(selection.matrix)),
          h('div', { class: 'row' },
            h('button', {
              type: 'button',
              class: 'primary btn-sm',
              onclick: () => {
                pushUndo();
                const list = ensureSectionObject('world.composites', () => []);
                list.push(makeEmptyComposite(clone(selection.matrix), `Composite ${list.length + 1}`));
                selection = { layer: 'upper', indices: [], matrix: null, compIdx: list.length - 1, colIdx: null };
                syncNullCheckboxes();
                commit();
                renderInspector();
                updateSelStatus();
                toast('Created Composite billboard');
              },
            }, 'Create Composite'),
            h('button', {
              type: 'button',
              class: 'btn-sm',
              onclick: () => {
                const unique = selection.indices.filter(id => id > 0);
                if (!unique.length) return;
                pushUndo();
                const colsList = ensureSectionObject('world.tiles.collections', () => []);
                colsList.push({ ...makeEmptyUpperRule('billboard'), tiles: unique });
                selection = { layer: 'upper', indices: [], matrix: null, compIdx: null, colIdx: colsList.length - 1 };
                syncNullCheckboxes();
                commit();
                renderInspector();
                updateSelStatus();
                toast(`Created collection (${unique.length} tiles)`);
              },
            }, 'Create Collection'),
            h('button', {
              type: 'button',
              class: 'danger btn-sm',
              onclick: () => {
                pushUndo();
                const upper = ensureSectionObject('world.tiles.upper', () => ({}));
                selection.indices.forEach(id => {
                  if (id > 0) upper[id] = { mode: 'skip' };
                });
                syncNullCheckboxes();
                commit();
                renderInspector();
                toast(`Marked ${selection.indices.length} tiles as skip`);
              },
            }, 'Mark All Skip')
          )
        )
      ),
      h('p', { class: 'hint' }, 'Or configure all selected tiles individually below:')
    ));
  }

  if (selection.layer === 'lower') {
    renderLowerInspector(box, selection.indices);
  } else {
    renderUpperInspector(box, selection.indices);
  }
}

function buildUpperRuleFieldsUI(uObj, { allowLayers = true, allowAngles = true, hideAngles = false, defaultTile = 14, onDirty = () => {} } = {}) {
  const modeSel = h('select', {},
    UPPER_MODES.map(m => h('option', { value: m.val, selected: (uObj.mode || 'auto') === m.val }, m.label))
  );
  const modeDesc = h('p', { class: 'hint' });

  const off = Array.isArray(uObj.offset) ? uObj.offset : ['', ''];
  const elevIn = h('input', { type: 'number', step: '0.1', value: uObj.elevation ?? '', placeholder: '0', oninput: onDirty });
  const elevRelChk = h('input', { type: 'checkbox', checked: uObj.elevation_relative !== false, onchange: onDirty });
  const hIn = h('input', { type: 'number', step: '0.1', min: '0.05', value: uObj.height ?? '', placeholder: '1', oninput: onDirty });
  const offXIn = h('input', { type: 'number', step: '0.1', value: off[0] ?? '', placeholder: '0', oninput: onDirty });
  const offYIn = h('input', { type: 'number', step: '0.1', value: off[1] ?? '', placeholder: '0', oninput: onDirty });
  const dbIn = h('input', { type: 'number', step: '0.05', value: uObj.depth_bias ?? '', placeholder: '0', oninput: onDirty });
  const sqChk = h('input', { type: 'checkbox', checked: uObj.square !== false, onchange: onDirty });
  const repChk = h('input', { type: 'checkbox', checked: !!uObj.repeat, onchange: onDirty });

  const selectedFaces = new Set(
    Array.isArray(uObj.faces) && uObj.faces.length ? uObj.faces.map(f => String(f).toLowerCase()) : ALL_FACES
  );
  const faceBtns = ALL_FACES.map(face => {
    const btn = h('button', {
      type: 'button',
      class: 'face-pill' + (selectedFaces.has(face) ? ' on' : ''),
      onclick: () => {
        if (selectedFaces.has(face) && selectedFaces.size > 1) selectedFaces.delete(face);
        else selectedFaces.add(face);
        btn.classList.toggle('on', selectedFaces.has(face));
        onDirty();
      },
    }, face);
    return btn;
  });

  const layersDraft = Array.isArray(uObj.layers) ? clone(uObj.layers) : [];
  const layersListEl = h('div', { class: 'list-stack' });

  const renderLayersEditor = () => {
    layersListEl.innerHTML = '';
    if (!layersDraft.length) {
      layersListEl.appendChild(h('div', { class: 'sub-empty' }, 'No extra stacked layers'));
      return;
    }
    layersDraft.forEach((layer, li) => {
      const lOff = Array.isArray(layer.offset) ? layer.offset : ['', ''];
      const thumb = h('canvas', { class: 'preview-frame' });
      drawTileToCanvas(thumb, 'upper', parseInt(layer.tile, 10) || 0, 26);
      const tileIn = h('input', {
        type: 'number', min: '1', max: '143', step: '1', value: layer.tile ?? '', placeholder: 'ID', style: 'width:56px',
        oninput: e => {
          layer.tile = parseOptNum(e.target.value, true);
          drawTileToCanvas(thumb, 'upper', parseInt(layer.tile, 10) || 0, 26);
          onDirty();
        },
      });
      layersListEl.appendChild(h('div', { class: 'sub-card' },
        h('div', { class: 'sub-card-head' },
          h('span', { class: 'row', style: 'gap:6px' }, thumb, `Layer #${li + 1}`),
          h('button', {
            type: 'button',
            class: 'danger btn-sm',
            onclick: () => { layersDraft.splice(li, 1); renderLayersEditor(); onDirty(); },
          }, 'Remove')
        ),
        h('div', { class: 'row-nowrap' },
          h('span', { class: 'hint' }, 'tile'),
          tileIn,
          h('button', {
            type: 'button',
            class: 'btn-sm',
            onclick: () => startTilePicker('upper', `Layer #${li + 1} tile`, picked => {
              layer.tile = picked;
              tileIn.value = picked;
              drawTileToCanvas(thumb, 'upper', picked, 26);
              onDirty();
            }),
          }, 'Pick'),
          h('span', { class: 'hint', style: 'margin-left:auto' }, 'elev'),
          h('input', {
            type: 'number', step: '0.1', value: layer.elevation ?? '', placeholder: '0', style: 'width:56px',
            oninput: e => { layer.elevation = parseOptNum(e.target.value); onDirty(); },
          })
        ),
        h('div', { class: 'grid4' },
          h('div', { class: 'field' }, h('label', {}, 'height'),
            h('input', { type: 'number', step: '0.1', min: '0.05', value: layer.height ?? '', placeholder: 'auto',
              oninput: e => { layer.height = parseOptNum(e.target.value); onDirty(); } })
          ),
          h('div', { class: 'field' }, h('label', {}, 'off X'),
            h('input', { type: 'number', step: '0.1', value: lOff[0] ?? '', placeholder: '0',
              oninput: e => {
                const cur = Array.isArray(layer.offset) ? layer.offset : ['', ''];
                layer.offset = [parseOptNum(e.target.value), cur[1]];
                onDirty();
              } })
          ),
          h('div', { class: 'field' }, h('label', {}, 'off Y'),
            h('input', { type: 'number', step: '0.1', value: lOff[1] ?? '', placeholder: '0',
              oninput: e => {
                const cur = Array.isArray(layer.offset) ? layer.offset : ['', ''];
                layer.offset = [cur[0], parseOptNum(e.target.value)];
                onDirty();
              } })
          ),
          h('div', { class: 'field' }, h('label', {}, 'bias'),
            h('input', { type: 'number', step: '0.05', value: layer.depth_bias ?? '', placeholder: '0',
              oninput: e => { layer.depth_bias = parseOptNum(e.target.value); onDirty(); } })
          )
        )
      ));
    });
  };
  renderLayersEditor();

  const anglesEditor = (!hideAngles && allowAngles)
    ? createAnglesEditor(uObj, onDirty, { isComposite: false, defaultTile })
    : null;

  const angleOffIn = (!hideAngles && !allowAngles) ? h('input', { type: 'number', step: '1', value: uObj.angle_offset ?? '', placeholder: '0', oninput: onDirty }) : null;
  const angleSrcSel = (!hideAngles && !allowAngles) ? h('select', { onchange: onDirty },
    h('option', { value: '', selected: (uObj.angle_source || '') !== 'relative' }, 'camera'),
    h('option', { value: 'relative', selected: uObj.angle_source === 'relative' }, 'relative')
  ) : null;
  const cycleAngleCard = (!hideAngles && !allowAngles) ? h('div', { class: 'sub-card' },
    h('div', { class: 'sub-card-head' }, 'Cycle Orientation'),
    h('p', { class: 'hint' }, 'Cycle entries auto-generate directional angle variants from the ordered tile list above.'),
    h('div', { class: 'grid2' },
      h('div', { class: 'field' }, h('label', {}, 'angle_offset°'), angleOffIn),
      h('div', { class: 'field' }, h('label', {}, 'angle_source'), angleSrcSel)
    )
  ) : null;

  const elevRow = h('div', { class: 'field' }, h('label', {}, 'elevation'), elevIn);
  const heightRow = h('div', { class: 'field' }, h('label', {}, 'height'), hIn);
  const offXRow = h('div', { class: 'field' }, h('label', {}, 'offset X'), offXIn);
  const offYRow = h('div', { class: 'field' }, h('label', {}, 'offset Y'), offYIn);
  const dbRow = h('div', { class: 'field' }, h('label', {}, 'depth_bias'), dbIn);
  const elevRelWrap = h('label', { class: 'check-row' }, elevRelChk, 'elevation_relative');
  const sqWrap = h('label', { class: 'check-row' }, sqChk, 'square');
  const repWrap = h('label', { class: 'check-row' }, repChk, 'repeat vertically');
  const flagsRow = h('div', { class: 'row', style: 'gap:12px' }, elevRelWrap, sqWrap, repWrap);

  const wallFacesCard = h('div', { class: 'field' },
    h('label', {}, 'faces (wall_decal sides)'),
    h('div', { class: 'face-toggles' }, faceBtns)
  );

  const layersCard = h('div', { class: 'field' },
    h('label', {},
      h('span', {}, 'layers (stacked billboards)'),
      h('button', {
        type: 'button',
        class: 'btn-sm',
        onclick: () => {
          layersDraft.push({ tile: defaultTile > 0 ? defaultTile : 1, elevation: 1, height: '', offset: ['', ''], depth_bias: '' });
          renderLayersEditor();
          onDirty();
        },
      }, '+ Add Layer')
    ),
    layersListEl
  );

  const syncModeFields = () => {
    const m = modeSel.value;
    modeDesc.textContent = getUpperModeMeta(m).desc;

    const isSkip = m === 'skip';
    const isBB = m === 'billboard' || m === 'auto';
    const isExt = m === 'extrude';
    const isWall = m === 'wall_decal';

    elevRow.style.display = isSkip ? 'none' : 'flex';
    elevRelWrap.style.display = isSkip ? 'none' : 'inline-flex';
    heightRow.style.display = (isBB || isExt || isWall) ? 'flex' : 'none';
    offXRow.style.display = isBB ? 'flex' : 'none';
    offYRow.style.display = isBB ? 'flex' : 'none';
    dbRow.style.display = isBB ? 'flex' : 'none';
    sqWrap.style.display = isBB ? 'inline-flex' : 'none';
    repWrap.style.display = isWall ? 'inline-flex' : 'none';
    wallFacesCard.style.display = isWall ? 'flex' : 'none';
    layersCard.style.display = (allowLayers && isBB) ? 'flex' : 'none';
    if (anglesEditor) anglesEditor.el.style.display = isBB ? 'flex' : 'none';
    if (cycleAngleCard) cycleAngleCard.style.display = isBB ? 'flex' : 'none';
    flagsRow.style.display = isSkip ? 'none' : 'flex';
  };
  modeSel.addEventListener('change', () => { syncModeFields(); onDirty(); });
  syncModeFields();

  const elements = [
    h('div', { class: 'field' }, h('label', {}, 'mode'), modeSel, modeDesc),
    h('div', { class: 'grid2' }, elevRow, heightRow, offXRow, offYRow, dbRow),
    wallFacesCard,
    flagsRow,
    layersCard,
    !hideAngles ? (anglesEditor ? anglesEditor.el : cycleAngleCard) : null,
  ];

  const read = () => {
    const mode = modeSel.value;
    const obj = makeEmptyUpperRule(mode);
    if (mode !== 'skip') {
      obj.elevation = parseOptNum(elevIn.value);
      obj.elevation_relative = elevRelChk.checked;
    }
    if (mode === 'billboard' || mode === 'auto' || mode === 'extrude' || mode === 'wall_decal') {
      obj.height = parseOptNum(hIn.value);
    }
    if (mode === 'billboard' || mode === 'auto') {
      obj.offset = [parseOptNum(offXIn.value), parseOptNum(offYIn.value)];
      obj.depth_bias = parseOptNum(dbIn.value);
      obj.square = sqChk.checked;
      if (allowLayers && layersDraft.length) {
        obj.layers = layersDraft
          .filter(l => isSet(l.tile) && Number(l.tile) > 0)
          .map(l => ({
            tile: parseInt(l.tile, 10),
            ...(isSet(l.elevation) ? { elevation: Number(l.elevation) } : {}),
            ...(isSet(l.height) ? { height: Math.max(0.05, Number(l.height)) } : {}),
            ...(Array.isArray(l.offset) && ((Number(l.offset[0]) || 0) !== 0 || (Number(l.offset[1]) || 0) !== 0)
              ? { offset: [Number(l.offset[0]) || 0, Number(l.offset[1]) || 0] }
              : {}),
            ...(isSet(l.depth_bias) ? { depth_bias: Number(l.depth_bias) } : {}),
          }));
      }
      if (!hideAngles) {
        if (anglesEditor) {
          const ang = anglesEditor.read(normalizeTileAngleVariant);
          if (!ang.ok) return { ok: false };
          obj.angle_offset = ang.angle_offset;
          obj.angle_source = ang.angle_source;
          obj.mirror_sides = ang.mirror_sides;
          obj.angles = ang.angles;
        } else {
          obj.angle_offset = parseOptNum(angleOffIn.value);
          obj.angle_source = angleSrcSel.value;
        }
      }
    }
    if (mode === 'wall_decal') {
      obj.repeat = repChk.checked;
      obj.faces = selectedFaces.size < 4 ? Array.from(selectedFaces) : [];
    }
    return { ok: true, value: obj };
  };

  return { elements, read, modeSel };
}

function renderCollectionInspector(box, colEntry, colIdx) {
  const isCycle = Array.isArray(colEntry.cycle);
  const dirtyBadge = h('span', { class: 'dirty-badge' }, 'Unsaved');
  const markDirty = () => dirtyBadge.classList.add('show');

  const headerRow = h('h3', {},
    h('span', { class: 'row', style: 'gap:6px' },
      isCycle ? `Cycle #${colIdx}` : `Collection #${colIdx}`,
      dirtyBadge
    ),
    h('span', { class: 'row', style: 'gap:4px' },
      h('button', {
        type: 'button',
        class: 'btn-sm',
        onclick: () => {
          pushUndo();
          data.world.tiles.collections.push(clone(colEntry));
          selection = { layer: 'upper', indices: [], matrix: null, compIdx: null, colIdx: data.world.tiles.collections.length - 1 };
          commit();
          renderInspector();
          updateSelStatus();
          toast('Duplicated entry');
        },
      }, 'Duplicate'),
      h('button', {
        type: 'button',
        class: 'danger btn-sm',
        onclick: () => {
          pushUndo();
          data.world.tiles.collections.splice(colIdx, 1);
          selection = null;
          commit();
          renderInspector();
          updateSelStatus();
        },
      }, 'Delete')
    )
  );

  if (isCycle) {
    const cycleUI = createCycleVisualEditor(colEntry, markDirty);
    const ruleUI = buildUpperRuleFieldsUI(colEntry, {
      allowLayers: true,
      allowAngles: false,
      hideAngles: true,
      defaultTile: (colEntry.cycle || []).find(id => id > 0) || 14,
      onDirty: markDirty,
    });
    cycleUI.setMode(ruleUI.modeSel.value);
    ruleUI.modeSel.addEventListener('change', () => cycleUI.setMode(ruleUI.modeSel.value));

    const applyCycle = () => {
      const cycRes = cycleUI.read();
      if (!cycRes.ok) return;
      const ruleRes = ruleUI.read();
      if (!ruleRes.ok) return;

      pushUndo();
      const list = ensureSectionObject('world.tiles.collections', () => []);
      const updated = ruleRes.value;
      updated.cycle = cycRes.cycle;
      updated.angle_offset = cycRes.angle_offset;
      updated.angle_source = cycRes.angle_source;
      delete updated.tiles;
      list[colIdx] = updated;
      syncNullCheckboxes();
      commit();
      renderInspector();
      updateSelStatus();
      toast(`Saved cycle #${colIdx}`);
    };
    activeApplyFn = applyCycle;

    box.appendChild(h('div', { class: 'card' },
      headerRow,
      cycleUI.el,
      ruleUI.elements,
      h('button', { type: 'button', class: 'primary', onclick: applyCycle }, 'Apply Rule (Ctrl+Enter)')
    ));
    return;
  }

  // Collection mode: Visual draggable Group Tiles tray + Directional Cross & Turntable
  let tiles = Array.isArray(colEntry.tiles)
    ? colEntry.tiles.map(v => parseInt(v, 10)).filter(n => Number.isFinite(n) && n > 0 && n < 144)
    : [];

  const manualIdsIn = h('input', {
    type: 'text',
    value: tiles.join(', '),
    placeholder: 'e.g. 14, 15, 20, 21',
    oninput: () => {
      tiles = parseIdListText(manualIdsIn.value, false);
      renderTray();
      crossUI.setDefaultTile(tiles[0] || 14);
      markDirty();
    },
  });

  const trayEl = h('div', { class: 'tile-tray' });
  const paintBtn = h('button', { type: 'button', class: 'btn-sm', title: 'Click multiple chipset tiles to add them continuously' }, '+ Paint');

  const syncManualInput = () => {
    if (document.activeElement !== manualIdsIn) manualIdsIn.value = tiles.join(', ');
  };

  const crossUI = createCollectionCrossEditor(colEntry, markDirty, {
    defaultTile: tiles[0] || 14,
  });

  const renderTray = () => {
    trayEl.innerHTML = '';
    if (!tiles.length) {
      trayEl.appendChild(h('div', { class: 'sub-empty', style: 'width:100%' }, 'Click + Paint or + Pick to add upper tiles'));
      return;
    }
    tiles.forEach((tid, i) => {
      const thumb = h('canvas', { class: 'preview-frame' });
      drawTileToCanvas(thumb, 'upper', tid, 26);
      const chip = h('div', {
        class: 'tray-chip',
        draggable: 'true',
        title: `Upper ${tid} — drag onto a cross face to assign it`,
      },
        thumb,
        h('span', { class: 'tray-id' }, tid),
        h('button', {
          type: 'button',
          class: 'chip-x',
          title: 'Remove tile from group',
          onclick: () => {
            tiles.splice(i, 1);
            syncManualInput();
            renderTray();
            crossUI.setDefaultTile(tiles[0] || 14);
            markDirty();
          },
        }, '×')
      );
      chip.addEventListener('dragstart', e => {
        chip.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'tile', tile: tid }));
      });
      chip.addEventListener('dragend', () => chip.classList.remove('is-dragging'));
      trayEl.appendChild(chip);
    });
  };
  renderTray();

  paintBtn.addEventListener('click', () => {
    if (paintBtn.classList.contains('active')) {
      cancelAllPickModes();
      return;
    }
    paintBtn.classList.add('active');
    startTilePicker('upper', `collection #${colIdx} (click tiles, Esc to stop)`, picked => {
      if (!tiles.includes(picked)) {
        tiles.push(picked);
        syncManualInput();
        renderTray();
        crossUI.setDefaultTile(tiles[0] || 14);
        markDirty();
        toast(`Added Upper ${picked} to collection`);
      } else {
        toast(`Upper ${picked} is already in this collection`);
      }
      return true;
    }, {
      toast: 'Paint mode: click upper tiles on chipset (Esc to stop)',
      onEnd: () => paintBtn.classList.remove('active'),
    });
  });

  const ruleUI = buildUpperRuleFieldsUI(colEntry, {
    allowLayers: true,
    allowAngles: false,
    hideAngles: true,
    defaultTile: tiles[0] || 14,
    onDirty: markDirty,
  });
  crossUI.setMode(ruleUI.modeSel.value);
  ruleUI.modeSel.addEventListener('change', () => crossUI.setMode(ruleUI.modeSel.value));

  const applyCol = () => {
    if (!tiles.length) {
      toast('Add at least one tile ID');
      return;
    }
    const ruleRes = ruleUI.read();
    if (!ruleRes.ok) return;
    const angRes = crossUI.read();
    if (!angRes.ok) return;

    pushUndo();
    const list = ensureSectionObject('world.tiles.collections', () => []);
    const updated = ruleRes.value;
    updated.tiles = tiles.slice();
    updated.angle_offset = angRes.angle_offset;
    updated.angle_source = angRes.angle_source;
    updated.mirror_sides = angRes.mirror_sides;
    updated.angles = angRes.angles;
    delete updated.cycle;
    list[colIdx] = updated;
    syncNullCheckboxes();
    commit();
    renderInspector();
    updateSelStatus();
    toast(`Saved collection #${colIdx}`);
  };
  activeApplyFn = applyCol;

  box.appendChild(h('div', { class: 'card' },
    headerRow,
    h('div', { class: 'sub-card' },
      h('div', { class: 'sub-card-head' },
        h('span', {}, `Group Tiles (${tiles.length})`),
        h('span', { class: 'row', style: 'gap:4px' },
          paintBtn,
          h('button', {
            type: 'button',
            class: 'btn-sm',
            onclick: () => startTilePicker('upper', `collection #${colIdx}`, picked => {
              if (!tiles.includes(picked)) {
                tiles.push(picked);
                syncManualInput();
                renderTray();
                crossUI.setDefaultTile(tiles[0] || 14);
                markDirty();
              }
            }),
          }, '+ Pick')
        )
      ),
      trayEl,
      h('p', { class: 'hint' }, 'Drag any tile chip below onto a Front / Right / Back / Left box.'),
      h('details', { class: 'raw-json-details' },
        h('summary', {}, 'Edit tile IDs manually'),
        h('div', { class: 'field', style: 'margin-top:6px' }, manualIdsIn)
      )
    ),
    crossUI.el,
    ruleUI.elements,
    h('button', { type: 'button', class: 'primary', onclick: applyCol }, 'Apply Rule (Ctrl+Enter)')
  ));
}

function parseIdListText(text, allowZeroOrNeg = false) {
  return String(text || '')
    .split(/[\s,]+/)
    .map(s => parseInt(s, 10))
    .filter(n => Number.isFinite(n) && (allowZeroOrNeg ? n >= -1 : n > 0) && n < 144);
}

function renderCompositeInspector(box, comp, idx) {
  const preview = h('canvas', { class: 'preview-frame' });
  drawCompositePreview(preview, comp.tiles, 112);

  const colsCount = Math.max(1, ...comp.tiles.map(r => r.length));
  const gridEl = h('div', {
    class: 'matrix-grid',
    style: `grid-template-columns: repeat(${colsCount}, 44px)`,
  });

  comp.tiles.forEach((row, r) => {
    row.forEach((tid, c) => {
      const cellDiv = h('div', {
        class: 'matrix-cell' + (tid === 0 ? ' is-empty' : tid < 0 ? ' is-wild' : ''),
        title: 'Click to cycle: tile ID → 0 (empty required) → -1 (wildcard) → restore',
      });
      if (tid > 0) {
        const tc = h('canvas');
        drawTileToCanvas(tc, 'upper', tid, 32);
        cellDiv.appendChild(tc);
        cellDiv.appendChild(h('span', { class: 'badge' }, tid));
      } else if (tid === 0) {
        cellDiv.textContent = '0';
        cellDiv.appendChild(h('span', { class: 'badge' }, 'empty'));
      } else {
        cellDiv.textContent = '*';
        cellDiv.appendChild(h('span', { class: 'badge' }, 'wild'));
      }
      cellDiv.addEventListener('click', () => {
        pushUndo();
        const key = `${r},${c}`;
        if (tid > 0) {
          comp._orig = comp._orig || {};
          comp._orig[key] = tid;
          comp.tiles[r][c] = 0;
        } else if (tid === 0) {
          comp.tiles[r][c] = -1;
        } else {
          const fallback = (comp._orig && comp._orig[key]) || 0;
          if (fallback > 0) {
            comp.tiles[r][c] = fallback;
          } else {
            const picked = parseInt(prompt('Upper tile ID (1–143):', '14') || '0', 10);
            comp.tiles[r][c] = Number.isFinite(picked) && picked >= 0 ? picked : 0;
          }
        }
        commit();
        renderInspector();
      });
      gridEl.appendChild(cellDiv);
    });
  });

  const upperMap = isPlainObject(data.world.tiles.upper) ? data.world.tiles.upper : {};
  const conflicts = [];
  comp.tiles.forEach(row => row.forEach(tid => {
    if (tid > 0 && upperMap[tid] !== undefined && !conflicts.includes(tid)) {
      conflicts.push(tid);
    }
  }));

  const off = Array.isArray(comp.offset) ? comp.offset : ['', ''];
  const sc = Array.isArray(comp.scale) ? comp.scale : ['', ''];
  const rotNorm = isSet(comp.rotate) ? (((parseInt(comp.rotate, 10) || 0) % 360) + 360) % 360 : 0;
  const rawTiles = h('textarea', { rows: '3' }, JSON.stringify(comp.tiles));
  const rawErr = h('div', { class: 'err-inline' });

  const nameIn = h('input', {
    type: 'text',
    value: comp._name || '',
    placeholder: 'e.g. Stone Castle (optional helper label)',
    onchange: e => { comp._name = e.target.value; saveLocal(); renderRulesList(); refreshJsonOutput(); },
  });
  const heightIn = h('input', {
    type: 'number', step: '0.1', min: '0.05', value: comp.height ?? '', placeholder: 'auto',
    onchange: e => {
      pushUndo();
      const n = parseOptNum(e.target.value);
      comp.height = n === '' ? '' : Math.max(0.05, n);
      commit();
    },
  });
  const anchorSel = h('select', {
    onchange: e => { pushUndo(); comp.anchor = e.target.value; commit(); },
  },
    h('option', { value: 'bottom', selected: (comp.anchor || 'bottom') === 'bottom' }, 'bottom (base row)'),
    h('option', { value: 'center', selected: comp.anchor === 'center' }, 'center (footprint)')
  );
  const elevIn = h('input', {
    type: 'number', step: '0.1', value: comp.elevation ?? 0,
    onchange: e => { pushUndo(); comp.elevation = parseFloat(e.target.value) || 0; commit(); },
  });
  const elevRelChk = h('input', {
    type: 'checkbox', checked: comp.elevation_relative !== false,
    onchange: e => { pushUndo(); comp.elevation_relative = e.target.checked; commit(); },
  });
  const offXIn = h('input', {
    type: 'number', step: '0.1', value: off[0] ?? '', placeholder: '0',
    onchange: e => {
      pushUndo();
      const cur = Array.isArray(comp.offset) ? comp.offset : ['', ''];
      comp.offset = [parseOptNum(e.target.value), cur[1]];
      commit();
    },
  });
  const offYIn = h('input', {
    type: 'number', step: '0.1', value: off[1] ?? '', placeholder: '0',
    onchange: e => {
      pushUndo();
      const cur = Array.isArray(comp.offset) ? comp.offset : ['', ''];
      comp.offset = [cur[0], parseOptNum(e.target.value)];
      commit();
    },
  });
  const dbIn = h('input', {
    type: 'number', step: '0.05', value: comp.depth_bias ?? 0,
    onchange: e => { pushUndo(); comp.depth_bias = parseFloat(e.target.value) || 0; commit(); },
  });
  const opacityIn = h('input', {
    type: 'number', min: '0', max: '255', step: '1', value: comp.opacity ?? 255,
    onchange: e => {
      pushUndo();
      const n = parseOptNum(e.target.value, true);
      comp.opacity = n === '' ? 255 : Math.max(0, Math.min(255, n));
      commit();
    },
  });
  const rotateSel = h('select', {
    onchange: e => { pushUndo(); comp.rotate = e.target.value === '0' ? '' : parseInt(e.target.value, 10); commit(); },
  },
    h('option', { value: '0', selected: rotNorm === 0 }, '0°'),
    h('option', { value: '90', selected: rotNorm === 90 }, '90°'),
    h('option', { value: '180', selected: rotNorm === 180 }, '180°'),
    h('option', { value: '270', selected: rotNorm === 270 }, '270°')
  );
  const scaleXIn = h('input', {
    type: 'number', step: '0.05', min: '0.05', value: sc[0] ?? '', placeholder: '1',
    onchange: e => {
      pushUndo();
      const cur = Array.isArray(comp.scale) ? comp.scale : ['', ''];
      comp.scale = [parseOptNum(e.target.value), cur[1]];
      commit();
    },
  });
  const scaleYIn = h('input', {
    type: 'number', step: '0.05', min: '0.05', value: sc[1] ?? '', placeholder: '1',
    onchange: e => {
      pushUndo();
      const cur = Array.isArray(comp.scale) ? comp.scale : ['', ''];
      comp.scale = [cur[0], parseOptNum(e.target.value)];
      commit();
    },
  });
  const flipXChk = h('input', {
    type: 'checkbox', checked: !!comp.flip_x,
    onchange: e => { pushUndo(); comp.flip_x = e.target.checked; commit(); },
  });
  const flipYChk = h('input', {
    type: 'checkbox', checked: !!comp.flip_y,
    onchange: e => { pushUndo(); comp.flip_y = e.target.checked; commit(); },
  });

  const anglesDirty = h('span', { class: 'dirty-badge' }, 'Unsaved');
  let savedAnglesText = comp.angles ? JSON.stringify(comp.angles) : '';
  const anglesEditor = createAnglesEditor(comp, () => {
    anglesDirty.classList.toggle('show', anglesEditor.anglesJson.value.trim() !== savedAnglesText.trim());
  }, { isComposite: true });
  anglesEditor.angleOffIn.addEventListener('change', e => {
    pushUndo();
    comp.angle_offset = parseOptNum(e.target.value);
    commit();
  });
  anglesEditor.angleSrcSel.addEventListener('change', e => {
    pushUndo();
    comp.angle_source = e.target.value;
    commit();
  });
  anglesEditor.mirrorChk.addEventListener('change', e => {
    pushUndo();
    comp.mirror_sides = e.target.checked;
    commit();
  });
  const applyAngles = () => {
    const res = anglesEditor.read(normalizeCompositeAngleVariant);
    if (!res.ok) return;
    pushUndo();
    comp.angle_offset = res.angle_offset;
    comp.angle_source = res.angle_source;
    comp.mirror_sides = res.mirror_sides;
    comp.angles = res.angles;
    savedAnglesText = res.angles ? JSON.stringify(res.angles) : '';
    anglesDirty.classList.remove('show');
    commit();
    toast(res.angles ? 'Updated composite angles' : 'Cleared composite angles');
  };
  anglesEditor.el.appendChild(h('div', { class: 'row', style: 'justify-content:space-between' },
    anglesDirty,
    h('button', { type: 'button', class: 'btn-sm', onclick: applyAngles }, 'Apply Angles')
  ));
  activeApplyFn = applyAngles;

  box.appendChild(h('div', { class: 'card' },
    h('h3', {},
      h('span', {}, `Composite #${idx}`),
      h('span', { class: 'row', style: 'gap:4px' },
        h('button', {
          type: 'button',
          class: 'btn-sm',
          onclick: () => {
            pushUndo();
            const copy = clone(comp);
            copy._name = `${comp._name || `Composite ${idx + 1}`} copy`;
            data.world.composites.push(copy);
            selection = { layer: 'upper', indices: [], matrix: null, compIdx: data.world.composites.length - 1, colIdx: null };
            commit();
            renderInspector();
            updateSelStatus();
            toast('Duplicated composite');
          },
        }, 'Duplicate'),
        h('button', {
          type: 'button',
          class: 'danger btn-sm',
          onclick: () => {
            pushUndo();
            data.world.composites.splice(idx, 1);
            selection = null;
            commit();
            renderInspector();
            updateSelStatus();
          },
        }, 'Delete')
      )
    ),
    h('div', { class: 'tile-preview-box' }, preview, gridEl),
    h('p', { class: 'hint' }, 'Click matrix cells to cycle: tile ID → 0 (empty required) → * (-1 wildcard).'),
    conflicts.length > 0 && h('p', { class: 'warn' },
      `Tiles [${conflicts.join(', ')}] also have rules in world.tiles.upper. Matched composites consume them automatically.`
    ),
    h('div', { class: 'field' }, h('label', {}, 'Label (helper only, optional in JSON)'), nameIn),
    h('div', { class: 'grid2' },
      h('div', { class: 'field' }, h('label', {}, 'height'), heightIn),
      h('div', { class: 'field' }, h('label', {}, 'anchor'), anchorSel),
      h('div', { class: 'field' }, h('label', {}, 'elevation'), elevIn),
      h('div', { class: 'field', style: 'justify-content:flex-end' },
        h('label', { class: 'check-row' }, elevRelChk, 'elevation_relative')
      ),
      h('div', { class: 'field' }, h('label', {}, 'offset X'), offXIn),
      h('div', { class: 'field' }, h('label', {}, 'offset Y'), offYIn),
      h('div', { class: 'field' }, h('label', {}, 'depth_bias'), dbIn),
      h('div', { class: 'field' }, h('label', {}, 'opacity (0–255)'), opacityIn),
      h('div', { class: 'field' }, h('label', {}, 'rotate'), rotateSel),
      h('div', { class: 'field', style: 'justify-content:flex-end' },
        h('div', { class: 'row', style: 'gap:12px' },
          h('label', { class: 'check-row' }, flipXChk, 'flip_x'),
          h('label', { class: 'check-row' }, flipYChk, 'flip_y')
        )
      ),
      h('div', { class: 'field' }, h('label', {}, 'scale X'), scaleXIn),
      h('div', { class: 'field' }, h('label', {}, 'scale Y'), scaleYIn)
    ),
    anglesEditor.el,
    h('div', { class: 'field' },
      h('label', {}, 'Matrix JSON'),
      rawTiles,
      rawErr,
      h('button', {
        type: 'button',
        class: 'btn-sm',
        onclick: () => {
          try {
            const parsed = JSON.parse(rawTiles.value);
            const norm = normalizeTileGrid2D(parsed);
            if (!norm) {
              throw new Error('Must be a non-empty 2D array with at least one tile ID > 0.');
            }
            pushUndo();
            comp.tiles = norm;
            rawErr.classList.remove('show');
            commit();
            renderInspector();
            toast('Updated composite matrix');
          } catch (err) {
            rawErr.textContent = err.message;
            rawErr.classList.add('show');
          }
        },
      }, 'Apply Matrix')
    )
  ));
}

function renderLowerInspector(box, indices) {
  const first = indices[0];
  const lowerMap = isPlainObject(data.world.tiles.lower) ? data.world.tiles.lower : {};
  const existing = lowerMap[first];
  const rObj = isPlainObject(existing) ? clone(existing) : {};

  const preview = h('canvas', { class: 'preview-frame' });
  drawTileToCanvas(preview, 'lower', first, 48);

  const dirtyBadge = h('span', { class: 'dirty-badge' }, 'Unsaved');
  const markDirty = () => dirtyBadge.classList.add('show');

  const hIn = h('input', { type: 'number', step: '0.1', value: rObj.height ?? '', placeholder: 'default', oninput: markDirty });
  const sideIn = h('input', { type: 'number', step: '1', min: '-1', max: '161', value: rObj.side_tile ?? '', placeholder: 'same as top', oninput: markDirty });
  const skipChk = h('input', { type: 'checkbox', checked: !!rObj.skip, onchange: markDirty });

  const applyLower = () => {
    pushUndo();
    const lower = ensureSectionObject('world.tiles.lower', () => ({}));
    const hasH = hIn.value !== '';
    const hasS = sideIn.value !== '';
    const skip = skipChk.checked;
    if (!hasH && !hasS && !skip) {
      indices.forEach(i => delete lower[i]);
    } else {
      const obj = {};
      if (hasH) obj.height = parseFloat(hIn.value);
      if (hasS) obj.side_tile = parseInt(sideIn.value, 10);
      if (skip) obj.skip = true;
      indices.forEach(i => { lower[i] = clone(obj); });
    }
    syncNullCheckboxes();
    commit();
    renderInspector();
    toast(`Saved lower rule (${indices.length} tile${indices.length > 1 ? 's' : ''})`);
  };
  activeApplyFn = applyLower;

  box.appendChild(h('div', { class: 'card' },
    h('h3', {},
      h('span', { class: 'row', style: 'gap:6px' },
        indices.length === 1 ? `Lower Tile ${first}` : `Bulk Lower (${indices.length})`,
        dirtyBadge
      ),
      indices.some(i => lowerMap[i] !== undefined) && h('button', {
        type: 'button',
        class: 'danger btn-sm',
        onclick: () => {
          pushUndo();
          if (isPlainObject(data.world.tiles.lower)) {
            indices.forEach(i => delete data.world.tiles.lower[i]);
          }
          commit();
          renderInspector();
        },
      }, 'Remove')
    ),
    h('div', { class: 'tile-preview-box' },
      preview,
      h('div', { style: 'min-width:0;flex:1' },
        h('div', { style: 'font-weight:600' }, indices.length === 1 ? `world.tiles.lower["${first}"]` : `IDs: ${indices.join(', ')}`),
        h('div', { class: 'hint' }, existing === undefined ? 'No rule yet' : JSON.stringify(existing))
      )
    ),
    h('div', { class: 'grid2' },
      h('div', { class: 'field' }, h('label', {}, 'height'), hIn),
      h('div', { class: 'field' },
        h('label', {}, 'side_tile (lower 0–161)'),
        h('div', { class: 'row-nowrap' },
          sideIn,
          h('button', {
            type: 'button',
            class: 'btn-sm',
            onclick: () => {
              startTilePicker('lower', 'side_tile', picked => {
                sideIn.value = picked;
                markDirty();
                toast(`side_tile = ${picked}`);
              });
            },
          }, 'Pick')
        )
      )
    ),
    h('label', { class: 'check-row' }, skipChk, 'skip (omit wall geometry / show sky)'),
    h('button', { type: 'button', class: 'primary', onclick: applyLower }, 'Apply Rule (Ctrl+Enter)')
  ));
}

function renderUpperInspector(box, indices) {
  const first = indices[0];
  const upperMap = isPlainObject(data.world.tiles.upper) ? data.world.tiles.upper : {};
  const existing = upperMap[first];
  const uObj = isPlainObject(existing) ? clone(existing) : makeEmptyUpperRule('billboard');

  const preview = h('canvas', { class: 'preview-frame' });
  drawTileToCanvas(preview, 'upper', first, 48);

  const matchingComps = [];
  if (Array.isArray(data.world.composites)) {
    data.world.composites.forEach((c, ci) => {
      if (indices.some(id => Array.isArray(c.tiles) && c.tiles.some(r => r.includes(id)))) matchingComps.push(ci);
    });
  }

  const dirtyBadge = h('span', { class: 'dirty-badge' }, 'Unsaved');
  const markDirty = () => dirtyBadge.classList.add('show');

  const ruleUI = buildUpperRuleFieldsUI(uObj, {
    allowLayers: indices.length === 1,
    allowAngles: true,
    defaultTile: first > 0 ? first : 14,
    onDirty: markDirty,
  });

  const applyUpper = () => {
    const res = ruleUI.read();
    if (!res.ok) return;

    pushUndo();
    const upper = ensureSectionObject('world.tiles.upper', () => ({}));
    const exported = normalizeUpperRuleForExport(res.value);
    indices.forEach(i => {
      if (i > 0) upper[i] = clone(exported);
    });
    syncNullCheckboxes();
    commit();
    renderInspector();
    toast(`Saved upper rule (${indices.length} tile${indices.length > 1 ? 's' : ''})`);
  };
  activeApplyFn = applyUpper;

  box.appendChild(h('div', { class: 'card' },
    h('h3', {},
      h('span', { class: 'row', style: 'gap:6px' },
        indices.length === 1 ? `Upper Tile ${first}` : `Bulk Upper (${indices.length})`,
        dirtyBadge
      ),
      indices.some(i => upperMap[i] !== undefined) && h('button', {
        type: 'button',
        class: 'danger btn-sm',
        onclick: () => {
          pushUndo();
          if (isPlainObject(data.world.tiles.upper)) {
            indices.forEach(i => delete data.world.tiles.upper[i]);
          }
          commit();
          renderInspector();
        },
      }, 'Remove')
    ),
    h('div', { class: 'tile-preview-box' },
      preview,
      h('div', { style: 'min-width:0;flex:1' },
        h('div', { style: 'font-weight:600' }, indices.length === 1 ? `world.tiles.upper["${first}"]` : `IDs: ${indices.join(', ')}`),
        h('div', { class: 'hint' }, existing === undefined ? 'No rule yet (inherits default_upper_mode)' : JSON.stringify(existing)),
        matchingComps.length > 0 && h('div', { class: 'row', style: 'margin-top:4px' },
          matchingComps.map(ci => h('button', {
            type: 'button',
            class: 'btn-sm',
            style: 'border-color:var(--cyan);color:#8ce0ff',
            onclick: () => {
              selection = { layer: 'upper', indices: [], matrix: null, compIdx: ci, colIdx: null };
              renderInspector();
              renderMain();
              updateSelStatus();
            },
          }, `Edit Composite #${ci}`))
        )
      )
    ),
    ruleUI.elements,
    h('button', { type: 'button', class: 'primary', onclick: applyUpper }, 'Apply Rule (Ctrl+Enter)')
  ));
}
