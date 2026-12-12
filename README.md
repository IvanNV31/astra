# Astra

Astra organiza películas, series y anime: catálogo real, notas personales, Por ver, Favoritas, títulos seguidos, listas compartidas, comparación, recomendaciones y calendario. La aplicación está en español y se adapta a móvil y escritorio.

**Confirmación por código activa:** publicación de `ddaf5a2` el 12 de diciembre; recepción en buzón externo pendiente de comprobar.

**Aplicación publicada:** [astra-entrega.vercel.app](https://astra-entrega.vercel.app). La versión se consulta en [/release.json](https://astra-entrega.vercel.app/release.json). En la comprobación previa a integrar #79/#80, el 12 de diciembre de 2026, se observó publicada `134720b`, con el [CI de esa revisión aprobado](https://github.com/IvanNV31/astra/actions/runs/48837343434). [Configuración y recuperación](docs/deployment.md).

## Estado de entrega

Las pantallas principales consultan Auth, Postgres/RLS, Storage y Realtime de Supabase. Catálogo y recomendaciones pasan por Edge Functions; la colección se conserva en el servidor. El código histórico del wireframe permanece como soporte de navegación y preferencias; la colección del producto usa los controladores reales.

| Área | Implementación | Aceptación alojada pendiente |
|---|---|---|
| Acceso y perfil | Registro, confirmación, sesión verificada, edición y avatar privado | Recepción de correo y recorrido de la cuenta de entrega |
| Catálogo, notas y colección | TMDB/AniList; notas de 1–5; acciones personales persistidas | Regresión de la versión publicada con cuentas de prueba |
| Listas y comparación | Invitación por @usuario, lector/editor, máximo cinco, comparación Realtime | Recorrido completo entre dos cuentas en la URL de entrega |
| Recomendaciones | Historial autorizado; Gemini de servidor; selección básica identificada cuando no hay clave/cuota | Respuesta de Gemini real en Free tier |
| Calendario | Fechas de los títulos seguidos; mes y agenda por cuenta | Comprobación de fechas/proveedores reales en la entrega |
| PWA | Manifest, worker y shell offline verificados en HTTPS | Instalación física y actualización en dispositivo |

AST-054 incorpora la confirmación mediante código de ocho dígitos solicitada por Iván el 12 de diciembre. Su publicación requiere el frontend y la plantilla de correo coordinados; la versión del 11 de diciembre utiliza enlaces. El rebote por dirección inexistente mostrado en el feedback necesita comprobar el destinatario aunque se cambie la confirmación.

La aceptación completa está en [AST-058](https://github.com/IvanNV31/astra/issues/58), prevista para el **domingo 13 de diciembre de 2026, Panamá**. [Matriz de aceptación y evidencia](specs/acceptance-criteria.md). Tener código integrado o un CI aprobado no cierra las comprobaciones alojadas pendientes.

## Ejecutar

Requiere **Node.js 24+** y npm. Para pruebas de backend, Docker y la Supabase CLI fijada en las dependencias.

~~~sh
npm ci
export NEXT_PUBLIC_SUPABASE_URL='https://PROYECTO.supabase.co'
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='CLAVE_PUBLICABLE_DEL_PROYECTO'
npm run dev
~~~

Sustituir los valores de ejemplo por la configuración pública del entorno. Abrir [localhost:3000](http://127.0.0.1:3000). Proporcionar únicamente valores públicos al proceso; las credenciales de proveedores y de administración pertenecen al servidor. [Variables y sesiones](docs/auth.md). Con configuración inválida, Auth o perfil sin verificar, la aplicación mantiene cerradas las pantallas privadas.

~~~sh
npm run build
npm start
~~~

El build exporta a `out/` y genera el worker; `npm start` sirve en [localhost:4173](http://127.0.0.1:4173). Los valores públicos quedan incorporados al compilar. Tras un E2E local, volver a compilar con la configuración deseada antes de utilizar ese export.

## Variables

| Variable | Destino | Responsabilidad |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Proceso de frontend / Vercel | Origen público del proyecto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Proceso de frontend / Vercel | Clave publicable; los permisos dependen de Auth/RLS |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Runtime de Edge Functions | Verificar sesiones, consultar con JWT y ejecutar operaciones de backend |
| `TMDB_API_KEY` | Supabase Secrets | Catálogo de películas/series |
| `GEMINI_API_KEY` | Supabase Secrets | Gemini de un proyecto en Free tier, sin activar facturación |

AniList no requiere clave. El cliente rechaza claves secretas o JWT con rol de servicio en la configuración pública. Los nombres alternativos de compilación y la configuración de Auth están en [docs/auth.md](docs/auth.md). No copiar secretos a repositorio, chat, capturas o reportes.

## Validar

~~~sh
npm run lint
npm run typecheck
npm test
npm run build
~~~

Para reproducir el backend local, con Docker iniciado:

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

`db:reset` reconstruye la base **local**. Los scripts de integración/navegador rechazan destinos alojados y crean cuentas desechables. `test:auth` compila, ejecuta Chromium móvil/escritorio y retira los usuarios de esa ejecución. `ASTRA_AUTH_TEST_PORT` permite cambiar el puerto web de pruebas. [Operación local](supabase/README.md).

| Prueba | Servicios reales | Respuestas controladas |
|---|---|---|
| SQL y concurrencia | Postgres, restricciones, RLS y conexiones concurrentes | Identidades/filas de prueba |
| Seguridad HTTP | Auth, PostgREST y roles independientes | Cuentas locales |
| Catálogo/recomendaciones | Auth, historial, caché, cuotas y registro de títulos locales | TMDB/AniList/Gemini |
| Navegador | Auth, Mailpit, PostgREST, Realtime y Storage locales | Catálogo, emisiones y LLM de las pruebas |

[Calidad y reportes](docs/qa/ast-020-027-039-calidad.md). El [CI final de infraestructura #79](https://github.com/IvanNV31/astra/actions/runs/48840503585) pasó 105 unitarias y 116 E2E el 11 de diciembre; los números describen esa revisión. Los cambios posteriores se verifican en sus propios PRs.

CI conserva siete días artefactos de validación y calidad, incluidos JUnit, HTML, logs y trazas de fallos. `quality-gate` exige éxito de `validate` y `database`. Las auditorías axe y el teclado no sustituyen validación con lectores de pantalla y dispositivos físicos.

## Publicar

Desde un checkout limpio del main remoto con CI completo aprobado, y el proyecto `astra-entrega` enlazado:

~~~sh
npm run release:check
npm run deploy:prepare
npm run deploy:production
npm run qa:deployment -- https://astra-entrega.vercel.app SHA_COMPLETO_PUBLICADO
~~~

Los comandos requieren GitHub CLI/Vercel autenticados y las dos variables públicas en el proceso. La publicación sube solo el artefacto estático, identifica su revisión y mantiene las cabeceras de la PWA. [Pasos exactos, backend, Auth y rollback](docs/deployment.md). #79 documenta esta infraestructura; no se fusionan PRs sin autorización de Iván.

## Permisos y responsabilidades

Propietario de lista: metadatos, contenido y acceso. Editor: contenido. Lector: consulta. Cada participante administra únicamente sus notas personales; la comparación revela solo las opiniones de participantes activos sobre títulos de la lista.

Las responsabilidades de planificación, frontend, backend, QA y revisión se describen en [AGENTS.md](AGENTS.md). Los roles no atribuyen trabajo a personas ni implican uso de subagentes.

## Documentación

- [Resultado](specs/outcome.md), [alcance y exclusiones](specs/scope.md), [reglas](specs/business-rules.md).
- [Arquitectura y flujo de datos](specs/architecture.md), [modelo de datos](specs/data-model.md), [API](specs/api.md).
- [Pantallas](specs/screens.md), [aceptación](specs/acceptance-criteria.md), [backlog existente](specs/backlog.md).
- [Recomendaciones y límites](docs/recommendations.md), [calendario/catálogo](docs/catalog.md), [PWA](docs/pwa.md).
- [Revisión documental AST-056](docs/qa/ast-056-documentacion.md).
- [Evidencia por hitos](evidencias/README.md), [CHANGELOG](CHANGELOG.md), [AI Development Log](specs/ai-log.md).

Cine, red social, administración, importación, Mundial, configuración avanzada y push quedan fuera. La selección básica de recomendaciones se identifica como tal; no acredita una respuesta de IA. El shell offline permite abrir la interfaz, y las operaciones con datos requieren conexión.
