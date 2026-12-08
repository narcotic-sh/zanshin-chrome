# 残心 / Zanshin for Chrome

Visualize and navigate YouTube videos by speaker. 

![The segments bar in YouTube's player](screenshot.jpg)

Click the speakers button in the player controls. The progress bar becomes a segments bar, each color corresponding to one speaker. Click any speaker segment to seek to the beginning of it, and right-click to seek to any position. Right-click the speakers button to bring up the
speakers panel, where you can give each speaker a different playback speed, and even disable (auto-skip) speakers.

The speakers are identified (i.e. diarization) fully locally, in Chrome. The audio never leaves. The models (about 17 MB) are downloaded once from `models.senko.sh`.

Zanshin for Chrome will be on the Chrome Web Store soon.

## Zanshin

[Zanshin](https://github.com/narcotic-sh/zanshin) is a media player that lets
you navigate by speaker. This extension brings its segments bar and speakers
panel to YouTube's own player.

## Senko

Zanshin is powered by [Senko](https://github.com/narcotic-sh/senko), a very
fast speaker diarization pipeline. The extension runs senko.wgsl, a WebGPU
port of Senko. This repository has a built copy of it in
[`extension/vendor/senko.wgsl`](extension/vendor/senko.wgsl). senko.wgsl's
own repository, with its source, is coming soon.

## Build

You need [Node.js](https://nodejs.org) 22 or later and
[pnpm](https://pnpm.io).

```sh
pnpm install
pnpm build
```

This puts the extension in `dist/`. To load it into Chrome (124 or later):

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.

After building again, press the reload button on the extension's card and
reload any open YouTube tabs.

`pnpm test:bar` runs the tests that need no network. It needs
[uv](https://docs.astral.sh/uv/).

## License

[MIT](LICENSE). Third-party software and models are credited in
[`THIRD_PARTY_LICENSES`](THIRD_PARTY_LICENSES).
