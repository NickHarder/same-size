/**
 * The service worker: it opens the welcome page once, when Same Size is first installed.
 */
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
  }
});
