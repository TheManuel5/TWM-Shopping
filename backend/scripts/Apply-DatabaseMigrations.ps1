$ErrorActionPreference = 'Stop'
$apiProject = Join-Path $PSScriptRoot '..\TWM.API\TWM.API.csproj'
$portableDotnet = Join-Path $env:LOCALAPPDATA 'TWM-Shopping\dotnet10\dotnet.exe'
if (Test-Path $portableDotnet) {
    & $portableDotnet run --project $apiProject -- --migrate
} else {
    dotnet run --project $apiProject -- --migrate
}
if ($LASTEXITCODE -ne 0) {
    throw "No se pudieron aplicar las migraciones (código $LASTEXITCODE)."
}
