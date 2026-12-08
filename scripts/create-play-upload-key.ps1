$ErrorActionPreference = "Stop"
$dir = Join-Path $env:USERPROFILE "FieldHero-private-signing"
New-Item -ItemType Directory -Force $dir | Out-Null
$key = Join-Path $dir "fieldhero-upload.jks"
if (Test-Path $key) { throw "Existing upload key preserved." }
if (-not (Get-Command keytool -ErrorAction SilentlyContinue)) { throw "Install JDK 17 and ensure keytool is on PATH." }
& keytool -genkeypair -v -keystore $key -alias fieldhero-upload -keyalg RSA -keysize 2048 -validity 10000 -storetype JKS
if ($LASTEXITCODE -ne 0) { throw "Key creation failed" }
& keytool -exportcert -rfc -keystore $key -alias fieldhero-upload -file (Join-Path $dir "fieldhero-upload-certificate.pem")
if ($LASTEXITCODE -ne 0) { throw "Certificate export failed" }
Write-Host "Private key created outside repository: $key. Back up securely. Only the public certificate may be shared."
