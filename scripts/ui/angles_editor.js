'use strict';

const DIR_SLOTS = [
  { key: 'front', short: 'F', label: 'Front', deg: 0, compass: 'N' },
  { key: 'right', short: 'R', label: 'Right', deg: 90, compass: 'E' },
  { key: 'back', short: 'B', label: 'Back', deg: 180, compass: 'S' },
  { key: 'left', short: 'L', label: 'Left', deg: 270, compass: 'W' },
];

function normAngleDeg(deg) {
  let d = Number(deg) % 360;
  if (!Number.isFinite(d)) d = 0;
  if (d < 0) d += 360;
  return d;
}

// Matches RaycastView::SelectViewAngleIndex in raycast_billboards.cpp
function selectAngleSlotIdx(turntableDeg, offsetDeg, numAngles) {
  if (numAngles <= 1) return 0;
  const rel = normAngleDeg(turntableDeg + (Number(offsetDeg) || 0));
  return Math.floor((rel / 360) * numAngles + 0.5) % numAngles;
}

function readDragPayload(e) {
  try {
    return JSON.parse(e.dataTransfer.getData('text/plain') || 'null');
  } catch (_) {
    return null;
  }
}

function createAnglesEditor(srcObj, onChange, { isComposite = false, defaultTile = 14 } = {}) {
  const angleOffIn = h('input', {
    type: 'number',
    step: '1',
    value: srcObj.angle_offset ?? '',
    placeholder: '0',
    oninput: onChange,
  });
  const angleSrcSel = h('select', { onchange: onChange },
    h('option', { value: '', selected: (srcObj.angle_source || '') !== 'relative' }, 'camera'),
    h('option', { value: 'relative', selected: srcObj.angle_source === 'relative' }, 'relative')
  );
  const mirrorChk = h('input', {
    type: 'checkbox',
    checked: srcObj.mirror_sides !== false,
    onchange: onChange,
  });

  const placeholder = isComposite
    ? '{"front":{"flip_x":false},"sides":{"rotate":90}}'
    : `{"front":${defaultTile},"sides":"skip"}`;

  const anglesJson = h('textarea', {
    rows: '3',
    placeholder,
    oninput: onChange,
  }, srcObj.angles ? JSON.stringify(srcObj.angles) : '');
  const anglesErr = h('div', { class: 'err-inline' });

  const setPreset = obj => {
    anglesJson.value = obj === null ? '' : JSON.stringify(obj);
    anglesErr.classList.remove('show');
    onChange();
  };

  const presetBtns = isComposite
    ? [
      h('button', { type: 'button', class: 'btn-sm', onclick: () => setPreset({ front: {}, sides: 'skip' }) }, 'Hide Sides'),
      h('button', { type: 'button', class: 'btn-sm', onclick: () => setPreset({ front: {}, right: { flip_x: true }, back: { flip_x: true } }) }, '4-Dir'),
      h('button', { type: 'button', class: 'btn-sm', onclick: () => setPreset(null) }, 'Clear'),
    ]
    : [
      h('button', { type: 'button', class: 'btn-sm', onclick: () => setPreset({ front: defaultTile, sides: 'skip' }) }, 'Hide Sides'),
      h('button', { type: 'button', class: 'btn-sm', onclick: () => setPreset([defaultTile, 'skip']) }, '2-Dir'),
      h('button', { type: 'button', class: 'btn-sm', onclick: () => setPreset({ front: defaultTile, right: defaultTile, back: defaultTile }) }, '4-Dir'),
      h('button', { type: 'button', class: 'btn-sm', onclick: () => setPreset(null) }, 'Clear'),
    ];

  const el = h('div', { class: 'sub-card' },
    h('div', { class: 'sub-card-head' },
      h('span', {}, 'Directional Angles'),
      h('span', { class: 'preset-row' }, presetBtns)
    ),
    h('div', { class: 'grid2' },
      h('div', { class: 'field' }, h('label', {}, 'angle_offset°'), angleOffIn),
      h('div', { class: 'field' }, h('label', {}, 'angle_source'), angleSrcSel)
    ),
    h('label', { class: 'check-row' }, mirrorChk, 'mirror_sides (auto flip_x)'),
    h('div', { class: 'field' },
      h('label', {}, 'angles JSON (array or {front, right, back, left, sides})'),
      anglesJson,
      anglesErr
    )
  );

  const read = normalizeEntry => {
    const raw = anglesJson.value.trim();
    if (!raw) {
      anglesErr.classList.remove('show');
      return {
        ok: true,
        angle_offset: parseOptNum(angleOffIn.value),
        angle_source: angleSrcSel.value,
        mirror_sides: mirrorChk.checked,
        angles: null,
      };
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) && !isPlainObject(parsed)) {
        throw new Error('angles must be a JSON array or object.');
      }
      const norm = normalizeAngles(parsed, normalizeEntry);
      if (!norm) {
        throw new Error('angles contains no valid entries.');
      }
      anglesErr.classList.remove('show');
      return {
        ok: true,
        angle_offset: parseOptNum(angleOffIn.value),
        angle_source: angleSrcSel.value,
        mirror_sides: mirrorChk.checked,
        angles: norm,
      };
    } catch (err) {
      anglesErr.textContent = err.message;
      anglesErr.classList.add('show');
      return { ok: false };
    }
  };

  return { el, angleOffIn, angleSrcSel, mirrorChk, anglesJson, anglesErr, read };
}

function createTurntableHub({ onGetSample, onGetOffset, onGetCount, onAngleChange, onActiveSlotChange }) {
  let angleDeg = 0;
  let spinTimer = null;
  let dragStartX = 0;
  let dragStartDeg = 0;
  let isDragging = false;
  let lastSlotIdx = -1;

  const spriteCanvas = h('canvas', { class: 'tt-sprite' });
  const arrowEl = h('div', { class: 'tt-arrow' }, '▲');
  const degLabel = h('div', { class: 'tt-deg' }, '0°');
  const metaLabel = h('div', { class: 'tt-meta' }, 'F');

  const stage = h('div', {
    class: 'tt-hub',
    title: 'Drag left/right or scroll wheel to orbit 360°',
  },
    h('div', { class: 'tt-ring' }, arrowEl),
    spriteCanvas,
    degLabel,
    metaLabel
  );

  const stopSpin = () => {
    if (spinTimer) {
      clearInterval(spinTimer);
      spinTimer = null;
    }
  };

  const render = () => {
    const count = Math.max(1, onGetCount());
    const idx = selectAngleSlotIdx(angleDeg, onGetOffset(), count);
    const sample = onGetSample(idx);

    arrowEl.style.transform = `rotate(${Math.round(angleDeg)}deg)`;
    degLabel.textContent = `${Math.round(normAngleDeg(angleDeg))}°`;

    const tag = sample.tag || (DIR_SLOTS[idx] && count === 4 ? DIR_SLOTS[idx].short : `#${idx}`);
    metaLabel.textContent = sample.skip ? `${tag} · skip` : (sample.flipX ? `${tag} · flip` : tag);
    metaLabel.classList.toggle('is-skip', !!sample.skip);

    const tile = sample.tile || 0;
    drawTileToCanvas(spriteCanvas, 'upper', sample.skip ? 0 : tile, 48);
    spriteCanvas.style.transform = `scale(${sample.flipX ? -1 : 1}, ${sample.flipY ? -1 : 1})`;
    const op = sample.skip ? 0.15 : (isSet(sample.opacity) ? Math.max(0, Math.min(255, Number(sample.opacity))) / 255 : 1);
    spriteCanvas.style.opacity = op.toFixed(3);
    stage.classList.toggle('is-skip', !!sample.skip);

    if (idx !== lastSlotIdx) {
      lastSlotIdx = idx;
      if (onActiveSlotChange) onActiveSlotChange(idx);
    }
    if (onAngleChange) onAngleChange(angleDeg, idx);
  };

  const setAngle = deg => {
    angleDeg = normAngleDeg(deg);
    render();
  };

  const toggleSpin = btnEl => {
    if (spinTimer) {
      stopSpin();
      if (btnEl) {
        btnEl.classList.remove('active');
        btnEl.textContent = '▶ Spin';
      }
      return;
    }
    if (btnEl) {
      btnEl.classList.add('active');
      btnEl.textContent = '❚❚ Stop';
    }
    spinTimer = setInterval(() => {
      if (!stage.isConnected) {
        stopSpin();
        return;
      }
      angleDeg = normAngleDeg(angleDeg + 3);
      render();
    }, 33);
  };

  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    isDragging = true;
    dragStartX = e.clientX;
    dragStartDeg = angleDeg;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
  });

  stage.addEventListener('pointermove', e => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    angleDeg = normAngleDeg(dragStartDeg + dx * 2.2);
    render();
  });

  const endDrag = () => {
    isDragging = false;
    stage.classList.remove('dragging');
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  stage.addEventListener('wheel', e => {
    e.preventDefault();
    const count = Math.max(1, onGetCount());
    const step = 360 / Math.max(4, count);
    angleDeg = normAngleDeg(angleDeg + (e.deltaY > 0 ? step : -step));
    render();
  }, { passive: false });

  return {
    el: stage,
    render,
    setAngle,
    getAngle: () => angleDeg,
    toggleSpin,
    stopSpin,
  };
}

function parseVariantToDraft(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' && Number.isFinite(v)) return { tile: parseInt(v, 10) };
  if (typeof v === 'string') return v.toLowerCase() === 'skip' ? 'skip' : null;
  if (!isPlainObject(v)) return null;
  return clone(v);
}

function compactVariant(v) {
  if (v === null || v === undefined) return null;
  if (v === 'skip') return 'skip';
  if (!isPlainObject(v)) return null;
  const norm = normalizeTileAngleVariant(v);
  if (!norm) return null;
  if (norm === 'skip') return 'skip';
  const keys = Object.keys(norm);
  if (keys.length === 1 && keys[0] === 'tile') return norm.tile;
  if (norm.skip === true && keys.length === 1) return 'skip';
  if (norm.visible === false && keys.length === 1) return 'skip';
  return norm;
}

function draftFromAngles(rawAngles) {
  const slots = { front: null, right: null, back: null, left: null };
  if (!rawAngles) return slots;

  if (Array.isArray(rawAngles)) {
    if (rawAngles.length === 2) {
      slots.front = parseVariantToDraft(rawAngles[0]);
      slots.right = parseVariantToDraft(rawAngles[1]);
    } else {
      DIR_SLOTS.forEach((d, i) => {
        if (i < rawAngles.length) slots[d.key] = parseVariantToDraft(rawAngles[i]);
      });
    }
    return slots;
  }

  if (!isPlainObject(rawAngles)) return slots;
  const pickSlot = (k1, k2) => {
    if (Object.prototype.hasOwnProperty.call(rawAngles, k1)) return parseVariantToDraft(rawAngles[k1]);
    if (k2 && Object.prototype.hasOwnProperty.call(rawAngles, k2)) return parseVariantToDraft(rawAngles[k2]);
    return null;
  };
  slots.front = pickSlot('front', 'north');
  slots.right = pickSlot('right', 'east');
  slots.back = pickSlot('back', 'south');
  slots.left = pickSlot('left', 'west');

  if (Object.prototype.hasOwnProperty.call(rawAngles, 'sides')) {
    const sides = parseVariantToDraft(rawAngles.sides);
    if (sides !== null && slots.right === null) slots.right = clone(sides);
  }
  return slots;
}

// Mirrors ParseSparse4Angles in raycast_json.cpp so users see exact engine behavior live
function resolveCollectionFace(draft, key, defaultTile, mirrorSides) {
  const toInfo = (v, source) => {
    if (v === 'skip' || (isPlainObject(v) && (v.skip === true || v.visible === false))) {
      return { tile: 0, flipX: false, flipY: false, opacity: 255, skip: true, source };
    }
    if (isPlainObject(v)) {
      return {
        tile: isSet(v.tile) && Number(v.tile) > 0 ? parseInt(v.tile, 10) : defaultTile,
        flipX: !!v.flip_x,
        flipY: !!v.flip_y,
        opacity: isSet(v.opacity) ? parseInt(v.opacity, 10) : 255,
        skip: false,
        source,
      };
    }
    return { tile: defaultTile, flipX: false, flipY: false, opacity: 255, skip: false, source };
  };

  if (draft[key] !== null) return toInfo(draft[key], 'set');

  if (key === 'back') {
    return draft.front !== null ? toInfo(draft.front, 'auto-f') : toInfo(null, 'base');
  }
  if (key === 'left' && draft.right !== null) {
    const res = toInfo(draft.right, mirrorSides ? 'mirror-r' : 'copy-r');
    if (mirrorSides && !res.skip) res.flipX = !res.flipX;
    return res;
  }
  if (key === 'right' && draft.left !== null) {
    const res = toInfo(draft.left, mirrorSides ? 'mirror-l' : 'copy-l');
    if (mirrorSides && !res.skip) res.flipX = !res.flipX;
    return res;
  }
  return toInfo(null, 'base');
}

function createCollectionCrossEditor(srcObj, onDirty, { defaultTile = 14 } = {}) {
  let curDefaultTile = defaultTile > 0 ? defaultTile : 14;
  let draft = draftFromAngles(srcObj.angles);
  let selectedKey = 'front';
  let pickingKey = null;
  let mirrorSides = srcObj.mirror_sides !== false;

  const angleOffIn = h('input', {
    type: 'number',
    step: '1',
    value: srcObj.angle_offset ?? '',
    placeholder: '0',
    oninput: () => { turntable.render(); onDirty(); },
  });
  const angleSrcSel = h('select', { onchange: onDirty },
    h('option', { value: '', selected: (srcObj.angle_source || '') !== 'relative' }, 'camera'),
    h('option', { value: 'relative', selected: srcObj.angle_source === 'relative' }, 'relative')
  );
  const mirrorChk = h('input', {
    type: 'checkbox',
    checked: mirrorSides,
    onchange: e => {
      mirrorSides = e.target.checked;
      syncAll();
      onDirty();
    },
  });

  const anglesJson = h('textarea', { rows: '3', placeholder: '{"front":14,"sides":"skip"}' });
  const anglesErr = h('div', { class: 'err-inline' });

  const faceBoxes = {};
  const detailHost = h('div', { class: 'face-detail-host' });
  const modeHint = h('div', { class: 'warn', style: 'display:none' },
    'Directional angles only apply when mode is billboard or auto.'
  );
  const crossWrap = h('div', { class: 'cross-wrap' });

  const serializeDraftToObj = () => {
    const out = {};
    DIR_SLOTS.forEach(d => {
      const c = compactVariant(draft[d.key]);
      if (c !== null) out[d.key] = c;
    });
    return Object.keys(out).length ? out : null;
  };

  const syncJsonBox = () => {
    const obj = serializeDraftToObj();
    anglesJson.value = obj ? JSON.stringify(obj) : '';
    anglesErr.classList.remove('show');
  };

  const isSkipVal = v => v === 'skip' || (isPlainObject(v) && (v.skip === true || v.visible === false));

  const setFaceTile = (key, tileId) => {
    const cur = draft[key];
    if (isPlainObject(cur)) {
      const next = clone(cur);
      delete next.skip;
      next.visible = true;
      next.tile = tileId;
      draft[key] = next;
    } else {
      draft[key] = { tile: tileId };
    }
    syncAll();
    onDirty();
  };

  const toggleFaceSkip = key => {
    draft[key] = isSkipVal(draft[key]) ? null : 'skip';
    syncAll();
    onDirty();
  };

  const toggleFaceFlipX = key => {
    const resolved = resolveCollectionFace(draft, key, curDefaultTile, mirrorSides);
    const cur = isPlainObject(draft[key]) ? clone(draft[key]) : {};
    if (!isSet(cur.tile) && resolved.tile > 0 && draft[key] === null && resolved.source !== 'base') {
      cur.tile = resolved.tile;
    }
    cur.flip_x = !resolved.flipX;
    delete cur.skip;
    cur.visible = true;
    draft[key] = cur;
    syncAll();
    onDirty();
  };

  const clearFace = key => {
    draft[key] = null;
    syncAll();
    onDirty();
  };

  const startSinglePick = key => {
    const meta = DIR_SLOTS.find(d => d.key === key);
    selectedKey = key;
    pickingKey = key;
    syncFaceBoxes();
    startTilePicker('upper', `${meta.label} (${meta.deg}° ${meta.compass})`, picked => {
      setFaceTile(key, picked);
      turntable.setAngle(meta.deg);
    }, {
      onEnd: () => {
        pickingKey = null;
        syncFaceBoxes();
      },
    });
  };

  const startSequentialPick = () => {
    let step = 0;
    const first = DIR_SLOTS[0];
    selectedKey = first.key;
    pickingKey = first.key;
    syncFaceBoxes();
    turntable.setAngle(first.deg);

    startTilePicker('upper', `[1/4] ${first.label} (${first.deg}° ${first.compass})`, picked => {
      const cur = DIR_SLOTS[step];
      setFaceTile(cur.key, picked);
      turntable.setAngle(cur.deg);
      step++;
      if (step < DIR_SLOTS.length) {
        const next = DIR_SLOTS[step];
        selectedKey = next.key;
        pickingKey = next.key;
        syncFaceBoxes();
        return `[${step + 1}/4] ${next.label} (${next.deg}° ${next.compass})`;
      }
      toast('Assigned all 4 faces (F → R → B → L)');
      return false;
    }, {
      toast: 'Click 4 tiles: Front → Right → Back → Left',
      onEnd: () => {
        pickingKey = null;
        syncFaceBoxes();
      },
    });
  };

  const turntable = createTurntableHub({
    onGetSample: idx => {
      const slot = DIR_SLOTS[idx] || DIR_SLOTS[0];
      const info = resolveCollectionFace(draft, slot.key, curDefaultTile, mirrorSides);
      return { ...info, tag: slot.short };
    },
    onGetOffset: () => parseFloat(angleOffIn.value) || 0,
    onGetCount: () => 4,
    onActiveSlotChange: idx => {
      DIR_SLOTS.forEach((d, i) => {
        if (faceBoxes[d.key]) faceBoxes[d.key].el.classList.toggle('is-viewed', i === idx);
      });
    },
  });

  DIR_SLOTS.forEach(slot => {
    const thumb = h('canvas', { class: 'face-thumb' });
    const idBadge = h('span', { class: 'face-id' });
    const stateBadge = h('span', { class: 'face-state' });
    const clearBtn = h('button', {
      type: 'button',
      class: 'face-mini-x',
      title: 'Clear override (inherit)',
      onclick: e => { e.stopPropagation(); clearFace(slot.key); },
    }, '×');

    const pickBtn = h('button', {
      type: 'button',
      class: 'face-act',
      title: `Pick ${slot.label} tile from chipset`,
      onclick: e => { e.stopPropagation(); startSinglePick(slot.key); },
    }, 'Pick');
    const flipBtn = h('button', {
      type: 'button',
      class: 'face-act',
      title: 'Flip horizontally (flip_x)',
      onclick: e => { e.stopPropagation(); toggleFaceFlipX(slot.key); },
    }, '⇆');
    const skipBtn = h('button', {
      type: 'button',
      class: 'face-act',
      title: 'Toggle skip (right-click box)',
      onclick: e => { e.stopPropagation(); toggleFaceSkip(slot.key); },
    }, '⊘');

    const box = h('div', {
      class: `cross-face pos-${slot.key}`,
      draggable: 'true',
      title: `${slot.label} (${slot.deg}° ${slot.compass}) — Click to select, double-click to pick, right-click to skip, drag to swap or drop tile`,
    },
      h('div', { class: 'face-head' },
        h('span', { class: 'face-dir' }, `${slot.short} `, h('small', {}, `${slot.deg}°`)),
        stateBadge,
        clearBtn
      ),
      h('div', { class: 'face-stage' }, thumb, idBadge),
      h('div', { class: 'face-acts' }, pickBtn, flipBtn, skipBtn)
    );

    box.addEventListener('click', () => {
      selectedKey = slot.key;
      turntable.setAngle(slot.deg);
      syncFaceBoxes();
      renderDetail();
    });
    box.addEventListener('dblclick', () => startSinglePick(slot.key));
    box.addEventListener('contextmenu', e => {
      e.preventDefault();
      toggleFaceSkip(slot.key);
    });

    box.addEventListener('dragstart', e => {
      box.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'copyMove';
      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'face', key: slot.key }));
    });
    box.addEventListener('dragend', () => box.classList.remove('is-dragging'));
    box.addEventListener('dragover', e => {
      e.preventDefault();
      box.classList.add('is-drag-over');
    });
    box.addEventListener('dragleave', () => box.classList.remove('is-drag-over'));
    box.addEventListener('drop', e => {
      e.preventDefault();
      box.classList.remove('is-drag-over');
      const payload = readDragPayload(e);
      if (!payload) return;
      if (payload.kind === 'tile' && payload.tile > 0) {
        setFaceTile(slot.key, payload.tile);
        selectedKey = slot.key;
        turntable.setAngle(slot.deg);
        renderDetail();
        toast(`${slot.label} ← Upper ${payload.tile}`);
      } else if (payload.kind === 'face' && payload.key && payload.key !== slot.key) {
        const tmp = draft[slot.key];
        draft[slot.key] = draft[payload.key];
        draft[payload.key] = tmp;
        selectedKey = slot.key;
        syncAll();
        onDirty();
        toast(`Swapped ${payload.key} ↔ ${slot.key}`);
      }
    });

    faceBoxes[slot.key] = { el: box, thumb, idBadge, stateBadge, clearBtn, flipBtn, skipBtn };
  });

  const syncFaceBoxes = () => {
    const viewIdx = selectAngleSlotIdx(turntable.getAngle(), parseFloat(angleOffIn.value) || 0, 4);
    DIR_SLOTS.forEach((slot, i) => {
      const fb = faceBoxes[slot.key];
      const info = resolveCollectionFace(draft, slot.key, curDefaultTile, mirrorSides);
      const isExplicit = draft[slot.key] !== null;

      fb.el.classList.toggle('is-selected', selectedKey === slot.key);
      fb.el.classList.toggle('is-viewed', viewIdx === i);
      fb.el.classList.toggle('is-picking', pickingKey === slot.key);
      fb.el.classList.toggle('is-skip', info.skip);
      fb.el.classList.toggle('is-inherited', !isExplicit && !info.skip);
      fb.el.classList.toggle('is-mirrored', info.source === 'mirror-r' || info.source === 'mirror-l');

      drawTileToCanvas(fb.thumb, 'upper', info.skip ? 0 : info.tile, 32);
      fb.thumb.style.transform = `scale(${info.flipX ? -1 : 1}, ${info.flipY ? -1 : 1})`;
      fb.thumb.style.opacity = info.skip ? '0.18' : (info.opacity / 255).toFixed(3);

      fb.idBadge.textContent = info.skip ? 'SKIP' : (info.tile > 0 ? `#${info.tile}` : '—');
      fb.clearBtn.style.visibility = isExplicit ? 'visible' : 'hidden';
      fb.flipBtn.classList.toggle('on', info.flipX && !info.skip);
      fb.skipBtn.classList.toggle('on', info.skip);

      if (info.source === 'mirror-r' || info.source === 'mirror-l') {
        fb.stateBadge.textContent = 'MIR';
        fb.stateBadge.className = 'face-state is-mir';
      } else if (info.source === 'auto-f') {
        fb.stateBadge.textContent = 'AUTO';
        fb.stateBadge.className = 'face-state is-auto';
      } else if (info.source === 'base') {
        fb.stateBadge.textContent = 'BASE';
        fb.stateBadge.className = 'face-state is-auto';
      } else if (info.skip) {
        fb.stateBadge.textContent = 'OFF';
        fb.stateBadge.className = 'face-state is-off';
      } else {
        fb.stateBadge.textContent = '';
        fb.stateBadge.className = 'face-state';
      }
    });
  };

  const renderDetail = () => {
    detailHost.innerHTML = '';
    const slot = DIR_SLOTS.find(d => d.key === selectedKey) || DIR_SLOTS[0];
    const raw = draft[slot.key];
    const resolved = resolveCollectionFace(draft, slot.key, curDefaultTile, mirrorSides);
    const isSkip = isSkipVal(raw);
    const obj = isPlainObject(raw) ? raw : {};

    const ensureObj = () => {
      if (!isPlainObject(draft[slot.key])) {
        draft[slot.key] = isSet(resolved.tile) && resolved.tile > 0 && raw !== null
          ? { tile: resolved.tile }
          : {};
      }
      return draft[slot.key];
    };

    const mutate = fn => {
      fn(ensureObj());
      syncJsonBox();
      syncFaceBoxes();
      turntable.render();
      onDirty();
    };

    const tileIn = h('input', {
      type: 'number', min: '1', max: '143', step: '1',
      value: isSet(obj.tile) ? obj.tile : '',
      placeholder: raw === null ? `auto (${resolved.tile || 'base'})` : 'ID',
      style: 'width:82px',
      oninput: e => {
        const val = parseOptNum(e.target.value, true);
        if (val === '') {
          if (isPlainObject(draft[slot.key])) {
            delete draft[slot.key].tile;
            if (!Object.keys(draft[slot.key]).length) draft[slot.key] = null;
          }
          syncAll();
          onDirty();
        } else {
          mutate(o => { o.tile = val; delete o.skip; o.visible = true; });
        }
      },
    });

    const scaleArr = Array.isArray(obj.scale) ? obj.scale : ['', ''];
    const offArr = Array.isArray(obj.offset) ? obj.offset : ['', ''];

    const extraGrid = !isSkip ? h('div', { class: 'grid4', style: 'margin-top:4px' },
      h('div', { class: 'field' }, h('label', {}, 'opacity'),
        h('input', { type: 'number', min: '0', max: '255', step: '1', value: obj.opacity ?? '', placeholder: '255',
          oninput: e => mutate(o => { const n = parseOptNum(e.target.value, true); if (n === '') delete o.opacity; else o.opacity = Math.max(0, Math.min(255, n)); }) })
      ),
      h('div', { class: 'field' }, h('label', {}, 'elev'),
        h('input', { type: 'number', step: '0.1', value: obj.elevation ?? '', placeholder: 'rule',
          oninput: e => mutate(o => { const n = parseOptNum(e.target.value); if (n === '') delete o.elevation; else o.elevation = n; }) })
      ),
      h('div', { class: 'field' }, h('label', {}, 'height'),
        h('input', { type: 'number', step: '0.1', min: '0.05', value: obj.height ?? '', placeholder: 'rule',
          oninput: e => mutate(o => { const n = parseOptNum(e.target.value); if (n === '') delete o.height; else o.height = Math.max(0.05, n); }) })
      ),
      h('div', { class: 'field' }, h('label', {}, 'bias'),
        h('input', { type: 'number', step: '0.05', value: obj.depth_bias ?? '', placeholder: 'rule',
          oninput: e => mutate(o => { const n = parseOptNum(e.target.value); if (n === '') delete o.depth_bias; else o.depth_bias = n; }) })
      ),
      h('div', { class: 'field' }, h('label', {}, 'scale X'),
        h('input', { type: 'number', step: '0.05', min: '0.05', value: scaleArr[0] ?? '', placeholder: '1',
          oninput: e => mutate(o => {
            const cur = Array.isArray(o.scale) ? o.scale.slice() : [null, null];
            const n = parseOptNum(e.target.value);
            cur[0] = n === '' ? null : Math.max(0.05, n);
            if (cur[0] === null && cur[1] === null) delete o.scale; else o.scale = cur;
          }) })
      ),
      h('div', { class: 'field' }, h('label', {}, 'scale Y'),
        h('input', { type: 'number', step: '0.05', min: '0.05', value: scaleArr[1] ?? '', placeholder: '1',
          oninput: e => mutate(o => {
            const cur = Array.isArray(o.scale) ? o.scale.slice() : [null, null];
            const n = parseOptNum(e.target.value);
            cur[1] = n === '' ? null : Math.max(0.05, n);
            if (cur[0] === null && cur[1] === null) delete o.scale; else o.scale = cur;
          }) })
      ),
      h('div', { class: 'field' }, h('label', {}, 'off X'),
        h('input', { type: 'number', step: '0.1', value: offArr[0] ?? '', placeholder: 'rule',
          oninput: e => mutate(o => {
            const cur = Array.isArray(o.offset) ? o.offset.slice() : [null, null];
            const n = parseOptNum(e.target.value);
            cur[0] = n === '' ? null : n;
            if (cur[0] === null && cur[1] === null) delete o.offset; else o.offset = cur;
          }) })
      ),
      h('div', { class: 'field' }, h('label', {}, 'off Y'),
        h('input', { type: 'number', step: '0.1', value: offArr[1] ?? '', placeholder: 'rule',
          oninput: e => mutate(o => {
            const cur = Array.isArray(o.offset) ? o.offset.slice() : [null, null];
            const n = parseOptNum(e.target.value);
            cur[1] = n === '' ? null : n;
            if (cur[0] === null && cur[1] === null) delete o.offset; else o.offset = cur;
          }) })
      )
    ) : null;

    detailHost.appendChild(h('div', { class: 'face-detail' },
      h('div', { class: 'sub-card-head' },
        h('span', {}, `${slot.label} Face (${slot.deg}° ${slot.compass})`),
        h('span', { class: 'row', style: 'gap:4px' },
          h('button', { type: 'button', class: 'btn-sm', onclick: () => startSinglePick(slot.key) }, 'Pick'),
          raw !== null && h('button', { type: 'button', class: 'btn-sm', onclick: () => clearFace(slot.key) }, 'Inherit')
        )
      ),
      h('div', { class: 'row', style: 'gap:8px;justify-content:space-between' },
        h('div', { class: 'row-nowrap' }, h('span', { class: 'hint' }, 'tile'), tileIn),
        h('div', { class: 'row', style: 'gap:6px' },
          h('label', { class: 'check-row', style: 'font-size:11px' },
            h('input', { type: 'checkbox', checked: isSkip, onchange: () => toggleFaceSkip(slot.key) }), 'skip'
          ),
          !isSkip && h('label', { class: 'check-row', style: 'font-size:11px' },
            h('input', { type: 'checkbox', checked: !!obj.flip_x, onchange: e => mutate(o => { if (e.target.checked) o.flip_x = true; else delete o.flip_x; }) }), 'flip_x'
          ),
          !isSkip && h('label', { class: 'check-row', style: 'font-size:11px' },
            h('input', { type: 'checkbox', checked: !!obj.flip_y, onchange: e => mutate(o => { if (e.target.checked) o.flip_y = true; else delete o.flip_y; }) }), 'flip_y'
          )
        )
      ),
      extraGrid
    ));
  };

  const syncAll = () => {
    syncJsonBox();
    syncFaceBoxes();
    turntable.render();
    renderDetail();
  };

  const rotateFaces = dir => {
    const { front, right, back, left } = draft;
    draft = dir > 0
      ? { front: left, right: front, back: right, left: back }
      : { front: right, right: back, back: left, left: front };
    syncAll();
    onDirty();
  };

  const swapLR = () => {
    const tmp = draft.left;
    draft.left = draft.right;
    draft.right = tmp;
    syncAll();
    onDirty();
  };

  const spinBtn = h('button', {
    type: 'button',
    class: 'cross-corner-btn pos-tr',
    title: 'Auto-spin turntable preview',
    onclick: () => turntable.toggleSpin(spinBtn),
  }, '▶ Spin');

  const crossGrid = h('div', { class: 'angle-cross' },
    h('button', { type: 'button', class: 'cross-corner-btn pos-tl', title: 'Swap Left ↔ Right faces', onclick: swapLR }, '⇄ L↔R'),
    faceBoxes.front.el,
    spinBtn,
    faceBoxes.left.el,
    turntable.el,
    faceBoxes.right.el,
    h('button', { type: 'button', class: 'cross-corner-btn pos-bl', title: 'Rotate all faces counter-clockwise', onclick: () => rotateFaces(-1) }, '↺ CCW'),
    faceBoxes.back.el,
    h('button', { type: 'button', class: 'cross-corner-btn pos-br', title: 'Rotate all faces clockwise', onclick: () => rotateFaces(1) }, '↻ CW')
  );

  const applyRawBtn = h('button', {
    type: 'button',
    class: 'btn-sm',
    onclick: () => {
      const raw = anglesJson.value.trim();
      if (!raw) {
        draft = { front: null, right: null, back: null, left: null };
        anglesErr.classList.remove('show');
        syncAll();
        onDirty();
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        const norm = normalizeAngles(parsed, normalizeTileAngleVariant);
        if (!norm) throw new Error('angles contains no valid entries.');
        draft = draftFromAngles(norm);
        anglesErr.classList.remove('show');
        syncAll();
        onDirty();
      } catch (err) {
        anglesErr.textContent = err.message;
        anglesErr.classList.add('show');
      }
    },
  }, 'Sync from JSON');

  const el = h('div', { class: 'sub-card cross-editor' },
    h('div', { class: 'sub-card-head' },
      h('span', {}, 'Directional Cross'),
      h('span', { class: 'preset-row' },
        h('button', { type: 'button', class: 'btn-sm primary', onclick: startSequentialPick, title: 'Click 4 chipset tiles in order: Front → Right → Back → Left' }, 'Pick F→R→B→L'),
        h('button', {
          type: 'button', class: 'btn-sm',
          onclick: () => { draft = { front: draft.front, right: 'skip', back: null, left: 'skip' }; syncAll(); onDirty(); },
        }, 'Hide Sides'),
        h('button', {
          type: 'button', class: 'btn-sm',
          onclick: () => {
            mirrorSides = true;
            mirrorChk.checked = true;
            draft.left = null;
            draft.back = null;
            if (draft.right === null) draft.right = { tile: curDefaultTile };
            syncAll();
            onDirty();
          },
        }, 'Mirror R→L'),
        h('button', {
          type: 'button', class: 'btn-sm',
          onclick: () => { draft = { front: null, right: null, back: null, left: null }; syncAll(); onDirty(); },
        }, 'Clear')
      )
    ),
    modeHint,
    crossWrap
  );

  crossWrap.appendChild(crossGrid);
  crossWrap.appendChild(detailHost);
  crossWrap.appendChild(h('div', { class: 'grid2' },
    h('div', { class: 'field' }, h('label', {}, 'angle_offset°'), angleOffIn),
    h('div', { class: 'field' }, h('label', {}, 'angle_source'), angleSrcSel)
  ));
  crossWrap.appendChild(h('label', { class: 'check-row' }, mirrorChk, 'mirror_sides (auto flip_x opposite side)'));
  crossWrap.appendChild(h('details', { class: 'raw-json-details' },
    h('summary', {}, 'Raw angles JSON'),
    h('div', { class: 'field', style: 'margin-top:6px' }, anglesJson, anglesErr, applyRawBtn)
  ));

  syncAll();

  return {
    el,
    setDefaultTile: tileId => {
      curDefaultTile = tileId > 0 ? tileId : 14;
      syncFaceBoxes();
      turntable.render();
    },
    setMode: mode => {
      const ok = mode === 'billboard' || mode === 'auto';
      modeHint.style.display = ok ? 'none' : 'block';
      crossWrap.classList.toggle('is-muted', !ok);
    },
    read: () => {
      const out = serializeDraftToObj();
      return {
        ok: true,
        angle_offset: parseOptNum(angleOffIn.value),
        angle_source: angleSrcSel.value,
        mirror_sides: mirrorChk.checked,
        angles: out ? normalizeAngles(out, normalizeTileAngleVariant) : null,
      };
    },
  };
}

function createCycleVisualEditor(srcObj, onDirty) {
  let cycle = Array.isArray(srcObj.cycle) && srcObj.cycle.length
    ? srcObj.cycle.map(v => parseInt(v, 10)).filter(n => Number.isFinite(n) && n >= 0 && n < 144)
    : [14, 15, 16, 17];
  if (!cycle.length) cycle = [14, 15, 16, 17];

  let basePlacedIdx = 0;
  let pickingIdx = -1;

  const angleOffIn = h('input', {
    type: 'number',
    step: '1',
    value: srcObj.angle_offset ?? '',
    placeholder: '0',
    oninput: () => { turntable.render(); onDirty(); },
  });
  const angleSrcSel = h('select', { onchange: onDirty },
    h('option', { value: '', selected: (srcObj.angle_source || '') !== 'relative' }, 'camera'),
    h('option', { value: 'relative', selected: srcObj.angle_source === 'relative' }, 'relative')
  );

  const rawIdsIn = h('input', {
    type: 'text',
    value: cycle.join(', '),
    placeholder: '14, 15, 16, 17',
    oninput: () => {
      const parsed = parseIdListText(rawIdsIn.value, true).filter(n => n >= 0);
      if (parsed.length) {
        cycle = parsed;
        if (basePlacedIdx >= cycle.length) basePlacedIdx = 0;
        renderLayout();
        onDirty();
      }
    },
  });

  const modeHint = h('div', { class: 'warn', style: 'display:none' },
    'Directional cycles only rotate when mode is billboard or auto.'
  );
  const crossWrap = h('div', { class: 'cross-wrap' });
  const bodyHost = h('div', { class: 'cycle-body' });
  const basePickerHost = h('div', { class: 'row', style: 'gap:4px;align-items:center' });
  const dirBtnsHost = h('div', { class: 'preset-row' });
  let slotEls = [];

  const turntable = createTurntableHub({
    onGetSample: k => {
      const n = cycle.length;
      const tile = n ? (cycle[(basePlacedIdx + k) % n] || 0) : 0;
      const slotMeta = n === 4 ? DIR_SLOTS[k] : null;
      return {
        tile,
        flipX: false,
        flipY: false,
        opacity: 255,
        skip: tile <= 0,
        tag: slotMeta ? slotMeta.short : `#${k}`,
      };
    },
    onGetOffset: () => parseFloat(angleOffIn.value) || 0,
    onGetCount: () => cycle.length,
    onActiveSlotChange: k => {
      const shownIdx = (basePlacedIdx + k) % Math.max(1, cycle.length);
      slotEls.forEach((el, i) => el.classList.toggle('is-viewed', i === shownIdx));
    },
  });

  const syncInputs = () => {
    if (document.activeElement !== rawIdsIn) rawIdsIn.value = cycle.join(', ');
  };

  const shiftCycle = dir => {
    if (cycle.length < 2) return;
    if (dir > 0) cycle.unshift(cycle.pop());
    else cycle.push(cycle.shift());
    syncInputs();
    renderLayout();
    onDirty();
  };

  const swapLR = () => {
    if (cycle.length === 4) {
      [cycle[1], cycle[3]] = [cycle[3], cycle[1]];
    } else if (cycle.length > 1) {
      cycle.reverse();
    }
    syncInputs();
    renderLayout();
    onDirty();
  };

  const resizeCycle = targetLen => {
    if (targetLen === cycle.length) return;
    if (targetLen < cycle.length) {
      cycle = cycle.slice(0, targetLen);
    } else {
      const last = cycle[cycle.length - 1] || 14;
      while (cycle.length < targetLen) cycle.push(Math.min(143, last + 1));
    }
    if (basePlacedIdx >= cycle.length) basePlacedIdx = 0;
    syncInputs();
    renderLayout();
    onDirty();
  };

  const startPickSlot = idx => {
    pickingIdx = idx;
    renderLayout();
    const label = cycle.length === 4 ? DIR_SLOTS[idx].label : `slot #${idx}`;
    startTilePicker('upper', `cycle ${label}`, picked => {
      cycle[idx] = picked;
      syncInputs();
      renderLayout();
      turntable.setAngle((idx / cycle.length) * 360);
      onDirty();
    }, {
      onEnd: () => {
        pickingIdx = -1;
        renderLayout();
      },
    });
  };

  const startPickAll = () => {
    if (!cycle.length) return;
    let step = 0;
    pickingIdx = 0;
    renderLayout();
    const stepLabel = i => cycle.length === 4
      ? `[${i + 1}/4] ${DIR_SLOTS[i].label} (${DIR_SLOTS[i].deg}° ${DIR_SLOTS[i].compass})`
      : `[${i + 1}/${cycle.length}] Slot #${i}`;

    startTilePicker('upper', stepLabel(0), picked => {
      cycle[step] = picked;
      syncInputs();
      turntable.setAngle((step / cycle.length) * 360);
      step++;
      if (step < cycle.length) {
        pickingIdx = step;
        renderLayout();
        return stepLabel(step);
      }
      toast(`Assigned all ${cycle.length} cycle tiles`);
      return false;
    }, {
      toast: `Click ${cycle.length} tiles in clockwise order`,
      onEnd: () => {
        pickingIdx = -1;
        renderLayout();
      },
    });
  };

  const makeSlotBox = (idx, extraClass = '') => {
    const tid = cycle[idx] || 0;
    const is4 = cycle.length === 4;
    const meta = is4 ? DIR_SLOTS[idx] : null;
    const deg = Math.round((idx / cycle.length) * 360);
    const thumb = h('canvas', { class: 'face-thumb' });
    drawTileToCanvas(thumb, 'upper', tid, 32);

    const box = h('div', {
      class: `cross-face ${extraClass}` +
        (pickingIdx === idx ? ' is-picking' : '') +
        (basePlacedIdx === idx ? ' is-selected' : '') +
        (tid <= 0 ? ' is-skip' : ''),
      draggable: 'true',
      title: `Slot #${idx}${meta ? ` (${meta.label} ${meta.deg}°)` : ` (${deg}°)`} — Click to preview as placed tile, double-click to pick, drag to swap`,
    },
      h('div', { class: 'face-head' },
        h('span', { class: 'face-dir' }, meta ? meta.short : `#${idx}`, ' ', h('small', {}, `${deg}°`)),
        basePlacedIdx === idx ? h('span', { class: 'face-state is-auto' }, 'BASE') : null,
        cycle.length > 2 && h('button', {
          type: 'button',
          class: 'face-mini-x',
          title: 'Remove slot',
          onclick: e => {
            e.stopPropagation();
            cycle.splice(idx, 1);
            if (basePlacedIdx >= cycle.length) basePlacedIdx = 0;
            syncInputs();
            renderLayout();
            onDirty();
          },
        }, '×')
      ),
      h('div', { class: 'face-stage' },
        thumb,
        h('span', { class: 'face-id' }, tid > 0 ? `#${tid}` : 'empty')
      ),
      h('div', { class: 'face-acts' },
        h('button', {
          type: 'button',
          class: 'face-act',
          title: 'Pick tile from chipset',
          onclick: e => { e.stopPropagation(); startPickSlot(idx); },
        }, 'Pick')
      )
    );

    box.addEventListener('click', () => {
      basePlacedIdx = idx;
      turntable.setAngle(0);
      renderLayout();
    });
    box.addEventListener('dblclick', () => startPickSlot(idx));

    box.addEventListener('dragstart', e => {
      box.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'slot', index: idx }));
    });
    box.addEventListener('dragend', () => box.classList.remove('is-dragging'));
    box.addEventListener('dragover', e => {
      e.preventDefault();
      box.classList.add('is-drag-over');
    });
    box.addEventListener('dragleave', () => box.classList.remove('is-drag-over'));
    box.addEventListener('drop', e => {
      e.preventDefault();
      box.classList.remove('is-drag-over');
      const payload = readDragPayload(e);
      if (!payload || payload.kind !== 'slot' || payload.index === idx) return;
      [cycle[idx], cycle[payload.index]] = [cycle[payload.index], cycle[idx]];
      syncInputs();
      renderLayout();
      onDirty();
      toast(`Swapped slot #${payload.index} ↔ #${idx}`);
    });

    return box;
  };

  const spinBtn = h('button', {
    type: 'button',
    class: 'cross-corner-btn pos-tr',
    title: 'Auto-spin turntable preview',
    onclick: () => turntable.toggleSpin(spinBtn),
  }, '▶ Spin');

  const renderLayout = () => {
    bodyHost.innerHTML = '';
    slotEls = [];

    dirBtnsHost.innerHTML = '';
    [2, 4, 8].forEach(n => {
      dirBtnsHost.appendChild(h('button', {
        type: 'button',
        class: 'btn-sm' + (cycle.length === n ? ' active' : ''),
        onclick: () => resizeCycle(n),
      }, `${n}-Dir`));
    });
    dirBtnsHost.appendChild(h('button', {
      type: 'button',
      class: 'btn-sm',
      title: 'Add a direction slot',
      onclick: () => resizeCycle(Math.min(16, cycle.length + 1)),
    }, '+ Slot'));

    if (cycle.length === 4) {
      const fBox = makeSlotBox(0, 'pos-front');
      const rBox = makeSlotBox(1, 'pos-right');
      const bBox = makeSlotBox(2, 'pos-back');
      const lBox = makeSlotBox(3, 'pos-left');
      slotEls = [fBox, rBox, bBox, lBox];

      bodyHost.appendChild(h('div', { class: 'angle-cross' },
        h('button', { type: 'button', class: 'cross-corner-btn pos-tl', title: 'Swap Left ↔ Right', onclick: swapLR }, '⇄ L↔R'),
        fBox,
        spinBtn,
        lBox,
        turntable.el,
        rBox,
        h('button', { type: 'button', class: 'cross-corner-btn pos-bl', title: 'Shift cycle counter-clockwise', onclick: () => shiftCycle(-1) }, '↺ CCW'),
        bBox,
        h('button', { type: 'button', class: 'cross-corner-btn pos-br', title: 'Shift cycle clockwise', onclick: () => shiftCycle(1) }, '↻ CW')
      ));
    } else {
      const ringGrid = h('div', { class: 'cycle-ring-grid' });
      cycle.forEach((_, idx) => {
        const sBox = makeSlotBox(idx);
        slotEls.push(sBox);
        ringGrid.appendChild(sBox);
      });
      bodyHost.appendChild(h('div', { class: 'cycle-hub-row' },
        turntable.el,
        h('div', { class: 'cycle-side-controls' },
          spinBtn,
          h('button', { type: 'button', class: 'btn-sm', onclick: () => shiftCycle(-1) }, '↺ Shift CCW'),
          h('button', { type: 'button', class: 'btn-sm', onclick: () => shiftCycle(1) }, '↻ Shift CW'),
          h('button', { type: 'button', class: 'btn-sm', onclick: swapLR }, '⇄ Reverse')
        )
      ));
      bodyHost.appendChild(ringGrid);
    }

    // "Preview as placed tile" selector matches cycle[(i + k) % n] in raycast_json.cpp
    basePickerHost.innerHTML = '';
    basePickerHost.appendChild(h('span', { class: 'hint' }, 'Preview placed tile:'));
    cycle.forEach((tid, i) => {
      const lbl = cycle.length === 4 ? `${DIR_SLOTS[i].short}:${tid}` : `#${i}:${tid}`;
      basePickerHost.appendChild(h('button', {
        type: 'button',
        class: 'btn-sm' + (basePlacedIdx === i ? ' active' : ''),
        onclick: () => {
          basePlacedIdx = i;
          turntable.setAngle(0);
          renderLayout();
        },
      }, lbl));
    });

    turntable.render();
    const viewedIdx = (basePlacedIdx + selectAngleSlotIdx(turntable.getAngle(), parseFloat(angleOffIn.value) || 0, cycle.length)) % cycle.length;
    slotEls.forEach((el, i) => el.classList.toggle('is-viewed', i === viewedIdx));
  };

  const el = h('div', { class: 'sub-card cross-editor' },
    h('div', { class: 'sub-card-head' },
      h('span', {}, `Cycle Ring (${cycle.length} dirs)`),
      h('span', { class: 'preset-row' },
        h('button', { type: 'button', class: 'btn-sm primary', onclick: startPickAll }, 'Pick All'),
        dirBtnsHost
      )
    ),
    modeHint,
    crossWrap
  );

  crossWrap.appendChild(bodyHost);
  crossWrap.appendChild(basePickerHost);
  crossWrap.appendChild(h('p', { class: 'hint' }, 'Drag slots to reorder/swap. Click a slot to preview how that placed map tile rotates when orbited.'));
  crossWrap.appendChild(h('div', { class: 'grid2' },
    h('div', { class: 'field' }, h('label', {}, 'angle_offset°'), angleOffIn),
    h('div', { class: 'field' }, h('label', {}, 'angle_source'), angleSrcSel)
  ));
  crossWrap.appendChild(h('details', { class: 'raw-json-details' },
    h('summary', {}, 'Edit cycle IDs manually'),
    h('div', { class: 'field', style: 'margin-top:6px' }, rawIdsIn)
  ));

  renderLayout();

  return {
    el,
    setMode: mode => {
      const ok = mode === 'billboard' || mode === 'auto';
      modeHint.style.display = ok ? 'none' : 'block';
      crossWrap.classList.toggle('is-muted', !ok);
    },
    read: () => {
      const clean = cycle.map(n => parseInt(n, 10)).filter(n => Number.isFinite(n) && n >= 0 && n < 144);
      if (!clean.some(n => n > 0)) {
        toast('Add at least one positive tile ID to the cycle');
        return { ok: false };
      }
      return {
        ok: true,
        cycle: clean,
        angle_offset: parseOptNum(angleOffIn.value),
        angle_source: angleSrcSel.value,
      };
    },
  };
}
