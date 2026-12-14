# Form Maker

Hugo builds [/tools/form-maker/](content/tools/form-maker.md) from a local copy of the editor. Regular site builds need only Hugo. The page uses the shared navigation, metadata, and footer. Its [layout](layouts/tools/form-maker/single.html) loads the editor script and [stylesheet](assets/css/form-maker.css) only on this page.

## Updating the editor

Edit the Form Maker repository’s `codex/website` branch. The shared editor markup, samples, behavior, and styles live in its `src/` directory. The layout and export engines can receive fixes from the standalone branch separately. The site keeps the resulting distribution in `assets/form-maker/`. Regenerating it replaces local edits to those files.

For a fresh Form Maker checkout, use Node 22.13 or newer, run `npm ci` in that checkout, and install Chromium for the browser tests with `npx playwright install chromium`. The sync and offline archive checks also use `unzip`.

From this website checkout, set the path to the website edition of Form Maker.

```sh
form_maker=/path/to/form_maker
```

The current distribution includes [source fixes and browser tests](scripts/form-maker-website.patch) for missing preview borders in Brave, Safari resize errors, and padding changes after correcting an invalid row. Apply the patch once if the Form Maker website branch still needs these changes. Skip this step once the fixes are upstream.

```sh
git -C "$form_maker" apply --check "$PWD/scripts/form-maker-website.patch" &&
    git -C "$form_maker" apply "$PWD/scripts/form-maker-website.patch"
```

Run the checks and refresh the site assets.

```sh
npm --prefix "$form_maker" test
npm --prefix "$form_maker" run test:browser
./scripts/sync-form-maker.sh "$form_maker"
git status --short -- assets/form-maker
node --test tests/*.test.js
```

The script checks that the offline ZIP contains the freshly built HTML before copying the editor, three fonts, licenses, and archive. This catches stale website assets left behind by a standalone build. Keep the file list in the script in sync with the editor’s build if its assets change.

## Previewing the integration

Run the server from the site checkout. The in-memory preview leaves `public/` untouched.

```sh
hugo server --bind 127.0.0.1 --baseURL http://127.0.0.1:1417/ --port 1417 --renderToMemory --disableLiveReload --environment production --minify
```

Open the [local catalogue](http://127.0.0.1:1417/tools/) and choose Form Maker. To exercise the actual Hugo page, run the following in the Form Maker checkout while the server is running.

```sh
FORM_MAKER_URL=http://127.0.0.1:1417/tools/form-maker/ node tests/browser.mjs
```

The test compares the downloaded archive with the local offline build and checks the editor and exports using a simulated clipboard. For a native application check, follow the Word and Pages instructions in the Form Maker README.
