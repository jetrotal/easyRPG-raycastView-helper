'use strict';

function collectAngleTileIds(angles, out) {
  if (!angles) return;
  const entries = Array.isArray(angles) ? angles : Object.values(angles);
  entries.forEach(v => {
    if (typeof v === 'number' && v > 0) out.add(v);
    else if (isPlainObject(v) && isSet(v.tile) && Number(v.tile) > 0) out.add(parseInt(v.tile, 10));
  });
}

function renderMain() {
  if (!hasImage || !mainCanvas) return;
  const vd = viewDims(viewMode);
  const scale = TILE * zoom;
  mainCanvas.width = vd.cols * scale;
  mainCanvas.height = vd.rows * scale;
  mctx.imageSmoothingEnabled = false;
  mctx.clearRect(0, 0, mainCanvas.width, mainCanvas.height);

  mctx.drawImage(
    cleanCanvas,
    vd.x0 * TILE, vd.y0 * TILE, vd.cols * TILE, vd.rows * TILE,
    0, 0, vd.cols * scale, vd.rows * scale
  );

  const showGrid = document.getElementById('chkGrid').checked;
  const showIds = document.getElementById('chkIds').checked;
  const showRegions = document.getElementById('chkRegions').checked;
  const showBadges = document.getElementById('chkBadges').checked;

  for (let ry = 0; ry < vd.rows; ry++) {
    for (let rx = 0; rx < vd.cols; rx++) {
      const col = vd.x0 + rx;
      const row = vd.y0 + ry;
      const info = cellToLayerInfo(col, row);
      const px = rx * scale;
      const py = ry * scale;

      if (!isCellInView(col, row, viewMode)) {
        mctx.fillStyle = 'rgba(10, 12, 16, 0.8)';
        mctx.fillRect(px, py, scale, scale);
        continue;
      }

      if (showBadges) {
        const rc = tileRuleColor(info);
        if (rc) {
          mctx.fillStyle = rc + '2b';
          mctx.fillRect(px, py, scale, scale);
          mctx.strokeStyle = rc;
          mctx.lineWidth = Math.max(1, Math.min(2, zoom * 0.7));
          mctx.strokeRect(px + 1, py + 1, scale - 2, scale - 2);
        }
      }

      if (showGrid) {
        mctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
        mctx.lineWidth = 1;
        mctx.strokeRect(px + 0.5, py + 0.5, scale - 1, scale - 1);
      }

      if (showIds && zoom >= 2 && info) {
        const isAnchor = !info.ox || (col === info.ox && row === info.oy);
        if (isAnchor) {
          const label = String(info.idx);
          const fontSize = Math.max(9, zoom * 4.4);
          mctx.font = `bold ${fontSize}px ui-monospace, monospace`;
          const tw = mctx.measureText(label).width;
          mctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          mctx.fillRect(px + 1, py + 1, tw + 4, fontSize + 3);
          mctx.fillStyle = info.layer === 'upper' ? '#9fd0ff' : '#9ff0be';
          mctx.fillText(label, px + 3, py + fontSize);
        }
      }
    }
  }

  if (showRegions) {
    const drawBox = (c, r, w, h, color, label) => {
      const bx = (c - vd.x0) * scale;
      const by = (r - vd.y0) * scale;
      if (bx + w * scale <= 0 || bx >= mainCanvas.width) return;
      mctx.strokeStyle = color;
      mctx.lineWidth = 2;
      mctx.strokeRect(bx + 1, by + 1, w * scale - 2, h * scale - 2);
      if (label) {
        const fontSize = Math.max(10, zoom * 3.8);
        mctx.font = `bold ${fontSize}px sans-serif`;
        const tw = mctx.measureText(label).width;
        mctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        mctx.fillRect(bx + 2, by + 2, tw + 6, fontSize + 4);
        mctx.fillStyle = color;
        mctx.fillText(label, bx + 5, by + fontSize + 1);
      }
    };
    if (viewMode === 'full' || viewMode === 'lower') {
      drawBox(0, 0, 3, 4, '#60a5fa', 'A1:0');
      drawBox(3, 0, 3, 4, '#60a5fa', 'A2:1');
      drawBox(0, 4, 3, 4, '#60a5fa', 'B:2');
      drawBox(3, 4, 3, 4, '#38bdf8', 'C:3-5');
      drawBox(0, 8, 6, 8, '#34d399', 'D:6-9');
      drawBox(6, 0, 6, 16, '#34d399', 'D:10-17');
      drawBox(12, 0, 6, 16, '#a3e635', 'E:18-113');
      drawBox(18, 0, 6, 8, '#a3e635', 'E:114-161');
    }
    if (viewMode === 'full' || viewMode === 'upper') {
      drawBox(18, 8, 6, 8, '#60a5fa', 'F:0-47');
      drawBox(24, 0, 6, 16, '#60a5fa', 'F:48-143');
    }
  }

  if (selection) {
    if (selection.compIdx != null && Array.isArray(data.world.composites) && data.world.composites[selection.compIdx]) {
      const comp = data.world.composites[selection.compIdx];
      comp.tiles.forEach(row => row.forEach(id => {
        if (id <= 0) return;
        const cell = upperIdxToCell(id);
        if (!cell) return;
        const px = (cell.col - vd.x0) * scale;
        const py = (cell.row - vd.y0) * scale;
        mctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        mctx.fillRect(px, py, scale, scale);
        mctx.strokeStyle = '#38bdf8';
        mctx.lineWidth = 2;
        mctx.strokeRect(px + 1, py + 1, scale - 2, scale - 2);
      }));
    } else if (selection.colIdx != null && Array.isArray(data.world.tiles.collections) && data.world.tiles.collections[selection.colIdx]) {
      const colEntry = data.world.tiles.collections[selection.colIdx];
      const ids = Array.isArray(colEntry.cycle) ? colEntry.cycle : (Array.isArray(colEntry.tiles) ? colEntry.tiles : []);
      const baseSet = new Set(ids.filter(id => id > 0));
      baseSet.forEach(id => {
        const cell = upperIdxToCell(id);
        if (!cell) return;
        const px = (cell.col - vd.x0) * scale;
        const py = (cell.row - vd.y0) * scale;
        mctx.fillStyle = 'rgba(167, 121, 233, 0.28)';
        mctx.fillRect(px, py, scale, scale);
        mctx.strokeStyle = '#a779e9';
        mctx.lineWidth = 2;
        mctx.strokeRect(px + 1, py + 1, scale - 2, scale - 2);
      });
      if (!Array.isArray(colEntry.cycle) && colEntry.angles) {
        const variantIds = new Set();
        collectAngleTileIds(colEntry.angles, variantIds);
        variantIds.forEach(id => {
          if (baseSet.has(id)) return;
          const cell = upperIdxToCell(id);
          if (!cell) return;
          const px = (cell.col - vd.x0) * scale;
          const py = (cell.row - vd.y0) * scale;
          mctx.save();
          mctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
          mctx.fillRect(px, py, scale, scale);
          mctx.setLineDash([4, 3]);
          mctx.strokeStyle = '#38bdf8';
          mctx.lineWidth = 2;
          mctx.strokeRect(px + 1, py + 1, scale - 2, scale - 2);
          mctx.restore();
        });
      }
    } else {
      selection.indices.forEach(id => {
        const rect = selection.layer === 'lower' ? lowerIdxToRect(id) : (() => {
          const c = upperIdxToCell(id);
          return c ? { col: c.col, row: c.row, w: 1, h: 1 } : null;
        })();
        if (!rect) return;
        const px = (rect.col - vd.x0) * scale;
        const py = (rect.row - vd.y0) * scale;
        mctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        mctx.fillRect(px, py, rect.w * scale, rect.h * scale);
        mctx.strokeStyle = '#ffffff';
        mctx.lineWidth = 2;
        mctx.strokeRect(px + 1, py + 1, rect.w * scale - 2, rect.h * scale - 2);
      });
    }
  }

  if (isDragging && dragStart && dragEnd) {
    const c0 = Math.min(dragStart.col, dragEnd.col);
    const c1 = Math.max(dragStart.col, dragEnd.col);
    const r0 = Math.min(dragStart.row, dragEnd.row);
    const r1 = Math.max(dragStart.row, dragEnd.row);
    const px = (c0 - vd.x0) * scale;
    const py = (r0 - vd.y0) * scale;
    const pw = (c1 - c0 + 1) * scale;
    const ph = (r1 - r0 + 1) * scale;
    mctx.fillStyle = 'rgba(76, 154, 255, 0.25)';
    mctx.fillRect(px, py, pw, ph);
    mctx.strokeStyle = '#4c9aff';
    mctx.lineWidth = 2;
    mctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
  }

  if (hoverInfo && isCellInView(hoverInfo.col, hoverInfo.row, viewMode)) {
    const rect = hoverInfo.layer === 'lower' ? lowerIdxToRect(hoverInfo.idx) : { col: hoverInfo.col, row: hoverInfo.row, w: 1, h: 1 };
    if (rect) {
      const px = (rect.col - vd.x0) * scale;
      const py = (rect.row - vd.y0) * scale;
      mctx.strokeStyle = (eyedropperMode || tilePicker) ? '#f5a623' : 'rgba(255, 255, 255, 0.9)';
      mctx.lineWidth = 1.5;
      mctx.strokeRect(px + 0.75, py + 0.75, rect.w * scale - 1.5, rect.h * scale - 1.5);
    }
  }
}

function drawTileToCanvas(canvas, layer, idx, targetPx = 48) {
  canvas.width = targetPx;
  canvas.height = targetPx;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, targetPx, targetPx);
  if (!hasImage || (layer === 'upper' && idx <= 0)) return;
  if (layer === 'upper') {
    const c = upperIdxToCell(idx);
    if (!c) return;
    ctx.drawImage(cleanCanvas, c.col * TILE, c.row * TILE, TILE, TILE, 0, 0, targetPx, targetPx);
  } else {
    const r = lowerIdxToRect(idx);
    if (!r) return;
    ctx.drawImage(cleanCanvas, r.col * TILE, r.row * TILE, TILE, TILE, 0, 0, targetPx, targetPx);
  }
}

function drawCompositePreview(canvas, tiles, maxSide = 112) {
  const rows = tiles.length;
  const cols = Math.max(1, ...tiles.map(r => r.length));
  const scale = Math.max(1, Math.min(4, Math.floor(maxSide / Math.max(cols * TILE, rows * TILE)) || 1));
  canvas.width = cols * TILE * scale;
  canvas.height = rows * TILE * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!hasImage) return;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < tiles[r].length; c++) {
      const tid = tiles[r][c];
      if (tid <= 0) continue;
      const cell = upperIdxToCell(tid);
      if (!cell) continue;
      ctx.drawImage(
        cleanCanvas,
        cell.col * TILE, cell.row * TILE, TILE, TILE,
        c * TILE * scale, r * TILE * scale, TILE * scale, TILE * scale
      );
    }
  }
}

function updatePickBanner() {
  const banner = document.getElementById('pickBanner');
  const txt = document.getElementById('pickBannerText');
  if (eyedropperMode) {
    txt.textContent = 'Eyedropper: Click any pixel on the chipset to set transparent BG color';
    banner.classList.add('open');
    mainCanvas.classList.add('eyedropper');
  } else if (tilePicker) {
    txt.textContent = `Pick ${tilePicker.layer === 'lower' ? 'Lower (0–161)' : 'Upper (1–143)'} tile for ${tilePicker.label}`;
    banner.classList.add('open');
    mainCanvas.classList.add('eyedropper');
  } else {
    banner.classList.remove('open');
    mainCanvas.classList.remove('eyedropper');
  }
}

function setEyedropper(on) {
  if (on && tilePicker) cancelAllPickModes();
  eyedropperMode = on;
  document.getElementById('btnEyedropper').classList.toggle('active', on);
  updatePickBanner();
}

function startTilePicker(layer, label, cb, opts = {}) {
  if (tilePicker && typeof tilePicker.onEnd === 'function') {
    const prevEnd = tilePicker.onEnd;
    tilePicker = null;
    prevEnd();
  }
  eyedropperMode = false;
  document.getElementById('btnEyedropper').classList.remove('active');
  tilePicker = { layer, label, cb, onEnd: opts.onEnd || null };
  updatePickBanner();
  toast(opts.toast || `Click a ${layer} tile on the chipset`);
}

function cancelAllPickModes() {
  const prevPicker = tilePicker;
  eyedropperMode = false;
  tilePicker = null;
  document.getElementById('btnEyedropper').classList.remove('active');
  updatePickBanner();
  if (prevPicker && typeof prevPicker.onEnd === 'function') {
    prevPicker.onEnd();
  }
}

function setZoom(nextZoom) {
  zoom = Math.max(1, Math.min(4, nextZoom));
  document.getElementById('zoomSel').value = String(zoom);
  renderMain();
}

function updateSelStatus() {
  const el = document.getElementById('stSel');
  if (!selection) { el.textContent = 'none'; return; }
  if (selection.compIdx != null && Array.isArray(data.world.composites)) {
    const c = data.world.composites[selection.compIdx];
    el.textContent = c ? `composite #${selection.compIdx} (${c.tiles[0].length}×${c.tiles.length})` : 'none';
    return;
  }
  if (selection.colIdx != null && Array.isArray(data.world.tiles.collections)) {
    const col = data.world.tiles.collections[selection.colIdx];
    if (!col) { el.textContent = 'none'; return; }
    const kind = Array.isArray(col.cycle) ? 'cycle' : 'collection';
    const ids = Array.isArray(col.cycle) ? col.cycle : (col.tiles || []);
    el.textContent = `${kind} #${selection.colIdx} [${ids.join(', ')}]`;
    return;
  }
  if (selection.matrix) {
    el.textContent = `upper matrix (${selection.matrix[0].length}×${selection.matrix.length})`;
    return;
  }
  el.textContent = `${selection.layer} [${selection.indices.join(', ')}]`;
}

function eventToCell(e) {
  const rect = mainCanvas.getBoundingClientRect();
  const vd = viewDims(viewMode);
  const scale = TILE * zoom;
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const rx = Math.floor(x / scale);
  const ry = Math.floor(y / scale);
  return {
    col: vd.x0 + rx,
    row: vd.y0 + ry,
    px: Math.floor((x / scale) * TILE) + vd.x0 * TILE,
    py: Math.floor((y / scale) * TILE) + vd.y0 * TILE,
  };
}

function initCanvasView() {
  document.getElementById('btnCancelPick').addEventListener('click', cancelAllPickModes);

  mainCanvas.addEventListener('mousemove', e => {
    if (!hasImage) return;
    const { col, row } = eventToCell(e);
    if (col < 0 || col >= FULL_COLS || row < 0 || row >= FULL_ROWS) {
      hoverInfo = null;
      document.getElementById('stHover').textContent = '—';
      renderMain();
      return;
    }
    const info = cellToLayerInfo(col, row);
    hoverInfo = info ? { ...info, col, row } : null;
    if (info && isCellInView(col, row, viewMode)) {
      document.getElementById('stHover').textContent = `${info.layer}[${info.idx}] (${info.block}, ${col},${row})`;
    } else {
      document.getElementById('stHover').textContent = '—';
    }
    if (isDragging) dragEnd = { col, row };
    renderMain();
  });

  mainCanvas.addEventListener('mouseleave', () => {
    hoverInfo = null;
    if (!isDragging) document.getElementById('stHover').textContent = '—';
    renderMain();
  });

  mainCanvas.addEventListener('mousedown', e => {
    if (!hasImage || e.button !== 0) return;
    const { col, row, px, py } = eventToCell(e);
    if (col < 0 || col >= FULL_COLS || row < 0 || row >= FULL_ROWS) return;

    if (eyedropperMode) {
      const octx = origCanvas.getContext('2d');
      const d = octx.getImageData(
        Math.max(0, Math.min(origCanvas.width - 1, px)),
        Math.max(0, Math.min(origCanvas.height - 1, py)),
        1, 1
      ).data;
      transColor = { r: d[0], g: d[1], b: d[2] };
      removeTrans = true;
      document.getElementById('chkRemoveTrans').checked = true;
      cancelAllPickModes();
      updateTransSwatch();
      rebuildCleanCanvas();
      toast(`BG color set to ${rgbToHex(transColor.r, transColor.g, transColor.b)}`);
      return;
    }

    const info = cellToLayerInfo(col, row);
    if (!info || !isCellInView(col, row, viewMode)) return;

    if (tilePicker) {
      if (info.layer !== tilePicker.layer) {
        toast(`Pick a ${tilePicker.layer} layer tile`);
        return;
      }
      if (tilePicker.layer === 'upper' && info.idx === 0) {
        toast('Upper tile 0 is empty; pick 1–143');
        return;
      }
      const picker = tilePicker;
      const keep = picker.cb(info.idx);
      if (tilePicker === picker) {
        if (typeof keep === 'string') {
          picker.label = keep;
          updatePickBanner();
        } else if (keep !== true) {
          cancelAllPickModes();
        }
      }
      return;
    }

    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      if (selection && selection.layer === info.layer && selection.compIdx == null && selection.colIdx == null) {
        const i = selection.indices.indexOf(info.idx);
        if (i >= 0) {
          if (selection.indices.length > 1) selection.indices.splice(i, 1);
        } else {
          selection.indices.push(info.idx);
        }
        selection.matrix = null;
      } else {
        selection = { layer: info.layer, indices: [info.idx], matrix: null, compIdx: null, colIdx: null };
      }
      switchTab('sel');
      renderInspector();
      renderMain();
      updateSelStatus();
      return;
    }

    isDragging = true;
    dragStart = { col, row };
    dragEnd = { col, row };
  });

  window.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    const c0 = Math.min(dragStart.col, dragEnd.col);
    const c1 = Math.max(dragStart.col, dragEnd.col);
    const r0 = Math.min(dragStart.row, dragEnd.row);
    const r1 = Math.max(dragStart.row, dragEnd.row);
    const startInfo = cellToLayerInfo(c0, r0);
    if (!startInfo || !isCellInView(c0, r0, viewMode)) {
      renderMain();
      return;
    }

    if (c0 === c1 && r0 === r1) {
      selection = { layer: startInfo.layer, indices: [startInfo.idx], matrix: null, compIdx: null, colIdx: null };
    } else {
      const indices = [];
      const matrix = [];
      let mixedLayer = false;
      for (let r = r0; r <= r1; r++) {
        const mrow = [];
        for (let c = c0; c <= c1; c++) {
          const ci = cellToLayerInfo(c, r);
          if (!ci || ci.layer !== startInfo.layer) {
            mixedLayer = true;
            mrow.push(-1);
          } else {
            mrow.push(ci.idx);
            if (!indices.includes(ci.idx)) indices.push(ci.idx);
          }
        }
        matrix.push(mrow);
      }
      if (mixedLayer) toast('Selection crossed layer boundary; non-matching cells set to -1');
      selection = {
        layer: startInfo.layer,
        indices,
        matrix: (startInfo.layer === 'upper' && (r1 > r0 || c1 > c0)) ? matrix : null,
        compIdx: null,
        colIdx: null,
      };
    }

    dragStart = null;
    dragEnd = null;
    switchTab('sel');
    renderInspector();
    renderMain();
    updateSelStatus();
  });

  canvasWrap.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setZoom(zoom + (e.deltaY < 0 ? 1 : -1));
  }, { passive: false });

  canvasWrap.addEventListener('dragover', e => {
    e.preventDefault();
    canvasWrap.classList.add('dragover');
  });
  canvasWrap.addEventListener('dragleave', () => canvasWrap.classList.remove('dragover'));
  canvasWrap.addEventListener('drop', e => {
    e.preventDefault();
    canvasWrap.classList.remove('dragover');
    const f = e.dataTransfer.files[0];
    if (!f) return;
    if (f.name.toLowerCase().endsWith('.json')) {
      f.text().then(t => {
        try { importJsonObject(JSON.parse(t)); }
        catch (err) { toast('Invalid JSON: ' + err.message); }
      });
    } else {
      loadChipsetFile(f);
    }
  });
}
