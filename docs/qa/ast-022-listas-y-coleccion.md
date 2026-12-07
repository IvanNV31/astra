# Listas y seguimiento

AST-009, AST-010, AST-011, AST-021 y AST-022 cubren Viendo, Por ver, Favoritas, Mis listas y los formularios de listas.

- Viendo aparece en la navegación de colección. Al seguir o dejar de seguir desde una ficha se actualizan Viendo y Calendario. Puntuar retira Por ver y conserva el seguimiento. El calendario muestra los estrenos registrados en las fichas de títulos seguidos y permite abrirlas. Los estrenos de episodios y temporadas pendientes corresponden a AST-044.
- Por ver y Favoritas tienen conteos, filtros y búsqueda. Los marcadores de las tarjetas se actualizan con la ficha y se puede quitar un título directamente. El guardado repetido respeta una fila por usuario y título.
- Mis listas muestra accesos fijos a las secciones del sistema, listas propias y compartidas con membresía activa. Las invitaciones pendientes siguen en AST-028. Se consultan las versiones vigentes al entrar y al usar Actualizar listas. Las lecturas usan la sesión verificada y RLS. Una URL de lista ajena muestra el estado de acceso no disponible.
- El propietario puede crear o editar nombre y descripción. El formulario de edición carga los datos guardados y valida 1 a 50 caracteres para el nombre y hasta 160 para la descripción. El conteo viene de los elementos visibles y la portada usa hasta tres pósters de la lista, con icono cuando faltan. Editores y lectores ven la lista según sus permisos y la edición de metadatos queda en manos del propietario.

El frontend reutiliza las tablas, restricciones y políticas existentes de Supabase.

## Validación

- 59 pruebas unitarias y 195 aserciones de PostgreSQL. Las 20 aserciones añadidas cubren idempotencia, validación de metadatos, dueño, editor, invitado pendiente, cuenta externa y acceso anónimo.
- La suite local inicial pasó los 64 flujos existentes y dos nuevos recorridos de Por ver y Favoritas. Tras corregir el nombre accesible de la tarjeta de calendario y los datos de prueba de una lista, pasaron los 20 recorridos de colección en escritorio y móvil.
- El navegador usa Auth, PostgREST y RLS reales de Supabase local. Las respuestas de catálogo se prepararon con fixtures. Se guardaron seis capturas en `evidencias/08-listas-y-seguimiento/`.
