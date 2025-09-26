/* Options page logic */
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const els = {
    purchased: $('#c-purchased'),
    played: $('#c-played'),
    downloads: $('#c-downloads'),
    plus: $('#c-plus'),
    deepScan: $('#deepScan'),
    throttleMs: $('#throttleMs'),
    maxConcurrency: $('#maxConcurrency'),
    saveBtn: $('#saveBtn'),
    resetBtn: $('#resetBtn'),
    clearBtn: $('#clearBtn'),
    testBtn: $('#testBtn'),
    status: $('#status'),
    banner: $('#banner')
  };

  function setStatus(text, ok = true) {
    els.status.textContent = text || '';
    els.status.style.color = ok ? '#555' : '#b00020';
  }

  function showBanner(text, type = 'info') {
    if (!els.banner) return;
    els.banner.textContent = text || '';
    els.banner.className = `banner ${type}`;
    els.banner.hidden = !text;
  }

  function readCollectionsFromUI() {
    const cols = [];
    if (els.purchased.checked) cols.push('recently-purchased');
    if (els.played.checked) cols.push('recently-played');
    if (els.downloads.checked) cols.push('downloads');
    if (els.plus.checked) cols.push('ps-plus');
    // ensure at least one, fallback
    return cols.length ? cols : ['recently-purchased'];
  }

  function applyCollectionsToUI(cols) {
    const set = new Set(cols || []);
    els.purchased.checked = set.has('recently-purchased');
    els.played.checked = set.has('recently-played');
    els.downloads.checked = set.has('downloads');
    els.plus.checked = set.has('ps-plus');
  }

  async function load() {
    try {
      const opts = await STORAGE.getOptions();
      applyCollectionsToUI(opts.collections || ['recently-purchased']);
      els.deepScan.checked = !!opts.deepScan; // disabled in UI, but keep value
      els.throttleMs.value = String(opts.throttleMs ?? 400);
      els.maxConcurrency.value = String(opts.maxConcurrency ?? 2);
      setStatus('Options loaded');
    } catch (e) {
      console.error(e);
      setStatus('Failed to load options', false);
    }
  }

  function validateInputs() {
    let ok = true;
    const t = Number(els.throttleMs.value || 400);
    if (!Number.isFinite(t) || t < 0 || t > 10000) {
      ok = false;
      els.throttleMs.classList.add('is-invalid');
    } else {
      els.throttleMs.classList.remove('is-invalid');
    }
    const mc = Number(els.maxConcurrency.value || 2);
    if (!Number.isFinite(mc) || mc < 1 || mc > 10) {
      ok = false;
      els.maxConcurrency.classList.add('is-invalid');
    } else {
      els.maxConcurrency.classList.remove('is-invalid');
    }
    return ok;
  }

  async function save() {
    try {
      if (!validateInputs()) {
        showBanner('Please correct highlighted fields', 'error');
        setStatus('Validation errors', false);
        return;
      }
      const next = {
        collections: readCollectionsFromUI(),
        deepScan: !!els.deepScan.checked,
        throttleMs: Math.max(0, Number(els.throttleMs.value || 400)),
        maxConcurrency: Math.max(1, Number(els.maxConcurrency.value || 2))
      };
      await STORAGE.setOptions(next);
      showBanner('Saved', 'info');
      setStatus('Saved');
    } catch (e) {
      console.error(e);
      showBanner('Failed to save options', 'error');
      setStatus('Failed to save', false);
    }
  }

  async function resetDefaults() {
    try {
      const d = await STORAGE.resetOptionsToDefaults();
      applyCollectionsToUI(d.collections);
      els.deepScan.checked = d.deepScan;
      els.throttleMs.value = String(d.throttleMs);
      els.maxConcurrency.value = String(d.maxConcurrency);
      setStatus('Reset to defaults');
    } catch (e) {
      console.error(e);
      setStatus('Failed to reset', false);
    }
  }

  async function clearIndexedData() {
    try {
      chrome.runtime.sendMessage({ type: MSG.Commands.CLEAR_DATA });
      showBanner('Requested data clear', 'info');
      setStatus('Requested data clear');
    } catch (e) {
      console.error(e);
      showBanner('Failed to clear indexed data', 'error');
      setStatus('Failed to clear', false);
    }
  }

  async function testDownload() {
    try {
      await new Promise((resolve, reject) => {
        chrome.downloads.download(
          {
            url: 'data:text/plain;charset=utf-8,' + encodeURIComponent('PSN Library Assistant download test'),
            filename: 'psn_download_test.txt',
            saveAs: false
          },
          (id) => {
            const err = chrome.runtime.lastError;
            if (err) reject(err);
            else resolve(id);
          }
        );
      });
      showBanner('Download permission OK (check your downloads)', 'info');
      setStatus('Download test succeeded');
    } catch (e) {
      console.error(e);
      showBanner('Download test failed. Check Chrome download permissions.', 'error');
      setStatus('Download test failed', false);
    }
  }

  function wire() {
    els.saveBtn.addEventListener('click', save);
    els.resetBtn.addEventListener('click', resetDefaults);
    els.clearBtn.addEventListener('click', clearIndexedData);
    if (els.testBtn) els.testBtn.addEventListener('click', testDownload);

    // Live validation hints
    els.throttleMs.addEventListener('input', validateInputs);
    els.maxConcurrency.addEventListener('input', validateInputs);
  }

  function bootstrap() {
    wire();
    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();