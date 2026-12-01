import { buildFilename, resolvePinterestUrl, validatePinterestUrl } from "./lib/pinterest.js";

const MENU_ID = "pinfetch-save-original";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Save original with PinFetch",
      contexts: ["link", "image", "video", "page"],
      documentUrlPatterns: ["https://*.pinterest.com/*", "https://pin.it/*"],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID) return;

  const candidate =
    [info.srcUrl, info.linkUrl, info.pageUrl, tab?.url].find(
      (u) => u && validatePinterestUrl(u).ok,
    ) ?? null;

  if (!candidate) return;

  try {
    const items = await resolvePinterestUrl(candidate);
    const first = items[0];
    const variant = first?.variants?.[0];
    if (!variant?.url) return;

    const filename = buildFilename(
      first.title,
      variant.url,
      first.kind,
      variant.isOriginal,
      variant.width,
      variant.height,
    );

    chrome.downloads.download({
      url: variant.url,
      filename,
      saveAs: false,
    });
  } catch {
    // Silent fallback: user can open the popup for interactive details.
  }
});
