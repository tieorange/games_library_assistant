/**
 * Data schema and export helpers.
 * Classic script (no modules). Attaches a global SCHEMA namespace.
 *
 * Exports:
 * - SCHEMA.SCHEMA_VERSION
 * - SCHEMA.EXPORT_FILENAME
 * - SCHEMA.normalizeTitle(str)
 * - SCHEMA.deriveGameId({ productId, titleId, title, platform })
 * - SCHEMA.coercePlatform(value) -> 'PS4' | 'PS5' | undefined
 * - SCHEMA.librarySourceForCollection(segment) -> 'purchased' | 'plus' | 'collection'
 * - SCHEMA.isPsPlus({ membership, librarySource }) -> boolean
 * - SCHEMA.validateGameObject(game) -> { ok:boolean, errors:string[] }
 * - SCHEMA.buildExportPayload(games) -> { version, exportedAt, games }
 * - SCHEMA.productUrlFromSchema({ schema, locale, productId }) -> string | undefined
 */

(function () {
  'use strict';

  const SCHEMA_VERSION = '1.0.0';
  const EXPORT_FILENAME = 'psn_games.json';

  // Normalize a title for id fallback
  function normalizeTitle(str) {
    if (!str) return '';
    return String(str)
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-');
  }

  // Coerce platform variants to PS4/PS5
  function coercePlatform(value) {
    if (!value) return undefined;
    const v = String(value).toUpperCase();
    if (v.includes('PS5')) return 'PS5';
    if (v.includes('PS4')) return 'PS4';
    return undefined;
  }

  function librarySourceForCollection(segment) {
    // Mirrors mapping in MSG.LibrarySource
    switch (segment) {
      case 'recently-purchased': return 'purchased';
      case 'ps-plus': return 'plus';
      case 'recently-played': return 'collection';
      case 'downloads': return 'collection';
      default: return 'collection';
    }
  }

  function isPsPlus({ membership, librarySource }) {
    if (librarySource === 'plus') return true;
    const m = String(membership || '').toUpperCase();
    return m === 'PS_PLUS' || m === 'PSPLUS';
  }

  // Prefer productId, else titleId, else normalizedTitle-platform
  function deriveGameId({ productId, titleId, title, platform }) {
    if (productId) return String(productId);
    if (titleId) return String(titleId);
    const plat = coercePlatform(platform);
    const name = normalizeTitle(title);
    if (name) return plat ? `${name}-${plat}` : name;
    return undefined;
  }

  function validateGameObject(game) {
    const errors = [];
    if (!game || typeof game !== 'object') {
      return { ok: false, errors: ['game is not an object'] };
    }
    if (!game.id || typeof game.id !== 'string') errors.push('id required');
    if (!game.title || typeof game.title !== 'string') errors.push('title required');
    const plat = coercePlatform(game.platform);
    if (!plat) errors.push('platform must be PS4 or PS5');
    if (game.psPlus != null && typeof game.psPlus !== 'boolean') errors.push('psPlus must be boolean');
    if (game.tags && !Array.isArray(game.tags)) errors.push('tags must be string[]');
    if (game.details && typeof game.details !== 'object') errors.push('details must be object if present');
    return { ok: errors.length === 0, errors };
  }

  function productUrlFromSchema({ schema, locale, productId }) {
    if (!productId) return undefined;
    const loc = (locale || 'en-us').toLowerCase();
    const tmpl = schema || 'https://store.playstation.com/{locale}/product/{productId}';
    return tmpl.replace('{locale}', loc).replace('{productId}', String(productId));
  }

  function buildExportPayload(games) {
    const safe = Array.isArray(games) ? games : [];
    // Best-effort shallow copy and ensure deterministic fields
    const cleaned = safe.map((g) => {
      const platform = coercePlatform(g.platform);
      const id = deriveGameId({
        productId: g.productId || g.id, // tolerate prefilled
        titleId: g.titleId,
        title: g.title,
        platform
      });

      const psPlus = isPsPlus({
        membership: g.membership,
        librarySource: g.librarySource
      });

      const tags = Array.from(new Set([
        ...(Array.isArray(g.tags) ? g.tags.filter(Boolean) : []),
        platform || '',
        psPlus ? 'PS Plus' : ''
      ].filter(Boolean)));

      const obj = {
        id,
        title: g.title,
        platform,
        mediaType: g.mediaType || 'game',
        psPlus,
        purchaseDate: g.purchaseDate || undefined,
        lastPlayed: g.lastPlayed || undefined,
        imageUrl: g.imageUrl || undefined,
        storeUrl: g.storeUrl || undefined,
        librarySource: g.librarySource || librarySourceForCollection(g.collection || ''),
        tags
      };

      if (g.details && typeof g.details === 'object') {
        obj.details = {
          shortDescription: g.details.shortDescription || undefined,
          features: Array.isArray(g.details.features) ? g.details.features : undefined,
          players: g.details.players || undefined,
          genres: Array.isArray(g.details.genres) ? g.details.genres : undefined
        };
      }

      return obj;
    });

    return {
      version: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      games: cleaned
    };
  }

  const SCHEMA = {
    SCHEMA_VERSION,
    EXPORT_FILENAME,
    normalizeTitle,
    deriveGameId,
    coercePlatform,
    librarySourceForCollection,
    isPsPlus,
    validateGameObject,
    buildExportPayload,
    productUrlFromSchema
  };

  try {
    (globalThis || window || self).SCHEMA = SCHEMA;
  } catch (_) {
    try { self.SCHEMA = SCHEMA; } catch (__) {}
  }
})();