#!/bin/sh
APP_PATH="${1:-/Applications/Vein.app}"
if [ -d "$APP_PATH" ]; then
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP_PATH"
fi
open "x-apple.systempreferences:com.apple.Desktop-Settings.extension"
echo "Select Vein as your Default web browser in System Settings."
