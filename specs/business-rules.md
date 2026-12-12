# Reglas implementadas · AST-056

## Identidad

Supabase Auth identifica a la cuenta. Antes de montar pantallas privadas se verifican `getUser` y su fila de `profiles`; una respuesta antigua no puede reabrir una cuenta después de salir o cambiar de identidad. El perfil ausente/fallido permite reintentar o cerrar sesión.

`username` se normaliza a minúsculas y admite 3–20 caracteres ASCII alfanuméricos o guion bajo; `display_name` admite 1–40 caracteres. El trigger de registro y la restricción única resuelven conflictos incluso entre solicitudes simultáneas. Comprobar disponibilidad devuelve un booleano y no reserva el handle.

El registro requiere contraseña de 8–128 caracteres y correo confirmado. AST-054 valida un código de ocho dígitos con Auth; no crea una confirmación simulada en el navegador. Un código incorrecto, consumido o caducado mantiene el acceso cerrado. El reenvío mantiene los límites del proveedor y una espera visible; no solicita una cuenta nueva ni conserva contraseña/código en almacenamiento de la aplicación.

El avatar es opcional: bucket privado, PNG/JPEG/WebP, hasta 2 MiB, ruta bajo el ID propio y URL de lectura firmada. La UI valida tipo/firma y el servidor valida propiedad. Configuración mantiene nombre, @usuario, claro/oscuro y reducción de movimiento.

## Puntuación y colección

Las notas válidas son `1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5`. Una entrada como `4.49` se rechaza; no se redondea para hacerla válida. Quitar nota elimina la fila. Ausencia de nota no equivale a cero.

Películas: nota por título. Series TMDB: por temporada real. Anime AniList `MOVIE`: por título; otras entradas: una unidad con su ID real, sin inventar número de temporada. Las continuaciones de AniList conservan identidades separadas. `season`/`seasonYear` describen el estreno, no numeran temporadas.

El promedio personal incluye solo unidades puntuadas y conserva precisión hasta la presentación, con un decimal. Puntuadas se deriva de las notas. Puntuar retira el título de Por ver mediante lógica de servidor, también ante concurrencia. Favoritas y seguimiento son marcas independientes.

`is_following` alimenta Viendo y Calendario. No hay un campo adicional de progreso por episodio. Los filtros, el orden y las búsquedas operan sobre la colección autorizada; las preferencias visuales se conservan localmente por cuenta.

## Listas y permisos

Una lista tiene un propietario y títulos sin duplicados por identidad. Crear lista con selección inicial es atómico. Retirar un título de la lista conserva su nota y el catálogo.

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

## Calendario y PWA

Calendario consulta solo títulos seguidos. AniList aporta instantes, convertidos al día local del navegador; las fechas de TMDB sin hora conservan su día. Un proveedor sin fecha o con error produce su estado correspondiente, sin inventar eventos. Las fechas compartidas se cachean tres horas; los seguimientos permanecen privados.

El worker guarda únicamente el shell público y recursos del mismo origen. Auth, datos privados, otros orígenes y peticiones de escritura quedan fuera de la caché. Sin red se informa del estado y no se encolan operaciones. La actualización se activa con consentimiento; la primera instalación no fuerza recarga.

Estas reglas se contrastan con [migraciones y tipos](data-model.md), [contratos](api.md), pruebas SQL/HTTP/navegador y la [aceptación alojada](acceptance-criteria.md).
