# Datos de jugadores · SQL 205

Rama de desarrollo: `desarrollo/datos-jugadores`. SQL 205 aplicado en producción el 11/12/2026, versión `20261211194201`. Interfaz publicada en main mediante la PR 2. La migración 206 limita el selector a años válidos sin modificar las fechas originales del archivo.

## Uso

Desde «Mi cuenta → Datos de jugadores» o «Gestión del club → Consultar y copiar datos de jugadores».
Solo Administrador y Gestión pueden consultar y extraer datos. Entrenador, Tienda y Familia no tienen acceso, incluso llamando directamente a la API.

1. Seleccionar temporada, equipo, rama, año de nacimiento, procedencia o estado. La búsqueda admite nombre/apellidos con o sin tildes.
2. Elegir columnas y pulsar «Consultar jugadores». No se cargan personas al entrar.
3. Copiar una columna desde su cabecera, copiar la tabla para pegarla en Excel o descargar CSV (UTF-8 con BOM, separador `;`). Todas las extracciones incluyen el filtro completo, no solo la página visible. Las celdas que Excel podría ejecutar como fórmulas se neutralizan.
4. Abrir la ficha pulsando el nombre. Se navega en la misma ventana para evitar relanzar la app instalada. «Volver al listado» recupera búsqueda, filtros, columnas, página y desplazamiento, también tras consultar la ficha de un hermano.

Los datos deportivos se agrupan igual que en Entrenadores, sin dividir A/B. Primera Nacional se mantiene separada de Sénior/Territorial. El estado «Baja registrada» usa las bajas ya guardadas por el club, sin inferir bajas por falta de pago.

## Identidad y procedencia

- Las inscripciones modernas toman el DNI del jugador de `playerId` y el del responsable de `guardianId`. El de otro responsable se exporta en sus propias columnas, cuando consta en el formulario. Nunca se intenta recuperar un documento a partir de su hash.
- En el formulario antiguo, el campo de documento permitía el del jugador o el del responsable. Se conserva en «Documento según archivo» y nunca rellena por defecto el documento propio del menor.
- Solo se deduplican registros con un vínculo explícito al mismo jugador y temporada. No se fusiona por nombre, fecha, correo o DNI compartido. Se prefiere la inscripción moderna más reciente frente al archivo vinculado.
- Una fila de archivo repetida en distintas hojas/temporadas no hereda un vínculo familiar por ese número de fila. Si la referencia es ambigua, no se ofrece abrir la ficha por esa referencia.
- La temporada moderna procede de la versión de privacidad de la inscripción, igual que el SQL 190. Una preinscripción recibida en diciembre puede pertenecer al año siguiente.
- El listado es de consulta. No añade socios, genera cuotas, envía correos ni modifica pedidos. Las pruebas son locales y sintéticas.

## Auditoría

`bm_pinto.player_data_exports_205` registra la solicitud de extracción: usuario, instante, acción, filtros no personales, columnas y cantidad. El texto de búsqueda solo se registra como `has_search`; no se almacenan nombres, DNI, correos ni copias del fichero. Es una solicitud de extracción, no una confirmación de que el navegador haya guardado el archivo o escrito en el portapapeles. La tabla es privada, con RLS y sin permisos directos para usuarios de la app.

## Verificación realizada

- `node dev/test-players-205.cjs`: matriz de roles, correo verificado, revocación, campaña, documentos, históricos ambiguos, vínculos y filas en conflicto, filtros, dorsales, paginación, proyección de columnas, exportaciones y auditoría.
- `node dev/test-players-ui-205.cjs`: consulta bajo petición, páginas, copias, CSV seguro, ficha, cambios durante una petición, recuperación de la búsqueda y borrado en memoria al cerrar sesión.
- Regresión: roles 204, navegación, ficha adulta, rutas privadas y UX/CSP de tienda y socios.
- Ensayo HTTP con UI conectada al PostgreSQL local: roles admitidos/rechazados, interfaz funcional, archivos internos bloqueados y CSP con scripts externos. Revisión visual en navegador y consola sin errores.
- Lectura de la consulta sobre el esquema real: compatible, sin modificar datos. Se obtienen las 190 fichas históricas vigentes; las filas que ya no están vigentes se excluyen. No se han fusionado personas por parecido.

## Ensayo local

Con las dependencias del proyecto disponibles:

```powershell
npm run dev:datos-jugadores
```

Abrir `http://127.0.0.1:8165/datos-jugadores`. Todos los datos son ficticios. El selector superior cambia entre Administrador, Gestión, Tienda, Entrenador y Familia. Los enlaces a otras páginas del club no están implementados en este servidor de ensayo.

## Publicación

1. Ejecutar `sql/205-datos-jugadores.sql` después de la migración 204, o aplicar su copia en `supabase/migrations/20261211194201_datos_jugadores_205.sql` mediante el flujo de migraciones. Son el mismo SQL; no aplicar como dos migraciones distintas.
2. Publicar los archivos de la rama. `_routes.json` añade los recursos estáticos de la sección. No se modifican las huellas CSP: los scripts nuevos son externos.
3. Comprobar con una cuenta real de Administrador/Gestión la consulta por equipo y una extracción. Comprobar que Tienda y Entrenador siguen sin entrar.

La migración es aditiva y repetible: crea una vista privada, dos RPC protegidas, funciones privadas y la auditoría. No cambia funciones de pedidos, cuotas, socios o permisos 204. Para revertir la interfaz, retirar su enlace y restaurar la versión anterior; los objetos 205 pueden permanecer privados hasta revisar su retirada con las dependencias.

Ajuste de publicación: `sql/206-datos-jugadores-anios-validos.sql` aplicado en producción, versión `20261211194629`. Se excluyen del desplegable los años anteriores a 1900 o futuros; las fichas y sus valores originales se conservan.

Ajuste de navegación: solo la configuración de búsqueda se conserva en `sessionStorage` de la pestaña y en su entrada de historial, ligada a la cuenta y con caducidad de ocho horas. No se guardan las filas de jugadores, DNI ni correos del resultado. Al volver se comprueban de nuevo los permisos y se consulta la página actualizada. Al cerrar sesión, cambiar de cuenta o perder permisos se elimina esa configuración. Este ajuste no requiere SQL.
