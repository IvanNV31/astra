# Primer wireframe de Astra

Entrega inicial sobre los issues existentes #2 y #3 y avances de las pantallas correspondientes. No sustituye el inventario completo ni cierra automáticamente los issues que tienen más variantes pendientes.

## Pantallas disponibles

| Destino | Comportamiento incluido |
|---|---|
| Inicio | Seguir viendo, resumen de colección, puntuadas, orden, búsqueda y filtros |
| Mis listas | Por ver, Favoritas, Puntuadas y listas propias/de ejemplo compartidas |
| Detalle de lista | Buscar, filtrar y abrir títulos; lista vacía y creación de una nueva lista |
| Por ver / Favoritas / Viendo | Colecciones derivadas de los datos locales |
| Descubrir | Búsqueda de todo el catálogo de ejemplo, pestañas y filtros por tipo |
| Ficha | Sinopsis, metadatos, favoritos, Por ver, guardar y puntuación |
| Puntuar | Medias estrellas; promedio de temporadas de serie/anime; quitar nota |
| Guardar en listas | Añadir/quitar el título en una o varias listas |
| Calendario | Cambiar mes, seleccionar día y abrir una ficha desde la agenda |
| Perfil | Nombre, usuario, colección, favoritas, actividad y acceso a configuración |
| Configuración | Nombre, usuario, claro/oscuro, reducción de movimiento y reinicio de demo |
| Acceso | Formularios de inicio/registro de ejemplo, sin transmisión ni almacenamiento de credenciales |

El botón **Vistas** abre el índice de los destinos implementados. El historial del navegador conserva la navegación entre destinos. Los diálogos usan el comportamiento nativo del navegador para foco, Escape y fondo inerte.

## Diseño y datos

Paleta neutra con variables CSS para dos temas. Tipografía del sistema, bloques de póster 2:3 y una biblioteca de controles compartidos. Riel y panel de resumen en escritorio; navegación inferior en móvil.

Las fechas, catálogo, actividad, recomendaciones y participantes compartidos son ejemplos. Notas, favoritos, listas y preferencias se guardan en `localStorage`, con recuperación de datos inválidos y un estado temporal si el navegador bloquea el guardado.

## Pendiente

Auth, catálogo, notas/listas persistidas, permisos de listas compartidas, recomendaciones, calendario real y PWA se completan dentro de las dos semanas, según `specs/ui-plan.md`. Las versiones de ejemplo de este corte no cierran esos criterios.

Cine, ritmos, feed, administración, importaciones, Mundial y configuración avanzada quedan fuera. El recorte de alcance se refleja en los issues existentes.
