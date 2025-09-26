/* Popup UI logic */
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const els = {
    start: $('#startBtn'),
    stop: $('#stopBtn'),
    exportBtn: $('#exportBtn'),
    banner: $('#banner'),
    phase: $('#phase'),
    collection: $('#collection'),
    page: $('#page'),
    indexed: $('#indexed'),
    uniqueGames: $('#uniqueGames'),
    message: $('#message'),
    bar: $('#bar'),
    progressLabel: $('#progressLabel'),
    heartbeat: $('#heartbeat'),
    elapsed: $('#elapsed'),
    eta: $('#eta'),
    log: $('#log'),
    clearLogBtn: $('#clearLogBtn')
  };

  let startedAt = null;
  let lastEventAt = null;
  const recent = [];

  function resetUI() {
    // Reset progress visuals without erasing important text like Scan complete
    if (els.bar) {
      els.bar.style.width = '0%';
      if (els.progressLabel) els.progressLabel.textContent = '0%';
    }
    if (els.page) els.page.textContent = '0 / ?';
    if (els.eta) els.eta.textContent = 'eta: —';
  }

  function showBanner(text, type = 'info') {
    if (!els.banner) return;
    els.banner.textContent = text || '';
    els.banner.className = `banner ${type}`;
    els.banner.hidden = !text;
  }

  function clearBanner() { showBanner('', 'info'); }

  function pushLog(line) {
    const now = new Date();
    const ts = now.toLocaleTimeString();
    const row = `[${ts}] ${line}`;
    recent.push(row);
    while (recent.length > 200) recent.shift();
    if (els.log) {
      els.log.textContent = recent.slice(-100).join('\n');
      els.log.scrollTop = els.log.scrollHeight;
    }
  }

  function setProgress(pageIndex, totalPages) {
    if (!els.bar) return;
    if (totalPages && pageIndex) {
      const pct = Math.max(0, Math.min(100, Math.round((pageIndex / totalPages) * 100)));
      els.bar.style.width = pct + '%';
      els.progressLabel.textContent = pct + '%';
    } else {
      // unknown pages: show indeterminate by animating width back/forth
      const t = Date.now() % 1500;
      const pct = 20 + Math.floor((t / 1500) * 60);
      els.bar.style.width = pct + '%';
      els.progressLabel.textContent = '…';
    }
  }

  function setButtons(phase) {
    const active = phase === 'scanning' || phase === 'exporting';
    if (els.start) els.start.disabled = active;
    if (els.stop) els.stop.disabled = !active;
    if (els.exportBtn) els.exportBtn.disabled = active; // prevent export mid-scan
  }

  function setStatus({ phase, collection, pageIndex, totalPages, gamesIndexed, uniqueGames, message }) {
    setButtons(phase);
    if (phase) els.phase.textContent = phase;
    if (collection !== undefined) els.collection.textContent = collection || '-';

    const isActive = phase === 'scanning' || phase === 'exporting';

    if (isActive && pageIndex !== undefined) {
      const y = totalPages || '?';
      els.page.textContent = `${pageIndex} / ${y}`;
      setProgress(pageIndex, totalPages);
      // Ensure timers are considered "live"
      if (!startedAt) startedAt = Date.now();
      lastEventAt = Date.now();
      if (els.heartbeat) els.heartbeat.style.opacity = '1';
    } else {
      // When not actively scanning/exporting, don't show stale progress
      resetUI();
      startedAt = null;
      // keep unique count visible; clear "indexed" incremental
      if (els.indexed) els.indexed.textContent = '0';
      if (els.heartbeat) els.heartbeat.style.opacity = '0.5';
    }

    if (gamesIndexed !== undefined && els.indexed) els.indexed.textContent = String(gamesIndexed);
    if (uniqueGames !== undefined) els.uniqueGames.textContent = String(uniqueGames);
    if (message !== undefined) els.message.textContent = message || '';
  }

  async function initStatus() {
    try {
      chrome.runtime.sendMessage({ type: MSG.Commands.GET_STATUS }, (state) => {
        if (!state) return;
        const isActive = state.phase === 'scanning' || state.phase === 'exporting';
        if (!isActive) {
          // Clear any stale progress from previous runs
          resetUI();
        }
        setStatus({
          phase: state.phase,
          collection: state.currentCollection,
          pageIndex: isActive ? (state.pageIndex || 0) : 0,
          totalPages: isActive ? (state.totalPages || null) : null,
          gamesIndexed: state.gamesIndexed || 0,
          uniqueGames: state.uniqueGames || 0,
          message: isActive ? '' : ''
        });
      });
    } catch (_) {}
  }

  async function onStart() {
    try {
      const opts = await STORAGE.getOptions();
      recent.length = 0;
      if (els.log) els.log.textContent = '';
      startedAt = Date.now();
      lastEventAt = Date.now();
      pushLog('Start scan');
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
      pushLog('Stop requested');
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
    if (els.clearLogBtn) els.clearLogBtn.addEventListener('click', () => { recent.length = 0; els.log.textContent = ''; });

    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || !msg.type) return;
      switch (msg.type) {
        case MSG.Events.PROGRESS_UPDATE: {
          setStatus({
            phase: msg.phase,
            collection: msg.collection,
            pageIndex: msg.pageIndex || 0,
            totalPages: msg.totalPages || null,
            gamesIndexed: msg.gamesIndexed || 0,
            uniqueGames: msg.uniqueGames || 0,
            message: msg.message || ''
          });
          const y = msg.totalPages || '?';
          pushLog(`Progress: ${msg.collection || '-'} page ${msg.pageIndex || 0}/${y} unique=${msg.uniqueGames || 0}`);
          break;
        }
        case MSG.Events.PAGE_PROCESSED: {
          pushLog(`Page processed: ${msg.collection} #${msg.pageIndex} items=${msg.count}`);
          break;
        }
        case MSG.Events.SCAN_COMPLETE: {
          setStatus({
            phase: 'idle',
            message: 'Scan complete',
            uniqueGames: msg.uniqueGames
          });
          pushLog(`Scan complete. Unique=${msg.uniqueGames}`);
          break;
        }
        case MSG.Events.ERROR: {
          setStatus({
            message: `Error: ${msg.message || msg.code || 'Unknown'}`
          });
          pushLog(`ERROR: ${msg.code || ''} ${msg.message || ''}`.trim());
          break;
        }
      }
    });
  }

  function bootstrap() {
    wireEvents();
    // Start with a clean, idle UI to avoid stale progress
    resetUI();
    initStatus();

    // UI heartbeat + elapsed/ETA
    setInterval(() => {
      const now = Date.now();
      // heartbeat color toggles via CSS animation; here update elapsed and ETA
      if (startedAt && els.elapsed) {
        const sec = Math.max(0, Math.floor((now - startedAt) / 1000));
        els.elapsed.textContent = `elapsed: ${sec}s`;
      }
      if (lastEventAt && els.heartbeat) {
        const since = Math.floor((now - lastEventAt) / 1000);
        els.heartbeat.title = `last event ${since}s ago`;
      }
      // ETA heuristic when total pages known
      const pageText = els.page.textContent || '';
      const m = pageText.match(/(\d+)\s*\/\s*(\d+)/);
      if (m && els.eta && startedAt) {
        const cur = parseInt(m[1], 10);
        const tot = parseInt(m[2], 10);
        if (cur > 0 && tot > 0) {
          const elapsed = (now - startedAt) / 1000;
          const perPage = elapsed / cur;
          const remaining = Math.max(0, Math.round(perPage * (tot - cur)));
          els.eta.textContent = `eta: ~${remaining}s`;
        } else {
          els.eta.textContent = 'eta: —';
        }
      }
    }, 800);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();