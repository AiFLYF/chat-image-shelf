# ChatImageShelf

[![Verify](https://github.com/AiFLYF/chat-image-shelf/actions/workflows/verify.yml/badge.svg)](https://github.com/AiFLYF/chat-image-shelf/actions/workflows/verify.yml)
[![Release](https://img.shields.io/github/v/release/AiFLYF/chat-image-shelf?include_prereleases&sort=semver)](https://github.com/AiFLYF/chat-image-shelf/releases/latest)
[![License: MIT](https://img.shields.io/github/license/AiFLYF/chat-image-shelf)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)](extension/manifest.json)

[中文文档](README.md)

A Manifest V3 extension for desktop Chrome and Edge. Open the sidebar alongside a ChatGPT or Gemini conversation to collect generated originals, preview them, and download individual images or a ZIP archive.

<p align="center">
  <img src="docs/images/panel-en.png" width="420" alt="ChatImageShelf sidebar: collection metrics and conversation gallery (demo data)">
</p>

**Release status: public beta.** Automated tests cover core gallery, download and packaging workflows. Site layouts change, so test both services with signed-in browser sessions before a stable release.

## Features

- Scan the current conversation and the history loaded while scrolling, with extra time for images to appear on slow connections. ChatGPT supports multi-image groups and manual image selection.
- Save a checkpoint for each image, pause collection, retry failed items, or stop and clear the current conversation’s cache. Set a maximum of 1–10 attempts per image in the sidebar. The default is 3, and 5 is recommended for slow connections.
- Preview images in the gallery and see their resolution, format, and size. Older cached images gain resolution information as they are viewed.
- Deduplicate byte-identical images within each conversation using SHA-256.
- Download individual originals or build ZIP archives in a worker. Archive parts are bounded to 512 MiB of image data or 10,000 images, with a 64 MiB limit per image.

## Install and use

Use a recent desktop Chrome or Edge. The declared minimum Chromium version is 120.

1. Extract the source repository or the browser installation ZIP.
2. Open `chrome://extensions` or `edge://extensions` and enable Developer mode.
3. Select **Load unpacked**. Choose `extension/` from the repository, or the installation folder containing `manifest.json`.
4. Open a specific ChatGPT or Gemini conversation. Click the extension icon, then **Start collecting** in the sidebar.
5. Download images individually, or choose **Export ZIP** after a scan finishes or is paused.

English browser locales start in English. Other locales fall back to Simplified Chinese. Choose **Browser default**, **中文**, or **English** at the top of the sidebar. The selected preference is remembered in your browser profile.

For upgrades, replace the contents of the original extension folder and click **Reload** to preserve the extension identity and its cache. See the [usage guide](docs/USAGE.en.md).

## Privacy and permissions

Images, conversation identifiers, and task records are stored in the browser’s local extension database. The extension has no telemetry, upload service, or remote code dependency. Originals are requested from the signed-in site.

| Permission | Purpose |
| --- | --- |
| `sidePanel` | Display the workspace next to the conversation |
| `scripting` | Run the site adapter when collection starts |
| `downloads` | Save original images and ZIP files |
| `unlimitedStorage` | Cache originals and checkpoints for larger collections |
| ChatGPT and Gemini host access | Identify the conversation and use the site’s save flow |

## Develop, test, and package

Running the extension, the unit tests, and packaging requires only Node.js 22 and Python 3, using built-in modules with no third-party dependencies.

```bash
node --test "tests/*.test.cjs"
python3 scripts/package.py   # On Windows use python or py -3
```

Optional ESLint checks and a real-Chromium layout test are provided through npm dev dependencies (they do not affect the extension runtime):

```bash
npm ci
npm run lint
npx playwright-core install chromium   # only needed for the layout test
npm run layout
node scripts/screenshot.cjs            # regenerate product screenshots (uses local Chrome/Edge)
```

The browser ZIP is written to `dist/`. On pushes and pull requests GitHub Actions runs lint, unit tests, and packaging, plus the layout test in a separate job.

### Automated releases

Pushing a `v*` tag triggers the `Release` workflow: it lints, tests, packages, and creates a GitHub Release with the installation ZIP attached (preferring the matching CHANGELOG section as notes). Tags containing a `-` suffix (e.g. `v1.4.0-beta.1`) are marked as pre-releases. After committing, publishing a new version is just:

```bash
git tag v1.3.3 && git push origin v1.3.3
```

Signed-in browser acceptance should still follow the [release checklist](docs/RELEASE-CHECKLIST.en.md); use a pre-release tag until acceptance is complete.

| Path | Contents |
| --- | --- |
| `extension/` | Unpacked browser extension and localized assets |
| `tests/` | Automated regression tests |
| `scripts/package.py` | Validation and browser ZIP build |
| `docs/` | Usage guides and release checklists |

## Known limits and issues

Automatic collection targets generated images. It excludes shared conversation pages, user-uploaded attachments, and history that the site has not loaded. If ChatGPT returns zero images, try **Pick image**. When filing an issue, include browser and extension versions, site, sidebar status, and reproduction steps, with private conversation information removed.

## License

This project is licensed under the [MIT License](LICENSE). The extension has not been distributed through browser stores.
