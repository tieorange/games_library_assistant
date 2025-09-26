/**
 * Background orchestrator service worker (MV3).
 * Note: This file expects classic scripts in common/ to be available. In MV3 non-module workers,
 * we can import them via importScripts. Ensure manifest background does NOT use "type":"module".
 *
 * Responsibilities:
 * - Handle UI commands (startScan, stopScan, exportJson, getStatus, clearData)
 * - Drive a single scanning tab through library collections pages
 * - Receive pageResults from content script and persist with deduplication
 * - Emit progressUpdate, pageProcessed, scanComplete, error events
 */

/* eslint-disable no-undef */

// Load shared helpers (requires non-module service worker)
try {
  importScripts('common/messages.js', 'common/storage.js', 'common/schema.js');
} catch (e) {
  // If this fails due to module worker, we will still attempt to run with minimal stubs, but recommend updating manifest.
  console.warn('importScripts failed:', e);
}

// Guards
let activeScan = null; // {tabId, abort:boolean, collections:string[], current:{collection,pageIndex,totalPages}, seenIds:Set, lastPageNewCount:number}

// Per-page waiters to ensure we wait for content-script results before advancing pages
const PAGE_WAITERS = new Map(); // key -> { resolve, reject, timer }

function pageKey(collection, pageIndex) {
  return `${collection}:${pageIndex}`;
}

function waitForPageResult(collection, pageIndex, timeoutMs = 8000) {
  const key = pageKey(collection, pageIndex);
  const prev = PAGE_WAITERS.get(key);
  if (prev && prev.timer) {
    try { clearTimeout(prev.timer); } catch (_) {}
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      PAGE_WAITERS.delete(key);
      try { console.warn('[BG] page waiter timeout', collection, pageIndex, 'after', timeoutMs, 'ms'); } catch(_) {}
      resolve({ newCount: 0, timedOut: true });
    }, timeoutMs);
    PAGE_WAITERS.set(key, { resolve, timer });
  });
}


// Utility: sleep/throttle
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sendEvent(evtType, payload) {
  try {
    chrome.runtime.sendMessage(buildMessage(evtType, payload));
  } catch (e) {
    // Ignore if no listeners (e.g., popup closed)
  }
}

async function emitProgress(patch = {}) {
  const state = await STORAGE.updateScanState({
    ...patch
  });
  sendEvent(MSG.Events.PROGRESS_UPDATE, {
    phase: state.phase,
    collection: state.currentCollection,
    pageIndex: state.pageIndex,
    totalPages: state.totalPages,
    gamesIndexed: state.gamesIndexed,
    uniqueGames: state.uniqueGames,
    message: patch.message || ''
  });
  return state;
}

function buildCollectionUrl(collection, pageIndex, locale) {
  // Library site appears to not require locale segment for library; follow spec URL:
  // https://library.playstation.com/{collection}/{pageIndex}
  // collection examples: 'recently-purchased', 'recently-played', 'downloads', 'ps-plus'
  return `https://library.playstation.com/${collection}/${pageIndex}`;
}

async function ensureScanTab() {
  if (activeScan && activeScan.tabId) {
    try {
      const tab = await chrome.tabs.get(activeScan.tabId);
      if (tab) return activeScan.tabId;
    } catch (_) {
      // proceed to create new tab
    }
  }
  const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
  activeScan.tabId = tab.id;
  return activeScan.tabId;
}

async function navigateTo(url) {
  if (!activeScan || !activeScan.tabId) return;
  await chrome.tabs.update(activeScan.tabId, { url, active: false });
}

async function closeScanTab() {
  if (activeScan && activeScan.tabId) {
    try { await chrome.tabs.remove(activeScan.tabId); } catch (_) {}
  }
}

function computeTotalPages(totalCount, size) {
  if (!totalCount || !size) return null;
  const pages = Math.ceil(Number(totalCount) / Number(size || 1));
  return Number.isFinite(pages) && pages > 0 ? pages : null;
}

async function onPageResults(payload) {
  // payload: { type:'pageResults', collection, pageIndex, totalPages?, size?, totalCount?, games:[] }
  if (!activeScan) return; // ignore stray messages
  const currentCollection = activeScan.current.collection;
  if (payload.collection !== currentCollection) {
    // Out-of-order or unrelated message; ignore
    return;
  }

  const { games = [], pageIndex, size, totalCount, totalPages: tp } = payload;

  // Update total pages if not known
  if (!activeScan.current.totalPages) {
    const fromPayload = tp || computeTotalPages(totalCount, size);
    if (fromPayload) {
      activeScan.current.totalPages = fromPayload;
      try { console.log('[BG] totalPages determined for', payload.collection, '=>', fromPayload, '(size:', size, 'totalCount:', totalCount, ')'); } catch(_) {}
      await STORAGE.updateScanState({ totalPages: fromPayload });
    }
  }

  // Dedup at scan-level to detect progress
  let newCount = 0;
  const normalized = games.map((g) => {
    const platform = SCHEMA.coercePlatform(g.platform);
    const id = SCHEMA.deriveGameId({
      productId: g.productId || g.id,
      titleId: g.titleId,
      title: g.title,
      platform
    });
    const librarySource = SCHEMA.librarySourceForCollection(payload.collection);
    const psPlus = SCHEMA.isPsPlus({ membership: g.membership, librarySource });
    const tags = Array.from(new Set([
      ...(Array.isArray(g.tags) ? g.tags.filter(Boolean) : []),
      platform || '',
      psPlus ? 'PS Plus' : ''
    ].filter(Boolean)));

    const storeUrl = g.storeUrl || SCHEMA.productUrlFromSchema({
      schema: g.productUrlSchema,
      locale: g.locale,
      productId: g.productId || g.id
    });

    const game = {
      id,
      title: g.title,
      platform,
      mediaType: g.mediaType || 'game',
      psPlus,
      purchaseDate: g.purchaseDate || undefined,
      lastPlayed: g.lastPlayed || undefined,
      imageUrl: g.imageUrl || undefined,
      storeUrl: storeUrl || undefined,
      librarySource,
      tags
    };
    if (g.details) game.details = g.details;
    return game;
  }).filter((g) => !!g.id && !!g.title && !!g.platform);

  for (const g of normalized) {
    if (!activeScan.seenIds.has(g.id)) {
      activeScan.seenIds.add(g.id);
      newCount++;
    }
  }

  // Persist merged games
  const merged = await STORAGE.addGames(normalized);

  // Update counters
  const uniqueGames = merged.length;
  const gamesIndexed = (await STORAGE.getScanState()).gamesIndexed + normalized.length;

  await STORAGE.updateScanState({
    gamesIndexed,
    uniqueGames
  });

  try { console.log('[BG] pageResults', payload.collection, 'page', pageIndex, 'items', normalized.length, 'new', newCount, 'totalPages', activeScan.current.totalPages); } catch(_) {}
  sendEvent(MSG.Events.PAGE_PROCESSED, {
    collection: payload.collection,
    pageIndex,
    count: normalized.length
  });

  activeScan.lastPageNewCount = newCount;

  // Resolve waiter for this page if present
  try {
    const key = pageKey(payload.collection, pageIndex);
    const waiter = PAGE_WAITERS.get(key);
    if (waiter) {
      try { clearTimeout(waiter.timer); } catch(_) {}
      PAGE_WAITERS.delete(key);
      waiter.resolve({ newCount, timedOut: false });
    }
  } catch (_) {}
}

function handleError(code, message, err) {
  console.error('[BG ERROR]', code, message, err);
  sendEvent(MSG.Events.ERROR, { code, message });
}

async function runScan() {
  try {
    const options = await STORAGE.getOptions();
    const collections = Array.isArray(options.collections) && options.collections.length
      ? options.collections.slice()
      : ['recently-purchased'];

    // Initialize scan state
    activeScan = {
      tabId: null,
      abort: false,
      collections: collections,
      current: { collection: null, pageIndex: 0, totalPages: null },
      seenIds: new Set(),
      lastPageNewCount: 0
    };
    await STORAGE.setScanState({
      phase: 'scanning',
      queue: collections.slice(1),
      currentCollection: collections[0],
      pageIndex: 0,
      totalPages: null,
      gamesIndexed: 0,
      uniqueGames: (await STORAGE.getGames()).length
    });

    await emitProgress({ message: 'Starting scan' });

    // Ensure scan tab
    await ensureScanTab();

    // Listen to content script results
    const onMessage = async (msg, sender, sendResponse) => {
      try {
        if (msg && msg.type === MSG.Events.PAGE_RESULTS) {
          await onPageResults(msg);
        }
      } catch (e) {
        handleError('pageResults', String(e));
      } finally {
        sendResponse && sendResponse();
      }
      // must return true only if sendResponse async, here it's sync
    };
    chrome.runtime.onMessage.addListener(onMessage);

    // Iterate collections
    for (let cIdx = 0; cIdx < collections.length; cIdx++) {
      if (activeScan.abort) break;

      const collection = collections[cIdx];
      activeScan.current.collection = collection;
      try { console.log('[BG] start collection', collection); } catch(_) {}
      activeScan.current.pageIndex = 1;
      activeScan.current.totalPages = null;

      await STORAGE.updateScanState({
        currentCollection: collection,
        pageIndex: 1,
        totalPages: null
      });

      // Page loop
      let consecutiveZeroGain = 0;
      while (!activeScan.abort) {
        const pageIndex = activeScan.current.pageIndex;

        // Emit progress
        await emitProgress({
          message: `Scanning ${collection} page ${pageIndex}`
        });

        // Prepare waiter for results BEFORE navigating (handles early content messages)
        try { console.log('[BG] arming waiter for', collection, pageIndex); } catch(_) {}
        const waiter = waitForPageResult(collection, pageIndex, Math.max(6000, (options.throttleMs || 400) * 5));

        // Navigate
        const url = buildCollectionUrl(collection, pageIndex);
        try { console.log('[BG] navigating to', url); } catch(_) {}
        await navigateTo(url);

        // Wait for tab load complete then throttle for DOM/Next.js to settle
        await waitForTabComplete(activeScan.tabId);
        try { console.log('[BG] tab complete for', url); } catch(_) {}
        await delay(options.throttleMs || 400);

        // Wait for this page's results from content script (with timeout fallback)
        try { console.log('[BG] waiting for page result', collection, pageIndex); } catch(_) {}
        const { newCount } = await waiter;
        try { console.log('[BG] page waiter resolved', collection, pageIndex, 'newCount', newCount); } catch(_) {}

        // Stop conditions
        if (activeScan.current.totalPages && pageIndex >= activeScan.current.totalPages) {
          break;
        }

        if (newCount === 0) {
          consecutiveZeroGain++;
        } else {
          consecutiveZeroGain = 0;
        }

        if (consecutiveZeroGain >= 2) {
          break;
        }

        // Next page
        activeScan.current.pageIndex++;
        await STORAGE.updateScanState({ pageIndex: activeScan.current.pageIndex });
      }

      // Move to next collection
      await emitProgress({ message: `Finished ${collection}` });
      activeScan.current.pageIndex = 0;
      await STORAGE.updateScanState({
        pageIndex: 0,
        totalPages: null,
        currentCollection: collections[cIdx + 1] || null,
        queue: collections.slice(cIdx + 1)
      });
    }

    // Done
    const finalGames = await STORAGE.getGames();
    await STORAGE.updateScanState({
      phase: 'idle',
      currentCollection: null,
      pageIndex: 0,
      totalPages: null,
      uniqueGames: finalGames.length
    });
    sendEvent(MSG.Events.SCAN_COMPLETE, { uniqueGames: finalGames.length });
  } catch (e) {
    handleError('scan_fail', 'Scan failed', e);
    await STORAGE.updateScanState({ phase: 'idle' });
  } finally {
    // Cleanup listener and tab
    try {
      // Remove all runtime listeners bound above (cannot remove anonymous easily), so reload SW resets anyway.
      // No-op
    } catch (_) {}
    await closeScanTab();
    activeScan = null;
  }
}

// Wait for a given tab to complete navigation (no webNavigation permission needed)
function waitForTabComplete(tabId) {
  return new Promise((resolve) => {
    const handler = (updatedTabId, changeInfo, tab) => {
      if (updatedTabId === tabId && changeInfo.status === 'complete') {
        try { chrome.tabs.onUpdated.removeListener(handler); } catch (_) {}
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(handler);
  });
}

// Command handlers
async function handleStartScan(params) {
  if (activeScan) {
    sendEvent(MSG.Events.ERROR, { code: 'scan_active', message: 'A scan is already running.' });
    return;
  }
  try {
    // merge provided params into options if present (but do not persist unless from options page)
    const current = await STORAGE.getOptions();
    const merged = {
      ...current,
      ...(params || {})
    };
    // Do not persist here; popup Start should use saved options already. We just read throttle/collections.
    // Kick off scan
    await STORAGE.updateScanState({
      phase: 'scanning',
      queue: Array.isArray(merged.collections) ? merged.collections.slice(1) : [],
      currentCollection: Array.isArray(merged.collections) && merged.collections[0] ? merged.collections[0] : 'recently-purchased',
      pageIndex: 0,
      totalPages: null
    });
    // Ensure seenIds uses existing games for dedupe across sessions
    const existing = await STORAGE.getGames();
    const seen = new Set(existing.map((g) => g.id).filter(Boolean));
    activeScan = {
      tabId: null,
      abort: false,
      collections: Array.isArray(merged.collections) && merged.collections.length ? merged.collections : ['recently-purchased'],
      current: { collection: null, pageIndex: 0, totalPages: null },
      seenIds: seen,
      lastPageNewCount: 0
    };
    await ensureScanTab();
    runScan(); // fire-and-forget
  } catch (e) {
    handleError('start_scan', 'Failed to start scan', e);
    await STORAGE.updateScanState({ phase: 'idle' });
  }
}

async function handleStopScan() {
  if (!activeScan) {
    await STORAGE.updateScanState({ phase: 'idle' });
    return;
  }
  activeScan.abort = true;
  await STORAGE.updateScanState({ phase: 'idle' });
}

async function handleExportJson() {
  try {
    await STORAGE.updateScanState({ phase: 'exporting' });
    await emitProgress({ message: 'Building export' });
    const games = await STORAGE.getGames();
    const payload = SCHEMA.buildExportPayload(games);

    // Use data: URL in MV3 service worker (URL.createObjectURL not available)
    const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));

    await new Promise((resolve, reject) => {
      chrome.downloads.download(
        {
          url: dataUrl,
          filename: SCHEMA.EXPORT_FILENAME,
          saveAs: true,
          conflictAction: 'overwrite'
        },
        (downloadId) => {
          const err = chrome.runtime.lastError;
          if (err) reject(err);
          else resolve(downloadId);
        }
      );
    });
    await emitProgress({ message: 'Export complete' });
  } catch (e) {
    handleError('export_fail', 'Export failed', e);
  } finally {
    await STORAGE.updateScanState({ phase: 'idle' });
  }
}

async function handleGetStatus(sendResponse) {
  try {
    const state = await STORAGE.getScanState();
    sendResponse(state);
  } catch (e) {
    handleError('get_status', 'Failed to get status', e);
    sendResponse({ phase: 'idle' });
  }
}

async function handleClearData() {
  try {
    await STORAGE.clearAll();
    await STORAGE.setScanState({ phase: 'idle' });
    sendEvent(MSG.Events.PROGRESS_UPDATE, {
      phase: 'idle',
      collection: null,
      pageIndex: 0,
      totalPages: null,
      gamesIndexed: 0,
      uniqueGames: 0,
      message: 'Cleared data'
    });
  } catch (e) {
    handleError('clear_data', 'Failed to clear data', e);
  }
}

// Wire up command listener
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  try {
    if (!msg || !msg.type) return; // ignore
    switch (msg.type) {
      case MSG.Commands.START_SCAN:
        handleStartScan({
          collections: msg.collections,
          deepScan: msg.deepScan,
          throttleMs: msg.throttleMs,
          maxConcurrency: msg.maxConcurrency,
          localeOverride: msg.localeOverride
        });
        break;
      case MSG.Commands.STOP_SCAN:
        handleStopScan();
        break;
      case MSG.Commands.EXPORT_JSON:
        handleExportJson();
        break;
      case MSG.Commands.GET_STATUS:
        handleGetStatus(sendResponse);
        return true; // async response allowed (we already responded but safe)
      case MSG.Commands.CLEAR_DATA:
        handleClearData();
        break;
      default:
        // Content → Background: page results
        if (msg.type === MSG.Events.PAGE_RESULTS) {
          onPageResults(msg);
        }
        break;
    }
  } catch (e) {
    handleError('on_message', 'Unhandled message error', e);
  }
});