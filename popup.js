(() => {
  const byId = (id) => document.getElementById(id);
  const settings = byId("settings");
  const details = byId("details");
  const info = byId("showInfo");
  const back = byId("back");
  const cancel = byId("cancelService");
  const enable = byId("enableService");
  const status = byId("status");
  let pendingService = null;

  function render(values) {
    for (const key of Object.keys(BYT.defaults)) {
      const control = byId(key);
      if (key === "maxColumns") {
        control.value = values[key];
        byId("gridHint").textContent = values[key] ? "Fewer on narrow screens" : "Use YouTube’s own layout";
      } else {
        control.checked = values[key];
      }
    }
    settings.disabled = false;
  }

  async function refresh() {
    try {
      render(await BYT.readSettings());
    } catch {
      settings.disabled = true;
      status.textContent = "Couldn’t load settings. Reopen the popup to try again.";
    }
  }

  function showDetails(service = null) {
    pendingService = service;
    status.textContent = "";
    for (const article of details.querySelectorAll("[data-service]")) {
      article.hidden = service !== null && article.dataset.service !== service.id;
    }
    byId("detailsTitle").textContent = service
      ? `Turn on ${byId(service.getAttribute("aria-labelledby")).textContent}?`
      : "Community services";
    byId("actions").hidden = !service;
    info.hidden = settings.hidden = true;
    back.hidden = details.hidden = false;
    byId("detailsTitle").focus();
  }

  function closeDetails() {
    back.hidden = details.hidden = true;
    info.hidden = settings.hidden = false;
    (pendingService || info).focus();
    pendingService = null;
  }

  info.addEventListener("click", () => showDetails());
  back.addEventListener("click", closeDetails);
  cancel.addEventListener("click", closeDetails);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !details.hidden && !back.disabled) {
      event.preventDefault();
      closeDetails();
    }
  });

  async function removeAccess(key) {
    try {
      await chrome.permissions.remove({ origins: [BYT.origins[key]] });
    } catch {
      status.textContent = "The service is off. Remove its remaining access in Chrome’s extension settings.";
    }
  }

  // Keep the permission request inside this explicit click, after the disclosure.
  enable.addEventListener("click", async () => {
    const key = pendingService.id;
    const access = { origins: [BYT.origins[key]] };
    back.disabled = cancel.disabled = enable.disabled = true;
    let granted = false;
    try {
      granted = await chrome.permissions.request(access);
      if (granted) {
        await chrome.storage.local.set({ [key]: true });
        pendingService.checked = true;
      } else {
        status.textContent = "Access wasn’t granted. This service is still off.";
      }
    } catch {
      status.textContent = "Couldn’t enable this service. Please try again.";
      if (granted) await removeAccess(key);
    } finally {
      back.disabled = cancel.disabled = enable.disabled = false;
      closeDetails();
    }
  });

  settings.addEventListener("change", async ({ target }) => {
    status.textContent = "";
    const key = target.id;
    const value = key === "maxColumns" ? Number(target.value) : target.checked;
    const service = Object.hasOwn(BYT.origins, key);
    if (service && value) {
      target.checked = false;
      showDetails(target);
      return;
    }

    try {
      await chrome.storage.local.set({ [key]: value });
      if (service) await removeAccess(key);
    } catch {
      status.textContent = "Couldn’t save this setting. Please try again.";
      await refresh();
    }
  });

  BYT.onSettingsChanged(render);
  refresh();
})();
