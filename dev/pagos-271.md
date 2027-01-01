# Pagos familiares en Docker

Rama de desarrollo. Usar solo datos ficticios. El SQL está en dev y exige una cuenta de ejemplo. No forma parte de las migraciones de producción.

## Entorno

En el Docker de Pinto-Pruebas, aplicar pagos-271.sql y después pagos-demo-271.sql con psql y ON_ERROR_STOP. El primero conserva dos funciones base de la versión local. Revisar esas versiones antes de trasladar cualquier cambio a otra base. El segundo solo crea la familia de ensayo con sus cargos si la inscripción de ejemplo todavía no existe. Para el resumen familiar, aplicar resumen-familia-276.sql y después familia-demo-276.sql en Docker. Este último separa la prueba antigua de archivo y enlaza la cuota con Lucas y el torneo con Vera. Ejecutar test-pagos-271.sql y test-pagos-275.sql con ON_ERROR_STOP. Ambas pruebas aíslan el pago previo de la familia dentro de su transacción. Las pruebas revierten las operaciones, aunque la secuencia de referencias avanza.

La web local sirve las páginas desde D:/Pinto-Pruebas/app en 127.0.0.1:3000. Su versión de archivo-temporada.js utiliza la función local bm_archivo_estados_local. El servidor sustituye el IBAN y la conexión a Supabase. Si no aparece la banda de pruebas, detener el ensayo.

## Recorrido

1. Abrir /mis-inscripciones con familia@example.test y comprobar el saldo inicial de 280 €. Seleccionar 160 €, 20 € y 20 € o repartir 200 € por vencimiento para cubrir 160 € y 40 €.
2. Continuar, revisar concepto e importe y adjuntar un PDF ficticio de D:/Pinto-Pruebas. Comprobar que el historial guarda una transferencia y los saldos en revisión no se ofrecen otra vez.
3. En una ventana privada, entrar en /panel#pagos como admin@example.test. Descargar el documento y cotejarlo con el banco. Si todo coincide, pulsar Confirmar ingreso directamente. Para hacer cambios, abrir Corregir reparto o rechazar y escribir un comentario para la familia. El importe recibido y la suma deben coincidir. Las partidas con cero se liberan.
4. Actualizar la pantalla familiar. Un pago confirmado de 200 € deja 80 € pendientes. Si se rechaza el primer justificante, vuelven a quedar 280 €. Para efectivo, usar Registrar efectivo en Gestión y consultar el correo de la cuenta.
5. En Actividades, crear o editar una actividad y comprobar la opción de pagos parciales. Se aplica sobre el saldo total restante de la actividad. Para varias fechas se muestra el primer vencimiento sin cubrir.

## Justificantes y archivo local

Ejecutar dev/activar-almacen-275.ps1 tras arrancar Storage en Pinto-Pruebas. Repetir si se reinicia el contenedor. El proceso recoge subidas pendientes al arrancar y después recibe avisos de PostgreSQL. Conserva los bytes temporales hasta verificar la descarga privada por SHA-256. Si falla el traslado, reintenta al minuto.

En archivo/local.py de Pinto-Pruebas, después de configurar a.ROOT, registrar el tipo con `a.TYPES['Pagos agrupados']=('bm-pinto-privados','pago/')`. En archivo.fuentes se usa la última temporada de las partidas originales. Para ensayar el listado, simular el cierre y la entrada en archivo.documentos dentro de una transacción y revertirla. No eliminar objetos ni cambiar el programa de copias oficial.

## Corregir un ingreso confirmado

En Gestión, abrir el pago y escribir los importes que deben quedar aplicados a las partidas originales. Indicar el motivo. Una devolución reduce lo aplicado. Revertir reabre la deuda completa. Ninguna acción ordena transferencias. Se conservan el reparto inicial, las revisiones, su autor y la fecha. Si otra persona ya ha cambiado el registro, actualizar antes de continuar. Los pagos archivados quedan bloqueados.

El titular conserva su inscripción. También pueden pagar las cuotas pendientes las cuentas confirmadas en la familia de todos los menores incluidos en la cuota. Un contacto sin cuenta autorizada o una invitación pendiente no dan acceso. El saldo es común y se comprueba de nuevo al enviar el justificante. Cada justificante es privado para su remitente y gestión.

## Ensayo de publicación

Las cinco migraciones preparadas están en `supabase/migrations`. El procedimiento de [ensayo y recuperación](ensayo-pagos/README.md) utiliza Docker aislado y la cola de archivos privados 244/245. Los scripts de esta demo y el proceso local de Storage no se despliegan.
