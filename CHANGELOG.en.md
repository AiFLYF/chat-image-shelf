# Changelog

[中文更新日志](CHANGELOG.md)

## 1.3.3

- Added a per-image limit of 1–10 attempts, with 3 recommended by default and 5 for slow connections.
- ChatGPT and Gemini start scanning and scrolling immediately, pick up late scroll containers, and recheck for late images in the conversation history.
- ChatGPT galleries use the site's series download when available, file images by their filename numbers, and fetch missing or invalid images individually.
- The collector recognizes the updated ChatGPT viewer close button and returns to the latest message when collection started there.
- Fixed collection being marked as paused when the browser delays background timers.

## 1.3.2

- Fixed ZIP export failing at 10 or more images because of an undefined logging function.
- Fixed Gemini direct original-URL capture always failing due to variable shadowing, restoring the direct-link and resource-timing fallbacks.
- The clear dialog now closes on conversation switch and verifies its target, preventing accidental clearing of another conversation.
- The sidebar re-binds to the active tab automatically after a task finishes.
- Empty image data is recorded as a per-image failure with retries instead of aborting the whole scan.
- ZIP export skips images whose cache is missing and reports the count instead of failing entirely.
- The gallery is ordered by collection time; clearing also removes orphaned image blobs.
- TIFF originals are marked download-only to avoid futile preview attempts.
- ChatGPT cross-origin originals retry once with the signed-in session on 401/403.
- Unified the “Images” metric label and documented the Windows packaging command.
- Added regression tests for multi-entry ZIP (with CRC verification), empty-data failures, Gemini direct-URL capture, and TIFF gallery handling.
- Adopted the MIT license; initialized the git repository and configured the remote (not pushed yet).
- Removed the unreferenced `image-shelf.ico`.
- Added ESLint static checks (no-undef / no-shadow / no-use-before-define, etc.) and a CI layout-test job; dev dependencies are managed via npm while the extension runtime stays dependency-free.
- Pinned GitHub Actions to commit SHAs; added `.gitattributes` to normalize line endings to LF.
- Added a tag-driven `Release` workflow: pushing a `v*` tag automatically lints, tests, packages, and publishes a GitHub Release with the installation ZIP.

## 1.3.1

- Unified the display name as “图拾 · ChatImageShelf.”
- Reflowed the sidebar header to keep language and clear controls visible at narrow widths.

## 1.3.0

- Named the project ChatImageShelf (图拾).
- Added English and Simplified Chinese sidebar localization, browser-locale detection, and a persistent language selector.
- Added English README, usage guide, and release checklist.

## 1.2.3

- Prepared the source repository, automated tests, packaging script, GitHub Actions workflow, and release checklist.
- Kept download object URLs alive until browser downloads complete or are interrupted.
- Carried forward original-image dimensions, on-demand thumbnails, deduplication, and checkpoints from 1.2.2.
