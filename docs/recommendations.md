# Recomendaciones personales · AST-015 / AST-026

Descubrir → Recomendaciones permite generar una selección explícitamente, abrir fichas, guardar/quitar Por ver y pedir Otra selección. Se necesitan tres títulos puntuados. Las temporadas de una serie cuentan como un solo título y aportan su promedio personal, sin redondeo previo. Se utilizan también las preferencias negativas.

## Contrato y datos

`POST /functions/v1/recommendations`, JWT de sesión, `Content-Type: application/json`, cuerpo `{ "selection": 1 }`. `selection` es un entero de 1–5: Otra selección recorre páginas diferentes del catálogo; el reintento conserva la página fallida. No se aceptan cuentas, notas, candidatos, prompts, modelos ni secretos del cliente.

La función verifica Auth, consulta las notas con el JWT original, filtro del usuario autenticado y RLS. Pagina hasta 10.000 notas; si se supera ese límite, devuelve un error explícito para no omitir exclusiones. Agrupa por título, conserva todas las identidades puntuadas para excluirlas y usa hasta 40 títulos como preferencias.

Obtiene candidatos reales de los tipos presentes en el historial mediante `catalog`, con sus límites, caché y normalización. Preselecciona hasta 24 por afinidad de tipo/géneros ponderada por nota. OpenAI ordena hasta seis y explica la selección. El JSON Schema restringe las identidades permitidas; el servidor además rechaza duplicados, títulos puntuados, referencias inexistentes, respuestas incompletas, rechazo y JSON inválido. Los títulos mostrados proceden del catálogo y las notas de referencia del historial. La prosa de IA puede contener errores; la pantalla lo indica.

Al terminar el LLM se vuelven a leer las notas para excluir títulos puntuados durante la generación. El cliente también filtra las notas actuales y valida la respuesta. Resultados y explicaciones viven solo en memoria: `Cache-Control: no-store`, sin caché compartida ni almacenamiento persistente. Cambiar de pantalla/cuenta cancela y descarta la petición pendiente.

Respuesta: `{ "data": { "status": "ready", "items": [{ "item": "CatalogTitle verificado", "explanation": "…", "basedOn": [{ "name": "…", "score": 4.5 }] }] } }`. `insufficient_history` y `empty` son 200 con `items: []`. Los errores usan `{ "error": { "code": "…", "message": "…", "retryAfter": 60 } }`. El cliente utiliza mensajes propios y respeta `Retry-After`.

No se fabrica una selección de respaldo si falla Auth, catálogo o LLM. Se distinguen historial insuficiente, sin candidatos, servicio no configurado, respuesta inválida, timeout y cuotas. El fallo de una fuente cancela esa selección y permite reintentar.

## Configuración y costes

| Variable de servidor | Uso |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Variables de runtime: Auth, lecturas con JWT y RPCs privadas |
| `TMDB_API_KEY` | Clave existente de catálogo; AniList no requiere clave |
| `OPENAI_API_KEY` | Proyecto OpenAI con facturación y acceso al modelo |
| `OPENAI_RECOMMENDATION_MODEL` | Opcional; `gpt-4o-mini` por defecto, con Structured Outputs |

Guardar la clave en **Supabase Dashboard → Edge Functions → Secrets**. Nunca en chat, frontend, archivos versionados o capturas. No existe una variable `NEXT_PUBLIC_` del LLM. Se exige JWT tanto en la plataforma como en el handler.

Aplicar `20261208000100_recommendation_limits.sql` antes de publicar `supabase functions deploy recommendations`. La RPC de cuotas solo permite `service_role`; el navegador no puede alterar cuotas de otras cuentas. Postgres las limita atómicamente entre distintos procesos de Edge Functions.

Límites por cuenta: **3 solicitudes/minuto y 20/día UTC**; global: **200/día UTC**. Se cuentan también errores, historial insuficiente y falta de clave. Por solicitud: una llamada al LLM, hasta 24 candidatos/40 preferencias, máximo 1.800 tokens de salida y 18 segundos de timeout, incluido el cuerpo de respuesta. Sin reintentos automáticos. El cliente concede 45 segundos al recorrido completo y conserva 15 segundos para las demás consultas.

Coste: `tokens de entrada × tarifa de entrada + tokens de salida × tarifa de salida`, según el modelo. El límite global admite como máximo 200 llamadas y 360.000 tokens de salida diarios, antes de solicitudes sin historial o errores. No es un tope monetario: configurar también presupuesto y alertas en OpenAI. Se envían títulos, géneros, años y notas; no nombres, correos, @usuarios ni IDs de cuenta. No se registran prompts, credenciales o respuestas privadas. `store: false` evita guardar la respuesta como recurso de Responses; no significa retención cero general.

Referencias: [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [precios de OpenAI](https://openai.com/api/pricing/).

## Validación y pendiente alojado

`npm test`: autenticación, entrada acotada, exclusión de notas, identidades/referencias, errores, timeout durante el cuerpo, paginación y promedio de temporadas. `npm run db:test`: cuotas y permisos SQL. `npm run test:recommendations`: Auth, PostgREST, RLS, notas, registro de títulos, caché y cuotas locales reales; TMDB y OpenAI usan respuestas explícitas de prueba.

`npm run test:auth -- recommendations.spec.ts`: móvil/escritorio, generación explícita, explicación/referencias, teclado/cierre/foco de ficha, Por ver persistido, otra selección, respuesta pendiente al cambiar de cuenta, historial insuficiente, timeout, servicio no configurado, JSON inválido, cuotas y vacío. El catálogo y LLM son fixtures. `ASTRA_AUTH_TEST_PORT=4274` permite conservar otro servidor local.

El 9 de diciembre se consultaron solo los nombres de secretos alojados: existe `TMDB_API_KEY`, falta `OPENAI_API_KEY`. No se leyeron sus valores. La generación alojada real permanece pendiente de esa configuración y de verificar el despliegue. Los fixtures no acreditan esa aceptación.
