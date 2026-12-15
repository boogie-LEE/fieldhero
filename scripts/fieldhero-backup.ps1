# Operator-only, run on a trusted PC. Never execute in public CI with real records.
# Requires Python 3.12+, GnuPG, Docker, Supabase CLI, AWS CLI and verified encrypted external volume.
param(
 [Parameter(Mandatory=$true)][string]$EncryptedBackupDirectory,
 [Parameter(Mandatory=$true)][string]$RecipientFingerprint,
 [string]$IndependentCopyDirectory,
 [switch]$ManualCloudUpload,
 [switch]$ConfirmIndependentEncryptedCopy,
 [switch]$ConfirmEncryptedVolume,
 [switch]$ConfirmCoordinatedBackupWindow,
 [switch]$PreflightOnly
)
$ErrorActionPreference="Stop"
if(!$ConfirmEncryptedVolume -or !$ConfirmCoordinatedBackupWindow){throw "Confirm encrypted working volume and coordinated no-write window first."}
if($ManualCloudUpload){
 if($IndependentCopyDirectory -or $ConfirmIndependentEncryptedCopy){throw "Manual cloud mode cannot also claim a verified independent copy."}
}else{
 if(!$IndependentCopyDirectory -or !$ConfirmIndependentEncryptedCopy){throw "Confirm an independent encrypted copy destination or choose ManualCloudUpload."}
}
$root=(Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$dest=(Resolve-Path $EncryptedBackupDirectory).Path
$copyDest=$null
if(!$ManualCloudUpload){
$copyDest=(Resolve-Path $IndependentCopyDirectory).Path
$sep=[IO.Path]::DirectorySeparatorChar
$first=$dest.TrimEnd([char[]]@('\','/'));$second=$copyDest.TrimEnd([char[]]@('\','/'))
if($first.Equals($second,[StringComparison]::OrdinalIgnoreCase) -or $first.StartsWith($second+$sep,[StringComparison]::OrdinalIgnoreCase) -or $second.StartsWith($first+$sep,[StringComparison]::OrdinalIgnoreCase)){throw "Independent copy cannot be the same or a nested directory."}
if($copyDest.StartsWith($root,[StringComparison]::OrdinalIgnoreCase)){throw "Independent copy must be outside repository."}
}
if($dest.StartsWith($root,[System.StringComparison]::OrdinalIgnoreCase)){throw "Backup destination must be outside the repository."}
if($RecipientFingerprint -notmatch '^[a-fA-F0-9]{40,64}$'){throw "Supply only your verified public GPG fingerprint."}
foreach($cmd in @("supabase","aws","python","gpg","docker")){if(!(Get-Command $cmd -ErrorAction SilentlyContinue)){throw "Install $cmd first."}}
$ref="wohuhobdkzvbfmmkdbfl"
$linked=Join-Path $root "supabase/.temp/project-ref"
if(!(Test-Path $linked) -or (Get-Content $linked -Raw).Trim() -ne $ref){throw "Link the CLI to the FieldHero project first; verify the project reference."}
# Check the public key and matching local secret key without printing key metadata.
& gpg --batch --list-keys $RecipientFingerprint 2>$null | Out-Null
if($LASTEXITCODE -ne 0){throw "The verified GPG public key is not available."}
& gpg --batch --list-secret-keys $RecipientFingerprint 2>$null | Out-Null
if($LASTEXITCODE -ne 0){throw "Local recovery key is unavailable. Verify controlled recovery before exporting."}
if($PreflightOnly){
 Write-Host "Local prerequisites passed. No database dump, file export, archive or recovery attestation created."
 Write-Host "Manually verify encrypted volumes, physical independence, secure key recovery and the no-write window. Preflight is not a backup."
 return
}
function Invoke-Checked([string]$Program,[string[]]$Arguments){
 & $Program @Arguments
 if($LASTEXITCODE -ne 0){throw "$Program failed. Do not treat this run as a backup."}
}
$stamp=[DateTime]::UtcNow.ToString("yyyyMMddTHHmmssZ")
$staging=Join-Path $dest ("staging-"+[guid]::NewGuid().ToString("N"))
$archive=Join-Path $dest "fieldhero-$stamp.tar.gpg"
New-Item -ItemType Directory $staging | Out-Null
Push-Location $root
try{
 Invoke-Checked "supabase" @("db","dump","--linked","-f",(Join-Path $staging "roles.sql"),"--role-only")
 Invoke-Checked "supabase" @("db","dump","--linked","-f",(Join-Path $staging "schema.sql"))
 Invoke-Checked "supabase" @("db","dump","--linked","-f",(Join-Path $staging "data.sql"),"--use-copy","--data-only","-x","storage.buckets_vectors","-x","storage.vector_indexes")
 foreach($name in @("roles.sql","schema.sql","data.sql")){if(!(Test-Path -LiteralPath (Join-Path $staging $name) -PathType Leaf) -or (Get-Item -LiteralPath (Join-Path $staging $name)).Length -le 0){throw "Missing or empty database dump: $name"}}
 $endpoint="https://$ref.supabase.co/storage/v1/s3"
 $s3=@("--profile","fieldhero-backup","--region","eu-west-3","--endpoint-url",$endpoint)
 $buckets=& aws @s3 s3api list-buckets --query "Buckets[].Name" --output json
 if($LASTEXITCODE -ne 0){throw "Cannot list buckets; do not treat backup as complete."}
 $names=@(ConvertFrom-Json ($buckets -join [Environment]::NewLine))
 if($names.Count -ne 1 -or $names[0] -ne "job-photos"){throw "Storage inventory changed; review backup scope before continuing."}
 $files=Join-Path $staging "storage/job-photos";New-Item -ItemType Directory -Force $files | Out-Null
 $before=& aws @s3 s3api list-objects-v2 --bucket job-photos --output json
 if($LASTEXITCODE -ne 0){throw "Cannot inventory objects."}
 Invoke-Checked "aws" ($s3+@("s3","sync","s3://job-photos",$files,"--only-show-errors"))
 $after=& aws @s3 s3api list-objects-v2 --bucket job-photos --output json
 if($LASTEXITCODE -ne 0 -or ($before -join "") -ne ($after -join "")){throw "Object inventory changed; retry during a consistent backup window."}
 $objectInfo=ConvertFrom-Json ($before -join [Environment]::NewLine)
 $objects=@($objectInfo.Contents | Where-Object {$_ -ne $null})
 $local=@(Get-ChildItem -LiteralPath $files -Recurse -File)
 if($objects.Count -ne $local.Count){throw "File count mismatch."}
 # Require exact key/size correspondence, not merely matching aggregate bytes.
 $seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
 foreach($obj in $objects){
  $key=[string]$obj.Key
  $parts=$key.Split('/')
  if([string]::IsNullOrWhiteSpace($key) -or $key -match '[\\:\x00-\x1f]' -or $parts.Count -eq 0 -or @($parts | Where-Object {$_ -eq '' -or $_ -eq '.' -or $_ -eq '..' -or $_.EndsWith('.') -or $_.EndsWith(' ')}).Count -gt 0 -or !$seen.Add($key)){throw "Storage contains an unsafe or colliding key; use a reviewed object-by-object recovery method."}
  $localPath=Join-Path $files ($key.Replace('/',[IO.Path]::DirectorySeparatorChar))
  if(!(Test-Path -LiteralPath $localPath -PathType Leaf) -or (Get-Item -LiteralPath $localPath).Length -ne [long]$obj.Size){throw "Individual object missing or byte length mismatch."}
 }
 $expectedBytes=($objects | Measure-Object -Property Size -Sum).Sum
 $actualBytes=($local | Measure-Object -Property Length -Sum).Sum
 if([long]$expectedBytes -ne [long]$actualBytes){throw "File size mismatch."}
 $before | Set-Content -Encoding utf8 (Join-Path $staging "storage-inventory.json")
 "Project: $ref; UTC: $stamp; database dumps and file bytes; settings and provider secrets separate." | Set-Content (Join-Path $staging "backup-info.txt")
 Invoke-Checked "python" @((Join-Path $PSScriptRoot "backup-archive.py"),"pack",$staging,$archive,$RecipientFingerprint)
 $verified=Join-Path $staging "verified-archive"
 Invoke-Checked "python" @((Join-Path $PSScriptRoot "backup-archive.py"),"verify",$archive,$verified)
 $checksum=(Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
 Write-Host "Encrypted archive verified. SHA256: $checksum"
 if($ManualCloudUpload){
  Write-Host "Local encrypted archive: $archive"
  Write-Host "CLOUD COPY PENDING. Upload ONLY the .tar.gpg file to the restricted Google Drive folder using your browser."
  Write-Host "Download the cloud copy into a different directory on the encrypted volume and run Get-FileHash -Algorithm SHA256 against it."
  Write-Host "Compare both hashes. Do not record independent backup evidence until the cloud copy is verified. A separate isolated database restore is still required."
 }else{
 $copyPath=Join-Path $copyDest ([IO.Path]::GetFileName($archive))
 # Never overwrite an existing recovery point; copy only the encrypted archive.
 [IO.File]::Copy($archive,$copyPath,$false)
 if((Get-FileHash -LiteralPath $copyPath -Algorithm SHA256).Hash -ne $checksum){throw "Independent copy hash mismatch. Quarantine failed copy; do not record backup evidence."}
 Write-Host "Two encrypted copies have matching SHA256. A separate isolated database restore is still required."
 }
}finally{
 Pop-Location
 if(Test-Path $staging){Remove-Item -LiteralPath $staging -Recurse -Force}
}
