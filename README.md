# Always Dark

Always Dark is a browser extension for Chrome and Firefox that gives light web pages a dark theme and leaves pages that are already dark alone. It is for people who browse mostly at night, or who find bright white pages tiring, and who want sites that already have a dark theme to keep their own design instead of being inverted a second time.

Unlike extensions that restyle every page, Always Dark first checks whether a page already looks dark. Only light pages are changed.

### Features

- **Darkens light pages only.** Pages that declare a dark colour scheme, use a dark theme class or attribute, or simply look dark on screen are left as they are.
- **Keeps photos and video in their natural colours.** Images, videos, and photo backgrounds are not inverted: skin tones, sky, foliage and other natural colours come out exactly as they are. Very vivid colours are muted under the dark themes (see [Known limitations](#known-limitations)). Small icons and SVG images are inverted, so they stay visible on the dark page.
- **Leaves page layout alone.** The theme is a single overlay on top of the page, so fixed headers, sticky menus, and scrolling keep working.
- **Works with web components.** Sites built from web components, such as Home Assistant, get the same treatment: images, dialogs and photo backgrounds inside components are handled too.
- **Covers dialogs, popovers, and fullscreen content.** Modal dialogs, popovers, and light fullscreen content (such as a slide show) are darkened too. Fullscreen video players are left as they are.
- **Seventeen themes.** Choose Dark, Dim, Black, Warm, or the light Sepia paper theme; one of six dark editor palettes (Tokyo Night, Catppuccin, Nord, Dracula, Gruvbox, Solarized); or one of six light pastel palettes (Catppuccin Latte, Rosé Pine Dawn, Mint, Lavender, Peach, Sky).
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

If the page is light, `dark.css` places a fixed overlay over it with `backdrop-filter: invert(1) hue-rotate(180deg)`, and gives images and video the inverse filter so their colours come out unchanged, except for very vivid colours, which the inversion cannot reproduce (see [Known limitations](#known-limitations)). Each theme is a variation of that overlay filter, with a matching filter for media; the Sepia paper theme multiplies a cream colour over the page instead of inverting it. The page is checked again as it loads and whenever its theme attributes change, so a site that switches to its own dark theme is released automatically.

Web components keep their content in shadow roots, which `dark.css` cannot reach. `shadow-hook.js` runs in the page's own JavaScript world and announces every new shadow root; `content.js` also finds existing ones (open and closed) while it scans the page. It adds one shared stylesheet with the media, dialog and fullscreen rules to every shadow root, through `adoptedStyleSheets`, without changing the component's own content. The sheet is emptied while the page is not darkened.

## Installation

### Requirements

| Browser | Minimum version |
| --- | --- |
| Google Chrome, or another Chromium browser (Edge, Brave, Vivaldi, Opera) | 111 |
| Mozilla Firefox | 140 (Firefox for Android: 142) |

To build the packages yourself you also need:

- Bash
- [jq](https://jqlang.org/)
- zip

### Get the source

Ready-made packages are attached to each [GitHub release](https://github.com/ebal/always-dark/releases). To build them yourself, or to load the extension unpacked, clone the repository:

```bash
git clone https://github.com/ebal/always-dark.git
cd always-dark
```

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

#### Option 1: From addons.mozilla.org (recommended)

Every release is submitted to addons.mozilla.org, where Mozilla reviews and signs it. Install Always Dark from there, and Firefox keeps it up to date. A new version shows up only after Mozilla's review, which can take from minutes to a few days; until the first version is approved, the add-on cannot be found there yet.

#### Option 2: Try it until Firefox restarts

1. Build the package with `./build.sh firefox`, or download the `.xpi` attached to a GitHub or Gitea release.
2. Open `about:debugging#/runtime/this-firefox` in the address bar.
3. Click **Load Temporary Add-on…**.
4. Select `dist/always-dark-firefox-1.0.0.xpi`, or `dist/firefox/manifest.json`.

The add-on stays installed until Firefox closes. To update it, click **Reload** on its card in the same page.

#### Option 3: Install the unsigned package in Developer Edition, Nightly or LibreWolf

[Firefox Developer Edition](https://www.mozilla.org/firefox/developer/), Nightly and LibreWolf can install unsigned add-ons, such as the `.xpi` attached to a release. Release Firefox ignores this setting.

1. Open `about:config` and accept the warning.
2. Set `xpinstall.signatures.required` to `false`.
3. Open `about:addons`, click the gear icon, choose **Install Add-on From File…**, and select the `.xpi`.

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
| **Dark** (default) | black | white | natural colours; vivid colours muted |
| **Dim** | dark grey | soft grey | natural colours, except the deepest blacks turn dark grey; vivid colours muted |
| **Black** | true black, also for off-white pages (good on OLED screens) | white | natural colours; vivid colours muted |
| **Warm** | warm near-black | cream | warmed and dimmed, like a night light |
| **Sepia paper** | cream | dark | tinted cream |
| **Tokyo Night** | `#1a1b26` | `#c0caf5` | tinted with the palette |
| **Catppuccin** (Mocha) | `#1e1e2e` | `#cdd6f4` | tinted with the palette |
| **Nord** | `#2e3440` | `#d8dee9` | tinted with the palette |
| **Dracula** | `#282a36` | `#f8f8f2` | tinted with the palette |
| **Gruvbox** (dark) | `#282828` | `#ebdbb2` | tinted with the palette |
| **Solarized** (dark) | `#002b36` | `#839496` | tinted with the palette, and flatter |
| **Catppuccin Latte** (light) | `#eff1f5` | `#4c4f69` | close to their real colours, slightly softened |
| **Rosé Pine Dawn** (light) | `#faf4ed` | `#575279` | close to their real colours, slightly softened |
| **Mint** (light) | `#eaf6ee` | `#2e4a3b` | close to their real colours, slightly softened |
| **Lavender** (light) | `#f1edf9` | `#3e3558` | close to their real colours, slightly softened |
| **Peach** (light) | `#fdf0e7` | `#5a3e33` | close to their real colours, slightly softened |
| **Sky** (light) | `#eaf3fb` | `#2b4159` | close to their real colours, slightly softened |

The palette themes use the exact background and text colours of the palettes named. A page's white background becomes the palette's background, its black text the palette's text colour, and the colours in between are mapped onto the palette in the same way; links and buttons get palette-tinted versions of their own colours rather than the palette's accent colours. Modal dialogs and popovers are drawn above the page's layers and get a neutral dark version instead. The palettes come from [Tokyo Night](https://github.com/tokyo-night/tokyo-night-vscode-theme), [Catppuccin](https://catppuccin.com), [Nord](https://www.nordtheme.com), [Dracula](https://draculatheme.com), [Gruvbox](https://github.com/morhetz/gruvbox) and [Solarized](https://ethanschoonover.com/solarized/).

The light palettes are pastel versions of a page: its white background becomes the pastel background and its black text the palette's softer text colour, both exactly. All of them keep a contrast of at least 6.7:1 between text and background. Catppuccin Latte and Rosé Pine Dawn come from [Catppuccin](https://catppuccin.com) and [Rosé Pine](https://rosepinetheme.com); Mint, Lavender, Peach and Sky are Always Dark's own. Like Sepia paper, the light palettes leave pages that are already dark unchanged.

Sepia paper is a light theme: light pages stay light but become warmer and easier to read for long stretches. Like the dark themes, it leaves pages that are already dark unchanged.

### Known limitations

- **Very vivid colours in photos are muted under the dark themes** (Dark, Dim, Black, Warm and the dark palettes). The page filter, `invert(1) hue-rotate(180deg)`, keeps the differences between a colour's red, green and blue values and only shifts all three by the same grey amount. To show a photo correctly through it, the photo is shifted the opposite way first, and for strongly saturated colours that shift would need values outside the range a screen can show, so the browser clips them. Natural colours are not affected; logos, brand colours and graphics with pure primaries are:

  | Colour | Original | Shown under Dark |
  | --- | --- | --- |
  | Skin tones, sky blue, grass green, teal, greys | | unchanged |
  | Orange | `#f08c1e` | `#ed8931`, barely different |
  | Saturated red | `#dc2828` | `#b84343` |
  | Yellow | `#f0dc28` | `#deca95`, beige |
  | Pure blue | `#0000ff` | `#202044`, dark navy |

  No CSS filter can avoid this, because there is no colour the overlay would turn into these. Sepia paper and the light palettes do not invert the page and are not affected.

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
| `shadow-hook.js` | Runs in the page's own world and announces new shadow roots to `content.js`. |
| `dark.css` | The theme overlay and the rules that keep media in their natural colours. |
| `popup.html`, `popup.css`, `popup.js` | The toolbar popup. |
| `icons/` | Extension icons. `icon.svg` is the source; the PNG files are what the browsers use. |
| `CHANGELOG.md` | Notable changes in each version. |
| `LICENSE` | MIT license. Included in both packages. |
| `build.sh` | Builds `dist/always-dark-chrome-<version>.zip` and `dist/always-dark-firefox-<version>.xpi`. |
| `amo-metadata.json` | addons.mozilla.org listing details and notes for Mozilla's reviewers. |
| `tools/release-notes.sh` | Prints a version's CHANGELOG section after checking it matches `manifest.json`. |
| `tools/gitea-release.sh` | Creates a Gitea release and uploads the packages. |
| `.github/workflows/release.yml`, `.gitea/workflows/release.yml` | Release workflows (see [Releasing](#releasing)). |

## Contributing

Contributions are welcome. To work on the extension:

1. Load the project folder unpacked in Chrome (see [Install in Chrome](#install-in-chrome)), or build and load the temporary add-on in Firefox (see [Option 2](#option-2-try-it-until-firefox-restarts)).
2. Edit the source files in the project root. `dist/` is generated output: do not edit it.
3. Reload the extension, then reload the tabs you are testing.
4. Test in both browsers before submitting a change, on a light page, an already-dark page, a page with an embedded video, and a page you have paused.
5. If you change `build.sh`, check it with [ShellCheck](https://www.shellcheck.net/):

   ```bash
   shellcheck build.sh
   ```

## Releasing

Releases follow [Semantic Versioning](https://semver.org/). To release version `X.Y.Z`:

1. Set `"version"` in `manifest.json` to `X.Y.Z`.
2. In `CHANGELOG.md`, move the `[Unreleased]` entries into a new `## [X.Y.Z] - YYYY-MM-DD` section and update the links at the bottom.
3. Commit, tag, and push to Gitea first, then GitHub:

   ```bash
   git commit -am "chore(release): X.Y.Z"
   git tag -a vX.Y.Z -m "Always Dark X.Y.Z"
   git push origin main vX.Y.Z
   git push github main vX.Y.Z
   ```

Pushing the tag starts the release workflow on both hosts. It checks that the tag matches `manifest.json`, builds both packages, and attaches them to a release whose notes are the version's CHANGELOG section.

On GitHub, a second job (`amo`) lints the Firefox build with Mozilla's [`web-ext`](https://extensionworkshop.com/documentation/develop/getting-started-with-web-ext/) and submits it to addons.mozilla.org on the listed channel, using the listing details in `amo-metadata.json`. It needs the repository secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` (API keys from <https://addons.mozilla.org/developers/addon/api/key/>) and is skipped without them. It does not wait for Mozilla's review. AMO accepts each version only once, so only GitHub submits; Gitea never does.

To run the same lint locally with Docker:

```bash
./build.sh firefox
docker run --rm -v "$PWD/dist/firefox:/ext:ro" node:22.11.0-alpine3.20 \
  npx --yes web-ext@10.8.0 lint --source-dir /ext
```

## License

[MIT](./LICENSE)
