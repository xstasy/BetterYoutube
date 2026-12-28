BYT.theatre = (() => {
  let enabled = false;
  let appliedTo;
  let timer;
  let idleTimer;
  let headerVideo;
  const root = document.documentElement;

  function showHeader() {
    root.removeAttribute("data-byt-header-idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      // Keep the normal navigation bar while reading below the player.
      if (scrollY > 0) {
        const player = document.querySelector(":is(ytd-watch-flexy, ytd-watch-grid):not([hidden]) #movie_player");
        const header = document.getElementById("masthead-container");
        if (!player || !header || player.getBoundingClientRect().bottom <= header.offsetHeight) return;
      }
      root.setAttribute("data-byt-header-idle", "");
    }, 1600);
  }

  function updateHeader(id) {
    if (id === headerVideo) return;
    headerVideo = id;
    root.toggleAttribute("data-byt-watch", !!id);
    for (const type of ["pointermove", "pointerdown", "scroll"]) {
      // Capture player events, but ignore scrolling inside widgets such as live chat.
      const capture = type !== "scroll";
      if (id) document.addEventListener(type, showHeader, { capture, passive: true });
      else document.removeEventListener(type, showHeader, capture);
    }
    if (id) {
      showHeader();
    } else {
      clearTimeout(idleTimer);
      root.removeAttribute("data-byt-header-idle");
    }
  }

  function currentVideo() {
    return location.pathname === "/watch" ? new URLSearchParams(location.search).get("v") : null;
  }

  function apply(id, attempt = 0) {
    if (currentVideo() !== id || document.fullscreenElement) return;
    const watch = document.querySelector(":is(ytd-watch-flexy, ytd-watch-grid):not([hidden])");
    const player = watch?.querySelector("#movie_player");
    if (watch?.matches("[fullscreen], [miniplayer]") ||
        player?.matches(".ytp-fullscreen, .ytp-player-minimized")) return;

    // The URL can change before the player and its controls are ready.
    const rendered = watch?.getAttribute("video-id");
    const button = player?.querySelector(".ytp-size-button");
    if (player && (!rendered || rendered === id)) {
      const matches = watch.hasAttribute("theater") === enabled;
      if (matches || (button && !button.disabled && button.checkVisibility())) {
        appliedTo = id;
        if (!matches) button.click();
        return;
      }
    }
    if (enabled && attempt < 16) {
      timer = setTimeout(() => apply(id, attempt + 1), Math.min(100 * 2 ** attempt, 1000));
    }
  }

  function update(next) {
    clearTimeout(timer);
    const id = currentVideo();
    updateHeader(id);
    const changed = enabled !== next;
    enabled = next;
    // Apply once per video. T and YouTube's size button remain in charge
    // until the next video or an explicit change in the popup.
    if (!changed && id === appliedTo) return;
    appliedTo = null;
    if (id && (enabled || changed)) apply(id);
  }

  return { update };
})();
