```text
██████╗ ██╗███╗   ██╗███████╗███████╗████████╗ ██████╗██╗  ██╗
██╔══██╗██║████╗  ██║██╔════╝██╔════╝╚══██╔══╝██╔════╝██║  ██║
██████╔╝██║██╔██╗ ██║█████╗  █████╗     ██║   ██║     ███████║
██╔═══╝ ██║██║╚██╗██║██╔══╝  ██╔══╝     ██║   ██║     ██╔══██║
██║     ██║██║ ╚████║██║     ███████╗   ██║   ╚██████╗██║  ██║
╚═╝     ╚═╝╚═╝  ╚═══╝╚═╝     ╚══════╝   ╚═╝    ╚═════╝╚═╝  ╚═╝
```

# pinfetch

A clean, fast, local-first Pinterest image, GIF, and MP4 video downloader built with Next.js, TypeScript, Tailwind CSS, and Bun.

## Preview

| Home | Video & Media Inspector |
| :---: | :---: |
| ![PinFetch Home](docs/home.jpg) | ![PinFetch Preview](docs/preview.jpg) |

## Features

- Resolves `pin.it` short links, `pinterest.com` Pin / Idea / Carousel pages, and direct `i.pinimg.com` / `v*.pinimg.com` CDN URLs.
- Streams original-quality images, animated GIFs, and MP4 videos without re-encoding or watermarks.
- Drag-and-drop or paste links and local media files with live preview, quality selection, and local IndexedDB download history.
- Crisp flat UI with dark/light theme support and a thumb-zone mobile dock.

## Getting Started

### Web App

```bash
bun install
bun run dev
```

Open [http://localhost:3100](http://localhost:3100) in your browser.

### Chrome Extension (Manifest V3)

The standalone Chrome extension lives in [`extension/`](extension/) and works directly in your browser with zero external server required.

1. Open `chrome://extensions` (or `brave://extensions`).
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select the `extension/` folder.
4. Click the **PinFetch** icon on any Pinterest Pin (or right-click any Pin → **Save original with PinFetch**).

## Scripts

```bash
bun run build   # Build production standalone bundle
bun run start   # Start production server on port 3100
bun run lint    # Run ESLint
bun test        # Run unit & live link resolution tests
```
