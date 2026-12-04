[CmdletBinding()]
param([int]$Port=5156,[int]$WebPort=8081)
$ErrorActionPreference='Stop'
$apiPath=Join-Path (Split-Path $PSScriptRoot -Parent) '../backend/TWM.API'
$portableDotnet=Join-Path $env:LOCALAPPDATA 'TWM-Shopping\dotnet10\dotnet.exe'
if(Test-Path -LiteralPath $portableDotnet){$dotnet=$portableDotnet}else{$dotnet=(Get-Command dotnet -ErrorAction Stop).Source}
$sdks=& $dotnet --list-sdks 2>$null
if($LASTEXITCODE -ne 0 -or -not ($sdks | Where-Object { $_ -match '^\s*10\.' })){
  throw 'La API requiere .NET SDK 10. Instala .NET 10 o inicia la API con el SDK portátil del proyecto.'
}
$listener=Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue
if($listener){throw "El puerto $Port ya está ocupado. Detén la API que está usando ese puerto y vuelve a iniciar el backend móvil."}
$keys=@('ASPNETCORE_URLS','Cors__Origins__0','Cors__Origins__1','Cors__Origins__2','Cors__Origins__3','Cors__Origins__4')
$previous=@{}
foreach($key in $keys){$previous[$key]=[Environment]::GetEnvironmentVariable($key,'Process')}
try {
  # Solo el proceso de desarrollo: no cambia appsettings ni la configuración privada del equipo.
  $env:ASPNETCORE_URLS="http://0.0.0.0:$Port"
  $env:Cors__Origins__0='http://localhost:5173'
  $env:Cors__Origins__1='http://127.0.0.1:5173'
  $env:Cors__Origins__2='http://localhost:5174'
  $env:Cors__Origins__3='http://127.0.0.1:5174'
  $env:Cors__Origins__4="http://localhost:$WebPort"
  Push-Location -LiteralPath $apiPath
  try { & $dotnet run --no-launch-profile; if($LASTEXITCODE -ne 0){throw 'La API no pudo iniciarse. Revisa el puerto y la configuración PostgreSQL.'} }
  finally { Pop-Location }
} finally {foreach($key in $keys){[Environment]::SetEnvironmentVariable($key,$previous[$key],'Process')}}
