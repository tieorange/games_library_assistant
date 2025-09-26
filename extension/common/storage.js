/**
 * chrome.storage.local helpers and extension-wide defaults.
 * Classic script (no modules). Attaches a global STORAGE namespace.
 *
 * Keys:
 * - psnGames: array of game entities (deduped by id)
 * - scanState: object storing current scan job state for resumability
 * - options: user-configurable options
 *
 * All functions return Promises.
 */

(function () {
  'use strict';

  // Default options per spec
  const DEFAULT_OPTIONS = Object.freeze({
    deepScan: false,
    throttleMs: 400,
    maxConcurrency: 2,
    collections: ['recently-purchased']
  });

  // Default scan state
  const DEFAULT_SCAN_STATE = Object.freeze({
    phase: 'idle', // 'idle' | 'scanning' | 'exporting'
    queue: [], // remaining collections to process
    currentCollection: null,
    pageIndex: 0,
    totalPages: null,
    gamesIndexed: 0,
    uniqueGames: 0,
    lastUpdatedAt: null
  });

  // Promisified chrome.storage.local get
  function storageGet(keys) {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage.local.get(keys, (res) => {
          const err = chrome.runtime.lastError;
          if (err) reject(err);
          else resolve(res);
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  // Promisified chrome.storage.local set
  function storageSet(obj) {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage.local.set(obj, () => {
          const err = chrome.runtime.lastError;
          if (err) reject(err);
          else resolve();
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  // Promisified chrome.storage.local remove
  function storageRemove(keys) {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage.local.remove(keys, () => {
          const err = chrome.runtime.lastError;
          if (err) reject(err);
          else resolve();
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  // Shallow clone defaults to avoid mutating frozen objects
  function clone(obj) {
    return obj == null ? obj : JSON.parse(JSON.stringify(obj));
  }

  // Merge (dedupe by id) existing games with new games.
  // If the same id appears multiple times, prefer the first seen (stable) and shallow-merge tags.
  function mergeGamesById(existing, incoming) {
    const out = [];
    const index = new Map();

    function pushOrMerge(g) {
      if (!g || !g.id) return;
      if (!index.has(g.id)) {
        const copy = { ...g };
        // Normalize tags array if present
        if (Array.isArray(copy.tags)) {
          copy.tags = Array.from(new Set(copy.tags.filter(Boolean)));
        }
        index.set(g.id, out.length);
        out.push(copy);
      } else {
        const i = index.get(g.id);
        const prev = out[i];
        // Shallow merge where new fields fill undefined ones. Keep earlier non-empty values.
        const merged = { ...prev };
        for (const k of Object.keys(g)) {
          const nv = g[k];
          const pv = prev[k];
          if (nv == null || nv === '') continue;
          if (pv == null || pv === '') {
            merged[k] = nv;
          } else if (k === 'tags' && Array.isArray(nv)) {
            const tags = new Set([...(Array.isArray(pv) ? pv : []), ...nv]);
            merged[k] = Array.from(tags);
          }
        }
        out[i] = merged;
      }
    }

    (existing || []).forEach(pushOrMerge);
    (incoming || []).forEach(pushOrMerge);
    return out;
  }

  // Public API
  const STORAGE = {
    // Options
    async getOptions() {
      const { options } = await storageGet(['options']);
      if (!options) return clone(DEFAULT_OPTIONS);
      // Fill missing defaults
      return {
        ...clone(DEFAULT_OPTIONS),
        ...options
      };
    },

    async setOptions(opts) {
      const merged = {
        ...clone(DEFAULT_OPTIONS),
        ...(opts || {})
      };
      await storageSet({ options: merged });
      return merged;
    },

    async resetOptionsToDefaults() {
      await storageSet({ options: clone(DEFAULT_OPTIONS) });
      return clone(DEFAULT_OPTIONS);
    },

    // Games
    async getGames() {
      const { psnGames } = await storageGet(['psnGames']);
      return Array.isArray(psnGames) ? psnGames : [];
    },

    async setGames(games) {
      await storageSet({ psnGames: Array.isArray(games) ? games : [] });
    },

    async addGames(newGames) {
      const current = await this.getGames();
      const merged = mergeGamesById(current, Array.isArray(newGames) ? newGames : []);
      await storageSet({ psnGames: merged });
      return merged;
    },

    async clearGames() {
      await storageRemove(['psnGames']);
      return [];
    },

    // Scan state
    async getScanState() {
      const { scanState } = await storageGet(['scanState']);
      if (!scanState) return clone(DEFAULT_SCAN_STATE);
      // ensure defaults for any missing fields
      return {
        ...clone(DEFAULT_SCAN_STATE),
        ...scanState
      };
    },

    async setScanState(state) {
      const next = {
        ...clone(DEFAULT_SCAN_STATE),
        ...(state || {}),
        lastUpdatedAt: new Date().toISOString()
      };
      await storageSet({ scanState: next });
      return next;
    },

    async updateScanState(patch) {
      const current = await this.getScanState();
      const next = {
        ...current,
        ...(patch || {}),
        lastUpdatedAt: new Date().toISOString()
      };
      await storageSet({ scanState: next });
      return next;
    },

    async clearScanState() {
      await storageRemove(['scanState']);
      return clone(DEFAULT_SCAN_STATE);
    },

    // Maintenance
    async clearAll() {
      await storageRemove(['psnGames', 'scanState', 'options']);
    },

    // Expose helpers for reuse
    mergeGamesById,
    DEFAULT_OPTIONS,
    DEFAULT_SCAN_STATE
  };

  try {
    (globalThis || window || self).STORAGE = STORAGE;
  } catch (_) {
    try { self.STORAGE = STORAGE; } catch (__) {}
  }
})();