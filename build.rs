fn main() {
    println!("cargo:rerun-if-changed=assets/vein.ico");
    println!("cargo:rerun-if-changed=build.rs");

    #[cfg(target_os = "windows")]
    {
        let ico_path = std::path::Path::new("assets/vein.ico");
        if ico_path.exists() {
            let mut res = winresource::WindowsResource::new();
            res.set_icon("assets/vein.ico");
            res.set("ProductName", "Vein");
            res.set("FileDescription", "Vein");
            res.set("InternalName", "vein");
            res.set("OriginalFilename", "vein.exe");
            res.set("CompanyName", "expel.lol");
            res.set("LegalCopyright", "made by expel.lol");
            if let Err(err) = res.compile() {
                println!("cargo:warning=Could not embed Windows icon resource: {}", err);
            }
        }
    }
}
