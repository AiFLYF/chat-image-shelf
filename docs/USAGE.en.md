# ChatImageShelf usage guide

[中文使用说明](USAGE.md)

## Install or upgrade

See the [installation instructions](../README.en.md#install-and-use). When upgrading, replace files in the original unpacked folder and reload the extension to preserve its cache.

## Language

Choose **Browser default**, **中文**, or **English** at the top of the sidebar. Browser locales beginning with `en` start in English. Other locales start in Simplified Chinese. The manual setting takes effect immediately and is saved in your current browser profile.

## Collect and download

- Select **Start collecting** to scan the conversation. Leave the conversation and sidebar open while collecting. If automatic detection misses a ChatGPT image, choose **Pick image** and click the generated image in the conversation.
- **Pause and keep** stores your progress. Resuming skips committed images, and **Retry failed** targets previously recorded failures.
- Set **Max attempts per image** to 1–10, including the first try. Use the default of 3 for typical connections or choose 5 for slow connections. The browser remembers this setting for the next scan or retry. Collection moves on when an image runs out of attempts.
- If no images are detected at startup, the extension waits up to 15 seconds before scrolling through the history. It also allows extra time for older images to load at the top of the conversation.
- Click a gallery image to preview it. **Download original** saves the individual image without converting its bytes. Format, size, and original dimensions appear when available.
- **Export ZIP** is available when collection has ended or paused. Each part contains up to 512 MiB of image data or 10,000 images. Images identical at the byte level are stored once per conversation. If a cached original is missing, export skips it and reports how many were skipped.
- TIFF originals can be downloaded and archived, but browsers generally cannot preview them; the gallery marks them as download-only.
- **Clear** deletes the current conversation’s cached images, failures, and checkpoints. During collection, **Stop and clear** stops the task before deleting them. Files already downloaded to your device are retained.

The extension uses the site’s own download flow. Image availability depends on the site’s layout and the history it has loaded. Data is cached locally in your browser profile.
