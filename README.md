# Always Dark

Always Dark is a browser extension for Chrome and Firefox that gives light web pages a dark theme and leaves pages that are already dark alone. It is for people who browse mostly at night, or who find bright white pages tiring, and who want sites that already have a dark theme to keep their own design instead of being inverted a second time.

Unlike extensions that restyle every page, Always Dark first checks whether a page already looks dark. Only light pages are changed.

### Features

- **Darkens light pages only.** Pages that declare a dark colour scheme, use a dark theme class or attribute, or simply look dark on screen are left as they are.
- **Keeps photos and video in their real colours.** Images, videos, and photo backgrounds are not inverted. Small icons and SVG images are, so they stay visible on the dark page.
- **Leaves page layout alone.** The theme is a single overlay on top of the page, so fixed headers, sticky menus, and scrolling keep working.
- **Covers dialogs, popovers, and fullscreen content.** Modal dialogs, popovers, and light fullscreen content (such as a slide show) are darkened too. Fullscreen video players are left as they are.
- **Five themes.** Choose Dark, Dim, Black, Warm, or the light Sepia paper theme in the popup.
- **Pause per site.** Turn it off for one site from the toolbar popup; every other site stays dark.
- **Keyboard shortcut.** <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> turns it on or off everywhere.
- **Prints normally.** Printed pages come out in their original colours.
- **No data collection.** Settings stay in the browser's local extension storage. The extension makes no network requests.

### How it works

`content.js` runs in every page. In the top frame it decides whether the page already looks dark, using, in order:

1. the page's `color-scheme` (CSS or `<meta name="color-scheme">`),
2. common theme attributes and classes such as `data-theme="dark"` or `class="dark-mode"`,
3. the background colour of `<html>` and `<body>`,
4. the colours actually on screen at nine points across the viewport.

If the page is light, `dark.css` places a fixed overlay over it with `backdrop-filter: invert(1) hue-rotate(180deg)`, and gives images and video the inverse filter so their colours come out unchanged. Each theme is a variation of that overlay filter, with a matching filter for media; the Sepia paper theme multiplies a cream colour over the page instead of inverting it. The page is checked again as it loads and whenever its theme attributes change, so a site that switches to its own dark theme is released automatically.

## Installation

### Requirements

| Browser | Minimum version |
| --- | --- |
| Google Chrome, or another Chromium browser (Edge, Brave, Vivaldi, Opera) | 111 |
| Mozilla Firefox | 128 |

To build the packages yourself you also need:

- Bash
- [jq](https://jqlang.org/)
- zip

### Build the packages

Run the build script from the project folder:

```bash
./build.sh
```

Expected output:

```text
built /path/to/dark_theme_only/dist/always-dark-chrome-1.0.0.zip
built /path/to/dark_theme_only/dist/always-dark-firefox-1.0.0.xpi
```

To build only one browser, name it:

```bash
./build.sh chrome
./build.sh firefox
```

The script also leaves the unpacked files in `dist/chrome/` and `dist/firefox/`.

### Install in Chrome

Chrome installs extensions from outside the Chrome Web Store only in developer mode.

1. Open `chrome://extensions` in the address bar.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked**.
4. Select the project folder itself, or `dist/chrome/` after a build.
5. Optional: click the puzzle-piece icon in the toolbar and pin **Always Dark** so its button is always visible.

Pages that were already open before you installed the extension are darkened the next time you reload them, or as soon as you click the extension's toolbar button on them.

To update after changing the source, click the reload icon on the Always Dark card in `chrome://extensions`, then reload your open tabs. If the popup still shows an old message, Chrome is still running the previous copy: reload the extension again.

The same steps work in Edge (`edge://extensions`), Brave (`brave://extensions`), and other Chromium browsers.

### Install in Firefox

Release versions of Firefox install only add-ons that Mozilla has signed. Choose one of these options.

#### Option 1: Try it until Firefox restarts

1. Build the package with `./build.sh firefox`.
2. Open `about:debugging#/runtime/this-firefox` in the address bar.
3. Click **Load Temporary Add-on…**.
4. Select `dist/always-dark-firefox-1.0.0.xpi`, or `dist/firefox/manifest.json`.

The add-on stays installed until Firefox closes. To update it, click **Reload** on its card in the same page.

#### Option 2: Install it permanently with a signed package

1. Open `build.sh` and replace the placeholder add-on ID in `GECKO_ID` (`always-dark@dark-theme-only`) with your own, in the form `name@your-domain`. Once you publish with an ID, never change it: Firefox uses it to match updates and stored settings.
2. Build the package with `./build.sh firefox`.
3. Sign in at the [Firefox Add-on Developer Hub](https://addons.mozilla.org/developers/) and submit `dist/always-dark-firefox-1.0.0.xpi`. Choose **On your own** to get a signed file that is not listed publicly, or **On this site** to publish it.
4. Open the signed `.xpi` you get back in Firefox, or drag it onto a Firefox window, and confirm the install.

#### Option 3: Install the unsigned package in Developer Edition or Nightly

[Firefox Developer Edition](https://www.mozilla.org/firefox/developer/) and Nightly can install unsigned add-ons. Release Firefox ignores this setting.

1. Open `about:config` and accept the warning.
2. Set `xpinstall.signatures.required` to `false`.
3. Open `about:addons`, click the gear icon, choose **Install Add-on From File…**, and select `dist/always-dark-firefox-1.0.0.xpi`.

#### Site access in Firefox

Firefox asks for permission to access your data on all websites when you install the add-on. Always Dark needs it to check and darken pages. If you declined it, open `about:addons`, select **Always Dark**, open the **Permissions** tab, and turn on **Access your data for all websites**.

## Usage

Once installed, Always Dark is on everywhere. Open any light website and it turns dark. Sites that are already dark look unchanged.

Click the Always Dark button in the toolbar to open the popup:

| Control | What it does |
| --- | --- |
| **Dark mode everywhere** | Turns the extension on or off on every site. |
| **Theme** | Chooses how light pages look, on every site. See [Themes](#themes). |
| **Pause on this site** | Leaves the current site in its own colours. The setting covers the whole host name (for example `en.wikipedia.org`). All local `file://` pages share one setting, shown as **Local files**. |

The line at the bottom of the popup tells you what the extension is doing on the current tab:

| Message | Meaning |
| --- | --- |
| Applying the *name* theme to this page. | The page was light and the chosen theme is applied. |
| This page already has a dark theme. Leaving it alone. | The page was detected as dark and is unchanged. |
| Paused here. This site keeps its own appearance. | You paused the current site. |
| Off everywhere. Pages keep their own appearance. | **Dark mode everywhere** is off. |
| The browser blocks extensions on this page. | See below. |

Press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> to turn the extension on or off everywhere without opening the popup. When it is off, the toolbar button shows an **OFF** badge. To change the shortcut, open `chrome://extensions/shortcuts` in Chrome, or `about:addons` → gear icon → **Manage Extension Shortcuts** in Firefox.

### Pages the extension cannot change

Browsers do not let any extension change some pages. On these, the popup says the browser blocks extensions:

- browser pages such as `chrome://…`, `edge://…`, and `about:…`,
- the Chrome Web Store and addons.mozilla.org,
- the built-in PDF viewer and `view-source:` pages,
- in Chrome, `file://` pages unless you turn on **Allow access to file URLs** on the extension's card in `chrome://extensions`.

### Themes

| Theme | Background | Text | Photos and video |
| --- | --- | --- | --- |
| **Dark** (default) | black | white | real colours |
| **Dim** | dark grey | soft grey | real colours, except the deepest blacks turn dark grey |
| **Black** | true black, also for off-white pages (good on OLED screens) | white | real colours |
| **Warm** | warm near-black | cream | warmed and dimmed, like a night light |
| **Sepia paper** | cream | dark | tinted cream |

Sepia paper is a light theme: light pages stay light but become warmer and easier to read for long stretches. Like the dark themes, it leaves pages that are already dark unchanged.

### Known limitations

- Images drawn on a `<canvas>` (some maps, charts, and games) are inverted along with the page.
- Fullscreen video players keep their original colours; only other fullscreen content is darkened.
- A page with mostly mid-tone colours, neither clearly light nor clearly dark, is treated as light and darkened.
- On a slow page, the screen can stay dark for up to 1.5 seconds while the extension decides.

## Project layout

| File | Purpose |
| --- | --- |
| `manifest.json` | Extension manifest (Manifest V3). Used as is for Chrome; `build.sh` derives the Firefox manifest from it. |
| `background.js` | Toolbar badge, title, and keyboard shortcut. |
| `content.js` | Detects dark pages and switches the theme on or off in each page and frame. |
| `dark.css` | The dark overlay and the rules that keep media in their real colours. |
| `popup.html`, `popup.css`, `popup.js` | The toolbar popup. |
| `icons/` | Extension icons. `icon.svg` is the source; the PNG files are what the browsers use. |
| `CHANGELOG.md` | Notable changes in each version. |
| `LICENSE` | MIT license. Included in both packages. |
| `build.sh` | Builds `dist/always-dark-chrome-<version>.zip` and `dist/always-dark-firefox-<version>.xpi`. |

## Contributing

Contributions are welcome. To work on the extension:

1. Load the project folder unpacked in Chrome (see [Install in Chrome](#install-in-chrome)), or build and load the temporary add-on in Firefox (see [Option 1](#option-1-try-it-until-firefox-restarts)).
2. Edit the source files in the project root. `dist/` is generated output: do not edit it.
3. Reload the extension, then reload the tabs you are testing.
4. Test in both browsers before submitting a change, on a light page, an already-dark page, a page with an embedded video, and a page you have paused.
5. If you change `build.sh`, check it with [ShellCheck](https://www.shellcheck.net/):

   ```bash
   shellcheck build.sh
   ```

## License

[MIT](./LICENSE)
