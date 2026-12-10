import js from '@eslint/js';
import globals from 'globals';

const rules = {
  ...js.configs.recommended.rules,
  'no-undef': 'error',
  'no-shadow': 'error',
  'no-use-before-define': ['error', { functions: false, classes: true, variables: true }],
  'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-constant-condition': ['error', { checkLoops: false }]
};

const script = (files, extraGlobals, extraRules) => ({
  files,
  languageOptions: {
    ecmaVersion: 2024,
    sourceType: 'script',
    globals: { ...extraGlobals }
  },
  rules: { ...rules, ...extraRules }
});

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  // The side panel consumes helpers defined by the other <script> files.
  // `status` is a browser global that panel.js intentionally redefines.
  script(['extension/panel.js'], {
    ...globals.browser,
    ...globals.webextensions,
    status: 'off',
    ui: 'readonly',
    ImageGallery: 'readonly',
    listRecords: 'readonly',
    saveImage: 'readonly',
    readImage: 'readonly',
    saveFailure: 'readonly',
    clearArchive: 'readonly',
    saveImageDimensions: 'readonly',
    submitDownload: 'readonly'
  }),
  script(['extension/gallery.js'], { ...globals.browser, ui: 'readonly' }),
  script(['extension/database.js'], { ...globals.browser, imageFormat: 'readonly' }),
  script(['extension/downloads.js', 'extension/i18n.js', 'extension/format.js'],
    { ...globals.browser, ...globals.webextensions }),
  script(['extension/background.js'], { ...globals.serviceworker, ...globals.webextensions }),
  // Isolated-world bridge and MAIN-world adapters run in the page.
  script(['extension/bridge.js'], { ...globals.browser, ...globals.webextensions }),
  script(['extension/page-task.js', 'extension/chatgpt.js', 'extension/gemini.js'],
    { ...globals.browser }),
  script(['extension/zip.js'], { ...globals.worker }),
  script(['extension/zip-worker.js'], { ...globals.worker, makeZip: 'readonly' }),
  // Node-based unit tests.
  script(['tests/*.test.cjs'], { ...globals.node }),
  // The optional layout test drives a real browser but also uses Node APIs.
  script(['tests/sidebar-layout.browser.cjs'],
    { ...globals.node, ...globals.browser, chrome: 'readonly' }),
  script(['tests/chatgpt-gallery.browser.cjs', 'tests/gemini-scroll.browser.cjs'], { ...globals.node, ...globals.browser }),
  {
    files: ['eslint.config.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } },
    rules
  }
];
