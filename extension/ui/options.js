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
    status: $('#status')
  };

  function setStatus(text, ok = true) {
    els.status.textContent = text || '';
    els.status.style.color = ok ? '#555' : '#b00020';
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

  async function save() {
    try {
      const next = {
        collections: readCollectionsFromUI(),
        deepScan: !!els.deepScan.checked,
        throttleMs: Math.max(0, Number(els.throttleMs.value || 400)),
        maxConcurrency: Math.max(1, Number(els.maxConcurrency.value || 2))
      };
      await STORAGE.setOptions(next);
      setStatus('Saved');
    } catch (e) {
      console.error(e);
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
      // Ask background to clear and emit a status event
      chrome.runtime.sendMessage({ type: MSG.Commands.CLEAR_DATA });
      setStatus('Requested data clear');
    } catch (e) {
      console.error(e);
      setStatus('Failed to clear', false);
    }
  }

  function wire() {
    els.saveBtn.addEventListener('click', save);
    els.resetBtn.addEventListener('click', resetDefaults);
    els.clearBtn.addEventListener('click', clearIndexedData);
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