<#
Generate an FPE key file for BookMD.
Usage: .\scripts\gen_fpe_key.ps1 [-OutputPath <path>]
Default: priv\fpe\key.bin
#>

param(
    [string]$OutputPath = "priv\fpe\key.bin"
)

$dir = Split-Path $OutputPath -Parent
if ($dir -and -not (Test-Path $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
}

if (Test-Path $OutputPath) {
    Write-Host "Key already exists at $OutputPath (not overwriting)"
    exit 0
}

# Generate 32 cryptographically secure random bytes for AES-256
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
[System.IO.File]::WriteAllBytes((Resolve-Path -Path ".").Path + "\" + $OutputPath, $bytes)

Write-Host "FPE key written to $OutputPath"
