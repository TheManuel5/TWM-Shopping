param(
    [Parameter(Mandatory = $true)]
    [string] $Rut
)

$ErrorActionPreference = 'Stop'
$apiProject = Join-Path $PSScriptRoot '..\TWM.API\TWM.API.csproj'
$portableDotnet = Join-Path $env:LOCALAPPDATA 'TWM-Shopping\dotnet10\dotnet.exe'
if (Test-Path $portableDotnet) {
    & $portableDotnet run --project $apiProject -- --admin-rut $Rut
} else {
    dotnet run --project $apiProject -- --admin-rut $Rut
}
if ($LASTEXITCODE -ne 0) {
    throw "No se pudo asignar el permiso Admin (código $LASTEXITCODE)."
}
