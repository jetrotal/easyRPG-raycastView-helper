'use strict';

function readVec(src, len) {
  const out = new Array(len).fill('');
  if (Array.isArray(src)) {
    for (let i = 0; i < len; i++) {
      out[i] = src[i] ?? '';
    }
  }
  return out;
}

function collectExtraKeys(obj, known) {
  const extra = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!known.has(k)) extra[k] = clone(v);
  }
  return extra;
}

function mergeExtra(base, extra) {
  if (!isPlainObject(extra)) return base;
  if (base === null) return null;
  const out = isPlainObject(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(extra)) {
    if (isPlainObject(v) && isPlainObject(out[k])) {
      out[k] = mergeExtra(out[k], v);
    } else if (out[k] === undefined) {
      out[k] = clone(v);
    }
  }
  return out;
}

function exportOptVec(arr, { isInt = false, min = undefined, max = undefined } = {}) {
  if (!Array.isArray(arr) || !arr.some(isSet)) return null;
  return arr.map(v => {
    if (!isSet(v)) return null;
    let n = isInt ? parseInt(v, 10) : Number(v);
    if (!Number.isFinite(n)) return null;
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    return n;
  });
}

function exportScaleVec(arr) {
  const vec = exportOptVec(arr, { min: 0.05 });
  if (!vec) return null;
  if ((vec[0] === null || vec[0] === 1) && (vec[1] === null || vec[1] === 1)) return null;
  return vec;
}

function exportOffsetVec(arr) {
  if (!Array.isArray(arr)) return null;
  const x = isSet(arr[0]) ? Number(arr[0]) : null;
  const y = isSet(arr[1]) ? Number(arr[1]) : null;
  if ((x === null || x === 0) && (y === null || y === 0)) return null;
  return [x ?? 0, y ?? 0];
}

function normalizeTileGrid2D(arr) {
  if (!Array.isArray(arr) || !arr.length) return null;
  const grid = [];
  let hasVisible = false;
  for (const row of arr) {
    if (!Array.isArray(row)) continue;
    const rvals = row.map(cell => {
      const tid = typeof cell === 'number' || (typeof cell === 'string' && cell.trim() !== '') ? parseInt(cell, 10) : -1;
      if (Number.isFinite(tid) && tid > 0) hasVisible = true;
      return Number.isFinite(tid) ? tid : -1;
    });
    grid.push(rvals);
  }
  return grid.length && hasVisible ? grid : null;
}

function normalizeTileAngleVariant(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' && Number.isFinite(v)) return parseInt(v, 10);
  if (typeof v === 'string') return v.toLowerCase() === 'skip' ? 'skip' : null;
  if (!isPlainObject(v)) return null;

  const wasEmpty = Object.keys(v).length === 0;
  const obj = {};
  if (v.skip === true) obj.skip = true;
  if (typeof v.visible === 'boolean') obj.visible = v.visible;
  if (isSet(v.tile)) obj.tile = parseInt(v.tile, 10);
  if (isSet(v.elevation)) obj.elevation = Number(v.elevation);
  if (typeof v.elevation_relative === 'boolean') obj.elevation_relative = v.elevation_relative;
  if (isSet(v.height)) obj.height = Math.max(0.05, Number(v.height));
  const scale = exportOptVec(v.scale, { min: 0.05 });
  if (scale) obj.scale = scale;
  const offset = exportOptVec(v.offset);
  if (offset) obj.offset = offset;
  if (isSet(v.depth_bias)) obj.depth_bias = Number(v.depth_bias);
  if (typeof v.square === 'boolean') obj.square = v.square;
  if (typeof v.flip_x === 'boolean') obj.flip_x = v.flip_x;
  if (typeof v.flip_y === 'boolean') obj.flip_y = v.flip_y;
  if (typeof v.mirror === 'boolean') obj.mirror = v.mirror;
  if (isSet(v.opacity)) obj.opacity = Math.max(0, Math.min(255, parseInt(v.opacity, 10)));
  return Object.keys(obj).length ? obj : (wasEmpty ? {} : null);
}

function normalizeCompositeAngleVariant(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v.toLowerCase() === 'skip' ? 'skip' : null;
  if (!isPlainObject(v)) return null;

  const wasEmpty = Object.keys(v).length === 0;
  const obj = {};
  if (v.skip === true) obj.skip = true;
  if (typeof v.visible === 'boolean') obj.visible = v.visible;
  const tiles = normalizeTileGrid2D(v.tiles);
  if (tiles) obj.tiles = tiles;
  if (isSet(v.elevation)) obj.elevation = Number(v.elevation);
  if (typeof v.elevation_relative === 'boolean') obj.elevation_relative = v.elevation_relative;
  if (isSet(v.height)) obj.height = Math.max(0.05, Number(v.height));
  const scale = exportOptVec(v.scale, { min: 0.05 });
  if (scale) obj.scale = scale;
  const offset = exportOptVec(v.offset);
  if (offset) obj.offset = offset;
  if (isSet(v.depth_bias)) obj.depth_bias = Number(v.depth_bias);
  if (typeof v.flip_x === 'boolean') obj.flip_x = v.flip_x;
  if (typeof v.flip_y === 'boolean') obj.flip_y = v.flip_y;
  if (isSet(v.rotate)) obj.rotate = parseInt(v.rotate, 10);
  if (typeof v.mirror === 'boolean') obj.mirror = v.mirror;
  if (isSet(v.opacity)) obj.opacity = Math.max(0, Math.min(255, parseInt(v.opacity, 10)));
  return Object.keys(obj).length ? obj : (wasEmpty ? {} : null);
}

function normalizeAngles(rawAngles, normalizeEntry) {
  if (rawAngles === null || rawAngles === undefined) return null;
  if (Array.isArray(rawAngles)) {
    const out = rawAngles.map(normalizeEntry);
    return out.some(v => v !== null) ? out : null;
  }
  if (isPlainObject(rawAngles)) {
    const out = {};
    for (const key of ['front', 'right', 'back', 'left', 'sides', 'north', 'east', 'south', 'west']) {
      if (Object.prototype.hasOwnProperty.call(rawAngles, key)) {
        const val = normalizeEntry(rawAngles[key]);
        if (val !== null) out[key] = val;
      }
    }
    return Object.keys(out).length ? out : null;
  }
  return null;
}

function applyUpperRuleFields(obj, raw, includeAngles = true, includeMirrorSides = true) {
  const mode = raw.mode || 'auto';
  const isSkip = mode === 'skip';
  const isBB = mode === 'billboard' || mode === 'auto';
  const isExt = mode === 'extrude';
  const isWall = mode === 'wall_decal';

  if (isSkip) return;

  if (isSet(raw.elevation) && Number(raw.elevation) !== 0) obj.elevation = Number(raw.elevation);
  if (raw.elevation_relative === false) obj.elevation_relative = false;
  if ((isBB || isExt || isWall) && isSet(raw.height)) {
    obj.height = Math.max(0.05, Number(raw.height));
  }

  if (isWall) {
    if (raw.repeat) obj.repeat = true;
    if (Array.isArray(raw.faces) && raw.faces.length > 0 && raw.faces.length < 4) {
      obj.faces = raw.faces.slice();
    }
  }

  if (!isBB) return;

  const offset = exportOffsetVec(raw.offset);
  if (offset) obj.offset = offset;

  if (isSet(raw.depth_bias) && Number(raw.depth_bias) !== 0) obj.depth_bias = Number(raw.depth_bias);
  if (raw.square === false) obj.square = false;

  if (Array.isArray(raw.layers) && raw.layers.length > 0) {
    const cleanLayers = raw.layers
      .filter(l => isPlainObject(l) && isSet(l.tile) && Number(l.tile) > 0)
      .map(l => {
        const lo = { tile: parseInt(l.tile, 10) };
        if (isSet(l.elevation) && Number(l.elevation) !== 0) lo.elevation = Number(l.elevation);
        if (isSet(l.height)) lo.height = Math.max(0.05, Number(l.height));
        const lOff = exportOffsetVec(l.offset);
        if (lOff) lo.offset = lOff;
        if (isSet(l.depth_bias) && Number(l.depth_bias) !== 0) lo.depth_bias = Number(l.depth_bias);
        return lo;
      });
    if (cleanLayers.length) obj.layers = cleanLayers;
  }

  if (isSet(raw.angle_offset) && Number(raw.angle_offset) !== 0) obj.angle_offset = Number(raw.angle_offset);
  if (raw.angle_source === 'relative') obj.angle_source = 'relative';
  if (includeMirrorSides && raw.mirror_sides === false) obj.mirror_sides = false;

  if (includeAngles) {
    const angles = normalizeAngles(raw.angles, normalizeTileAngleVariant);
    if (angles) obj.angles = angles;
  }
}

function normalizeUpperRuleForExport(raw) {
  if (!isPlainObject(raw)) return null;
  const obj = { mode: raw.mode || 'auto' };
  applyUpperRuleFields(obj, raw, true);
  return obj;
}

function normalizeLowerRuleForExport(raw) {
  if (!isPlainObject(raw)) return null;
  const obj = {};
  if (isSet(raw.height)) obj.height = Number(raw.height);
  if (isSet(raw.side_tile)) obj.side_tile = parseInt(raw.side_tile, 10);
  if (raw.skip) obj.skip = true;
  return Object.keys(obj).length ? obj : null;
}

function normalizeCompositeForExport(c, includeNames) {
  if (!isPlainObject(c)) return null;
  const tiles = normalizeTileGrid2D(c.tiles);
  if (!tiles) return null;

  const co = {};
  if (includeNames && c._name) co._name = c._name;
  co.tiles = tiles;
  if (isSet(c.elevation) && Number(c.elevation) !== 0) co.elevation = Number(c.elevation);
  if (c.elevation_relative === false) co.elevation_relative = false;
  if (isSet(c.height)) co.height = Math.max(0.05, Number(c.height));
  const offset = exportOffsetVec(c.offset);
  if (offset) co.offset = offset;
  if (isSet(c.depth_bias) && Number(c.depth_bias) !== 0) co.depth_bias = Number(c.depth_bias);
  if (c.anchor && c.anchor !== 'bottom') co.anchor = c.anchor;
  if (c.flip_x) co.flip_x = true;
  if (c.flip_y) co.flip_y = true;
  if (isSet(c.rotate) && parseInt(c.rotate, 10) !== 0) co.rotate = parseInt(c.rotate, 10);
  const scale = exportScaleVec(c.scale);
  if (scale) co.scale = scale;
  if (isSet(c.opacity) && parseInt(c.opacity, 10) !== 255) {
    co.opacity = Math.max(0, Math.min(255, parseInt(c.opacity, 10)));
  }
  if (isSet(c.angle_offset) && Number(c.angle_offset) !== 0) co.angle_offset = Number(c.angle_offset);
  if (c.angle_source === 'relative') co.angle_source = 'relative';
  if (c.mirror_sides === false) co.mirror_sides = false;
  const angles = normalizeAngles(c.angles, normalizeCompositeAngleVariant);
  if (angles) co.angles = angles;
  return co;
}

function buildExportJson() {
  const includeNames = document.getElementById('chkIncludeNames').checked;
  const out = clone(data._extra || {});
  const attachSection = (key, val) => {
    if (val === null) {
      out[key] = null;
    } else if (isPlainObject(val) && Object.keys(val).length) {
      out[key] = isPlainObject(out[key]) ? mergeExtra(val, out[key]) : val;
    }
  };

  if (data.reset === true) out.reset = true;
  if (data.enabled === false) out.enabled = false;

  // player
  const pl = {};
  if (data.player.visible === true) pl.visible = true;
  if (isSet(data.player.height)) pl.height = Math.max(0.05, Number(data.player.height));
  if (data.player.move_mode) pl.move_mode = data.player.move_mode;
  if (isSet(data.player.radius)) pl.radius = Math.max(0.05, Math.min(0.49, Number(data.player.radius)));
  if (isSet(data.player.max_step_height)) pl.max_step_height = Math.max(0.05, Number(data.player.max_step_height));
  if (data.player.free_facing) pl.free_facing = true;
  attachSection('player', pl);

  // target (parsed before camera)
  const tgt = {};
  if (data.target.mode) tgt.mode = data.target.mode;
  const tgtPos = exportOptVec(data.target.position);
  if (tgtPos) tgt.position = tgtPos;
  if (data.target.elevation_relative === false) tgt.elevation_relative = false;
  attachSection('target', tgt);

  // camera (Y-up)
  const cam = {};
  const camPos = exportOptVec(data.camera.position);
  if (camPos) cam.position = camPos;
  if (typeof data.camera.elevation_relative === 'boolean') {
    cam.elevation_relative = data.camera.elevation_relative;
  }
  const camRot = exportOptVec(data.camera.rotation);
  if (camRot) cam.rotation = camRot;
  if (isSet(data.camera.fov)) cam.fov = Math.max(15, Math.min(150, parseInt(data.camera.fov, 10)));
  if (isSet(data.camera.clip_far)) cam.clip_far = Math.max(4, Number(data.camera.clip_far));
  const focalScale = exportScaleVec(data.camera.focal_scale);
  if (focalScale) cam.focal_scale = focalScale;
  if (isSet(data.camera.horizon_offset)) cam.horizon_offset = Number(data.camera.horizon_offset);
  if (isSet(data.camera.horizon_scanline)) cam.horizon_scanline = parseInt(data.camera.horizon_scanline, 10);

  if (isPlainObject(data.camera.delta)) {
    const delta = {};
    if (Array.isArray(data.camera.delta.move) && isSet(data.camera.delta.move[0])) {
      delta.move = isSet(data.camera.delta.move[1])
        ? [Number(data.camera.delta.move[0]), Number(data.camera.delta.move[1])]
        : [Number(data.camera.delta.move[0])];
    }
    if (isSet(data.camera.delta.rotate) && Number(data.camera.delta.rotate) !== 0) {
      delta.rotate = Number(data.camera.delta.rotate);
    }
    if (Object.keys(delta).length) cam.delta = delta;
  }
  attachSection('camera', cam);

  // environment
  const env = {};
  const skySrc = data.environment.sky;
  if (skySrc === null) {
    env.sky = null;
  } else if (isPlainObject(skySrc)) {
    const sky = {};
    if (skySrc.enabled === false) sky.enabled = false;
    if (skySrc.mode) sky.mode = skySrc.mode;
    if (isSet(skySrc.height)) sky.height = Math.max(0.5, Number(skySrc.height));
    if (skySrc.clear_texture) sky.texture = '';
    else if (skySrc.texture) sky.texture = skySrc.texture;
    if (Array.isArray(skySrc.color) && (skySrc.has_color || Number(skySrc.color[3]) > 0)) {
      sky.color = skySrc.color.slice(0, 4).map(v => Math.max(0, Math.min(255, parseInt(v, 10) || 0)));
    }
    if (Object.keys(sky).length) env.sky = sky;
  }

  const fogSrc = data.environment.fog;
  if (isPlainObject(fogSrc)) {
    const fog = {};
    const fogEn = fogSrc.enabled;
    if (fogEn === true || fogEn === 'true') fog.enabled = true;
    else if (fogEn === false || fogEn === 'false') fog.enabled = false;
    if (fog.enabled === true || fogSrc.has_color) {
      fog.color = (fogSrc.color || [0, 0, 0]).slice(0, 3).map(v => Math.max(0, Math.min(255, parseInt(v, 10) || 0)));
    }
    const fogRange = exportOptVec(fogSrc.range, { min: 0 });
    if (fogRange) fog.range = fogRange;
    if (Object.keys(fog).length) env.fog = fog;
  }

  if (isSet(data.environment.side_shade)) {
    env.side_shade = Math.max(0, Math.min(1, Number(data.environment.side_shade)));
  }
  attachSection('environment', env);

  // world
  const w = {};
  const ws = data.world;
  if (ws.wrapping && ws.wrapping !== 'auto') w.wrapping = ws.wrapping;
  if (ws.legacy_terrain_rules === false) w.legacy_terrain_rules = false;
  if (ws.default_upper_mode && ws.default_upper_mode !== 'auto') w.default_upper_mode = ws.default_upper_mode;

  const bd = ws.boundary;
  if (bd === null) {
    w.boundary = null;
  } else if (isPlainObject(bd)) {
    const bdOut = {};
    if (bd.source === 'tile' && isSet(bd.tile)) bdOut.tile = parseInt(bd.tile, 10);
    if (bd.source === 'map_tile' && isSet(bd.map_tile[0]) && isSet(bd.map_tile[1])) {
      bdOut.map_tile = [parseInt(bd.map_tile[0], 10), parseInt(bd.map_tile[1], 10)];
    }
    if (bd.source === 'texture') {
      bdOut.texture = bd.texture || '';
      if (bd.transparent) bdOut.transparent = true;
    }
    if (bd.height === null) bdOut.height = null;
    else if (isSet(bd.height)) bdOut.height = Number(bd.height);
    if (Object.keys(bdOut).length) w.boundary = bdOut;
  }

  if (ws.tile_swaps === null) {
    w.tile_swaps = null;
  } else if (isPlainObject(ws.tile_swaps)) {
    const swapOut = {};
    Object.keys(ws.tile_swaps).sort((a, b) => Number(a) - Number(b)).forEach(k => {
      if (isSet(ws.tile_swaps[k])) {
        swapOut[k] = parseInt(ws.tile_swaps[k], 10);
      }
    });
    if (Object.keys(swapOut).length) w.tile_swaps = swapOut;
  }

  if (ws.terrain_heights === null) {
    w.terrain_heights = null;
  } else if (isPlainObject(ws.terrain_heights)) {
    const thOut = {};
    Object.keys(ws.terrain_heights).sort((a, b) => Number(a) - Number(b)).forEach(k => {
      if (Number(k) > 0 && isSet(ws.terrain_heights[k])) {
        thOut[k] = Number(ws.terrain_heights[k]);
      }
    });
    if (Object.keys(thOut).length) w.terrain_heights = thOut;
  }

  if (ws.heightmap === null) {
    w.heightmap = null;
  } else if (isPlainObject(ws.heightmap)) {
    const hm = ws.heightmap;
    const hmOut = {};
    if (hm.clear) hmOut.clear = true;
    if (isSet(hm.default)) hmOut.default = Number(hm.default);
    const origin = exportOptVec(hm.origin, { isInt: true });
    if (origin) hmOut.origin = origin;
    if (Array.isArray(hm.grid) && hm.grid.length) {
      hmOut.grid = hm.grid;
    }
    if (Array.isArray(hm.regions) && hm.regions.length) {
      hmOut.regions = hm.regions.map(r => {
        const ro = {
          position: [parseInt(r.position[0], 10) || 0, parseInt(r.position[1], 10) || 0],
        };
        const rw = parseInt(r.size && r.size[0], 10) || 1;
        const rd = parseInt(r.size && r.size[1], 10) || 1;
        if (rw !== 1 || rd !== 1) ro.size = [Math.max(1, rw), Math.max(1, rd)];
        if (isSet(r.height)) ro.height = Number(r.height);
        if (isSet(r.side_tile)) ro.side_tile = parseInt(r.side_tile, 10);
        if (r.skip) ro.skip = true;
        return ro;
      });
    }
    if (Object.keys(hmOut).length) w.heightmap = hmOut;
  }

  const tilesOut = {};
  if (ws.tiles.lower === null) {
    tilesOut.lower = null;
  } else if (isPlainObject(ws.tiles.lower)) {
    const lowerOut = {};
    Object.keys(ws.tiles.lower).sort((a, b) => Number(a) - Number(b)).forEach(k => {
      const norm = normalizeLowerRuleForExport(ws.tiles.lower[k]);
      if (norm) lowerOut[k] = norm;
    });
    if (Object.keys(lowerOut).length) tilesOut.lower = lowerOut;
  }

  if (ws.tiles.collections === null) {
    tilesOut.collections = null;
  } else if (Array.isArray(ws.tiles.collections) && ws.tiles.collections.length) {
    const colOut = [];
    ws.tiles.collections.forEach(c => {
      if (!isPlainObject(c)) return;
      if (Array.isArray(c.cycle) && c.cycle.length) {
        const cycle = c.cycle.map(v => parseInt(v, 10)).filter(Number.isFinite);
        if (!cycle.length) return;
        const entry = { cycle };
        if (c.mode && c.mode !== 'auto') entry.mode = c.mode;
        applyUpperRuleFields(entry, c, false, false);
        colOut.push(entry);
      } else if (Array.isArray(c.tiles) && c.tiles.length) {
        const tiles = c.tiles.map(v => parseInt(v, 10)).filter(v => Number.isFinite(v) && v > 0);
        if (!tiles.length) return;
        const entry = { tiles };
        if (c.mode && c.mode !== 'auto') entry.mode = c.mode;
        applyUpperRuleFields(entry, c, true);
        colOut.push(entry);
      }
    });
    if (colOut.length) tilesOut.collections = colOut;
  }

  if (ws.tiles.upper === null) {
    tilesOut.upper = null;
  } else if (isPlainObject(ws.tiles.upper)) {
    const upperOut = {};
    Object.keys(ws.tiles.upper).sort((a, b) => Number(a) - Number(b)).forEach(k => {
      const norm = normalizeUpperRuleForExport(ws.tiles.upper[k]);
      if (norm) upperOut[k] = norm;
    });
    if (Object.keys(upperOut).length) tilesOut.upper = upperOut;
  }

  if (Object.keys(tilesOut).length) w.tiles = tilesOut;

  if (ws.composites === null) {
    w.composites = null;
  } else if (Array.isArray(ws.composites) && ws.composites.length) {
    const compOut = ws.composites
      .map(c => normalizeCompositeForExport(c, includeNames))
      .filter(Boolean);
    if (compOut.length) w.composites = compOut;
  }

  attachSection('world', w);

  // sprites
  const spSrc = data.sprites;
  if (spSrc === null) {
    attachSection('sprites', null);
  } else if (isPlainObject(spSrc)) {
    const sp = {};
    if (spSrc.clear) sp.clear = true;
    if (spSrc.pixel_match) sp.pixel_match = true;
    if (isSet(spSrc.event_height)) sp.event_height = Math.max(0.05, Number(spSrc.event_height));
    const spScale = exportScaleVec(spSrc.scale);
    if (spScale) sp.scale = spScale;
    const spWorldOff = exportOffsetVec(spSrc.world_offset);
    if (spWorldOff) sp.world_offset = spWorldOff;

    if (Array.isArray(spSrc.entities) && spSrc.entities.length) {
      sp.entities = spSrc.entities.map(ent => {
        const eo = {};
        if (ent.tag) eo.tag = ent.tag;
        if (isSet(ent.event_id)) eo.event_id = parseInt(ent.event_id, 10);
        if (ent.remove === true) {
          eo.remove = true;
          return eo;
        }
        if (ent.reset === true) eo.reset = true;
        if (ent.visible === false) eo.visible = false;
        if (ent.texture) eo.texture = ent.texture;
        if (ent.transparent) eo.transparent = true;
        if (isSet(ent.opacity) && parseInt(ent.opacity, 10) !== 255) {
          eo.opacity = Math.max(0, Math.min(255, parseInt(ent.opacity, 10)));
        }
        if (ent.square) eo.square = true;
        const pos = exportOptVec(ent.position);
        if (pos) eo.position = pos;
        if (ent.elevation_relative === false) eo.elevation_relative = false;
        const posDelta = exportOptVec(ent.position_delta);
        if (posDelta) eo.position_delta = posDelta;
        const off = exportOffsetVec(ent.offset);
        if (off) eo.offset = off;
        const screenOff = exportOffsetVec(ent.screen_offset);
        if (screenOff) eo.screen_offset = screenOff;
        if (isSet(ent.height)) eo.height = Math.max(0.05, Number(ent.height));
        const sc = exportScaleVec(ent.scale);
        if (sc) eo.scale = sc;
        if (isSet(ent.depth_bias) && Number(ent.depth_bias) !== 0) eo.depth_bias = Number(ent.depth_bias);
        if (isPlainObject(ent.sheet)) {
          const sh = {};
          const frameSize = exportOptVec(ent.sheet.frame_size, { isInt: true, min: 0 });
          if (frameSize) sh.frame_size = frameSize;
          if (isSet(ent.sheet.angles)) sh.angles = Math.max(1, parseInt(ent.sheet.angles, 10));
          if (isSet(ent.sheet.frames)) sh.frames = Math.max(1, parseInt(ent.sheet.frames, 10));
          if (isSet(ent.sheet.anim_speed)) sh.anim_speed = Math.max(0, parseInt(ent.sheet.anim_speed, 10));
          if (ent.sheet.follow_facing === false) sh.follow_facing = false;
          if (ent.sheet.reverse_angles) sh.reverse_angles = true;
          if (isSet(ent.sheet.angle_offset) && Number(ent.sheet.angle_offset) !== 0) sh.angle_offset = Number(ent.sheet.angle_offset);
          if (Object.keys(sh).length) eo.sheet = sh;
        }
        return eo;
      });
    }
    attachSection('sprites', sp);
  }

  return out;
}

function importUpperRuleFields(dst, src, includeAngles = true) {
  if (typeof src.mode === 'string') dst.mode = src.mode;
  if (typeof src.elevation === 'number') dst.elevation = src.elevation;
  if (typeof src.elevation_relative === 'boolean') dst.elevation_relative = src.elevation_relative;
  if (typeof src.height === 'number') dst.height = src.height;
  if (Array.isArray(src.offset)) dst.offset = readVec(src.offset, 2);
  if (typeof src.depth_bias === 'number') dst.depth_bias = src.depth_bias;
  if (typeof src.square === 'boolean') dst.square = src.square;
  if (typeof src.repeat === 'boolean') dst.repeat = src.repeat;
  if (Array.isArray(src.faces)) dst.faces = src.faces.slice();
  if (Array.isArray(src.layers)) dst.layers = clone(src.layers);
  if (typeof src.angle_offset === 'number') dst.angle_offset = src.angle_offset;
  if (typeof src.angle_source === 'string') dst.angle_source = src.angle_source;
  if (typeof src.mirror_sides === 'boolean') dst.mirror_sides = src.mirror_sides;
  if (includeAngles && src.angles !== undefined && src.angles !== null) {
    dst.angles = clone(src.angles);
  }
}

function importJsonObject(rawObj) {
  if (!isPlainObject(rawObj)) {
    throw new Error('Root JSON must be an object.');
  }

  pushUndo();
  nullBackups = {};
  const next = makeEmptyData();
  const knownRoot = new Set(['reset', 'enabled', 'player', 'target', 'camera', 'environment', 'world', 'sprites']);
  const putExtra = (path, obj, known) => {
    const ex = collectExtraKeys(obj, known);
    if (!Object.keys(ex).length) return;
    const cur = getAtPath(next._extra, path);
    setAtPath(next._extra, path, isPlainObject(cur) ? { ...cur, ...ex } : ex);
  };

  if (typeof rawObj.reset === 'boolean') next.reset = rawObj.reset;
  if (typeof rawObj.enabled === 'boolean') next.enabled = rawObj.enabled;

  // player
  if (isPlainObject(rawObj.player)) {
    const p = rawObj.player;
    putExtra('player', p, new Set(['visible', 'height', 'move_mode', 'radius', 'max_step_height', 'free_facing']));
    if (typeof p.visible === 'boolean') next.player.visible = p.visible;
    if (typeof p.height === 'number') next.player.height = p.height;
    if (typeof p.move_mode === 'string') next.player.move_mode = p.move_mode;
    if (typeof p.radius === 'number') next.player.radius = p.radius;
    if (typeof p.max_step_height === 'number') next.player.max_step_height = p.max_step_height;
    if (typeof p.free_facing === 'boolean') next.player.free_facing = p.free_facing;
  }

  // target
  if (isPlainObject(rawObj.target)) {
    const t = rawObj.target;
    putExtra('target', t, new Set(['mode', 'position', 'elevation_relative']));
    if (typeof t.mode === 'string') next.target.mode = t.mode;
    if (Array.isArray(t.position)) next.target.position = readVec(t.position, 3);
    if (typeof t.elevation_relative === 'boolean') next.target.elevation_relative = t.elevation_relative;
  }

  // camera
  if (isPlainObject(rawObj.camera)) {
    const c = rawObj.camera;
    putExtra('camera', c, new Set(['position', 'elevation_relative', 'rotation', 'fov', 'clip_far', 'focal_scale', 'horizon_offset', 'horizon_scanline', 'delta']));
    if (Array.isArray(c.position)) next.camera.position = readVec(c.position, 3);
    if (typeof c.elevation_relative === 'boolean') next.camera.elevation_relative = c.elevation_relative;
    if (Array.isArray(c.rotation)) next.camera.rotation = readVec(c.rotation, 2);
    if (typeof c.fov === 'number') next.camera.fov = c.fov;
    if (typeof c.clip_far === 'number') next.camera.clip_far = c.clip_far;
    if (Array.isArray(c.focal_scale)) next.camera.focal_scale = readVec(c.focal_scale, 2);
    if (typeof c.horizon_offset === 'number') next.camera.horizon_offset = c.horizon_offset;
    if (typeof c.horizon_scanline === 'number') next.camera.horizon_scanline = c.horizon_scanline;
    if (isPlainObject(c.delta)) {
      putExtra('camera.delta', c.delta, new Set(['move', 'rotate']));
      if (Array.isArray(c.delta.move)) next.camera.delta.move = readVec(c.delta.move, 2);
      if (typeof c.delta.rotate === 'number') next.camera.delta.rotate = c.delta.rotate;
    }
  }

  // environment
  if (isPlainObject(rawObj.environment)) {
    const e = rawObj.environment;
    putExtra('environment', e, new Set(['sky', 'fog', 'side_shade']));
    if (e.sky === null) {
      next.environment.sky = null;
    } else if (isPlainObject(e.sky)) {
      const s = e.sky;
      putExtra('environment.sky', s, new Set(['enabled', 'mode', 'height', 'texture', 'color']));
      if (typeof s.enabled === 'boolean') next.environment.sky.enabled = s.enabled;
      if (typeof s.mode === 'string') next.environment.sky.mode = s.mode;
      if (typeof s.height === 'number') next.environment.sky.height = s.height;
      if (typeof s.texture === 'string') {
        next.environment.sky.texture = s.texture;
        next.environment.sky.clear_texture = s.texture === '';
      }
      if (Array.isArray(s.color) && s.color.length >= 3) {
        next.environment.sky.color = [s.color[0], s.color[1], s.color[2], s.color[3] ?? 255];
        next.environment.sky.has_color = true;
      }
    }
    if (isPlainObject(e.fog)) {
      const f = e.fog;
      putExtra('environment.fog', f, new Set(['enabled', 'color', 'range']));
      if (typeof f.enabled === 'boolean') next.environment.fog.enabled = f.enabled ? 'true' : 'false';
      if (Array.isArray(f.color) && f.color.length >= 3) {
        next.environment.fog.color = [f.color[0], f.color[1], f.color[2]];
        next.environment.fog.has_color = true;
      }
      if (Array.isArray(f.range)) next.environment.fog.range = readVec(f.range, 2);
    }
    if (typeof e.side_shade === 'number') {
      next.environment.side_shade = e.side_shade;
    }
  }

  // world
  if (isPlainObject(rawObj.world)) {
    const w = rawObj.world;
    putExtra('world', w, new Set(['wrapping', 'legacy_terrain_rules', 'default_upper_mode', 'boundary', 'tile_swaps', 'terrain_heights', 'heightmap', 'tiles', 'tile_collections', 'composites']));
    if (typeof w.wrapping === 'string') next.world.wrapping = w.wrapping;
    if (typeof w.legacy_terrain_rules === 'boolean') next.world.legacy_terrain_rules = w.legacy_terrain_rules;
    if (typeof w.default_upper_mode === 'string') next.world.default_upper_mode = w.default_upper_mode;

    if (w.boundary === null) {
      next.world.boundary = null;
    } else if (isPlainObject(w.boundary)) {
      const b = w.boundary;
      putExtra('world.boundary', b, new Set(['texture', 'transparent', 'tile', 'map_tile', 'height']));
      if (typeof b.texture === 'string') {
        next.world.boundary.source = 'texture';
        next.world.boundary.texture = b.texture;
        next.world.boundary.transparent = !!b.transparent;
      } else if (typeof b.tile === 'number' && b.tile >= 0) {
        next.world.boundary.source = 'tile';
        next.world.boundary.tile = b.tile;
      } else if (Array.isArray(b.map_tile)) {
        next.world.boundary.source = 'map_tile';
        next.world.boundary.map_tile = readVec(b.map_tile, 2);
      }
      if (b.height === null) next.world.boundary.height = null;
      else if (typeof b.height === 'number') next.world.boundary.height = b.height;
    }

    if (w.tile_swaps === null) {
      next.world.tile_swaps = null;
    } else if (isPlainObject(w.tile_swaps)) {
      next.world.tile_swaps = {};
      for (const [k, v] of Object.entries(w.tile_swaps)) {
        if (typeof v === 'number') next.world.tile_swaps[k] = parseInt(v, 10);
      }
    }

    if (w.terrain_heights === null) {
      next.world.terrain_heights = null;
    } else if (isPlainObject(w.terrain_heights)) {
      next.world.terrain_heights = {};
      for (const [k, v] of Object.entries(w.terrain_heights)) {
        if (typeof v === 'number' && parseInt(k, 10) > 0) {
          next.world.terrain_heights[k] = v;
        }
      }
    }

    if (w.heightmap === null) {
      next.world.heightmap = null;
    } else if (isPlainObject(w.heightmap)) {
      const hm = w.heightmap;
      putExtra('world.heightmap', hm, new Set(['clear', 'default', 'origin', 'grid', 'regions']));
      next.world.heightmap.clear = !!hm.clear;
      if (typeof hm.default === 'number') next.world.heightmap.default = hm.default;
      if (Array.isArray(hm.origin)) next.world.heightmap.origin = readVec(hm.origin, 2);
      if (Array.isArray(hm.grid)) next.world.heightmap.grid = clone(hm.grid);
      if (Array.isArray(hm.regions)) {
        next.world.heightmap.regions = hm.regions
          .filter(isPlainObject)
          .map(r => ({
            position: Array.isArray(r.position) ? [r.position[0] ?? 0, r.position[1] ?? 0] : [0, 0],
            size: Array.isArray(r.size) ? [r.size[0] ?? 1, r.size[1] ?? 1] : [1, 1],
            height: typeof r.height === 'number' ? r.height : '',
            side_tile: typeof r.side_tile === 'number' ? parseInt(r.side_tile, 10) : '',
            skip: !!r.skip,
          }));
      }
    }

    const parseCollections = val => {
      if (val === null) {
        next.world.tiles.collections = null;
        return;
      }
      if (!Array.isArray(val)) return;
      const parsed = val
        .filter(isPlainObject)
        .map(c => {
          const entry = makeEmptyUpperRule('auto');
          if (Array.isArray(c.cycle) && c.cycle.length) {
            entry.cycle = c.cycle.map(v => parseInt(v, 10)).filter(Number.isFinite);
            importUpperRuleFields(entry, c, false);
          } else if (Array.isArray(c.tiles) && c.tiles.length) {
            entry.tiles = c.tiles.map(v => parseInt(v, 10)).filter(v => Number.isFinite(v) && v > 0);
            importUpperRuleFields(entry, c, true);
          } else {
            return null;
          }
          return entry;
        })
        .filter(Boolean);
      if (!Array.isArray(next.world.tiles.collections)) {
        next.world.tiles.collections = [];
      }
      next.world.tiles.collections.push(...parsed);
    };

    if (w.tile_collections !== undefined) {
      parseCollections(w.tile_collections);
    }

    if (isPlainObject(w.tiles)) {
      putExtra('world.tiles', w.tiles, new Set(['lower', 'upper', 'collections']));
      if (w.tiles.lower === null) {
        next.world.tiles.lower = null;
      } else if (isPlainObject(w.tiles.lower)) {
        next.world.tiles.lower = {};
        for (const [k, v] of Object.entries(w.tiles.lower)) {
          if (parseInt(k, 10) >= 0 && isPlainObject(v)) {
            next.world.tiles.lower[k] = clone(v);
          }
        }
      }

      if (w.tiles.upper === null) {
        next.world.tiles.upper = null;
      } else if (isPlainObject(w.tiles.upper)) {
        next.world.tiles.upper = {};
        for (const [k, v] of Object.entries(w.tiles.upper)) {
          if (parseInt(k, 10) > 0 && isPlainObject(v)) {
            const u = makeEmptyUpperRule('auto');
            importUpperRuleFields(u, v, true);
            next.world.tiles.upper[k] = u;
          }
        }
      }

      if (w.tiles.collections !== undefined) {
        parseCollections(w.tiles.collections);
      }
    }

    if (w.composites === null) {
      next.world.composites = null;
    } else if (Array.isArray(w.composites)) {
      next.world.composites = w.composites
        .filter(isPlainObject)
        .map((c, i) => {
          const tiles = Array.isArray(c.tiles) ? clone(c.tiles) : [[0]];
          return {
            ...makeEmptyComposite(tiles, c._name || `Composite ${i + 1}`),
            height: typeof c.height === 'number' ? c.height : '',
            anchor: typeof c.anchor === 'string' ? c.anchor : 'bottom',
            elevation: typeof c.elevation === 'number' ? c.elevation : 0,
            elevation_relative: c.elevation_relative !== false,
            offset: Array.isArray(c.offset) ? readVec(c.offset, 2) : ['', ''],
            depth_bias: typeof c.depth_bias === 'number' ? c.depth_bias : 0,
            flip_x: !!c.flip_x,
            flip_y: !!c.flip_y,
            rotate: typeof c.rotate === 'number' ? parseInt(c.rotate, 10) : '',
            scale: Array.isArray(c.scale) ? readVec(c.scale, 2) : ['', ''],
            opacity: typeof c.opacity === 'number' ? parseInt(c.opacity, 10) : 255,
            angle_offset: typeof c.angle_offset === 'number' ? c.angle_offset : '',
            angle_source: typeof c.angle_source === 'string' ? c.angle_source : '',
            mirror_sides: c.mirror_sides !== false,
            angles: c.angles !== undefined && c.angles !== null ? clone(c.angles) : null,
          };
        });
    }
  }

  // sprites
  if (rawObj.sprites === null) {
    next.sprites = null;
  } else if (isPlainObject(rawObj.sprites)) {
    const sp = rawObj.sprites;
    putExtra('sprites', sp, new Set(['clear', 'pixel_match', 'event_height', 'scale', 'world_offset', 'entities']));
    next.sprites.clear = !!sp.clear;
    next.sprites.pixel_match = !!sp.pixel_match;
    if (typeof sp.event_height === 'number') next.sprites.event_height = sp.event_height;
    if (Array.isArray(sp.scale)) next.sprites.scale = readVec(sp.scale, 2);
    if (Array.isArray(sp.world_offset)) next.sprites.world_offset = readVec(sp.world_offset, 2);
    if (Array.isArray(sp.entities)) {
      next.sprites.entities = sp.entities
        .filter(isPlainObject)
        .map(e => ({
          ...makeEmptyEntity(),
          tag: typeof e.tag === 'string' ? e.tag : '',
          event_id: typeof e.event_id === 'number' ? parseInt(e.event_id, 10) : '',
          remove: !!e.remove,
          reset: !!e.reset,
          visible: e.visible !== false,
          texture: typeof e.texture === 'string' ? e.texture : '',
          transparent: !!e.transparent,
          opacity: typeof e.opacity === 'number' ? parseInt(e.opacity, 10) : 255,
          square: !!e.square,
          position: Array.isArray(e.position) ? readVec(e.position, 3) : ['', '', ''],
          elevation_relative: e.elevation_relative !== false,
          position_delta: Array.isArray(e.position_delta) ? readVec(e.position_delta, 3) : ['', '', ''],
          offset: Array.isArray(e.offset) ? readVec(e.offset, 2) : ['', ''],
          screen_offset: Array.isArray(e.screen_offset) ? readVec(e.screen_offset, 2) : ['', ''],
          height: typeof e.height === 'number' ? e.height : '',
          scale: Array.isArray(e.scale) ? readVec(e.scale, 2) : ['', ''],
          depth_bias: typeof e.depth_bias === 'number' ? e.depth_bias : '',
          sheet: isPlainObject(e.sheet) ? {
            frame_size: Array.isArray(e.sheet.frame_size) ? readVec(e.sheet.frame_size, 2) : ['', ''],
            angles: typeof e.sheet.angles === 'number' ? parseInt(e.sheet.angles, 10) : '',
            frames: typeof e.sheet.frames === 'number' ? parseInt(e.sheet.frames, 10) : '',
            anim_speed: typeof e.sheet.anim_speed === 'number' ? parseInt(e.sheet.anim_speed, 10) : '',
            follow_facing: e.sheet.follow_facing !== false,
            reverse_angles: !!e.sheet.reverse_angles,
            angle_offset: typeof e.sheet.angle_offset === 'number' ? e.sheet.angle_offset : '',
          } : makeEmptyEntity().sheet,
        }));
    }
  }

  for (const [k, v] of Object.entries(rawObj)) {
    if (!knownRoot.has(k)) next._extra[k] = clone(v);
  }

  data = next;
  selection = null;
  syncAllPanelInputs();
  renderInspector();
  commit();
  updateSelStatus();
  toast('JSON loaded');
}
