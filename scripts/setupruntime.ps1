param(
    [string]$SourceDir = "C:\Program Files\Mozilla Firefox",
    [string]$RuntimeDir = "c:\Users\THIS PC\vein\runtime",
    [string]$IcoPath = "c:\Users\THIS PC\vein\assets\vein.ico",
    [string]$AssetsDir = "c:\Users\THIS PC\vein\assets"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $SourceDir)) {
    throw "Source runtime not found: $SourceDir"
}

New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
robocopy $SourceDir $RuntimeDir /MIR /NFL /NDL /NJH /NJS /NP /XD "uninstall" "desktop-launcher" "distribution" /XF "crashreporter.exe" "default-browser-agent.exe" "firefox.exe.sig" "maintenanceservice.exe" "maintenanceservice_installer.exe" | Out-Null
if ($LASTEXITCODE -ge 8) {
    throw "robocopy failed with code $LASTEXITCODE"
}

$oldExe = Join-Path $RuntimeDir "firefox.exe"
$newExe = Join-Path $RuntimeDir "vein-core.exe"
if (Test-Path $newExe) {
    Remove-Item -Force $newExe
}
if (Test-Path $oldExe) {
    Move-Item -Force $oldExe $newExe
}

$veDir = Join-Path $RuntimeDir "browser\VisualElements"
if (Test-Path $veDir) {
    Copy-Item -Force (Join-Path $AssetsDir "icon-256.png") (Join-Path $veDir "VisualElements_150.png")
    Copy-Item -Force (Join-Path $AssetsDir "icon-128.png") (Join-Path $veDir "VisualElements_70.png")
    Copy-Item -Force (Join-Path $AssetsDir "icon-256.png") (Join-Path $veDir "PrivateBrowsing_150.png")
    Copy-Item -Force (Join-Path $AssetsDir "icon-128.png") (Join-Path $veDir "PrivateBrowsing_70.png")
}

$manifestPath = Join-Path $RuntimeDir "firefox.VisualElementsManifest.xml"
$newManifestPath = Join-Path $RuntimeDir "vein-core.VisualElementsManifest.xml"
if (Test-Path $manifestPath) {
    $xml = Get-Content $manifestPath -Raw
    $xml = $xml -replace 'BackgroundColor="[^"]+"', 'BackgroundColor="#080808"'
    Set-Content -Path $newManifestPath -Value $xml -Encoding UTF8
    Remove-Item -Force $manifestPath
}

$defaultIcons = Join-Path $RuntimeDir "browser\chrome\icons\default"
New-Item -ItemType Directory -Force -Path $defaultIcons | Out-Null
Copy-Item -Force $IcoPath (Join-Path $defaultIcons "main-window.ico")

$iniPath = Join-Path $RuntimeDir "application.ini"
if (Test-Path $iniPath) {
    $ini = Get-Content $iniPath -Raw
    $ini = $ini -replace 'Vendor=Mozilla', 'Vendor=expel.lol'
    $ini = $ini -replace 'Name=Firefox', 'Name=Vein'
    $ini = $ini -replace 'RemotingName=firefox', 'RemotingName=vein'
    $ini = $ini -replace 'Profile=firefox', 'Profile=vein'
    $ini = $ini -replace 'EnableProfileMigrator=1', 'EnableProfileMigrator=0'
    Set-Content -Path $iniPath -Value $ini -Encoding UTF8
}

$IcoPath = "c:\Users\THIS PC\vein\assets\vein-flower.ico"
if (-not (Test-Path $IcoPath)) {
    Copy-Item -Force "c:\Users\THIS PC\vein\assets\vein.ico" $IcoPath
}
$code = @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

public static class IconPatcher
{
    const uint LOAD_LIBRARY_AS_DATAFILE = 0x00000002;
    static readonly IntPtr RT_ICON = new IntPtr(3);
    static readonly IntPtr RT_GROUP_ICON = new IntPtr(14);
    const ushort LANG_EN_US = 1033;

    delegate bool EnumResNameDelegate(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, IntPtr lParam);
    delegate bool EnumResLangDelegate(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, ushort wIDLanguage, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr LoadLibraryExW(string lpFileName, IntPtr hFile, uint dwFlags);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool FreeLibrary(IntPtr hModule);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EnumResourceNamesW(IntPtr hModule, IntPtr lpszType, EnumResNameDelegate lpEnumFunc, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EnumResourceLanguagesW(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, EnumResLangDelegate lpEnumFunc, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr BeginUpdateResourceW(string pFileName, bool bDeleteExistingResources);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool UpdateResourceW(IntPtr hUpdate, IntPtr lpType, IntPtr lpName, ushort wLanguage, byte[] lpData, uint cbData);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EndUpdateResourceW(IntPtr hUpdate, bool fDiscard);

    public static void PatchAllIcons(string exePath, string icoPath)
    {
        byte[] ico = File.ReadAllBytes(icoPath);
        ushort count = BitConverter.ToUInt16(ico, 4);
        var frames = new List<byte[]>();
        var grpEntries = new List<byte>();

        using (var ms = new MemoryStream())
        using (var bw = new BinaryWriter(ms))
        {
            bw.Write((ushort)0);
            bw.Write((ushort)1);
            bw.Write(count);

            for (int i = 0; i < count; i++)
            {
                int off = 6 + (i * 16);
                byte w = ico[off];
                byte h = ico[off + 1];
                byte colors = ico[off + 2];
                byte res = ico[off + 3];
                ushort planes = BitConverter.ToUInt16(ico, off + 4);
                ushort bpp = BitConverter.ToUInt16(ico, off + 6);
                uint size = BitConverter.ToUInt32(ico, off + 8);
                uint imgOff = BitConverter.ToUInt32(ico, off + 12);

                byte[] img = new byte[size];
                Buffer.BlockCopy(ico, (int)imgOff, img, 0, (int)size);
                frames.Add(img);

                bw.Write(w);
                bw.Write(h);
                bw.Write(colors);
                bw.Write(res);
                bw.Write(planes);
                bw.Write(bpp);
                bw.Write(size);
                bw.Write((ushort)(i + 1));
            }
            bw.Flush();
            grpEntries.AddRange(ms.ToArray());
        }
        byte[] groupData = grpEntries.ToArray();

        var groupNames = new List<IntPtr>();
        var iconNames = new List<IntPtr>();
        var langMap = new Dictionary<string, List<ushort>>();

        IntPtr hMod = LoadLibraryExW(exePath, IntPtr.Zero, LOAD_LIBRARY_AS_DATAFILE);
        if (hMod == IntPtr.Zero) throw new Exception("LoadLibraryExW failed: " + Marshal.GetLastWin32Error());

        try
        {
            EnumResourceNamesW(hMod, RT_GROUP_ICON, (m, t, n, l) =>
            {
                IntPtr copy = IsIntResource(n) ? n : Marshal.StringToHGlobalUni(Marshal.PtrToStringUni(n));
                groupNames.Add(copy);
                var langs = new List<ushort>();
                EnumResourceLanguagesW(m, t, n, (m2, t2, n2, lang, l2) => { langs.Add(lang); return true; }, IntPtr.Zero);
                langMap["G:" + copy.ToInt64()] = langs;
                return true;
            }, IntPtr.Zero);

            EnumResourceNamesW(hMod, RT_ICON, (m, t, n, l) =>
            {
                IntPtr copy = IsIntResource(n) ? n : Marshal.StringToHGlobalUni(Marshal.PtrToStringUni(n));
                iconNames.Add(copy);
                var langs = new List<ushort>();
                EnumResourceLanguagesW(m, t, n, (m2, t2, n2, lang, l2) => { langs.Add(lang); return true; }, IntPtr.Zero);
                langMap["I:" + copy.ToInt64()] = langs;
                return true;
            }, IntPtr.Zero);
        }
        finally
        {
            FreeLibrary(hMod);
        }

        Console.WriteLine("Found group icons: " + groupNames.Count + ", icon entries: " + iconNames.Count);

        IntPtr hUpd = BeginUpdateResourceW(exePath, false);
        if (hUpd == IntPtr.Zero) throw new Exception("BeginUpdateResourceW failed: " + Marshal.GetLastWin32Error());

        bool ok = true;
        ushort targetLang = LANG_EN_US;
        foreach (var gn in groupNames)
        {
            var langs = langMap["G:" + gn.ToInt64()];
            if (langs.Count > 0) targetLang = langs[0];
            foreach (var lang in langs)
            {
                if (lang != targetLang)
                    UpdateResourceW(hUpd, RT_GROUP_ICON, gn, lang, null, 0);
            }
            UpdateResourceW(hUpd, RT_GROUP_ICON, gn, targetLang, groupData, (uint)groupData.Length);
        }

        foreach (var iname in iconNames)
        {
            var langs = langMap["I:" + iname.ToInt64()];
            if (langs.Count == 0) langs.Add(targetLang);
            foreach (var lang in langs)
            {
                UpdateResourceW(hUpd, RT_ICON, iname, lang, null, 0);
            }
        }

        for (int i = 0; i < frames.Count; i++)
        {
            ushort id = (ushort)(i + 1);
            byte[] data = frames[i];
            if (!UpdateResourceW(hUpd, RT_ICON, new IntPtr(id), targetLang, data, (uint)data.Length))
            {
                ok = false;
                throw new Exception("UpdateResourceW RT_ICON failed for id " + id + ": " + Marshal.GetLastWin32Error());
            }
        }

        if (groupNames.Count == 0)
        {
            UpdateResourceW(hUpd, RT_GROUP_ICON, new IntPtr(32512), targetLang, groupData, (uint)groupData.Length);
        }

        if (!EndUpdateResourceW(hUpd, !ok))
        {
            throw new Exception("EndUpdateResourceW failed: " + Marshal.GetLastWin32Error());
        }
        Console.WriteLine("Patched all icons in " + exePath);
    }

    static bool IsIntResource(IntPtr p)
    {
        return ((ulong)p.ToInt64() >> 16) == 0;
    }
}
"@

Add-Type -TypeDefinition $code
[IconPatcher]::PatchAllIcons($newExe, $IcoPath)
& powershell -ExecutionPolicy Bypass -File "c:\Users\THIS PC\vein\scripts\patchversion.ps1" -ExePath $newExe
$pluginExe = Join-Path $RuntimeDir "plugin-container.exe"
if (Test-Path $pluginExe) {
    & powershell -ExecutionPolicy Bypass -File "c:\Users\THIS PC\vein\scripts\patchversion.ps1" -ExePath $pluginExe -FileDescription "Vein" -ProductName "Vein"
}
$omniJar = Join-Path $RuntimeDir "browser\omni.ja"
if (Test-Path $omniJar) {
    & python "c:\Users\THIS PC\vein\scripts\patchbrand.py" $omniJar
}

$wsh = New-Object -ComObject WScript.Shell
$shortcuts = @(
    "c:\Users\THIS PC\vein\Vein.lnk",
    (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Vein.lnk"),
    (Join-Path $env:USERPROFILE "Desktop\Vein.lnk")
)
foreach ($lnk in $shortcuts) {
    $parent = Split-Path $lnk
    if (Test-Path $parent) {
        $sc = $wsh.CreateShortcut($lnk)
        $sc.TargetPath = "c:\Users\THIS PC\vein\target\release\vein.exe"
        $sc.WorkingDirectory = "c:\Users\THIS PC\vein"
        $sc.IconLocation = "$IcoPath,0"
        $sc.Description = "Vein — Made for developers"
        $sc.Save()
        Write-Output "Updated shortcut: $lnk"
    }
}

Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int wEventId, uint uFlags, IntPtr dwItem1, IntPtr dwItem2);'
[Win32.Shell]::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero)
Write-Output "Runtime setup complete: $newExe"
