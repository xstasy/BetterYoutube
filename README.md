# BetterYouTube

<img align="right" width="270" src="docs/popup.png" alt="BetterYouTube toolbar popup showing the seven settings and their defaults">

Fit more videos on screen, hide distractions, and share cleaner links on desktop YouTube. Open the Chrome toolbar popup to update all your YouTube tabs at once.

## What you can change

- **Expand subscriptions** — Show the full list when the sidebar has room for another channel. **Show less** keeps it collapsed in that tab.
- **Hide Shorts** — Clear Shorts from feeds, search, and navigation. Direct links still play.
- **Hide Playables** — Remove game shelves, cards, and shortcuts. Gaming videos stay visible.
- **Max videos per row** — Set a limit of 3–12 (default 6) on Home, Subscriptions, and channel video grids. Narrow windows show fewer columns. **Auto** restores YouTube’s layout.
- **Clean sharing links** — Strip tracking parameters while keeping timestamps and playlist positions.
- **SponsorBlock** — Skip community-marked sponsorships inside videos. **Undo** jumps back to the skipped segment.
- **Return Dislikes** — See an estimated dislike count beside the thumbs-down button. Hover for the full number.

The layout and sharing options are on by default. Both community features are opt-in. SponsorBlock leaves YouTube ads, intros, and outros alone.

<br clear="both">

## Install in Chrome

Requires **Chrome 120 or later**. No build step or Node.js installation is needed.

1. Clone this repository or choose **Code → Download ZIP** on GitHub and extract it.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`. Keep that folder in place.
4. Refresh any open YouTube tabs. Pin **BetterYouTube** from Chrome’s Extensions menu for quick access.

## Privacy and community data

BetterYouTube runs on `www.youtube.com` and `youtube.com`. Chrome stores your preferences locally. The extension writes a cleaned link when you choose **Copy** and never reads your clipboard.

Each community feature asks for its own permission and only looks up videos on regular watch pages. Turning it off stops lookups and requests removal of that permission.

| Service | What it receives |
| --- | --- |
| [SponsorBlock](https://sponsor.ajay.app/) | The [first four characters of the video ID’s SHA-256 hash](https://github.com/ajayyy/SponsorBlock/wiki/K-Anonymity). Matching happens locally. Data is licensed under [CC BY-NC-SA 4.0](https://github.com/ajayyy/SponsorBlock/wiki/Database-and-API-License). |
| [Return YouTube Dislike](https://returnyoutubedislike.com/) | The full video ID, including for unlisted videos. Estimates use archived data and community votes. See the [API usage terms](https://returnyoutubedislike.com/docs/usage-rights). |

Enabled services can see your IP address. BetterYouTube sends no account credentials, votes, submissions, or skip reports. If a lookup fails, playback continues normally.

## Development

After editing the extension, reload it at `chrome://extensions` and refresh YouTube.

Run the browser tests with Node.js 20 or later.

```sh
npm ci
npx playwright install chromium
npm test
```

To use an existing Chrome installation, skip the Chromium download and run `CHROME_BIN=/path/to/chrome npm test`. The tests load the unpacked extension in a temporary profile and simulate YouTube pages, playback, clipboard writes, permission prompts, and community responses.
