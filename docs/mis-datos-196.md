Mis datos de la cuenta y condición de socio · 9 de diciembre de 2026

Preparado en la rama desarrollo/mis-datos-196. Publicación en producción autorizada por el usuario el 9 de diciembre de 2026. SQL 196 instalado y permisos comprobados antes de publicar los archivos web.

La nueva opción Mi cuenta → Mis datos permite editar nombre y teléfono, añadir el DNI/NIE del titular cuando todavía falta y acceder a la recuperación de contraseña. El documento se valida con su letra; una vez vinculado queda protegido. El correo se muestra verificado y su cambio se gestiona con el club para conservar las relaciones de fichas y pedidos.

Mi club y Mis inscripciones muestran la condición de socio consultando el padrón vigente, incluidos los registros importados de los formularios anteriores. Esta condición se presenta separada de las solicitudes realizadas desde la app. Completar el documento no crea una solicitud ni un cargo, y no envía carnés.

Protección de datos:
- Las operaciones obtienen la identidad de la sesión verificada; no aceptan identificadores de otras cuentas.
- Nombre y teléfono solo actualizan los datos de contacto de la cuenta. No alteran pedidos, fichas, autorizaciones ni trámites enviados.
- Se conserva el resto de los metadatos de acceso. Los roles del club no se modifican.
- Para vincular un documento existente en el padrón se exige coincidencia con el nombre y el correo verificado del titular. Un documento asociado a otra cuenta requiere revisión del club.
- Se guarda la huella del documento y, para mostrarlo enmascarado, sus cuatro últimos caracteres. El documento completo no se incorpora al perfil de acceso.
- Las modificaciones quedan registradas en una tabla privada con RLS. El formulario detecta cambios concurrentes y descarta respuestas de una sesión anterior.

Validación completada:
- Pruebas SQL de identidad, permisos, DNI/NIE, padrón importado sin solicitudes nuevas, aislamiento entre cuentas, conservación de metadatos y migración repetible.
- Pruebas de interfaz de guardado, errores, documento protegido, cierre de sesión y cambio de cuenta durante una petición.
- Regresión del resumen Mi club, rutas privadas y contenido de tienda/carrito.
- Ensayo de navegador local con datos ficticios: iniciar sesión, añadir documento, guardar y comprobar Socio activo en Mis datos, Mi club y Mis inscripciones.
- Revisión visual a 390 px y en escritorio. Sin desbordamiento horizontal.

Orden de activación:
1. Ejecutar sql/196-mis-datos-y-socio.sql en el proyecto tienda-bm-pinto. Su copia para migraciones está en supabase/migrations/20261209102615_mis_datos_y_estado_socio_196.sql. Ejecutar una de las copias.
2. Revisar los permisos y comprobar las cuatro funciones públicas 196 con una sesión propia verificada.
3. Publicar los archivos de la rama sobre la versión actual de main, conservando cambios ajenos. El punto de partida revisado fue c3e7d925d7b49127f0b6652688171482a272990e.
4. Comprobar /mis-datos, el menú Mi cuenta y el estado de socio en producción. La cuenta personal debe completar su DNI desde el formulario; no se ha vinculado de oficio.

Reversión: restaurar los archivos web de la publicación anterior. SQL 196 es aditivo y no modifica las funciones anteriores. Puede quedar instalado sin usarse mientras se revisa. No eliminar la tabla de auditoría si ya hay usuarios que han guardado cambios.

Comprobación de producción tras instalar SQL 196: tabla de auditoría con RLS y sin acceso directo desde las cuentas; funciones personales disponibles solo para cuentas autenticadas; ayudantes privados sin permiso de ejecución. La lectura con la cuenta del usuario devuelve que todavía falta vincular su DNI, tanto en el perfil como en Mi club. Conservados los 76 registros de membresía y los 5 identificadores de cuenta existentes; cero escrituras en la nueva auditoría durante la comprobación.
