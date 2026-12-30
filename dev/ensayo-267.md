# Límites de inicio de pedido

Ensayo local en PostgreSQL 17 de Docker, base desechable ensayo_pinto_267b del contenedor supabase_db_Pinto-Pruebas. Estructura del respaldo del 29 de diciembre de 2026 sin registros personales, reglas de campaña locales y usuarios ficticios. Se instalaron 266 y 267 en transacciones independientes. No se conectó la aplicación pública.

Para repetir en esta base, ejecutar desde la raíz con Docker activo y Node 20 o posterior. Dejar 60 segundos entre ejecuciones para evitar que se acumulen intentos.

- `node dev/test-load-267.cjs` usa 50 clientes pgbench y 4 hilos. Alterna 25 invitados y 25 cuentas en una misma red. Luego concentra 50 intentos en una cuenta y comprueba el acceso de otra familia.
- `node dev/test-checkout-docker-267.mjs` ejecuta la función de Pages en Node, sustituyendo el transporte HTTP a PostgREST por psql en Docker. Comprueba firma, origen, cookie y Retry-After.
- `node dev/test-identidad-266.cjs` prueba el flujo de identidad con datos ficticios en memoria.

Resultado inicial de 50 familias con el límite anterior, 12 admitidas y 38 rechazadas. Con 267, 50 admitidas y 50 referencias distintas. Límite móvil de 5 en 60 segundos por cuenta o cookie de sesión y 150 por dirección de salida. Borrar cookies permite crear otra sesión de invitado, por lo que también se aplica el límite por dirección. Solo se contabilizan referencias emitidas. Los reintentos de justificante conservan la referencia. Los resúmenes de sesión y red caducados se depuran con la siguiente emisión.

## Antes de publicar

1. Validar en un despliegue aislado de Cloudflare Pages que se ejecuta /api/iniciar-pedido. El alojamiento estático por sí solo no ejecuta la función. Configurar SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY del entorno correspondiente. Crear CHECKOUT_SECRET_267 aleatorio de al menos 32 bytes, idéntico en Vault y el secreto de Pages. No reutilizar claves de Docker ni incluir secretos en el repositorio.
2. Probar también el envío de codigo-alta con un buzón de pruebas. Requiere ORDER_SMTP_USER y ORDER_SMTP_PASSWORD en el entorno de la función. Verificar los permisos de Vault, las migraciones posteriores al respaldo, las rutas de PostgREST y el manejo de errores antes de cualquier cambio en producción.
3. Coordinar el cambio de la web y de las funciones. La migración 267 conserva el inicio anterior. Antes de cambiar el cliente, verificar que POST /api/iniciar-pedido con Origin de la tienda, X-Pinto-Checkout 1 y X-Pinto-Probe 1 responde 204. Solo cuando la tienda sirva la nueva versión, aplicar 268 para retirar el inicio anterior. La 266 modifica permisos y firmas. Las pestañas antiguas pueden requerir recarga. Verificar el origen real y la versión de la web instalada. No enviar compras, pagos o correos reales durante el ensayo.
