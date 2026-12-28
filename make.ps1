param([switch]$QA,[switch]$UI,[switch]$Release,[string]$Portable='', [string]$Compiler='')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$fx="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$wm="$env:WINDIR\System32\WinMetadata"
$pkg=Join-Path $pwd 'pkg'
$dest=Join-Path $pwd 'build'
$wv="$pkg\microsoft.web.webview2.1.0.3967.48"
$ort="$pkg\microsoft.ml.onnxruntime.1.22.1\runtimes\win-x64\native"
$roslyn="$pkg\microsoft.net.compilers.toolset.4.14.0\tasks\net472\csc.exe"
if($Compiler){$roslyn=(Resolve-Path -LiteralPath $Compiler).Path}
if($Portable){$Portable=(Resolve-Path -LiteralPath $Portable).Path}
New-Item -Path $dest,"$dest\models" -ItemType Directory -Force | Out-Null
$libs=@(
  "$pkg\system.memory.4.5.5\lib\net461\System.Memory.dll",
  "$pkg\system.buffers.4.5.1\lib\net461\System.Buffers.dll",
  "$pkg\system.runtime.compilerservices.unsafe.6.0.0\lib\net461\System.Runtime.CompilerServices.Unsafe.dll",
  "$pkg\system.numerics.vectors.4.5.0\lib\net46\System.Numerics.Vectors.dll",
  "$pkg\microsoft.ml.onnxruntime.managed.1.22.1\lib\netstandard2.0\Microsoft.ML.OnnxRuntime.dll",
  "$wv\lib\net462\Microsoft.Web.WebView2.Core.dll",
  "$wv\lib\net462\Microsoft.Web.WebView2.WinForms.dll"
)
$native=@("$wv\runtimes\win-x64\native\WebView2Loader.dll","$ort\onnxruntime.dll","$ort\onnxruntime_providers_shared.dll")
if($Portable){
  $libs=@($libs | ForEach-Object { Join-Path $Portable (Split-Path $_ -Leaf) })
  $native=@($native | ForEach-Object { Join-Path $Portable (Split-Path $_ -Leaf) })
}
foreach($src in @($libs)+@($native)){
  $out=Join-Path $dest (Split-Path $src -Leaf)
  if(!(Test-Path -LiteralPath $out)) {Copy-Item -LiteralPath $src -Destination $out}
}
foreach($pair in @(@("models\bge-vocab.txt","vocab.txt"),@("models\bge-model_quantized.onnx","bge.onnx"),@("models\nli-model_quantized.onnx","minilm.onnx"),@("models\unigram.dat","unigram.dat"))){
  $out=Join-Path "$dest\models" $pair[1]
  if(!(Test-Path -LiteralPath $out)){
     $source=if($Portable){Join-Path "$Portable\models" $pair[1]}else{$pair[0]}
     Copy-Item -LiteralPath $source -Destination $out
  }
}
$opts=@('/nologo','/langversion:latest','/codepage:65001','/platform:x64','/optimize+','/deterministic','/utf8output','/nowarn:1701,1702')
foreach($f in $libs){$opts+="/reference:$f"}
foreach($f in @('netstandard','System.Runtime','System.Runtime.WindowsRuntime','System.Runtime.InteropServices.WindowsRuntime','System.Web.Extensions','System.Security','System.IO.Compression','System.IO.Compression.FileSystem','System.Xml.Linq','System.Windows.Forms','System.Drawing','System.Core','System.Xml','System.Numerics','System.Net.Http')){
  if(Test-Path "$fx\$f.dll") {$opts+="/reference:$fx\$f.dll"}
}
foreach($f in @('Media','Foundation','Graphics','Storage','Globalization','System')){ $opts+="/reference:$wm\Windows.$f.winmd" }
Copy-Item -LiteralPath 'src\app.config' -Destination "$dest\qa.exe.config" -Force
Copy-Item -LiteralPath 'src\app.config' -Destination "$dest\应时.exe.config" -Force
if($QA) {
   $files=@(Get-ChildItem -Path "src\*.cs" -Exclude "Program.cs","Window.cs","AppInfo.cs" | ForEach-Object FullName)
   & $roslyn @opts /target:exe "/out:$dest\qa.exe" @files qa\Check.cs
} else {
   $resources=@(Get-ChildItem -LiteralPath "src\ui" -File | ForEach-Object {"/resource:"+$_.FullName+","+$_.Name})
   if($UI){$opts+="/define:QA"}
   & $roslyn @opts /target:winexe "/out:$dest\应时.exe" /win32manifest:src\app.manifest /win32icon:src\app.ico /resource:src\app.ico,app.ico @resources src\*.cs
}
if($LASTEXITCODE -ne 0){throw "编译失败"}


