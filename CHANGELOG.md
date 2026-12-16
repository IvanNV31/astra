# Historial de cambios

Los hitos describen comportamiento y evidencia reales; no implican tags o versiones de producto nuevos.

## 16 de diciembre de 2026 · Últimos cambios y cierre documental

- **AST-058 / PR #90:** anime desde TMDB con temporadas/episodios; AniList de reserva solo tras la primera búsqueda anime vacía. Se conservan identidades y notas existentes. Migración `20261216000100_tmdb_anime.sql`, catorce migraciones alojadas; catalog v9 y recommendations v3 con JWT.
- Fotos reducidas en navegador (avatar 512 px, portada 1200 px), firmas privadas de 24 horas reutilizables por cuenta hasta una hora antes de vencer y pósters adecuados al tamaño visible. Una firma emitida conserva su vigencia aunque cambien los permisos.
- Ficha de escritorio a pantalla completa, banner ancho, temporadas en lista vertical y navegación que respeta el foco ya movido por la persona.
- Referencia publicada `b70448d`, CI completo: 142 unitarias, 340 SQL y 134 E2E. Smoke público del 16 a las 16:22 Panamá correcto; no acredita recepción de correo, push ni instalación física.
- **AST-056 / PR #81:** README, specs, contratos, arquitectura/modelo y operación actualizados a esa referencia. Iván solicita expresamente integrar el PR y cerrar #56; se conservan los hitos anteriores y los límites de evidencia.

## 16 de diciembre de 2026 · Entrega publicada

- **AST-058 / PR #89:** fotos privadas de portada de listas; propietario sube/cambia/quita PNG/JPEG/WebP de hasta 2 MiB y participantes activos leen. Comparación usa la media exacta de episodios.
- Main `44819b1` integrado/publicado por petición de Iván; migración de portadas aplicada y trece migraciones remotas al día. CI: 130 unitarias, 333 SQL y 134 E2E aprobados; smoke HTTPS/PWA/offline público correcto.
- **AST-056 / PR #81:** actualización documental a esa referencia, incluyendo episodios, portadas, ES/EN, opciones y avisos; arquitectura original/final y modelo con quince tablas públicas. Se resuelven conflictos conservando el historial real de ambos lados. La integración del PR documental conserva su revisión propia.

## 13–15 de diciembre de 2026 · Ajustes de entrega

- Recuperación por código, interfaz adaptada al original, hojas de valoración por título/temporada/episodio y mejoras de carga.
- ES/EN, opciones de apariencia/accesibilidad y centro de avisos; soporte de suscripción y envío Web Push.
- Lecturas/escrituras conciliadas y avisos de éxito tras confirmar persistencia; listas en vivo y foco/contraste corregidos.
- Observación autorizada del 15: colección, nota por episodio, calendario y recomendación alojada marcada como IA. No sustituye la regresión alojada completa ni pruebas físicas.

## Preparación de entrega · 12 de diciembre de 2026

- **AST-054:** confirmación de registro con código de ocho dígitos, reenvío con espera, acceso para cuentas pendientes/otro navegador y plantilla española. Regresión local: 108 unitarias, 24 E2E dirigidos y 90 escaneos axe correctos. Frontend y plantilla activados el 12 de diciembre tras autorización de Iván; recepción en buzón externo pendiente.
- **AST-056:** README, outcome, alcance, reglas, aceptación, contratos, modelo y diagramas de arquitectura/datos coherentes con el código y el despliegue observado. Documentación de operación, roles, variables, pruebas y límites.
- **AST-053 / PR #79:** configuración Vercel, barrera de main/CI exacto, empaquetado público, versión visible, comprobación HTTPS y recuperación; CI 105 unitarias / 116 E2E aprobado el 11 de diciembre. Integrado con autorización de Iván, junto con #80. La recepción y aceptación alojada se registran por separado.

## 12 de diciembre de 2026 · Activación de confirmación por código

- Main `ddaf5a2` publicado con su CI completo aprobado; deployment dpl_GRHwEndATBeTcmYEchi75zogDMch.
- Confirm signup recibió solo asunto y cuerpo españoles con código; SMTP, confirmación, ocho dígitos y límites se conservaron.
- HTTPS/PWA y versión públicos verificados; recepción externa pendiente. Consultas operativas de GitHub con JSON explícito para corregir serialización sin modificar la barrera.

## 11 de diciembre de 2026 · Primera publicación de entrega

- Aplicación pública en https://astra-entrega.vercel.app, commit `134720b` tras integrar #78 con autorización expresa de Iván. CI de esa revisión: tres jobs aprobados, 103 unitarias y 116 E2E.
- Vercel `astra-entrega` separado del proyecto antiguo. Cliente con configuración pública; proveedores y privilegios de backend en Supabase.
- Diez migraciones remotas al día, `catalog` v5 con calendario y `recommendations` v1; JWT activo.
- Site URL/redirect exactos aplicados mediante config parcial, preservando SMTP y confirmación.
- HTTPS, manifest/iconos, worker/cabeceras, 404, vistas móvil/escritorio y shell tras recarga sin red verificados. Recorrido privado, Gemini real e instalación física conservan aceptación pendiente.

## 10 de diciembre de 2026 · AST-020/027/039 · Calidad

- Matriz de reglas/RLS con clientes HTTP reales de roles independientes y recorrido continuo registro → comparación → recomendaciones → calendario/PWA.
- CI con jobs validate/database/quality-gate y artefactos JUnit/HTML/logs de siete días. Una comprobación previa bloquea revisiones o checks incompletos.
- Auditorías automáticas accesibles, teclado, tamaños y reducción de movimiento; contraste y foco corregidos.
- Next y eslint-config-next 16.5.1. Auditoría de dependencias sin avisos reportados en ese hito.
- La suite local inicial registró timeouts gráficos; las ejecuciones completas Linux posteriores pasaron 116/116. Se conserva la distinción en QA.

## 9 de diciembre de 2026 · Integración de diseño y funciones

- Diseño adaptable integrado con colección, listas y perfil reales.
- Recomendaciones basadas en historial/candidatos de catálogo, explicación de Gemini y selección básica identificada cuando falta clave/cuota.
- Calendario de títulos seguidos con fechas/instantes y errores por proveedor.
- Manifest, worker versionado, shell offline, actualización consentida y guía PWA.
- Persistencia multiusuario, roles y servicios alojados mantienen sus comprobaciones propias; mocks de proveedor no se presentan como aceptación final.

## 2–7 de diciembre de 2026 · Backend e integraciones

- Esquema/RLS, notas exactas de medias estrellas, identidad de catálogo/temporadas y consistencia de Por ver bajo concurrencia.
- Auth con registro, confirmación y perfil; SMTP configurado por Iván y sesión alojada observada. Recepción externa no acreditada por esa observación.
- Catálogo TMDB/AniList con caché, cuotas y errores; búsqueda/fichas integradas.
- Listas reales, invitaciones por @usuario, roles, máximo de cinco y selección de títulos.
- Comparación acotada con invalidaciones Realtime; perfil editable y avatar privado.
- Migraciones, tipos, pruebas SQL/HTTP y navegador por hitos; evidencias conservadas en docs/qa y evidencias.

## Preparación y primer wireframe

- Alcance funcional en dos semanas con calendario; cine, red social, administración, importación y Mundial excluidos.
- Backlog existente conservado y specs iniciales de resultado, reglas, arquitectura, datos y API.
- Wireframe navegable con datos de prueba y preferencias por cuenta, base Next.js/TypeScript y primeras pruebas/CI.
