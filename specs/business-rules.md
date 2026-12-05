# Reglas de negocio · borrador de implementación

## Identidad y acceso

La cuenta de Supabase Auth identifica al propietario de sus datos. Cada cuenta tiene un perfil con @usuario único, normalizado a minúsculas, de 3–20 caracteres alfanuméricos o guion bajo. El avatar puede sustituirse por iniciales. No hay amigos, seguidores ni perfiles públicos.

## Puntuaciones

Notas válidas: 1, 1,5, 2, 2,5, 3, 3,5, 4, 4,5 y 5. Quitar una nota elimina la valoración; no crea una valoración de cero. Las películas se puntúan por título y las series/anime seriado por temporada disponible.

El promedio personal de una serie usa únicamente temporadas puntuadas. Se calcula con precisión completa y se muestra con un decimal. No se inventan temporadas ni se convierte una temporada sin nota en cero. TMDB aporta las temporadas y sus IDs. En AniList una entrada `MOVIE` usa nota por título; las demás publicaciones se representan como una unidad con su ID real y sin número de temporada. Las continuaciones permanecen como entradas separadas. `season`/`seasonYear` son la estación/año del estreno, no numeración. Decisión y pruebas de AST-017: `docs/qa/ast-018-calificaciones.md`.

Puntuadas se deriva de las notas existentes. Favoritas es una marca personal independiente. Por ver y Viendo pertenecen al usuario; puntuar incorpora el título a Puntuadas y lo retira de Por ver. El seguimiento para calendario se administra explícitamente y no requiere puntuar.

## Listas y permisos

Una lista tiene un propietario y puede contener títulos de ambos proveedores, sin duplicados por identidad normalizada. Quitar un título de una lista no borra su nota personal ni el catálogo.

- **Propietario:** editar/eliminar lista, gestionar participantes y administrar contenido.
- **Editor:** leer y añadir/quitar títulos; no cambiar propietario ni gestionar permisos.
- **Lector:** consultar contenidos. Puede registrar/modificar su propia nota personal, igual que los demás participantes.
- **Usuario externo:** sin acceso al contenido, membresía ni calificaciones compartidas de la lista.

Las listas compartidas contienen de 2 a 5 participantes activos, contando al propietario. Una lista recién creada con solo su propietario es personal. La invitación usa @usuario y puede responderse desde Mis listas. No se duplican invitaciones/miembros ni se supera el máximo por solicitudes simultáneas.

## Comparación

Para cada título se leen solo las notas de participantes autorizados. El promedio compartido excluye a quien no haya puntuado. La divergencia es `máxima nota − mínima nota`, presentada con un decimal. Con una nota se indica que aún falta comparación; con ninguna, no se muestra un cero como promedio.

Para series/anime se obtiene primero el promedio personal de temporadas de cada participante y luego el promedio entre participantes, de modo que cada persona aporte una sola opinión al título. Las calificaciones de títulos que no pertenecen a la lista no se exponen por esta consulta.

## Recomendaciones y calendario

Las recomendaciones usan notas de la sesión autenticada y candidatos verificables del catálogo. La explicación del LLM no puede inventar un título o una puntuación. Si falla el proveedor o faltan notas, se informa y no se presenta una selección simulada como respuesta real.

El calendario consulta fechas de estrenos/episodios de títulos seguidos por la cuenta. Mantiene fecha de emisión y zona horaria al mostrarlas. Fecha desconocida se representa como no disponible, sin inventar un evento. No programa push, cron, planes de cine ni ritmos de visionado.

Este borrador se valida junto con migraciones/RLS y pruebas en #6, #17, #20, #28 y #29.
