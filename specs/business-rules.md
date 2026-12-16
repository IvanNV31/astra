# Reglas implementadas · AST-056

## Identidad

Supabase Auth identifica a la cuenta. Antes de montar pantallas privadas se verifican `getUser` y su fila de `profiles`; una respuesta antigua no puede reabrir una cuenta después de salir o cambiar de identidad. El perfil ausente/fallido permite reintentar o cerrar sesión.

`username` se normaliza a minúsculas y admite 3–20 caracteres ASCII alfanuméricos o guion bajo; `display_name` admite 1–40 caracteres. El trigger de registro y la restricción única resuelven conflictos incluso entre solicitudes simultáneas. Comprobar disponibilidad devuelve un booleano y no reserva el handle.

El registro requiere contraseña de 8–128 caracteres y correo confirmado. AST-054 valida un código de ocho dígitos con Auth; no crea una confirmación simulada en el navegador. Un código incorrecto, consumido o caducado mantiene el acceso cerrado. El reenvío mantiene los límites del proveedor y una espera visible; no solicita una cuenta nueva ni conserva contraseña/código en almacenamiento de la aplicación.

El avatar es opcional: bucket privado, PNG/JPEG/WebP, hasta 2 MiB, ruta bajo el ID propio y URL de lectura firmada. La UI valida tipo/firma y el servidor valida propiedad. Opciones añade ES/EN, seis temas, modo claro/oscuro y controles de tamaño de texto, contraste, visión de color, movimiento y transparencia. Estas preferencias son del dispositivo.

## Puntuación y colección

Las notas válidas son `1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5`. Una entrada como `4.49` se rechaza; no se redondea para hacerla válida. Quitar nota elimina la fila. Ausencia de nota no equivale a cero.

El anime se busca primero en TMDB, como una ficha con temporadas y episodios. Solo una primera página de búsqueda anime vacía activa la búsqueda de reserva en AniList; un error o Descubrir no activa esa reserva. Las fichas AniList existentes conservan sus identidades y notas, sin migración ni fusión automática.

Películas: nota por título. Series y anime TMDB: por temporada real. Anime AniList `MOVIE`: por título; otras entradas: una unidad con su ID real, sin inventar número de temporada. Las continuaciones de AniList conservan identidades separadas. `season`/`seasonYear` describen el estreno, no numeran temporadas.

`set_episode_rating` guarda/quita la nota de un episodio y serializa el cambio por cuenta/título/temporada. Su media se proyecta en `ratings` redondeada a media estrella; al borrar el último episodio se elimina esa proyección. Colección y comparación usan la media exacta de episodios cuando existe y luego promedian las temporadas puntuadas. Recomendaciones todavía lee la proyección en `ratings`. La presentación utiliza un decimal. Puntuadas se deriva de las notas. Puntuar retira el título de Por ver mediante lógica de servidor, también ante concurrencia. Favoritas y seguimiento son marcas independientes.

`is_following` alimenta Viendo y Calendario. Las notas por episodio se guardan en `episode_ratings`; no hay un campo separado de episodio visto. Los filtros, el orden y las búsquedas operan sobre la colección autorizada; las preferencias visuales se conservan localmente por cuenta.

## Listas y permisos

Una lista tiene un propietario y títulos sin duplicados por identidad. Crear lista con selección inicial es atómico. Retirar un título de la lista conserva su nota y el catálogo.

La portada es opcional: PNG/JPEG/WebP, 2 MiB, bucket privado `list-covers` y ruta `<list_id>/<uuid>.<ext>`. Solo el propietario sube, cambia o quita la foto; la leen los participantes activos. Invitados pendientes y externos no acceden. Una lista solo referencia un objeto existente de su propia carpeta. Al reemplazar/quitar se intenta borrar el objeto anterior; sin foto se usa el mosaico/degradado. La URL firmada dura 24 horas y no se guarda en la tabla. Antes de subir, el navegador intenta reducir avatares a 512 px y portadas a 1200 px, sin ampliar, en WebP (JPEG de reserva); conserva el original si no puede reducirlo. La entrada sigue limitada a PNG/JPEG/WebP y 2 MiB. Las URLs firmadas duran 24 horas y se reutilizan por cuenta en memoria y almacenamiento local hasta una hora antes de vencer (hasta 200 firmas persistidas). Se limpia la caché al cambiar/cerrar la sesión. Una URL ya emitida puede seguir siendo válida hasta caducar después de revocar el acceso; la ruta almacenada en DB sigue siendo privada.

| Actor | Consulta | Cambios |
|---|---|---|
| Propietario | Lista, participantes y comparación | Metadatos, títulos, invitaciones, roles, revocación y eliminación de lista |
| Editor activo | Lista y comparación | Añadir/quitar títulos y administrar sus propias notas |
| Lector activo | Lista y comparación | Administrar sus propias notas |
| Invitado pendiente | Su invitación | Aceptarla con el rol ofrecido o rechazarla |
| Externo | Sin acceso a la lista | Sin escrituras sobre ella |

Una lista con solo el propietario es personal. Una compartida tiene 2–5 participantes activos contando al propietario. El máximo se aplica bajo bloqueo de la lista, incluso con aceptaciones simultáneas. No se transfiere propiedad ni se eleva el rol propio. Solo el destinatario acepta; el propietario puede revocar y el miembro salir.

## Comparación

Se comparten únicamente opiniones de participantes activos sobre títulos de esa lista. Primero se calcula el promedio de unidades de cada persona; luego el promedio entre personas con nota. Así una cuenta aporta una opinión por título.

La divergencia es `max(opiniones) − min(opiniones)`. Las ausencias se muestran sin nota; con una opinión la UI indica que falta comparación. La RPC puede calcular diferencia cero con una opinión. Los perfiles y notas de otros contextos permanecen privados.

Realtime publica `list_updates`, con `list_id` y contador. El evento provoca una lectura autorizada de `get_list_detail`; no distribuye filas de notas. Se concilia al suscribir/reconectar y se retira el canal al salir.

## Recomendaciones

Se necesitan tres títulos distintos puntuados. Las unidades de una serie cuentan como un título, con su promedio. Se lee el historial bajo el JWT original y RLS; no se aceptan notas, IDs de cuenta, candidatos ni prompts enviados por el cliente.

Se excluyen títulos puntuados, también si se puntúan mientras se genera. Los candidatos proceden del catálogo y la salida de Gemini se valida contra sus identidades/referencias. Las explicaciones de IA pueden contener errores y la UI lo indica.

Al faltar clave o agotarse cuota se devuelve `mode: basic` y un motivo explícito, con orden por afinidad de tipo/género. Los demás fallos de Auth, red o proveedor conservan error/reintento. Los resultados viven en memoria y llevan `Cache-Control: no-store`.

Presupuestos IA: 3 solicitudes/minuto y 20/día UTC por cuenta, 200/día UTC global. Una llamada Gemini por generación, sin reintentos automáticos. `selection` admite 1–5. Modelo, límites y privacidad: [recomendaciones](../docs/recommendations.md). No se activa facturación para esta entrega.

## Recuperación de acceso

La recuperación usa `resetPasswordForEmail`, código de ocho dígitos de tipo `recovery` y `updateUser` con una sesión separada solo en memoria. No monta datos privados. La contraseña nueva la elige la persona y el aviso inicial no revela si una cuenta existe.

## Avisos y Web Push

El centro de avisos de Inicio funciona sin activar push. Web Push requiere permiso, navegador compatible y clave pública VAPID; el envío requiere claves privadas de servidor y una llamada programada. La suscripción admite estrenos, episodios e invitaciones, idioma y zona horaria. Un endpoint pertenece a una cuenta; suscribirlo desde otra lo reasigna. Los destinos se limitan a servicios de push de navegadores.

`notifications` verifica `x-astra-cron`; no utiliza el JWT de usuario. `push_deliveries` deduplica por cuenta/dispositivo/evento, y un fallo de envío libera la reserva para reintentar. Se retiran endpoints caducados. Las emisiones con hora se avisan después de emitirse y solo en el día local de la suscripción; las fechas salen de la caché de calendario.

## Calendario y PWA

Calendario consulta solo títulos seguidos. AniList aporta instantes, convertidos al día local del navegador; las fechas de TMDB sin hora conservan su día. Un proveedor sin fecha o con error produce su estado correspondiente, sin inventar eventos. Las fechas compartidas se cachean tres horas; los seguimientos permanecen privados.

El worker guarda únicamente el shell público y recursos del mismo origen. La caché de aplicación es distinta: guarda metadatos públicos de catálogo y la última colección confirmada bajo la clave de su cuenta, después de verificar identidad; se limpia al salir o caducar la sesión. No persiste escrituras optimistas pendientes. Auth, datos privados, otros orígenes y peticiones de escritura quedan fuera de la caché. Sin red se informa del estado y no se encolan operaciones. La actualización se activa con consentimiento; la primera instalación no fuerza recarga.

Estas reglas se contrastan con [migraciones y tipos](data-model.md), [contratos](api.md), pruebas SQL/HTTP/navegador y la [aceptación alojada](acceptance-criteria.md).
