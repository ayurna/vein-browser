param(
    [string]$TargetExe = "c:\Users\THIS PC\vein\target\release\vein.exe",
    [string]$IconPath = "c:\Users\THIS PC\vein\assets\vein.ico",
    [string]$ShortcutPath = "c:\Users\THIS PC\vein\Vein.lnk"
)

$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($ShortcutPath)
$sc.TargetPath = $TargetExe
$sc.WorkingDirectory = "c:\Users\THIS PC\vein"
$sc.IconLocation = "$IconPath,0"
$sc.Description = "Vein Browser"
$sc.Save()
Write-Output "Created $ShortcutPath"
