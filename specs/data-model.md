# Modelo de datos · borrador

El esquema físico, índices y políticas se implementan en migraciones del issue #6. Este documento define relaciones iniciales, sin afirmar que las tablas ya existan.

| Entidad | Datos / relaciones principales |
|---|---|
| profiles | ID de Auth como propietario, @usuario único, nombre y avatar |
| titles | Proveedor, ID externo único dentro del proveedor, tipo/formato y metadatos normalizados |
| title_seasons | Título, identificador de temporada y referencia del proveedor verificada |
| catalog_cache | Clave de consulta/idioma/proveedor, respuesta pública y expiración |
| ratings | Usuario, título y temporada aplicable; una nota válida por clave natural |
| collection_states | Usuario/título, Por ver o seguimiento Viendo; sin duplicados |
| favorites | Par usuario/título único |
| lists | Propietario, nombre, descripción y metadatos de portada sencilla |
| list_items | Par lista/título único y orden básico |
| list_members | Lista/usuario, rol y estado de invitación; propietario y miembros autorizados |
| recommendation_cache | Usuario, firma del historial, candidatos/explicaciones verificadas y expiración |

Las notas de película y de temporada tienen restricciones distintas; la migración debe evitar duplicados también en las claves sin temporada. Los promedios se derivan de notas existentes, sin guardar cero como ausencia de nota.

El calendario se deriva de `collection_states` y metadatos de emisiones del catálogo con caché. No necesita tablas de planes, salas, chats, feed ni suscripciones push.

## Acceso

Datos personales: solo propietario. Listas: propietario o miembro con permiso, con controles de escritura por rol. La consulta de comparación solo expone notas de los participantes y títulos de esa lista. El catálogo público no debe permitir escritura arbitraria de un cliente. Las operaciones de invitación y límite de miembros deben ser atómicas.

Las políticas y sus pruebas se concretan en #6/#20; el contrato de temporadas de anime se verifica en #17.
