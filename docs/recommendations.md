# Recomendaciones personales · AST-015 / AST-026

Descubrir → Recomendaciones carga la selección al abrir su vista, permite abrir fichas, guardar/quitar Por ver y pedir Otra selección. Se necesitan tres títulos puntuados. Las temporadas de una serie cuentan como un solo título y aportan el promedio de sus filas en `ratings`. Cuando hay episodios, esas filas son la proyección redondeada a media estrella; la comparación de listas y la colección utilizan la media exacta de episodios. Se utilizan también las preferencias negativas.

## Contrato y datos

`POST /functions/v1/recommendations`, JWT de sesión, `Content-Type: application/json`, cuerpo `{ "selection": 1 }`. `selection` es un entero de 1–5: Otra selección recorre páginas diferentes del catálogo; el reintento conserva la página fallida. No se aceptan cuentas, notas, candidatos, prompts, modelos ni secretos del cliente.

La función verifica Auth, consulta las notas con el JWT original, filtro del usuario autenticado y RLS. Pagina hasta 10.000 notas; si se supera ese límite, devuelve un error explícito para no omitir exclusiones. Agrupa por título, conserva todas las identidades puntuadas para excluirlas y usa hasta 40 títulos como preferencias.

Obtiene candidatos reales de los tipos presentes en el historial mediante `catalog`, con sus límites, caché y normalización. Preselecciona hasta 24 por afinidad de tipo/géneros ponderada por nota. Gemini 3.5 Flash-Lite ordena hasta seis y explica la selección. El JSON Schema restringe las identidades permitidas; el servidor además rechaza duplicados, títulos puntuados, referencias inexistentes, respuestas incompletas, rechazo y JSON inválido. Los títulos mostrados proceden del catálogo y las notas de referencia del historial. La prosa de IA puede contener errores; la pantalla lo indica.

Al terminar el LLM se vuelven a leer las notas para excluir títulos puntuados durante la generación. El cliente también filtra las notas actuales y valida la respuesta. Resultados y explicaciones viven solo en memoria: `Cache-Control: no-store`, sin caché compartida ni almacenamiento persistente. Cambiar de pantalla/cuenta cancela y descarta la petición pendiente.

Respuesta: `{ "data": { "status": "ready", "mode": "ai", "items": [{ "item": "CatalogTitle verificado", "explanation": "…", "basedOn": [{ "name": "…", "score": 4.5 }] }] } }`. `insufficient_history` y `empty` son 200 con `items: []`. Los errores usan `{ "error": { "code": "…", "message": "…", "retryAfter": 60 } }`. El cliente utiliza mensajes propios y respeta `Retry-After`.

Cuando Gemini devuelve 429 o se alcanza un presupuesto de IA de Astra, la función devuelve automáticamente recomendaciones normales: candidatos reales ordenados por afinidad de tipo/género con las notas. No llama de nuevo al LLM en ese recorrido. La respuesta usa `mode: "basic"` y `fallbackReason: "quota_exhausted"`; la pantalla avisa que la cuota de IA se agotó y que la selección no utiliza IA. Mantiene ficha, Por ver y Otra selección. Al recuperarse la cuota, una nueva solicitud puede usar IA otra vez.

Si todavía no hay clave, también funciona la selección normal, con `fallbackReason: "not_configured"` y aviso de IA no disponible. Su descripción es una regla fija y explícita, sin simular una explicación de un modelo. El catálogo, las referencias y las notas siguen siendo reales y autorizados. Las selecciones IA usan `mode: "ai"`, sin motivo de fallback. El cliente valida esa procedencia.

Auth, catálogo, respuestas inválidas, bloqueos de seguridad, timeout y otros errores del proveedor siguen siendo errores explícitos con reintento. No se inventan candidatos, notas o explicaciones de IA.

## Configuración y costes

| Variable de servidor | Uso |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Variables de runtime: Auth, lecturas con JWT y RPCs privadas |
| `TMDB_API_KEY` | Clave existente de catálogo; AniList no requiere clave |
| `GEMINI_API_KEY` | Clave de Google AI Studio de un proyecto en **Free tier**, sin facturación de pago vinculada |

Crear la clave en [Google AI Studio](https://aistudio.google.com/apikey), seleccionando un proyecto con nivel **Free tier**. Algunas cuentas/proyectos requieren verificación o aceptar las condiciones de Google. No activar facturación, añadir tarjeta ni cambiar a un nivel de pago para esta entrega. Guardar la clave como `GEMINI_API_KEY` en **Supabase Dashboard → Edge Functions → Secrets**. Nunca en chat, frontend, archivos versionados o capturas. No existe una variable `NEXT_PUBLIC_` del LLM. Se exige JWT tanto en la plataforma como en el handler.

Aplicar `20261208000100_recommendation_limits.sql` antes de publicar `supabase functions deploy recommendations`. La RPC de cuotas solo permite `service_role`; el navegador no puede alterar cuotas de otras cuentas. Postgres las limita atómicamente entre distintos procesos de Edge Functions.

Límites por cuenta: **3 solicitudes/minuto y 20/día UTC**; global: **200/día UTC**. Se cuentan también errores, historial insuficiente y falta de clave. Por solicitud: una llamada al LLM, hasta 24 candidatos/40 preferencias, máximo 1.800 tokens de salida y 18 segundos de timeout, incluido el cuerpo de respuesta. Sin reintentos automáticos. El cliente concede 45 segundos al recorrido completo y conserva 15 segundos para las demás consultas.

El modelo queda fijado a `gemini-3.5-flash-lite`, con soporte de salida JSON Schema y texto gratis en Free tier según la tabla consultada el 9 de diciembre de 2026. No existe selector de modelos, proveedor alternativo de pago ni activación automática de facturación. La clave se envía solo desde servidor, en `x-goog-api-key`, nunca en la URL. Se usa `generateContent` sin herramientas, búsquedas de Google, sesiones persistentes ni recursos de almacenamiento del proveedor.

La gratuidad depende del nivel del proyecto de Google: el mismo modelo puede facturarse si alguien vincula la clave a un proyecto de pago. Astra no puede comprobar la facturación de Google con una clave de inferencia; por eso es necesario mantener el proyecto en **Free tier**. Los límites y disponibilidad de Google dependen de la cuenta y pueden cambiar; no se promete una cantidad fija de solicitudes. Si se agota la cuota, se usan las recomendaciones normales indicadas arriba, sin subir de plan.

Se envían títulos, géneros, años y notas; no nombres, correos, @usuarios ni IDs de cuenta. La pantalla explica que **Google puede usar esos datos para mejorar sus productos en el plan gratuito**. No se registran prompts, credenciales o respuestas privadas en Astra; el proveedor mantiene sus propias condiciones de uso/retención.

Referencias: [modelo y soporte de JSON](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), [precios y plan gratuito](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite), [salida estructurada](https://ai.google.dev/gemini-api/docs/structured-output), [claves de API](https://ai.google.dev/gemini-api/docs/api-key).

## Validación y pendiente alojado

`npm test`: autenticación, entrada acotada, exclusión de notas, identidades/referencias, errores, timeout durante el cuerpo, paginación y promedio de temporadas. `npm run db:test`: cuotas y permisos SQL. `npm run test:recommendations`: Auth, PostgREST, RLS, notas, registro de títulos, caché y cuotas locales reales; TMDB y Gemini usan respuestas explícitas de prueba. También se verifica que agotar el presupuesto compartido devuelve una selección normal sin llamar al LLM.

`npm run test:auth -- recommendations.spec.ts`: móvil/escritorio, generación explícita, explicación/referencias, teclado/cierre/foco de ficha, Por ver persistido, otra selección, respuesta pendiente al cambiar de cuenta, historial insuficiente, timeout, servicio no configurado, JSON inválido, cuotas y vacío; selección normal al agotarse la cuota, ficha, Por ver y otra selección sin IA. El catálogo y LLM son fixtures. `ASTRA_AUTH_TEST_PORT=4274` permite conservar otro servidor local.

Estado al 16 de diciembre: `recommendations` v3 está activa y las catorce migraciones están aplicadas. El 15 se observó en la sesión autorizada una selección alojada marcada «Hecho con IA», con explicación y referencias. No se capturó una traza privada de Gemini ni se revisó facturación. La selección normal sin clave/cuota conserva su identificación. La observación de interfaz y las pruebas con fixtures tienen alcances distintos. [Evidencia y límites](qa/ast-056-documentacion.md).

La versión v3 admite candidatos TMDB/anime; conserva las notas e identidades AniList existentes. Lee la proyección de temporada en `ratings`, sin convertir automáticamente esas identidades.
