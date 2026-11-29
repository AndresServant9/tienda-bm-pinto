# Integración 167 — activación autorizada

La rama de pruebas y la web pública se mantienen separadas. Los pagos antiguos
siguen en Excel. No hay envíos de correo ni cargos en este paquete.

## Contenido concreto

- `web/`: archivos reales para publicar, sin simulación, guardas ni middleware de pruebas.
- `sql/167-gestiones-del-club.sql`: avisos leídos, revisión de datos, historial,
  contexto de renovación y comprobación de titularidad del carné.
- `supabase/functions/descargar-carne-socio/`: generación del PDF desde la
  plantilla privada de la temporada. No vuelve a enviar el carné por correo.
- `supabase/config.toml`: configuración de la función.
- `manifest.json`: revisión de origen y SHA-256 de los archivos.

## Orden de activación

1. Obtener una copia actual de la base operativa y guardar el commit de main.
2. Aplicar SQL 167 después del 164. No cambia cuotas ni valida solicitudes.
3. Desplegar `descargar-carne-socio`. Reutiliza SUPABASE_URL y
   SUPABASE_SERVICE_ROLE_KEY del servidor. La clave privada nunca va al navegador.
4. Mantener la comprobación de JWT y titularidad dentro de la RPC. El control
   antiguo del gateway se configura según config.toml para aceptar los nuevos
   tokens: no sustituir la llamada autenticada a la RPC por una con service_role.
5. Comprobar que la plantilla privada `plantilla-carne-socio-AAAA-oficial.pdf`
   existe para cada temporada que se permitirá descargar.
6. Publicar el contenido de `web/` o integrar sus cambios en main excluyendo
   `functions/_middleware.js`, `vista-previa.html`, `vista-previa.js` y dev-guard.
7. Comprobar una sesión autorizada y una ajena. El club realizará las pruebas de uso.

La temporada activa se conserva. Esta integración no abre 2027/2028 por sí sola.
La apertura de la siguiente temporada necesita su revisión conjunta de importes,
textos, plantillas y configuración. Los números de socio no se asignan aquí.

## Reversión

Restaurar la revisión de main anterior a la publicación y aplicar
`release/rollback-167.sql` si se desea desactivar las funciones nuevas. Se conservan
las tablas privadas y sus registros; no se elimina el historial ni las lecturas.
La función de descarga puede dejarse sin acceso retirando su ruta o revocando la
RPC; no hay que alterar las funciones de envío de carnés ya operativas.

Documentación de autenticación:
https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys

## Evidencia ya obtenida

SQL reejecutable y aislamiento entre cuentas comprobados en PostgreSQL local;
integración con la copia restaurada del esquema real comprobada sin modificar
pedidos ni socios. Calendario, resumen familiar y renovación comprobados en la
demostración. SQL 167 y descargar-carne-socio activados en Supabase tras autorización del club.
Se conservaron 7 pedidos, 74 registros de socios y 3 solicitudes; la temporada
activa sigue siendo 2026/2027. Se guardó respaldo privado previo en D:.
La vista previa se conserva en la rama desarrollo/mi-club-y-calendario; sus
archivos de simulación y middleware se excluyen de la publicación de main.
