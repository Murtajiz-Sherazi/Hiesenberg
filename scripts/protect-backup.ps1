param([ValidateSet('protect','unprotect')][string]$Mode,[string]$Destination)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
if ($Mode -eq 'protect') {
  $inputBytes=New-Object IO.MemoryStream
  [Console]::OpenStandardInput().CopyTo($inputBytes)
  $protectedBytes=[Security.Cryptography.ProtectedData]::Protect($inputBytes.ToArray(),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
  [IO.File]::WriteAllBytes($Destination,$protectedBytes)
} else {
  $plainBytes=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($Destination),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
  [Console]::OpenStandardOutput().Write($plainBytes,0,$plainBytes.Length)
}
