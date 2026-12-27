'use strict';

async function inject(target, url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}`);
  target.insertAdjacentHTML('beforeend', await res.text());
}

const SPLIT_PANES = new Set(['rules', 'world', 'heightmap', 'scene']);

async function injectNode(target, node, baseDir) {
  if (typeof node === 'string') {
    await inject(target, `${baseDir}/${node}`);
    return;
  }
  const el = document.createElement(node.tag);
  for (const [k, v] of Object.entries(node.attrs || {})) {
    if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, String(v));
  }
  for (const child of (node.children || [])) {
    await injectNode(el, child, baseDir);
  }
  target.appendChild(el);
}

async function injectPane(target, pane) {
  if (!SPLIT_PANES.has(pane)) {
    await inject(target, `components/inspector/panes/${pane}.html`);
    return;
  }
  const baseDir = `components/inspector/panes/${pane}`;
  const res = await fetch(`${baseDir}/manifest.json`);
  if (!res.ok) throw new Error(`Failed to load ${baseDir}/manifest.json`);
  await injectNode(target, await res.json(), baseDir);
}

async function loadScript(src) {
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(s);
  });
}

(async () => {
  const root = document.getElementById('app-root');
  root.innerHTML = `
    <div class="app">
      <div id="slot-header"></div>
      <div class="main">
        <div class="left" id="slot-left"></div>
        <div class="right" id="slot-right">
          <div id="slot-tabs"></div>
          <div class="tab-body" id="slot-panes"></div>
        </div>
      </div>
    </div>
    <div id="slot-overlays"></div>
  `;

  await inject(document.getElementById('slot-header'), 'components/layout/header.html');

  const left = document.getElementById('slot-left');
  await inject(left, 'components/viewer/toolbar.html');
  await inject(left, 'components/viewer/canvas.html');
  await inject(left, 'components/viewer/statusbar.html');

  await inject(document.getElementById('slot-tabs'), 'components/inspector/tabs.html');
  const panes = document.getElementById('slot-panes');
  for (const pane of ['inspector', 'rules', 'world', 'heightmap', 'scene', 'json']) {
    await injectPane(panes, pane);
  }

  const overlays = document.getElementById('slot-overlays');
  await inject(overlays, 'components/overlays/paste_json_modal.html');
  await inject(overlays, 'components/overlays/toast.html');

  for (const script of [
    'scripts/core/mapping.js',
    'scripts/core/state.js',
    'scripts/core/schema.js',
    'scripts/ui/angles_editor.js',
    'scripts/ui/canvas_view.js',
    'scripts/ui/inspector.js',
    'scripts/ui/camera_preview.js',
    'scripts/ui/panels/common.js',
    'scripts/ui/panels/rules.js',
    'scripts/ui/panels/world.js',
    'scripts/ui/panels/heightmap.js',
    'scripts/ui/panels/scene.js',
    'scripts/ui/panels/json.js',
    'scripts/ui/panels/header.js',
    'scripts/ui/panels/index.js',
  ]) {
    await loadScript(script);
  }

  initStateRefs();
  initCanvasView();
  initCameraPreview();
  initPanels();

  loadLocal();
  updateTransSwatch();
  syncAllPanelInputs();
  renderRulesList();
  refreshJsonOutput();
  updateUndoBtns();
  renderInspector();
  updateSelStatus();
})();
