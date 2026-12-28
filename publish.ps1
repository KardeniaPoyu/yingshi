param([string]$Destination)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
if(!$Destination){$Destination=Join-Path $PSScriptRoot 'dist\应时'}
$target=[IO.Path]::GetFullPath($Destination)
if(Test-Path -LiteralPath "$target\应时.exe") { throw "目标已包含应时，请选择新的空目录。" }
& "$PSScriptRoot\make.ps1" -Release
$hashes=@{'bge.onnx'='15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc';'minilm.onnx'='55614f3c7da74184742eaa0006b978744437aa91de9ba4913db42f94d7844a8f'}
foreach($m in $hashes.Keys){ if((Get-FileHash -LiteralPath "build\models\$m").Hash -ne $hashes[$m]){throw "模型校验失败 $m"} }
New-Item -ItemType Directory -Force -Path $target,"$target\models","$target\licenses" | Out-Null
foreach($name in @("应时.exe","应时.exe.config","Microsoft.ML.OnnxRuntime.dll","Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll","onnxruntime.dll","onnxruntime_providers_shared.dll","System.Buffers.dll","System.Memory.dll","System.Numerics.Vectors.dll","System.Runtime.CompilerServices.Unsafe.dll","WebView2Loader.dll")){
  Copy-Item -LiteralPath "build\$name" -Destination $target
}
foreach($name in @('bge.onnx','minilm.onnx','unigram.dat','vocab.txt')){
    $src="build\models\$name"
    $dst=Join-Path "$target\models" $name
    Copy-Item -LiteralPath $src -Destination $dst
    if((Get-FileHash -LiteralPath $src).Hash -ne (Get-FileHash -LiteralPath $dst).Hash){throw "复制校验失败 $name"}
}
Copy-Item -LiteralPath quickstart.txt -Destination "$target\使用说明.txt"
Copy-Item -LiteralPath models-notices.txt -Destination "$target\licenses"
Copy-Item -LiteralPath LICENSE -Destination $target
Copy-Item -Path 'licenses/*.txt' -Destination "$target\licenses"
foreach($dir in Get-ChildItem -LiteralPath pkg -Directory){
 if($dir.Name -match '^microsoft\.net\.compilers\.'){continue}
 foreach($lic in Get-ChildItem -LiteralPath $dir.FullName -File | Where-Object {$_.Name -match '^(LICENSE(\.txt)?|((Third[-]?Party[-]?)?Notices?)\.txt)$'}){
  $name=$dir.Name+'_'+$lic.Name
  if(!$lic.Extension){$name+='.txt'}
  Copy-Item -LiteralPath $lic.FullName -Destination "$target\licenses\$name"
 }
}
$files=Get-ChildItem -LiteralPath $target -Recurse -File
$manifest=foreach($f in $files){$name=[IO.Path]::GetRelativePath($target,$f.FullName);((Get-FileHash -LiteralPath $f.FullName).Hash.ToLower()+'  '+$name)}
$manifest | Set-Content -LiteralPath "$target\licenses\SHA256.txt" -Encoding utf8
"Published to $target, $($files.Count) files, $([math]::Round(($files|Measure-Object Length -Sum).Sum/1MB,1)) MiB"


