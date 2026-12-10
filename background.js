'use strict';

const DEFAULT_ENABLED = true;
const DEFAULT_THEME = 'dark';
const BADGE_BACKGROUND = '#4a4a4a';

async function readSettings() {
  const settings = await chrome.storage.local.get({
    enabled: DEFAULT_ENABLED,
    pausedSites: {}
  });

  return {
    enabled: settings.enabled !== false,
    pausedSites:
      settings.pausedSites &&
      typeof settings.pausedSites === 'object' &&
      !Array.isArray(settings.pausedSites)
        ? settings.pausedSites
        : {}
  };
}

async function updateBadge() {
  try {
    const { enabled } = await readSettings();
    await chrome.action.setBadgeBackgroundColor({ color: BADGE_BACKGROUND });
    await chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
    await chrome.action.setTitle({
      title: enabled
        ? 'Always Dark — on (Alt+Shift+D to toggle)'
        : 'Always Dark — off (Alt+Shift+D to toggle)'
    });
  } catch {
    // The service worker may be shutting down; the next event will retry.
  }
}

async function setEnabled(enabled) {
  await chrome.storage.local.set({ enabled });
  await updateBadge();
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await chrome.storage.local.get(['enabled', 'pausedSites', 'theme']);
  const patch = {};

  if (typeof settings.enabled !== 'boolean') {
    patch.enabled = DEFAULT_ENABLED;
  }

  if (typeof settings.theme !== 'string') {
    patch.theme = DEFAULT_THEME;
  }

  if (
    !settings.pausedSites ||
    typeof settings.pausedSites !== 'object' ||
    Array.isArray(settings.pausedSites)
  ) {
    patch.pausedSites = {};
  }

  if (Object.keys(patch).length > 0) {
    await chrome.storage.local.set(patch);
  }

  await updateBadge();
});

chrome.runtime.onStartup.addListener(updateBadge);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.enabled) {
    void updateBadge();
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-global') {
    return;
  }

  const { enabled } = await readSettings();
  await setEnabled(!enabled);
});

void updateBadge();
