# Entrega en Vercel y Supabase · AST-053

## Referencia publicada · 16 de diciembre de 2026

- Revisión `b70448dbb4d41e1c2c055f671920f567ad7ff8f5`, [CI completo](https://github.com/IvanNV31/astra/actions/runs/49904367368): validate, database y quality-gate correctos; **142 unitarias, 340 SQL y 134 E2E**. Proveedores controlados en esas pruebas.
- La referencia incluye portadas privadas y medias exactas de episodios, optimización de imágenes, anime TMDB con temporadas y ficha de escritorio a pantalla completa, banner ancho y temporadas en lista. También conserva el foco que la persona ya movió al navegar.
- Supabase: catorce migraciones alineadas, incluida `20261216000100_tmdb_anime.sql`; catalog v9 y recommendations v3 con JWT; notifications v1 con secreto de servidor. La consulta documental revisó metadatos, sin leer secretos ni datos personales.
- `/release.json` identifica SHA, CI y compilación. El smoke público a las **16:22 Panamá** pasó HTTPS, versión, recursos 200/404, MIME/cabeceras, worker, login/registro móvil/escritorio y recarga offline del shell. [Reporte público](../evidencias/16-cierre-documentacion/public-smoke.json).
- La función push activa no acredita programación ni recepción física. Las observaciones privadas del 15 y los límites restantes están en [aceptación](../specs/acceptance-criteria.md).

La publicación inicial de #90 se realizó con autorización expresa de Iván antes de finalizar otro CI completo: 142 unitarias, 340 SQL y 132 E2E del CI anterior, más los dos casos de fixtures corregidos y comprobados localmente. Esa excepción histórica no modifica el requisito normal del comando de publicación; la referencia actual sí tiene CI completo aprobado.

Los registros del 11/12 que siguen son históricos; sus versiones y cantidades no describen la referencia actual. La evidencia anterior de portadas se conserva en [15-entrega-final](../evidencias/15-entrega-final/README.md).

## Proyecto y configuración

- Frontend: **astra-entrega**, [dominio asignado](https://astra-entrega.vercel.app), cuenta de Iván; Node 24, exportación estática de Next.js.
- Backend: **Astra-Proyecto-Final**, referencia `fwsbpmswvlgvqaccfisc`. No se reutiliza el proyecto Vercel antiguo `astra`, conectado a otro repositorio.
- En el cliente se incorporan `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. La clave publicable está diseñada para navegador; la autorización depende de Auth/RLS.
- `TMDB_API_KEY` y `GEMINI_API_KEY` permanecen en Supabase Secrets. Se comprobó su presencia por nombre, sin leer sus valores. No hay secretos de proveedores en Vercel.
- El repositorio no publica automáticamente desde la integración Git de Vercel: `git.deploymentEnabled: false`. El comando deliberado de producción aplica la barrera de CI.
- `vercel.json` declara el export y las cabeceras de PWA. El empaquetado Build Output v3 reproduce esas cabeceras para la publicación precompilada.

## Publicación reproducible

Usar un checkout limpio del **main remoto actual**, con Node 24, npm, GitHub CLI autenticado y Vercel CLI autenticado. `npm ci` instala las versiones fijadas.

Enlazar explícitamente `astra-entrega`: `npx vercel@69.0.0 link --yes --scope ivanalbertonunez-1663s-projects --project astra-entrega`. La CLI puede generar automáticamente `.env.local` con OIDC; eliminar ese archivo sin abrirlo. El comando de entrega rechaza archivos de entorno y recibe únicamente las tres variables públicas mediante el proceso.

1. Proporcionar las tres variables públicas del proyecto de entrega al proceso. No usar `vercel pull`, `env pull` ni guardar secretos en archivos.
2. Ejecutar `npm run deploy:prepare` para revisar el artefacto sin publicarlo, o `npm run deploy:production` para compilar y publicar.
3. El comando comprueba que HEAD es main remoto y que su último CI de push terminó correctamente, incluyendo **validate, database, quality-gate**. Repite la comprobación después de compilar y antes de subir.
4. Se sube exclusivamente `.vercel/output` con `vercel deploy --prebuilt --prod`. El empaquetado exige los recursos de shell y rechaza archivos ocultos, claves y sourcemaps en el export.
5. `/release.json` identifica el SHA, URL de CI, fecha de compilación y proyecto backend. No contiene cuentas ni credenciales.
6. Ejecutar `npm run qa:deployment -- https://astra-entrega.vercel.app <SHA-completo>`. Comprueba HTTPS público, versión, recursos/manifest, cabeceras, worker activo, shell sin conexión y registro/login visibles en escritorio y móvil. Guarda evidencia en `reports/deployment/`.

`sw.js` se sirve con `Cache-Control: no-store` y ámbito `/`. El manifiesto mantiene su tipo MIME. Un recurso inexistente devuelve 404. El worker solo guarda el shell público, nunca respuestas de Supabase ni contenido autenticado.

## Backend y Auth

El 11 de diciembre se confirmó el historial de **diez migraciones**, incluida `20261208000100_recommendation_limits.sql`; `db push --remote=fwsbpmswvlgvqaccfisc --skip-vault --dry-run` indicó que no faltaba ninguna. No se volvieron a aplicar ni se modificaron datos personales.

Para catálogo/recomendaciones, usar explícitamente `supabase functions deploy catalog recommendations --remote=fwsbpmswvlgvqaccfisc --use-api --yes`, después de CI verde. Mantener `verify_jwt: true` en catalog/recommendations; no usar `--no-verify-jwt` en ellas ni `--prune`. La función notifications usa su secreto propio según `supabase/README.md`. Comparar el código remoto antes de desplegar: la función recommendations ya coincidía; catalog requería actualizar el calendario.

Auth debe usar Site URL `https://astra-entrega.vercel.app` y autorizar el redirect exacto `https://astra-entrega.vercel.app/`. Conservar los redirects locales existentes. Para cambiarlo, usar un config parcial que solo declare esos campos y revisar `supabase config diff` antes de `config push`; no publicar el config local completo ni modificar SMTP/plantillas.

## Recuperación

- En Vercel → astra-entrega → Deployments, elegir la última versión **previamente validada** y usar Instant Rollback. Alternativa: `npx vercel@69.0.0 rollback <URL-o-ID-validado>`. Confirmar después `/release.json` y ejecutar la comprobación HTTPS con el SHA recuperado.
- Conservar la URL/ID del despliegue anterior antes de sustituirlo. Si es la primera publicación no existe una versión de aplicación anterior para recuperar.
- El rollback del frontend no revierte Supabase. Las migraciones actuales son compatibles con la versión anterior. Ante un fallo de función, recuperar el código del último commit validado y publicar solo la función afectada, manteniendo JWT.
- No usar `db reset --remote`, borrar datos ni reparar historial para simular un rollback. Una reversión destructiva de base requiere un plan separado y autorización de Iván.
- Después de recuperar, verificar Auth, catálogo, notas/listas, recomendaciones y calendario con cuentas de prueba, sin modificar registros personales de Iván.

## Evidencia y límites

Validación de preparación: lint, TypeScript, **105 pruebas unitarias**, compilación con la configuración pública del backend real y pruebas del empaquetado. El CI completo sigue siendo requisito para publicar. #78 se integró con autorización expresa de Iván el 11 de diciembre.

## Publicación verificada · 11 de diciembre de 2026

- URL pública: https://astra-entrega.vercel.app
- Versión de aplicación: `134720b60cff53889d5982e08784fc38a1316716`, main tras integrar #78 con autorización de Iván.
- [CI del commit publicado](https://github.com/IvanNV31/astra/actions/runs/48837343434): **validate, database y quality-gate correctos**, 103 unitarias y **116/116 E2E**; proveedores controlados en CI.
- Deployment: `dpl_44hhrwPL4tJGAX9RWTuw8CyCnxJ6`, READY, production. [Inspección](https://vercel.com/ivanalbertonunez-1663s-projects/astra-entrega/44hhrwPL4tJGAX9RWTuw8CyCnxJ6).
- Versión inmutable: https://astra-entrega-lrpn7usep-ivanalbertonunez-1663s-projects.vercel.app (puede requerir Vercel Authentication). El dominio público de producción respondió 200 sin sesión de Vercel.
- Primera publicación de este proyecto: no existe un deployment anterior para rollback.
- Supabase: diez migraciones al día; `catalog` **v5 ACTIVE** publicada desde el commit de entrega, `recommendations` **v1 ACTIVE** ya coincidía. Ambas con `verify_jwt: true`. `notifications` usa la autorización de servidor documentada en backend. Los archivos de runtime descargados coinciden; el contrato de catálogo solo contiene tipos y no forma parte del bundle ejecutable.
- Auth: Site URL y redirect exacto de producción aplicados mediante config parcial. Se verificó que no quedaron diferencias en esos campos; 16 propiedades remotas no declaradas se conservaron, incluyendo SMTP y confirmación. El endpoint público de Auth confirma email habilitado, registros permitidos y confirmación requerida.
- Comprobación del 11 de diciembre, **12:46 Panamá**: web/release/worker/manifest/tres iconos responden 200; ruta inexistente 404; MIME y caché correctos; worker activo en contexto seguro; vistas de login/registro en 1440×1000 y 390×844 sin errores de página; **recarga real offline** del shell correcta.
- Funciones sin JWT: 401. RPC de cuotas: permitida a service_role, denegada a authenticated/anon, comprobado sin escrituras de datos personales.
- Evidencia pública: `evidencias/13-despliegue/`. Capturas inspeccionadas visualmente. Esta evidencia no contiene sesiones ni credenciales.

La primera publicación se realizó desde un segundo checkout limpio de main. Se usaron el empaquetado probado de AST-053 y su barrera de CI corregida, sin incorporar cambios de aplicación del PR #79 al export. La consulta de commit completa de `gh api` devolvió un error de serialización; AST-053 consulta ahora la referencia con `git ls-remote` y sigue verificando los tres jobs por GitHub. Se observó el bloqueo durante CI y la aprobación al finalizar, sobre el mismo SHA.

**Pendiente:** confirmación de acceso/catálogo con la cuenta real de Iván y recorrido privado/proveedores reales. La presencia de GEMINI_API_KEY no acredita una respuesta de Gemini. La instalación física y la aceptación completa mantienen sus issues AST-055/058.

La comprobación pública no acredita recepción de correo, flujos privados, una respuesta de Gemini real ni instalación física. El recorrido con sesión y proveedores reales debe documentarse por separado. La instalación en dispositivo y validación completa siguen en AST-055/058. No activar facturación de Gemini para la entrega.


## Activación por código · 12 de diciembre de 2026

Iván autorizó expresamente integrar #79/#80, publicar el frontend y cambiar únicamente asunto/cuerpo de Confirm signup. Publicación: `ddaf5a259e7198eb03e0388758d7ca568684959b`, deployment `dpl_GRHwEndATBeTcmYEchi75zogDMch`, READY en https://astra-entrega.vercel.app. CI de main 48992769661 aprobado.

Supabase confirmó solo dos propiedades actualizadas: `auth.email.template.confirmation.subject` y `content`; 17 propiedades no declaradas se conservaron y no se enviaron secretos. Se mantuvieron SMTP, confirmación, longitud de ocho dígitos y límites. El diff posterior no tiene cambios declarados.

La comprobación pública del 12 de diciembre, 11:26 Panamá, pasó SHA, HTTPS, worker, manifest/iconos, 404 y recarga offline. Esto no acredita recepción en un buzón real ni confirmación alojada: ese paso queda pendiente de Iván.

La consulta sin proyección de gh run list/view produjo un error de serialización durante la publicación. Se repitieron las mismas comprobaciones con JSON explícito mediante `--jq .`, antes/después de compilar y antes de subir. No se cambió el código del export ni se omitió un check. Este PR conserva la corrección en los comandos de publicación para reproducir la operación.
