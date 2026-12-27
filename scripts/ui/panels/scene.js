'use strict';

function updateTargetVisibility() {
  const mode = document.getElementById('tgtMode').value || 'player';
  const posLabel = document.getElementById('camPosLabel');
  const posX = document.getElementById('camPosX');
  const posY = document.getElementById('camPosY');
  const posZ = document.getElementById('camPosZ');
  const rotHint = document.getElementById('camRotHint');
  const tgtPosRow = document.getElementById('tgtPosRow');
  const tgtElevRelRow = document.getElementById('tgtElevRelRow');

  if (mode === 'point') {
    tgtPosRow.style.display = 'flex';
    tgtElevRelRow.style.display = 'inline-flex';
    posLabel.innerHTML = 'offset <span>[right, up, forward (−Z behind)]</span>';
    posX.placeholder = '0';
    posY.placeholder = '2';
    posZ.placeholder = '-3';
    rotHint.textContent = '[pitch −70..70°, orbit yaw°]';
  } else if (mode === 'none') {
    tgtPosRow.style.display = 'none';
    tgtElevRelRow.style.display = 'none';
    posLabel.innerHTML = 'position <span>[X east/west, Y elevation, Z north/south]</span>';
    posX.placeholder = '0';
    posY.placeholder = '0.5';
    posZ.placeholder = '0';
    rotHint.textContent = '[pitch −70..70°, world yaw°]';
  } else {
    tgtPosRow.style.display = 'none';
    tgtElevRelRow.style.display = 'none';
    posLabel.innerHTML = 'offset <span>[right, up, forward (−Z behind)]</span>';
    posX.placeholder = '0';
    posY.placeholder = '0.5';
    posZ.placeholder = '0';
    rotHint.textContent = '[pitch −70..70°, orbit yaw°]';
  }
}

function renderEntitiesList() {
  const list = document.getElementById('entitiesList');
  list.innerHTML = '';
  if (!isPlainObject(data.sprites) || !Array.isArray(data.sprites.entities) || !data.sprites.entities.length) {
    list.appendChild(h('div', { class: 'sub-empty' }, data.sprites === null ? 'Emits sprites: null' : 'No sprite entity overrides'));
    return;
  }
  const entities = data.sprites.entities;
  entities.forEach((ent, i) => {
    const ensureArr = (key, len) => {
      if (!Array.isArray(ent[key])) ent[key] = new Array(len).fill('');
      return ent[key];
    };
    const ensureSheet = () => {
      if (!isPlainObject(ent.sheet)) ent.sheet = makeEmptyEntity().sheet;
      return ent.sheet;
    };
    const ensureFrameSize = () => {
      const s = ensureSheet();
      if (!Array.isArray(s.frame_size)) s.frame_size = ['', ''];
      return s.frame_size;
    };

    const pos = ensureArr('position', 3);
    const posDelta = ensureArr('position_delta', 3);
    const off = ensureArr('offset', 2);
    const screenOff = ensureArr('screen_offset', 2);
    const sc = ensureArr('scale', 2);
    const sh = ensureSheet();
    const fs = ensureFrameSize();

    const title = ent.tag || (isSet(ent.event_id)
      ? (Number(ent.event_id) === -1 ? 'Unbound (-1)' : Number(ent.event_id) === 0 ? 'Hero (event 0)' : `Event #${ent.event_id}`)
      : `Entity #${i + 1}`);

    list.appendChild(h('div', { class: 'sub-card' },
      h('div', { class: 'sub-card-head' },
        h('span', {}, title + (ent.remove ? ' [remove]' : '')),
        h('button', {
          type: 'button', class: 'danger btn-sm',
          onclick: () => { pushUndo(); entities.splice(i, 1); renderEntitiesList(); commit(); },
        }, '×')
      ),
      h('div', { class: 'grid2' },
        h('div', { class: 'field' }, h('label', {}, 'tag'),
          h('input', { type: 'text', value: ent.tag || '', placeholder: 'optional tag', onchange: e => { pushUndo(); ent.tag = e.target.value; renderEntitiesList(); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'event_id (-1 = free, 0 = hero)'),
          h('input', { type: 'number', min: '-1', step: '1', value: ent.event_id ?? '', placeholder: 'none', onchange: e => { pushUndo(); ent.event_id = parseOptNum(e.target.value, true); renderEntitiesList(); commit(); } })
        )
      ),
      h('div', { class: 'row', style: 'gap:12px' },
        h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: !!ent.remove, onchange: e => { pushUndo(); ent.remove = e.target.checked; renderEntitiesList(); commit(); } }), 'remove'),
        !ent.remove && h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: !!ent.reset, onchange: e => { pushUndo(); ent.reset = e.target.checked; commit(); } }), 'reset'),
        !ent.remove && h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: ent.visible !== false, onchange: e => { pushUndo(); ent.visible = e.target.checked; commit(); } }), 'visible'),
        !ent.remove && h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: !!ent.transparent, onchange: e => { pushUndo(); ent.transparent = e.target.checked; commit(); } }), 'transparent'),
        !ent.remove && h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: !!ent.square, onchange: e => { pushUndo(); ent.square = e.target.checked; commit(); } }), 'square'),
        !ent.remove && h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: ent.elevation_relative !== false, onchange: e => { pushUndo(); ent.elevation_relative = e.target.checked; commit(); } }), 'elev_rel')
      ),
      !ent.remove && h('div', { class: 'field' }, h('label', {}, 'texture (Picture name or path)'),
        h('input', { type: 'text', value: ent.texture || '', placeholder: 'optional override', onchange: e => { pushUndo(); ent.texture = e.target.value; commit(); } })
      ),
      !ent.remove && h('div', { class: 'field' }, h('label', {}, 'position [X, Y elev, Z depth]'),
        h('div', { class: 'grid3' },
          h('input', { type: 'number', step: '0.1', value: pos[0] ?? '', placeholder: 'X', onchange: e => { pushUndo(); ensureArr('position', 3)[0] = parseOptNum(e.target.value); commit(); } }),
          h('input', { type: 'number', step: '0.1', value: pos[1] ?? '', placeholder: 'Y', onchange: e => { pushUndo(); ensureArr('position', 3)[1] = parseOptNum(e.target.value); commit(); } }),
          h('input', { type: 'number', step: '0.1', value: pos[2] ?? '', placeholder: 'Z', onchange: e => { pushUndo(); ensureArr('position', 3)[2] = parseOptNum(e.target.value); commit(); } })
        )
      ),
      !ent.remove && h('div', { class: 'field' }, h('label', {}, 'position_delta [dX, dY elev, dZ depth]'),
        h('div', { class: 'grid3' },
          h('input', { type: 'number', step: '0.1', value: posDelta[0] ?? '', placeholder: 'dX', onchange: e => { pushUndo(); ensureArr('position_delta', 3)[0] = parseOptNum(e.target.value); commit(); } }),
          h('input', { type: 'number', step: '0.1', value: posDelta[1] ?? '', placeholder: 'dY', onchange: e => { pushUndo(); ensureArr('position_delta', 3)[1] = parseOptNum(e.target.value); commit(); } }),
          h('input', { type: 'number', step: '0.1', value: posDelta[2] ?? '', placeholder: 'dZ', onchange: e => { pushUndo(); ensureArr('position_delta', 3)[2] = parseOptNum(e.target.value); commit(); } })
        )
      ),
      !ent.remove && h('div', { class: 'grid4' },
        h('div', { class: 'field' }, h('label', {}, 'off X'),
          h('input', { type: 'number', step: '0.1', value: off[0] ?? '', placeholder: '0', onchange: e => { pushUndo(); ensureArr('offset', 2)[0] = parseOptNum(e.target.value); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'off Y'),
          h('input', { type: 'number', step: '0.1', value: off[1] ?? '', placeholder: '0', onchange: e => { pushUndo(); ensureArr('offset', 2)[1] = parseOptNum(e.target.value); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'scr X'),
          h('input', { type: 'number', step: '1', value: screenOff[0] ?? '', placeholder: '0', onchange: e => { pushUndo(); ensureArr('screen_offset', 2)[0] = parseOptNum(e.target.value); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'scr Y'),
          h('input', { type: 'number', step: '1', value: screenOff[1] ?? '', placeholder: '0', onchange: e => { pushUndo(); ensureArr('screen_offset', 2)[1] = parseOptNum(e.target.value); commit(); } })
        )
      ),
      !ent.remove && h('div', { class: 'grid4' },
        h('div', { class: 'field' }, h('label', {}, 'height'),
          h('input', { type: 'number', step: '0.05', min: '0.05', value: ent.height ?? '', placeholder: 'auto', onchange: e => { pushUndo(); ent.height = parseOptNum(e.target.value); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'opacity'),
          h('input', { type: 'number', min: '0', max: '255', value: ent.opacity ?? 255, onchange: e => { pushUndo(); ent.opacity = parseOptNum(e.target.value, true); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'scale X'),
          h('input', { type: 'number', step: '0.05', min: '0.05', value: sc[0] ?? '', placeholder: '1', onchange: e => { pushUndo(); ensureArr('scale', 2)[0] = parseOptNum(e.target.value); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'scale Y'),
          h('input', { type: 'number', step: '0.05', min: '0.05', value: sc[1] ?? '', placeholder: '1', onchange: e => { pushUndo(); ensureArr('scale', 2)[1] = parseOptNum(e.target.value); commit(); } })
        )
      ),
      !ent.remove && h('div', { class: 'field' }, h('label', {}, 'depth_bias'),
        h('input', { type: 'number', step: '0.05', value: ent.depth_bias ?? '', placeholder: '0', onchange: e => { pushUndo(); ent.depth_bias = parseOptNum(e.target.value); commit(); } })
      ),
      !ent.remove && h('div', { class: 'grid4' },
        h('div', { class: 'field' }, h('label', {}, 'frame W'),
          h('input', { type: 'number', min: '0', step: '1', value: fs[0] ?? '', placeholder: 'auto', onchange: e => { pushUndo(); ensureFrameSize()[0] = parseOptNum(e.target.value, true); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'frame H'),
          h('input', { type: 'number', min: '0', step: '1', value: fs[1] ?? '', placeholder: 'auto', onchange: e => { pushUndo(); ensureFrameSize()[1] = parseOptNum(e.target.value, true); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'angles'),
          h('input', { type: 'number', min: '1', value: sh.angles ?? '', placeholder: '1', onchange: e => { pushUndo(); ensureSheet().angles = parseOptNum(e.target.value, true); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'frames'),
          h('input', { type: 'number', min: '1', value: sh.frames ?? '', placeholder: '1', onchange: e => { pushUndo(); ensureSheet().frames = parseOptNum(e.target.value, true); commit(); } })
        )
      ),
      !ent.remove && h('div', { class: 'grid2' },
        h('div', { class: 'field' }, h('label', {}, 'anim_speed'),
          h('input', { type: 'number', min: '0', value: sh.anim_speed ?? '', placeholder: '0', onchange: e => { pushUndo(); ensureSheet().anim_speed = parseOptNum(e.target.value, true); commit(); } })
        ),
        h('div', { class: 'field' }, h('label', {}, 'angle_offset°'),
          h('input', { type: 'number', step: '1', value: sh.angle_offset ?? '', placeholder: '0', onchange: e => { pushUndo(); ensureSheet().angle_offset = parseOptNum(e.target.value); commit(); } })
        )
      ),
      !ent.remove && h('div', { class: 'row', style: 'gap:12px' },
        h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: sh.follow_facing !== false, onchange: e => { pushUndo(); ensureSheet().follow_facing = e.target.checked; commit(); } }), 'follow_facing'),
        h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: !!sh.reverse_angles, onchange: e => { pushUndo(); ensureSheet().reverse_angles = e.target.checked; commit(); } }), 'reverse_angles')
      )
    ));
  });
}

function syncScenePanel() {
  // Root flags
  document.getElementById('chkReset').checked = data.reset === true;

  // Target
  const tgt = data.target;
  document.getElementById('tgtMode').value = tgt.mode || '';
  document.getElementById('tgtPosX').value = tgt.position[0] ?? '';
  document.getElementById('tgtPosY').value = tgt.position[1] ?? '';
  document.getElementById('tgtPosZ').value = tgt.position[2] ?? '';
  document.getElementById('tgtElevRel').checked = tgt.elevation_relative !== false;
  updateTargetVisibility();

  // Camera
  const c = data.camera;
  document.getElementById('camPosX').value = c.position[0] ?? '';
  document.getElementById('camPosY').value = c.position[1] ?? '';
  document.getElementById('camPosZ').value = c.position[2] ?? '';
  document.getElementById('camElevRel').value = typeof c.elevation_relative === 'boolean' ? String(c.elevation_relative) : '';
  document.getElementById('camRotPitch').value = c.rotation[0] ?? '';
  document.getElementById('camRotYaw').value = c.rotation[1] ?? '';
  document.getElementById('camFov').value = c.fov ?? '';
  document.getElementById('camClipFar').value = c.clip_far ?? '';
  document.getElementById('camFocalX').value = c.focal_scale[0] ?? '';
  document.getElementById('camFocalY').value = c.focal_scale[1] ?? '';
  document.getElementById('camHorizonOff').value = c.horizon_offset ?? '';
  document.getElementById('camHorizonScan').value = c.horizon_scanline ?? '';
  document.getElementById('camDeltaMoveDist').value = c.delta?.move?.[0] ?? '';
  document.getElementById('camDeltaMoveAngle').value = c.delta?.move?.[1] ?? '';
  document.getElementById('camDeltaRotate').value = c.delta?.rotate ?? '';

  // Player
  const pl = data.player;
  document.getElementById('plMoveMode').value = pl.move_mode || '';
  document.getElementById('plHeight').value = pl.height ?? '';
  document.getElementById('plRadius').value = pl.radius ?? '';
  document.getElementById('plStepH').value = pl.max_step_height ?? '';
  document.getElementById('plVisible').checked = !!pl.visible;
  document.getElementById('plFreeFacing').checked = !!pl.free_facing;

  // Environment
  const sky = isPlainObject(data.environment.sky) ? data.environment.sky : makeEmptySky();
  document.getElementById('skyEnabled').checked = sky.enabled !== false;
  document.getElementById('skyMode').value = sky.mode || '';
  document.getElementById('skyHeight').value = sky.height ?? '';
  document.getElementById('skyTexture').value = sky.texture || '';
  const skyCol = Array.isArray(sky.color) ? sky.color : [0, 0, 0, 0];
  document.getElementById('skyColorPicker').value = rgbToHex(skyCol[0] || 0, skyCol[1] || 0, skyCol[2] || 0);
  document.getElementById('skyColorA').value = skyCol[3] ?? 0;

  const fog = data.environment.fog;
  document.getElementById('fogEnabled').value = fog.enabled === true
    ? 'true'
    : fog.enabled === false ? 'false' : String(fog.enabled || '');
  document.getElementById('fogColorPicker').value = rgbToHex(fog.color[0] || 0, fog.color[1] || 0, fog.color[2] || 0);
  document.getElementById('fogStart').value = fog.range[0] ?? '';
  document.getElementById('fogEnd').value = fog.range[1] ?? '';
  document.getElementById('envSideShade').value = data.environment.side_shade ?? '';

  // Sprites
  const sp = isPlainObject(data.sprites) ? data.sprites : makeEmptySprites();
  document.getElementById('spEventHeight').value = sp.event_height ?? '';
  document.getElementById('spScaleX').value = sp.scale[0] ?? '';
  document.getElementById('spScaleY').value = sp.scale[1] ?? '';
  document.getElementById('spWorldOffX').value = sp.world_offset[0] ?? '';
  document.getElementById('spWorldOffY').value = sp.world_offset[1] ?? '';
  document.getElementById('spPixelMatch').checked = !!sp.pixel_match;
  document.getElementById('spClear').checked = !!sp.clear;
  renderEntitiesList();
}

function initScenePanel() {
  const bindVal = bindPanelVal;
  const bindNull = bindPanelNull;

  // Root flags
  bindVal('chkReset', el => { data.reset = el.checked; });

  // Target bindings
  bindVal('tgtMode', el => { data.target.mode = el.value; updateTargetVisibility(); });
  bindVal('tgtPosX', el => { data.target.position[0] = parseOptNum(el.value); });
  bindVal('tgtPosY', el => { data.target.position[1] = parseOptNum(el.value); });
  bindVal('tgtPosZ', el => { data.target.position[2] = parseOptNum(el.value); });
  bindVal('tgtElevRel', el => { data.target.elevation_relative = el.checked; });

  // Camera bindings
  bindVal('camPosX', el => { data.camera.position[0] = parseOptNum(el.value); });
  bindVal('camPosY', el => { data.camera.position[1] = parseOptNum(el.value); });
  bindVal('camPosZ', el => { data.camera.position[2] = parseOptNum(el.value); });
  bindVal('camElevRel', el => {
    data.camera.elevation_relative = el.value === 'true' ? true : el.value === 'false' ? false : null;
  });
  bindVal('camRotPitch', el => { data.camera.rotation[0] = parseOptNum(el.value); });
  bindVal('camRotYaw', el => { data.camera.rotation[1] = parseOptNum(el.value); });
  bindVal('camFov', el => { data.camera.fov = parseOptNum(el.value, true); });
  bindVal('camClipFar', el => { data.camera.clip_far = parseOptNum(el.value); });
  bindVal('camFocalX', el => { data.camera.focal_scale[0] = parseOptNum(el.value); });
  bindVal('camFocalY', el => { data.camera.focal_scale[1] = parseOptNum(el.value); });
  bindVal('camHorizonOff', el => { data.camera.horizon_offset = parseOptNum(el.value); });
  bindVal('camHorizonScan', el => { data.camera.horizon_scanline = parseOptNum(el.value, true); });
  bindVal('camDeltaMoveDist', el => { data.camera.delta.move[0] = parseOptNum(el.value); });
  bindVal('camDeltaMoveAngle', el => { data.camera.delta.move[1] = parseOptNum(el.value); });
  bindVal('camDeltaRotate', el => { data.camera.delta.rotate = parseOptNum(el.value); });

  // Player bindings
  bindVal('plMoveMode', el => { data.player.move_mode = el.value; });
  bindVal('plHeight', el => { data.player.height = parseOptNum(el.value); });
  bindVal('plRadius', el => { data.player.radius = parseOptNum(el.value); });
  bindVal('plStepH', el => { data.player.max_step_height = parseOptNum(el.value); });
  bindVal('plVisible', el => { data.player.visible = el.checked; });
  bindVal('plFreeFacing', el => { data.player.free_facing = el.checked; });

  // Environment bindings
  bindNull('skyNull', 'environment.sky', makeEmptySky, () => {
    const sky = isPlainObject(data.environment.sky) ? data.environment.sky : makeEmptySky();
    document.getElementById('skyEnabled').checked = sky.enabled !== false;
    document.getElementById('skyMode').value = sky.mode || '';
    document.getElementById('skyHeight').value = sky.height ?? '';
    document.getElementById('skyTexture').value = sky.texture || '';
    const skyCol = Array.isArray(sky.color) ? sky.color : [0, 0, 0, 0];
    document.getElementById('skyColorPicker').value = rgbToHex(skyCol[0] || 0, skyCol[1] || 0, skyCol[2] || 0);
    document.getElementById('skyColorA').value = skyCol[3] ?? 0;
  });
  bindVal('skyEnabled', el => { ensureSectionObject('environment.sky', makeEmptySky).enabled = el.checked; });
  bindVal('skyMode', el => { ensureSectionObject('environment.sky', makeEmptySky).mode = el.value; });
  bindVal('skyHeight', el => { ensureSectionObject('environment.sky', makeEmptySky).height = parseOptNum(el.value); });
  bindVal('skyTexture', el => {
    const sky = ensureSectionObject('environment.sky', makeEmptySky);
    sky.texture = el.value;
    if (el.value !== '') sky.clear_texture = false;
    syncNullCheckboxes();
  });
  bindVal('skyClearTexture', el => {
    const sky = ensureSectionObject('environment.sky', makeEmptySky);
    sky.clear_texture = el.checked;
    if (el.checked) {
      sky.texture = '';
      document.getElementById('skyTexture').value = '';
    }
    syncNullCheckboxes();
  });
  bindVal('skyColorPicker', el => {
    const sky = ensureSectionObject('environment.sky', makeEmptySky);
    const [r, g, b] = hexToRgb(el.value);
    sky.color = [r, g, b, Number(sky.color?.[3]) || 0];
    sky.has_color = true;
  });
  bindVal('skyColorA', el => {
    const sky = ensureSectionObject('environment.sky', makeEmptySky);
    if (!Array.isArray(sky.color)) sky.color = [0, 0, 0, 0];
    sky.color[3] = Math.max(0, Math.min(255, parseInt(el.value, 10) || 0));
    sky.has_color = el.value !== '';
  });
  bindVal('fogEnabled', el => { data.environment.fog.enabled = el.value; });
  bindVal('fogColorPicker', el => {
    data.environment.fog.color = hexToRgb(el.value);
    data.environment.fog.has_color = true;
  });
  bindVal('fogStart', el => { data.environment.fog.range[0] = parseOptNum(el.value); });
  bindVal('fogEnd', el => { data.environment.fog.range[1] = parseOptNum(el.value); });
  bindVal('envSideShade', el => { data.environment.side_shade = parseOptNum(el.value); });

  // Sprites bindings
  bindNull('spNull', 'sprites', makeEmptySprites, () => {
    const sp = isPlainObject(data.sprites) ? data.sprites : makeEmptySprites();
    document.getElementById('spEventHeight').value = sp.event_height ?? '';
    document.getElementById('spScaleX').value = sp.scale[0] ?? '';
    document.getElementById('spScaleY').value = sp.scale[1] ?? '';
    document.getElementById('spWorldOffX').value = sp.world_offset[0] ?? '';
    document.getElementById('spWorldOffY').value = sp.world_offset[1] ?? '';
    document.getElementById('spPixelMatch').checked = !!sp.pixel_match;
    document.getElementById('spClear').checked = !!sp.clear;
    renderEntitiesList();
  });
  bindVal('spEventHeight', el => { ensureSectionObject('sprites', makeEmptySprites).event_height = parseOptNum(el.value); });
  bindVal('spScaleX', el => { ensureSectionObject('sprites', makeEmptySprites).scale[0] = parseOptNum(el.value); });
  bindVal('spScaleY', el => { ensureSectionObject('sprites', makeEmptySprites).scale[1] = parseOptNum(el.value); });
  bindVal('spWorldOffX', el => { ensureSectionObject('sprites', makeEmptySprites).world_offset[0] = parseOptNum(el.value); });
  bindVal('spWorldOffY', el => { ensureSectionObject('sprites', makeEmptySprites).world_offset[1] = parseOptNum(el.value); });
  bindVal('spPixelMatch', el => { ensureSectionObject('sprites', makeEmptySprites).pixel_match = el.checked; });
  bindVal('spClear', el => { ensureSectionObject('sprites', makeEmptySprites).clear = el.checked; });
  document.getElementById('btnAddEntity').addEventListener('click', () => {
    pushUndo();
    const sp = ensureSectionObject('sprites', makeEmptySprites);
    sp.entities.push(makeEmptyEntity());
    syncNullCheckboxes();
    renderEntitiesList();
    commit();
  });
}
