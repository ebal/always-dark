'use strict';

const globalToggle = document.getElementById('global-toggle');
const siteToggle = document.getElementById('site-toggle');
const siteHost = document.getElementById('site-host');
const status = document.getElementById('status');
const themeInputs = document.querySelectorAll('input[name="theme"]');

const DEFAULT_ENABLED = true;
const DEFAULT_THEME = 'dark';

// Keep in step with THEMES in content.js and the themes in dark.css.
const THEME_NAMES = {
  dark: 'Dark',
  dim: 'Dim',
  black: 'Black',
  warm: 'Warm',
  sepia: 'Sepia paper',
  'tokyo-night': 'Tokyo Night',
  catppuccin: 'Catppuccin',
  nord: 'Nord',
  dracula: 'Dracula',
  gruvbox: 'Gruvbox',
  solarized: 'Solarized',
  latte: 'Catppuccin Latte',
  'rose-pine-dawn': 'Rosé Pine Dawn',
  mint: 'Mint',
  lavender: 'Lavender',
  peach: 'Peach',
  sky: 'Sky'
};

let currentTheme = DEFAULT_THEME;

let activeTabId = null;
let currentHost = null;
let currentState = null;

function normalizePausedSites(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizeTheme(value) {
  return Object.hasOwn(THEME_NAMES, value) ? value : DEFAULT_THEME;
}

async function readSettings() {
  const settings = await chrome.storage.local.get({
    enabled: DEFAULT_ENABLED,
    pausedSites: {},
    theme: DEFAULT_THEME
  });

  return {
    enabled: settings.enabled !== false,
    pausedSites: normalizePausedSites(settings.pausedSites),
    theme: normalizeTheme(settings.theme)
  };
}

async function writeSettings(patch) {
  await chrome.storage.local.set(patch);
}

function renderStatus() {
  status.dataset.tone = 'muted';

  if (!currentState) {
    status.textContent =
      'The browser blocks extensions on this page. Open a normal website to use Always Dark.';
    status.dataset.tone = 'warn';
    return;
  }

  if (!currentState.enabled) {
    status.textContent = 'Off everywhere. Pages keep their own appearance.';
    return;
  }

  if (currentState.paused) {
    status.textContent = 'Paused here. This site keeps its own appearance.';
    return;
  }

  if (currentState.pageDark) {
    status.textContent = 'This page already has a dark theme. Leaving it alone.';
    return;
  }

  const themeName = THEME_NAMES[currentTheme];

  if (currentState.dark) {
    status.textContent = `Applying the ${themeName} theme to this page.`;
    status.dataset.tone = 'active';
    return;
  }

  status.textContent = `Ready. Light pages will get the ${themeName} theme; dark pages will be left alone.`;
}

// The theme can be chosen on any tab, even one the browser blocks.
function renderTheme() {
  for (const input of themeInputs) {
    input.checked = input.value === currentTheme;
  }
}

function renderControls() {
  if (!currentState) {
    siteToggle.disabled = true;
    siteHost.textContent = 'Not available on this page';
    return;
  }

  globalToggle.checked = currentState.enabled;
  siteToggle.checked = currentState.paused;
  siteToggle.disabled = !currentState.host;
  if (currentState.host === 'file://') {
    siteHost.textContent = 'Local files';
  } else {
    siteHost.textContent = currentState.host || 'Not available on this page';
  }
}

function applyState(state) {
  currentState = state;
  renderControls();
  renderStatus();
}

async function getTabState(tabId) {
  if (typeof tabId !== 'number') {
    return null;
  }

  try {
    return await chrome.tabs.sendMessage(
      tabId,
      { type: 'always-dark:get-state' },
      { frameId: 0 }
    );
  } catch {
    return null;
  }
}

async function ensureInjected(tabId) {
  if (typeof tabId !== 'number') {
    return false;
  }

  try {
    // activeTab is granted when the toolbar button is clicked, so the popup
    // can bring the content script to tabs that were already open before the
    // extension was installed or reloaded.
    //
    // A copy that is still running would have answered getTabState, so any
    // copy left in the page is orphaned. Clear its guard flag so the fresh
    // copy starts instead of returning early.
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        window.__alwaysDarkContentLoaded = false;
      }
    });
    // The shadow root announcer runs in the page's own world. It is optional:
    // without it, shadow roots are still found by scanning the page.
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['shadow-hook.js'],
        world: 'MAIN'
      });
    } catch {
      // Older browsers cannot inject into the page's world.
    }
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: ['dark.css']
    });
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    });
    return true;
  } catch {
    return false;
  }
}

async function load() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = tab?.id ?? null;

  const settings = await readSettings();
  currentTheme = settings.theme;
  renderTheme();

  let state = await getTabState(activeTabId);

  if (!state) {
    const injected = await ensureInjected(activeTabId);
    if (injected) {
      // Let the freshly injected script read its settings and inspect the
      // page before asking it for a status.
      await new Promise((resolve) => window.setTimeout(resolve, 300));
      state = await getTabState(activeTabId);
    }
  }

  if (state) {
    currentHost = state.host || null;
    applyState({
      ...state,
      enabled: settings.enabled,
      paused: Boolean(currentHost && settings.pausedSites[currentHost])
    });
  } else {
    currentHost = null;
    globalToggle.checked = settings.enabled;
    applyState(null);
  }
}

globalToggle.addEventListener('change', async () => {
  const enabled = globalToggle.checked;
  await writeSettings({ enabled });

  if (currentState) {
    currentState = { ...currentState, enabled };
    renderControls();
    renderStatus();
  } else {
    renderStatus();
  }
});

for (const input of themeInputs) {
  input.addEventListener('change', async () => {
    if (!input.checked) {
      return;
    }

    currentTheme = normalizeTheme(input.value);
    await writeSettings({ theme: currentTheme });
    renderStatus();
  });
}

siteToggle.addEventListener('change', async () => {
  if (!currentHost) {
    return;
  }

  const settings = await readSettings();
  const pausedSites = { ...settings.pausedSites };

  if (siteToggle.checked) {
    pausedSites[currentHost] = true;
  } else {
    delete pausedSites[currentHost];
  }

  await writeSettings({ pausedSites });

  if (currentState) {
    currentState = { ...currentState, paused: siteToggle.checked };
    renderControls();
    renderStatus();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') {
    return;
  }

  if (changes.enabled) {
    const enabled = changes.enabled.newValue !== false;
    globalToggle.checked = enabled;
    if (currentState) {
      currentState = { ...currentState, enabled };
    }
    renderStatus();
  }

  if (changes.theme) {
    currentTheme = normalizeTheme(changes.theme.newValue);
    renderTheme();
    renderStatus();
  }

  if (changes.pausedSites) {
    const pausedSites = normalizePausedSites(changes.pausedSites.newValue);
    if (currentState) {
      currentState = {
        ...currentState,
        paused: Boolean(currentHost && pausedSites[currentHost])
      };
    }
    renderControls();
    renderStatus();
  }
});

void load();
