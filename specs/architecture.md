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

AST-004 conecta Auth desde el cliente oficial, manteniendo la exportación estática. El HTML inicial muestra comprobación de sesión y el shell privado se monta después de verificar `getUser`; las consultas de datos se autorizan con RLS en Supabase. Se persisten/renuevan tokens con el SDK y se desmonta/limpia el estado privado al cerrar o cambiar de cuenta. La aplicación exporta únicamente URL y clave publicable de configuración. AST-005 añade registro, confirmación por flujo implícito, disponibilidad pública de handles mediante un booleano y lectura del perfil propio antes de activar la cuenta. La edición de perfil y los datos de catálogo/colección continúan en sus issues. Evidencia local y límites alojados: `docs/qa/ast-004-auth.md` y `docs/qa/ast-005-registro.md`.

AST-030 separa el fallo de lectura del perfil del rechazo de Auth: la vista `profile-error` permite reintentar o cerrar, manteniendo el shell privado bloqueado. El perfil mínimo utiliza la identidad verificada y presenta iniciales, bienvenida y acciones de cuenta; no consume actividad ni contadores de la demo. Perfil/Configuración recuperan la paleta original mediante estilos limitados a esas superficies. Detalle y límites: `docs/qa/ast-030-perfil.md`.

AST-007 publica la Edge Function `catalog`: verifica Auth antes de acceder a caché, consulta TMDB REST/AniList GraphQL con parámetros acotados y normaliza su respuesta. Las claves permanecen en el servidor. `catalog_cache` se separa por proveedor/tipo/ID o consulta/página/idioma y se valida por TTL. `private.catalog_limits` y RPCs exclusivos de `service_role` coordinan presupuestos y backoff entre procesos; los clientes no pueden leer la caché ni alterar cuotas. Se mantienen timeout y errores explícitos, sin reintentos automáticos ni respuestas obsoletas presentadas como actuales. La cuarta migración y `catalog` versión 1 están alojadas; se comprobaron 18 consultas reales. Pantalla de búsqueda e integración en el producto siguen en #13. Contrato, mantenimiento y condición de uso de AniList: `docs/catalog.md`; evidencia en `docs/qa/ast-007-catalogo.md`.

AST-044 añade la acción `schedule` a la Edge Function `catalog`: episodios de la última y la próxima temporada en TMDB y emisiones con hora exacta en AniList, con la misma autenticación, límites y caché compartida (3 h). El calendario consulta solo los títulos que sigue la cuenta y agrupa por día local; las fechas sin hora no se desplazan. Requiere redesplegar `catalog` en el proyecto alojado.

AST-055 completa la PWA: manifest e iconos, service worker generado en el build con caché versionada solo del shell público, aviso explícito sin conexión, actualización con consentimiento y guía de instalación en Opciones. Supabase y los proveedores nunca pasan por la caché. Detalle y funciones que requieren conexión: `docs/pwa.md`.

Vercel hospeda la aplicación y Supabase el backend. Las migraciones, funciones y variables de cada entorno se versionan/documentan sin incluir secretos. El despliegue final requiere CI en verde y comprobación del recorrido principal. El diagrama final y la configuración realmente entregada se actualizan en #56.
