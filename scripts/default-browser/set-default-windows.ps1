param(
    [string]$ExePath = "c:\Users\THIS PC\vein\target\release\vein.exe",
    [string]$IcoPath = "c:\Users\THIS PC\vein\assets\vein-flower.ico"
)

$cmd = "`"$ExePath`" --url `"%1`""
$icon = "$IcoPath,0"

reg add "HKCU\Software\Classes\VeinURL" /ve /d "Vein Web Document" /f | Out-Null
reg add "HKCU\Software\Classes\VeinURL" /v "URL Protocol" /d "" /f | Out-Null
reg add "HKCU\Software\Classes\VeinURL\DefaultIcon" /ve /d "$icon" /f | Out-Null
reg add "HKCU\Software\Classes\VeinURL\shell\open\command" /ve /d "$cmd" /f | Out-Null

reg add "HKCU\Software\Clients\StartMenuInternet\Vein" /ve /d "Vein" /f | Out-Null
reg add "HKCU\Software\Clients\StartMenuInternet\Vein\Capabilities" /v "ApplicationDescription" /d "Vein - Made for developers" /f | Out-Null
reg add "HKCU\Software\Clients\StartMenuInternet\Vein\Capabilities" /v "ApplicationIcon" /d "$icon" /f | Out-Null
reg add "HKCU\Software\Clients\StartMenuInternet\Vein\Capabilities" /v "ApplicationName" /d "Vein" /f | Out-Null
reg add "HKCU\Software\Clients\StartMenuInternet\Vein\Capabilities\URLAssociations" /v "http" /d "VeinURL" /f | Out-Null
reg add "HKCU\Software\Clients\StartMenuInternet\Vein\Capabilities\URLAssociations" /v "https" /d "VeinURL" /f | Out-Null
reg add "HKCU\Software\Clients\StartMenuInternet\Vein\Capabilities\FileAssociations" /v ".htm" /d "VeinURL" /f | Out-Null
reg add "HKCU\Software\Clients\StartMenuInternet\Vein\Capabilities\FileAssociations" /v ".html" /d "VeinURL" /f | Out-Null
reg add "HKCU\Software\Clients\StartMenuInternet\Vein\shell\open\command" /ve /d "$cmd" /f | Out-Null
reg add "HKCU\Software\RegisteredApplications" /v "Vein" /d "Software\Clients\StartMenuInternet\Vein\Capabilities" /f | Out-Null

Start-Process "ms-settings:defaultapps?registeredAppUser=Vein"
Write-Output "Opened Vein in Windows Default Apps. Click Set default to finish."
