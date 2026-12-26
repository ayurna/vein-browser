#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom, Write};
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;

const MAGIC: &[u8; 8] = b"VEINSFX1";
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn show_error(msg: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
    let text: Vec<u16> = msg.encode_utf16().chain(std::iter::once(0)).collect();
    let title: Vec<u16> = "Vein Installer".encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        MessageBoxW(std::ptr::null_mut(), text.as_ptr(), title.as_ptr(), MB_OK | MB_ICONERROR);
    }
}

fn extract_payload_to_temp() -> Result<PathBuf, String> {
    let exe_path = std::env::current_exe().map_err(|e| format!("Cannot locate installer: {}", e))?;
    let mut f = File::open(&exe_path).map_err(|e| format!("Cannot open installer: {}", e))?;
    let total_len = f.metadata().map_err(|e| format!("Cannot stat installer: {}", e))?.len();
    if total_len < 16 {
        return Err("Installer payload is missing or corrupted.".to_string());
    }
    f.seek(SeekFrom::End(-16)).map_err(|e| e.to_string())?;
    let mut footer = [0u8; 16];
    f.read_exact(&mut footer).map_err(|e| e.to_string())?;
    let payload_len = u64::from_le_bytes(footer[0..8].try_into().unwrap());
    if &footer[8..16] != MAGIC || payload_len == 0 || payload_len + 16 > total_len {
        return Err("Installer payload footer is invalid.".to_string());
    }
    let start_pos = total_len - 16 - payload_len;
    f.seek(SeekFrom::Start(start_pos)).map_err(|e| e.to_string())?;

    let tmp_zip = std::env::temp_dir().join("vein-install-payload.zip");
    let mut out = File::create(&tmp_zip).map_err(|e| format!("Cannot write temp archive: {}", e))?;
    let mut remaining = payload_len;
    let mut buf = vec![0u8; 1024 * 1024];
    while remaining > 0 {
        let to_read = (remaining as usize).min(buf.len());
        let n = f.read(&mut buf[..to_read]).map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("Unexpected end of installer payload.".to_string());
        }
        out.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        remaining -= n as u64;
    }
    out.flush().map_err(|e| e.to_string())?;
    Ok(tmp_zip)
}

fn install() -> Result<(), String> {
    let local_app_data = std::env::var("LOCALAPPDATA")
        .map_err(|_| "LOCALAPPDATA environment variable is missing.".to_string())?;
    let install_dir = PathBuf::from(&local_app_data).join("Vein");

    let stop_script = format!(
        "Get-Process vein, vein-core -ErrorAction SilentlyContinue | Where-Object {{ $_.Path -like '{}*' }} | Stop-Process -Force -ErrorAction SilentlyContinue",
        install_dir.to_string_lossy().replace('\'', "''")
    );
    let _ = Command::new("powershell.exe")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &stop_script])
        .creation_flags(CREATE_NO_WINDOW)
        .status();

    let tmp_zip = extract_payload_to_temp()?;
    fs::create_dir_all(&install_dir)
        .map_err(|e| format!("Cannot create {}: {}", install_dir.display(), e))?;

    let tar_status = Command::new("tar.exe")
        .args([
            "-xf",
            &tmp_zip.to_string_lossy(),
            "-C",
            &install_dir.to_string_lossy(),
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|e| format!("Extraction failed: {}", e))?;

    let _ = fs::remove_file(&tmp_zip);
    if !tar_status.success() {
        return Err("Failed to extract Vein files.".to_string());
    }

    let vein_exe = install_dir.join("vein.exe");
    let ico_path = install_dir.join("assets").join("vein-flower.ico");
    if !vein_exe.exists() {
        return Err("Extracted package is missing vein.exe.".to_string());
    }

    let shortcut_script = format!(
        "$w=New-Object -ComObject WScript.Shell;foreach($p in @((Join-Path $env:USERPROFILE 'Desktop\\Vein.lnk'),(Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs\\Vein.lnk'))){{$s=$w.CreateShortcut($p);$s.TargetPath='{}';$s.WorkingDirectory='{}';$s.IconLocation='{},0';$s.Description='Vein';$s.Save()}};Add-Type -Namespace W -Name S -MemberDefinition '[DllImport(\"shell32.dll\")] public static extern void SHChangeNotify(int e,uint f,IntPtr a,IntPtr b);';[W.S]::SHChangeNotify(0x08000000,0,[IntPtr]::Zero,[IntPtr]::Zero)",
        vein_exe.to_string_lossy().replace('\'', "''"),
        install_dir.to_string_lossy().replace('\'', "''"),
        ico_path.to_string_lossy().replace('\'', "''")
    );
    let _ = Command::new("powershell.exe")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &shortcut_script])
        .creation_flags(CREATE_NO_WINDOW)
        .status();

    Command::new(&vein_exe)
        .current_dir(&install_dir)
        .spawn()
        .map_err(|e| format!("Installed Vein, but failed to launch: {}", e))?;

    Ok(())
}

fn main() {
    if let Err(err) = install() {
        show_error(&err);
        std::process::exit(1);
    }
}
