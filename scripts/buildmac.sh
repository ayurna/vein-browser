#!/bin/sh
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RELEASE_DIR="$ROOT/release"
APP_DIR="$RELEASE_DIR/Vein.app"
CONTENTS="$APP_DIR/Contents"
MACOS="$CONTENTS/MacOS"
RESOURCES="$CONTENTS/Resources"
ICONSET="$RELEASE_DIR/vein.iconset"
DMG_STAGE="$RELEASE_DIR/dmgstage"
DMG_OUT="$RELEASE_DIR/Vein-macOS.dmg"

cd "$ROOT"
cargo build --release --bin vein

rm -rf "$APP_DIR" "$ICONSET" "$DMG_STAGE" "$DMG_OUT"
mkdir -p "$MACOS" "$RESOURCES" "$ICONSET"

cp "$ROOT/target/release/vein" "$MACOS/vein"
chmod +x "$MACOS/vein"

cp -R "$ROOT/extension" "$RESOURCES/extension"
cp -R "$ROOT/assets" "$RESOURCES/assets"
cp -R "$ROOT/scripts" "$RESOURCES/scripts"

SRC_ICON="$ROOT/assets/icon-256.png"
if [ -f "$ROOT/assets/icon-1024.png" ]; then
  SRC_ICON="$ROOT/assets/icon-1024.png"
fi

if command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1 && [ -f "$SRC_ICON" ]; then
  sips -z 16 16 "$SRC_ICON" --out "$ICONSET/icon_16x16.png" >/dev/null
  sips -z 32 32 "$SRC_ICON" --out "$ICONSET/icon_16x16@2x.png" >/dev/null
  sips -z 32 32 "$SRC_ICON" --out "$ICONSET/icon_32x32.png" >/dev/null
  sips -z 64 64 "$SRC_ICON" --out "$ICONSET/icon_32x32@2x.png" >/dev/null
  sips -z 128 128 "$SRC_ICON" --out "$ICONSET/icon_128x128.png" >/dev/null
  sips -z 256 256 "$SRC_ICON" --out "$ICONSET/icon_128x128@2x.png" >/dev/null
  sips -z 256 256 "$SRC_ICON" --out "$ICONSET/icon_256x256.png" >/dev/null
  sips -z 512 512 "$SRC_ICON" --out "$ICONSET/icon_256x256@2x.png" >/dev/null
  sips -z 512 512 "$SRC_ICON" --out "$ICONSET/icon_512x512.png" >/dev/null
  sips -z 1024 1024 "$SRC_ICON" --out "$ICONSET/icon_512x512@2x.png" >/dev/null
  iconutil -c icns "$ICONSET" -o "$RESOURCES/vein.icns"
fi

printf 'APPL????' > "$CONTENTS/PkgInfo"

cat > "$CONTENTS/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Vein</string>
  <key>CFBundleDisplayName</key>
  <string>Vein</string>
  <key>CFBundleIdentifier</key>
  <string>lol.expel.vein</string>
  <key>CFBundleExecutable</key>
  <string>vein</string>
  <key>CFBundleIconFile</key>
  <string>vein.icns</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>LSApplicationCategoryType</key>
  <string>public.app-category.productivity</string>
  <key>CFBundleURLTypes</key>
  <array>
    <dict>
      <key>CFBundleURLName</key>
      <string>Web site URL</string>
      <key>CFBundleURLSchemes</key>
      <array>
        <string>http</string>
        <string>https</string>
      </array>
    </dict>
  </array>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>HTML Document</string>
      <key>CFBundleTypeRole</key>
      <string>Viewer</string>
      <key>CFBundleTypeExtensions</key>
      <array>
        <string>html</string>
        <string>htm</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
EOF

if command -v codesign >/dev/null 2>&1; then
  codesign --force --deep --sign - "$APP_DIR"
fi

if [ -x /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister ]; then
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP_DIR"
fi

if command -v hdiutil >/dev/null 2>&1; then
  mkdir -p "$DMG_STAGE"
  cp -R "$APP_DIR" "$DMG_STAGE/Vein.app"
  ln -s /Applications "$DMG_STAGE/Applications"
  hdiutil create -volname "Vein" -srcfolder "$DMG_STAGE" -ov -format UDZO "$DMG_OUT" >/dev/null
  rm -rf "$DMG_STAGE"
fi

rm -rf "$ICONSET"
echo "Built $APP_DIR"
if [ -f "$DMG_OUT" ]; then
  echo "Built $DMG_OUT"
fi
