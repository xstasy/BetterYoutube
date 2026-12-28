BYT.sharing = (() => {
  const panels = [
    "yt-copy-link-renderer", "ytd-copy-link-renderer",
    "yt-unified-share-panel-renderer", "ytd-unified-share-panel-renderer", "yt-share-panel-view-model",
    "yt-share-target-section-renderer", "tp-yt-paper-dialog", '[role="dialog"]',
  ].join(",");
  const fields = "input#share-url, yt-copy-link-renderer input[readonly], ytd-copy-link-renderer input[readonly]";
  const copyButtons = '#copy-button, button#copy-link, button[aria-label="Copy link" i], button[aria-label="Copy" i]';
  const originals = new WeakMap();
  const visible = new Set();
  let enabled = false;
  let timer;
  let notice;
  let noticeTimeout;

  function cleanUrl(value) {
    if (!value.includes("?")) return value;
    let url;
    try {
      url = new URL(value);
    } catch {
      return value;
    }
    if (url.protocol !== "https:" ||
        !/^(?:youtu\.be|(?:www\.|m\.|music\.)?youtube\.com)$/.test(url.hostname)) return value;

    // Preserve the original encoding and order of timestamps, playlist IDs,
    // unknown parameters and fragments, even when a value occurs twice.
    const [base, query, hash] = value.match(/^([^?#]*)\?([^#]*)(#.*)?$/)?.slice(1) || [];
    if (!query) return value;
    const keep = query.split("&").filter(part =>
      !/^(?:(?:si|utm_[^=]+|gclid|fbclid)(?:=|$)|feature=shared$)/i.test(part)
    );
    return base + (keep.length ? "?" + keep.join("&") : "") + (hash || "");
  }

  function sanitize(input) {
    const original = input.value;
    if (originals.get(input)?.clean === original) return;
    const clean = cleanUrl(original);
    if (clean !== original) {
      originals.set(input, { original, clean });
      input.value = clean;
    } else {
      originals.delete(input);
    }
  }

  // "Start at" can silently update the input's value property. Watch only
  // visible share fields, including when YouTube reopens an existing dialog.
  const sizes = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      if (contentRect.width && contentRect.height) {
        visible.add(target);
        sanitize(target);
      } else {
        visible.delete(target);
      }
    }
    clearInterval(timer);
    if (visible.size) timer = setInterval(() => visible.forEach(sanitize), 200);
  });

  function track(input) {
    sanitize(input);
    sizes.observe(input);
  }

  function feedback(panel, message) {
    notice?.remove();
    clearTimeout(noticeTimeout);
    notice = document.createElement("div");
    notice.setAttribute("role", "status");
    notice.style.cssText = "display:block; padding:6px 0; font:13px/1.4 Roboto, sans-serif; color:var(--yt-spec-text-primary,inherit)";
    notice.textContent = message;
    panel.append(notice);
    noticeTimeout = setTimeout(() => notice.remove(), 2200);
  }

  function handleClick(event) {
    const button = event.target.closest?.(copyButtons);
    const panel = button?.closest(panels);
    const input = panel?.querySelector(fields);
    if (!input || !event.isTrusted || !navigator.clipboard?.writeText) return;
    sanitize(input);
    if (!originals.has(input)) return;
    // Some versions copy the backing model instead of the displayed value.
    // Only replace the specific Copy action for a URL we changed.
    event.preventDefault();
    event.stopImmediatePropagation();
    navigator.clipboard.writeText(input.value).then(() => {
      if (enabled && input.isConnected) feedback(panel, "Clean link copied");
    }).catch(() => {
      if (!enabled || !input.isConnected) return;
      input.select();
      feedback(panel, "Use your keyboard to copy the selected link.");
    });
  }

  const observer = new MutationObserver(records => {
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE || !node.isConnected) continue;
        if (node.matches(fields)) track(node);
        if (node.childElementCount) node.querySelectorAll(fields).forEach(track);
      }
    }
  });

  function update(next) {
    if (next === enabled) return;
    enabled = next;
    if (enabled) {
      observer.observe(document.body, { subtree: true, childList: true });
      window.addEventListener("click", handleClick, true);
      document.querySelectorAll(fields).forEach(track);
    } else {
      observer.disconnect();
      sizes.disconnect();
      visible.clear();
      window.removeEventListener("click", handleClick, true);
      clearInterval(timer);
      clearTimeout(noticeTimeout);
      notice?.remove();
      for (const input of document.querySelectorAll(fields)) {
        const entry = originals.get(input);
        if (entry && input.value === entry.clean) input.value = entry.original;
        originals.delete(input);
      }
    }
  }

  return { update };
})();
