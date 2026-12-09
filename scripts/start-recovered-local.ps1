$ErrorActionPreference = 'Stop'
$workspaceDirectory = Split-Path -Parent $PSScriptRoot
$runtimeUrl = 'http://127.0.0.1:3350/login'
function Test-RecoveredApp {
  try { return (Invoke-WebRequest -Uri $runtimeUrl -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { return $false }
}
if (-not (Test-RecoveredApp)) {
  $nodeExecutable = (Get-Command node.exe).Source
  Start-Process -FilePath $nodeExecutable -ArgumentList 'scripts/run-recovered-local.cjs' -WorkingDirectory $workspaceDirectory -WindowStyle Hidden -RedirectStandardOutput (Join-Path $workspaceDirectory 'artifacts/recovered-local.stdout.log') -RedirectStandardError (Join-Path $workspaceDirectory 'artifacts/recovered-local.stderr.log') | Out-Null
  for ($attempt = 0; $attempt -lt 50; $attempt++) {
    if (Test-RecoveredApp) { break }
    Start-Sleep -Milliseconds 200
  }
}
if (-not (Test-RecoveredApp)) { throw 'The local app did not start. Preserve the recovery folder and inspect the local runtime logs.' }
Start-Process 'http://127.0.0.1:3350'
