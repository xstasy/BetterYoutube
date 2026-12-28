importScripts("settings.js");

// Only the two read-only services below can receive a request. The page never
// supplies a URL, request options, or credentials.
const retryAfter = new Map();

async function sponsorURL(videoId) {
  // Many videos share this prefix. Match the exact ID locally after fetching.
  const bytes = new TextEncoder().encode(videoId);
  const hash = new DataView(await crypto.subtle.digest("SHA-256", bytes));
  const prefix = hash.getUint16(0).toString(16).padStart(4, "0");
  const url = new URL(`/api/skipSegments/${prefix}`, BYT.origins.sponsorBlock);
  url.searchParams.set("categories", '["sponsor"]');
  return url;
}

function sponsorSegments(data, videoId) {
  if (!Array.isArray(data)) return null;
  const match = data.find((video) => video?.videoID === videoId);
  if (!Array.isArray(match?.segments)) return null;

  const segments = [];
  for (const item of match.segments) {
    if (item?.category !== "sponsor" || item.actionType !== "skip" || !Array.isArray(item.segment)) continue;
    const [start, end] = item.segment;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) continue;
    const segment = { start, end };
    if (Number.isFinite(item.videoDuration) && item.videoDuration > 0) segment.duration = item.videoDuration;
    segments.push(segment);
  }
  return { segments };
}

async function lookup({ feature, videoId }, sender) {
  if (feature !== "sponsorBlock" && feature !== "returnDislikes") return null;
  if (typeof videoId !== "string" || !/^[\w-]{11}$/.test(videoId)) return null;
  if (sender.frameId !== 0 || !["https://www.youtube.com", "https://youtube.com"].includes(sender.origin)) return null;
  // sender.url can still be the first document after YouTube's in-page
  // navigation. The tab URL follows the current video.
  const page = new URL(sender.tab?.url || sender.url);
  if (page.origin !== sender.origin) return null;
  if (page.pathname !== "/watch" || page.searchParams.get("v") !== videoId) return null;
  if (Date.now() < retryAfter.get(feature)) return null;

  const url = feature === "sponsorBlock"
    ? await sponsorURL(videoId)
    : new URL(`/votes?videoId=${videoId}`, BYT.origins.returnDislikes);

  const [settings, allowed] = await Promise.all([
    chrome.storage.local.get(feature),
    chrome.permissions.contains({ origins: [BYT.origins[feature]] }),
  ]);
  if (settings[feature] !== true || !allowed) return null;

  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (response.status === 429) {
    const seconds = Number(response.headers.get("Retry-After"));
    retryAfter.set(feature, Date.now() + (seconds > 0 ? seconds : 60) * 1000);
  }
  if (!response.ok) return null;

  const data = await response.json();
  if (feature === "sponsorBlock") return sponsorSegments(data, videoId);
  if (data?.id !== videoId || data.deleted || data.likesDisabled) return null;
  return Number.isSafeInteger(data.dislikes) && data.dislikes >= 0 ? { dislikes: data.dislikes } : null;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "byt:lookup") return;
  lookup(message, sender).then(respond, () => respond(null));
  return true;
});

chrome.permissions.onRemoved.addListener(({ origins = [] }) => {
  const changes = {};
  for (const [feature, origin] of Object.entries(BYT.origins)) {
    if (origins.includes(origin)) changes[feature] = false;
  }
  if (Object.keys(changes).length) chrome.storage.local.set(changes);
});
