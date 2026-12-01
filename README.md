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

```bash
bun install
bun run dev
```

Open [http://localhost:3100](http://localhost:3100) in your browser.

## Scripts

```bash
bun run build   # Build production standalone bundle
bun run start   # Start production server on port 3100
bun run lint    # Run ESLint
bun test        # Run unit & live link resolution tests
```
