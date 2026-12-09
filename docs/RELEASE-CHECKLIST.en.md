# Release checklist

[中文发布检查单](RELEASE-CHECKLIST.md)

## Automated checks

- [ ] Run `npm ci && npm run lint` (optional dev dependencies).
- [ ] Run `node --test "tests/*.test.cjs"` or `npm test`.
- [ ] Run `python3 scripts/package.py` (on Windows use `python` or `py -3`) and check that `manifest.json` is at the installation ZIP’s root.
- [ ] Confirm the manifest version and release tag agree.
- [ ] Check the public files for private conversations, downloaded user images, browser configuration, and credentials.

## Signed-in browser acceptance

Use test conversations. Record browser and extension versions and the result for each scenario.

| Scenario | Expected result |
| --- | --- |
| Chrome and Edge installation | Toolbar icon and sidebar open without startup errors |
| Localization | First launch follows the browser locale; manual selection applies immediately and survives reopening |
| ChatGPT | Automatic and manual collection retrieve originals while excluding user uploads |
| Gemini | Collection uses the site’s original-image controls |
| Single-image and ZIP downloads | Both open correctly, archive entries match the individual original bytes, and exports of 10+ images succeed |
| Gallery | Paging, dimensions, and duplicate counts work with larger conversations |
| Resume and retry | Pausing or closing preserves completed images, and failures can be retried |
| Clear and switch | Clearing affects only the current conversation and leaves already downloaded files intact |

Pushing a `v*` tag triggers the `Release` workflow, which lints, tests, packages, and publishes a GitHub Release with the installation ZIP attached; tags with a `-` suffix are automatically marked as pre-releases. While signed-in browser acceptance is incomplete, use a pre-release tag (e.g. `v1.3.3-beta.1`) and note the unverified scenarios. The workflow can also be re-run from the Actions page. Browser store distribution is a separate release step.

## Optional sidebar layout check

Run `npm ci` to install dev dependencies, then `npx playwright-core install chromium` to fetch the browser, then `npm run layout` (which runs `node tests/sidebar-layout.browser.cjs`). It renders the sidebar in Chromium with mocked extension APIs and checks narrow widths in both languages and color schemes. Set `CHAT_IMAGE_TEST_CHROMIUM` to use an existing Chromium executable. CI runs this test in a separate job.

The extension manager may show the service worker as inactive while idle. Check whether the toolbar button opens the sidebar and whether the extension manager reports a registration error.
