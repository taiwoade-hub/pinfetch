import {
  buildFilename,
  formatBytes,
  formatDuration,
  resolvePinterestUrl,
  validatePinterestUrl,
} from "./lib/pinterest.js";

const form = document.getElementById("fetch-form");
const urlInput = document.getElementById("url-input");
const pasteBtn = document.getElementById("paste-btn");
const fetchBtn = document.getElementById("fetch-btn");
const errorBox = document.getElementById("error-box");
const loadingBox = document.getElementById("loading-box");
const emptyBox = document.getElementById("empty-box");
const resultBox = document.getElementById("result-box");
const mediaBadge = document.getElementById("media-badge");
const previewImg = document.getElementById("preview-img");
const previewVideo = document.getElementById("preview-video");
const batchStrip = document.getElementById("batch-strip");
const filenameLabel = document.getElementById("filename-label");
const metaSpecs = document.getElementById("meta-specs");
const variantsList = document.getElementById("variants-list");
const downloadBtn = document.getElementById("download-btn");

let items = [];
let activeIdx = 0;
let selectedVariantIdx = 0;

function setView(state, message = "") {
  errorBox.classList.toggle("hidden", state !== "error");
  loadingBox.classList.toggle("hidden", state !== "loading");
  emptyBox.classList.toggle("hidden", state !== "empty");
  resultBox.classList.toggle("hidden", state !== "result");
  if (state === "error") {
    errorBox.textContent = message;
  }
  fetchBtn.disabled = state === "loading";
}

function renderActiveItem() {
  const item = items[activeIdx];
  if (!item) return;
  const variant = item.variants[selectedVariantIdx] ?? item.variants[0];
  if (!variant) return;

  const filename = buildFilename(
    item.title,
    variant.url,
    item.kind,
    variant.isOriginal,
    variant.width,
    variant.height,
  );
  const ext = filename.split(".").pop()?.toUpperCase() ?? "";

  mediaBadge.textContent = item.kind === "video" ? "VIDEO · MP4" : ext;
  filenameLabel.textContent = filename;
  filenameLabel.title = filename;

  const specs = [
    variant.width && variant.height ? `${variant.width}×${variant.height}` : null,
    formatBytes(variant.sizeBytes),
    item.kind === "video" ? formatDuration(item.durationSeconds) : null,
  ].filter(Boolean);
  metaSpecs.textContent = specs.join(" · ") || "Original";

  if (item.kind === "video") {
    previewImg.classList.add("hidden");
    previewVideo.classList.remove("hidden");
    previewVideo.src = variant.url;
    if (item.posterUrl) previewVideo.poster = item.posterUrl;
  } else {
    previewVideo.pause();
    previewVideo.removeAttribute("src");
    previewVideo.classList.add("hidden");
    previewImg.classList.remove("hidden");
    previewImg.src = variant.url;
  }

  // Batch strip for multi-page Pins
  batchStrip.innerHTML = "";
  if (items.length > 1) {
    batchStrip.classList.remove("hidden");
    items.forEach((candidate, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `batch-thumb ${idx === activeIdx ? "active" : ""}`;
      const thumbUrl = candidate.posterUrl || candidate.variants[0]?.url;
      if (thumbUrl) {
        const img = document.createElement("img");
        img.src = thumbUrl;
        img.alt = "";
        btn.appendChild(img);
      }
      btn.addEventListener("click", () => {
        activeIdx = idx;
        selectedVariantIdx = 0;
        renderActiveItem();
      });
      batchStrip.appendChild(btn);
    });
  } else {
    batchStrip.classList.add("hidden");
  }

  // Quality selector pills
  variantsList.innerHTML = "";
  if (item.variants.length > 1) {
    variantsList.classList.remove("hidden");
    item.variants.forEach((v, idx) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = `variant-pill ${idx === selectedVariantIdx ? "active" : ""}`;

      const name = document.createElement("span");
      name.textContent = v.label;

      const size = document.createElement("span");
      size.className = "variant-size";
      size.textContent = formatBytes(v.sizeBytes) ?? (v.width ? `${v.width}px` : "");

      pill.append(name, size);
      pill.addEventListener("click", () => {
        selectedVariantIdx = idx;
        renderActiveItem();
      });
      variantsList.appendChild(pill);
    });
  } else {
    variantsList.classList.add("hidden");
  }

  downloadBtn.classList.remove("saved");
  downloadBtn.textContent = `Download ${item.kind === "video" ? "video" : ext === "GIF" ? "GIF" : "image"}`;
}

async function handleResolve(rawUrl) {
  const check = validatePinterestUrl(rawUrl);
  if (!check.ok) {
    setView("error", check.error);
    return;
  }

  setView("loading");
  try {
    items = await resolvePinterestUrl(rawUrl);
    activeIdx = 0;
    selectedVariantIdx = 0;
    setView("result");
    renderActiveItem();
  } catch (err) {
    setView("error", err instanceof Error ? err.message : "Failed to resolve media.");
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  void handleResolve(urlInput.value);
});

pasteBtn.addEventListener("click", async () => {
  try {
    const text = (await navigator.clipboard.readText()).trim();
    if (!text) return;
    urlInput.value = text;
    if (validatePinterestUrl(text).ok) {
      void handleResolve(text);
    }
  } catch {
    urlInput.focus();
  }
});

downloadBtn.addEventListener("click", () => {
  const item = items[activeIdx];
  const variant = item?.variants[selectedVariantIdx] ?? item?.variants[0];
  if (!item || !variant?.url) return;

  const filename = buildFilename(
    item.title,
    variant.url,
    item.kind,
    variant.isOriginal,
    variant.width,
    variant.height,
  );

  chrome.downloads.download(
    { url: variant.url, filename, saveAs: false },
    () => {
      downloadBtn.classList.add("saved");
      downloadBtn.textContent = "Saved to Downloads ✓";
      window.setTimeout(() => {
        downloadBtn.classList.remove("saved");
        downloadBtn.textContent = `Download ${item.kind === "video" ? "video" : "image"}`;
      }, 1800);
    },
  );
});

// Auto-detect active Pinterest tab on popup open.
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const activeUrl = tabs?.[0]?.url;
  if (activeUrl && validatePinterestUrl(activeUrl).ok) {
    urlInput.value = activeUrl;
    void handleResolve(activeUrl);
  } else {
    setView("empty");
  }
});
