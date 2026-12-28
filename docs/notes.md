# Privacy and community data

BetterYouTube runs on `www.youtube.com` and `youtube.com`. Chrome stores your preferences locally. The extension writes a cleaned link when you choose **Copy** and never reads your clipboard.

Each community feature asks for its own permission and only looks up videos on regular watch pages. Turning it off stops lookups and requests removal of that permission.

| Service | What it receives |
| --- | --- |
| [SponsorBlock](https://sponsor.ajay.app/) | The [first four characters of the video ID’s SHA-256 hash](https://github.com/ajayyy/SponsorBlock/wiki/K-Anonymity). Matching happens locally. Data is licensed under [CC BY-NC-SA 4.0](https://github.com/ajayyy/SponsorBlock/wiki/Database-and-API-License). |
| [Return YouTube Dislike](https://returnyoutubedislike.com/) | The full video ID, including for unlisted videos. Estimates use archived data and community votes. See the [API usage terms](https://returnyoutubedislike.com/docs/usage-rights). |

Enabled services can see your IP address. BetterYouTube sends no account credentials, votes, submissions, or skip reports. If a lookup fails, playback continues normally.

# Development

After editing the extension, reload it at `chrome://extensions` and refresh YouTube.

Run the browser tests with Node.js 20 or later.

```sh
npm ci
npx playwright install chromium
npm test
```

To use an existing Chrome installation, skip the Chromium download and run `CHROME_BIN=/path/to/chrome npm test`. The tests load the unpacked extension in a temporary profile and simulate YouTube pages, playback, clipboard writes, permission prompts, and community responses.
