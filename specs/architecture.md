# Arquitectura · diseño inicial

La interfaz usa Next.js App Router y TypeScript, con componentes adaptables y una PWA. Supabase proporciona Auth, Postgres con RLS, Storage para avatares y Realtime para cambios autorizados de listas compartidas. Las Edge Functions encapsulan catálogo y recomendaciones.

```mermaid
flowchart LR
  U[Usuario · móvil/escritorio] --> UI[Next.js · PWA]
  UI --> AUTH[Supabase Auth]
  UI --> DB[Postgres + RLS]
  UI --> ST[Storage · avatares]
  DB --> RT[Realtime autorizado]
  RT --> UI
  UI --> EDGE[Edge Functions]
  EDGE --> CACHE[Caché de catálogo]
  EDGE --> TMDB[TMDB · REST]
  EDGE --> AL[AniList · GraphQL]
  EDGE --> LLM[Servicio LLM]
```

## Límites y seguridad

Las claves de catálogo y LLM y las credenciales privilegiadas permanecen en el servidor. El cliente usa la identidad de la sesión y políticas RLS para sus datos. Una función privilegiada debe verificar sesión y permisos antes de leer o mutar datos privados; usar privilegios de servidor no sustituye esa autorización.

Las respuestas se normalizan por proveedor e ID externo. La caché pública de catálogo se separa de notas y recomendaciones privadas. El service worker cachea el shell y recursos públicos, sin guardar respuestas privadas de otra cuenta.

## Estado y despliegue

El PR #61 implementa el primer wireframe y persistencia local de ejemplo. La arquitectura anterior es el objetivo de integración del plan, no una afirmación de que esos servicios ya estén configurados.

AST-006 añade el esquema y las políticas de Supabase, con migraciones, tipos generados, pgTAP y pruebas de concurrencia ejecutadas también por CI. El 2 de diciembre de 2026 se aplicaron las dos migraciones al proyecto `fwsbpmswvlgvqaccfisc` y pasaron allí las 94 comprobaciones de restricciones/permisos. El frontend aún no consulta esas tablas; su integración de Auth y datos reales sigue en los issues correspondientes. `supabase/README.md` documenta el destino, la configuración de Data API y las variables por entorno.

Vercel hospeda la aplicación y Supabase el backend. Las migraciones, funciones y variables de cada entorno se versionan/documentan sin incluir secretos. El despliegue final requiere CI en verde y comprobación del recorrido principal. El diagrama final y la configuración realmente entregada se actualizan en #56.
