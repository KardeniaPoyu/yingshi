$ErrorActionPreference = 'Stop'
$ProgressPreference='SilentlyContinue'
Set-Location -LiteralPath $PSScriptRoot
New-Item -ItemType Directory -Path 'pkg' -Force | Out-Null
function Get-NugetPackage([string]$id,[string]$ver){
  $name="$id.$ver"; $path="pkg/$name.zip"; $uri="https://api.nuget.org/v3-flatcontainer/$id/$ver/$id.$ver.nupkg"
  if(Test-Path -LiteralPath "pkg/$name/.signature.p7s"){Write-Output "$id $ver in cache";return}
  if (!(Test-Path -LiteralPath $path)){curl.exe --fail --silent --show-error --retry 3 --location $uri -o $path; if($LASTEXITCODE){throw $uri}}
  $out="pkg/$name"
  if (!(Test-Path -LiteralPath $out)){[System.IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path $path).Path,(Join-Path $pwd $out))}
  Write-Output "$id $ver done"
}
Get-NugetPackage microsoft.web.webview2 1.0.3967.48
Get-NugetPackage microsoft.ml.onnxruntime.managed 1.22.1
Get-NugetPackage microsoft.ml.onnxruntime 1.22.1
Get-NugetPackage microsoft.net.compilers.toolset 4.14.0
Get-NugetPackage system.memory 4.5.5
Get-NugetPackage system.buffers 4.5.1
Get-NugetPackage system.runtime.compilerservices.unsafe 6.0.0
Get-NugetPackage system.numerics.vectors 4.5.0
