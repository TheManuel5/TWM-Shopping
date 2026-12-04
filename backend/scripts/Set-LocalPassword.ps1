param(
    [Parameter(Mandatory = $true)]
    [string] $Rut
)

$ErrorActionPreference = 'Stop'
$apiProject = Join-Path $PSScriptRoot '..\TWM.API\TWM.API.csproj'
$portableDotnet = Join-Path $env:LOCALAPPDATA 'TWM-Shopping\dotnet10\dotnet.exe'
$password = Read-Host 'Nueva contraseña (8 a 72 bytes)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
    $env:SHOPPING_SETUP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    if (Test-Path $portableDotnet) {
        & $portableDotnet run --project $apiProject -- --set-password $Rut
    } else {
        dotnet run --project $apiProject -- --set-password $Rut
    }
    if ($LASTEXITCODE -ne 0) {
        throw "No se pudo cambiar la contraseña (código $LASTEXITCODE)."
    }
} finally {
    Remove-Item Env:\SHOPPING_SETUP_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $password.Dispose()
}
