# Ensayo local de pagos familiares

Ejecutar desde el repositorio con Node 20 o posterior y Docker Desktop en modo Linux.

```powershell
node dev/ensayo-pagos/run.cjs "D:\ruta\a\respaldo-verificado"
```

La ruta corresponde a una copia privada y fiable generada por el club antes de las cinco migraciones, con el esquema 270 y una cuenta de administración. El directorio debe conservar su manifiesto, el resultado de verificación, el SQL de restauración y todos los ficheros. La copia contiene datos personales. No se debe incorporar al repositorio.

El programa usa las imágenes locales de PostgreSQL, PostgREST y Storage indicadas en `run.cjs`. No descarga imágenes ni consulta un proyecto de Supabase. No publica puertos. Los servicios comparten una red aislada con solo la interfaz de bucle local. La base con datos de la copia escucha únicamente en un socket Unix. Los ensayos HTTP usan un segundo servidor con el esquema vacío, cuentas inventadas, claves temporales, un PDF de prueba y un almacén local de secretos de ensayo. No se arrancan cron ni servicios de correo. El programa detiene los contenedores temporales al finalizar.

## Cobertura

- Reversión de las migraciones dentro de una transacción. Segunda aplicación, comparación de los saldos y de todas las filas previas. En las actividades se verifica por separado el valor de la nueva columna.
- Copia y restauración en otra base, comprobación de metadatos, tamaño y SHA-256 de los ficheros en memoria, permisos y consultas de los dos perfiles.
- Pruebas SQL sobre un clon que se descarta al terminar. Cubren caja, pagos y acuerdos, correcciones, devoluciones, notificaciones, familiares, pedidos, filtros, duplicados y contactos.
- Solicitudes HTTP simultáneas con el mismo justificante. Prueba de la función de archivos con PostgREST y Storage, interrupción de la descarga de verificación, conservación en PostgreSQL, reintento adelantando el plazo de la cola y comprobación de que solo queda un objeto. El código de la función se ejecuta en Node dentro de Docker, con rutas locales en lugar de la pasarela alojada.
- Denegación a terceros. Se comprueba el reenvío del titular en tienda, la descarga privada del pago agrupado, la copia del fichero mediante el trabajador, la restauración de la base y la correspondencia del contenido, tipo y huella. Se comprueba que la temporada activa queda protegida y se simula el bloqueo de un documento de archivo sin retirar ficheros.

## Orden de publicación cuando se autorice

1. Confirmar que el esquema del destino coincide con la base del ensayo y que se mantiene la copia verificada previa. Revisar cualquier cambio posterior. La comprobación de migraciones del repositorio debe seguir indicando cinco versiones nuevas hasta que se apliquen realmente.
2. Actualizar los programas privados de copia y archivo con el paquete preparado fuera del repositorio. Validar sus controles y conservar la versión anterior. Desplegar la función `archivos-privados` con la ampliación de la lista de rutas. Conserva el soporte para cuotas, socios y fotos y los permisos existentes.
3. Aplicar por orden de versión los archivos nuevos de `supabase/migrations` mediante el procedimiento habitual del club. Los números funcionales son 271 (pagos), 272 (pedidos y autorizaciones), 275 (archivos), 276 (resumen) y 278 (tareas). Mantener la web anterior hasta completar los cinco pasos. Los scripts de `dev` contienen datos de ensayo y no son migraciones.
4. Comprobar las versiones aplicadas, accesos, saldos, lecturas privadas, cola de traslado y panel de salud. Verificar el funcionamiento de la tarea de archivos con su configuración alojada. Publicar la web solo una vez completadas las comprobaciones. Registrar las versiones comprobadas y repetir la copia y la restauración.

## Recuperación

Antes de confirmar la transacción, revertirla si hay errores. Si el despliegue registra cada versión por separado, detenerse en la primera incidencia, consultar las versiones aplicadas y mantener la interfaz anterior mientras se corrige el paso fallido. El ensayo transaccional no equivale a revertir versiones ya confirmadas.

Si se han recibido pagos nuevos, conservar el registro, el historial y los documentos. Suspender temporalmente las nuevas operaciones afectadas y conciliar lo recibido antes de cualquier restauración. Mantener el trabajador compatible con las cuatro rutas. Un fallo de traslado conserva el archivo temporal y la cola. Verificar su huella antes de reintentar. No eliminar justificantes para deshacer un despliegue.
