# Historial de actualizaciones de la base de datos

El respaldo del 24 de diciembre de 2026 contiene 36 versiones aplicadas, desde la actualización 185 hasta la 232. La numeración interna tiene saltos. El historial de Supabase identifica cada versión por su fecha de 14 dígitos y su nombre. Las instalaciones anteriores a la 185 requieren la estructura previa del club.

El 25 de diciembre se aplicaron las versiones 233, 234 y 235. Sus nombres y huellas SQL se cotejaron directamente con el historial de Supabase y con las versiones probadas en local. Figuran en `confirmedAfterSnapshot` por separado hasta el próximo respaldo. Su incorporación deja 39 versiones comprobadas. La 235 mantiene la consulta del panel de socios y actualiza la huella que comprueba la 194.

El 26 de diciembre de 2026 se aplicó la versión 236. El historial de Supabase y la copia del repositorio coinciden en nombre, versión y contenido. Son 40 versiones verificadas. La consulta del descuento de inscripción requiere sesión. El formulario público conserva la renovación 192, que llama internamente a la comprobación anterior. La limpieza de rechazos de cuotas queda reservada al disparador de la base de datos.

## Antes de preparar una publicación

1. Ejecuta `npm run test:migrations` desde la raíz. Funciona sin conexión, con Node.js y sin credenciales. Comprueba los nombres, fechas y contenido de las versiones registradas. También compara las copias numeradas disponibles en `sql/`.
2. Revisa los archivos pendientes de verificar. Comprueba el registro vigente del proyecto antes de tomar una decisión sobre su publicación.
3. Conserva los archivos ya aplicados. Para una modificación posterior crea una nueva versión con una fecha y un número propios. Las copias numeradas sirven para los ensayos y la consulta. Cada cambio se instala una sola vez.

## Cómo se obtuvo la referencia

Se comparó cada archivo con la sentencia registrada en el respaldo local. Las 14 fechas distintas se ajustaron al registro y se incorporaron las copias 210, 213, 223, 224, 225, 226, 227, 228 y 230. Los archivos que ya coincidían mantuvieron sus fechas.

El fichero `dev/migraciones-verificadas.json` guarda la fecha de la captura y una huella SHA-256 por archivo de `supabase/migrations/`. Para comparar se unifican los finales de línea, se omite la marca inicial de UTF-8 y se retiran los saltos de línea finales. En las versiones 185 y 186 la sentencia registrada contenía además una primera línea de comentario con la ruta original. Se verificó ese texto antes de excluirlo de la referencia. Las copias numeradas 185 a 187 conservan un comentario inicial con su ruta actual. El control solo acepta esa cabecera si apunta exactamente al archivo correspondiente.

## Actualizar el historial verificado

Después de una publicación, contrasta de nuevo el nombre, versión y SQL de las nuevas entradas con un respaldo del proyecto y comprueba los objetos resultantes en una restauración local. Incorpora las nuevas referencias solo si coinciden. Evita recalcular el historial desde los archivos locales sin esa comparación independiente.

Si falta una versión o cambia el SQL de una ya registrada, revisa el origen de la diferencia antes de aplicar cambios. Las instrucciones de instalación antiguas de `release/` documentan el desarrollo original. Las versiones 185 a 232 que figuran en el registro ya se ejecutaron en el club.
