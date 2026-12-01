# Screenshots

The pictures in the README are taken from the running app, not from the mockups: the production
build in headless Chrome, with an oscillator in place of the microphone so the tuner has
something to tune.

| Script       | Makes                          | What it shows                                                                                                              |
| ------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `sheets.mjs` | `docs/screenshots/sheets.webp` | Two phones: the list of tunings (dark) and Settings (light) over a tuning in progress, three strings confirmed and G3 flat |

```sh
node scripts/screenshots/sheets.mjs
```

It builds the app, serves the build with `vite preview`, takes the screens, composes them with
`sheets.html` and writes the WebP in place. It needs Node 22 or later and Google Chrome; set
`CHROME_PATH` to use another Chrome or Chromium.

- `chrome.mjs` starts headless Chrome and drives it through the DevTools Protocol, with no
  dependency beyond Node.
- `sheets.html` is the composition: the dark background under a veil of `--bg-base`, the screens
  at 0.9× in a 10 px bezel, 1100 × 920.

The other pictures in `docs/screenshots` and `public/screenshots` were made the same way (PR #6),
but have no script yet.
