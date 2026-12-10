#!/bin/bash
#
# Build Always Dark for Chrome and Firefox from the same source.
#
#   ./build.sh            build both
#   ./build.sh chrome     build only the Chrome zip
#   ./build.sh firefox    build only the Firefox .xpi
#
# Used by the release workflows in .github/ and .gitea/, and works locally.
#
# Output goes to dist/:
#   dist/always-dark-chrome-<version>.zip    upload to the Chrome Web Store,
#                                            or unzip and "Load unpacked"
#   dist/always-dark-firefox-<version>.xpi   upload to addons.mozilla.org,
#                                            or load in about:debugging
#
# Chrome uses manifest.json as it is. For Firefox the manifest is rewritten:
# Firefox runs the background as an event page (background.scripts) instead
# of a service worker, and needs an add-on ID in browser_specific_settings.

set -e -u -o pipefail

readonly E_USAGE=64
readonly E_MISSING_TOOL=69
readonly E_MISSING_FILE=66
readonly E_XCD=70

# The add-on ID ties a Firefox install to its stored settings and to its
# addons.mozilla.org listing. Once published it must never change.
readonly GECKO_ID='always-dark@ebal'
# addons.mozilla.org requires new add-ons to declare data collection
# (data_collection_permissions), which Firefox understands from 140 and
# Firefox for Android from 142. Both are above what the extension itself
# needs (:popover-open, Firefox 125).
readonly GECKO_MIN_VERSION='140.0'
readonly GECKO_ANDROID_MIN_VERSION='142.0'

readonly SOURCE_FILES=(
  manifest.json
  background.js
  content.js
  shadow-hook.js
  dark.css
  popup.html
  popup.css
  popup.js
  icons/icon16.png
  icons/icon32.png
  icons/icon48.png
  icons/icon128.png
  LICENSE
)

script_dir=''
dist_dir=''
version=''

usage() {
  echo "usage: $0 [chrome|firefox|all]" >&2
  exit "$E_USAGE"
}

require_tool() {
  local tool="$1"
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "error: '$tool' is required but not installed" >&2
    exit "$E_MISSING_TOOL"
  fi
}

check_sources() {
  local file=''
  for file in "${SOURCE_FILES[@]}"; do
    if [ ! -f "$script_dir/$file" ]; then
      echo "error: missing source file: $file" >&2
      exit "$E_MISSING_FILE"
    fi
  done
}

# Copy the sources into a fresh staging directory.
stage() {
  local stage_dir="$1"
  local file=''

  rm -rf "$stage_dir"
  mkdir -p "$stage_dir/icons"
  for file in "${SOURCE_FILES[@]}"; do
    cp "$script_dir/$file" "$stage_dir/$file"
  done
}

# Zip a staging directory into an archive with manifest.json at its root.
package() {
  local stage_dir="$1"
  local archive="$2"

  rm -f "$archive"
  # -X drops extra file attributes, -D leaves out directory entries; both
  # keep the archive plain, as the stores expect.
  (cd "$stage_dir" || exit "$E_XCD"; zip -q -X -D -r "$archive" .)
  echo "built $archive"
}

build_chrome() {
  local stage_dir="$dist_dir/chrome"
  stage "$stage_dir"
  package "$stage_dir" "$dist_dir/always-dark-chrome-$version.zip"
}

build_firefox() {
  local stage_dir="$dist_dir/firefox"
  stage "$stage_dir"

  jq \
    --arg id "$GECKO_ID" \
    --arg min "$GECKO_MIN_VERSION" \
    --arg android_min "$GECKO_ANDROID_MIN_VERSION" \
    'del(.minimum_chrome_version)
     | .background = { scripts: [.background.service_worker] }
     | .browser_specific_settings = {
         gecko: {
           id: $id,
           strict_min_version: $min,
           data_collection_permissions: { required: ["none"] }
         },
         gecko_android: { strict_min_version: $android_min }
       }' \
    "$script_dir/manifest.json" >"$stage_dir/manifest.json"

  package "$stage_dir" "$dist_dir/always-dark-firefox-$version.xpi"
}

main() {
  local target="${1:-all}"

  case "$target" in
    chrome|firefox|all) ;;
    *) usage ;;
  esac

  require_tool jq
  require_tool zip

  script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  dist_dir="$script_dir/dist"
  check_sources

  version="$(jq -r '.version' "$script_dir/manifest.json")"
  mkdir -p "$dist_dir"

  if [ "$target" = 'chrome' ] || [ "$target" = 'all' ]; then
    build_chrome
  fi
  if [ "$target" = 'firefox' ] || [ "$target" = 'all' ]; then
    build_firefox
  fi
}

main "$@"
