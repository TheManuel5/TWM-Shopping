$ErrorActionPreference = 'Stop'
$apiProject = Join-Path $PSScriptRoot '..\TWM.API\TWM.API.csproj'
$portableDotnet = Join-Path $env:LOCALAPPDATA 'TWM-Shopping\dotnet10\dotnet.exe'
if (Test-Path $portableDotnet) {
    & $portableDotnet run --project $apiProject --no-launch-profile
} else {
    dotnet run --project $apiProject --no-launch-profile
}
if ($LASTEXITCODE -ne 0) {
    throw "La API terminó con el código $LASTEXITCODE."
}
