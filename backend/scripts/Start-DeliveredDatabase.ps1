$ErrorActionPreference = 'Stop'
$postgresBin = Join-Path $env:LOCALAPPDATA 'TWM-Shopping\pg18.7\pgsql\bin'
$cluster = Join-Path $env:LOCALAPPDATA 'TWM-Shopping\pgtest-20261204'
$pgCtl = Join-Path $postgresBin 'pg_ctl.exe'
if (-not (Test-Path $pgCtl) -or -not (Test-Path $cluster)) {
    throw 'No se encontró la instancia aislada instalada en este equipo.'
}

& $pgCtl status -D $cluster *> $null
if ($LASTEXITCODE -eq 0) {
    Write-Host 'La instancia PostgreSQL local ya está activa en 127.0.0.1:55438.'
    exit 0
}

$log = Join-Path $cluster 'postgres.log'
& $pgCtl start -D $cluster -o '-h 127.0.0.1 -p 55438' -l $log -w
if ($LASTEXITCODE -ne 0) {
    throw 'No se pudo iniciar la instancia PostgreSQL aislada.'
}
Write-Host 'Instancia PostgreSQL activa en 127.0.0.1:55438; la base concreta se elige en backend/TWM.API/.env.'
