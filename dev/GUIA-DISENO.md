# Diseño común de Balonmano Pinto

La cabecera, el acceso a la cuenta y la navegación se construyen en club-shell.js. Las reglas compartidas de presentación están en club-design.css. Carga esta hoja después de los estilos de cada sección. Conserva los controles propios de asistencia, pagos y permisos.

## Colores y jerarquía

| Uso | Color |
| --- | --- |
| Fondo de cabecera y texto principal | #1C1C1E |
| Botones principales y sección activa | #9E062D con texto blanco |
| Acento sobre fondo oscuro | #FF7385 |
| Fondo de página | #F7F6F3 |
| Superficies | #FFFFFF |
| Texto auxiliar | #585358 |
| Separadores | #E2DEDA |

Usa la tipografía del sistema. Los títulos de página van en la cabecera. Los títulos de sección van dentro de la tarjeta y los importes conservan la jerarquía del resumen de pago. Mantén el estado escrito además del color.

## Dimensiones

El ancho útil máximo de la cabecera y el contenido es de 1172 px. El margen lateral varía de 12 a 24 px según la ventana. Las secciones no deben volver a definir la anchura del contenedor principal. Limita solo los elementos internos que lo necesiten, por ejemplo, el formulario de acceso.

## Navegación

- Emplea un único header.club-header dentro de main y conserva el h1 y el escudo o avatar.
- Mantén el menú de cuenta dentro de la cabecera, con las opciones que correspondan a los permisos.
- Si la página tiene acceso propio, agrupa la presentación, el aviso y el botón en .club-access. Reutiliza el diálogo de cuenta. Conserva visibles los errores de acceso.
- Para listas vacías, indica si aún no existen registros o si se deben cambiar los filtros.
- Conserva las etiquetas de los formularios y los controles táctiles de al menos 44 px.
- La página sin conexión incluye sus propios estilos para poder abrirse sin red.

## Vista local en Windows

Abre la carpeta del proyecto con las dependencias instaladas y ejecuta en PowerShell:

```powershell
$env:BM_PINTO_DEVELOPMENT_PORT='8262'
$env:BM_PINTO_DEVELOPMENT_DATA='diseno-262'
node dev/server.cjs
```

La web se abre en http://127.0.0.1:8262/. Utiliza únicamente datos de ejemplo. El servidor local no reproduce todos los servicios de producción. Para revisar la pantalla sin sesión usa una ventana privada.
