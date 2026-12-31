use crate::config::AppearanceSettings;
use std::ffi::c_void;
use std::path::Path;
#[cfg(windows)]
use std::sync::OnceLock;

#[cfg(windows)]
static CACHED_ICONS: OnceLock<(isize, isize)> = OnceLock::new();

#[cfg(windows)]
#[repr(C)]
struct Guid {
    data1: u32,
    data2: u16,
    data3: u16,
    data4: [u8; 8],
}

#[cfg(windows)]
#[repr(C)]
struct PropertyKey {
    fmtid: Guid,
    pid: u32,
}

#[cfg(windows)]
#[repr(C)]
struct PropVariant {
    vt: u16,
    w_reserved1: u16,
    w_reserved2: u16,
    w_reserved3: u16,
    ptr: *const u16,
    pad: u64,
}

#[cfg(windows)]
#[repr(C)]
struct IPropertyStoreVtbl {
    query_interface: unsafe extern "system" fn(*mut c_void, *const Guid, *mut *mut c_void) -> i32,
    add_ref: unsafe extern "system" fn(*mut c_void) -> u32,
    release: unsafe extern "system" fn(*mut c_void) -> u32,
    get_count: unsafe extern "system" fn(*mut c_void, *mut u32) -> i32,
    get_at: unsafe extern "system" fn(*mut c_void, u32, *mut PropertyKey) -> i32,
    get_value: unsafe extern "system" fn(*mut c_void, *const PropertyKey, *mut PropVariant) -> i32,
    set_value: unsafe extern "system" fn(*mut c_void, *const PropertyKey, *const PropVariant) -> i32,
    commit: unsafe extern "system" fn(*mut c_void) -> i32,
}

#[cfg(windows)]
#[repr(C)]
struct IPropertyStore {
    lp_vtbl: *const IPropertyStoreVtbl,
}

#[cfg(windows)]
#[link(name = "shell32")]
extern "system" {
    fn SHGetPropertyStoreForWindow(
        hwnd: windows_sys::Win32::Foundation::HWND,
        riid: *const Guid,
        ppv: *mut *mut c_void,
    ) -> i32;
}

#[cfg(windows)]
const IID_IPROPERTY_STORE: Guid = Guid {
    data1: 0x886D8EEB,
    data2: 0x8CF2,
    data3: 0x4446,
    data4: [0x8D, 0x02, 0xCD, 0xBA, 0x1D, 0xBD, 0xCF, 0x99],
};

#[cfg(windows)]
const FMTID_APP_USER_MODEL: Guid = Guid {
    data1: 0x9F4C2855,
    data2: 0x9F79,
    data3: 0x4B39,
    data4: [0xA8, 0xD0, 0xE1, 0xD4, 0x2D, 0xE1, 0xD5, 0xF3],
};

#[cfg(windows)]
fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
unsafe fn set_prop_string(store: *mut IPropertyStore, pid: u32, val: &str) {
    let key = PropertyKey {
        fmtid: FMTID_APP_USER_MODEL,
        pid,
    };
    let wide = to_wide(val);
    let pv = PropVariant {
        vt: 31,
        w_reserved1: 0,
        w_reserved2: 0,
        w_reserved3: 0,
        ptr: wide.as_ptr(),
        pad: 0,
    };
    let vtbl = (*store).lp_vtbl;
    let _ = ((*vtbl).set_value)(store as *mut c_void, &key, &pv);
}

#[cfg(windows)]
unsafe fn apply_aumid_props(
    hwnd: windows_sys::Win32::Foundation::HWND,
    ico_path: &Path,
    exe_path: &Path,
) {
    let mut raw_store: *mut c_void = std::ptr::null_mut();
    let hr = SHGetPropertyStoreForWindow(hwnd, &IID_IPROPERTY_STORE, &mut raw_store);
    if hr < 0 || raw_store.is_null() {
        return;
    }
    let store = raw_store as *mut IPropertyStore;
    let icon_res = format!("{},0", ico_path.display());
    let relaunch_cmd = format!("\"{}\"", exe_path.display());

    set_prop_string(store, 5, "Vein.Browser.v2");
    set_prop_string(store, 2, &relaunch_cmd);
    set_prop_string(store, 3, &icon_res);
    set_prop_string(store, 4, "Vein");

    let vtbl = (*store).lp_vtbl;
    let _ = ((*vtbl).commit)(raw_store);
    let _ = ((*vtbl).release)(raw_store);
}

#[cfg(windows)]
pub fn set_app_user_model_id() {
    use windows_sys::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID;
    let id = to_wide("Vein.Browser.v2");
    unsafe {
        let _ = SetCurrentProcessExplicitAppUserModelID(id.as_ptr());
    }
}

#[cfg(not(windows))]
pub fn set_app_user_model_id() {}

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn OpenProcess(access: u32, inherit: i32, pid: u32) -> *mut c_void;
    fn QueryFullProcessImageNameW(
        process: *mut c_void,
        flags: u32,
        exe_name: *mut u16,
        size: *mut u32,
    ) -> i32;
    fn CloseHandle(handle: *mut c_void) -> i32;
}

#[cfg(windows)]
fn process_image_path(pid: u32) -> Option<String> {
    if pid == 0 {
        return None;
    }
    unsafe {
        let h = OpenProcess(0x1000, 0, pid);
        if h.is_null() {
            return None;
        }
        let mut buf = vec![0u16; 1024];
        let mut size: u32 = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut size);
        CloseHandle(h);
        if ok == 0 || size == 0 {
            return None;
        }
        Some(String::from_utf16_lossy(&buf[..size as usize]))
    }
}

#[cfg(windows)]
fn expected_runtime_path() -> Option<String> {
    let exe = std::env::current_exe().ok()?;
    let parent = exe.parent()?;
    let root = if parent.join("runtime").join("vein-core.exe").exists() {
        parent.to_path_buf()
    } else {
        parent.parent()?.parent()?.to_path_buf()
    };
    let core = root.join("runtime").join("vein-core.exe");
    Some(core.to_string_lossy().to_ascii_lowercase())
}

#[cfg(windows)]
struct EnumCtx {
    target_pid: u32,
    expected_exe: Option<String>,
    handles: Vec<isize>,
}

#[cfg(windows)]
unsafe fn read_window_title(hwnd: windows_sys::Win32::Foundation::HWND) -> String {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetWindowTextLengthW, GetWindowTextW};
    let len = GetWindowTextLengthW(hwnd);
    if len <= 0 {
        return String::new();
    }
    let mut buf = vec![0u16; (len as usize) + 1];
    let got = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
    if got <= 0 {
        return String::new();
    }
    String::from_utf16_lossy(&buf[..got as usize])
}

#[cfg(windows)]
unsafe extern "system" fn collect_all_mozilla_proc(
    hwnd: windows_sys::Win32::Foundation::HWND,
    lparam: windows_sys::Win32::Foundation::LPARAM,
) -> windows_sys::Win32::Foundation::BOOL {
    use windows_sys::Win32::UI::WindowsAndMessaging::GetClassNameW;
    let out = &mut *(lparam as *mut Vec<isize>);
    let mut class_buf = [0u16; 64];
    let len = GetClassNameW(hwnd, class_buf.as_mut_ptr(), class_buf.len() as i32);
    if len > 0 {
        let class_name = String::from_utf16_lossy(&class_buf[..len as usize]);
        if class_name == "MozillaWindowClass" {
            out.push(hwnd as isize);
        }
    }
    1
}

#[cfg(windows)]
pub fn snapshot_mozilla_windows() -> Vec<isize> {
    use windows_sys::Win32::UI::WindowsAndMessaging::EnumWindows;
    let mut list = Vec::new();
    unsafe {
        EnumWindows(
            Some(collect_all_mozilla_proc),
            &mut list as *mut Vec<isize> as windows_sys::Win32::Foundation::LPARAM,
        );
    }
    list
}

#[cfg(not(windows))]
pub fn snapshot_mozilla_windows() -> Vec<isize> {
    Vec::new()
}

#[cfg(windows)]
unsafe extern "system" fn enum_windows_proc(
    hwnd: windows_sys::Win32::Foundation::HWND,
    lparam: windows_sys::Win32::Foundation::LPARAM,
) -> windows_sys::Win32::Foundation::BOOL {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetWindowThreadProcessId, IsWindowVisible,
    };

    let ctx = &mut *(lparam as *mut EnumCtx);
    if IsWindowVisible(hwnd) == 0 {
        return 1;
    }

    let mut class_buf = [0u16; 64];
    let len = GetClassNameW(hwnd, class_buf.as_mut_ptr(), class_buf.len() as i32);
    if len <= 0 {
        return 1;
    }
    let class_name = String::from_utf16_lossy(&class_buf[..len as usize]);
    if class_name != "MozillaWindowClass" {
        return 1;
    }

    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    let raw = hwnd as isize;
    let pid_match = ctx.target_pid > 0 && pid == ctx.target_pid;
    let exe_match = match (&ctx.expected_exe, process_image_path(pid)) {
        (Some(expected), Some(actual)) => actual.to_ascii_lowercase() == *expected,
        (None, Some(actual)) => actual.to_ascii_lowercase().ends_with("\\vein-core.exe"),
        _ => false,
    };

    if pid_match || exe_match {
        ctx.handles.push(raw);
    }
    1
}

#[cfg(windows)]
fn rewrite_title_to_vein(title: &str, engine: &str) -> Option<String> {
    let mut updated = title.to_string();
    let mut changed = false;
    if engine == "zen" {
        if updated.contains("Zen Browser") {
            updated = updated.replace("Zen Browser", "Vein");
            changed = true;
        }
    } else {
        if updated.contains("Mozilla Firefox") {
            updated = updated.replace("Mozilla Firefox", "Vein");
            changed = true;
        }
        if updated.contains("Firefox") {
            updated = updated.replace("Firefox", "Vein");
            changed = true;
        }
    }
    if updated.contains(" — Vein — Vein") {
        updated = updated.replace(" — Vein — Vein", " — Vein");
        changed = true;
    }
    if updated.contains(" - Vein - Vein") {
        updated = updated.replace(" - Vein - Vein", " - Vein");
        changed = true;
    }
    if updated == "Vein — Vein" || updated == "Vein - Vein" {
        updated = "Vein".to_string();
        changed = true;
    }
    if changed {
        Some(updated)
    } else {
        None
    }
}

#[cfg(windows)]
pub fn find_vein_windows(target_pid: u32, _baseline: Option<&[isize]>, _engine: &str) -> Vec<isize> {
    use windows_sys::Win32::UI::WindowsAndMessaging::EnumWindows;
    let mut ctx = EnumCtx {
        target_pid,
        expected_exe: expected_runtime_path(),
        handles: Vec::new(),
    };
    unsafe {
        EnumWindows(
            Some(enum_windows_proc),
            &mut ctx as *mut EnumCtx as windows_sys::Win32::Foundation::LPARAM,
        );
    }
    ctx.handles
}

#[cfg(windows)]
fn get_cached_icons(ico_path: &Path) -> (isize, isize) {
    *CACHED_ICONS.get_or_init(|| {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            LoadImageW, IMAGE_ICON, LR_DEFAULTSIZE, LR_LOADFROMFILE,
        };
        let ico_wide = to_wide(&ico_path.to_string_lossy());
        let sm = unsafe {
            LoadImageW(
                std::ptr::null_mut(),
                ico_wide.as_ptr(),
                IMAGE_ICON,
                16,
                16,
                LR_LOADFROMFILE,
            )
        };
        let bg = unsafe {
            LoadImageW(
                std::ptr::null_mut(),
                ico_wide.as_ptr(),
                IMAGE_ICON,
                0,
                0,
                LR_LOADFROMFILE | LR_DEFAULTSIZE,
            )
        };
        (sm as isize, bg as isize)
    })
}

#[cfg(windows)]
pub fn focus_vein_windows(target_pid: u32, baseline: Option<&[isize]>, engine: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };
    let handles = find_vein_windows(target_pid, baseline, engine);
    if let Some(raw) = handles.first() {
        let hwnd = *raw as windows_sys::Win32::Foundation::HWND;
        unsafe {
            if IsIconic(hwnd) != 0 {
                ShowWindow(hwnd, SW_RESTORE);
            }
            SetForegroundWindow(hwnd);
        }
    }
}

#[cfg(not(windows))]
pub fn focus_vein_windows(_target_pid: u32, _baseline: Option<&[isize]>, _engine: &str) {}

#[cfg(windows)]
pub fn apply_window_branding_and_effects(
    target_pid: u32,
    baseline: Option<&[isize]>,
    ico_path: &Path,
    exe_path: &Path,
    engine: &str,
    appearance: &AppearanceSettings,
    full_brand: bool,
) -> Vec<isize> {
    use windows_sys::Win32::Graphics::Dwm::DwmSetWindowAttribute;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SendMessageW, SetWindowTextW, ICON_BIG, ICON_SMALL, WM_SETICON,
    };

    let handles = find_vein_windows(target_pid, baseline, engine);
    if handles.is_empty() {
        return handles;
    }

    let (hicon_small, hicon_big) = if full_brand {
        get_cached_icons(ico_path)
    } else {
        (0, 0)
    };

    let is_light = appearance.theme_preset == "paper-light";
    let dark_mode: i32 = if is_light { 0 } else { 1 };
    let corners: i32 = if appearance.box_style == "sharp" { 1 } else { 2 };
    let border_color: u32 = if is_light { 0x00C8C8C8 } else { 0x002E2E2E };
    let backdrop: i32 = match appearance.glass_backdrop.as_str() {
        "acrylic" => 3,
        "tabbed" => 4,
        "none" => 1,
        _ => 2,
    };

    for raw in &handles {
        let hwnd = *raw as windows_sys::Win32::Foundation::HWND;
        unsafe {
            let cur_title = read_window_title(hwnd);
            if let Some(new_title) = rewrite_title_to_vein(&cur_title, engine) {
                let wide_title = to_wide(&new_title);
                SetWindowTextW(hwnd, wide_title.as_ptr());
            }

            if full_brand {
                apply_aumid_props(hwnd, ico_path, exe_path);
                if hicon_small != 0 {
                    SendMessageW(hwnd, WM_SETICON, ICON_SMALL as usize, hicon_small);
                }
                if hicon_big != 0 {
                    SendMessageW(hwnd, WM_SETICON, ICON_BIG as usize, hicon_big);
                }
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    20,
                    &dark_mode as *const i32 as *const c_void,
                    std::mem::size_of::<i32>() as u32,
                );
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    33,
                    &corners as *const i32 as *const c_void,
                    std::mem::size_of::<i32>() as u32,
                );
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    34,
                    &border_color as *const u32 as *const c_void,
                    std::mem::size_of::<u32>() as u32,
                );
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    38,
                    &backdrop as *const i32 as *const c_void,
                    std::mem::size_of::<i32>() as u32,
                );
            }
        }
    }

    handles
}

#[cfg(not(windows))]
pub fn apply_window_branding_and_effects(
    _target_pid: u32,
    _baseline: Option<&[isize]>,
    _ico_path: &Path,
    _exe_path: &Path,
    _engine: &str,
    _appearance: &AppearanceSettings,
    _full_brand: bool,
) -> Vec<isize> {
    Vec::new()
}
