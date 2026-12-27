'use strict';

function syncJsonPanel() {
  document.getElementById('chkEmitEnabledFalse').checked = data.enabled === false;
}

function initJsonPanel() {
  // JSON tab options & export
  document.getElementById('chkIncludeNames').addEventListener('change', refreshJsonOutput);
  document.getElementById('chkEmitEnabledFalse').addEventListener('change', e => {
    pushUndo();
    data.enabled = !e.target.checked;
    commit();
  });

  document.getElementById('btnDownloadPng').addEventListener('click', () => {
    if (!hasImage) return;
    cleanCanvas.toBlob(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'chipset_clean.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  });

  document.getElementById('btnSaveJson').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(buildExportJson(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'raycast_config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Downloaded raycast_config.json');
  });

  document.getElementById('btnCopyPretty').addEventListener('click', () => {
    navigator.clipboard.writeText(JSON.stringify(buildExportJson(), null, 2)).then(() => toast('Copied formatted JSON'));
  });
  document.getElementById('btnCopyMin').addEventListener('click', () => {
    navigator.clipboard.writeText(JSON.stringify(buildExportJson())).then(() => toast('Copied 1-line JSON'));
  });
}
