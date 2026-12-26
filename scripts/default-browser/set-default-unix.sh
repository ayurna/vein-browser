#!/bin/sh
VEIN_BIN="${1:-$(command -v vein || pwd)/target/release/vein}"
VEIN_ICON="${2:-$(pwd)/assets/icon-256.png}"
APPS_DIR="$HOME/.local/share/applications"
mkdir -p "$APPS_DIR"
cat > "$APPS_DIR/vein.desktop" <<EOF
[Desktop Entry]
Name=Vein
Comment=Made for developers
Exec="$VEIN_BIN" --url %u
Icon=$VEIN_ICON
Type=Application
Categories=Network;WebBrowser;
MimeType=x-scheme-handler/http;x-scheme-handler/https;text/html;
Terminal=false
EOF
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR"
fi
if command -v xdg-settings >/dev/null 2>&1; then
  xdg-settings set default-web-browser vein.desktop
fi
if command -v xdg-mime >/dev/null 2>&1; then
  xdg-mime default vein.desktop x-scheme-handler/http x-scheme-handler/https text/html
fi
echo "Registered Vein as default browser for Linux/BSD/Unix."
