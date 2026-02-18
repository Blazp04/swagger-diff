// Background service worker – handles extension icon click
// When the user clicks the extension icon, inject content.js into the active tab.
// This covers pages where the URL didn't match the content_scripts patterns,
// or where Chrome withheld automatic injection until the user grants access.

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;

  try {
    // Check if content script is already injected
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => !!document.getElementById('swagger-diff-root'),
    });

    const alreadyInjected = results?.[0]?.result;

    if (alreadyInjected) {
      // Toggle visibility if already injected
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const root = document.getElementById('swagger-diff-root');
          if (root) {
            root.style.display = root.style.display === 'none' ? '' : 'none';
          }
        },
      });
    } else {
      // Inject the content script
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
    }
  } catch (err) {
    console.error('Swagger Diff: Failed to inject content script', err);
  }
});
