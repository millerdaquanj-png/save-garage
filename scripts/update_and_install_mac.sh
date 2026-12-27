#!/bin/bash
# Syncs your custom Save Garage fork with upstream NotHGM/save-garage, runs custom & regression tests,
# rebuilds the native Apple Silicon macOS SaveGarage.app, and installs it into /Applications.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"

echo "==> 1/5 Checking working tree..."
if [ -n "$(git status --porcelain)" ]; then
  echo "Error: working tree has uncommitted changes. Commit or stash them before syncing." >&2
  exit 1
fi

echo "==> 2/5 Fetching upstream NotHGM/save-garage (origin/main)..."
git fetch origin main

echo "==> 3/5 Merging origin/main into $(git branch --show-current)..."
if ! git merge --no-edit origin/main; then
  echo "Merge conflict detected. Resolve conflicts, then re-run this script (or run 'git merge --abort')." >&2
  exit 1
fi

echo "==> 4/5 Running JS syntax checks & unit test suite..."
node --check ui/app.js
node --check ui/bodypresets.js
node --check ui/sendguard.js
node --check ui/garagepresets.js
node --check ui/snapshots.js
node --check ui/playstyles.js
node --check ui/teleportfavs.js
node --check ui/npcfavs.js
node --check ui/charstudio.js
node --check ui/databundle.js
node --check ui/quicktools.js
node --check ui/cmdpalette.js
node --check ui/wardrobe/powertools.js
node --check ui/wardrobe/index.js
python3 -m py_compile engine/app.py
(cd tests && python3 -m unittest \
  test_wardrobe3d_powertools \
  test_body_presets \
  test_sendguard_and_garagepresets \
  test_new_power_features \
  test_wave3_features \
  test_wardrobe3d_contract \
  test_themes)

echo "==> 5/5 Rebuilding and installing /Applications/SaveGarage.app..."
[ -x .venv/bin/python ] || python3 -m venv .venv
.venv/bin/pip install -q -r requirements.txt pyinstaller "pywebview==6.2.1" "pyobjc==11.1"
.venv/bin/python -m PyInstaller "$ROOT/engine/main.py" --name SaveGarage --windowed --onedir --noconfirm --clean \
  --icon "$ROOT/assets/icon.icns" --osx-bundle-identifier io.github.nothgm.savegarage \
  --distpath build_out/dist --workpath build_out/work --specpath build_out \
  --paths "$ROOT/engine" \
  --add-data "$ROOT/vendor:vendor" --add-data "$ROOT/ui:ui" --add-data "$ROOT/engine/workers:engine/workers" \
  --add-data "$ROOT/engine/bodysliders.json:." --add-data "$ROOT/engine/npcclothes.json:." \
  --add-data "$ROOT/LICENSE:." --add-data "$ROOT/CREDITS.md:." --add-data "$ROOT/README.md:." \
  --hidden-import app --hidden-import money --hidden-import garlic --hidden-import savedit --hidden-import statnames \
  --hidden-import sqlite3 --hidden-import ipaddress --hidden-import select --hidden-import uuid --hidden-import hashlib \
  --hidden-import tempfile --hidden-import argparse --hidden-import contextlib --hidden-import stat --hidden-import zipfile \
  --hidden-import runpy --hidden-import urllib.parse \
  --hidden-import macwindow --hidden-import webview.platforms.cocoa --hidden-import bottle --hidden-import proxy_tools \
  --collect-all cryptography --collect-all psutil \
  --collect-all webview --collect-all objc --collect-all AppKit --collect-all Foundation --collect-all WebKit \
  --collect-all Quartz --collect-all Security --collect-all UniformTypeIdentifiers --collect-submodules PyObjCTools

APP=build_out/dist/SaveGarage.app
PLIST="$APP/Contents/Info.plist"
plutil -replace LSUIElement -bool false "$PLIST"
plutil -replace NSHighResolutionCapable -bool true "$PLIST"
plutil -replace NSLocalNetworkUsageDescription -string "Finds your PS5 and moves your save over your home network." "$PLIST"
codesign --force --deep --sign - "$APP"
rm -rf /Applications/SaveGarage.app
ditto "$APP" /Applications/SaveGarage.app
xattr -dr com.apple.quarantine /Applications/SaveGarage.app 2>/dev/null || true
touch /Applications/SaveGarage.app
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f /Applications/SaveGarage.app 2>/dev/null || true
codesign --verify --deep --strict /Applications/SaveGarage.app
echo "Done! Updated /Applications/SaveGarage.app successfully."
