'use strict';

const TILE = 16;
const FULL_COLS = 30;
const FULL_ROWS = 16;
const STORAGE_KEY = 'easyrpg_raycast_json_helper_v3';

const UPPER_MODES = [
  { val: 'billboard', label: 'billboard', desc: 'Upright sprite facing the camera', pill: 'bb', color: '#4c9aff' },
  { val: 'extrude', label: 'extrude', desc: 'Solid 3D block extruded above floor', pill: 'ex', color: '#f5a623' },
  { val: 'ceiling', label: 'ceiling', desc: 'Overhead flat ceiling plane', pill: 'cl', color: '#a779e9' },
  { val: 'wall_decal', label: 'wall_decal', desc: 'Flat decal placed onto raised wall faces', pill: 'wd', color: '#38bdf8' },
  { val: 'floor_decal', label: 'floor_decal', desc: 'Flat decal resting on the floor surface', pill: 'fd', color: '#f472b6' },
  { val: 'skip', label: 'skip', desc: 'Hidden in raycast view', pill: 'sk', color: '#e55353' },
  { val: 'auto', label: 'auto', desc: 'Overhead tiles become ceilings, others billboards', pill: 'au', color: '#8c97ab' },
];

const ALL_FACES = ['north', 'south', 'east', 'west'];

function getUpperModeMeta(mode) {
  return UPPER_MODES.find(m => m.val === mode) || UPPER_MODES[6];
}

// Exact chipset mapping matching RaycastView::GetChipsetLowerTexture / GetChipsetUpperTexture
function cellToLayerInfo(col, row) {
  if (col < 0 || col >= FULL_COLS || row < 0 || row >= FULL_ROWS) return null;

  // Upper layer: F (0..143)
  if (col >= 18 && col <= 23 && row >= 8 && row < 16) {
    return { layer: 'upper', idx: (row - 8) * 6 + (col - 18), block: 'F', w: 1, h: 1 };
  }
  if (col >= 24 && col < 30 && row >= 0 && row < 16) {
    return { layer: 'upper', idx: 48 + row * 6 + (col - 24), block: 'F', w: 1, h: 1 };
  }
  // Lower layer: E (18..161)
  if (col >= 12 && col <= 17 && row >= 0 && row < 16) {
    return { layer: 'lower', idx: 18 + row * 6 + (col - 12), block: 'E', w: 1, h: 1 };
  }
  if (col >= 18 && col <= 23 && row >= 0 && row < 8) {
    return { layer: 'lower', idx: 18 + 96 + row * 6 + (col - 18), block: 'E', w: 1, h: 1 };
  }
  // Lower layer: D autotiles (10..17 in cols 6..11, 6..9 in cols 0..5 rows 8..15)
  if (col >= 6 && col <= 11 && row >= 0 && row < 16) {
    const br = Math.floor(row / 4);
    const bc = Math.floor((col - 6) / 3);
    return { layer: 'lower', idx: 10 + br * 2 + bc, block: 'D' + (4 + br * 2 + bc), w: 3, h: 4, ox: 6 + bc * 3, oy: br * 4 };
  }
  if (col >= 0 && col <= 5 && row >= 8 && row < 16) {
    const br = Math.floor((row - 8) / 4);
    const bc = Math.floor(col / 3);
    return { layer: 'lower', idx: 6 + br * 2 + bc, block: 'D' + (br * 2 + bc), w: 3, h: 4, ox: bc * 3, oy: 8 + br * 4 };
  }
  // Lower layer: C animated (3..5 in cols 3..5 rows 4..7)
  if (col >= 3 && col <= 5 && row >= 4 && row < 8) {
    return { layer: 'lower', idx: 3 + (col - 3), block: 'C' + (col - 2), w: 1, h: 4, ox: col, oy: 4 };
  }
  // Lower layer: A1, A2, B (0..2)
  if (col >= 0 && col <= 2 && row >= 0 && row < 4) {
    return { layer: 'lower', idx: 0, block: 'A1', w: 3, h: 4, ox: 0, oy: 0 };
  }
  if (col >= 3 && col <= 5 && row >= 0 && row < 4) {
    return { layer: 'lower', idx: 1, block: 'A2', w: 3, h: 4, ox: 3, oy: 0 };
  }
  if (col >= 0 && col <= 2 && row >= 4 && row < 8) {
    return { layer: 'lower', idx: 2, block: 'B', w: 3, h: 4, ox: 0, oy: 4 };
  }
  return null;
}

function lowerIdxToRect(idx) {
  if (idx === 0) return { col: 0, row: 0, w: 3, h: 4 };
  if (idx === 1) return { col: 3, row: 0, w: 3, h: 4 };
  if (idx === 2) return { col: 0, row: 4, w: 3, h: 4 };
  if (idx >= 3 && idx <= 5) return { col: 3 + (idx - 3), row: 4, w: 1, h: 4 };
  if (idx >= 6 && idx <= 9) {
    const b = idx - 6;
    return { col: (b % 2) * 3, row: 8 + Math.floor(b / 2) * 4, w: 3, h: 4 };
  }
  if (idx >= 10 && idx <= 17) {
    const b = idx - 10;
    return { col: 6 + (b % 2) * 3, row: Math.floor(b / 2) * 4, w: 3, h: 4 };
  }
  if (idx >= 18 && idx < 114) {
    const id = idx - 18;
    return { col: 12 + (id % 6), row: Math.floor(id / 6), w: 1, h: 1 };
  }
  if (idx >= 114 && idx < 162) {
    const id = idx - 114;
    return { col: 18 + (id % 6), row: Math.floor(id / 6), w: 1, h: 1 };
  }
  return null;
}

function upperIdxToCell(idx) {
  if (idx < 0 || idx >= 144) return null;
  if (idx < 48) return { col: 18 + (idx % 6), row: 8 + Math.floor(idx / 6) };
  const id = idx - 48;
  return { col: 24 + (id % 6), row: Math.floor(id / 6) };
}

function viewDims(view) {
  if (view === 'lower') return { x0: 0, y0: 0, cols: 24, rows: 16 };
  if (view === 'upper') return { x0: 18, y0: 0, cols: 12, rows: 16 };
  return { x0: 0, y0: 0, cols: 30, rows: 16 };
}

function isCellInView(col, row, view) {
  const info = cellToLayerInfo(col, row);
  if (!info) return false;
  if (view === 'lower') return info.layer === 'lower';
  if (view === 'upper') return info.layer === 'upper';
  return true;
}
