param([switch]$WindowTests,[string]$Portable="",[string]$Compiler="")
$ErrorActionPreference="Stop"
Set-Location -LiteralPath $PSScriptRoot
$common=@{Portable=$Portable;Compiler=$Compiler}
& .\make.ps1 -QA @common
foreach($dataset in @("cases","unseen1","evaluation")){
 & .\build\qa.exe "qa\$dataset.txt"
 if($LASTEXITCODE){throw "$dataset 验证失败"}
}
& .\build\qa.exe --input qa\chat.png qa\meeting.docx
if($LASTEXITCODE){throw 'OCR 或存储验证失败'}
if($WindowTests){
 & .\make.ps1 -UI @common
 try {
  $steps=@(
   'init clean calendar clean examples trial alt create custom close-modal mixed detail feedback allInput doc-import watch drop-chat.png afterdrop drop-drop-money.txt afterdrop2',
   'init restart corrections repair clean import batch batch2 regression edit-verify large clean'
  )
  foreach($step in $steps) {
   Set-Content -LiteralPath 'qa\qa.log' -Value '' -Encoding utf8
   Set-Content -LiteralPath 'qa\startup.log' -Value '' -Encoding utf8
   $p=Start-Process -FilePath (Resolve-Path 'build\应时.exe').Path -ArgumentList $step -PassThru -WindowStyle Hidden
   if(!$p.WaitForExit(150000)){throw "界面测试超时，请检查 qa\startup.log"}
   $log=Get-Content 'qa\qa.log' -Raw
   Write-Output $log
   $required=@($step.Split(' ')|Where-Object {$_ -notmatch '^drop-'})
   if($p.ExitCode -ne 0 -or $log -match '"ok":false' -or [regex]::Matches($log,'"ok":true').Count -ne $required.Count){ throw "界面检查未全部通过"}
  }
 }finally{ & .\make.ps1 -Release @common }
}
'检查通过'

