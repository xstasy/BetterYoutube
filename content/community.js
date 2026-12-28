(() => {
  function watchId() {
    if (location.pathname !== "/watch") return null;
    const id = new URLSearchParams(location.search).get("v");
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  }

  // During in-page navigation the URL and player can change at different times.
  function belongsToVideo(element, id) {
    const rendered = element.closest("ytd-watch-flexy")?.getAttribute("video-id");
    return (!rendered || rendered === id) && watchId() === id;
  }

  function showUndo(player, undo) {
    const notice = document.createElement("div");
    notice.id = "byt-sponsor-notice";
    notice.setAttribute("role", "status");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Undo";
    notice.append("Sponsor skipped", button);
    player.append(notice);

    function dismiss() {
      clearTimeout(timer);
      notice.remove();
    }
    let timer = setTimeout(dismiss, 8000);
    button.addEventListener("focus", () => clearTimeout(timer));
    button.addEventListener("blur", () => { timer = setTimeout(dismiss, 8000); });
    button.addEventListener("keydown", event => event.stopPropagation());
    notice.addEventListener("click", event => {
      event.stopPropagation();
      if (event.target === button) {
        undo();
        dismiss();
      }
    });
    return dismiss;
  }

  function skipSponsors(id, { segments }) {
    if (!segments?.length) return;
    let dismiss;
    const skipped = new Set();
    function onTime({ target: video }) {
      if (!(video instanceof HTMLVideoElement) || !video.matches("#movie_player video.html5-main-video")) return;
      const player = video.closest("#movie_player");
      const isContent = () => video.isConnected && belongsToVideo(video, id)
        && !player.matches(".ad-showing, .ad-interrupting, .ytp-live");
      if (!isContent()) {
        dismiss?.();
        return;
      }
      if (video.paused || video.seeking || video.ended || !Number.isFinite(video.duration)) return;

      const time = video.currentTime;
      const segment = segments.find(seg =>
        !skipped.has(seg) && seg.start <= time && time < seg.end && seg.end <= video.duration
        && (!seg.duration || Math.abs(seg.duration - video.duration) <= 2)
      );
      if (!segment) return;

      // Seeking back, including Undo, lets the user watch the skipped segment.
      skipped.add(segment);
      video.currentTime = segment.end;
      dismiss?.();
      dismiss = showUndo(player, () => {
        if (isContent()) video.currentTime = time;
      });
    }
    // Capture works even if YouTube replaces its video element.
    document.addEventListener("timeupdate", onTime, true);
    return () => {
      document.removeEventListener("timeupdate", onTime, true);
      dismiss?.();
    };
  }

  function showDislikes(id, { dislikes }) {
    if (!Number.isSafeInteger(dislikes) || dislikes < 0) return;
    const label = document.createElement("span");
    label.id = "byt-dislikes";
    label.textContent = "≈" + dislikes.toLocaleString(undefined, { notation: "compact", maximumFractionDigits: 1 });
    label.title = `Estimated dislikes from Return YouTube Dislike • ${dislikes.toLocaleString()}`;
    let owner;

    function detach() {
      if (owner?.getAttribute("aria-description") === label.title) owner.removeAttribute("aria-description");
      label.remove();
      owner = null;
    }

    function attach() {
      if (label.isConnected) return;
      if (owner) detach();
      const button = document.querySelector(
        ":is(ytd-watch-metadata, #above-the-fold, ytd-video-primary-info-renderer) #actions dislike-button-view-model button,"
        + " #top-level-buttons-computed dislike-button-view-model button, #actions #segmented-dislike-button button"
      );
      if (!button || !belongsToVideo(button, id)) return;
      // Leave a count from YouTube or another extension alone.
      if (button.querySelector("#byt-dislikes, #dislike-text") || /\d/.test(button.textContent)) return;
      owner = button;
      if (!button.hasAttribute("aria-description")) button.setAttribute("aria-description", label.title);
      button.append(label);
    }

    // YouTube may insert the controls late or rebuild them after a vote.
    const observer = new MutationObserver(attach);
    observer.observe(document, { childList: true, subtree: true, attributeFilter: ["video-id"] });
    attach();
    return () => {
      observer.disconnect();
      detach();
    };
  }

  const features = { sponsorBlock: skipSponsors, returnDislikes: showDislikes };
  const active = new Map();
  async function load(feature, session) {
    let result;
    try {
      result = await chrome.runtime.sendMessage({ type: "byt:lookup", feature, videoId: session.id });
    } catch {
      return; // Extension reloaded or worker unavailable. Keep native playback.
    }
    if (result && active.get(feature) === session && watchId() === session.id) {
      session.cleanup = features[feature](session.id, result);
    }
  }

  function update(settings) {
    const id = watchId();
    for (const feature of Object.keys(features)) {
      const current = active.get(feature);
      const next = settings[feature] ? id : null;
      if ((current?.id ?? null) === next) continue;
      current?.cleanup?.();
      active.delete(feature);
      if (next) {
        const session = { id: next };
        active.set(feature, session);
        load(feature, session);
      }
    }
  }

  BYT.community = { update };
})();
