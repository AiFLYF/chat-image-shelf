importScripts('zip.js');

self.onmessage = async ({ data: entries }) => {
  try {
    self.postMessage({ zip: await makeZip(entries) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
