'use strict';

const HERO_TEMPLATE_URL = 'https://raw.githubusercontent.com/EasyRPG/RTP/master/CharSet/Template.png';
const CAM_PREV_W = 320;
const CAM_PREV_H = 240;
const CAM_DEG_TO_RAD = Math.PI / 180;
const CAM_TWO_PI = Math.PI * 2;

let camPreviewCanvas = null;
let camPreviewCtx = null;
let heroSheetCanvas = null;
let heroSheetStatus = 'loading'; // 'loading' | 'loaded' | 'error'
let camDragState = null;

function camClamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function camNormalizeAngle(rad) {
  let a = rad % CAM_TWO_PI;
  if (a < 0) a += CAM_TWO_PI;
  return a;
}

function camAngleToDirection(rad) {
  const norm = camNormalizeAngle(rad);
  const idx = Math.floor((norm + Math.PI * 0.25) / (Math.PI * 0.5)) % 4;
  return (idx + 1) % 4; // 0=Up, 1=Right, 2=Down, 3=Left
}

function camRound(v, digits = 2) {
  const p = Math.pow(10, digits);
  return Math.round(v * p) / p;
}

function camNumFromEl(id, fallback) {
  const el = document.getElementById(id);
  if (!el || el.value === '') return fallback;
  const n = parseFloat(el.value);
  return Number.isFinite(n) ? n : fallback;
}

function updateCamPreviewStatus() {
  const el = document.getElementById('camPreviewStatus');
  if (!el) return;
  const label = heroSheetStatus === 'loaded'
    ? 'Template.png #1'
    : heroSheetStatus === 'error'
      ? 'Fallback sprite (offline)'
      : 'Loading hero…';
  el.textContent = `${CAM_PREV_W}×${CAM_PREV_H} · ${label}`;
}

function loadHeroTemplate() {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const off = document.createElement('canvas');
    off.width = img.width;
    off.height = img.height;
    const octx = off.getContext('2d');
    octx.drawImage(img, 0, 0);
    try {
      const id = octx.getImageData(0, 0, off.width, off.height);
      const d = id.data;
      const kr = d[0], kg = d[1], kb = d[2], ka = d[3];
      if (ka > 0) {
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          if (Math.abs(d[i] - kr) <= 2 && Math.abs(d[i + 1] - kg) <= 2 && Math.abs(d[i + 2] - kb) <= 2) {
            d[i + 3] = 0;
          }
        }
        octx.putImageData(id, 0, 0);
      }
    } catch (_) {
      // Canvas tainted by CORS; fall through with raw image
    }
    heroSheetCanvas = off;
    heroSheetStatus = 'loaded';
    updateCamPreviewStatus();
    renderCameraPreview();
  };
  img.onerror = () => {
    heroSheetStatus = 'error';
    updateCamPreviewStatus();
    renderCameraPreview();
  };
  img.src = HERO_TEMPLATE_URL;
}

function readCamPreviewParams() {
  const tgtModeEl = document.getElementById('tgtMode');
  const targetMode = (tgtModeEl ? tgtModeEl.value : data.target.mode) || 'player';
  const tgtPosX = camNumFromEl('tgtPosX', 0);
  const tgtPosElev = camNumFromEl('tgtPosY', 0);
  const tgtPosZ = camNumFromEl('tgtPosZ', 0);
  const tgtElevRel = document.getElementById('tgtElevRel')?.checked !== false;

  const defCamX = 0;
  const defCamY = targetMode === 'point' ? 2.0 : 0.5;
  const defCamZ = targetMode === 'point' ? -3.0 : 0;
  const camPosX = camNumFromEl('camPosX', defCamX);
  const camPosY = camNumFromEl('camPosY', defCamY);
  const camPosZ = camNumFromEl('camPosZ', defCamZ);

  const elevRelRaw = document.getElementById('camElevRel')?.value || '';
  const elevRel = elevRelRaw === 'true' ? true : elevRelRaw === 'false' ? false : (targetMode !== 'none');

  const pitchDeg = camClamp(camNumFromEl('camRotPitch', 0), -70, 70);
  const yawDeg = camNumFromEl('camRotYaw', 0);
  const fovDeg = camClamp(Math.round(camNumFromEl('camFov', 60)), 15, 150);
  const clipFar = Math.max(4, camNumFromEl('camClipFar', 48));
  const focalX = Math.max(0.05, camNumFromEl('camFocalX', 1));
  const focalY = Math.max(0.05, camNumFromEl('camFocalY', 1));
  const horizonOff = camNumFromEl('camHorizonOff', 0);
  const horizonScan = Math.round(camNumFromEl('camHorizonScan', -1));

  const playerVisible = !!(document.getElementById('plVisible')?.checked);
  const heroHeight = Math.max(0.05, camNumFromEl('plHeight', 0.9));

  const skyNull = !!(document.getElementById('skyNull')?.checked);
  const skyEnabled = !skyNull && (document.getElementById('skyEnabled')?.checked !== false);
  const skyColorHex = document.getElementById('skyColorPicker')?.value || '#000000';
  const skyColorA = camClamp(Math.round(camNumFromEl('skyColorA', 0)), 0, 255);

  const fogEnabled = document.getElementById('fogEnabled')?.value === 'true';
  const fogColorHex = document.getElementById('fogColorPicker')?.value || '#000000';
  const fogStart = Math.max(0, camNumFromEl('fogStart', 12));
  const fogEnd = Math.max(fogStart + 0.01, camNumFromEl('fogEnd', 48));

  const spNull = !!(document.getElementById('spNull')?.checked);
  const scaleX = spNull ? 1 : Math.max(0.05, camNumFromEl('spScaleX', 1));
  const scaleY = spNull ? 1 : Math.max(0.05, camNumFromEl('spScaleY', 1));
  const pixelMatch = !spNull && !!(document.getElementById('spPixelMatch')?.checked);

  return {
    targetMode,
    tgtPosX,
    tgtPosElev,
    tgtPosZ,
    tgtElevRel,
    camPosX,
    camPosY,
    camPosZ,
    elevRel,
    pitchDeg,
    yawDeg,
    fovDeg,
    clipFar,
    focalX,
    focalY,
    horizonOff,
    horizonScan,
    playerVisible,
    heroHeight,
    skyEnabled,
    skyColorHex,
    skyColorA,
    fogEnabled,
    fogColorHex,
    fogStart,
    fogEnd,
    scaleX,
    scaleY,
    pixelMatch,
  };
}

function drawFallbackHero(ctx, x, y, w, h, row) {
  ctx.save();
  ctx.translate(x, y);
  const headY = h * 0.22;
  const headR = Math.min(w, h) * 0.24;
  ctx.fillStyle = '#d98a5f';
  ctx.fillRect(w * 0.26, h * 0.44, w * 0.48, h * 0.34);
  ctx.fillRect(w * 0.28, h * 0.78, w * 0.17, h * 0.2);
  ctx.fillRect(w * 0.55, h * 0.78, w * 0.17, h * 0.2);
  ctx.beginPath();
  ctx.arc(w * 0.5, headY, headR, 0, CAM_TWO_PI);
  ctx.fillStyle = '#f2b891';
  ctx.fill();
  ctx.strokeStyle = '#1b1410';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#2458d4';
  if (row === 2) {
    ctx.fillRect(w * 0.36, headY - 1, Math.max(1.5, w * 0.08), Math.max(2, h * 0.08));
    ctx.fillRect(w * 0.56, headY - 1, Math.max(1.5, w * 0.08), Math.max(2, h * 0.08));
  } else if (row === 1) {
    ctx.fillRect(w * 0.6, headY - 1, Math.max(1.5, w * 0.08), Math.max(2, h * 0.08));
  } else if (row === 3) {
    ctx.fillRect(w * 0.32, headY - 1, Math.max(1.5, w * 0.08), Math.max(2, h * 0.08));
  }
  ctx.restore();
}

function renderCameraPreview() {
  if (!camPreviewCanvas || !camPreviewCtx) return;
  const ctx = camPreviewCtx;
  const W = CAM_PREV_W;
  const H = CAM_PREV_H;
  const p = readCamPreviewParams();

  const isPlayerMode = p.targetMode === 'player';
  const isPointMode = p.targetMode === 'point';
  const isFreeMode = p.targetMode === 'none';

  const isPlayer3pActive = isPlayerMode && (Math.hypot(p.camPosX, p.camPosZ) > 0.05);
  const btn3p = document.getElementById('btnCamPreview3p');
  if (btn3p) btn3p.classList.toggle('active', isPlayer3pActive);

  const fovRad = p.fovDeg * CAM_DEG_TO_RAD;
  const basePlane = Math.tan(fovRad * 0.5);
  const planeLen = basePlane / p.focalX;
  const focal = ((W * 0.5) / basePlane) * p.focalY;
  const pitchRad = p.pitchDeg * CAM_DEG_TO_RAD;
  const horizonY = H * 0.5 + Math.tan(pitchRad) * focal + p.horizonOff;
  const floorClipTop = p.horizonScan >= 0 ? camClamp(p.horizonScan, 0, H) : 0;

  const heroX = 0.5;
  const heroY = 0.5;
  const heroFacing = 0; // North (Up, -Y)

  const headingRad = isPlayerMode ? (-Math.PI * 0.5) : 0;
  const camAngle = camNormalizeAngle(headingRad + p.yawDeg * CAM_DEG_TO_RAD);
  const dirX = Math.cos(camAngle);
  const dirY = Math.sin(camAngle);
  const rightX = -dirY;
  const rightY = dirX;
  const planeX = rightX * planeLen;
  const planeY = rightY * planeLen;

  const isFirstPersonGhost = isPlayerMode && Math.hypot(p.camPosX, p.camPosZ) <= 0.05;
  let camX = 0;
  let camY = 0;
  let camZ = p.camPosY;
  let focusX = heroX;
  let focusY = heroY;

  if (isPlayerMode) {
    const effForward = isFirstPersonGhost ? -1.75 : p.camPosZ;
    camX = heroX + dirX * effForward + rightX * p.camPosX;
    camY = heroY + dirY * effForward + rightY * p.camPosX;
    camZ = p.camPosY;
    focusX = heroX;
    focusY = heroY;
  } else if (isPointMode) {
    camX = p.tgtPosX + dirX * p.camPosZ + rightX * p.camPosX;
    camY = p.tgtPosZ + dirY * p.camPosZ + rightY * p.camPosX;
    camZ = (p.elevRel ? p.tgtPosElev : 0) + p.camPosY;
    focusX = p.tgtPosX;
    focusY = p.tgtPosZ;
  } else {
    camX = p.camPosX;
    camY = p.camPosZ;
    camZ = p.camPosY;
    focusX = camX;
    focusY = camY;
  }

  const denom = planeX * dirY - dirX * planeY;
  const invDet = Math.abs(denom) >= 1e-6 ? (1.0 / denom) : 1.0;
  const [fogR, fogG, fogB] = hexToRgb(p.fogColorHex);

  const projectPoint = (wx, wy, wz) => {
    const sx = wx - camX;
    const sy = wy - camY;
    const depth = invDet * (-planeY * sx + planeX * sy);
    const tx = invDet * (dirY * sx - dirX * sy);
    return { sx, sy, depth, tx, wz };
  };

  const toScreen = pt => ({
    x: (W * 0.5) * (1.0 + pt.tx / pt.depth),
    y: horizonY + ((camZ - (pt.wz || 0)) * focal) / pt.depth,
  });

  const drawSegment3D = (x1, y1, z1, x2, y2, z2, stroke, width = 1, dash = null) => {
    const a = projectPoint(x1, y1, z1);
    const b = projectPoint(x2, y2, z2);
    const near = 0.08;
    if (a.depth < near && b.depth < near) return;
    if (a.depth < near) {
      const t = (near - a.depth) / (b.depth - a.depth);
      a.tx = a.tx + (b.tx - a.tx) * t;
      a.wz = a.wz + (b.wz - a.wz) * t;
      a.depth = near;
    } else if (b.depth < near) {
      const t = (near - b.depth) / (a.depth - b.depth);
      b.tx = b.tx + (a.tx - b.tx) * t;
      b.wz = b.wz + (a.wz - b.wz) * t;
      b.depth = near;
    }
    const sa = toScreen(a);
    const sb = toScreen(b);
    ctx.beginPath();
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.moveTo(sa.x, sa.y);
    ctx.lineTo(sb.x, sb.y);
    ctx.stroke();
    if (dash) ctx.setLineDash([]);
  };

  // Clear and draw sky
  ctx.clearRect(0, 0, W, H);
  if (p.skyEnabled) {
    if (p.skyColorA > 0) {
      const [sr, sg, sb] = hexToRgb(p.skyColorHex);
      ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, ${p.skyColorA / 255})`;
      ctx.fillRect(0, 0, W, H);
    } else {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(10, Math.min(H, horizonY)));
      skyGrad.addColorStop(0, '#16243d');
      skyGrad.addColorStop(1, '#314c75');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    ctx.fillStyle = '#0a0c12';
    ctx.fillRect(0, 0, W, H);
  }

  // Draw floor band below horizon (matching RaycastView::RenderScene horizon_floor_y rounding)
  const horizonFloorY = camClamp(Math.floor(horizonY + 0.5), 0, H);
  const floorTopY = Math.max(horizonFloorY, floorClipTop);
  if (floorTopY < H) {
    const flGrad = ctx.createLinearGradient(0, floorTopY, 0, H);
    flGrad.addColorStop(0, p.fogEnabled ? `rgb(${fogR}, ${fogG}, ${fogB})` : '#1e2833');
    flGrad.addColorStop(1, '#263440');
    ctx.fillStyle = flGrad;
    ctx.fillRect(0, floorTopY, W, H - floorTopY);
  }

  // Clip floor geometry below horizon_scanline
  ctx.save();
  if (floorClipTop > 0) {
    ctx.beginPath();
    ctx.rect(0, floorClipTop, W, H - floorClipTop);
    ctx.clip();
  }

  const gridRadius = 6;
  const cxTile = Math.floor(focusX);
  const cyTile = Math.floor(focusY);
  const clipDist = p.fogEnabled ? Math.min(p.clipFar, p.fogEnd) : p.clipFar;

  const drawTileQuad = (tx, ty, fillStyle, strokeStyle) => {
    const corners = [
      projectPoint(tx, ty, 0),
      projectPoint(tx + 1, ty, 0),
      projectPoint(tx + 1, ty + 1, 0),
      projectPoint(tx, ty + 1, 0),
    ];
    if (corners.some(c => c.depth <= 0.08)) return;
    if (corners.every(c => c.depth > clipDist)) return;
    ctx.beginPath();
    corners.forEach((c, i) => {
      const sc = toScreen(c);
      if (i === 0) ctx.moveTo(sc.x, sc.y);
      else ctx.lineTo(sc.x, sc.y);
    });
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  for (let ty = cyTile - gridRadius; ty <= cyTile + gridRadius; ty++) {
    for (let tx = cxTile - gridRadius; tx <= cxTile + gridRadius; tx++) {
      const distTile = Math.hypot(tx + 0.5 - camX, ty + 0.5 - camY);
      if (distTile > clipDist + 1.5) continue;
      const isHeroTile = (tx === 0 && ty === 0);
      const checker = (tx + ty) & 1;
      let fill = checker ? 'rgba(255,255,255,0.045)' : 'rgba(10,16,24,0.16)';
      let stroke = null;
      if (isHeroTile) {
        fill = 'rgba(76,154,255,0.22)';
        stroke = 'rgba(76,154,255,0.75)';
      }
      drawTileQuad(tx, ty, fill, stroke);
    }
  }

  const gx0 = cxTile - gridRadius;
  const gx1 = cxTile + gridRadius + 1;
  const gy0 = cyTile - gridRadius;
  const gy1 = cyTile + gridRadius + 1;
  for (let gx = gx0; gx <= gx1; gx++) {
    drawSegment3D(gx, gy0, 0, gx, gy1, 0, gx === 0 || gx === 1 ? 'rgba(120,175,255,0.34)' : 'rgba(255,255,255,0.16)');
  }
  for (let gy = gy0; gy <= gy1; gy++) {
    drawSegment3D(gx0, gy, 0, gx1, gy, 0, gy === 0 || gy === 1 ? 'rgba(120,175,255,0.34)' : 'rgba(255,255,255,0.16)');
  }

  // Cardinal axis hint from hero center (North = blue, East = amber)
  drawSegment3D(heroX, heroY, 0.01, heroX, heroY - 1.0, 0.01, 'rgba(96,165,250,0.85)', 1.5);
  drawSegment3D(heroX, heroY, 0.01, heroX + 1.0, heroY, 0.01, 'rgba(245,166,35,0.85)', 1.5);

  // Target point marker when in point mode
  if (isPointMode) {
    drawSegment3D(p.tgtPosX, p.tgtPosZ, 0, p.tgtPosX, p.tgtPosZ, p.tgtPosElev, 'rgba(245,166,35,0.65)', 1, [3, 3]);
    const tp = projectPoint(p.tgtPosX, p.tgtPosZ, p.tgtPosElev);
    if (tp.depth > 0.08 && tp.depth < clipDist) {
      const sc = toScreen(tp);
      ctx.save();
      ctx.strokeStyle = '#f5a623';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sc.x, sc.y - 6);
      ctx.lineTo(sc.x + 6, sc.y);
      ctx.lineTo(sc.x, sc.y + 6);
      ctx.lineTo(sc.x - 6, sc.y);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Cardinal compass labels
  const compassPts = [
    { label: 'N', x: heroX, y: heroY - 2.5, color: '#8bc2ff' },
    { label: 'S', x: heroX, y: heroY + 2.5, color: '#94a3b8' },
    { label: 'E', x: heroX + 2.5, y: heroY, color: '#f8c46a' },
    { label: 'W', x: heroX - 2.5, y: heroY, color: '#94a3b8' },
  ];
  ctx.font = 'bold 10px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  compassPts.forEach(cp => {
    const pr = projectPoint(cp.x, cp.y, 0.02);
    if (pr.depth <= 0.15 || pr.depth > clipDist) return;
    const sc = toScreen(pr);
    if (sc.x < -10 || sc.x > W + 10 || sc.y < -10 || sc.y > H + 10) return;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(sc.x - 6, sc.y - 6, 12, 12);
    ctx.fillStyle = cp.color;
    ctx.fillText(cp.label, sc.x, sc.y + 0.5);
  });

  // Hero billboard (visible when player.visible is true, or as ghost in 1st-person player mode)
  const shouldDrawHero = p.playerVisible || isFirstPersonGhost;
  if (shouldDrawHero) {
    const hProj = projectPoint(heroX, heroY, 0);
    if (hProj.depth > 0.1 && hProj.depth < clipDist) {
      const spriteScreenX = (W * 0.5) * (1.0 + hProj.tx / hProj.depth);
      const baseY = horizonY + (camZ * focal) / hProj.depth;
      const srcW = 24;
      const srcH = 32;
      const wallH = focal / hProj.depth;
      const hScale = p.pixelMatch ? (srcH / 16.0) : (p.heroHeight * (srcH / 32.0));
      const spriteHf = wallH * hScale * p.scaleY;
      const spriteWf = spriteHf * (srcW / srcH) * p.scaleX;
      const drawX = spriteScreenX - spriteWf * 0.5;
      const drawY = baseY - spriteHf;

      const camDir = camAngleToDirection(camAngle);
      const row = (heroFacing - camDir + 4) % 4;

      const ghost = !p.playerVisible;
      ctx.save();
      ctx.globalAlpha = ghost ? 0.18 : 0.35;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(spriteScreenX, baseY, Math.max(3, spriteWf * 0.36), Math.max(1.5, spriteWf * 0.12), 0, 0, CAM_TWO_PI);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = ghost ? 0.38 : 1.0;
      ctx.imageSmoothingEnabled = false;
      if (heroSheetCanvas) {
        const cellW = Math.round(heroSheetCanvas.width / 12);
        const cellH = Math.round(heroSheetCanvas.height / 8);
        const sx = cellW * 1;
        const sy = cellH * row;
        ctx.drawImage(heroSheetCanvas, sx, sy, cellW, cellH, drawX, drawY, spriteWf, spriteHf);
      } else {
        drawFallbackHero(ctx, drawX, drawY, spriteWf, spriteHf, row);
      }
      ctx.restore();

      if (ghost) {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(147,197,255,0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(drawX, drawY, spriteWf, spriteHf);
        ctx.restore();
      }
    }
  }

  ctx.restore();

  // Horizon guide line
  if (horizonY >= 0 && horizonY <= H) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 0.5);
    ctx.lineTo(W, horizonY + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // Horizon scanline clip indicator
  if (p.horizonScan >= 0 && p.horizonScan <= H) {
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(245,166,35,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, p.horizonScan + 0.5);
    ctx.lineTo(W, p.horizonScan + 0.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(245,166,35,0.9)';
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`scan:${p.horizonScan}`, 5, Math.max(10, p.horizonScan - 4));
    ctx.restore();
  }

  // Mode badge
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.font = '10px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let badge = 'Target: Player';
  if (isFirstPersonGhost) badge = '1st-Person (ghost hero)';
  else if (isPointMode) badge = 'Target: Point';
  else if (isFreeMode) badge = 'Target: None (Free)';
  ctx.fillRect(6, 6, ctx.measureText(badge).width + 12, 16);
  ctx.fillStyle = isFirstPersonGhost ? '#cbd5e1' : isPointMode ? '#f8c46a' : '#8bc2ff';
  ctx.fillText(badge, 12, 14.5);

  const readout = document.getElementById('camPreviewReadout');
  if (readout) {
    const yawLabel = isFreeMode ? 'Yaw' : 'Orbit';
    const fwdPart = isFreeMode ? `PosZ ${camRound(p.camPosZ, 2)}` : `Fwd ${camRound(p.camPosZ, 2)}`;
    readout.textContent = `FOV ${p.fovDeg}° · Pitch ${camRound(p.pitchDeg, 0)}° · ${yawLabel} ${camRound(p.yawDeg, 0)}° · Y ${camRound(p.camPosY, 2)} · ${fwdPart}`;
  }
}

function initCameraPreview() {
  camPreviewCanvas = document.getElementById('camPreviewCanvas');
  if (!camPreviewCanvas) return;
  camPreviewCtx = camPreviewCanvas.getContext('2d');

  updateCamPreviewStatus();
  loadHeroTemplate();

  const btn3p = document.getElementById('btnCamPreview3p');
  if (btn3p) {
    btn3p.addEventListener('click', () => {
      pushUndo();
      const curMode = data.target.mode || 'player';
      if (curMode !== 'player') {
        data.target.mode = '';
      }
      const curFwd = parseFloat(data.camera.position[2]);
      const isCurrently3p = Number.isFinite(curFwd) && Math.abs(curFwd) > 0.05;
      if (isCurrently3p) {
        data.camera.position[2] = '';
        data.player.visible = false;
      } else {
        data.camera.position[2] = -1.75;
        data.player.visible = true;
      }
      syncAllPanelInputs();
      commit();
    });
  }

  const resetCameraView = () => {
    pushUndo();
    data.camera.fov = '';
    data.camera.rotation = ['', ''];
    data.camera.horizon_offset = '';
    data.camera.horizon_scanline = '';
    data.camera.focal_scale = ['', ''];
    syncAllPanelInputs();
    commit();
    toast('Camera view reset');
  };

  const btnReset = document.getElementById('btnCamPreviewReset');
  if (btnReset) btnReset.addEventListener('click', resetCameraView);
  camPreviewCanvas.addEventListener('dblclick', resetCameraView);

  const liveIds = [
    'tgtMode', 'tgtPosX', 'tgtPosY', 'tgtPosZ', 'tgtElevRel',
    'camPosX', 'camPosY', 'camPosZ', 'camElevRel',
    'camRotPitch', 'camRotYaw', 'camFov', 'camClipFar',
    'camFocalX', 'camFocalY', 'camHorizonOff', 'camHorizonScan',
    'plVisible', 'plHeight',
    'skyNull', 'skyEnabled', 'skyClearTexture', 'skyColorPicker', 'skyColorA',
    'fogEnabled', 'fogColorPicker', 'fogStart', 'fogEnd',
    'spNull', 'spScaleX', 'spScaleY', 'spPixelMatch',
  ];
  liveIds.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', renderCameraPreview);
    el.addEventListener('change', renderCameraPreview);
  });

  camPreviewCanvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    camPreviewCanvas.setPointerCapture(e.pointerId);
    camPreviewCanvas.classList.add('dragging');
    const p = readCamPreviewParams();
    camDragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPitch: p.pitchDeg,
      startYaw: p.yawDeg,
      startHorizon: p.horizonOff,
      startCamY: p.camPosY,
      shift: e.shiftKey,
      alt: e.altKey,
      undoPushed: false,
      dirty: false,
    };
  });

  camPreviewCanvas.addEventListener('pointermove', e => {
    if (!camDragState || e.pointerId !== camDragState.pointerId) return;
    const dx = e.clientX - camDragState.startX;
    const dy = e.clientY - camDragState.startY;
    if (!camDragState.undoPushed && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
      pushUndo();
      camDragState.undoPushed = true;
    }
    if (!camDragState.undoPushed) return;
    camDragState.dirty = true;

    if (e.shiftKey || camDragState.shift) {
      const nextH = camRound(camDragState.startHorizon + dy * 0.75, 0);
      data.camera.horizon_offset = nextH === 0 ? '' : nextH;
      document.getElementById('camHorizonOff').value = nextH === 0 ? '' : String(nextH);
    } else if (e.altKey || camDragState.alt) {
      const nextY = camRound(Math.max(-20, camDragState.startCamY - dy * 0.015), 2);
      data.camera.position[1] = nextY;
      document.getElementById('camPosY').value = String(nextY);
    } else {
      const nextPitch = camRound(camClamp(camDragState.startPitch + dy * 0.45, -70, 70), 0);
      let nextYaw = camRound((camDragState.startYaw - dx * 0.65) % 360, 0);
      if (nextYaw > 180) nextYaw -= 360;
      if (nextYaw < -180) nextYaw += 360;
      data.camera.rotation[0] = nextPitch === 0 ? '' : nextPitch;
      data.camera.rotation[1] = nextYaw === 0 ? '' : nextYaw;
      document.getElementById('camRotPitch').value = nextPitch === 0 ? '' : String(nextPitch);
      document.getElementById('camRotYaw').value = nextYaw === 0 ? '' : String(nextYaw);
    }

    renderCameraPreview();
  });

  const endDrag = e => {
    if (!camDragState || e.pointerId !== camDragState.pointerId) return;
    camPreviewCanvas.classList.remove('dragging');
    const wasDirty = camDragState.dirty;
    camDragState = null;
    if (wasDirty) {
      saveLocal();
      refreshJsonOutput();
    }
  };
  camPreviewCanvas.addEventListener('pointerup', endDrag);
  camPreviewCanvas.addEventListener('pointercancel', endDrag);

  camPreviewCanvas.addEventListener('wheel', e => {
    e.preventDefault();
    const p = readCamPreviewParams();
    const step = e.deltaY > 0 ? 1 : -1;
    pushUndo();
    if (e.shiftKey || p.targetMode === 'none') {
      const nextFov = camClamp(p.fovDeg + step * 3, 15, 150);
      data.camera.fov = nextFov === 60 ? '' : nextFov;
      document.getElementById('camFov').value = nextFov === 60 ? '' : String(nextFov);
    } else {
      // Scrolling down pulls camera backward (more negative forward offset)
      const nextFwd = camRound(p.camPosZ - step * 0.15, 2);
      data.camera.position[2] = nextFwd === 0 ? '' : nextFwd;
      document.getElementById('camPosZ').value = nextFwd === 0 ? '' : String(nextFwd);
    }
    saveLocal();
    refreshJsonOutput();
    renderCameraPreview();
  }, { passive: false });
}
