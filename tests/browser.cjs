// This runs the unpacked extension in a temporary profile. No real video,
// community lookup or clipboard write is required.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const youtube = "https://www.youtube.com";

function nextVideo(page) {
  return page.evaluate(() => {
    history.pushState({}, "", "/watch?v=lmnopqrstuv");
    document.querySelector("ytd-watch-flexy").setAttribute("video-id", "lmnopqrstuv");
    document.dispatchEvent(new Event("yt-navigate-finish"));
  });
}

async function checkTheatre(page, popup, shorts) {
  const theatre = "ytd-watch-flexy[theater]";
  const original = page.viewportSize();
  await page.bringToFront();
  await page.goto(youtube + "/watch?v=abcdefghijk");
  await page.waitForSelector("html[data-byt-hide-shorts]");
  assert.equal(await page.locator(theatre).count(), 0);
  const regularVideo = await page.locator("video").boundingBox();
  assert.equal(regularVideo.y, 56);
  const scrollbar = () => getComputedStyle(document.documentElement).scrollbarWidth;
  const nativeScrollbar = await page.evaluate(scrollbar);
  assert.notEqual(nativeScrollbar, "none");
  const headerVisible = () => getComputedStyle(document.querySelector("#masthead-container")).opacity === "1" &&
    document.elementFromPoint(40, 10).id === "search";

  // Manual theatre gets the same sizing, even with automatic entry off.
  await page.keyboard.press("t");
  for (const [width, height, ratio] of [[960, 920, 3/4], [640, 420, 9/16], [1700, 1190, 9/16], [1700, 690, 9/16]]) {
    await page.locator(theatre).evaluate((el, ratio) => {
      el.style.setProperty("--ytd-watch-flexy-height-ratio", ratio);
      el.style.setProperty("--ytd-watch-flexy-width-ratio", 1);
    }, ratio);
    await page.setViewportSize({ width, height });
    await page.waitForFunction(ratio => {
      const root = document.documentElement;
      const video = document.querySelector("video").getBoundingClientRect();
      const player = document.querySelector("#movie_player").getBoundingClientRect();
      const details = document.querySelector("#above-the-fold").getBoundingClientRect();
      const bottom = root.clientWidth * ratio;
      return root.scrollWidth === root.clientWidth && video.left === 0 && video.right === root.clientWidth &&
        video.top === 0 && Math.abs(video.bottom - bottom) < 1 && Math.abs(player.bottom - bottom) < 1 &&
        details.height > 0 && Math.abs(details.top - bottom) < 1;
    }, ratio);
  }

  assert.equal(await page.evaluate(scrollbar), "none");
  assert(await page.evaluate(() => [document.documentElement, document.body].every(el =>
    !["hidden", "clip"].includes(getComputedStyle(el).overflowY))), "Keep vertical scrolling enabled");

  const player = page.locator("#movie_player");
  const autoHide = hidden => player.evaluate(async (el, hidden) => {
    el.classList.toggle("ytp-autohide", hidden);
    const controls = el.querySelector(".ytp-chrome-bottom");
    await Promise.all(controls.getAnimations().map(animation => animation.finished));
  }, hidden);
  const checkFade = async hidden => {
    await autoHide(hidden);
    await page.waitForFunction(opacity => {
      return getComputedStyle(document.querySelector("#masthead-container")).opacity === opacity;
    }, hidden ? "0" : "1", { timeout: 500 });
    const [header, controls] = await page.evaluate(() =>
      ["#masthead-container", ".ytp-chrome-bottom"].map(selector => {
        const style = getComputedStyle(document.querySelector(selector));
        return [style.opacity, style.transitionDuration, style.transitionTimingFunction, style.transitionDelay];
      }));
    assert.deepEqual(header, controls, "Match the player's opacity and fade timing");
  };

  // A paused player can leave its controls up beyond the old idle timeout.
  await player.evaluate(el => el.classList.add("paused-mode"));
  await page.mouse.move(300, 200);
  await page.waitForTimeout(2000);
  assert(await page.evaluate(headerVisible), "Keep the header up with paused controls");
  await player.evaluate(el => el.classList.replace("paused-mode", "playing-mode"));
  await checkFade(true);
  assert(await page.evaluate(() => !!document.elementFromPoint(40, 10).closest("#movie_player")));
  const picture = await page.locator("video").boundingBox();
  await checkFade(false);
  assert.deepEqual(await page.locator("video").boundingBox(), picture);
  await page.click("#search");
  await page.mouse.move(400, 220);
  await autoHide(true);
  assert(await page.evaluate(headerVisible), "Search stays usable while typing");
  const menu = page.locator("#masthead-container button");
  await menu.evaluate(button => button.setAttribute("aria-expanded", "true"));
  await page.locator("#search").blur();
  await menu.evaluate(button => Promise.all(button.parentElement.getAnimations().map(anim => anim.finished)));
  assert(await page.evaluate(headerVisible), "An open menu keeps the overlay visible");
  await menu.evaluate(button => button.removeAttribute("aria-expanded"));
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#masthead-container")).opacity === "0");
  await page.locator("#search").focus();
  await page.waitForFunction(headerVisible);
  await page.locator("#search").blur();
  await autoHide(false);

  assert(await page.evaluate(() => {
    const controls = document.querySelector(".ytp-size-button");
    if (controls.getBoundingClientRect().top < innerHeight) return false;
    scrollTo(0, document.documentElement.scrollHeight);
    const button = controls.getBoundingClientRect();
    const details = document.querySelector("#above-the-fold").getBoundingClientRect();
    // Chrome scrolls in whole CSS pixels even at fractional video heights.
    const visible = scrollY > 0 && button.top > 0 && button.bottom <= details.top && details.bottom < innerHeight + 1;
    scrollTo(0, 0);
    return visible;
  }), "Scroll to reach the controls and details below a tall picture");

  await autoHide(true);
  await page.locator(theatre).evaluate(el => el.setAttribute("fullscreen", ""));
  await page.waitForFunction(() => document.querySelector("#movie_player").offsetHeight === innerHeight &&
    document.querySelector("video").offsetWidth === 1128 && document.querySelector("video").offsetLeft === 286);
  await page.locator(theatre).evaluate(el => el.removeAttribute("fullscreen"));
  await page.keyboard.press("t");
  await page.waitForSelector(theatre, { state: "detached" });
  await page.waitForFunction(headerVisible);
  assert.deepEqual(await page.locator("video").boundingBox(), regularVideo);
  assert.equal(await page.evaluate(scrollbar), nativeScrollbar);
  await autoHide(false);
  await page.setViewportSize(original);

  await popup.click("#theatreMode");
  await page.waitForSelector(theatre);
  await page.waitForFunction(() => document.querySelector("video").getBoundingClientRect().top === 0);
  await page.click(".ytp-size-button");
  await page.evaluate(() => document.dispatchEvent(new Event("yt-navigate-finish")));
  await popup.reload();
  await popup.waitForSelector("#settings:enabled");
  assert(await popup.isChecked("#theatreMode"));
  assert.equal(await shorts.locator(theatre).count(), 0);
  assert.equal(await page.locator(theatre).count(), 0, "Keep manual exit for this video");
  // During in-page navigation the new controls may arrive after the URL.
  await page.locator(".ytp-size-button").evaluate(button => button.disabled = true);
  await nextVideo(page);
  assert.equal(await page.locator(theatre).count(), 0);
  await page.locator(".ytp-size-button").evaluate(button => button.disabled = false);
  await page.waitForSelector(theatre);
  await popup.click("#theatreMode");
  await page.waitForSelector(theatre, { state: "detached" });
  console.log("✓ Theatre sizing, header overlay, fullscreen, toggle, manual exit and next video");
}

async function exercise(context) {
  const errors = [];
  const unexpectedRequests = [];
  context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
  await context.route(/^https?:/, route => {
    if (route.request().isNavigationRequest() && route.request().url().startsWith(youtube + "/")) {
      return route.fulfill({ path: path.join(__dirname, "youtube.html"), contentType: "text/html" });
    }
    unexpectedRequests.push(route.request().url());
    return route.abort();
  });
  const devtools = await context.browser().newBrowserCDPSession();
  const { id } = await devtools.send("Extensions.loadUnpacked", { path: root });
  const worker = context.serviceWorkers().find(w => w.url().includes(id))
    || await context.waitForEvent("serviceworker", { predicate: w => w.url().includes(id) });
  const popup = await context.newPage();
  await popup.goto("chrome-extension://" + id + "/popup.html");
  await popup.waitForSelector("#settings:enabled");
  assert.deepEqual(await popup.evaluate(() => BYT.readSettings()), {
    expandSubscriptions: true, hideShorts: true, hidePlayables: true, cleanLinks: true, maxColumns: 6,
    theatreMode: false, sponsorBlock: false, returnDislikes: false
  });
  assert.equal(await popup.locator("input:checked").count(), 4);
  assert.equal(await popup.inputValue("#maxColumns"), "6");
  if (process.env.POPUP_SCREENSHOT) {
    await popup.locator("body").screenshot({ path: process.env.POPUP_SCREENSHOT });
  }
  await popup.click("#showInfo");
  assert.equal(await popup.locator("#details article:visible").count(), 2);
  await popup.keyboard.press("Escape");
  await popup.click("#sponsorBlock");
  await popup.click("#cancelService");
  assert.equal(await popup.isChecked("#sponsorBlock"), false);
  console.log("✓ Unpacked extension, popup defaults, privacy details and cancellation");

  const page = await context.newPage();
  await page.goto(youtube);
  const columns = n => page.waitForFunction(expected => {
    const grid = document.querySelector("ytd-rich-grid-renderer");
    const visible = [...grid.querySelectorAll("ytd-rich-item-renderer")].filter(el => el.offsetWidth);
    return visible.length && visible.filter(el => el.offsetTop === visible[0].offsetTop).length === expected;
  }, n);
  await columns(6);
  await page.evaluate(() => {
    const late = document.createElement("ytd-rich-section-renderer");
    late.id = "late-games";
    late.innerHTML = '<h2>More games</h2><ytd-rich-item-renderer is-mini-game-card-shelf>Play</ytd-rich-item-renderer>';
    document.querySelector("#contents").prepend(late);
  });
  const games = ["#games-link", "#games-shelf", "#game-card", "#games-filter", "#late-games"];
  for (const selector of games) assert.equal(await page.isVisible(selector), false, selector);
  assert(await page.isVisible("#gaming-video"));
  assert(await page.isVisible("#gaming"));
  await popup.click("#hidePlayables");
  await page.waitForSelector("#games-shelf");
  for (const selector of games) assert(await page.isVisible(selector), selector);
  assert.equal(await page.isVisible("#short"), false);
  await popup.reload();
  await popup.waitForSelector("#settings:enabled");
  assert.equal(await popup.isChecked("#hidePlayables"), false);
  await popup.click("#hidePlayables");
  await page.waitForSelector("#games-shelf", { state: "hidden" });
  await columns(6);
  console.log("✓ Playables shelves, lazy loading, navigation, independent toggle and ordinary gaming videos");
  await page.waitForSelector("#expanded");
  assert.equal(await page.getAttribute("body", "data-wrong"), null);
  await page.click("#collapser-item");
  await page.evaluate(() => document.dispatchEvent(new Event("yt-navigate-finish")));
  await popup.selectOption("#maxColumns", "12");
  await columns(12);
  await page.locator("ytd-rich-grid-renderer").evaluate(el => el.style.width = "900px");
  await columns(3);
  await page.locator("ytd-rich-grid-renderer").evaluate(el => el.style.width = "3100px");
  await columns(12);
  assert.equal(await page.isVisible("#expanded"), false);
  await popup.reload();
  await popup.waitForSelector("#settings:enabled");
  assert.equal(await popup.inputValue("#maxColumns"), "12");
  for (const [route, type] of [["/feed/subscriptions", "subscriptions"], ["/@tester/videos", "channels"], ["/@tester/streams", "channels"]]) {
    await page.evaluate(([url, type]) => {
      history.pushState({}, "", url);
      document.querySelector("ytd-browse").setAttribute("page-subtype", type);
      document.dispatchEvent(new Event("yt-navigate-finish"));
    }, [route, type]);
    await popup.selectOption("#maxColumns", "3");
    await columns(3);
    await popup.selectOption("#maxColumns", "6");
    await columns(6);
  }
  await popup.selectOption("#maxColumns", "0");
  await page.waitForFunction(() => !document.querySelector("[data-byt-grid]"));
  await popup.selectOption("#maxColumns", "6");
  await columns(6);
  const small = await context.newPage();
  await small.goto(youtube + "/?shortGuide");
  await small.waitForSelector("[data-byt-grid]");
  assert.equal(await small.isVisible("#expanded"), false);
  await small.locator("#guide-content").evaluate(el => el.style.height = "525px");
  await small.waitForSelector("#expanded");
  console.log("✓ Active tabs, storage, full/short sidebars, manual collapse, adaptive grid and Auto");

  await page.evaluate(() => {
    const result = document.createElement("ytd-video-renderer");
    result.id = "dynamic";
    result.innerHTML = '<a href="/shorts/abcdefghijk">Dynamic</a>';
    document.body.append(result);
  });
  for (const selector of ["#dynamic", "#shortcut", "#shelf", "#short", "#shorts-tab"]) {
    await page.waitForSelector(selector, { state: "hidden" });
  }
  assert(await page.isVisible("#regular"));
  await popup.click("#hideShorts");
  await page.waitForSelector("#dynamic");
  assert.equal(await page.isVisible("#games-shelf"), false);
  await small.waitForSelector("#shortcut");
  await popup.click("#hideShorts");
  await small.goto(youtube + "/playables/abc");
  await small.waitForSelector("html[data-byt-hide-playables]");
  assert(await small.isVisible("#game-card"));
  await small.goto(youtube + "/shorts/abcdefghijk");
  await small.waitForSelector("html[data-byt-hide-shorts]");
  assert(await small.isVisible("#direct"));
  console.log("✓ Shorts removal, dynamic results, restoring hidden content and a direct Shorts route");

  // Capture the value passed to writeText in the isolated content-script world.
  const session = await context.newCDPSession(page);
  const worlds = [];
  session.on("Runtime.executionContextCreated", ({ context }) => worlds.push(context));
  await session.send("Runtime.enable");
  async function extensionEval(expression) {
    const world = worlds.findLast(c => c.origin.includes(id) || c.name === "BetterYouTube");
    assert(world, "Content script context exists");
    const { result, exceptionDetails } = await session.send("Runtime.evaluate", {
      contextId: world.id, expression
    });
    assert(!exceptionDetails, exceptionDetails?.exception?.description);
    return result.value;
  }
  await extensionEval('navigator.clipboard.writeText = async value => document.body.dataset.copied = value');
  const raw = "https://youtu.be/abcdefghijk?si=abc&list=A%20B&index=4&feature=shared&custom=a%2Bb&t=150#note";
  const clean = "https://youtu.be/abcdefghijk?list=A%20B&index=4&custom=a%2Bb&t=150#note";
  await page.evaluate(url => {
    const panel = document.createElement("yt-unified-share-panel-renderer");
    panel.innerHTML = '<div id="copy-link"><yt-copy-link-renderer><input id="share-url" readonly><button id="copy-button">Copy</button></yt-copy-link-renderer></div>';
    panel.querySelector("input").value = url;
    document.body.append(panel);
  }, raw);
  const linkIs = url => page.waitForFunction(url => document.querySelector("#share-url").value === url, url);
  await linkIs(clean);
  await page.click("#share-url");
  assert.equal(await page.getAttribute("body", "data-copied"), null);
  await page.click("#copy-button");
  assert.equal(await page.getAttribute("body", "data-copied"), clean);
  await page.locator("#share-url").evaluate((el, url) => el.value = url, raw.replace("150", "333"));
  await linkIs(clean.replace("150", "333"));
  await popup.click("#cleanLinks");
  await linkIs(raw.replace("150", "333"));
  await popup.click("#cleanLinks");
  await linkIs(clean.replace("150", "333"));
  const withoutQuery = "https://www.youtube.com/shorts/abcdefghijk";
  await page.locator("#share-url").evaluate((el, url) => el.value = url + "?si=abc", withoutQuery);
  await linkIs(withoutQuery);
  console.log("✓ Clean Share field and Copy action, timestamps, playlists, original encoding and toggle off");

  await checkTheatre(page, popup, small);

  // Stub only external boundaries in the throwaway test profile. Messages,
  // isolated-world scripts, storage, DOM updates and worker code are real.
  await worker.evaluate(() => {
    self.requests = [];
    self.fetch = async (target, options) => {
      const url = String(target);
      self.requests.push({ url, credentials: options.credentials });
      if (url.includes("sponsor.ajay.app")) {
        return Response.json([{ videoID: "abcdefghijk", segments: [
          { category: "intro", actionType: "skip", segment: [0, 5] },
          { category: "sponsor", actionType: "skip", segment: [1, 3] }
        ] }]);
      }
      if (url.includes("abcdefghijk")) return Response.json({ id: "abcdefghijk", dislikes: 123 });
      return new Response(null, { status: 503 });
    };
  });
  await page.goto(youtube + "/watch?v=abcdefghijk");
  await page.waitForSelector("html[data-byt-hide-shorts]");
  // DOM expandos are local to a world. Supply a playing video where the
  // content script sees it, and use a shared DOM attribute for the playhead.
  await extensionEval(`
    const stub = document.querySelector("video");
    stub.dataset.time = "1.5";
    Object.defineProperties(stub, {
      paused: { value: false }, duration: { value: 60 },
      currentTime: { get: () => Number(stub.dataset.time), set: t => stub.dataset.time = t }
    });
  `);
  assert.deepEqual(await worker.evaluate(() => self.requests), []);
  await popup.evaluate(() => { chrome.permissions.request = async () => false; });
  await popup.click("#returnDislikes");
  await popup.click("#enableService");
  await popup.waitForSelector("#status:not(:empty)");
  assert.equal(await popup.isChecked("#returnDislikes"), false);
  assert.deepEqual(await worker.evaluate(() => self.requests), []);
  await popup.evaluate(() => { chrome.permissions.request = async () => true; });
  await worker.evaluate(() => { chrome.permissions.contains = async () => true; });
  await popup.click("#returnDislikes");
  await popup.click("#enableService");
  await page.waitForSelector("#byt-dislikes");
  assert.match(await page.innerText("#byt-dislikes"), /≈123/);
  await popup.click("#sponsorBlock");
  await popup.click("#enableService");
  await page.locator("#movie_player").evaluate(player => {
    player.classList.add("ad-showing");
    player.querySelector("video").dispatchEvent(new Event("timeupdate"));
  });
  assert.equal(await page.getAttribute("video", "data-time"), "1.5");
  await page.locator("#movie_player").evaluate(player => player.classList.remove("ad-showing"));
  await page.waitForFunction(() => {
    const video = document.querySelector("video");
    video.dispatchEvent(new Event("timeupdate"));
    return video.dataset.time === "3";
  });
  await page.click("#byt-sponsor-notice button");
  assert.equal(await page.locator("video").evaluate(video => {
    video.dispatchEvent(new Event("timeupdate"));
    return Number(video.dataset.time);
  }), 1.5);
  const requests = await worker.evaluate(() => self.requests);
  assert.equal(requests.length, 2);
  assert(requests.every(r => r.credentials === "omit"));
  assert.match(requests[0].url, /votes\?videoId=abcdefghijk/);
  assert.match(requests[1].url, /skipSegments\/[a-f0-9]{4}\?/);
  assert(!requests[1].url.includes("abcdefghijk"));
  await nextVideo(page);
  await page.waitForSelector("#byt-dislikes", { state: "detached" });
  await worker.evaluate(async () => {
    for (let i = 0; i < 50 && self.requests.length < 4; i++) {
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  });
  const next = await worker.evaluate(() => self.requests.slice(2));
  assert.equal(next.length, 2, "Each service should load the next video after an in-page navigation");
  assert(next.some(request => request.url.includes("votes?videoId=lmnopqrstuv")));
  await popup.click("#sponsorBlock");
  await popup.click("#returnDislikes");
  assert.equal(await popup.isChecked("#returnDislikes"), false);
  assert.equal(await popup.isChecked("#sponsorBlock"), false);
  assert.deepEqual(unexpectedRequests, []);
  assert.deepEqual(errors, []);
  console.log("✓ Opt-in, denial, read-only provider lookups, skipping, Undo, dislike estimate and navigation");
}

(async () => {
  const context = await chromium.launchPersistentContext("", {
    headless: true, executablePath: process.env.CHROME_BIN,
    channel: process.env.CHROME_BIN ? undefined : "chromium",
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging", "--disable-background-networking"],
    viewport: { width: 3200, height: 1024 }
  });
  context.setDefaultTimeout(5000);
  try { await exercise(context); }
  finally { await context.close(); }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
