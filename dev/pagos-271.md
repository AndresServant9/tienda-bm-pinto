# Pagos familiares en Docker

Rama de desarrollo. Usar solo datos ficticios. El SQL está en dev y exige una cuenta de ejemplo. No forma parte de las migraciones de producción.

## Entorno

En el Docker de Pinto-Pruebas, aplicar pagos-271.sql y después pagos-demo-271.sql con psql y ON_ERROR_STOP. El primero conserva dos funciones base de la versión local. Revisar esas versiones antes de trasladar cualquier cambio a otra base. El segundo solo crea la familia de ensayo con sus cargos si la inscripción de ejemplo todavía no existe. Ejecutar test-pagos-271.sql con los tres saldos iniciales intactos. Las pruebas revierten las operaciones, aunque la secuencia de referencias avanza.

La web local sirve las páginas desde D:/Pinto-Pruebas/app en 127.0.0.1:3000. Su versión de archivo-temporada.js utiliza la función local bm_archivo_estados_local. El servidor sustituye el IBAN y la conexión a Supabase. Si no aparece la banda de pruebas, detener el ensayo.

## Recorrido

1. Abrir /mis-inscripciones con familia@example.test y comprobar el saldo inicial de 280 €. Seleccionar 160 €, 20 € y 20 € o repartir 200 € por vencimiento para cubrir 160 € y 40 €.
2. Continuar, revisar concepto e importe y adjuntar un PDF ficticio de D:/Pinto-Pruebas. Comprobar que el historial guarda una transferencia y los saldos en revisión no se ofrecen otra vez.
3. En una ventana privada, entrar en /panel#pagos como admin@example.test. Descargar el documento y abrir Revisar y validar. Se puede corregir el reparto con motivo o rechazarlo. El importe recibido y la suma deben coincidir. Las partidas con cero se liberan.
4. Actualizar la pantalla familiar. Un pago confirmado de 200 € deja 80 € pendientes. Si se rechaza el primer justificante, vuelven a quedar 280 €. Para efectivo, usar Registrar efectivo en Gestión y consultar el correo de la cuenta.
5. En Actividades, crear o editar una actividad y comprobar la opción de pagos parciales. Se aplica sobre el saldo total restante de la actividad. Para varias fechas se muestra el primer vencimiento sin cubrir.

## Antes de publicar

- Sustituir la copia de prueba del justificante en bytea por almacenamiento privado integrado con el archivo por temporadas y su copia de seguridad.
- Revisar la migración contra el esquema actualizado. Ensayar descuentos posteriores, bajas, reembolsos, cambios de plan con pagos parciales, pagos a demanda y permisos de familiares con cuentas independientes.
- Las cuotas se mantienen por inscripción, con sus titulares originales. Las actividades respetan las cuentas vinculadas. Los nuevos justificantes agrupados se descargan desde el historial o desde Gestión.
- Los planes con movimientos agrupados quedan protegidos de cambios que invaliden el reparto. Para cambiar un pago confirmado hará falta definir la reversión contable. Las correcciones del ensayo se realizan antes de confirmar.
