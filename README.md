# Vein

Fully open source, built in Rust, engineered for the fastest downloads possible with built-in Prism multi-stream acceleration, and made for creative people and developers. Built by [expel.lol](https://expel.lol).

Vein is a minimal desktop browser powered by a native Rust core and a custom Gecko runtime (`runtime\vein-core.exe`), paired with native Android and iOS mobile app wrappers in `mobile\`.

- Website: https://expel.lol
- GitHub: https://github.com/Expel-LLP
- Discord: https://discord.gg/pc3C2CcE3C
- Contact: inquiry@expel.lol

## Features

### Desktop (Windows)
- Minimal Light and Dark halftone Home page with live theme switching across browser chrome, URL bar, popups, sidebar panels, and built-in pages.
- Vertical tab sidebar with workspaces (`01 INDEX`, `02 READING`, `03 DEV`, plus `ALL`) and pinned Essentials synced live between Home and Sidebar.
- Inline `+ PIN` form on Home and one-click `+ PIN` button in the Sidebar.
- Built-in developer pages replacing default browser screens:
  - Home (`newtab/index.html`)
  - Settings (`settings/index.html`) with live search, appearance controls, and cross-platform default browser setup
  - Extensions & Mods (`extensions/index.html`)
  - Shield & Extension Blocker (`blocked/index.html`)
  - Prism multi-stream HTTP Range download accelerator (`prism/index.html`)
  - Developer Notes scratchpad (`notes/index.html`)
  - History & Session Restore (`history/index.html`)
  - Drag-resizable Split View (`split/index.html`)
  - About Us (`about/index.html`), Help (`help/index.html`), and Contact (`contact/index.html`)
- Permanent non-removable core extension (`vein@local.browser`) protected by UI locks, CSS locks, runtime policy, and a Rust watchdog loop.
- No telemetry clutter, no AI sidecars, no Firefox Suggest popups, and zero modifications to `C:\Program Files\Mozilla Firefox`.
- Native Windows Registry registration and direct redirect to `ms-settings:defaultapps?registeredAppUser=Vein` (auto-hides the Set Default button once Vein is default).

### Mobile (`mobile/`)
- Native Kotlin Android WebView browser (`mobile/android`) producing a downloadable `.apk`.
- Native Swift UIKit WKWebView browser (`mobile/ios`) producing an unsigned `.ipa` via Xcode / XcodeGen.
- Shared offline Vein mobile Home page (`mobile/web/index.html`) with animated Light/Dark halftone canvas, clock, search/URL bar, pinned links, and matching round flower icon.

## Requirements

### Desktop Build Requirements (Windows 10/11)
1. Rust toolchain (`stable-x86_64-pc-windows-msvc`): https://rustup.rs
2. Visual Studio Build Tools with C++ Desktop Development workload (`vcvars64.bat`)
3. Mozilla Firefox installed locally (used once by `scripts\setupruntime.ps1` to mirror a standalone copy into `runtime\vein-core.exe` without touching Program Files)
4. Node.js (optional, used for `node --check` validation of extension scripts)
5. PowerShell 5.1+

### Android APK Requirements
- JDK 17 (e.g., Eclipse Temurin)
- Android SDK (API 35) and Gradle 8.9 (or Android Studio)

### iOS IPA Requirements
- macOS with Xcode 15+
- XcodeGen (`brew install xcodegen`)
- Apple Developer account for signed distribution (App Store / TestFlight), or AltStore / Sideloadly for sideloading the unsigned `.ipa`

Note: On a Windows machine without JDK/Android SDK or macOS/Xcode installed, `.apk` and `.ipa` binaries cannot be compiled locally. Use the included GitHub Actions workflow (`.github/workflows/mobilebuild.yml`) to build and download both artifacts automatically.

## Direct Windows Installer (No Setup Needed)

Download `Vein-Setup.exe` from GitHub Releases and double-click it. It installs Vein into `%LOCALAPPDATA%\Vein`, creates Desktop and Start Menu shortcuts with the round flower icon, and launches Vein immediately - no Rust, Visual Studio, or separate Firefox installation required.

To rebuild the standalone installer from source:
```powershell
cargo build --release --bin vein
cargo build --release --bin veinsetup
powershell -ExecutionPolicy Bypass -File scripts\buildinstaller.ps1
```
Output: `release\Vein-Setup.exe`.

## macOS Application Bundle (Vein.app and DMG)

On macOS 12+, build a native recognizable `Vein.app` bundle (with `Info.plist`, `vein.icns`, HTTP/HTTPS URL registration, ad-hoc signature, and drag-to-Applications `.dmg`):
```sh
sh scripts/buildmac.sh
```
Outputs: `release/Vein.app` and `release/Vein-macOS.dmg`. If Gatekeeper blocks an unsigned local build after downloading, clear the quarantine attribute once:
```sh
xattr -cr /Applications/Vein.app
```
Profile data on macOS is stored under `~/Library/Application Support/Vein/data` so the `.app` bundle stays writable and cleanly signed.

## Running the Desktop Browser From Source

Run all commands from the repository root (`c:\Users\THIS PC\vein`).

### 1. Generate icons (optional, pre-generated in `assets\`)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\makeicons.ps1
```

### 2. Mirror and patch the standalone runtime
Creates `runtime\vein-core.exe`, patches executable icons with the round flower icon, and updates `Vein.lnk`, Start Menu, and Desktop shortcuts:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\setupruntime.ps1
```

### 3. Build the Rust executable
Inside a Developer Command Prompt (or after calling `vcvars64.bat`):
```powershell
cargo build --release
```
For offline builds after dependencies are cached:
```powershell
cargo build --release --offline
```

### 4. Launch Vein
Double-click `Vein.lnk` (Desktop, Start Menu, or repo root), or run:
```powershell
.\target\release\vein.exe
```

The backend API listens locally at `http://127.0.0.1:47891` and loads `extension\` automatically via local-only DevTools RDP on port `6000`.

### CLI Flags
- `--url <url>`: Open a URL on launch.
- `--server-only`: Run only the local Rust API server without launching the browser window.
- `--prepare-only`: Generate `data\vein-profile\user.js`, `userChrome.css`, `userContent.css`, and profile icons without launching.
- `--brand-only`: Reapply window branding, icons, and DWM effects to existing Vein windows.
- `--engine <firefox|zen>`: Persist runtime engine selection.

## Default Browser Setup
- Windows: click `Set as Default` in Vein Settings or Home banner (registers natively without spawning command windows and opens `ms-settings:defaultapps?registeredAppUser=Vein`), or run:
  ```powershell
  powershell -File scripts\default-browser\set-default-windows.ps1
  ```
- macOS:
  ```sh
  sh scripts/default-browser/set-default-macos.sh
  ```
- Linux / BSD / Unix:
  ```sh
  sh scripts/default-browser/set-default-unix.sh
  ```

## Keyboard Shortcuts
- `Ctrl+Shift+B`: Toggle Vein Sidebar
- `Ctrl+Shift+K`: Open Command Palette
- `Ctrl+Shift+Y`: Open Vein Settings
- `Ctrl+Shift+E`: Open Extensions & Mods
- `Ctrl+Shift+S`: Open Split View
- `Ctrl+L`: Focus Address Bar
- `Ctrl+T`: New Vein Tab

## Command Bar Slash Commands
- `/notes`: Developer Notes scratchpad
- `/prism`: Prism multi-stream downloads
- `/history`: History & Session Restore
- `/shield`: Shield & Extension Blocker
- `/mods` or `/ext`: Extensions & Mods Hub
- `/split`: Split View
- `/settings` or `/cfg`: Settings
- `/01`, `/02`, `/03`: Switch to Index, Reading, or Dev workspace

## Building Android APK and iOS IPA

### Option A: Automated Cloud Builds (GitHub Actions)
Push this repository to GitHub (branch `main`), open the **Actions** tab, select **Build Vein Mobile**, and run or view the latest workflow run. Download:
- `Vein-Android-APK` (`Vein-Android.apk`) for Android 8.0+
- `Vein-iOS-IPA` (`Vein-iOS-unsigned.ipa`) for iOS 15.0+

For public downloads, attach both artifacts to a GitHub Release so anyone can download them directly.

### Option B: Build Android APK Locally
1. Install JDK 17 and Android SDK (API 35), and set `JAVA_HOME` and `ANDROID_HOME`.
2. Build:
   ```powershell
   cd mobile\android
   gradle assembleRelease
   ```
3. Output APK: `mobile\android\app\build\outputs\apk\release\app-release.apk`.
4. To publish on Google Play, configure a release keystore in `mobile\android\app\build.gradle.kts` instead of the debug signing config.

### Option C: Build iOS IPA Locally (macOS only)
1. Install Xcode and XcodeGen (`brew install xcodegen`).
2. Generate and build:
   ```sh
   cd mobile/ios
   xcodegen generate
   xcodebuild -project Vein.xcodeproj -scheme Vein -configuration Release -sdk iphoneos -derivedDataPath build CODE_SIGNING_ALLOWED=NO build
   mkdir -p Payload
   cp -r build/Build/Products/Release-iphoneos/Vein.app Payload/
   zip -r ../Vein-iOS-unsigned.ipa Payload
   ```
3. Output IPA: `mobile/Vein-iOS-unsigned.ipa`. Open `Vein.xcodeproj` in Xcode to sign with your Apple Developer team for TestFlight or App Store distribution.

## Project Layout
```
vein/
  build.rs
  Cargo.toml
  src/
    main.rs
    config.rs
    marionette.rs
    notes.rs
    osdefault.rs
    prism.rs
    profile.rs
    server.rs
    themecss.rs
    win32.rs
  extension/
    manifest.json
    background.js
    about/
    blocked/
    contact/
    content/commandpalette.js
    extensions/
    help/
    history/
    icons/
    newtab/
    notes/
    popup/
    prism/
    settings/
    shared/
    sidebar/
    split/
  scripts/
    createshortcut.ps1
    makeicons.ps1
    setupruntime.ps1
    default-browser/
  assets/
  runtime/
    distribution/policies.json
  mobile/
    web/index.html
    android/
    ios/
  .github/workflows/mobilebuild.yml
```
