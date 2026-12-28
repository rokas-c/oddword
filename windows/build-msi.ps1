param([string]$Output = (Join-Path $PSScriptRoot '../dist'))
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$dest = [IO.Directory]::CreateDirectory($Output).FullName
$temp = [IO.Directory]::CreateTempSubdirectory('oddword-').FullName
function Expand-VerifiedZip($url, $hash, $folder, $local) {
    $archive = $local
    if (!$archive) {
        $archive = "$folder.zip"
        Invoke-WebRequest -Uri $url -OutFile $archive
    }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $hash) { throw "Checksum mismatch for $url" }
    Expand-Archive -LiteralPath $archive -DestinationPath $folder
}
try {
    $runtime = Get-Content "$PSScriptRoot/runtime.json" -Raw | ConvertFrom-Json
    $v = $runtime.version
    $app = "$temp/app"
    Expand-VerifiedZip "https://github.com/electron/electron/releases/download/v$v/electron-v$v-win32-x64.zip" $runtime.sha256 $app $env:ELECTRON_ZIP
    Expand-VerifiedZip 'https://github.com/wixtoolset/wix3/releases/download/wix3141rtm/wix314-binaries.zip' '6AC824E1642D6F7277D0ED7EA09411A508F6116BA6FAE0AA5F2C7DAA2FF43D31' "$temp/wix" $env:WIX_ZIP
    Remove-Item -LiteralPath "$app/resources/default_app.asar"
    Rename-Item -LiteralPath "$app/electron.exe" -NewName 'Oddword.exe'
    $data = "$app/resources/app"
    [void][IO.Directory]::CreateDirectory("$data/windows")
    foreach ($item in 'lib','public','server.cjs','package.json','README.md','LICENSE') {
        Copy-Item -Recurse -LiteralPath "$root/$item" -Destination $data
    }
    Copy-Item -LiteralPath "$PSScriptRoot/main.cjs","$PSScriptRoot/icon.png" -Destination "$data/windows"
    node "$PSScriptRoot/installer.cjs" $app "$temp/app.wxs"
    if ($LASTEXITCODE) {throw 'Could not generate installer source'}
    & "$temp/wix/candle.exe" -nologo -arch x64 -out "$temp/app.wixobj" "$temp/app.wxs"
    if ($LASTEXITCODE) {throw 'Installer compilation failed'}
    # This package is exclusively per-user. ICE91 concerns per-machine installs.
    & "$temp/wix/light.exe" -nologo -sice:ICE91 -out "$temp/Oddword.msi" "$temp/app.wixobj"
    if ($LASTEXITCODE) {throw 'Installer linking failed'}
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $db = $installer.OpenDatabase("$temp/Oddword.msi", 0)
    $info = $db.SummaryInformation(0)
    $query = $db.OpenView('SELECT * FROM Property')
    $query.Execute()
    $props = @{}
    while ($row = $query.Fetch()) { $props[$row.StringData(1)] = $row.StringData(2) }
    $query.Close()
    $version = (Get-Content "$root/package.json" -Raw | ConvertFrom-Json).version
    if ($info.Property(3) -ne 'Oddword' -or $info.Property(4) -ne 'rokas-c' -or $props.ProductVersion -ne $version -or $props.ProductName -ne 'Oddword') {
        throw 'Unexpected installer metadata'
    }
    foreach ($object in $query,$info,$db,$installer) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($object) }
    Copy-Item -LiteralPath "$temp/Oddword.msi" -Destination "$dest/Oddword.msi"
} finally {
    $scratch = [IO.Path]::GetFullPath($temp)
    if ((Split-Path $scratch) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and (Split-Path $scratch -Leaf) -like 'oddword-*') {
        Remove-Item -LiteralPath $scratch -Recurse -Force
    }
}
