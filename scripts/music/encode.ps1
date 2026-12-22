# wav -> mp3 with the encoder that comes with Windows: powershell -File scripts/music/encode.ps1 in.wav out.mp3
param([string]$In, [string]$Out)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType = WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]
$m = [System.WindowsRuntimeSystemExtensions].GetMethods()
$op = ($m | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$pr = ($m | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1' })[0]
function Wait-Op($o, $t) { $k = $op.MakeGenericMethod($t).Invoke($null, @($o)); $k.Wait(); $k.Result }
$src = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync([IO.Path]::GetFullPath($In))) ([Windows.Storage.StorageFile])
$outPath = [IO.Path]::GetFullPath($Out)
if (-not (Test-Path $outPath)) { [IO.File]::WriteAllBytes($outPath, (New-Object byte[] 0)) }
$dst = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($outPath)) ([Windows.Storage.StorageFile])
$p = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp3([Windows.Media.MediaProperties.AudioEncodingQuality]::Medium)
$p.Audio.Bitrate = 128000
$job = Wait-Op ((New-Object Windows.Media.Transcoding.MediaTranscoder).PrepareFileTranscodeAsync($src, $dst, $p)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
if (-not $job.CanTranscode) { throw "cannot encode: $($job.FailureReason)" }
$pr.MakeGenericMethod([double]).Invoke($null, @($job.TranscodeAsync())).Wait()
"{0:N2} MB" -f ((Get-Item $outPath).Length / 1MB)
