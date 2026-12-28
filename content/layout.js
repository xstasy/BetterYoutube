globalThis.BYT.layout = (() => {
  let settings;
  const gridSelector = "ytd-rich-grid-renderer";
  const videoSelector = "#movie_player video.html5-main-video";
  const barSelector = ":is(ytd-watch-flexy, ytd-watch-grid):not([hidden]) #movie_player .ytp-chrome-bottom";
  const filterSelector = [
    "yt-chip-cloud-chip-renderer", "chip-shape:not(yt-chip-cloud-chip-renderer *)",
    "ytd-search-filter-renderer", "yt-tab-shape", "tp-yt-paper-tab"
  ].join(", ");
  const targets = [gridSelector, filterSelector, videoSelector, barSelector, "ytd-guide-renderer"].join(", ");

  // YouTube owns the idle timeout, including exceptions for pause and seeking.
  // Read the outgoing and incoming opacity transitions independently.
  const root = document.documentElement;
  let controlBar;
  let player;
  function syncHeader() {
    const hidden = player.classList.contains("ytp-autohide");
    const property = hidden ? "--byt-fade-out" : "--byt-fade-in";
    const style = getComputedStyle(controlBar);
    if (style.transitionProperty === "opacity" || style.transitionProperty === "all") {
      root.style.setProperty(property, [style.transitionDuration, style.transitionTimingFunction, style.transitionDelay].join(" "));
    }
    root.toggleAttribute("data-byt-controls-hidden", hidden);
  }

  const playerState = new MutationObserver(syncHeader);
  // Restore the header when scrolling past the video into the comments.
  const playerView = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target === player) root.toggleAttribute("data-byt-over-player", entry.isIntersecting);
    }
  }, { rootMargin: "-56px 0px 0px" });

  function bindControls(bar) {
    if (location.pathname !== "/watch") bar = null;
    if (bar === controlBar) return;
    playerState.disconnect();
    playerView.disconnect();
    controlBar = bar;
    player = bar?.closest("#movie_player");
    root.removeAttribute("data-byt-controls-hidden");
    root.removeAttribute("data-byt-over-player");
    root.style.removeProperty("--byt-fade-in");
    root.style.removeProperty("--byt-fade-out");
    if (!player) return;
    playerState.observe(player, { attributeFilter: ["class"] });
    playerView.observe(player);
    syncHeader();
  }

  // Match the theatre wrapper to the actual picture. YouTube can move an
  // already playing video into the page or change its dimensions in place.
  function syncVideoRatio(video) {
    const watch = video.closest("ytd-watch-flexy, ytd-watch-grid");
    if (!watch) return;
    if (video.videoWidth && video.videoHeight) {
      watch.style.setProperty("--byt-video-ratio", video.videoWidth + " / " + video.videoHeight);
    } else {
      watch.style.removeProperty("--byt-video-ratio");
    }
  }

  function videoChanged({ target }) {
    if (target instanceof HTMLVideoElement && target.matches(videoSelector)) syncVideoRatio(target);
  }
  document.addEventListener("resize", videoChanged, true);
  document.addEventListener("emptied", videoChanged, true);

  // Size for the space the grid actually gets, including sidebar changes.
  const minThumbnail = 220;
  const gap = 16;
  function sizeGrid(grid) {
    if (!grid.hasAttribute("data-byt-grid")) return;
    const width = grid.querySelector(":scope > #contents")?.clientWidth || grid.clientWidth;
    if (!width) return;
    const fitting = Math.floor((width + gap) / (minThumbnail + gap));
    const count = Math.max(1, Math.min(settings.maxColumns, fitting));
    if (grid.style.getPropertyValue("--byt-columns") !== String(count)) {
      grid.style.setProperty("--byt-columns", count);
    }
  }
  const gridSizes = new ResizeObserver(entries => {
    for (const entry of entries) sizeGrid(entry.target);
  });

  function configureGrid(grid) {
    const path = location.pathname.replace(/\/+$/, "");
    const supported = !path || path === "/feed/subscriptions" ||
      /^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)\/(?:videos|streams|live)$/.test(path);
    const enabled = supported && settings.maxColumns > 0 &&
      !grid.matches("[is-shorts-grid]") &&
      !grid.closest("ytd-watch-flexy, ytd-watch-grid, ytd-rich-shelf-renderer, ytd-shelf-renderer, yt-horizontal-list-renderer");
    grid.toggleAttribute("data-byt-grid", enabled);
    if (enabled) {
      // A background tab may not receive a resize notification immediately.
      sizeGrid(grid);
      gridSizes.observe(grid);
    } else {
      grid.style.removeProperty("--byt-columns");
    }
  }

  // Some filters have only a text label, with no URL or badge.
  function markFilter(filter) {
    const text = filter.textContent.trim();
    filter.toggleAttribute("data-byt-shorts-filter", /^shorts$/i.test(text));
    filter.toggleAttribute("data-byt-playables-filter", /^(?:YouTube\s+)?Playables$/i.test(text));
  }

  const collapseKey = "betterYouTube:collapsedSubscriptions";
  let collapsed = false;
  try {
    collapsed = sessionStorage.getItem(collapseKey) === "1";
  } catch {
    // A tab blocking site storage can still remember the choice during navigation.
  }

  const controls = "#expander-item, #collapser-item, ytd-guide-entry-renderer, button, [role=button]";
  const clicked = new WeakSet();
  let guide;
  let drawer;
  let frame;

  function subscriptionAction(button) {
    const label = button.getAttribute("aria-label") || button.getAttribute("title") || button.textContent;
    const action = /^show (more|less)$/i.exec(label.trim())?.[1].toLowerCase() ||
      (button.id === "expander-item" ? "more" : button.id === "collapser-item" ? "less" : null);
    if (!action) return;
    // A channel could itself be named “Show more”.
    if (button.closest('a[href^="/"]') || button.querySelector('a[href^="/"]')) return;

    // Both the library and subscriptions can have identical expanders.
    const section = button.closest("ytd-guide-collapsible-section-entry-renderer, ytd-guide-section-renderer");
    if (!section || section.querySelector('a[href="/"], a[href="/feed/history"], a[href="/feed/you"]')) return;
    const channel = section.querySelector('a[href^="/@"], a[href^="/channel/"], a[href^="/user/"], a[href^="/c/"]');
    const subscriptions = section.querySelector('a[href="/feed/subscriptions"]') ||
      /^subscriptions$/i.test(section.querySelector("#guide-section-title")?.textContent.trim());
    if (channel || subscriptions) return action;
  }

  function rememberClick(event) {
    const button = event.target.closest("#expander-item, #collapser-item") || event.target.closest(controls);
    if (!button) return;
    const action = subscriptionAction(button);
    if (!action || (action === "more" && clicked.has(button) && !event.isTrusted)) return;
    collapsed = action === "less";
    try {
      if (collapsed) sessionStorage.setItem(collapseKey, "1");
      else sessionStorage.removeItem(collapseKey);
    } catch {
      // Use the in-memory flag when site storage is disabled.
    }
  }

  function expandIfRoom() {
    frame = 0;
    if (!guide?.isConnected || !settings.expandSubscriptions || collapsed) return;
    const viewport = guide.closest("#guide-content") || guide.closest("#guide-inner-content") || drawer || guide;
    if (viewport.scrollTop > 0 || guide.closest('[hidden], [aria-hidden="true"]')) return;

    for (const button of guide.querySelectorAll(controls)) {
      if (subscriptionAction(button) !== "more" || button.matches('[aria-expanded="true"], [disabled]')) continue;
      const row = button.getBoundingClientRect();
      if (!row.height || row.right <= 0 || row.left >= innerWidth || !button.checkVisibility({ checkVisibilityCSS: true })) continue;
      if (clicked.has(button)) return;

      // Measure the last menu section, not just the expander. The footer can
      // be pinned to the bottom with flexible empty space above it.
      let last = row.bottom;
      for (const section of guide.querySelectorAll("ytd-guide-section-renderer")) {
        last = Math.max(last, section.getBoundingClientRect().bottom);
      }
      const footer = guide.querySelector("#footer")?.getBoundingClientRect().height || 0;
      const bottom = Math.min(innerHeight, viewport.getBoundingClientRect().bottom);
      if (bottom - last - footer >= row.height) {
        clicked.add(button);
        button.click();
      }
      return;
    }
  }

  function queueExpansion(event) {
    if (event?.type === "transitionend" && event.propertyName !== "transform") return;
    if (settings?.expandSubscriptions && !collapsed && !frame) {
      frame = requestAnimationFrame(expandIfRoom);
    }
  }

  const guideSizes = new ResizeObserver(queueExpansion);
  const guideChanges = new MutationObserver(queueExpansion);
  function bindGuide(next) {
    guide?.removeEventListener("click", rememberClick, true);
    drawer?.removeEventListener("transitionend", queueExpansion);
    guideSizes.disconnect();
    guideChanges.disconnect();
    guide = next;
    drawer = guide?.closest("tp-yt-app-drawer");
    if (!guide) return;
    guide.addEventListener("click", rememberClick, true);
    if (!settings.expandSubscriptions) return;

    // While the guide slides open its controls can still be off screen.
    drawer?.addEventListener("transitionend", queueExpansion);
    guideChanges.observe(guide, {
      childList: true, subtree: true, attributeFilter: ["hidden", "aria-expanded", "href"]
    });
    guideSizes.observe(guide);
    for (let parent = guide.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      guideChanges.observe(parent, { attributeFilter: ["hidden", "aria-hidden", "opened", "persistent"] });
      if (parent.id === "guide-content" || parent.id === "guide-inner-content") guideSizes.observe(parent);
    }
    queueExpansion();
  }

  function added(element) {
    if (element.matches(gridSelector)) configureGrid(element);
    else if (element.matches(videoSelector)) syncVideoRatio(element);
    else if (element.matches(barSelector)) bindControls(element);
    else if (element.matches("ytd-guide-renderer")) bindGuide(element);
    else if (settings.hideShorts || settings.hidePlayables) markFilter(element);
  }

  // Most feed mutations are cards handled entirely in CSS. Inspect only new
  // branches for whole grids, players, filters and guide replacements.
  const additions = new MutationObserver(records => {
    if (guide && !guide.isConnected) bindGuide(null);
    if (controlBar && !controlBar.isConnected) bindControls(null);
    for (const { target, addedNodes } of records) {
      if ((settings.hideShorts || settings.hidePlayables) && target.nodeType === Node.ELEMENT_NODE) {
        const filter = target.closest(filterSelector);
        if (filter) markFilter(filter);
      }
      for (const node of addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE || !node.isConnected) continue;
        if (node.matches(targets)) added(node);
        if (node.childElementCount) node.querySelectorAll(targets).forEach(added);
      }
    }
  });

  function update(next) {
    settings = next;
    document.documentElement.toggleAttribute("data-byt-hide-shorts", settings.hideShorts);
    document.documentElement.toggleAttribute("data-byt-hide-playables", settings.hidePlayables);
    document.documentElement.toggleAttribute("data-byt-playables-page", /^\/playables(?:\/|$)/.test(location.pathname));
    gridSizes.disconnect();
    document.querySelectorAll(gridSelector).forEach(configureGrid);
    document.querySelectorAll(videoSelector).forEach(syncVideoRatio);
    bindControls(document.querySelector(barSelector));
    if (settings.hideShorts || settings.hidePlayables) document.querySelectorAll(filterSelector).forEach(markFilter);
    bindGuide(document.querySelector("ytd-guide-renderer"));
    additions.observe(document.documentElement, { childList: true, subtree: true });
  }

  window.addEventListener("resize", queueExpansion);
  return { update };
})();
