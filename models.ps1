$ErrorActionPreference = 'Stop'
$ProgressPreference='SilentlyContinue'
Set-Location -LiteralPath $PSScriptRoot
New-Item -ItemType Directory -Path 'models' -Force | Out-Null
function Get-ModelFiles([string]$repo,[string]$commit,[string]$short,[string[]]$files) {
  $manifest=Invoke-RestMethod -Uri "https://huggingface.co/api/models/$repo/revision/${commit}?blobs=true"
  Foreach($f in $files){
    $fileName = $f.Split('/')[-1]; $dst="models/$short-$fileName";$meta=$manifest.siblings | Where-Object { $_.rfilename -eq $f }
    if(!(Test-Path $dst) -or (Get-Item $dst).Length -ne $meta.size){
      curl.exe --fail --silent --show-error --location --retry 3 --max-time 350 "https://huggingface.co/$repo/resolve/$commit/$f" -o "$dst.partial"
      if($LASTEXITCODE){throw "Error $f"}
      if((Get-Item "$dst.partial").Length -ne $meta.size) {throw "Unexpected size $f"}
      if($meta.lfs.sha256 -and (Get-FileHash -LiteralPath "$dst.partial").Hash -ne $meta.lfs.sha256){throw "Integrity error $f"}
      Move-Item -Force -LiteralPath "$dst.partial" -Destination $dst 
    }
    Write-Output "$dst $($meta.size) $($meta.lfs.sha256)"
  }
}
Get-ModelFiles "Xenova/bge-small-zh-v1.5" "75c43b069aac4d136ba6bc1122f995fedcfd2781" "bge" @("config.json","vocab.txt","tokenizer.json","onnx/model_quantized.onnx")
Get-ModelFiles "onnx-community/multilingual-MiniLMv2-L6-mnli-xnli-ONNX" "ca5daf3d11b6c4b3143b1f4602a2edfb64c3ad7e" "nli" @("config.json","tokenizer.json","onnx/model_quantized.onnx")
