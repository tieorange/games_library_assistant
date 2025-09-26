/**
 * Content script placeholder for PS Store product detail pages.
 * Matches: https://store.playstation.com/*/product/*
 *
 * MVP: No-op. We only sketch extraction logic in comments for future deep-scan.
 * Do NOT send any data to background yet.
 */

/* eslint-disable no-undef */

(function () {
  'use strict';

  // Quick guard to ensure we're on a product page
  function isProductPage() {
    try {
      const u = new URL(location.href);
      const parts = u.pathname.split('/').filter(Boolean);
      // Expect .../{locale}/product/{productId}
      const idx = parts.indexOf('product');
      return idx !== -1 && parts[idx + 1] != null;
    } catch (_) {
      return false;
    }
  }

  // Sketch for future information extraction (do not execute heavy work now):
  // - Parse __NEXT_DATA__ if available; product detail data is usually embedded.
  //   const el = document.getElementById('__NEXT_DATA__');
  //   const json = el ? JSON.parse(el.textContent || '') : null;
  //   Example target fields:
  //     shortDescription: json?.props?.pageProps?.product?.shortDescription
  //     features: json?.props?.pageProps?.product?.features (array of strings)
  //     players: {
  //       min, max, mode (e.g., 'online', 'offline', 'co-op')
  //     }
  //     genres: json?.props?.pageProps?.product?.genres?.map(g => g.name)
  //
  // - Fallback to DOM scraping:
  //     document.querySelector('[data-qa*="description"], .psw-c-rich-text')
  //     document.querySelectorAll('[data-qa*="feature"], .psw-c-badge, .psw-t-tag')
  //     document.querySelector('[data-qa*="players"], [aria-label*="players"]')
  //
  // - When deep scan is implemented:
  //     chrome.runtime.sendMessage({
  //       type: 'detailData',
  //       productId,
  //       details: { shortDescription, features, players, genres }
  //     });
  //
  // For the MVP we intentionally do nothing to avoid unexpected traffic.

  if (!isProductPage()) return;

  // No-op by design
})();