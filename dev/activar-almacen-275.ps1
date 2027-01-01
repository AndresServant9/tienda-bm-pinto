$ErrorActionPreference='Stop'
$container='supabase_storage_Pinto-Pruebas'
$worker=Join-Path $PSScriptRoot 'almacen-pagos-275.cjs'
Get-Content -Raw -Encoding utf8 -LiteralPath $worker | docker exec -i $container node -
if($LASTEXITCODE){throw 'Revisa el almacenamiento de los pagos de prueba'}
docker cp $worker "${container}:/app/almacen-pagos-275.cjs"
if($LASTEXITCODE){throw 'No se pudo instalar el proceso local'}
docker exec -d -e LISTEN_PAYMENTS=1 $container node /app/almacen-pagos-275.cjs
if($LASTEXITCODE){throw 'No se pudo activar el traslado local'}
