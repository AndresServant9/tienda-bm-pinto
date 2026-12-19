# Partidos de Federación — desarrollo 185

Rama: `desarrollo/partidos-federacion-185`. Vista local: http://127.0.0.1:8146/entrenadores (admin@example.test, entorno ficticio). No publicado ni aplicado SQL en producción.

## Comportamiento

- Pestaña Partidos en la ventana del equipo y en la ficha familiar.
- Toda la categoría ve A/B; Benjamines tiene Rojo/Azul. Asistencia y plantillas permanecen agrupadas.
- En la ficha se incluyen los equipos habituales confirmados desde su fecha de incorporación, con los permisos familiares existentes.
- Próximo partido por fecha, resto del calendario, horas por confirmar y enlace a detalles/resultados oficiales. El feed no proporciona marcadores: no se inventan resultados.
- Consulta automática al abrir el equipo. Caché de 15 minutos, sin cron ni almacenamiento de partidos en Supabase. Si falla la fuente se informa y se mantiene el enlace oficial.
- Descargar agenda .ics; en HTTPS también suscripción a Google Calendar mediante nuestro feed corregido. Google decide su propia frecuencia de actualización.

## Fuente oficial comprobada

Desde https://www.fmbalonmano.com/resultados-clasificaciones se llega al calendario iSquad. En la vista Calendario, al seleccionar un equipo, el enlace Google Calendar publica una suscripción a:
`https://balonmano.isquad.es/json/equipo_google_calendar.php?id_equipo=225816`

Se leen exclusivamente esos calendarios públicos de 16 equipos conocidos del club. No se utiliza API privada, credenciales, contactos o plantillas federativas. Todos los 16 respondieron con partidos de 2026/2027 en la comprobación del 04/12/2026.

Limitaciones observadas:

1. LOCATION está vacío: se muestra «Sede: consultar en Federación». No se deduce el pabellón del equipo ni se inventa una ubicación.
2. Actualización 220 del 19/12/2026. iSquad ha corregido su exportación y ya usa UTC en DTSTART con Z. El partido de Territorial del 13/12 llega como 103000Z y se muestra a las 11:30 de Madrid. La agenda descargada conserva 103000Z. Los horarios locales sin Z y las fechas sin hora se mantienen.
3. 000000Z significa hora desconocida en los ejemplos oficiales. La pantalla indica hora por confirmar y se exporta como día completo identificado como provisional.
4. Los UID del proveedor cambian en cada petición; nuestra exportación genera UID estables a partir de equipo y título de partido (grupo, jornada, rivales). Un cambio de nombre del partido podría originar un evento nuevo.
5. La entrada federativa 226580 no tiene competición. Prebenjamines queda pendiente de vincular; no se ha supuesto su correspondencia.
6. Catálogo limitado a 2026/2027. Se debe revisar la vinculación al cambiar de temporada/fase.

## Publicación futura

Aplicar una sola vez `supabase/migrations/20261204221444_partidos_federacion_185.sql` (copia numerada SQL 185), y publicar frontend + `functions/api/partidos.js`, `functions/package.json`, `lib/federation-calendar.mjs` y `_routes.json` mediante Git/Pages o Wrangler. La carga manual por arrastrar archivos en el dashboard de Cloudflare no compila Functions.

`/api/partidos?equipo=ID` devuelve JSON deportivo; `&formato=ics` devuelve agenda. Lista de equipos cerrada, sin URL arbitraria, sin redirecciones upstream, límite de 1 MB/500 eventos y tiempo máximo de 10 segundos. Caché con clave normalizada para evitar saltos por parámetros extra. No requiere secretos ni modifica el esquema de tienda.

Validación: tests SQL de permisos/A-B/habituales/temporada, UI con respuesta tardía/XSS/enlaces y tarjeta real, parser de iCal con aplazados/horas/estados, exportación con UID estables y cambio horario, y endpoint con caché/métodos/errores. Datos reales de partidos leídos en local; jugadores y cuentas de la previsualización son ficticios.


## Corrección de fases (05/12/2026)

Se verificó en el selector público que el antiguo enlace de Cadete masculino (1038715) era Fase Previa / Grupo Único. Primera Fase / Grupo A es 1038716; Segunda Fase usa 1038718 (Rendimiento) y 1038719 (Copa). Ya no se utiliza el grupo inicial como destino de todos los partidos.

El catálogo `lib/federation-phases.mjs` recoge las fases públicas verificadas de primera cadete e infantil, masculino/femenino, y primera juvenil femenina. Se cruza el nombre de grupo de cada partido con su competición. Solo se muestra una fase/grupo como publicado para el equipo si tiene un encuentro en el feed. El próximo partido se elige por fecha entre todas las fases y el histórico queda agrupado. Los botones del club dicen «Equipo A/B» para distinguirlos del grupo federativo.

Cuando un grupo nuevo o ambiguo no se puede relacionar con certeza, no se hereda la fase anterior: se conserva la denominación de origen y se usa un enlace general al club. El feed no incluye identificadores de grupo/fase, así que los cambios en el catálogo federativo requieren revisión; no se promete identificar automáticamente nombres de grupo desconocidos. Las fases sin partidos del equipo muestran pendiente de publicación y no implican clasificación concedida.

Se preservan encuentros con el mismo título/jornada/rivales en fechas diferentes. Sus UID incluyen fecha/hora cuando el título es ambiguo; si se reprograma uno de esos duplicados puede generarse un nuevo UID de agenda. Pruebas específicas: test-phases-185.cjs y test-matches-ui-185.cjs.


## Simplificación visual (05/12/2026)

Por petición del club se retira el histórico de partidos de la pantalla: el feed no aporta marcadores. Se mantiene la tarjeta de próximo partido, los próximos encuentros y el enlace a Federación para consultar resultados. La información de fases sigue disponible. Este ajuste es de presentación; no afecta al historial de asistencia.


## Sedes, convocatoria y confirmación del entrenador (186)

Implementado en la misma rama de desarrollo. Requiere aplicar SQL 186 después de 185 antes de publicar `partidos-gestion.js`, las páginas y los estilos actualizados. La migración canónica generada por CLI es `supabase/migrations/20261204230932_sedes_convocatorias_186.sql`; `sql/186-sedes-convocatorias.sql` es su copia numerada, no otra migración independiente. No se ha aplicado en producción.

La suscripción oficial de equipo deja LOCATION vacío. Se comprobó también el PDF público `https://balonmano.isquad.es/imprimir_calendario_v3.php?id=1038716`: incluye emparejamientos, jornadas y marcadores, pero no pabellones ni direcciones. La ficha web sí ofrece sede, pero no se ha localizado una extracción automática estable que vincule lugar y partido con garantía. Por eso se implementa confirmación manual por partido, sin inferir su sede a partir del club o del equipo local.

Catálogo privado compartido y ampliable por entrenadores, con nombre, municipio y dirección obligatorios. Se inicia con tres recintos contrastados: Sandra Aguilar, Patricia Chamorro y El Juncal. No se presenta como un catálogo completo de Madrid. Fuentes: CRTM (equipamientos de Pinto), Localiza Salud / Ministerio de Sanidad (recurso 2746) y portal municipal Alcalá es Deporte.

El entrenador puede corregir fecha/hora del partido, elegir sede, añadir pabellón, indicar convocatoria y punto de encuentro, marcar previsto/aplazado/cancelado, confirmar y retirar confirmación. Se distingue hora de partido de hora de convocatoria. Los datos vacíos siguen apareciendo por confirmar; una revisión parcial no se presenta como confirmación de los campos que faltan. La dirección del catálogo genera el enlace de Maps. Los partidos cancelados/aplazados conservan su ficha y muestran un aviso. No se modifica la ficha federativa ni se envían notificaciones.

La clave de partido usa equipo + identidad derivada del encuentro, no los UID aleatorios del iCal. Al editar manualmente o reprogramarse con la misma identidad, se conserva la fila. Si cambia fecha/hora/estado oficial respecto a la instantánea confirmada, se dejan sin efecto sede/convocatoria/ajustes anteriores en la vista familiar y se pide revisión. Si cambia también la identidad o Federación conserva dos registros, no se puede prometer una unión automática: aparecerán separados y el entrenador podrá cancelar el que no corresponda. Nunca se copian confirmaciones a otro encuentro por parecido de nombres.

Las familias leen los datos únicamente a través de sus equipos autorizados en la ficha. Solo entrenador/admin guarda o amplía catálogo. Tablas privadas con RLS y sin acceso directo; control de versión para evitar sobrescrituras y auditoría de cada cambio. La convocatoria debe ser anterior/igual a la hora de partido cuando se conoce. Los archivos/suscripciones de agenda siguen conteniendo solo Federación: se indica en la pantalla, sin exponer convocatorias familiares mediante una URL pública.

Pruebas: `dev/test-match-plans-186.cjs` y `dev/test-match-plans-ui-186.cjs`; comprobación real en navegador localhost de selección de pabellón, convocatoria, guardado y retirada de confirmación. El ejemplo se dejó de nuevo por confirmar. No se han alterado sesiones de asistencia ni datos de producción.


### Ajuste final de convocatoria y búsqueda

Desde la versión 220, «Gestionar y confirmar partido» permite guardar el margen en minutos por entrenador, equipo federativo y temporada. Sin preferencia se proponen 60 minutos. El margen solo afecta a la sugerencia. Se conservan las horas manuales y confirmadas, salvo que se elija «Usar mi antelación» y se confirme el partido. Si la hora publicada coincide con la que corrigió el entrenador para ese día, la confirmación sigue vigente.

La convocatoria se introduce solo como hora y siempre se guarda el mismo día del partido. Al abrir el editor sin una convocatoria guardada se propone una hora antes si el horario lo permite; permanece por confirmar para las familias hasta la confirmación del entrenador. La sugerencia sigue el horario si este cambia, salvo que el entrenador ya la haya ajustado manualmente. El buscador filtra por nombre/municipio el catálogo guardado, ignora tildes y avisa cuando no hay coincidencias. No busca automáticamente en internet. Inicialmente contiene los tres recintos mencionados arriba; Leganés requiere añadir su pabellón al catálogo.
