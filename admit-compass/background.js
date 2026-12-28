/*
 * background.js — opens the Collegibility app in a tab when the toolbar icon is clicked,
 * reusing the existing tab if it is still open. No network access, no host permissions.
 */
'use strict';

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('app.html');
  try {
    const { appTabId } = await chrome.storage.session.get('appTabId');
    if (appTabId != null) {
      const tab = await chrome.tabs.update(appTabId, { active: true });
      if (tab) { await chrome.windows.update(tab.windowId, { focused: true }); return; }
    }
  } catch (e) { /* tab was closed: fall through and open a new one */ }
  const tab = await chrome.tabs.create({ url });
  await chrome.storage.session.set({ appTabId: tab.id });
});
