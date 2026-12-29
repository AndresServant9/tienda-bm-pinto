# Cómo revisar la tienda

## Archivos

- `index.html` contiene la estructura, los estilos propios de la página y las referencias a recursos. Mantén el orden de carga de los scripts.
- `club-tienda.js` contiene el catálogo, la ficha, el carrito, los pedidos y la exportación. Cuando cambie, actualiza su versión en la URL de `index.html`.
- `club-store.js` añade la integración de la tienda con la cuenta del club. `club-shell.js` gestiona la navegación común.
- `club-visual.css` define las tarjetas y los precios. Comprueba también el ancho de las tarjetas en tabletas.
- `_headers` limita la ejecución de scripts al propio sitio. Los cambios en archivos JS externos ya no necesitan recalcular huellas.

## Comprobaciones antes de fusionar

En una copia limpia de la rama y desde la raíz del proyecto, ejecuta los siguientes comandos.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run test:ux
npm run test:tienda
npm run test:migrations
```

El flujo de GitHub ejecuta estas comprobaciones en cada solicitud de cambios. Usa PostgreSQL en memoria y respuestas simuladas. El control de migraciones coteja archivos con el registro del repositorio. No consulta Supabase en directo.

## Revisión visual local

Usa el entorno de pruebas del club con datos ficticios. Comprueba que coinciden los precios del catálogo y la ficha, que la etiqueta de socio cabe en una línea y que «Hazte socio» se conserva en portada y carrito. Verifica las tallas de un pack y una camiseta de portero. Añade una prenda, vuelve de Socios, recarga y elimínala.

Antes de fusionar, revisa el destino de la solicitud y que incluya las últimas correcciones de la tienda. Reserva el paso a producción para una publicación autorizada.
