'use strict';

function makeEmptySky() {
  return {
    enabled: true,
    mode: '',
    height: '',
    texture: '',
    clear_texture: false,
    color: [0, 0, 0, 0],
    has_color: false,
  };
}

function makeEmptyBoundary() {
  return {
    source: 'none',
    tile: '',
    map_tile: ['', ''],
    texture: '',
    transparent: false,
    height: '',
  };
}

function makeEmptyHeightmap() {
  return {
    clear: false,
    default: '',
    origin: ['', ''],
    grid: null,
    regions: [],
  };
}

function makeEmptySprites() {
  return {
    clear: false,
    pixel_match: false,
    event_height: '',
    scale: ['', ''],
    world_offset: ['', ''],
    entities: [],
  };
}

function makeEmptyEntity() {
  return {
    tag: '',
    event_id: '',
    remove: false,
    reset: false,
    visible: true,
    texture: '',
    transparent: false,
    opacity: 255,
    square: false,
    position: ['', '', ''],
    elevation_relative: true,
    position_delta: ['', '', ''],
    offset: ['', ''],
    screen_offset: ['', ''],
    height: '',
    scale: ['', ''],
    depth_bias: '',
    sheet: {
      frame_size: ['', ''],
      angles: '',
      frames: '',
      anim_speed: '',
      follow_facing: true,
      reverse_angles: false,
      angle_offset: '',
    },
  };
}

function makeEmptyUpperRule(mode = 'billboard') {
  return {
    mode,
    elevation: '',
    elevation_relative: true,
    height: '',
    offset: ['', ''],
    depth_bias: '',
    square: true,
    repeat: false,
    faces: [],
    layers: [],
    angle_offset: '',
    angle_source: '',
    mirror_sides: true,
    angles: null,
  };
}

function makeEmptyComposite(tiles = [[14, 15], [20, 21]], name = '') {
  return {
    _name: name,
    tiles,
    height: '',
    anchor: 'bottom',
    elevation: 0,
    elevation_relative: true,
    offset: ['', ''],
    depth_bias: 0,
    flip_x: false,
    flip_y: false,
    rotate: '',
    scale: ['', ''],
    opacity: 255,
    angle_offset: '',
    angle_source: '',
    mirror_sides: true,
    angles: null,
  };
}

function makeEmptyData() {
  return {
    reset: false,
    enabled: true,
    player: {
      visible: false,
      height: '',
      move_mode: '',
      radius: '',
      max_step_height: '',
      free_facing: false,
    },
    target: {
      mode: '',
      position: ['', '', ''],
      elevation_relative: true,
    },
    camera: {
      position: ['', '', ''],
      elevation_relative: null,
      rotation: ['', ''],
      fov: '',
      clip_far: '',
      focal_scale: ['', ''],
      horizon_offset: '',
      horizon_scanline: '',
      delta: {
        move: ['', ''],
        rotate: '',
      },
    },
    environment: {
      sky: makeEmptySky(),
      fog: {
        enabled: '',
        color: [0, 0, 0],
        range: ['', ''],
        has_color: false,
      },
      side_shade: '',
    },
    world: {
      wrapping: 'auto',
      legacy_terrain_rules: true,
      default_upper_mode: 'auto',
      boundary: makeEmptyBoundary(),
      tile_swaps: {},
      terrain_heights: {},
      heightmap: makeEmptyHeightmap(),
      tiles: {
        lower: {},
        upper: {},
        collections: [],
      },
      composites: [],
    },
    sprites: makeEmptySprites(),
    _extra: {},
  };
}

let data = makeEmptyData();
let nullBackups = {};
let undoStack = [];
let redoStack = [];

let origCanvas = document.createElement('canvas');
let cleanCanvas = document.createElement('canvas');
let hasImage = false;
let imageName = 'none';

let viewMode = 'full';
let zoom = 2;
let removeTrans = true;
let transColor = { r: 248, g: 104, b: 152 };
let transTol = 2;
let eyedropperMode = false;
let tilePicker = null; // { layer: 'lower'|'upper', label: string, cb: fn }

// selection: { layer, indices, matrix, compIdx, colIdx }
let selection = null;
let hoverInfo = null;
let dragStart = null;
let dragEnd = null;
let isDragging = false;

let mainCanvas = null;
let mctx = null;
let canvasStage = null;
let canvasWrap = null;
let emptyHint = null;

function initStateRefs() {
  mainCanvas = document.getElementById('mainCanvas');
  mctx = mainCanvas.getContext('2d');
  canvasStage = document.getElementById('canvasStage');
  canvasWrap = document.getElementById('canvasWrap');
  emptyHint = document.getElementById('emptyHint');
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function isSet(v) {
  return v !== '' && v !== undefined && v !== null;
}

function parseOptNum(val, isInt = false) {
  if (val === '' || val === undefined || val === null) return '';
  const n = isInt ? parseInt(val, 10) : parseFloat(val);
  return Number.isFinite(n) ? n : '';
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return [0, 0, 0];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function getAtPath(root, path) {
  const parts = path.split('.');
  let cur = root;
  for (const p of parts) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

function setAtPath(root, path, value) {
  const parts = path.split('.');
  let cur = root;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!isPlainObject(cur[parts[i]])) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function setSectionNull(path, isNull, factory) {
  if (isNull) {
    const cur = getAtPath(data, path);
    if (cur !== null && cur !== undefined) {
      nullBackups[path] = clone(cur);
    }
    setAtPath(data, path, null);
  } else {
    const restored = nullBackups[path] !== undefined ? clone(nullBackups[path]) : factory();
    delete nullBackups[path];
    setAtPath(data, path, restored);
  }
}

function ensureSectionObject(path, factory) {
  let cur = getAtPath(data, path);
  if (cur === null || cur === undefined || (typeof cur !== 'object')) {
    cur = factory();
    delete nullBackups[path];
    setAtPath(data, path, cur);
  }
  return cur;
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  const append = ch => {
    if (ch == null || ch === false || ch === true) return;
    if (Array.isArray(ch)) ch.forEach(append);
    else if (typeof ch === 'string' || typeof ch === 'number') el.appendChild(document.createTextNode(String(ch)));
    else if (ch instanceof Node) el.appendChild(ch);
  };
  children.forEach(append);
  return el;
}

function pushUndo() {
  undoStack.push(JSON.stringify(data));
  if (undoStack.length > 80) undoStack.shift();
  redoStack = [];
  updateUndoBtns();
}

function updateUndoBtns() {
  const undoBtn = document.getElementById('btnUndo');
  const redoBtn = document.getElementById('btnRedo');
  if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  if (redoBtn) redoBtn.disabled = redoStack.length === 0;
}

function commit(skipSave = false) {
  if (!skipSave) saveLocal();
  refreshJsonOutput();
  renderRulesList();
  renderMain();
  updateSectionMetas();
  if (typeof renderCameraPreview === 'function') renderCameraPreview();
}

function saveLocal() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) {}
}

function mergeKnownDeep(target, source) {
  if (!isPlainObject(source)) return target;
  for (const [k, v] of Object.entries(source)) {
    if (v === null) {
      target[k] = null;
    } else if (
      isPlainObject(v) &&
      isPlainObject(target[k]) &&
      k !== 'lower' &&
      k !== 'upper' &&
      k !== 'tile_swaps' &&
      k !== 'terrain_heights' &&
      k !== '_extra'
    ) {
      mergeKnownDeep(target[k], v);
    } else if (v !== undefined) {
      target[k] = v;
    }
  }
  return target;
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return;
    data = mergeKnownDeep(makeEmptyData(), parsed);
    if (isPlainObject(data.environment?.fog)) {
      const f = data.environment.fog;
      if (f.enabled === true) f.enabled = 'true';
      else if (f.enabled === false) {
        const hasRange = Array.isArray(f.range) && f.range.some(isSet);
        f.enabled = (f.has_color || hasRange) ? 'false' : '';
      }
    }
  } catch (_) {}
}

function updateTransSwatch() {
  const el = document.getElementById('transSwatch');
  if (el) el.style.background = rgbToHex(transColor.r, transColor.g, transColor.b);
}

function autoDetectKeyColor() {
  if (!hasImage) return;
  const octx = origCanvas.getContext('2d');
  const sx = Math.min(origCanvas.width - 1, 18 * TILE);
  const sy = Math.min(origCanvas.height - 1, 8 * TILE);
  const px = octx.getImageData(sx, sy, 1, 1).data;
  if (px[3] > 0) {
    transColor = { r: px[0], g: px[1], b: px[2] };
    updateTransSwatch();
    rebuildCleanCanvas();
    toast(`Auto-detected BG color: ${rgbToHex(transColor.r, transColor.g, transColor.b)}`);
  } else {
    toast('Image already uses alpha transparency');
  }
}

function rebuildCleanCanvas() {
  if (!hasImage) return;
  cleanCanvas.width = origCanvas.width;
  cleanCanvas.height = origCanvas.height;
  const octx = origCanvas.getContext('2d');
  const cctx = cleanCanvas.getContext('2d');
  const imgData = octx.getImageData(0, 0, origCanvas.width, origCanvas.height);
  if (removeTrans) {
    const d = imgData.data;
    const { r: kr, g: kg, b: kb } = transColor;
    const tol = transTol;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      if (Math.abs(d[i] - kr) <= tol && Math.abs(d[i + 1] - kg) <= tol && Math.abs(d[i + 2] - kb) <= tol) {
        d[i + 3] = 0;
      }
    }
  }
  cctx.putImageData(imgData, 0, 0);
  renderMain();
  renderInspector();
  renderRulesList();
  if (typeof syncBoundaryThumb === 'function') syncBoundaryThumb();
  if (typeof renderTileSwapsList === 'function') renderTileSwapsList();
  if (typeof renderHmRegionsList === 'function') renderHmRegionsList();
}

function loadChipsetFile(file) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    origCanvas.width = img.width;
    origCanvas.height = img.height;
    const octx = origCanvas.getContext('2d');
    octx.clearRect(0, 0, img.width, img.height);
    octx.drawImage(img, 0, 0);
    hasImage = true;
    imageName = `${file.name} (${img.width}×${img.height})`;
    document.getElementById('stImg').textContent = imageName;
    document.getElementById('btnDownloadPng').disabled = false;
    canvasStage.style.display = 'block';
    emptyHint.style.display = 'none';
    if (img.width !== 480 || img.height !== 256) {
      toast(`Warning: expected 480×256 chipset, got ${img.width}×${img.height}`);
    }
    autoDetectKeyColor();
    rebuildCleanCanvas();
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    toast('Failed to load image file');
  };
  img.src = url;
}

function tileRuleColor(info) {
  if (!info) return null;
  if (info.layer === 'lower') {
    const r = isPlainObject(data.world.tiles.lower) ? data.world.tiles.lower[info.idx] : null;
    if (!isPlainObject(r)) return null;
    return r.skip ? '#e55353' : '#38c172';
  }
  if (Array.isArray(data.world.composites)) {
    for (const c of data.world.composites) {
      if (Array.isArray(c.tiles) && c.tiles.some(row => Array.isArray(row) && row.includes(info.idx))) {
        return '#38bdf8';
      }
    }
  }
  const r = isPlainObject(data.world.tiles.upper) ? data.world.tiles.upper[info.idx] : null;
  if (isPlainObject(r)) {
    return getUpperModeMeta(r.mode || 'auto').color;
  }
  if (Array.isArray(data.world.tiles.collections)) {
    for (const col of data.world.tiles.collections) {
      if (!isPlainObject(col)) continue;
      const inCycle = Array.isArray(col.cycle) && col.cycle.includes(info.idx);
      const inTiles = Array.isArray(col.tiles) && col.tiles.includes(info.idx);
      if (inCycle || inTiles) {
        return getUpperModeMeta(col.mode || 'auto').color;
      }
    }
  }
  return null;
}
