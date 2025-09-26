/**
 * Messaging contracts between UI (popup/options), Background, and Content scripts.
 * Classic script (no modules) so it can be loaded in background (module context still sees globals),
 * content scripts, and UI pages via <script src="../common/messages.js">.
 *
 * Exposes globals:
 * - MSG
 * - buildMessage(type, payload)
 * - isEvent(msg, type)
 * - isCommand(msg, type)
 */

(function () {
  'use strict';

  // Commands UI → Background
  const Commands = Object.freeze({
    START_SCAN: 'startScan',
    STOP_SCAN: 'stopScan',
    EXPORT_JSON: 'exportJson',
    GET_STATUS: 'getStatus',
    CLEAR_DATA: 'clearData'
  });

  // Background → UI events
  const Events = Object.freeze({
    PROGRESS_UPDATE: 'progressUpdate',
    PAGE_PROCESSED: 'pageProcessed',
    SCAN_COMPLETE: 'scanComplete',
    ERROR: 'error',

    // Internal pipeline message: Content → Background with parsed page payload
    PAGE_RESULTS: 'pageResults'
  });

  // Message envelope helpers
  function buildMessage(type, payload) {
    return { type, ...(payload || {}) };
  }

  function isEvent(msg, type) {
    return Boolean(msg && msg.type === type);
  }

  function isCommand(msg, type) {
    return Boolean(msg && msg.type === type);
  }

  // Shared constant for collection → librarySource mapping
  const LibrarySource = Object.freeze({
    'recently-purchased': 'purchased',
    'ps-plus': 'plus',
    'recently-played': 'collection',
    'downloads': 'collection'
  });

  // Expose single MSG namespace to avoid polluting global scope too much
  const MSG = {
    Commands,
    Events,
    LibrarySource,
    buildMessage,
    isEvent,
    isCommand
  };

  // Attach to global scope (window for pages, self for service worker, or globalThis)
  try {
    (globalThis || window || self).MSG = MSG;
    (globalThis || window || self).buildMessage = buildMessage;
    (globalThis || window || self).isEvent = isEvent;
    (globalThis || window || self).isCommand = isCommand;
  } catch (_) {
    // Fallback: best-effort on self
    try {
      self.MSG = MSG;
      self.buildMessage = buildMessage;
      self.isEvent = isEvent;
      self.isCommand = isCommand;
    } catch (__) {
      // no-op
    }
  }
})();