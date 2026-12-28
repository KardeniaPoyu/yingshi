param([string]$Python="python",[string]$Portable="",[string]$Compiler="")
$ErrorActionPreference="Stop"
Set-Location -LiteralPath $PSScriptRoot
if($Portable){
  if(!$Compiler){throw "从已有安装目录构建时，请用 -Compiler 指定 Roslyn 4.14 的 net472\csc.exe。"}
  & .\make.ps1 -Portable $Portable -Compiler $Compiler -Release
} else {
  & .\packages.ps1
  & .\models.ps1
  & $Python .\encode.py
  if($LASTEXITCODE){throw '词典转换失败'}
  & .\make.ps1 -Release
}
"已生成 build\应时.exe"

