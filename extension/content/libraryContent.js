/**
 * Content script for PSN Library pages.
 * Extracts game entries from inline Next.js JSON (__NEXT_DATA__) or falls back to DOM scraping.
 * Sends a single message per page:
 *   { type: 'pageResults', collection, pageIndex, totalPages?, size?, totalCount?, games: [...] }
 *
 * Constraints:
 * - Do not call PS APIs directly. Only parse inline JSON and DOM.
 * - Be resilient: wrap in try/catch and report errors.
 */

/* eslint-disable no-undef */

(function () {
  'use strict';

  // Ensure MSG namespace is available when content script runs before background importScripts.
  // In MV3, content scripts are isolated world, so we include messages.js via manifest? Background loads it.
  // Content script only needs event name constant, but to avoid dependency, we safely fallback.
  const EVENTS = (typeof MSG !== 'undefined' && MSG.Events) ? MSG.Events : {
    PAGE_RESULTS: 'pageResults',
    ERROR: 'error'
  };

  function send(payload) {
    try {
      chrome.runtime.sendMessage(payload);
    } catch (_) {
      // no-op
    }
  }

  function sendError(code, message) {
    send({ type: EVENTS.ERROR, code, message });
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function getPathSegments() {
    try {
      const u = new URL(window.location.href);
      return u.pathname.split('/').filter(Boolean);
    } catch (_) {
      return [];
    }
  }

  function detectCollectionAndPage() {
    const segs = getPathSegments();
    // Expected: /{collection}/{page}
    // Example: /recently-purchased/1
    const collection = segs[0] || 'recently-purchased';
    const pageIndex = Number.parseInt(segs[1] || '1', 10) || 1;
    return { collection, pageIndex };
  }

  function safeJsonParse(str) {
    try { return JSON.parse(str); } catch (_) { return null; }
  }

  function readNextData() {
    // Parse inline script id="__NEXT_DATA__"
    const el = document.getElementById('__NEXT_DATA__');
    if (!el) return null;
    return safeJsonParse(el.textContent || el.innerText || '');
  }

  function discoverProductUrlSchema(nextData) {
    // Try runtimeConfig or any known config nodes
    const fallback = 'https://store.playstation.com/{locale}/product/{productId}';
    try {
      const rc = nextData?.runtimeConfig || nextData?.props?.runtimeConfig;
      const schema = rc?.env?.productUrlSchema || rc?.productUrlSchema;
      if (schema && typeof schema === 'string') return schema;
    } catch (_) {}
    // Try wca-config script
    try {
      const cfg = document.querySelector('script#wca-config,script[data-wca-config]');
      if (cfg) {
        const txt = cfg.textContent || cfg.innerText || '';
        const m = txt.match(/"productUrlSchema"\s*:\s*"([^"]+)"/);
        if (m && m[1]) return m[1];
      }
    } catch (_) {}
    return fallback;
  }

  function discoverLocale(nextData) {
    try {
      return (nextData?.props?.appProps?.session?.userData?.locale || '').toLowerCase() || 'en-us';
    } catch (_) {
      return 'en-us';
    }
  }

  function coercePlatform(v) {
    if (!v) return undefined;
    const s = String(v).toUpperCase();
    if (s.includes('PS5')) return 'PS5';
    if (s.includes('PS4')) return 'PS4';
    return undefined;
  }

  function normalizeTitle(str) {
    if (!str) return '';
    return String(str).trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-');
  }

  function deriveId({ productId, titleId, title, platform }) {
    if (productId) return String(productId);
    if (titleId) return String(titleId);
    const plat = coercePlatform(platform);
    const name = normalizeTitle(title);
    if (name) return plat ? `${name}-${plat}` : name;
    return undefined;
  }

  function productUrlFromSchema(schema, locale, productId) {
    if (!productId) return undefined;
    const loc = (locale || 'en-us').toLowerCase();
    const tmpl = schema || 'https://store.playstation.com/{locale}/product/{productId}';
    return tmpl.replace('{locale}', loc).replace('{productId}', String(productId));
  }

  function mapLibrarySource(collection) {
    switch (collection) {
      case 'recently-purchased': return 'purchased';
      case 'ps-plus': return 'plus';
      case 'recently-played':
      case 'downloads':
      default:
        return 'collection';
    }
  }

  // Parse from Next.js apollo state (best path)
  function parseFromNextData(nextData, collection) {
    const out = { games: [], size: undefined, totalCount: undefined, totalPages: undefined, locale: undefined, productUrlSchema: undefined };

    if (!nextData) return out;

    // Discover locale and product URL schema
    out.locale = discoverLocale(nextData);
    out.productUrlSchema = discoverProductUrlSchema(nextData);

    // apolloState holds ROOT_QUERY.* nodes that include lists and pageInfo
    const apollo = nextData?.props?.apolloState || nextData?.apolloState || nextData?.props?.pageProps?.apolloState;
    if (!apollo) return out;

    // Heuristic: find first field with { items/games/edges } and pageInfo containing size/totalCount
    const root = apollo.ROOT_QUERY || apollo['ROOT_QUERY'] || apollo;
    if (!root || typeof root !== 'object') return out;

    // Candidates: "*purchasedTitlesRetrieve*", "*recentlyPlayed*", etc.
    const keys = Object.keys(root);
    // Prefer purchasedTitlesRetrieve
    const preferredOrder = [
      'purchasedTitlesRetrieve',
      'recentlyPurchased',
      'recentlyPlayed',
      'downloads',
      'psPlus',
      'library'
    ];

    let node = null;
    for (const pref of preferredOrder) {
      const k = keys.find((x) => x.includes(pref));
      if (k) { node = root[k]; break; }
    }
    if (!node) {
      // Fallback: any array-like with items or edges
      for (const k of keys) {
        const v = root[k];
        if (v && (Array.isArray(v.items) || Array.isArray(v.games) || Array.isArray(v.edges))) { node = v; break; }
      }
    }
    if (!node) return out;

    // Extract array
    const arr = node.items || node.games || (Array.isArray(node.edges) ? node.edges.map((e) => e?.node || e) : []);
    const pageInfo = node.pageInfo || node.pagingInfo || node.pagination || {};
    const size = Number(pageInfo.size || pageInfo.pageSize || (Array.isArray(arr) ? arr.length : 0)) || undefined;
    const totalCount = Number(pageInfo.totalCount || pageInfo.total || pageInfo.count) || undefined;

    out.size = size;
    out.totalCount = totalCount;
    if (totalCount && size) {
      out.totalPages = Math.ceil(totalCount / size);
    }

    const librarySource = mapLibrarySource(collection);

    out.games = (arr || []).map((it) => {
      const name = it.name || it.title || it.localizedName || it.displayName || '';
      const platform = coercePlatform(it.platform || it.console || it.hw || it.system);
      const imageUrl = it.image?.url || it.imageUrl || it.thumbUrl || it.thumbnail || undefined;
      const productId = it.productId || it.id || undefined;
      const titleId = it.titleId || it.contentId || undefined;
      const id = deriveId({ productId, titleId, title: name, platform });

      const membership = it.membership || it.subscription || undefined;
      const psPlus = String(membership || '').toUpperCase().includes('PS_PLUS') || librarySource === 'plus';

      const storeUrl = productUrlFromSchema(out.productUrlSchema, out.locale, productId);

      const game = {
        id,
        title: name,
        platform,
        mediaType: it.mediaType || 'game',
        psPlus,
        purchaseDate: it.purchaseDate || undefined,
        lastPlayed: it.lastPlayed || undefined,
        imageUrl: imageUrl,
        storeUrl: storeUrl,
        librarySource,
        tags: Array.from(new Set([platform || '', psPlus ? 'PS Plus' : ''].filter(Boolean))),
        // keep raw helpers in case background wants to re-derive
        productId,
        titleId,
        locale: out.locale,
        productUrlSchema: out.productUrlSchema,
        membership
      };
      return game;
    }).filter((g) => g && g.id && g.title && g.platform);

    return out;
  }

  // Fallback: scrape DOM heuristically
  function parseFromDom(collection) {
    const librarySource = mapLibrarySource(collection);
    const games = [];
    // Heuristic selectors (subject to change by PSN site)
    // Look for tiles that might have data-qa, aria-labels, or contain title text and platform badges
    const tiles = document.querySelectorAll('[data-qa*="game"], [data-qa*="tile"], [role="listitem"], article, li');

    tiles.forEach((tile) => {
      // Title
      const titleEl = tile.querySelector('[data-qa*="title"], [class*="title"], h3, h2, .psw-t-title, .psw-c-tile__title, [aria-label]');
      let title = titleEl?.textContent?.trim();
      if (!title && titleEl?.getAttribute('aria-label')) title = titleEl.getAttribute('aria-label').trim();

      // Platform
      const platEl = tile.querySelector('[data-qa*="platform"], [class*="platform"], .psw-t-tag, .psw-c-badge');
      const platform = coercePlatform(platEl?.textContent || platEl?.getAttribute('aria-label'));

      // Image
      const imgEl = tile.querySelector('img[src], source[srcset]');
      let imageUrl = undefined;
      if (imgEl) {
        imageUrl = imgEl.getAttribute('src') || imgEl.getAttribute('data-src') || undefined;
        const srcset = imgEl.getAttribute('srcset');
        if (!imageUrl && srcset) {
          const first = srcset.split(',')[0]?.trim().split(' ')?.[0];
          if (first) imageUrl = first;
        }
      }

      // IDs
      const productId = tile.getAttribute('data-product-id') || undefined;
      const titleId = tile.getAttribute('data-title-id') || undefined;

      const id = deriveId({ productId, titleId, title, platform });
      if (!id || !title || !platform) return;

      const psPlus = librarySource === 'plus';
      games.push({
        id,
        title,
        platform,
        mediaType: 'game',
        psPlus,
        imageUrl,
        librarySource,
        tags: Array.from(new Set([platform, psPlus ? 'PS Plus' : ''].filter(Boolean)))
      });
    });

    return {
      games,
      size: games.length,
      totalCount: undefined,
      totalPages: undefined,
      locale: 'en-us',
      productUrlSchema: 'https://store.playstation.com/{locale}/product/{productId}'
    };
  }

  async function main() {
    try {
      // Small delay to let page inline scripts populate
      await sleep(50);

      const { collection, pageIndex } = detectCollectionAndPage();
      try { console.log('[CS] init', location.href, 'collection', collection, 'page', pageIndex); } catch(_) {}

      const nextData = readNextData();
      let parsed = parseFromNextData(nextData, collection);
      try { console.log('[CS] nextData parsed games', (parsed.games && parsed.games.length) || 0, 'size', parsed.size, 'totalCount', parsed.totalCount, 'totalPages', parsed.totalPages); } catch(_) {}

      if (!parsed.games || parsed.games.length === 0) {
        // Fallback to DOM
        parsed = parseFromDom(collection);
        try { console.log('[CS] DOM fallback games', (parsed.games && parsed.games.length) || 0); } catch(_) {}
      }

      // Lightweight validation and cleanup
      const games = (parsed.games || []).filter((g) => g && g.id && g.title && g.platform);

      const payload = {
        type: EVENTS.PAGE_RESULTS,
        collection,
        pageIndex,
        totalPages: parsed.totalPages,
        size: parsed.size,
        totalCount: parsed.totalCount,
        games
      };

      // Prevent duplicate sends on the same page (Next.js soft navigations etc.)
      try {
        const flagKey = String(location.pathname || '') + '::' + String(pageIndex);
        if (window.__PSN_PAGE_SENT === flagKey) {
          console.log('[CS] duplicate page, skipping send', flagKey);
          return;
        }
        window.__PSN_PAGE_SENT = flagKey;
      } catch (_) {}

      try { console.log('[CS] sending PAGE_RESULTS', collection, 'page', pageIndex, 'games', games.length); } catch(_) {}
      send(payload);
    } catch (e) {
      sendError('content_fail', (e && e.message) ? e.message : String(e));
      try { console.error('[CS] error', e); } catch(_) {}
    }
  }

  // Kick off after DOM is ready-ish
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    main();
  } else {
    window.addEventListener('DOMContentLoaded', main, { once: true });
  }
})();