# Build production candidate locally using owner's existing private key.
# JDK 17, Android SDK 36, Gradle 8.13 required. No credential is printed or committed.
$ErrorActionPreference="Stop"
$root=(Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$dir=Join-Path $env:USERPROFILE "FieldHero-private-signing"
$key=Join-Path $dir "fieldhero-upload.jks"
if(!(Test-Path $key)){throw "Run create-play-upload-key.ps1 locally first."}
foreach($c in @("gradle","keytool","jarsigner","curl.exe")){if(!(Get-Command $c -ErrorAction SilentlyContinue)){throw "Missing $c"}}
$hostName="fieldhero-play.vercel.app"
$marker=Invoke-RestMethod -Uri "https://$hostName/.well-known/fieldhero-play.json" -TimeoutSec 15
if($marker.consumptionOnly -ne $true -or $marker.package -ne "za.co.fieldhero.app"){throw "Play host not verified."}
foreach($route in @("pricing","subscriptions","payments","download")){
 $status=& curl.exe -sS --max-time 15 -o NUL -w "%{http_code}" "https://$hostName/$route"
 if($LASTEXITCODE -ne 0 -or $status -notin @("307","308")){throw "Blocked route check failed: $route"}
}
function Read-Secret([string]$Prompt){
 $secure=Read-Host $Prompt -AsSecureString
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
 try{return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
}
$target=Join-Path $dir ("release-"+[DateTime]::UtcNow.ToString("yyyyMMddTHHmmssZ"))
try{
 $env:FH_PLAY_BUILD="1";$env:FH_PLAY_HOST=$hostName
 $env:FH_ANDROID_KEYSTORE=$key;$env:FH_ANDROID_KEY_ALIAS="fieldhero-upload"
 $env:FH_ANDROID_STORE_PASSWORD=Read-Secret "Local keystore password"
 $env:FH_ANDROID_KEY_PASSWORD=Read-Secret "Local key password"
 if(!$env:FH_ANDROID_STORE_PASSWORD -or !$env:FH_ANDROID_KEY_PASSWORD){throw "Both passwords required."}
 & keytool -list -keystore $key -alias fieldhero-upload -storepass:env FH_ANDROID_STORE_PASSWORD
 if($LASTEXITCODE -ne 0){throw "Upload keystore validation failed."}
 & gradle -p (Join-Path $root "android") :app:bundleRelease :app:lintRelease --no-daemon
 if($LASTEXITCODE -ne 0){throw "Release build failed."}
 $aab=Join-Path $root "android/app/build/outputs/bundle/release/app-release.aab"
 if(!(Test-Path $aab)){throw "Bundle missing."}
 $verification=& jarsigner -verify $aab
 if($LASTEXITCODE -ne 0 -or ($verification -join " ") -notmatch "jar verified"){throw "Bundle signature not verified. Use English JDK output."}
 New-Item -ItemType Directory $target | Out-Null
 Copy-Item $aab (Join-Path $target "fieldhero-1.0.2-play.aab")
 & keytool -exportcert -rfc -keystore $key -alias fieldhero-upload -storepass:env FH_ANDROID_STORE_PASSWORD -file (Join-Path $target "upload-certificate.pem")
 if($LASTEXITCODE -ne 0){throw "Public certificate export failed."}
 Get-FileHash -Algorithm SHA256 (Join-Path $target "fieldhero-1.0.2-play.aab") | Format-List
 Write-Host "Local signed candidate saved to $target. Not published. Do not share the JKS or its passwords."
}finally{
 foreach($name in @("FH_PLAY_BUILD","FH_PLAY_HOST","FH_ANDROID_KEYSTORE","FH_ANDROID_KEY_ALIAS","FH_ANDROID_STORE_PASSWORD","FH_ANDROID_KEY_PASSWORD")){Remove-Item "Env:$name" -ErrorAction SilentlyContinue}
}
