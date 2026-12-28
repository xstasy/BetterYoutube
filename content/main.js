(() => {
  let settings;
  function apply(next) {
    settings = next;
    BYT.sharing.update(settings.cleanLinks);
    BYT.layout.update(settings);
    BYT.theatre.update(settings.theatreMode);
    BYT.community.update(settings);
  }

  // YouTube can replace a whole page without loading a new document.
  function navigationFinished() {
    if (settings && chrome.runtime.id) apply(settings);
  }
  document.addEventListener("yt-navigate-finish", navigationFinished);
  window.addEventListener("popstate", navigationFinished);
  window.addEventListener("pageshow", event => {
    if (event.persisted && chrome.runtime.id) BYT.readSettings().then(apply);
  });
  BYT.onSettingsChanged(apply);
  BYT.readSettings().then(initial => {
    if (!settings) apply(initial);
  });
})();
