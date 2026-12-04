$ErrorActionPreference = 'Stop'
$pgCtl = Join-Path $env:LOCALAPPDATA 'TWM-Shopping\pg18.7\pgsql\bin\pg_ctl.exe'
$cluster = Join-Path $env:LOCALAPPDATA 'TWM-Shopping\pgtest-20261204'
if (-not (Test-Path $pgCtl) -or -not (Test-Path $cluster)) {
    throw 'No se encontró la instancia aislada instalada en este equipo.'
}

& $pgCtl stop -D $cluster -m fast -w
if ($LASTEXITCODE -ne 0) {
    throw 'No se pudo detener la instancia PostgreSQL aislada.'
}
