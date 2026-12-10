# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.1] - 2026-12-10

### Changed

- Describe photo colours accurately in the README and the addons.mozilla.org listing: natural colours are kept exactly, very vivid colours are muted under the dark themes, and why.

## [1.2.0] - 2026-12-10

### Added

- Add six palette themes with the exact background and text colours of Tokyo Night, Catppuccin (Mocha), Nord, Dracula, Gruvbox (dark) and Solarized (dark).
- Add six light pastel palettes for light pages: Catppuccin Latte, Rosé Pine Dawn, Mint, Lavender, Peach and Sky.

## [1.1.0] - 2026-12-10

### Added

- Handle web components (shadow DOM), as used by Home Assistant and many other sites: images, video, photo backgrounds, dialogs, popovers and fullscreen content inside components now follow the theme like the rest of the page.

### Fixed

- Fix pages built from web components freezing while the extension checked whether they were already dark.

## [1.0.0] - 2026-12-10

### Added

- Give light web pages a dark theme, and leave pages that are already dark unchanged.
- Detect dark pages from their colour scheme, common theme attributes and classes, background colours, and the colours actually on screen.
- Check the page again while it loads and when its theme changes, so a site that switches to its own dark theme is left alone.
- Keep photos, videos, and photo backgrounds in their real colours; leave small icons and SVG images inverted so they stay visible.
- Darken modal dialogs, popovers, and light fullscreen content such as slide shows; leave fullscreen video players in their own colours.
- Keep images inside embedded frames in their real colours.
- Show a dark screen while a page is checked, instead of a white flash.
- Add a toolbar popup to turn dark mode on or off everywhere and to pause it on the current site.
- Choose one of five themes in the popup: Dark, Dim, Black (OLED), Warm, and the light Sepia paper.
- Add the <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> shortcut to turn dark mode on or off everywhere, with an **OFF** badge on the toolbar button.
- Pause all local `file://` pages together, shown as **Local files** in the popup.
- Darken tabs that were already open before install as soon as the toolbar button is clicked.
- Print pages in their original colours.
- Support Firefox 140 and later, and Firefox for Android 142 and later; `build.sh` builds the Firefox `.xpi` and the Chrome `.zip` from the same source.
- Publish each release on GitHub and Gitea with both packages, and submit it to addons.mozilla.org.
- Add a README with install steps for Chrome and Firefox.
- License the project under the MIT license.

[unreleased]: https://github.com/ebal/always-dark/compare/v1.2.1...HEAD
[1.2.1]: https://github.com/ebal/always-dark/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/ebal/always-dark/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/ebal/always-dark/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/ebal/always-dark/releases/tag/v1.0.0
