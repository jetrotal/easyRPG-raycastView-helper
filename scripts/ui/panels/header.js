'use strict';

function initHeaderPanel() {
  // Header file buttons
  document.getElementById('btnUploadTrigger').addEventListener('click', e => {
    if (e.target.id !== 'imgInput') document.getElementById('imgInput').click();
  });
  document.getElementById('btnLoadJsonTrigger').addEventListener('click', e => {
    if (e.target.id !== 'jsonInput') document.getElementById('jsonInput').click();
  });
  document.getElementById('imgInput').addEventListener('change', e => loadChipsetFile(e.target.files[0]));
  document.getElementById('jsonInput').addEventListener('change', e => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then(t => {
      try { importJsonObject(JSON.parse(t)); }
      catch (err) { toast('Invalid JSON: ' + err.message); }
    });
    e.target.value = '';
  });

  // Tabs
  document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  // Viewer toolbar
  document.querySelectorAll('#viewBtns button').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#viewBtns button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      viewMode = b.dataset.view;
      renderMain();
    });
  });
  document.getElementById('zoomSel').addEventListener('change', e => setZoom(Number(e.target.value)));
  document.getElementById('btnZoomOut').addEventListener('click', () => setZoom(zoom - 1));
  document.getElementById('btnZoomIn').addEventListener('click', () => setZoom(zoom + 1));
  ['chkGrid', 'chkIds', 'chkRegions', 'chkBadges'].forEach(id =>
    document.getElementById(id).addEventListener('change', renderMain)
  );
  document.getElementById('chkRemoveTrans').addEventListener('change', e => { removeTrans = e.target.checked; rebuildCleanCanvas(); });
  document.getElementById('numTol').addEventListener('input', e => { transTol = Math.max(0, Math.min(64, Number(e.target.value) || 0)); rebuildCleanCanvas(); });
  document.getElementById('btnEyedropper').addEventListener('click', () => setEyedropper(!eyedropperMode));
  document.getElementById('btnAutoKey').addEventListener('click', autoDetectKeyColor);
  document.getElementById('bgSel').addEventListener('change', e => { canvasStage.className = 'canvas-stage ' + e.target.value; });

  // Paste modal with inline syntax feedback
  const pasteModal = document.getElementById('pasteModal');
  const pasteInput = document.getElementById('pasteInput');
  const pasteErr = document.getElementById('pasteErr');
  document.getElementById('btnPasteJson').addEventListener('click', () => {
    pasteInput.value = '';
    pasteErr.classList.remove('show');
    pasteModal.classList.add('open');
    pasteInput.focus();
  });
  document.getElementById('btnCancelPaste').addEventListener('click', () => pasteModal.classList.remove('open'));
  pasteInput.addEventListener('input', () => {
    const v = pasteInput.value.trim();
    if (!v) { pasteErr.classList.remove('show'); return; }
    try {
      JSON.parse(v);
      pasteErr.classList.remove('show');
    } catch (err) {
      pasteErr.textContent = 'Syntax error: ' + err.message;
      pasteErr.classList.add('show');
    }
  });
  document.getElementById('btnConfirmPaste').addEventListener('click', () => {
    try {
      importJsonObject(JSON.parse(pasteInput.value));
      pasteModal.classList.remove('open');
    } catch (err) {
      pasteErr.textContent = err.message;
      pasteErr.classList.add('show');
    }
  });
  pasteModal.addEventListener('click', e => {
    if (e.target === pasteModal) pasteModal.classList.remove('open');
  });

  // Undo / Redo / Reset
  const doUndo = () => {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(data));
    data = JSON.parse(undoStack.pop());
    updateUndoBtns();
    syncAllPanelInputs();
    renderInspector();
    commit(true);
    saveLocal();
    updateSelStatus();
    toast('Undone');
  };
  const doRedo = () => {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(data));
    data = JSON.parse(redoStack.pop());
    updateUndoBtns();
    syncAllPanelInputs();
    renderInspector();
    commit(true);
    saveLocal();
    updateSelStatus();
    toast('Redone');
  };
  document.getElementById('btnUndo').addEventListener('click', doUndo);
  document.getElementById('btnRedo').addEventListener('click', doRedo);

  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && activeApplyFn) {
      const selPane = document.getElementById('tab-sel');
      if (selPane && selPane.classList.contains('active')) {
        e.preventDefault();
        activeApplyFn();
        return;
      }
    }
    if (e.key === 'Escape') {
      cancelAllPickModes();
      pasteModal.classList.remove('open');
      return;
    }
    if (e.target.matches('input, textarea, select')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      doUndo();
    } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
      e.preventDefault();
      doRedo();
    }
  });

  document.getElementById('btnClearAll').addEventListener('click', () => {
    if (!confirm('Reset all raycast rules and JSON data?')) return;
    pushUndo();
    nullBackups = {};
    data = makeEmptyData();
    selection = null;
    syncAllPanelInputs();
    renderInspector();
    commit();
    updateSelStatus();
    toast('Data reset');
  });
}
