/* Popup UI logic */
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const els = {
    start: $('#startBtn'),
    stop: $('#stopBtn'),
    exportBtn: $('#exportBtn'),
    phase: $('#phase'),
    collection: $('#collection'),
    page: $('#page'),
    uniqueGames: $('#uniqueGames'),
    message: $('#message')
  };

  function setStatus({ phase, collection, pageIndex, totalPages, uniqueGames, message }) {
    if (phase) els.phase.textContent = phase;
    if (collection !== undefined) els.collection.textContent = collection || '-';
    if (pageIndex !== undefined) {
      const y = totalPages || '?';
      els.page.textContent = `${pageIndex} / ${y}`;
    }
    if (uniqueGames !== undefined) els.uniqueGames.textContent = String(uniqueGames);
    if (message !== undefined) els.message.textContent = message || '';
  }

  async function initStatus() {
    try {
      chrome.runtime.sendMessage({ type: MSG.Commands.GET_STATUS }, (state) => {
        if (!state) return;
        setStatus({
          phase: state.phase,
          collection: state.currentCollection,
          pageIndex: state.pageIndex || 0,
          totalPages: state.totalPages || null,
          uniqueGames: state.uniqueGames || 0,
          message: ''
        });
      });
    } catch (_) {
      // ignore
    }
  }

  async function onStart() {
    try {
      // Read saved options; if none, defaults from STORAGE
      const opts = await STORAGE.getOptions();
      chrome.runtime.sendMessage({
        type: MSG.Commands.START_SCAN,
        collections: opts.collections,
        deepScan: opts.deepScan,
        throttleMs: opts.throttleMs,
        maxConcurrency: opts.maxConcurrency
      });
    } catch (e) {
      console.error(e);
    }
  }

  function onStop() {
    try {
      chrome.runtime.sendMessage({ type: MSG.Commands.STOP_SCAN });
    } catch (_) {}
  }

  function onExport() {
    try {
      chrome.runtime.sendMessage({ type: MSG.Commands.EXPORT_JSON });
    } catch (_) {}
  }

  function wireEvents() {
    els.start.addEventListener('click', onStart);
    els.stop.addEventListener('click', onStop);
    els.exportBtn.addEventListener('click', onExport);

    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || !msg.type) return;
      switch (msg.type) {
        case MSG.Events.PROGRESS_UPDATE:
          setStatus({
            phase: msg.phase,
            collection: msg.collection,
            pageIndex: msg.pageIndex || 0,
            totalPages: msg.totalPages || null,
            uniqueGames: msg.uniqueGames || 0,
            message: msg.message || ''
          });
          break;
        case MSG.Events.PAGE_PROCESSED:
          // keep last known page count; do not override message
          break;
        case MSG.Events.SCAN_COMPLETE:
          setStatus({
            phase: 'idle',
            message: 'Scan complete',
            uniqueGames: msg.uniqueGames
          });
          break;
        case MSG.Events.ERROR:
          setStatus({
            message: `Error: ${msg.message || msg.code || 'Unknown'}`
          });
          break;
      }
    });
  }

  function bootstrap() {
    wireEvents();
    initStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();