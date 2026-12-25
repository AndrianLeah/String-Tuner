# Screenshots

Every picture of the app is taken from the running app, not from the drawings: the README's, the
ones the installed app shows, and the link preview.

```sh
node scripts/screenshots/pictures.mjs            # all of them, about a minute
node scripts/screenshots/pictures.mjs phones og-  # those with one of these in the name
```

It builds the app and opens it in headless Chrome, with plucked strings in place of the microphone.
It needs Node 22 or later and Google Chrome; set `CHROME_PATH` to use another Chrome or Chromium.

- `pictures.mjs` lists the pictures and what is done in the app before each. Change it when the app's
  own markup changes.
- `strings.js` runs in the page: it is the microphone, with strings to pluck.
- `group.html` puts several phones side by side.
- `chrome.mjs` starts Chrome and drives it through the DevTools Protocol, with nothing beyond Node.
