'use strict';

/*
 * Always Dark
 *
 * Runs in every frame at document_start. The top frame decides whether the
 * page is already dark. If it is not, a fixed backdrop-filter overlay darkens
 * it without touching document layout. Subframes are told when the overlay is
 * active so they can undo the inversion for images and video.
 */

(() => {
  // The script can be injected twice: once by the manifest at page load and
  // once on demand from the popup for tabs that were open before install.
  // Only the first instance should run.
  if (window.__alwaysDarkContentLoaded) {
    return;
  }
  window.__alwaysDarkContentLoaded = true;

  // After the extension is reloaded, the old copy of this script can stay in
  // the page, cut off from the extension but still running timers and
  // observers. The popup clears the flag above before re-injecting; each copy
  // records a generation so that an older copy stops touching the page.
  const generation = (window.__alwaysDarkGeneration || 0) + 1;
  window.__alwaysDarkGeneration = generation;

  function retired() {
    return window.__alwaysDarkGeneration !== generation;
  }

  const DARK_ATTR = 'data-always-dark';
  const BOOT_ATTR = 'data-always-dark-boot';
  const MEDIA_ATTR = 'data-always-dark-media';
  const BG_ATTR = 'data-always-dark-bg';
  const FS_ATTR = 'data-always-dark-fs';

  // Elements smaller than this with a background image are treated as icons:
  // like SVG icons, they stay inverted so they show up on the dark page.
  const BG_MIN_SIZE = 40;
  // Milliseconds of work per background scan slice before yielding.
  const BG_SLICE_MS = 8;

  const GLOBAL_KEY = 'enabled';
  const PAUSED_KEY = 'pausedSites';
  const THEME_KEY = 'theme';

  // The themes dark.css knows. Keep in step with dark.css and popup.js.
  const THEMES = [
    'dark',
    'dim',
    'black',
    'warm',
    'sepia',
    'tokyo-night',
    'catppuccin',
    'nord',
    'dracula',
    'gruvbox',
    'solarized',
    'latte',
    'rose-pine-dawn',
    'mint',
    'lavender',
    'peach',
    'sky'
  ];
  const DEFAULT_THEME = 'dark';

  // shadow-hook.js fires this on the host of every new shadow root.
  const SHADOW_EVENT = 'always-dark-shadow-root';

  // dark.css cannot reach inside shadow roots (web components). These rules
  // repeat its media, fullscreen, dialog and popover rules for use inside
  // each shadow root. The theme variables (--always-dark-*) are set on <html>
  // and inherit into shadow trees, so one sheet serves every theme. The
  // sheet is emptied while the page is not darkened. Keep in step with
  // dark.css.
  const NOT_SVG = ':not([src*=".svg" i]):not([src^="data:image/svg" i])';
  const SHADOW_CSS = `
@media screen {
  img${NOT_SVG}, video, input[type="image"], svg image, [data-always-dark-bg] {
    filter: var(--always-dark-media) !important;
  }
  :fullscreen:not([data-always-dark-fs]) img${NOT_SVG},
  :fullscreen:not([data-always-dark-fs]) video,
  :fullscreen:not([data-always-dark-fs]) [data-always-dark-bg],
  img:fullscreen${NOT_SVG},
  video:fullscreen {
    filter: none !important;
  }
  [data-always-dark-fs], dialog:modal {
    filter: var(--always-dark-top) !important;
  }
}
@media screen {
  :popover-open {
    filter: var(--always-dark-top) !important;
  }
}
`;

  const GET_STATE = 'always-dark:get-state';
  const FRAME_STATE = 'always-dark:frame-state';
  const FRAME_HELLO = 'always-dark:frame-hello';

  const isTop = window.top === window;
  // Pages without a host name (about:blank, data: URLs) cannot be paused on
  // their own. Local files share one key, so they can be paused together.
  const siteKey =
    location.hostname || (location.protocol === 'file:' ? 'file://' : '');

  let initialized = false;
  let settingsLoaded = false;
  let bootWanted = isTop;

  let enabled = true;
  let pausedSites = {};
  let theme = DEFAULT_THEME;

  let mode = 'off';
  // The theme on the page right now, to tell frames when only it changes.
  let appliedTheme = null;
  let pageDark = null;

  let evaluateTimer = 0;
  let bootDeadlineTimer = 0;
  let themeObserver = null;

  let bgStarted = false;
  let bgObserver = null;
  let bgTimer = 0;
  const bgJobs = [];
  const bgPending = new Map();

  const BG_OBSERVE = {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style']
  };

  // The sheet shared by every shadow root, created on first use.
  let shadowSheet = null;
  // Shadow roots that are already observed for changes.
  const observedRoots = new WeakSet();
  // The fullscreen element currently marked with FS_ATTR, if any.
  let fsMarked = null;

  function root() {
    return document.documentElement;
  }

  function normalizePausedSites(value) {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : {};
  }

  function normalizeTheme(value) {
    return THEMES.includes(value) ? value : DEFAULT_THEME;
  }

  function isPaused() {
    return pausedSites[siteKey] === true;
  }

  function setBoot() {
    if (retired()) {
      return;
    }

    bootWanted = true;
    const el = root();
    if (el) {
      // The value lets dark.css match the boot screen to the theme.
      el.setAttribute(BOOT_ATTR, theme);
    }
  }

  function clearBoot() {
    bootWanted = false;
    const el = root();
    if (el) {
      el.removeAttribute(BOOT_ATTR);
    }
  }

  function setMediaMode(nextMode, nextTheme) {
    const el = root();
    if (!el || retired()) {
      return;
    }

    if (nextMode === 'dark') {
      el.setAttribute(MEDIA_ATTR, normalizeTheme(nextTheme));
      startBackgroundScan();
    } else {
      el.removeAttribute(MEDIA_ATTR);
    }

    updateShadowSheet();

    if (document.fullscreenElement) {
      scheduleFullscreenUpdate();
    }
  }

  function relayToChildren(nextMode, nextTheme) {
    let frames;
    try {
      frames = window.frames;
    } catch {
      return;
    }

    for (let index = 0; index < frames.length; index += 1) {
      try {
        frames[index].postMessage(
          { type: FRAME_STATE, mode: nextMode, theme: nextTheme },
          '*'
        );
      } catch {
        // A frame can disappear while its parent is iterating.
      }
    }
  }

  function setMode(nextMode) {
    if (retired()) {
      return;
    }

    if (nextMode !== 'dark' && nextMode !== 'off') {
      return;
    }

    if (!isTop) {
      setMediaMode(nextMode, theme);
      return;
    }

    const changed = nextMode !== mode || (nextMode === 'dark' && theme !== appliedTheme);
    mode = nextMode;
    appliedTheme = nextMode === 'dark' ? theme : null;

    const el = root();
    if (!el) {
      return;
    }

    clearBoot();

    if (nextMode === 'dark') {
      // The value selects the theme in dark.css.
      el.setAttribute(DARK_ATTR, theme);
      startBackgroundScan();
    } else {
      el.removeAttribute(DARK_ATTR);
    }

    updateShadowSheet();

    if (changed) {
      relayToChildren(nextMode, theme);
      if (document.fullscreenElement) {
        scheduleFullscreenUpdate();
      }
    }
  }

  function parseColor(value) {
    if (typeof value !== 'string' || value === '' || value === 'transparent') {
      return null;
    }

    const rgb =
      /^rgba?\(\s*([0-9.]+)[,\s]+([0-9.]+)[,\s]+([0-9.]+)(?:\s*[,/]\s*([0-9.]+)(%?))?\s*\)$/i.exec(
        value.trim()
      );

    if (rgb) {
      let alpha = rgb[4] === undefined ? 1 : Number(rgb[4]);
      if (rgb[5] === '%') {
        alpha /= 100;
      }

      return {
        r: Number(rgb[1]),
        g: Number(rgb[2]),
        b: Number(rgb[3]),
        a: Number.isFinite(alpha) ? alpha : 1
      };
    }

    const srgb =
      /^color\(srgb\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)(?:\s*\/\s*([0-9.]+))?\s*\)$/i.exec(
        value.trim()
      );

    if (srgb) {
      return {
        r: Number(srgb[1]) * 255,
        g: Number(srgb[2]) * 255,
        b: Number(srgb[3]) * 255,
        a: srgb[4] === undefined ? 1 : Number(srgb[4])
      };
    }

    return null;
  }

  function relativeLuminance(color) {
    const channel = (value) => {
      const v = value / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };

    return (
      0.2126 * channel(color.r) +
      0.7152 * channel(color.g) +
      0.0722 * channel(color.b)
    );
  }

  function explicitTheme() {
    const elements = [document.documentElement, document.body].filter(Boolean);
    const attributes = [
      'data-theme',
      'data-color-mode',
      'data-scheme',
      'data-bs-theme',
      'data-mode'
    ];

    for (const element of elements) {
      for (const attribute of attributes) {
        const value = element.getAttribute(attribute);
        if (!value) {
          continue;
        }

        const text = value.toLowerCase();
        if (/\b(dark|night)\b/.test(text) && !/\b(light|day)\b/.test(text)) {
          return 'dark';
        }
        if (/\b(light|day)\b/.test(text) && !/\b(dark|night)\b/.test(text)) {
          return 'light';
        }
      }

      for (const className of element.classList) {
        const token = className.toLowerCase();
        if (
          token === 'dark' ||
          token === 'dark-mode' ||
          token === 'dark-theme' ||
          token === 'theme-dark' ||
          token === 'night' ||
          token === 'night-mode'
        ) {
          return 'dark';
        }
        if (
          token === 'light' ||
          token === 'light-mode' ||
          token === 'light-theme' ||
          token === 'theme-light' ||
          token === 'day-mode'
        ) {
          return 'light';
        }
      }
    }

    return null;
  }

  // With a boundary, stop at that element instead of reading colours from
  // ancestors that are not drawn behind it (used for fullscreen elements).
  function colorAtPoint(x, y, boundary = null) {
    let element;

    try {
      element = document.elementFromPoint(x, y);
    } catch {
      return null;
    }

    // Hosts whose shadow root was already entered. Walking up from inside a
    // shadow root comes back to its host; entering it again would loop
    // forever (this froze pages built from web components). The step limit
    // is a second safety net.
    const entered = new Set();

    for (let steps = 0; element && steps < 512; steps += 1) {
      try {
        if (element.shadowRoot && !entered.has(element)) {
          entered.add(element);
          const inner = element.shadowRoot.elementFromPoint(x, y);
          if (inner && inner !== element && element.shadowRoot.contains(inner)) {
            element = inner;
            continue;
          }
        }

        const style = getComputedStyle(element);
        const color = parseColor(style.backgroundColor);
        if (color && color.a >= 0.8) {
          return color;
        }

        // A page can paint its surface with a gradient or image instead of a
        // plain colour. Treat that as "unknown" and keep walking up.
        if (style.backgroundImage && style.backgroundImage !== 'none') {
          return null;
        }
      } catch {
        // Ignore elements that disappear or are not styleable.
      }

      if (element === boundary) {
        return null;
      }

      const parent = element.parentElement;
      if (parent) {
        element = parent;
        continue;
      }

      const node = element.parentNode;
      element = node && node.host ? node.host : null;
    }

    return null;
  }

  function sampleViewport(boundary = null) {
    const width = Math.max(root().clientWidth || window.innerWidth || 1, 1);
    const height = Math.max(root().clientHeight || window.innerHeight || 1, 1);

    const points = [
      [0.5, 0.12],
      [0.2, 0.32],
      [0.8, 0.32],
      [0.15, 0.55],
      [0.85, 0.55],
      [0.5, 0.5],
      [0.2, 0.75],
      [0.8, 0.75],
      [0.5, 0.9]
    ];

    let dark = 0;
    let light = 0;

    for (const [xRatio, yRatio] of points) {
      const color = colorAtPoint(
        Math.min(width - 1, Math.round(width * xRatio)),
        Math.min(height - 1, Math.round(height * yRatio)),
        boundary
      );

      if (!color) {
        continue;
      }

      const luminance = relativeLuminance(color);
      if (luminance < 0.25) {
        dark += 1;
      } else if (luminance > 0.55) {
        light += 1;
      }
    }

    return { dark, light };
  }

  function pageLooksDark() {
    const html = document.documentElement;
    const htmlStyle = getComputedStyle(html);
    const htmlScheme = String(htmlStyle.colorScheme || '').toLowerCase();

    if (htmlScheme.includes('dark') && !htmlScheme.includes('light')) {
      return true;
    }

    const metaScheme = document.querySelector('meta[name="color-scheme"]');
    if (metaScheme) {
      const value = String(metaScheme.content || '').toLowerCase();
      if (value.includes('dark') && !value.includes('light')) {
        return true;
      }
    }

    if (explicitTheme() === 'dark') {
      return true;
    }

    const htmlColor = parseColor(htmlStyle.backgroundColor);
    if (htmlColor && htmlColor.a >= 0.8) {
      if (relativeLuminance(htmlColor) < 0.25) {
        return true;
      }
    }

    const body = document.body;
    if (body) {
      const bodyColor = parseColor(getComputedStyle(body).backgroundColor);
      if (bodyColor && bodyColor.a >= 0.8) {
        if (relativeLuminance(bodyColor) < 0.25) {
          return true;
        }
      }
    }

    // The surface colours above are often white even on a dark page, because
    // the dark background is painted by a wrapper element. Sample what is
    // actually on screen instead.
    const sample = sampleViewport();
    if (sample.dark === 0 && sample.light === 0) {
      // Nothing on screen has a solid colour yet: the page has not painted
      // its theme. The caller decides whether to wait or to assume light.
      return null;
    }
    return sample.dark >= 3 && sample.dark > sample.light;
  }

  function stopObservers() {
    if (themeObserver) {
      themeObserver.disconnect();
      themeObserver = null;
    }
    if (bgObserver) {
      bgObserver.disconnect();
      bgObserver = null;
    }
    bgJobs.length = 0;
    bgPending.clear();

    // A retired copy must not keep styling shadow roots.
    if (shadowSheet) {
      try {
        shadowSheet.replaceSync('');
      } catch {
        // Nothing more to undo.
      }
    }
  }

  // True while a stylesheet in the document is still downloading. Until it
  // arrives, the computed colours are the browser defaults (white), and a
  // dark page would be mistaken for a light one. After the load event every
  // stylesheet has either arrived or failed, so nothing counts as pending.
  function stylesheetsPending() {
    if (document.readyState === 'complete') {
      return false;
    }

    for (const link of document.querySelectorAll('link[rel~="stylesheet" i]')) {
      if (link.disabled || link.sheet) {
        continue;
      }

      const media = link.media;
      if (media && media !== 'all') {
        try {
          if (!window.matchMedia(media).matches) {
            continue;
          }
        } catch {
          continue;
        }
      }

      return true;
    }

    return false;
  }

  function evaluate(force = false) {
    if (retired()) {
      stopObservers();
      return;
    }

    if (!isTop || !initialized || !settingsLoaded) {
      return;
    }

    if (!enabled || isPaused()) {
      pageDark = null;
      setMode('off');
      return;
    }

    // While the page is still loading, wait for the body and the stylesheets
    // instead of judging the unstyled page. The boot deadline forces a
    // decision if this takes too long.
    if (!force && (!document.body || stylesheetsPending())) {
      if (document.readyState !== 'complete') {
        scheduleEvaluate(100);
        return;
      }
    }

    let result = null;
    try {
      result = pageLooksDark();
    } catch {
      // The page could not be inspected; decide below as for an unpainted page.
      result = null;
    }

    if (result === null && !force && document.readyState === 'loading') {
      // Nothing painted yet. Keep the boot screen up and look again.
      scheduleEvaluate(150);
      return;
    }

    // An unpainted page shows the browser's default white canvas, so treat
    // "unknown" as light and darken it.
    const dark = result === true;
    pageDark = dark;
    setMode(dark ? 'off' : 'dark');
  }

  // Background images (CSS background-image: url(...)) are inverted by the
  // overlay like everything else. Elements that only show an image (no text,
  // no media of their own) get marked so dark.css can undo the inversion,
  // the same way it does for <img>. Small images and SVGs are left inverted:
  // they are usually monochrome icons.
  function backgroundIsPhoto(element) {
    if (
      !(element instanceof HTMLElement) ||
      element === document.documentElement ||
      element === document.body
    ) {
      return false;
    }

    const image = getComputedStyle(element).backgroundImage;
    if (!image || image === 'none' || !image.includes('url(')) {
      return false;
    }

    if (/\.svg\b|data:image\/svg/i.test(image)) {
      return false;
    }

    if (element.offsetWidth < BG_MIN_SIZE || element.offsetHeight < BG_MIN_SIZE) {
      return false;
    }

    // A web component's content lives in its shadow root, which textContent
    // and querySelector do not see; it may well hold text.
    if (shadowRootOf(element)) {
      return false;
    }

    if (element.textContent.trim() !== '') {
      return false;
    }

    // Media inside already has its own inverse filter; a second one on the
    // container would invert it again.
    return !element.querySelector('img, video, picture, canvas, svg, iframe, input[type="image"]');
  }

  // The shadow root of an element, open or closed. Extensions may read closed
  // roots: Chrome through chrome.dom, Firefox through openOrClosedShadowRoot.
  // Closed roots are only looked for on custom elements (names with a dash),
  // which is where they are used in practice.
  function shadowRootOf(element) {
    if (element.shadowRoot) {
      return element.shadowRoot;
    }

    if (!element.localName.includes('-')) {
      return null;
    }

    try {
      if (chrome.dom && typeof chrome.dom.openOrClosedShadowRoot === 'function') {
        return chrome.dom.openOrClosedShadowRoot(element) || null;
      }
    } catch {
      // Fall through to the Firefox property.
    }

    try {
      return element.openOrClosedShadowRoot || null;
    } catch {
      return null;
    }
  }

  function getShadowSheet() {
    if (!shadowSheet) {
      shadowSheet = new CSSStyleSheet();
      updateShadowSheet();
    }
    return shadowSheet;
  }

  function updateShadowSheet() {
    if (!shadowSheet) {
      return;
    }

    try {
      shadowSheet.replaceSync(darkeningActive() && !retired() ? SHADOW_CSS : '');
    } catch {
      // Leave the sheet as it is.
    }
  }

  // Give a shadow root the shared sheet, watch it for changes, and scan it.
  // Adopted style sheets leave the component's own content untouched. A
  // component may replace its adoptedStyleSheets later; every scan that
  // passes its host checks the sheet again.
  function adoptShadowRoot(shadowRoot) {
    const sheet = getShadowSheet();

    try {
      const sheets = shadowRoot.adoptedStyleSheets;
      if (!Array.from(sheets).includes(sheet)) {
        shadowRoot.adoptedStyleSheets = [...sheets, sheet];
      }
    } catch {
      // Without adoptedStyleSheets the media inside stays inverted.
    }

    // Until the page watcher exists, do not count the root as watched: the
    // first full scan comes back to it.
    if (observedRoots.has(shadowRoot) || !bgObserver) {
      return;
    }

    try {
      bgObserver.observe(shadowRoot, BG_OBSERVE);
      observedRoots.add(shadowRoot);
    } catch {
      // The root's host was removed.
      return;
    }

    queueBackgroundScan(shadowRoot, true);
  }

  // Move the walker to the next element in its subtree, optionally skipping
  // the children of the current one.
  function advanceWalker(walker, skipChildren) {
    if (!skipChildren && walker.firstChild()) {
      return true;
    }

    for (;;) {
      if (walker.currentNode === walker.root) {
        return false;
      }
      if (walker.nextSibling()) {
        return true;
      }
      if (!walker.parentNode()) {
        return false;
      }
    }
  }

  // Each job scans one element, or one element and everything under it.
  function nextBackgroundJob() {
    if (bgJobs.length === 0 && bgPending.size > 0) {
      for (const [node, subtree] of bgPending) {
        if (node.isConnected) {
          bgJobs.push({
            walker: document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT),
            subtree
          });
        }
      }
      bgPending.clear();
    }

    return bgJobs[0] || null;
  }

  function runBackgroundScan() {
    bgTimer = 0;

    if (retired()) {
      stopObservers();
      return;
    }

    const deadline = performance.now() + BG_SLICE_MS;

    for (let job = nextBackgroundJob(); job; job = nextBackgroundJob()) {
      let more = true;

      while (more) {
        if (performance.now() > deadline) {
          scheduleBackgroundScan();
          return;
        }

        const element = job.walker.currentNode;
        let skip = false;

        // The job's root can be a shadow root rather than an element.
        try {
          if (element.nodeType !== Node.ELEMENT_NODE) {
            more = job.subtree && advanceWalker(job.walker, false);
            continue;
          }

          const shadowRoot = shadowRootOf(element);
          if (shadowRoot) {
            adoptShadowRoot(shadowRoot);
          }

          if (backgroundIsPhoto(element)) {
            if (!element.hasAttribute(BG_ATTR)) {
              element.setAttribute(BG_ATTR, '');
            }
            // The filter on this element already covers its children.
            skip = true;
          } else if (element.hasAttribute(BG_ATTR)) {
            // The image went away, or the element now holds text or media.
            element.removeAttribute(BG_ATTR);
            if (!job.subtree) {
              // Its children were never scanned while it was marked.
              queueBackgroundScan(element, true);
            }
          }
        } catch {
          // The element was removed or cannot be styled.
        }

        more = job.subtree && advanceWalker(job.walker, skip);
      }

      bgJobs.shift();
    }
  }

  function scheduleBackgroundScan() {
    if (!bgTimer) {
      bgTimer = window.setTimeout(runBackgroundScan, 200);
    }
  }

  // Queue a node for scanning. With subtree false, only the node itself is
  // checked; a style change touches one element, a class change can restyle
  // everything under it through descendant selectors.
  function queueBackgroundScan(node, subtree = true) {
    if (!node) {
      return;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      // New text can turn an image-only element into one with text.
      node = node.parentElement;
      subtree = false;
    }

    if (!node || !node.isConnected) {
      return;
    }

    // A whole shadow root is scanned like an element's subtree.
    if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE && node.host) {
      bgPending.set(node, true);
      scheduleBackgroundScan();
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }

    // Inside a marked element the filter is already undone; re-check the
    // marked element instead, since the new content may disqualify it.
    const parent = node.parentElement;
    const marked = parent && parent.closest(`[${BG_ATTR}]`);
    if (marked) {
      node = marked;
      subtree = false;
    }

    bgPending.set(node, bgPending.get(node) || subtree);
    scheduleBackgroundScan();
  }

  function startBackgroundScan() {
    if (bgStarted || retired()) {
      return;
    }
    bgStarted = true;

    // Marks stay in place when the overlay is turned off; dark.css only acts
    // on them while the page is darkened.
    const start = () => {
      queueBackgroundScan(document.body || root());

      try {
        bgObserver = new MutationObserver((records) => {
          for (const record of records) {
            if (record.type === 'childList') {
              for (const node of record.addedNodes) {
                queueBackgroundScan(node, true);
              }
            } else if (record.type === 'attributes') {
              queueBackgroundScan(record.target, record.attributeName === 'class');
            }
          }
        });
        bgObserver.observe(root(), BG_OBSERVE);
      } catch {
        // Without the observer, only the initial scans run.
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }

    // Stylesheets that arrive late can add background images to elements
    // that were scanned already.
    if (document.readyState !== 'complete') {
      window.addEventListener('load', () => queueBackgroundScan(document.body), {
        once: true
      });
    }
  }

  // Fullscreen elements are drawn above the overlay, so they keep the page's
  // original (light) colours. A light fullscreen element that is not a video
  // player gets marked so dark.css inverts it like the rest of the page.
  // Players are left alone: their controls are designed to sit on the video.
  function darkeningActive() {
    const el = root();
    return Boolean(el) && (isTop ? mode === 'dark' : el.hasAttribute(MEDIA_ATTR));
  }

  function updateFullscreen() {
    if (retired()) {
      return;
    }

    if (fsMarked) {
      fsMarked.removeAttribute(FS_ATTR);
      fsMarked = null;
    }

    // document.fullscreenElement is the outermost host when the fullscreen
    // element sits inside a web component; follow it into the shadow roots.
    let target = document.fullscreenElement;
    for (let depth = 0; target && depth < 32; depth += 1) {
      const shadowRoot = shadowRootOf(target);
      const inner = shadowRoot && shadowRoot.fullscreenElement;
      if (!inner || inner === target) {
        break;
      }
      target = inner;
    }

    if (!target || !darkeningActive()) {
      return;
    }

    // An iframe's own copy of this script handles its fullscreen content.
    if (/^(iframe|frame|video|img|canvas)$/.test(target.localName)) {
      return;
    }

    if (target.querySelector('video')) {
      return;
    }

    try {
      const sample = sampleViewport(target);
      if (sample.light > sample.dark) {
        target.setAttribute(FS_ATTR, '');
        fsMarked = target;
      }
    } catch {
      // Leave the element as it is.
    }
  }

  function scheduleFullscreenUpdate() {
    // Give the browser a moment to lay out the fullscreen element.
    window.setTimeout(updateFullscreen, 60);
  }

  function scheduleEvaluate(delay = 60) {
    if (!isTop || !initialized || !settingsLoaded) {
      return;
    }

    window.clearTimeout(evaluateTimer);
    evaluateTimer = window.setTimeout(() => evaluate(false), delay);
  }

  function startBootDeadline() {
    if (!isTop || bootDeadlineTimer) {
      return;
    }

    bootDeadlineTimer = window.setTimeout(() => {
      bootDeadlineTimer = 0;
      if (!bootWanted) {
        return;
      }

      // If the page is already showing a dark theme, reveal it right away.
      try {
        if (pageLooksDark() === true) {
          pageDark = true;
          setMode('off');
          return;
        }
      } catch {
        // Fall through to the forced check.
      }

      evaluate(true);
    }, 1500);
  }

  function scheduleSettleChecks() {
    if (!isTop) {
      return;
    }

    // A page can be white at document_start and paint its real, dark theme a
    // moment later. Re-check a few times while the page settles.
    for (const delay of [400, 900, 1800, 3500, 7000]) {
      window.setTimeout(() => {
        if (initialized && settingsLoaded) {
          scheduleEvaluate(0);
        }
      }, delay);
    }
  }

  function onSettingsChanged() {
    if (!settingsLoaded) {
      return;
    }

    if (isTop) {
      if (!enabled || isPaused()) {
        pageDark = null;
        setMode('off');
        return;
      }

      if (mode !== 'dark') {
        setBoot();
        startBootDeadline();
      }
      scheduleEvaluate(0);
    }
  }

  function readSettings() {
    let fallbackTimer = 0;

    const finish = (settings) => {
      if (fallbackTimer) {
        window.clearTimeout(fallbackTimer);
      }

      if (settingsLoaded) {
        return;
      }

      if (settings) {
        enabled = settings[GLOBAL_KEY] !== false;
        pausedSites = normalizePausedSites(settings[PAUSED_KEY]);
        theme = normalizeTheme(settings[THEME_KEY]);
      }

      settingsLoaded = true;
      onSettingsChanged();
    };

    fallbackTimer = window.setTimeout(() => finish(null), 1000);

    try {
      chrome.storage.local.get(
        {
          [GLOBAL_KEY]: true,
          [PAUSED_KEY]: {},
          [THEME_KEY]: DEFAULT_THEME
        },
        finish
      );
    } catch {
      finish(null);
    }
  }

  function installObservers() {
    if (!isTop) {
      return;
    }

    const evaluateSoon = () => scheduleEvaluate(220);
    const options = {
      attributes: true,
      attributeFilter: [
        'class',
        'style',
        'data-theme',
        'data-color-mode',
        'data-scheme',
        'data-bs-theme',
        'data-mode'
      ]
    };

    try {
      themeObserver = new MutationObserver(evaluateSoon);
      themeObserver.observe(document.documentElement, options);

      if (document.body) {
        themeObserver.observe(document.body, options);
      }
    } catch {
      // MutationObserver is optional; the timed checks remain.
    }

    const onReady = () => {
      if (themeObserver && document.body) {
        try {
          themeObserver.observe(document.body, options);
        } catch {
          // The body was replaced while loading.
        }
      }
      scheduleEvaluate(80);
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
    } else {
      onReady();
    }

    window.addEventListener('load', () => scheduleEvaluate(120), {
      once: true
    });
    window.addEventListener('pageshow', () => scheduleEvaluate(80));
    window.addEventListener('popstate', () => scheduleEvaluate(80));
    window.addEventListener('hashchange', () => scheduleEvaluate(80));

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        scheduleEvaluate(60);
      }
    });
  }

  function requestFrameState() {
    if (isTop) {
      return;
    }

    try {
      window.top.postMessage({ type: FRAME_HELLO }, '*');
    } catch {
      try {
        window.parent.postMessage({ type: FRAME_HELLO }, '*');
      } catch {
        // The frame is gone.
      }
    }
  }

  function initialize() {
    if (initialized) {
      return;
    }

    initialized = true;

    if (isTop) {
      if (bootWanted) {
        const el = root();
        if (el) {
          el.setAttribute(BOOT_ATTR, '');
        }
      }

      installObservers();
      startBootDeadline();
      scheduleSettleChecks();
      onSettingsChanged();
    } else {
      requestFrameState();
      window.addEventListener('load', requestFrameState, { once: true });
    }
  }

  function whenRoot(callback) {
    if (root()) {
      callback();
      return;
    }

    const observer = new MutationObserver(() => {
      if (root()) {
        observer.disconnect();
        callback();
      }
    });

    observer.observe(document, { childList: true, subtree: true });
  }

  window.addEventListener('message', (event) => {
    const data = event.data;
    if (retired() || !data || typeof data !== 'object') {
      return;
    }

    // Only the parent frame may tell this frame which mode is active.
    // Otherwise any page could flip the media inversion in its frames.
    if (data.type === FRAME_STATE && !isTop && event.source === window.parent) {
      const nextMode = data.mode === 'dark' ? 'dark' : 'off';
      const nextTheme = normalizeTheme(data.theme);
      setMediaMode(nextMode, nextTheme);
      relayToChildren(nextMode, nextTheme);
      return;
    }

    if (data.type === FRAME_HELLO && isTop) {
      try {
        event.source.postMessage({ type: FRAME_STATE, mode, theme }, '*');
      } catch {
        // The requesting frame was removed.
      }
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (retired() || !message || message.type !== GET_STATE) {
      return;
    }

    sendResponse({
      host: siteKey,
      enabled,
      paused: isPaused(),
      dark: mode === 'dark',
      theme,
      pageDark
    });
  });

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || retired()) {
        return;
      }

      let changed = false;

      if (changes[GLOBAL_KEY]) {
        enabled = changes[GLOBAL_KEY].newValue !== false;
        changed = true;
      }

      if (changes[PAUSED_KEY]) {
        pausedSites = normalizePausedSites(changes[PAUSED_KEY].newValue);
        changed = true;
      }

      if (changes[THEME_KEY]) {
        theme = normalizeTheme(changes[THEME_KEY].newValue);
        changed = true;
      }

      if (changed) {
        onSettingsChanged();
      }
    });
  } catch {
    // If the extension context is invalidated, keep the current appearance.
  }

  document.addEventListener('fullscreenchange', scheduleFullscreenUpdate);

  // New shadow roots, announced by shadow-hook.js. The component usually
  // sets its own adoptedStyleSheets right after attachShadow returns, so add
  // the shared sheet after that, in a microtask.
  document.addEventListener(
    SHADOW_EVENT,
    (event) => {
      if (!bgStarted || retired()) {
        // Before the first darkening, the initial scan finds every root.
        return;
      }

      const host = event.composedPath()[0];
      if (!host || host.nodeType !== Node.ELEMENT_NODE) {
        return;
      }

      queueMicrotask(() => {
        const shadowRoot = shadowRootOf(host);
        if (shadowRoot) {
          adoptShadowRoot(shadowRoot);
        }
      });
    },
    true
  );

  whenRoot(initialize);
  readSettings();
})();
