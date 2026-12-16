# Astra

Astra permite registrar películas, series y anime, puntuar títulos y episodios, organizar pendientes, compartir listas, comparar opiniones y consultar recomendaciones y estrenos de los títulos seguidos.

**Aplicación:** [astra-entrega.vercel.app](https://astra-entrega.vercel.app). **Versión publicada verificada el 16 de diciembre de 2026:** `b70448d` ([metadatos públicos](https://astra-entrega.vercel.app/release.json), [CI de esa revisión](https://github.com/IvanNV31/astra/actions/runs/49904367368)). El frontend es una exportación estática de Next.js con React/TypeScript; Supabase aporta el backend.

## Funcionalidad entregada

| Área | Comportamiento implementado |
|---|---|
| Acceso | Registro y confirmación por código de ocho dígitos; correo/contraseña, recuperación por código, sesión y perfil verificados antes de abrir datos privados |
| Catálogo y colección | TMDB para películas, series y anime; AniList como reserva y para fichas existentes; Puntuadas, Por ver, Favoritas y títulos seguidos persistidos |
| Valoraciones | Películas por título; series por temporada y episodio; media personal exacta en colección y comparación, con presentación de un decimal |
| Listas | Creación/edición, invitación por @usuario, propietario/editor/lector, hasta cinco participantes activos y comparación con Realtime |
| Portadas de listas | Subir, cambiar y quitar PNG/JPEG/WebP de hasta 2 MiB; bucket privado, escritura del propietario y lectura de miembros activos |
| Recomendaciones | Historial propio, candidatos de catálogo y explicación/orden de Gemini; alternativa por afinidad identificada cuando falta clave/cuota |
| Calendario y avisos | Mes/agenda de títulos seguidos, centro de avisos y soporte Web Push sujeto a permiso y configuración |
| Perfil y opciones | Nombre, @usuario, avatar privado, ES/EN, claro/oscuro, temas de color y controles de accesibilidad |
| PWA | Instalación compatible, shell público sin conexión y actualización consentida |

Los idiomas/opciones, episodios y avisos se incorporaron en AST-058 después del alcance inicial. Las sinopsis de AniList y las explicaciones de IA no se traducen íntegramente por el selector. Cine, red social, administración, importación y Mundial permanecen fuera de la entrega. [Alcance](specs/scope.md), [reglas](specs/business-rules.md), [pantallas](specs/screens.md).

## Ejecutar

Requiere **Node.js 24+** y npm. Docker se necesita para reproducir Supabase y las pruebas de integración locales.

~~~sh
npm ci
export NEXT_PUBLIC_SUPABASE_URL='https://PROYECTO.supabase.co'
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='CLAVE_PUBLICABLE_DEL_PROYECTO'
npm run dev
~~~

Los valores anteriores son ejemplos. Proporcionar solo configuración pública al proceso, sin copiar credenciales al repositorio. Abrir [localhost:3000](http://127.0.0.1:3000). La configuración incompleta mantiene cerradas las pantallas privadas.

~~~sh
npm run build
npm start
~~~

El build genera `out/` y el worker; `npm start` sirve en [localhost:4173](http://127.0.0.1:4173). Las variables públicas se incorporan al compilar. Las pruebas de navegador reconstruyen con configuración local: volver a compilar antes de publicar.

## Variables

| Variable | Destino | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Frontend / proceso de build | Origen y clave publicable; Auth y RLS autorizan las operaciones |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Frontend / proceso de build | Clave pública para suscribir Web Push |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Runtime de Edge Functions | Verificar identidad, consultas con JWT y operaciones de servidor |
| `TMDB_API_KEY`, `GEMINI_API_KEY` | Supabase Secrets | Proveedores de catálogo e IA; nunca navegador |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Supabase Secrets | Firma/remitente de Web Push |
| `NOTIFICATIONS_CRON_SECRET` | Backend y programador | Autorizar la función de envío; no es una credencial de usuario |

AniList no requiere clave. El cliente rechaza claves secretas y JWT de servicio en su configuración pública. No publicar valores de secretos, contraseñas, códigos de correo ni suscripciones push. [Auth](docs/auth.md), [backend y avisos](supabase/README.md).

## Pruebas y evidencia

~~~sh
npm run lint
npm run typecheck
npm test
npm run build
~~~

Con Docker iniciado:

~~~sh
npm run db:start
npm run db:reset
npm run db:types
npm run db:lint
npm run db:test
npm run db:test:concurrency
npm run db:stop
npm run auth:start
npm run test:security
npm run test:catalog
npm run test:recommendations
npx playwright install chromium
npm run test:auth
npm run db:stop
~~~

`db:reset` reconstruye únicamente la base local. Los scripts HTTP/navegador rechazan destinos alojados y crean cuentas desechables; `ASTRA_AUTH_TEST_PORT` permite elegir otro puerto web de pruebas.

La versión publicada `b70448d` aprobó **142 unitarias, 340 aserciones SQL y 134 E2E**, con los tres jobs `validate`, `database`, `quality-gate` correctos. Auth, Mailpit, DB/RLS, Storage y Realtime de esas pruebas son servicios locales reales; catálogo, emisiones y Gemini usan respuestas controladas. Los artefactos de CI tienen retención de siete días.

El 16 de diciembre se verificaron en producción la versión, HTTPS, recursos/manifest, worker, login/registro en móvil/escritorio y recarga del shell sin red. El 15 se observaron, con sesión autorizada, catálogo, colección, una nota por episodio, calendario y una recomendación marcada como hecha con IA. Esta observación no sustituye una regresión de escritura entre dos cuentas. Recepción externa de correo, push físico, instalación/actualización física y recorrido privado completo conservan validaciones propias. [Matriz de aceptación](specs/acceptance-criteria.md), [evidencia de entrega](docs/qa/ast-056-documentacion.md).

El anime se busca primero en TMDB, como una ficha con temporadas y episodios. Solo una primera página de búsqueda anime vacía activa la búsqueda de reserva en AniList; un error o Descubrir no activa esa reserva. Las fichas AniList existentes conservan sus identidades y notas, sin migración ni fusión automática.

Antes de subir, el navegador intenta reducir avatares a 512 px y portadas a 1200 px, sin ampliar, en WebP (JPEG de reserva); conserva el original si no puede reducirlo. La entrada sigue limitada a PNG/JPEG/WebP y 2 MiB. Las URLs firmadas duran 24 horas y se reutilizan por cuenta en memoria y almacenamiento local hasta una hora antes de vencer (hasta 200 firmas persistidas). Se limpia la caché al cambiar/cerrar la sesión. Una URL ya emitida puede seguir siendo válida hasta caducar después de revocar el acceso; la ruta almacenada en DB sigue siendo privada. Los pósters solicitan tamaños TMDB w185/w342 y variantes AniList según su uso.

## Publicar y recuperar

Usar un checkout limpio del main remoto con CI completo aprobado y el proyecto `astra-entrega` enlazado. GitHub CLI y Vercel CLI deben estar autenticados. Conservar las tres variables públicas de la versión que se publica.

~~~sh
npm run release:check
npm run deploy:prepare
npm run deploy:production
npm run qa:deployment -- https://astra-entrega.vercel.app SHA_COMPLETO_PUBLICADO
~~~

La publicación deliberada sube únicamente `.vercel/output`, conserva las cabeceras de PWA y escribe `/release.json`. La integración Git de Vercel no publica automáticamente. Recuperar frontend no revierte migraciones. [Operación y rollback](docs/deployment.md).

## Responsabilidades

Iván dirige el alcance, aporta feedback y autoriza integraciones. Claude Code trabajó en frontend y ajustes visuales; Codex en planificación, backend, revisión, QA y publicación. Se trabajó por fases: los roles no acreditan subagentes autónomos en paralelo. Las instrucciones markdown/skills y herramientas MCP del entorno apoyan el desarrollo; Gemini se conecta por API desde el backend, no mediante un servidor MCP de Astra. [AI Development Log](specs/ai-log.md) y [modalidad de trabajo, markdowns y MCP](docs/ai-workflow.md).

## Documentación de la entrega

- [Resultado](specs/outcome.md), [alcance](specs/scope.md), [reglas](specs/business-rules.md), [criterios y límites](specs/acceptance-criteria.md).
- [Arquitectura original/final](specs/architecture.md), [modelo de datos](specs/data-model.md), [API y RPC](specs/api.md).
- [Backend](supabase/README.md), [catálogo](docs/catalog.md), [recomendaciones](docs/recommendations.md), [PWA](docs/pwa.md).
- [Historial de cambios](CHANGELOG.md), [evidencia por hitos](evidencias/README.md), [QA](docs/qa/README.md).
- [Backlog](specs/backlog.md); issues, ramas, commits y PR se conservan en [GitHub](https://github.com/IvanNV31/astra).
