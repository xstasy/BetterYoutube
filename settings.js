// Shared by the popup, the isolated YouTube scripts, and the extension worker.
globalThis.BYT = (() => {
  const defaults = Object.freeze({
    expandSubscriptions: true,
    hideShorts: true,
    hidePlayables: true,
    maxColumns: 6,
    theatreMode: false,
    cleanLinks: true,
    sponsorBlock: false,
    returnDislikes: false,
  });
  const origins = Object.freeze({
    sponsorBlock: "https://sponsor.ajay.app/*",
    returnDislikes: "https://returnyoutubedislikeapi.com/*",
  });

  async function readSettings() {
    const settings = await chrome.storage.local.get(defaults);
    for (const [key, fallback] of Object.entries(defaults)) {
      const value = settings[key];
      const valid = key === "maxColumns"
        ? value === 0 || (Number.isInteger(value) && value >= 3 && value <= 12)
        : typeof value === "boolean";
      if (!valid) settings[key] = fallback;
    }
    return settings;
  }

  function onSettingsChanged(callback) {
    const listener = (changes) => {
      if (Object.keys(changes).some(key => Object.hasOwn(defaults, key))) {
        readSettings().then(callback);
      }
    };
    chrome.storage.local.onChanged.addListener(listener);
    return () => chrome.storage.local.onChanged.removeListener(listener);
  }

  return { defaults, origins, readSettings, onSettingsChanged };
})();
