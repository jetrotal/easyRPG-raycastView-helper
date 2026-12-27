'use strict';

function syncAllPanelInputs() {
  syncWorldPanel();
  syncHeightmapPanel();
  syncScenePanel();
  syncJsonPanel();

  syncNullCheckboxes();
  updateSectionMetas();
  if (typeof renderCameraPreview === 'function') renderCameraPreview();
}

function initPanels() {
  initHeaderPanel();
  initRulesPanel();
  initWorldPanel();
  initHeightmapPanel();
  initScenePanel();
  initJsonPanel();
}
