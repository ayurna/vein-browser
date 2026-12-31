use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
pub struct PlatformInfo {
    pub os: String,
    pub arch: String,
    pub unix_family: bool,
    pub command_hint: String,
    pub is_default: bool,
}

pub fn platform_info() -> PlatformInfo {
    let os = std::env::consts::OS.to_string();
    let arch = std::env::consts::ARCH.to_string();
    let unix_family = matches!(
        std::env::consts::OS,
        "linux" | "macos" | "freebsd" | "openbsd" | "netbsd" | "dragonfly" | "solaris"
    );
    let command_hint = match std::env::consts::OS {
        "windows" => "powershell -File scripts\\default-browser\\set-default-windows.ps1".to_string(),
        "macos" => "sh scripts/default-browser/set-default-macos.sh".to_string(),
        _ => "sh scripts/default-browser/set-default-unix.sh".to_string(),
    };
    PlatformInfo {
        os,
        arch,
        unix_family,
        command_hint,
        is_default: is_default_browser(),
    }
}

#[cfg(windows)]
fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn reg_set_sz(subkey: &str, name: Option<&str>, value: &str) -> Result<(), String> {
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, REG_SZ,
    };

    let sub_w = to_wide(subkey);
    let mut hkey: HKEY = std::ptr::null_mut();
    let status = unsafe { RegCreateKeyW(HKEY_CURRENT_USER, sub_w.as_ptr(), &mut hkey) };
    if status != 0 {
        return Err(format!("Registry create failed for {} ({})", subkey, status));
    }

    let name_w = name.map(to_wide);
    let name_ptr = name_w
        .as_ref()
        .map(|w| w.as_ptr())
        .unwrap_or(std::ptr::null());
    let val_w = to_wide(value);
    let byte_len = (val_w.len() * std::mem::size_of::<u16>()) as u32;
    let set_status = unsafe {
        RegSetValueExW(
            hkey,
            name_ptr,
            0,
            REG_SZ,
            val_w.as_ptr() as *const u8,
            byte_len,
        )
    };
    unsafe {
        RegCloseKey(hkey);
    }
    if set_status != 0 {
        return Err(format!("Registry set failed for {} ({})", subkey, set_status));
    }
    Ok(())
}

#[cfg(windows)]
fn reg_get_sz(subkey: &str, name: &str) -> Option<String> {
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ, REG_SZ,
    };

    let sub_w = to_wide(subkey);
    let mut hkey: HKEY = std::ptr::null_mut();
    let status = unsafe {
        RegOpenKeyExW(HKEY_CURRENT_USER, sub_w.as_ptr(), 0, KEY_READ, &mut hkey)
    };
    if status != 0 {
        return None;
    }

    let name_w = to_wide(name);
    let mut val_type: u32 = 0;
    let mut size: u32 = 512;
    let mut buf: Vec<u16> = vec![0; (size as usize) / 2 + 1];
    let q_status = unsafe {
        RegQueryValueExW(
            hkey,
            name_w.as_ptr(),
            std::ptr::null_mut(),
            &mut val_type,
            buf.as_mut_ptr() as *mut u8,
            &mut size,
        )
    };
    unsafe {
        RegCloseKey(hkey);
    }
    if q_status != 0 || val_type != REG_SZ {
        return None;
    }
    let units = (size as usize) / 2;
    let slice = &buf[..units.min(buf.len())];
    let end = slice.iter().position(|&c| c == 0).unwrap_or(slice.len());
    Some(String::from_utf16_lossy(&slice[..end]))
}

#[cfg(windows)]
pub fn is_default_browser() -> bool {
    let https = reg_get_sz(
        r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice",
        "ProgId",
    );
    let http = reg_get_sz(
        r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice",
        "ProgId",
    );
    let is_vein = |opt: Option<String>| {
        opt.map(|s| s.eq_ignore_ascii_case("VeinURL"))
            .unwrap_or(false)
    };
    is_vein(https) && is_vein(http)
}

#[cfg(windows)]
fn shell_open_uri(uri: &str) -> bool {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let verb = to_wide("open");
    let target = to_wide(uri);
    let res = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            target.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    (res as isize) > 32
}

#[cfg(windows)]
fn clear_mui_cache(exe_path: &Path) {
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE,
    };
    let sub_w = to_wide(r"Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache");
    let mut hkey: HKEY = std::ptr::null_mut();
    let status = unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, sub_w.as_ptr(), 0, KEY_SET_VALUE, &mut hkey) };
    if status != 0 {
        return;
    }
    let exe_str = exe_path.to_string_lossy();
    let v1 = to_wide(&format!("{}.FriendlyAppName", exe_str));
    let v2 = to_wide(&format!("{}.ApplicationCompany", exe_str));
    unsafe {
        let _ = RegDeleteValueW(hkey, v1.as_ptr());
        let _ = RegDeleteValueW(hkey, v2.as_ptr());
        RegCloseKey(hkey);
    }
}

#[cfg(windows)]
pub fn register_default_browser(exe_path: &Path, ico_path: &Path) -> Result<String, String> {
    use windows_sys::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};

    let exe = exe_path.to_string_lossy().to_string();
    let ico = format!("{},0", ico_path.to_string_lossy());
    let open_cmd = format!("\"{}\" --url \"%1\"", exe);

    clear_mui_cache(exe_path);

    reg_set_sz(r"Software\Classes\VeinURL", None, "Vein")?;
    reg_set_sz(r"Software\Classes\VeinURL", Some("FriendlyTypeName"), "Vein")?;
    reg_set_sz(r"Software\Classes\VeinURL", Some("URL Protocol"), "")?;
    reg_set_sz(r"Software\Classes\VeinURL\DefaultIcon", None, &ico)?;
    reg_set_sz(r"Software\Classes\VeinURL\shell\open", Some("FriendlyAppName"), "Vein")?;
    reg_set_sz(r"Software\Classes\VeinURL\shell\open\command", None, &open_cmd)?;
    reg_set_sz(r"Software\Clients\StartMenuInternet\Vein", None, "Vein")?;
    reg_set_sz(
        r"Software\Clients\StartMenuInternet\Vein\Capabilities",
        Some("ApplicationDescription"),
        "Vein",
    )?;
    reg_set_sz(
        r"Software\Clients\StartMenuInternet\Vein\Capabilities",
        Some("ApplicationIcon"),
        &ico,
    )?;
    reg_set_sz(
        r"Software\Clients\StartMenuInternet\Vein\Capabilities",
        Some("ApplicationName"),
        "Vein",
    )?;
    reg_set_sz(
        r"Software\Clients\StartMenuInternet\Vein\Capabilities\URLAssociations",
        Some("http"),
        "VeinURL",
    )?;
    reg_set_sz(
        r"Software\Clients\StartMenuInternet\Vein\Capabilities\URLAssociations",
        Some("https"),
        "VeinURL",
    )?;
    reg_set_sz(
        r"Software\Clients\StartMenuInternet\Vein\Capabilities\FileAssociations",
        Some(".htm"),
        "VeinURL",
    )?;
    reg_set_sz(
        r"Software\Clients\StartMenuInternet\Vein\Capabilities\FileAssociations",
        Some(".html"),
        "VeinURL",
    )?;
    reg_set_sz(
        r"Software\Clients\StartMenuInternet\Vein\shell\open\command",
        None,
        &open_cmd,
    )?;
    reg_set_sz(
        r"Software\RegisteredApplications",
        Some("Vein"),
        r"Software\Clients\StartMenuInternet\Vein\Capabilities",
    )?;

    unsafe {
        SHChangeNotify(
            SHCNE_ASSOCCHANGED as i32,
            SHCNF_IDLIST,
            std::ptr::null(),
            std::ptr::null(),
        );
    }

    if is_default_browser() {
        return Ok("Vein is already your default browser.".to_string());
    }

    let opened_direct = shell_open_uri("ms-settings:defaultapps?registeredAppUser=Vein");
    if !opened_direct {
        let _ = shell_open_uri("ms-settings:defaultapps");
    }

    Ok("Opened Vein in Windows Default Apps. Click Set default to finish.".to_string())
}

#[cfg(target_os = "macos")]
pub fn is_default_browser() -> bool {
    let out = std::process::Command::new("defaults")
        .args([
            "read",
            "com.apple.LaunchServices/com.apple.launchservices.secure",
            "LSHandlers",
        ])
        .output();
    if let Ok(o) = out {
        let text = String::from_utf8_lossy(&o.stdout).to_ascii_lowercase();
        if let Some(pos) = text.find("lshandlerurlscheme = https") {
            let window = &text[pos.saturating_sub(160)..(pos + 240).min(text.len())];
            return window.contains("lol.expel.vein") || window.contains("vein");
        }
        if let Some(pos) = text.find("lshandlerurlscheme = \"https\"") {
            let window = &text[pos.saturating_sub(160)..(pos + 240).min(text.len())];
            return window.contains("lol.expel.vein") || window.contains("vein");
        }
    }
    false
}

#[cfg(target_os = "macos")]
pub fn register_default_browser(_exe_path: &Path, _ico_path: &Path) -> Result<String, String> {
    if is_default_browser() {
        return Ok("Vein is already your default browser.".to_string());
    }
    let app_path = "/Applications/Vein.app";
    if Path::new(app_path).exists() {
        let _ = std::process::Command::new(
            "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister",
        )
        .args(["-f", app_path])
        .status();
    }
    let ok = std::process::Command::new("open")
        .arg("x-apple.systempreferences:com.apple.Desktop-Settings.extension")
        .status()
        .map(|s| s.success())
        .unwrap_or(false);
    if !ok {
        let _ = std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.general")
            .spawn();
    }
    Ok("Opened macOS System Settings. Select Vein under Default web browser.".to_string())
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn is_default_browser() -> bool {
    if let Ok(o) = std::process::Command::new("xdg-settings")
        .args(["get", "default-web-browser"])
        .output()
    {
        let s = String::from_utf8_lossy(&o.stdout).to_ascii_lowercase();
        if s.contains("vein") {
            return true;
        }
    }
    if let Ok(o) = std::process::Command::new("xdg-mime")
        .args(["query", "default", "x-scheme-handler/https"])
        .output()
    {
        let s = String::from_utf8_lossy(&o.stdout).to_ascii_lowercase();
        if s.contains("vein") {
            return true;
        }
    }
    false
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn register_default_browser(exe_path: &Path, ico_path: &Path) -> Result<String, String> {
    let home = std::env::var("HOME").map_err(|_| "HOME not set".to_string())?;
    let apps_dir = Path::new(&home).join(".local/share/applications");
    std::fs::create_dir_all(&apps_dir).map_err(|e| e.to_string())?;
    let desktop = format!(
        "[Desktop Entry]\nName=Vein\nComment=Made for developers\nExec=\"{}\" --url %u\nIcon={}\nType=Application\nCategories=Network;WebBrowser;\nMimeType=x-scheme-handler/http;x-scheme-handler/https;text/html;\nTerminal=false\n",
        exe_path.display(),
        ico_path.display()
    );
    std::fs::write(apps_dir.join("vein.desktop"), desktop).map_err(|e| e.to_string())?;
    let _ = std::process::Command::new("update-desktop-database")
        .arg(&apps_dir)
        .status();
    let _ = std::process::Command::new("xdg-settings")
        .args(["set", "default-web-browser", "vein.desktop"])
        .status();
    let _ = std::process::Command::new("xdg-mime")
        .args([
            "default",
            "vein.desktop",
            "x-scheme-handler/http",
            "x-scheme-handler/https",
            "text/html",
        ])
        .status();
    if is_default_browser() {
        return Ok("Vein is now your default browser.".to_string());
    }
    let _ = std::process::Command::new("gnome-control-center")
        .arg("default-apps")
        .spawn()
        .or_else(|_| {
            std::process::Command::new("systemsettings")
                .arg("kcm_componentchooser")
                .spawn()
        })
        .or_else(|_| {
            std::process::Command::new("systemsettings5")
                .arg("kcm_componentchooser")
                .spawn()
        });
    Ok("Opened Default Apps settings. Select Vein to finish.".to_string())
}
