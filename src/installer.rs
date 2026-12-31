#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::ffi::c_void;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom, Write};
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use windows_sys::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::Graphics::Dwm::DwmSetWindowAttribute;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, GetSystemMetrics,
    LoadCursorW, LoadImageW, MessageBoxW, PostMessageW, PostQuitMessage,
    SendMessageW, SetWindowTextW, ShowWindow, CREATESTRUCTW, CW_USEDEFAULT, HICON, HMENU,
    IDC_ARROW, IMAGE_ICON, LR_DEFAULTSIZE, MB_ICONERROR, MB_OK, MSG, SM_CXSCREEN, SM_CYSCREEN,
    SW_SHOW, WM_APP, WM_CLOSE, WM_COMMAND, WM_CREATE, WM_CTLCOLOREDIT, WM_CTLCOLORSTATIC,
    WM_DESTROY, WM_SETFONT, WS_BORDER, WS_CAPTION, WS_CHILD, WS_DISABLED,
    WS_MINIMIZEBOX, WS_OVERLAPPED, WS_SYSMENU, WS_TABSTOP, WS_VISIBLE, WS_VSCROLL,
};

const MAGIC: &[u8; 8] = b"VEINSFX1";
const CREATE_NO_WINDOW: u32 = 0x08000000;

const ID_PATH_EDIT: usize = 101;
const ID_BROWSE_BTN: usize = 102;
const ID_AGREE_CHECK: usize = 103;
const ID_INSTALL_BTN: usize = 104;
const ID_CANCEL_BTN: usize = 105;

const WM_STATUS: u32 = WM_APP + 1;
const WM_DONE_OK: u32 = WM_APP + 2;
const WM_DONE_ERR: u32 = WM_APP + 3;

const BM_GETCHECK: u32 = 0x00F0;
const BST_CHECKED: usize = 1;
const BS_AUTOCHECKBOX: u32 = 0x00000003;
const BS_DEFPUSHBUTTON: u32 = 0x00000001;
const BS_PUSHBUTTON: u32 = 0x00000000;
const SS_NOPREFIX: u32 = 0x00000080;
const ES_AUTOHSCROLL: u32 = 0x0080;
const ES_MULTILINE: u32 = 0x0004;
const ES_READONLY: u32 = 0x0800;
const ES_AUTOVSCROLL: u32 = 0x0040;
const BN_CLICKED: u32 = 0;
const EN_CHANGE: u32 = 0x0300;
const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;

const BG_COLOR: COLORREF = 0x000D0907;
const FIELD_COLOR: COLORREF = 0x001E1612;
const TEXT_COLOR: COLORREF = 0x00FFF8F5;
const MUTED_COLOR: COLORREF = 0x00C6B2A6;

const BIF_RETURNONLYFSDIRS: u32 = 0x00000001;
const BIF_EDITBOX: u32 = 0x00000010;
const BIF_NEWDIALOGSTYLE: u32 = 0x00000040;
const COINIT_APARTMENTTHREADED: u32 = 0x2;

const TERMS_TEXT: &str = "Vein Browser Setup — Terms & Risk Agreement\r\n\r\nVein is open-source software built by expel.lol (https://expel.lol).\r\n\r\nBy choosing to download, install, or use Vein, you understand and agree that:\r\n- The software is provided \"AS IS\", without warranty of any kind, express or implied.\r\n- You download, install, and run Vein entirely at your own risk.\r\n- expel.lol and contributors are not liable for any damages, data loss, or issues resulting from the use of this software.\r\n- Saved logins, cookies, and sessions stay local inside %APPDATA%\\Vein\\vault so updates keep you signed in.\r\n\r\nContact: inquiry@expel.lol";

#[repr(C)]
struct BrowseInfoW {
    hwnd_owner: HWND,
    pidl_root: *const c_void,
    psz_display_name: *mut u16,
    lpsz_title: *const u16,
    ul_flags: u32,
    lpfn: *const c_void,
    lparam: LPARAM,
    i_image: i32,
}

#[link(name = "gdi32")]
extern "system" {
    fn CreateFontW(
        height: i32,
        width: i32,
        escapement: i32,
        orientation: i32,
        weight: i32,
        italic: u32,
        underline: u32,
        strikeout: u32,
        charset: u32,
        out_precision: u32,
        clip_precision: u32,
        quality: u32,
        pitch_and_family: u32,
        face_name: *const u16,
    ) -> *mut c_void;
    fn CreateSolidBrush(color: COLORREF) -> *mut c_void;
    fn SetBkColor(hdc: *mut c_void, color: COLORREF) -> COLORREF;
    fn SetTextColor(hdc: *mut c_void, color: COLORREF) -> COLORREF;
    fn DeleteObject(ho: *mut c_void) -> i32;
}

#[repr(C)]
struct WndClassExW {
    cb_size: u32,
    style: u32,
    lpfn_wnd_proc: Option<unsafe extern "system" fn(HWND, u32, WPARAM, LPARAM) -> LRESULT>,
    cb_cls_extra: i32,
    cb_wnd_extra: i32,
    h_instance: HINSTANCE,
    h_icon: HICON,
    h_cursor: *mut c_void,
    hbr_background: *mut c_void,
    lpsz_menu_name: *const u16,
    lpsz_class_name: *const u16,
    h_icon_sm: HICON,
}

#[link(name = "user32")]
extern "system" {
    fn EnableWindow(hwnd: HWND, enable: i32) -> i32;
    fn GetWindowTextLengthW(hwnd: HWND) -> i32;
    fn GetWindowTextW(hwnd: HWND, lpstring: *mut u16, nmaxcount: i32) -> i32;
    fn UpdateWindow(hwnd: HWND) -> i32;
    fn RegisterClassExW(lpwcx: *const WndClassExW) -> u16;
    fn TranslateMessage(lpmsg: *const MSG) -> i32;
}

#[link(name = "shell32")]
extern "system" {
    fn SHBrowseForFolderW(lpbi: *mut BrowseInfoW) -> *mut c_void;
    fn SHGetPathFromIDListW(pidl: *const c_void, psz_path: *mut u16) -> i32;
}

#[link(name = "ole32")]
extern "system" {
    fn CoInitializeEx(pv_reserved: *const c_void, dw_co_init: u32) -> i32;
    fn CoUninitialize();
    fn CoTaskMemFree(pv: *const c_void);
}

struct UiState {
    hwnd_main: isize,
    hwnd_path: isize,
    hwnd_browse: isize,
    hwnd_terms: isize,
    hwnd_agree: isize,
    hwnd_status: isize,
    hwnd_install: isize,
    hwnd_cancel: isize,
    font_title: isize,
    font_body: isize,
    font_small: isize,
    brush_bg: isize,
    brush_field: isize,
}

static UI: Mutex<Option<UiState>> = Mutex::new(None);
static INSTALLING: AtomicBool = AtomicBool::new(false);

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn show_error(hwnd: HWND, msg: &str) {
    let text = to_wide(msg);
    let title = to_wide("Vein Setup");
    unsafe {
        MessageBoxW(hwnd, text.as_ptr(), title.as_ptr(), MB_OK | MB_ICONERROR);
    }
}

fn default_install_dir() -> String {
    match std::env::var("LOCALAPPDATA") {
        Ok(local) if !local.is_empty() => PathBuf::from(local).join("Vein").to_string_lossy().to_string(),
        _ => PathBuf::from(r"C:\Vein").to_string_lossy().to_string(),
    }
}

fn get_window_text(hwnd: HWND) -> String {
    unsafe {
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return String::new();
        }
        let mut buf = vec![0u16; (len as usize) + 1];
        let copied = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if copied <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..copied as usize]).trim().to_string()
    }
}

fn browse_folder(hwnd_owner: HWND) -> Option<String> {
    unsafe {
        let _ = CoInitializeEx(std::ptr::null(), COINIT_APARTMENTTHREADED);
        let mut display_buf = vec![0u16; 260];
        let title = to_wide("Choose where to install Vein");
        let mut bi = BrowseInfoW {
            hwnd_owner,
            pidl_root: std::ptr::null(),
            psz_display_name: display_buf.as_mut_ptr(),
            lpsz_title: title.as_ptr(),
            ul_flags: BIF_RETURNONLYFSDIRS | BIF_NEWDIALOGSTYLE | BIF_EDITBOX,
            lpfn: std::ptr::null(),
            lparam: 0,
            i_image: 0,
        };
        let pidl = SHBrowseForFolderW(&mut bi);
        if pidl.is_null() {
            CoUninitialize();
            return None;
        }
        let mut path_buf = vec![0u16; 520];
        let ok = SHGetPathFromIDListW(pidl, path_buf.as_mut_ptr());
        CoTaskMemFree(pidl);
        CoUninitialize();
        if ok == 0 {
            return None;
        }
        let end = path_buf.iter().position(|&c| c == 0).unwrap_or(path_buf.len());
        let chosen = String::from_utf16_lossy(&path_buf[..end]).trim().to_string();
        if chosen.is_empty() {
            None
        } else {
            Some(chosen)
        }
    }
}

fn update_install_enabled() {
    if INSTALLING.load(Ordering::Relaxed) {
        return;
    }
    let guard = UI.lock().unwrap();
    if let Some(ui) = guard.as_ref() {
        let agree = ui.hwnd_agree as HWND;
        let path_edit = ui.hwnd_path as HWND;
        let install_btn = ui.hwnd_install as HWND;
        unsafe {
            let checked = SendMessageW(agree, BM_GETCHECK, 0, 0) as usize == BST_CHECKED;
            let path = get_window_text(path_edit);
            EnableWindow(install_btn, if checked && !path.is_empty() { 1 } else { 0 });
        }
    }
}

fn post_string(hwnd: HWND, msg: u32, text: &str) {
    let boxed = Box::new(text.to_string());
    let raw = Box::into_raw(boxed) as LPARAM;
    unsafe {
        if PostMessageW(hwnd, msg, 0, raw) == 0 {
            let _ = Box::from_raw(raw as *mut String);
        }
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

fn backup_existing_credentials(install_dir: &PathBuf) {
    let profile_files = [
        "cookies.sqlite",
        "cookies.sqlite-wal",
        "logins.json",
        "key4.db",
        "cert9.db",
        "places.sqlite",
        "places.sqlite-wal",
        "permissions.sqlite",
        "formhistory.sqlite",
        "webappsstore.sqlite",
    ];
    let data_files = ["store.json", "notes.json"];
    let appdata = match std::env::var("APPDATA") {
        Ok(v) => v,
        Err(_) => return,
    };
    let vault_dir = PathBuf::from(appdata).join("Vein").join("vault");
    let vault_prof = vault_dir.join("profile");
    let src_data = install_dir.join("data");
    let src_prof = src_data.join("vein-profile");
    if !src_prof.exists() {
        return;
    }
    if fs::create_dir_all(&vault_prof).is_err() {
        return;
    }
    let mut saved = 0usize;
    for name in &profile_files {
        let s = src_prof.join(name);
        if s.exists() {
            if fs::copy(&s, vault_prof.join(name)).is_ok() {
                saved += 1;
            }
        }
    }
    for name in &data_files {
        let s = src_data.join(name);
        if s.exists() {
            if fs::copy(&s, vault_dir.join(name)).is_ok() {
                saved += 1;
            }
        }
    }
    if saved > 0 {
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let _ = fs::write(vault_dir.join("lastbackup.txt"), ts.to_string());
    }
}

fn install_to(install_dir: PathBuf, hwnd_notify: HWND) -> Result<(), String> {
    post_string(hwnd_notify, WM_STATUS, "Closing running Vein instances...");
    let stop_script = format!(
        "Get-Process vein, vein-core -ErrorAction SilentlyContinue | Where-Object {{ $_.Path -like '{}*' }} | Stop-Process -Force -ErrorAction SilentlyContinue",
        install_dir.to_string_lossy().replace('\'', "''")
    );
    let _ = Command::new("powershell.exe")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &stop_script])
        .creation_flags(CREATE_NO_WINDOW)
        .status();

    post_string(hwnd_notify, WM_STATUS, "Backing up saved logins and sessions...");
    backup_existing_credentials(&install_dir);

    post_string(hwnd_notify, WM_STATUS, "Unpacking Vein installer payload...");
    let tmp_zip = extract_payload_to_temp()?;
    fs::create_dir_all(&install_dir)
        .map_err(|e| format!("Cannot create {}: {}", install_dir.display(), e))?;

    post_string(hwnd_notify, WM_STATUS, "Installing files...");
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

    post_string(hwnd_notify, WM_STATUS, "Creating shortcuts...");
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

    post_string(hwnd_notify, WM_STATUS, "Launching Vein...");
    Command::new(&vein_exe)
        .current_dir(&install_dir)
        .spawn()
        .map_err(|e| format!("Installed Vein, but failed to launch: {}", e))?;

    Ok(())
}

fn start_install(hwnd: HWND) {
    if INSTALLING.load(Ordering::Relaxed) {
        return;
    }
    let (path_text, agreed) = {
        let guard = UI.lock().unwrap();
        let ui = match guard.as_ref() {
            Some(u) => u,
            None => return,
        };
        let p = get_window_text(ui.hwnd_path as HWND);
        let c = unsafe { SendMessageW(ui.hwnd_agree as HWND, BM_GETCHECK, 0, 0) as usize == BST_CHECKED };
        (p, c)
    };
    if !agreed {
        show_error(hwnd, "Please accept the risk agreement to continue.");
        return;
    }
    if path_text.is_empty() {
        show_error(hwnd, "Please choose an install location.");
        return;
    }

    INSTALLING.store(true, Ordering::Relaxed);
    {
        let guard = UI.lock().unwrap();
        if let Some(ui) = guard.as_ref() {
            unsafe {
                EnableWindow(ui.hwnd_path as HWND, 0);
                EnableWindow(ui.hwnd_browse as HWND, 0);
                EnableWindow(ui.hwnd_agree as HWND, 0);
                EnableWindow(ui.hwnd_install as HWND, 0);
                EnableWindow(ui.hwnd_cancel as HWND, 0);
            }
        }
    }

    let target = PathBuf::from(path_text);
    let hwnd_raw = hwnd as isize;
    thread::spawn(move || {
        let notify = hwnd_raw as HWND;
        match install_to(target, notify) {
            Ok(()) => unsafe {
                PostMessageW(notify, WM_DONE_OK, 0, 0);
            },
            Err(err) => {
                post_string(notify, WM_DONE_ERR, &err);
            }
        }
    });
}

fn make_font(height: i32, weight: i32) -> isize {
    let face = to_wide("Segoe UI");
    unsafe { CreateFontW(height, 0, 0, 0, weight, 0, 0, 0, 1, 0, 0, 5, 0, face.as_ptr()) as isize }
}

unsafe fn set_font(hwnd: HWND, font: isize) {
    SendMessageW(hwnd, WM_SETFONT, font as WPARAM, 1);
}

unsafe extern "system" fn wnd_proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    match msg {
        WM_CREATE => {
            let cs = &*(lparam as *const CREATESTRUCTW);
            let hinst = cs.hInstance;
            let dark: i32 = 1;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                &dark as *const i32 as *const c_void,
                std::mem::size_of::<i32>() as u32,
            );

            let font_title = make_font(-22, 700);
            let font_body = make_font(-13, 400);
            let font_small = make_font(-12, 400);
            let brush_bg = CreateSolidBrush(BG_COLOR) as isize;
            let brush_field = CreateSolidBrush(FIELD_COLOR) as isize;

            let static_cls = to_wide("STATIC");
            let edit_cls = to_wide("EDIT");
            let button_cls = to_wide("BUTTON");

            let title_text = to_wide("Vein Setup");
            let h_title = CreateWindowExW(0, static_cls.as_ptr(), title_text.as_ptr(), WS_CHILD | WS_VISIBLE, 24, 18, 490, 28, hwnd, std::ptr::null_mut(), hinst, std::ptr::null());
            set_font(h_title, font_title);

            let sub_text = to_wide("Install Vein  —  made by expel.lol");
            let h_sub = CreateWindowExW(0, static_cls.as_ptr(), sub_text.as_ptr(), WS_CHILD | WS_VISIBLE, 24, 48, 490, 20, hwnd, std::ptr::null_mut(), hinst, std::ptr::null());
            set_font(h_sub, font_small);

            let lbl_path = to_wide("Install location");
            let h_lbl_path = CreateWindowExW(0, static_cls.as_ptr(), lbl_path.as_ptr(), WS_CHILD | WS_VISIBLE, 24, 82, 300, 18, hwnd, std::ptr::null_mut(), hinst, std::ptr::null());
            set_font(h_lbl_path, font_body);

            let def_path = to_wide(&default_install_dir());
            let h_path = CreateWindowExW(
                0,
                edit_cls.as_ptr(),
                def_path.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_BORDER | WS_TABSTOP | ES_AUTOHSCROLL,
                24,
                104,
                386,
                26,
                hwnd,
                ID_PATH_EDIT as HMENU,
                hinst,
                std::ptr::null(),
            );
            set_font(h_path, font_body);

            let browse_text = to_wide("Browse...");
            let h_browse = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                browse_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_TABSTOP | BS_PUSHBUTTON,
                418,
                103,
                92,
                28,
                hwnd,
                ID_BROWSE_BTN as HMENU,
                hinst,
                std::ptr::null(),
            );
            set_font(h_browse, font_body);

            let lbl_terms = to_wide("Download & Use Agreement");
            let h_lbl_terms = CreateWindowExW(0, static_cls.as_ptr(), lbl_terms.as_ptr(), WS_CHILD | WS_VISIBLE | SS_NOPREFIX, 24, 144, 320, 18, hwnd, std::ptr::null_mut(), hinst, std::ptr::null());
            set_font(h_lbl_terms, font_body);

            let terms_wide = to_wide(TERMS_TEXT);
            let h_terms = CreateWindowExW(
                0,
                edit_cls.as_ptr(),
                terms_wide.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_BORDER | WS_VSCROLL | ES_MULTILINE | ES_READONLY | ES_AUTOVSCROLL,
                24,
                166,
                486,
                114,
                hwnd,
                std::ptr::null_mut(),
                hinst,
                std::ptr::null(),
            );
            set_font(h_terms, font_small);

            let agree_text = to_wide("I understand and agree to download, install, and use Vein at my own risk");
            let h_agree = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                agree_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_TABSTOP | BS_AUTOCHECKBOX,
                24,
                290,
                486,
                22,
                hwnd,
                ID_AGREE_CHECK as HMENU,
                hinst,
                std::ptr::null(),
            );
            set_font(h_agree, font_body);

            let status_text = to_wide("Accept the agreement to enable installation.");
            let h_status = CreateWindowExW(0, static_cls.as_ptr(), status_text.as_ptr(), WS_CHILD | WS_VISIBLE | SS_NOPREFIX, 24, 326, 290, 20, hwnd, std::ptr::null_mut(), hinst, std::ptr::null());
            set_font(h_status, font_small);

            let install_text = to_wide("Install");
            let h_install = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                install_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_TABSTOP | WS_DISABLED | BS_DEFPUSHBUTTON,
                326,
                320,
                90,
                30,
                hwnd,
                ID_INSTALL_BTN as HMENU,
                hinst,
                std::ptr::null(),
            );
            set_font(h_install, font_body);

            let cancel_text = to_wide("Cancel");
            let h_cancel = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                cancel_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_TABSTOP | BS_PUSHBUTTON,
                422,
                320,
                88,
                30,
                hwnd,
                ID_CANCEL_BTN as HMENU,
                hinst,
                std::ptr::null(),
            );
            set_font(h_cancel, font_body);

            *UI.lock().unwrap() = Some(UiState {
                hwnd_main: hwnd as isize,
                hwnd_path: h_path as isize,
                hwnd_browse: h_browse as isize,
                hwnd_terms: h_terms as isize,
                hwnd_agree: h_agree as isize,
                hwnd_status: h_status as isize,
                hwnd_install: h_install as isize,
                hwnd_cancel: h_cancel as isize,
                font_title,
                font_body,
                font_small,
                brush_bg,
                brush_field,
            });
            0
        }
        WM_CTLCOLORSTATIC => {
            let hdc = wparam as *mut c_void;
            let ctrl = lparam as isize;
            let guard = UI.lock().unwrap();
            if let Some(ui) = guard.as_ref() {
                if ctrl == ui.hwnd_terms {
                    SetTextColor(hdc, MUTED_COLOR);
                    SetBkColor(hdc, FIELD_COLOR);
                    return ui.brush_field as LRESULT;
                }
                SetTextColor(hdc, if ctrl == ui.hwnd_status { MUTED_COLOR } else { TEXT_COLOR });
                SetBkColor(hdc, BG_COLOR);
                return ui.brush_bg as LRESULT;
            }
            DefWindowProcW(hwnd, msg, wparam, lparam)
        }
        WM_CTLCOLOREDIT => {
            let hdc = wparam as *mut c_void;
            let guard = UI.lock().unwrap();
            if let Some(ui) = guard.as_ref() {
                SetTextColor(hdc, TEXT_COLOR);
                SetBkColor(hdc, FIELD_COLOR);
                return ui.brush_field as LRESULT;
            }
            DefWindowProcW(hwnd, msg, wparam, lparam)
        }
        WM_COMMAND => {
            let id = (wparam & 0xFFFF) as usize;
            let code = ((wparam >> 16) & 0xFFFF) as u32;
            match (id, code) {
                (ID_BROWSE_BTN, BN_CLICKED) => {
                    if let Some(chosen) = browse_folder(hwnd) {
                        let path_val = if chosen.to_lowercase().ends_with("\\vein") {
                            chosen
                        } else {
                            PathBuf::from(chosen).join("Vein").to_string_lossy().to_string()
                        };
                        let w = to_wide(&path_val);
                        let guard = UI.lock().unwrap();
                        if let Some(ui) = guard.as_ref() {
                            SetWindowTextW(ui.hwnd_path as HWND, w.as_ptr());
                        }
                        drop(guard);
                        update_install_enabled();
                    }
                }
                (ID_AGREE_CHECK, BN_CLICKED) => {
                    update_install_enabled();
                    let guard = UI.lock().unwrap();
                    if let Some(ui) = guard.as_ref() {
                        let checked = SendMessageW(ui.hwnd_agree as HWND, BM_GETCHECK, 0, 0) as usize == BST_CHECKED;
                        let s = to_wide(if checked { "Ready to install." } else { "Accept the agreement to enable installation." });
                        SetWindowTextW(ui.hwnd_status as HWND, s.as_ptr());
                    }
                }
                (ID_PATH_EDIT, EN_CHANGE) => {
                    update_install_enabled();
                }
                (ID_INSTALL_BTN, BN_CLICKED) => {
                    start_install(hwnd);
                }
                (ID_CANCEL_BTN, BN_CLICKED) => {
                    if !INSTALLING.load(Ordering::Relaxed) {
                        DestroyWindow(hwnd);
                    }
                }
                _ => {}
            }
            0
        }
        WM_STATUS => {
            let text = Box::from_raw(lparam as *mut String);
            let w = to_wide(&text);
            let guard = UI.lock().unwrap();
            if let Some(ui) = guard.as_ref() {
                SetWindowTextW(ui.hwnd_status as HWND, w.as_ptr());
            }
            0
        }
        WM_DONE_OK => {
            INSTALLING.store(false, Ordering::Relaxed);
            DestroyWindow(hwnd);
            0
        }
        WM_DONE_ERR => {
            INSTALLING.store(false, Ordering::Relaxed);
            let err = Box::from_raw(lparam as *mut String);
            {
                let guard = UI.lock().unwrap();
                if let Some(ui) = guard.as_ref() {
                    EnableWindow(ui.hwnd_path as HWND, 1);
                    EnableWindow(ui.hwnd_browse as HWND, 1);
                    EnableWindow(ui.hwnd_agree as HWND, 1);
                    EnableWindow(ui.hwnd_cancel as HWND, 1);
                    let s = to_wide("Installation failed.");
                    SetWindowTextW(ui.hwnd_status as HWND, s.as_ptr());
                }
            }
            update_install_enabled();
            show_error(hwnd, &err);
            0
        }
        WM_CLOSE => {
            if !INSTALLING.load(Ordering::Relaxed) {
                DestroyWindow(hwnd);
            }
            0
        }
        WM_DESTROY => {
            if let Some(ui) = UI.lock().unwrap().take() {
                let _ = ui.hwnd_main;
                DeleteObject(ui.font_title as *mut c_void);
                DeleteObject(ui.font_body as *mut c_void);
                DeleteObject(ui.font_small as *mut c_void);
                DeleteObject(ui.brush_bg as *mut c_void);
                DeleteObject(ui.brush_field as *mut c_void);
            }
            PostQuitMessage(0);
            0
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

fn main() {
    unsafe {
        let hinst: HINSTANCE = GetModuleHandleW(std::ptr::null());
        let class_name = to_wide("VeinSetupWindowClass");
        let h_icon = LoadImageW(
            hinst,
            1usize as *const u16,
            IMAGE_ICON,
            0,
            0,
            LR_DEFAULTSIZE,
        ) as HICON;
        let h_icon_sm = LoadImageW(
            hinst,
            1usize as *const u16,
            IMAGE_ICON,
            16,
            16,
            0,
        ) as HICON;
        let brush = CreateSolidBrush(BG_COLOR);

        let wc = WndClassExW {
            cb_size: std::mem::size_of::<WndClassExW>() as u32,
            style: 0,
            lpfn_wnd_proc: Some(wnd_proc),
            cb_cls_extra: 0,
            cb_wnd_extra: 0,
            h_instance: hinst,
            h_icon,
            h_cursor: LoadCursorW(std::ptr::null_mut(), IDC_ARROW) as *mut c_void,
            hbr_background: brush,
            lpsz_menu_name: std::ptr::null(),
            lpsz_class_name: class_name.as_ptr(),
            h_icon_sm,
        };
        RegisterClassExW(&wc);

        let win_w = 548;
        let win_h = 404;
        let screen_w = GetSystemMetrics(SM_CXSCREEN);
        let screen_h = GetSystemMetrics(SM_CYSCREEN);
        let x = if screen_w > win_w { (screen_w - win_w) / 2 } else { CW_USEDEFAULT };
        let y = if screen_h > win_h { (screen_h - win_h) / 2 } else { CW_USEDEFAULT };

        let title = to_wide("Vein Setup");
        let hwnd = CreateWindowExW(
            0,
            class_name.as_ptr(),
            title.as_ptr(),
            WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX,
            x,
            y,
            win_w,
            win_h,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            hinst,
            std::ptr::null(),
        );
        if hwnd.is_null() {
            show_error(std::ptr::null_mut(), "Failed to initialize setup window.");
            std::process::exit(1);
        }

        ShowWindow(hwnd, SW_SHOW);
        UpdateWindow(hwnd);

        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
}
